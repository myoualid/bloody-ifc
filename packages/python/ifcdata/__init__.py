# This file was generated with the assistance of an AI coding tool.
# SPDX-License-Identifier: LGPL-3.0-or-later
"""An IFC file as a store on a disk: an .ifcdata. It opens at once, and reads only what is asked for.

    import ifcdata

    ifcdata.pack("house.ifc", "house.ifcdata")
    with ifcdata.open("house.ifcdata") as file:
        for wall in file.by_type("IfcWall"):
            print(wall.id(), wall.Name, wall.IsTypedBy)
            wall.Description = "Seen"
        file.save()

Several people can work on one file. Each has a copy, and sync() brings it and the shared file together:

        mine.sync("//server/house.ifcdata", who="Ann")

Each of them can have a layer above the base model, which says who is responsible for what, and can be switched on and off:

        mine.add_layer("Fire", owner="Cleo")
        mine.layer = "Fire"

The names are those of IfcOpenShell, so the functions of ifcopenshell.util and ifcopenshell.api work on these files, but this
does not need it. The code is in the library next to this file: ../../c/ifcdata.h says what it does.
"""

from __future__ import annotations

import ctypes
import gc
import importlib
import io
import json
import os
import struct
import sys
import tempfile
import threading
from collections import deque
from collections.abc import Callable, Iterable, Iterator
from datetime import datetime, timezone
from functools import partial
from itertools import count
from types import SimpleNamespace
from typing import Any, NamedTuple, Optional, Union

__all__ = ["Action", "Conflict", "Covered", "Draft", "Entity", "File", "Layer", "Said", "Synced", "Taken", "TakenDraft", "Version", "open", "pack"]

ROOM = 8388608

_path = os.path.join(os.path.dirname(__file__), {"win32": "ifcdata.dll", "darwin": "libifcdata.dylib"}.get(sys.platform, "libifcdata.so"))
# PyDLL lets no other Python thread run during a call, so two threads can use one file
_library = ctypes.PyDLL(_path)
_u32, _size, _text = ctypes.c_uint32, ctypes.c_size_t, ctypes.c_char_p
for _name, _result, _arguments in (
    ("new", ctypes.c_uint64, [ctypes.c_uint64]),
    ("free", None, [ctypes.c_uint64]),
    ("open", ctypes.c_int32, [ctypes.c_uint64, _text, _size]),
    ("close", None, [ctypes.c_uint64, _u32]),
    ("ask", ctypes.c_int32, [ctypes.c_uint64, _u32, _u32, _u32, _u32, _u32, _text, _size, ctypes.c_void_p, _size]),
    ("answer", None, [ctypes.c_uint64, ctypes.c_void_p, _size]),
    ("save", ctypes.c_int64, [ctypes.c_uint64, _u32]),
    ("sync", ctypes.c_int32, [ctypes.c_uint64, _u32, _text, _size, _text, _size, ctypes.c_void_p, _size]),
    ("unpack", ctypes.c_int64, [ctypes.c_uint64, _u32, _text, _size]),
):
    _function = getattr(_library, f"ifcdata_{_name}")
    _function.restype, _function.argtypes = _result, _arguments
# this one takes long and has a session of its own, so the others can go on
_pack = ctypes.CDLL(_path).ifcdata_pack
_pack.restype, _pack.argtypes = ctypes.c_int64, [ctypes.c_uint64, _text, _size, _text, _size]

ABOUT, TYPES, CLASS, COUNT, BY_TYPE, PAGE, BY_ID, BY_GUID, IDS, ID, ATTRIBUTE, ATTRIBUTES, INVERSE, REFERENCES, TRAVERSE, TEXT, HEADER = range(17)
PART, CREATE, SET, REMOVE, ADD, TRANSACTION, SIGN, UNSAVE, RESTORE, VERSIONS = range(17, 27)
DRAFTS, PUT_ASIDE, TAKE, DROP, NAME, OPEN, GO_BACK, EDITS = range(27, 35)
LAYERS, PUT_LAYER, LAYER, COVERED, SAYS, LOOK, FORGET, CONFIRM = range(36, 44)
NO_ROW = 0xFFFFFFFF
# the row of an entity that a sync let go
GONE = 0xFFFFFFFE

# all open files are in one session, so that an entity can go from one to another
_session = _library.ifcdata_new(ROOM)
# only one thread at a time asks, and takes the answer
_lock = threading.RLock()
# the last files of IfcOpenShell that a geometry function got an entity from, and these entities
_small: deque[Any] = deque(maxlen=4)
_serials = count(1)


class _Class:
    """A class of the schema, or a type."""

    __slots__ = ("name", "above", "attributes", "places", "inverses", "types")

    def __init__(self, name: str, above: tuple[str, ...], attributes: tuple[str, ...], inverses: tuple[str, ...], types: tuple[str, ...]):
        self.name = name
        self.above = frozenset(above)
        self.attributes = attributes
        self.places = {attribute: i for i, attribute in enumerate(attributes)}
        self.inverses = {inverse: i for i, inverse in enumerate(inverses)}
        self.types = types


