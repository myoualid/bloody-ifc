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

The names are those of IfcOpenShell, so the functions of ifcopenshell.util and ifcopenshell.api work on these files, but this
does not need it. The code is in the library next to this file: ../../c/ifcdata.h says what it does.
"""

from __future__ import annotations

import ctypes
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
from functools import partial
from itertools import count
from types import SimpleNamespace
from typing import Any, Optional, Union

__all__ = ["Entity", "File", "open", "pack"]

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
    ("unpack", ctypes.c_int64, [ctypes.c_uint64, _u32, _text, _size]),
):
    _function = getattr(_library, f"ifcdata_{_name}")
    _function.restype, _function.argtypes = _result, _arguments
# this one takes long and has a session of its own, so the others can go on
_pack = ctypes.CDLL(_path).ifcdata_pack
_pack.restype, _pack.argtypes = ctypes.c_int64, [ctypes.c_uint64, _text, _size, _text, _size]

ABOUT, TYPES, CLASS, COUNT, BY_TYPE, PAGE, BY_ID, BY_GUID, IDS, ID, ATTRIBUTE, ATTRIBUTES, INVERSE, REFERENCES, TRAVERSE, TEXT, HEADER = range(17)
PART, CREATE, SET, REMOVE, ADD, TRANSACTION = range(17, 23)
NO_ROW = 0xFFFFFFFF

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


class File:
    """An .ifcdata that is open. `open()` makes it. Its changes are in memory until `save()`."""

    def __init__(self, path: Union[str, os.PathLike[str]]):
        self._serial = next(_serials)
        self._classes: dict[int, _Class] = {}
        # the functions of IfcOpenShell keep the units of the project here, and entities to remove
        self.units: dict[str, Entity] = {}
        self.to_delete: Optional[set[Entity]] = None
        self._out = (ctypes.c_uint32 * 1024)()
        name = os.fspath(path).encode()
        with _lock:
            self._number = _library.ifcdata_open(_session, name, len(name))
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
        if self._number <= 0:
            raise RuntimeError("This file is closed")
        with _lock:
            room = len(self._out)
            count = _library.ifcdata_ask(_session, self._number, question, a, b, c, text, len(text), self._out, room)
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
        """Takes an entity away. An attribute that has it is None then, and a list has it no more."""
        self._ask(REMOVE, inst._row)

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

    def begin_transaction(self) -> None:
        """From here on the changes can be taken back."""
        self._ask(TRANSACTION, 0)

    def end_transaction(self) -> None:
        """The changes since begin_transaction() stay."""
        self._ask(TRANSACTION, 1)

    def discard_transaction(self) -> None:
        """Takes the changes since begin_transaction() back."""
        self._ask(TRANSACTION, 2)

    def save(self) -> int:
        """Writes the changes behind the file, and gives how many bytes that are, or 0 if there is nothing new."""
        if self._number <= 0:
            raise RuntimeError("This file is closed")
        with _lock:
            size = _library.ifcdata_save(_session, self._number)
            return size if size >= 0 else _fail(_session, size)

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
