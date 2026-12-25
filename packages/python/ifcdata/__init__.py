# This file was generated with the assistance of an AI coding tool.
# SPDX-License-Identifier: LGPL-3.0-or-later
"""An IFC file as a store on a disk: an .ifcdata. It opens at once, and reads only what is asked for.

    import ifcdata

    ifcdata.pack("house.ifc", "house.ifcdata")
    with ifcdata.open("house.ifcdata") as file:
        for wall in file.by_type("IfcWall"):
            print(wall.id(), wall.Name, wall.IsTypedBy)

The names are those of IfcOpenShell, so the functions of ifcopenshell.util work on these files, but this does not need it.
The code is in the library next to this file: ../../c/ifcdata.h says what it does. A file is read only.
"""

from __future__ import annotations

import ctypes
import os
import struct
import sys
from collections.abc import Iterator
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
    ("ask", ctypes.c_int32, [ctypes.c_uint64, _u32, _u32, _u32, _u32, _u32, _text, _size, ctypes.c_void_p, _size]),
    ("answer", None, [ctypes.c_uint64, ctypes.c_void_p, _size]),
    ("unpack", ctypes.c_int64, [ctypes.c_uint64, _u32, _text, _size]),
):
    _function = getattr(_library, f"ifcdata_{_name}")
    _function.restype, _function.argtypes = _result, _arguments
# this one takes long and has a session of its own, so the others can go on
_pack = ctypes.CDLL(_path).ifcdata_pack
_pack.restype, _pack.argtypes = ctypes.c_int64, [ctypes.c_uint64, _text, _size, _text, _size]

ABOUT, TYPES, CLASS, COUNT, BY_TYPE, PAGE, BY_ID, BY_GUID, IDS, ID, ATTRIBUTE, ATTRIBUTES, INVERSE, REFERENCES, TRAVERSE, TEXT, HEADER = range(17)
NO_ROW = 0xFFFFFFFF


class _Class:
    """A class of the schema, or a type."""

    __slots__ = ("name", "above", "attributes", "places", "inverses")

    def __init__(self, name: str, above: tuple[str, ...], attributes: tuple[str, ...], inverses: tuple[str, ...]):
        self.name = name
        self.above = frozenset(above)
        self.attributes = attributes
        self.places = {attribute: i for i, attribute in enumerate(attributes)}
        self.inverses = {inverse: i for i, inverse in enumerate(inverses)}


class Entity:
    """An entity of a file, or a value with a type. Its attributes and inverse attributes have the names of the schema."""

    __slots__ = ("file", "_class", "_row", "_value", "_words", "__weakref__")

    def __init__(self, file: File, of: _Class, row: int, value: Any = None, words: bytes = b""):
        self.file = file
        self._class = of
        self._row = row  # NO_ROW for a value with a type, and then this is that value and what the library says of it
        self._value = value
        self._words = words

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

    def attribute_name(self, index: int) -> str:
        return self._class.attributes[index]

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
        raise AttributeError(f"entity instance of type '{self.is_a(True)}' has no attribute '{name}'")

    def __getitem__(self, index: int) -> Any:
        if not 0 <= index < len(self):
            raise IndexError(f"Attribute index {index} out of range for instance of type {self._class.name}")
        return self._value if self._row == NO_ROW else self.file._ask(ATTRIBUTE, self._row, index)

    def __len__(self) -> int:
        return len(self._class.attributes)

    def __iter__(self) -> Iterator[Any]:
        return iter((self._value,) if self._row == NO_ROW else self.file._ask(ATTRIBUTES, self._row))

    def __dir__(self) -> list[str]:
        return [*dir(type(self)), *self._class.attributes, *self._class.inverses]

    def get_info(self, include_identifier: bool = True, recursive: bool = False, return_type: type = dict, ignore: tuple[str, ...] = ()) -> Any:
        """Its id, its class and its attributes."""

        def info(value: Any) -> Any:
            if isinstance(value, tuple):
                return tuple(map(info, value))
            return value.get_info(include_identifier, True, return_type, ignore) if isinstance(value, Entity) else value

        items = [("id", self.id()), ("type", self._class.name)] if include_identifier else []
        items += [(name, info(value) if recursive else value) for name, value in zip(self._class.attributes, self) if name not in ignore]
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