class _EntityType(type):
    """The type of an entity equals the one of IfcOpenShell, where that is imported: ifcopenshell.api.project compares them."""

    def __eq__(cls, other: object) -> bool:
        return cls is other or other is getattr(sys.modules.get("ifcopenshell"), "entity_instance", None)

    __hash__ = type.__hash__


class Entity(metaclass=_EntityType):
    """An entity of a file, or a value with a type. Its attributes and inverse attributes have the names of the schema, and
    `wall.Name = "It"` changes one."""

    __slots__ = ("file", "_class", "_row", "_value", "_words", "_is_new", "__weakref__")

    def __init__(self, file: File, of: _Class, row: int, value: Any = None, words: bytes = b""):
        # NO_ROW for a value with a type, and then there is that value and what the library says of it
        for name, one in zip(Entity.__slots__, (file, of, row, value, words, False)):
            object.__setattr__(self, name, one)

    @property
    def __class__(self) -> type:
        """isinstance() also takes it for an entity of IfcOpenShell, where that is imported: some of its functions ask that."""
        return getattr(sys.modules.get("ifcopenshell"), "entity_instance", Entity)

    def id(self) -> int:
        """Its number in the .ifc, or 0 for a value with a type."""
        return 0 if self._row == NO_ROW else self.file._ask(ID, self._row)

    def is_a(self, ifc_class: Union[str, bool, None] = None) -> Union[str, bool]:
        """The name of its class, with the schema for True. With a name: whether it is of this class or of one below it."""
        if isinstance(ifc_class, str):
            return ifc_class.upper() in self._class.above
        return f"{self.file.schema_identifier}.{self._class.name}" if ifc_class else self._class.name

    def is_entity(self) -> bool:
        """Whether it is not a value with a type."""
        return self._row != NO_ROW

    def attribute_name(self, index: int) -> str:
        return self._class.attributes[index]

    def attribute_index(self, name: str) -> int:
        return self._class.places[name]

    def attribute_type(self, attribute: Union[int, str]) -> str:
        """What an attribute can have: STRING, DOUBLE, ENTITY INSTANCE, AGGREGATE OF INT, and so on."""
        return self._class.types[self._class.places[attribute] if isinstance(attribute, str) else attribute]

    def identity(self) -> int:
        """What no other entity of any file ever has."""
        return self.file._serial << 32 | self._row

    @property
    def declaration(self) -> Any:
        """Its class in the schema of IfcOpenShell."""
        import ifcopenshell

        return ifcopenshell.schema_by_name(self.file.schema_identifier).declaration_by_name(self._class.name)

    @property
    def this(self) -> Any:
        """The entity in the memory of IfcOpenShell: a function of its geometry asks for this. It comes from a small file with
        only what the shape needs."""
        import ifcopenshell

        file = ifcopenshell.file.from_string(self.file.part([self]))
        _small.append((file, file.by_id(self.id())))
        return _small[-1][1].this

    @staticmethod
    def walk(f: Callable[[Any], bool], g: Callable[[Any], Any], value: Any) -> Any:
        """The value with g() of each value in it for which f() is true."""
        if isinstance(value, (tuple, list)):
            return tuple(Entity.walk(f, g, one) for one in value)
        return g(value) if f(value) else value

    def __getattr__(self, name: str) -> Any:
        of = self._class
        if (index := of.places.get(name)) is not None:
            value = self._value if self._row == NO_ROW else self.file._ask(ATTRIBUTE, self._row, index)
            # a subcontext has these from the context that it is in, as in IfcOpenShell
            if value is None and name in _FROM_PARENT and of.name == "IfcGeometricRepresentationSubContext":
                return getattr(self.ParentContext, name, None)
            return value
        if (index := of.inverses.get(name)) is not None:
            return () if self._row == NO_ROW else self.file._ask(INVERSE, self._row, index)
        # what the schema calculates, if IfcOpenShell is there: it has these rules
        if "ifcopenshell" in sys.modules and self._row != NO_ROW and not name.startswith("_"):
            rules = importlib.import_module(f"ifcopenshell.express.rules.{self.file.schema_identifier}")
            up = self.declaration
            while up:
                if calculate := getattr(rules, f"calc_{up.name()}_{name}", None):
                    return calculate(self)
                up = up.supertype()
        raise AttributeError(f"entity instance of type '{self.is_a(True)}' has no attribute '{name}'")

    def __getitem__(self, index: int) -> Any:
        if not 0 <= index < len(self):
            raise IndexError(f"Attribute index {index} out of range for instance of type {self._class.name}")
        return self._value if self._row == NO_ROW else self.file._ask(ATTRIBUTE, self._row, index)

    def __setattr__(self, name: str, value: Any) -> None:
        if (index := self._class.places.get(name)) is None:
            what = "an inverse attribute: change what refers to this" if name in self._class.inverses else "no attribute of it"
            raise AttributeError(f"entity instance of type '{self.is_a(True)}': '{name}' is {what}")
        self[index] = value

    def __setitem__(self, index: int, value: Any) -> None:
        if not 0 <= index < len(self):
            raise IndexError(f"Attribute index {index} out of range for instance of type {self._class.name}")
        if self._row != NO_ROW:
            self.file._ask(SET, self._row, index, text=self.file._json(value))
            return
        # what an attribute gives is a copy, so a change of it would get lost
        if not self._is_new:
            raise TypeError("This is what an attribute has. Give the attribute another value")
        one = self.file.create_entity(self._class.name, value)
        object.__setattr__(self, "_value", one._value)
        object.__setattr__(self, "_words", one._words)

    def __len__(self) -> int:
        return len(self._class.attributes)

    def __dir__(self) -> list[str]:
        return [*dir(type(self)), *self._class.attributes, *self._class.inverses]

    def get_info(self, include_identifier: bool = True, recursive: bool = False, return_type: type = dict, ignore: tuple[str, ...] = ()) -> Any:
        """Its id, its class and its attributes."""

        def info(value: Any) -> Any:
            if isinstance(value, tuple):
                return tuple(map(info, value))
            return value.get_info(include_identifier, True, return_type, ignore) if isinstance(value, Entity) else value

        values = (self._value,) if self._row == NO_ROW else self.file._ask(ATTRIBUTES, self._row)
        items = [("id", self.id()), ("type", self._class.name)] if include_identifier else []
        items += [(name, info(value) if recursive else value) for name, value in zip(self._class.attributes, values) if name not in ignore]
        return return_type(items)

    def to_string(self, valid_spf: bool = True) -> str:
        """#1=IFCWALL('It''s',$) as an .ifc has it, or #1=IfcWall('It's',$)."""
        return self.file._ask(TEXT, self._row, int(valid_spf), text=self._words)

    def __repr__(self) -> str:
        return self.to_string(valid_spf=False)

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, Entity) or self.file is not other.file:
            return False
        return self._row == other._row and self._words == other._words

    def __hash__(self) -> int:
        return hash((id(self.file), self._row, self._words))


_FROM_PARENT = frozenset(("CoordinateSpaceDimension", "Precision", "WorldCoordinateSystem", "TrueNorth"))


class _Header:
    """A part of the header. What is changed in it changes the file."""

    __slots__ = ("_file", "_first", "__dict__")

    def __init__(self, file: File, first: int, names: tuple[str, ...], values: tuple[Any, ...]):
        object.__setattr__(self, "_file", file)
        object.__setattr__(self, "_first", first)
        self.__dict__.update(zip(names, values))

    def __setattr__(self, name: str, value: Any) -> None:
        self._file._ask(SET, NO_ROW, self._first + list(self.__dict__).index(name), text=self._file._json(value))
        self.__dict__[name] = value


class Action(NamedTuple):
    """What was done at once: what it is called, the ids of the entities that it is about, and how many edits it has."""

    what: str
    about: tuple[int, ...]
    edits: int


class TakenDraft(NamedTuple):
    """A draft that somebody took, and that is in a version or in another draft since. So who made it stays known."""

    name: str
    title: str
    who: str
    when: Optional[datetime]
    #: Which of the actions there are of it: their positions
    actions: tuple[int, ...]


class Version(NamedTuple):
    """A save that is in a file. The first `size` bytes of the file are this version of it: open() opens a copy of them too."""

    size: int
    #: The SHA-256 of the save, in hexadecimal digits. No other save of any file has it
    name: str
    who: str
    when: Optional[datetime]
    actions: list[Action]
    #: The names that people gave it with name_version()
    titles: tuple[str, ...]
    #: The name of the layer that it is of, or None for the base
    layer: Optional[str] = None
    #: Whether it is nobody's opinion, and only makes the model what the layers say
    settles: bool = False
    #: The drafts that were taken into it
    drafts: tuple[TakenDraft, ...] = ()


class Draft(NamedTuple):
    """Changes that are in the file, but not part of the model yet."""

    #: What no other draft has. It gets another one when it changes
    name: str
    title: str
    who: str
    when: Optional[datetime]
    #: Whether a sync gives it to others
    shared: bool
    #: The name of the version that it was made on
    version: str
    actions: list[Action]
    #: What a program put there: a layer of USD, for example
    text: str
    #: The name of the layer that it is of, or None for the base
    layer: Optional[str] = None
    #: The drafts that were taken into it
    drafts: tuple[TakenDraft, ...] = ()


class Layer(NamedTuple):
    """What one person or one program is responsible for. It is above the base and above the layers that are weaker."""

    #: What no other layer has. It always stays the same
    name: str
    title: str
    owner: str
    #: Whether the model has what it says
    on: bool
    #: What a program put there
    text: str


class Covered(NamedTuple):
    """What a layer that is on says, and the model does not."""

    #: The name of the layer that says it, or None for the base
    layer: Optional[str]
    #: The id of the entity that it is about
    id: int
    type: str
    #: What of it, or None for that it is there. What it can only be in one of has the name of the inverse attribute, such as
    #: ContainedInStructure, and the other end of that as the value
    attribute: Optional[str]
    #: The id of the entity in the list that the attribute has, or None for the attribute as such
    member: Optional[int]
    #: "covered" if a stronger layer says something else, "gone" if what it is about or what it points at is not there
    why: str
    #: The name of the layer that does that, or None if it is the base or no layer
    by: Optional[str]
    #: Whether who said what covers it did not see it yet
    newer: bool
    #: What the layer says, and what the model has. An entity is {"id": 12} as in edits(). For a property it is only what differs,
    #: {"NominalValue": {"type": "IfcLabel", "value": "REI 90"}}, or None if it is not there. A place and all else has None for both
    value: Any
    shown: Any
    who: str
    when: Optional[datetime]