class File:
    """An .ifcdata that is open. `open()` makes it."""

    def __init__(self, path: Union[str, os.PathLike[str]], room: int = ROOM):
        """`room` is how many bytes of blocks stay in memory."""
        self._classes: dict[int, _Class] = {}
        self.units: dict[str, Entity] = {}  # ifcopenshell.util.unit keeps those of the project here
        self._out = (ctypes.c_uint32 * 1024)()
        self._session = _library.ifcdata_new(room)
        name = os.fspath(path).encode()
        self._number = _library.ifcdata_open(self._session, name, len(name))
        if self._number <= 0:
            try:
                _fail(self._session, self._number)
            finally:
                self.close()
        #: The schema with its addendum: IFC4X3_ADD2
        self.schema_identifier: str
        self.schema_identifier, self._count, self._last = self._ask(ABOUT)

    def close(self) -> None:
        if self._session:
            _library.ifcdata_free(self._session)
        self._session = 0

    def __enter__(self) -> File:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def __del__(self) -> None:
        if getattr(self, "_session", 0):
            self.close()

    def _ask(self, question: int, a: int = 0, b: int = 0, c: int = 0, text: bytes = b"") -> Any:
        if not self._session:
            raise RuntimeError("This file is closed")
        room = len(self._out)
        count = _library.ifcdata_ask(self._session, self._number, question, a, b, c, text, len(text), self._out, room)
        if count <= 0:
            _fail(self._session, count)
        if count > room:
            self._out = (ctypes.c_uint32 * (2 * count))()
            _library.ifcdata_answer(self._session, self._out, 2 * count)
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
        """The header of the .ifc that the file was made of."""
        values = self._ask(HEADER)
        description = ("description", "implementation_level")
        name = ("name", "time_stamp", "author", "organization", "preprocessor_version", "originating_system", "authorization")
        return SimpleNamespace(
            file_description=SimpleNamespace(zip(description, values)),
            file_name=SimpleNamespace(zip(name, values[2:])),
            file_schema=SimpleNamespace(schema_identifiers=(self.schema_identifier,)),
        )

    def types(self) -> tuple[str, ...]:
        """The classes that the file has entities of."""
        return self._ask(TYPES)

    def __len__(self) -> int:
        """How many entities there are."""
        return self._count

    def get_max_id(self) -> int:
        return self._last

    def _ids(self) -> Iterator[int]:
        part = 0
        while some := self._ask(IDS, part):
            yield from some
            part += 1

    def __iter__(self) -> Iterator[Entity]:
        """All entities, by id."""
        return map(self.by_id, self._ids())

    def __getitem__(self, key: Union[int, str]) -> Entity:
        return self.by_guid(key) if isinstance(key, str) else self.by_id(key)

    def by_id(self, id: int) -> Entity:
        return self._ask(BY_ID, id)

    def by_guid(self, guid: str) -> Entity:
        return self._ask(BY_GUID, text=guid.encode())

    def by_type(self, type: str, include_subtypes: bool = True) -> list[Entity]:
        """The entities of a class, and of those below it."""
        return list(self._ask(BY_TYPE, int(not include_subtypes), text=type.encode()))

    def count(self, type: str) -> int:
        """How many entities a class and those below it have. It reads nothing and makes no entity."""
        return self._ask(COUNT, text=type.encode())

    def page(self, type: str, start: int, stop: int) -> list[Entity]:
        """Some entities of a class and of those below it, in the order in which they are stored: for a list that shows a part."""
        return list(self._ask(PAGE, start, stop, text=type.encode()))

    def get_inverse(self, inst: Entity, allow_duplicate: bool = False, with_attribute_indices: bool = False) -> Any:
        """What refers to an entity. With `allow_duplicate` it is there for each time that it does, and with
        `with_attribute_indices` together with the position of the attribute that does."""
        found = () if inst._row == NO_ROW else self._ask(REFERENCES, inst._row)
        items = tuple(zip(found[::2], found[1::2])) if with_attribute_indices else found[::2]
        return items if allow_duplicate else set(items)

    def get_total_inverses(self, inst: Entity) -> int:
        return len(self.get_inverse(inst, allow_duplicate=True))

    def traverse(self, inst: Entity, max_levels: Optional[int] = None, breadth_first: bool = False) -> list[Entity]:
        """An entity with all that it refers to, up to a depth."""
        return list(self._ask(TRAVERSE, inst._row, NO_ROW if max_levels is None or max_levels < 0 else max_levels, int(breadth_first), inst._words))

    def write(self, path: Union[str, os.PathLike[str]]) -> int:
        """Writes the .ifc of this file, and gives its size."""
        if not self._session:
            raise RuntimeError("This file is closed")
        name = os.fspath(path).encode()
        size = _library.ifcdata_unpack(self._session, self._number, name, len(name))
        return size if size > 0 else _fail(self._session, size)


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