class Said(NamedTuple):
    """Something that a layer says."""

    #: The id of the entity that it is about, what of it, and which one of the list there, as in Covered
    id: int
    type: str
    attribute: Optional[str]
    member: Optional[int]
    #: The name of the version that said it
    version: str
    who: str
    when: Optional[datetime]


class Conflict(NamedTuple):
    """Something that others changed, and somebody here too."""

    #: The id of the thing that it is about, in this file
    id: int
    #: "gone" if others took it away, "changed" if they changed it and it was taken away here, "same" if both changed the same
    why: str
    #: What of it, or None for the thing as such
    attribute: Optional[str]
    #: What was done here, and what the others did, who, and when
    mine: str
    theirs: Optional[str]
    who: Optional[str]
    when: Optional[datetime]


class Taken(NamedTuple):
    """What take() did."""

    #: What somebody has to decide first. If there is any, nothing changed
    conflicts: list[Conflict]
    #: New entities of the draft whose id is somebody else's by now: the id that they had, and the one that they have
    moved: dict[int, int]


class Synced(NamedTuple):
    """What a sync did."""

    #: What somebody has to decide first. If there is any, nothing changed: call sync() again with the answers
    conflicts: list[Conflict]
    #: The ids of what others changed, made or took away, and of what an answer let go here
    changed: tuple[int, ...]
    #: New entities of this file whose id somebody else took first: the id that they had, and the one that they have
    moved: dict[int, int]
    #: How many saves came, and how many went
    received: int
    sent: int
    #: The ids of what these saves say and a stronger layer covers: File.covered has more about it
    covered: tuple[int, ...] = ()


def _date(when: Optional[float]) -> Optional[datetime]:
    return None if when is None else datetime.fromtimestamp(when / 1000, timezone.utc)


def _asked(some: Iterable[Any]) -> list[Conflict]:
    return [Conflict(*one[:-1], _date(one[-1])) for one in some]


def _taken(some: Iterable[Any]) -> tuple[TakenDraft, ...]:
    return tuple(TakenDraft(name, title, who, _date(when), actions) for name, title, who, when, actions in some)


def _dated(some: str) -> Iterator[dict[str, Any]]:
    """A list in JSON."""
    return ({**one, "when": _date(one["when"])} for one in json.loads(some))


def _pairs(all: tuple[int, ...]) -> dict[int, int]:
    return dict(zip(all[::2], all[1::2]))


def _said(**what: Any) -> bytes:
    """As JSON, without what is None."""
    return json.dumps({name: one for name, one in what.items() if one is not None}).encode()


def _named(one: Union[Version, Draft, Layer, str]) -> str:
    return one if isinstance(one, str) else one.name


def _id_of(one: Union[Entity, int, None]) -> Optional[int]:
    return one if one is None or isinstance(one, int) else one.id()


class File:
    """An .ifcdata that is open. `open()` makes it. Its changes are in memory until `save()`."""

    def __init__(self, path: Union[str, os.PathLike[str]], _number: int = 0):
        self._serial = next(_serials)
        self._classes: dict[int, _Class] = {}
        # the functions of IfcOpenShell keep the units of the project here, and entities to remove
        self.units: dict[str, Entity] = {}
        self.to_delete: Optional[set[Entity]] = None
        self._out = (ctypes.c_uint32 * 1024)()
        name = os.fspath(path).encode()
        with _lock:
            self._number = _number or _library.ifcdata_open(_session, name, len(name))
            if self._number <= 0:
                _fail(_session, self._number)
        #: The schema with its addendum: IFC4X3_ADD2
        self.schema_identifier: str = self._ask(ABOUT)[0]

    @property
    def __class__(self) -> type:
        """isinstance() also takes it for a file of IfcOpenShell, where that is imported."""
        return getattr(sys.modules.get("ifcopenshell"), "file", File)

    def close(self) -> None:
        """Closes the file. What was not saved is gone."""
        if self._number > 0:
            with _lock:
                _library.ifcdata_close(_session, self._number)
        self._number = 0

    def __enter__(self) -> File:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def __del__(self) -> None:
        if getattr(self, "_number", 0) > 0:
            self.close()

    def _ask(self, question: int, a: int = 0, b: int = 0, c: int = 0, text: bytes = b"") -> Any:
        return self._call(_library.ifcdata_ask, question, a, b, c, text, len(text))

    def _call(self, function: Any, *arguments: Any) -> Any:
        if self._number <= 0:
            raise RuntimeError("This file is closed")
        with _lock:
            room = len(self._out)
            count = function(_session, self._number, *arguments, self._out, room)
            if count <= 0:
                _fail(_session, count)
            if count > room:
                self._out = (ctypes.c_uint32 * (2 * count))()
                _library.ifcdata_answer(_session, self._out, 2 * count)
            # a copy: a class that is new here is a question too
            answer = ctypes.string_at(self._out, 4 * count)
        return self._read(answer, memoryview(answer).cast("I"), 0)[0]

    def _read(self, answer: bytes, words: memoryview, at: int) -> tuple[Any, int]:
        """The value that starts at this word of an answer, and where the next one does."""
        cell = words[at]
        kind, number = cell & 15, cell >> 4
        at += 1
        if kind <= 1:
            return None, at
        if kind == 2:
            return Entity(self, self._class_of(words[at]), number), at + 1
        if kind <= 5:
            text = answer[4 * at : 4 * at + number].decode()
            if kind == 5:  # the first digit is how many bits of the others do not count
                text = "".join(f"{int(digit, 16):04b}" for digit in text[1:])[int(text[0]) :]
            return text, at + (number + 3) // 4
        if kind == 7:
            return (cell - 0x100000000 >> 4 if cell >> 31 else number), at
        if kind == 9:
            return (False, True, "UNKNOWN")[number], at
        if kind == 10:
            items = []
            for _ in range(number):
                item, at = self._read(answer, words, at)
                items.append(item)
            return tuple(items), at
        if kind == 11:
            value, end = self._read(answer, words, at)
            return Entity(self, self._class_of(number), NO_ROW, value, answer[4 * at - 4 : 4 * end]), end
        (value,) = struct.unpack_from("<d", answer, 4 * at)
        return (value if kind == 6 else int(value)), at + 2

    def _json(self, value: Any) -> bytes:
        """A value as the library takes it."""

        def said(one: Any) -> Any:
            if hasattr(one, "tolist"):  # of numpy
                return one.tolist()
            if not hasattr(one, "is_a"):
                return list(one)
            if not one.id():
                return {"type": one.is_a(), "value": one.wrappedValue}
            if one.file is not self:
                raise ValueError(f"{one} is in another file: add() it to this one first")
            return {"id": one.id()}

        return json.dumps(value, default=said, allow_nan=False).encode()

    def _class_of(self, number: int) -> _Class:
        known = self._classes.get(number)
        if known is None:
            known = self._classes[number] = _Class(*self._ask(CLASS, number))
        return known

    @property
    def schema(self) -> str:
        """The schema: IFC4X3."""
        return self.schema_identifier.split("_")[0]

    @property
    def header(self) -> SimpleNamespace:
        """The header of the .ifc. What is changed in it changes the file."""
        values = self._ask(HEADER)
        description = ("description", "implementation_level")
        name = ("name", "time_stamp", "author", "organization", "preprocessor_version", "originating_system", "authorization")
        return SimpleNamespace(
            file_description=_Header(self, 0, description, values),
            file_name=_Header(self, 2, name, values[2:]),
            file_schema=SimpleNamespace(schema_identifiers=(self.schema_identifier,)),
        )

    def types(self) -> tuple[str, ...]:
        """The classes that the file has entities of."""
        return self._ask(TYPES)

    def __len__(self) -> int:
        """How many entities there are."""
        return self._ask(ABOUT)[1]

    def __bool__(self) -> bool:
        return True

    def get_max_id(self) -> int:
        """The highest id that an entity has or had."""
        return self._ask(ABOUT)[2]

    def _ids(self) -> Iterator[int]:
        start = 0
        while some := self._ask(IDS, start):
            yield from some
            start = some[-1] + 1

    def __iter__(self) -> Iterator[Entity]:
        """All entities, by id."""
        return map(self.by_id, self._ids())

    def __getitem__(self, key: Union[int, str]) -> Entity:
        return self.by_guid(key) if isinstance(key, str) else self.by_id(key)

    def by_id(self, id: int) -> Entity:
        return self._ask(BY_ID, id)

    def by_guid(self, guid: str) -> Entity:
        return self._ask(BY_GUID, text=guid.encode())

    def by_type(self, type: str, include_subtypes: bool = True) -> tuple[Entity, ...]:
        """The entities of a class, and of those below it."""
        return self._ask(BY_TYPE, int(not include_subtypes), text=type.encode())

    def count(self, type: str) -> int:
        """How many entities a class and those below it have. It reads nothing and makes no entity."""
        return self._ask(COUNT, text=type.encode())

    def page(self, type: str, start: int, stop: int) -> tuple[Entity, ...]:
        """Some entities of a class and of those below it, in the order in which they are stored: for a list that shows a part."""
        return self._ask(PAGE, start, stop, text=type.encode())

    def get_inverse(self, inst: Entity, allow_duplicate: bool = False, with_attribute_indices: bool = False) -> Any:
        """What refers to an entity. With `allow_duplicate` it is there for each time that it does, and with
        `with_attribute_indices` together with the position of the attribute that does."""
        found = () if inst._row == NO_ROW else self._ask(REFERENCES, inst._row)
        items = tuple(zip(found[::2], found[1::2])) if with_attribute_indices else found[::2]
        return items if allow_duplicate else set(items)

    def get_total_inverses(self, inst: Entity) -> int:
        return len(self.get_inverse(inst, allow_duplicate=True))

    def _is_referenced_only_in(self, inst: Entity, ids: Iterable[int]) -> bool:
        """Whether all that refers to an entity has one of these ids. ifcopenshell.util.element asks this, and the next one."""
        return {one.id() for one in self.get_inverse(inst)}.issubset(ids)

    def _ids_referenced_only_within(self, ids: Iterable[int]) -> list[int]:
        """The ids of these that only entities with one of these ids refer to."""
        inside = set(ids)
        return [one for one in inside if self._is_referenced_only_in(self.by_id(one), inside)]

    def traverse(self, inst: Entity, max_levels: Optional[int] = None, breadth_first: bool = False) -> tuple[Entity, ...]:
        """An entity with all that it refers to, up to a depth."""
        return self._ask(TRAVERSE, inst._row, NO_ROW if max_levels is None or max_levels < 0 else max_levels, int(breadth_first), inst._words)

    def create_entity(self, type: str, *args: Any, **kwargs: Any) -> Entity:
        """Makes an entity of a class, or a value of a type. The attributes have their places or their names. Its id is the next
        one if there is no `id`. A value is not in the file: an attribute that gets it has a copy of it."""
        one = self._ask(CREATE, text=self._json({**{str(i): value for i, value in enumerate(args)}, **kwargs, "type": type}))
        object.__setattr__(one, "_is_new", True)
        return one

    def __getattr__(self, name: str) -> Any:
        """file.createIfcWall(…) is file.create_entity("IfcWall", …)."""
        if name.startswith("createIfc"):
            return partial(self.create_entity, name[6:])
        raise AttributeError(f"'File' object has no attribute '{name}'")

    def remove(self, inst: Entity) -> None:
        """Takes an entity away. An attribute that has it is None then, and a list has it no more. restore() brings it back."""
        self._ask(REMOVE, inst._row)

    def restore(self, id: int) -> Entity:
        """Brings the entity with this id back that was taken away, also before the last save. What referred to it does that
        again."""
        return self._ask(RESTORE, id)

    def batch(self) -> None:
        """The functions of IfcOpenShell say with this that they remove many. It is as fast without."""

    unbatch = batch

    def add(self, inst: Entity, _id: Optional[int] = None) -> Entity:
        """Copies an entity of another open file with all that it refers to, if that is not here yet, and gives the copy."""
        if not inst.id():
            return self.create_entity(inst.is_a(), inst.wrappedValue)
        if type(inst) is not Entity:
            raise TypeError(f"{inst} is not of an .ifcdata")
        return self._ask(ADD, inst.file._number, inst._row, _id or 0)

    def begin_transaction(self, what: str = "", about: Iterable[Entity] = ()) -> None:
        """From here on the changes can be taken back. They are one action of the next save: `what` is what it is called, "Move
        the wall", and `about` are the entities that it is about."""
        self._transact(0, what, about)

    def end_transaction(self, what: str = "", about: Iterable[Entity] = ()) -> None:
        """The changes since begin_transaction() stay. What it is called and what it is about can also come here."""
        self._transact(1, what, about)

    def _transact(self, how: int, what: str, about: Iterable[Entity]) -> None:
        ids = [one.id() for one in about]
        self._ask(TRANSACTION, how, text=json.dumps({"what": what, "about": ids}).encode() if what or ids else b"")

    def discard_transaction(self) -> None:
        """Takes the changes since begin_transaction() back."""
        self._ask(TRANSACTION, 2)

    def save(self, who: Optional[str] = None, when: Optional[datetime] = None) -> int:
        """Writes what is new since the last save behind the file, and gives how many bytes that are, or 0 if there is nothing
        new. What is in the file stays as it is. `who` says who it is of, and also counts for the next saves. `when` is now if it
        is not there. It is of the current layer, and it is refused if that is off."""
        if self._number <= 0:
            raise RuntimeError("This file is closed")
        self._sign(who, when)
        with _lock:
            size = _library.ifcdata_save(_session, self._number)
            return size if size >= 0 else _fail(_session, size)

    def _sign(self, who: Optional[str], when: Optional[datetime] = None) -> None:
        self._ask(SIGN, text=_said(who=who, when=int((when or datetime.now(timezone.utc)).timestamp() * 1000)))

    @property
    def versions(self) -> list[Version]:
        """The saves that the file has, from the first to the last."""
        # a library without layers does not give what is in `more`
        return [
            Version(int(size), name, who, _date(when), [Action(*one) for one in actions], titles, *more[:-1], *map(_taken, more[-1:]))
            for size, name, when, who, actions, titles, *more in self._ask(VERSIONS)
        ]

    def name_version(self, title: str, version: Optional[Version] = None, who: Optional[str] = None) -> None:
        """Gives the last version a name, or another one: "Tender". What is new is a save of its own first. The next save() has it."""
        self._sign(who)
        self._ask(NAME, text=_said(title=title, name=version and version.name))

    def at(self, version: Union[Version, Draft, str]) -> File:
        """Opens a version or a draft as a file of its own, to look at: a Version, a Draft, or the name that somebody gave it. An
        empty name is the file as it was before its first save. It cannot be saved."""
        with _lock:
            return File("", self._ask(OPEN, text=_named(version).encode()))

    def go_back_to(self, version: Union[Version, str], layer: bool = False, who: Optional[str] = None) -> None:
        """Makes all as it was in a version. That is a change like any other, so what was there in between stays in the history.

        In a file with layers these are as they were then too, or with `layer` only the current one. What is new is a save of its own
        first, and this is one for each layer that changes, so no transaction takes it back. The next save() has them."""
        self._sign(who)
        self._ask(GO_BACK, int(layer), text=_named(version).encode())

    def edits(self, version: Union[Version, Draft, str]) -> list[dict[str, Any]]:
        """What a version or a draft did: its actions, each with its edits. {"what": "", "about": [12], "edits": [{"does": "set",
        "id": 12, "type": "IfcWall", "attribute": "Name", "had": "It", "value": "That"}]}. An edit does "make", "set", "join" or
        "leave" for a list, "remove" or "restore"."""
        return json.loads(self._ask(EDITS, text=_named(version).encode()))

    @property
    def drafts(self) -> list[Draft]:
        """The drafts: changes that are in the file, but not part of the model yet."""
        return [
            Draft(name, title, who, _date(when), shared, version, [Action(*one) for one in actions], text, *more[:-1], *map(_taken, more[-1:]))
            for name, title, when, who, shared, version, actions, text, *more in self._ask(DRAFTS)
        ]

    def put_aside(self, title: str, text: Optional[str] = None, shared: Optional[bool] = None, who: Optional[str] = None) -> str:
        """Puts all that is new since the last save into a draft, and the model is as that save left it. Nobody else gets the draft
        until it is `shared`. It is of the current layer. It gives its name. The next save() has it."""
        self._sign(who)
        return self._ask(PUT_ASIDE, text=_said(title=title, text=text, shared=shared))

    def change_draft(
        self, draft: Union[Draft, str], title: Optional[str] = None, text: Optional[str] = None, shared: Optional[bool] = None, who: Optional[str] = None
    ) -> str:
        """Gives a draft another title or text, or shares it. It gives its new name."""
        self._sign(who)
        return self._ask(PUT_ASIDE, text=_said(name=_named(draft), title=title, text=text, shared=shared))

    def take(self, draft: Union[Draft, str], keep: Optional[dict[int, str]] = None, rest: Optional[str] = None) -> Taken:
        """Does the changes of a draft, on top of what the model has now. They are new since the last save then, and the save that has
        them drops the draft. If somebody changed the same since, it gives the conflicts and does nothing: call it again with the
        answers, as those of sync(). The layer of the draft is the current one then, and the version still says who made the draft."""
        asked, moved = self._ask(TAKE, text=_said(name=_named(draft), keep=keep, rest=rest))
        return Taken(_asked(asked), _pairs(moved))

    def drop(self, draft: Union[Draft, str]) -> None:
        """Takes a draft out of the file."""
        self._ask(DROP, text=_named(draft).encode())

    @property
    def layers(self) -> list[Layer]:
        """The layers above the base, from the weakest to the strongest. The model is what the base says, with what each layer that is
        on says above it. If two of them say something about the same thing, the stronger one counts.

        Where one is asked for, it can be a Layer, its name, or its title if no other layer has the same."""
        return [Layer(*one) for one in self._ask(LAYERS)]

    def add_layer(
        self,
        title: str,
        owner: Optional[str] = None,
        on: Optional[bool] = None,
        above: Union[Layer, str, None] = None,
        text: Optional[str] = None,
        who: Optional[str] = None,
    ) -> str:
        """Makes a layer directly `above` another one, or above all others. An empty `above` is directly above the base. It is on if `on`
        is not False. What is new is a save of its own first. It gives the name of the layer. The next save() has it."""
        self._sign(who)
        return self._ask(PUT_LAYER, text=_said(title=title, owner=owner, on=on, above=above and _named(above), text=text))

    def change_layer(
        self,
        layer: Union[Layer, str],
        title: Optional[str] = None,
        owner: Optional[str] = None,
        on: Optional[bool] = None,
        above: Union[Layer, str, None] = None,
        text: Optional[str] = None,
        who: Optional[str] = None,
    ) -> None:
        """Gives a layer another title, owner or text, switches it on or off, or puts it directly `above` another one. The model is what
        the layers say then. What is new is a save of its own first. The next save() has it."""
        self._sign(who)
        self._ask(PUT_LAYER, text=_said(name=_named(layer), title=title, owner=owner, on=on, above=above and _named(above), text=text))

    def drop_layer(self, layer: Union[Layer, str], who: Optional[str] = None) -> None:
        """Takes a layer out, and the model has nothing of it any more. The versions from before still have it."""
        self._sign(who)
        self._ask(PUT_LAYER, text=_said(name=_named(layer), dropped=True))

    @property
    def layer(self) -> Optional[Layer]:
        """The current layer, or None for the base: what is changed from here on is of it. It can be set to a Layer, or to the name or the
        title of one, that is on. Save before that. A file that opens starts with the base.

        If somebody switches the current layer off or takes it out, it stays the current one, but save() and sync() refuse what is new.
        Then switch it on again, or set another one, and what is not saved is of that. One that is taken out has only its name, and
        is off."""
        name = self._ask(LAYER)
        return next((one for one in self.layers if one.name == name), Layer(name, "", "", False, "")) if name else None

    @layer.setter
    def layer(self, layer: Union[Layer, str, None]) -> None:
        self._ask(LAYER, 1, text=_named(layer or "").encode())

    @property
    def covered(self) -> list[Covered]:
        """What layers that are on say and the model does not, because a stronger one says something else, or because what it is about is
        not there. It is not lost: without the stronger one it is in the model."""
        return [Covered(**one) for one in _dated(self._ask(COVERED))]

    def says(self, layer: Union[Layer, str]) -> list[Said]:
        """All that a layer says."""
        return [Said(**one) for one in _dated(self._ask(SAYS, text=_named(layer).encode()))]

    def look(self, layers: Union[Layer, str, Iterable[Union[Layer, str]]]) -> File:
        """Opens the model with only these layers on as a file of its own, to look at. With none of them it is the base. It cannot be
        saved."""
        some = [layers] if isinstance(layers, (Layer, str)) else layers
        with _lock:
            return File("", self._ask(LOOK, text=_said(layers=[_named(one) for one in some])))

    def forget(
        self,
        layer: Union[Layer, str],
        entity: Union[Entity, int],
        attribute: Optional[str] = None,
        member: Union[Entity, int, None] = None,
        who: Optional[str] = None,
    ) -> None:
        """Takes back what a layer says about an attribute of an entity, or without an attribute all that it says about the entity. With a
        `member` of the list in the attribute it is only that: forget("Fire", pset, "HasProperties", property). What is weaker counts
        then. For an entity that is not in the model, give its id. What is new is a save of its own first. The next save() has it."""
        self._sign(who)
        self._ask(FORGET, text=_said(layer=_named(layer), id=_id_of(entity), attribute=attribute, member=_id_of(member)))

    def confirm(self, entity: Union[Entity, int], attribute: Optional[str] = None, member: Union[Entity, int, None] = None) -> None:
        """The current layer says what the model has there now, also if somebody else said it: "REI 60 is right", for example. So it stays
        if a weaker layer changes it later. Without an attribute it says that the entity is there. It is new until the next save()."""
        self._ask(CONFIRM, text=_said(id=_id_of(entity), attribute=attribute, member=_id_of(member)))

    def sync(
        self,
        shared: Union[str, os.PathLike[str]] = "",
        keep: Optional[dict[int, str]] = None,
        rest: Optional[str] = None,
        who: Optional[str] = None,
        when: Optional[datetime] = None,
    ) -> Synced:
        """Brings this file, a copy, and a shared file together, and saves both. What others saved comes first, then what is new here
        goes on top of it. The shared file only gets more: what is in it stays as it is. If there is none, it is made. Without a path
        it is this file itself, which several programs have open.

        If others changed the same as somebody here, in the same layer, it gives the conflicts and does nothing. Ask, and call it again
        with the answers: `keep` says "mine" or "theirs" by the ids of the things, and `rest` for all others. Between two layers it does
        not ask, because the stronger one counts.

        An entity that you have stays the same one. But if it is new here it can get another id, and then a set or a dict that has it
        as a key does not find it any more."""
        self._sign(who, when)
        name, answers = os.fspath(shared).encode(), _said(keep=keep, rest=rest)
        # then there are two for who writes the files, and what is covered, if the library knows layers
        asked, moved, rows, changed, received, sent, _, _, *covered = self._call(_library.ifcdata_sync, name, len(name), answers, len(answers))
        if to := _pairs(rows):
            # this is rare, so it looks for them now, and an entity costs nothing more when it is made
            for one in gc.get_objects():
                if type(one) is Entity and one.file is self and (row := to.get(one._row)) is not None:
                    object.__setattr__(one, "_row", GONE if row == NO_ROW else row)
        return Synced(_asked(asked), changed, _pairs(moved), received, sent, *covered)

    def part(self, entities: Iterable[Entity]) -> str:
        """An .ifc with these entities and all that IfcOpenShell needs to make their shapes, for ifcopenshell.file.from_string().
        The ids are the same."""
        return self._ask(PART, text=json.dumps([one.id() for one in entities]).encode())

    def write(self, path: Union[str, os.PathLike[str]]) -> int:
        """Writes the .ifc of this file with its changes, and gives its size. What was not changed has the same bytes as in the
        .ifc that it was made of."""
        if self._number <= 0:
            raise RuntimeError("This file is closed")
        name = os.fspath(path).encode()
        with _lock:
            size = _library.ifcdata_unpack(_session, self._number, name, len(name))
            return size if size > 0 else _fail(_session, size)

    def to_string(self) -> str:
        """The .ifc of this file with its changes."""
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "it.ifc")
            self.write(path)
            with io.open(path, encoding="utf-8") as ifc:
                return ifc.read()


def _fail(session: int, given: int) -> Any:
    """Raises the reason that the last answer is."""
    if not given:
        raise RuntimeError("ifcdata has a fault")
    words = (ctypes.c_uint32 * -given)()
    _library.ifcdata_answer(session, words, -given)
    raise RuntimeError(ctypes.string_at(ctypes.addressof(words) + 4, words[0] >> 4).decode())


def open(path: Union[str, os.PathLike[str]]) -> File:
    """Opens an .ifcdata. It reads where everything is, and nothing more."""
    return File(path)


def pack(ifc: Union[str, os.PathLike[str]], path: Union[str, os.PathLike[str]]) -> int:
    """Writes the .ifcdata of an .ifc, and gives its size."""
    session = _library.ifcdata_new(0)
    try:
        names = os.fspath(ifc).encode(), os.fspath(path).encode()
        size = _pack(session, names[0], len(names[0]), names[1], len(names[1]))
        return size if size > 0 else _fail(session, size)
    finally:
        _library.ifcdata_free(session)
