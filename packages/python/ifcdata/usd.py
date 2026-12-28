# This file was generated with the assistance of an AI coding tool.
# SPDX-License-Identifier: LGPL-3.0-or-later
"""A model as a USD stage, and what any USD program changes in it as a draft of the .ifcdata.

    import ifcdata
    from ifcdata import usd

    file = ifcdata.open("house.ifcdata")
    stage = usd.Stage(file, "house")                     # makes house/stage.usda

A USD program opens stage.usda, and writes what it changes into mine.usda, the strongest layer: it moves a wall, gives it another
name, or makes it inactive. Then

    stage.put_aside("Wider terrace", who="Ann")          # that is a draft in the .ifcdata
    stage.sync("//server/house.ifcdata")                 # what others did is in the picture, and the draft on top of it
    stage.take()                                         # the draft is part of the model now

The .ifcdata has all of it. What IFC has no word for, a comment or a sphere, goes along with the draft as it was written. So the
USD files are only a picture: who has the .ifcdata can make them again on any computer. The layers of the stage are

    mine.usda       what somebody wants, and only a USD program or show() writes it
    follows.usdc    what IFC does because of that: the door in a wall that moves, and new shapes
    marks.usdc      a color on what others changed in the last sync
    model.usdc      each product of the model, with its place, its name and its simple attributes
    shapes.usdc     their shapes, which a stage loads when it needs them

A product is /Model/_ and the digits of its GlobalId as a UUID, so it stays the same prim when it gets another name or place. This
needs usd-core and ifcopenshell.

If the file has layers, each of them is a layer of the stage too, in the same order, and model.usdc is the base. The one with the title
"Fire" has two files:

    layers/Fire.usda            what the layer says, also if a stronger one covers that. Anybody can write into it
    layers/Fire.follows.usdc    what IFC does because of that. It is a sublayer of Fire.usda, so both go off together

customLayerData of Fire.usda has the title and the owner. A layer that is off has its files too, but stage.usda does not have it. Each
USD program has another way to keep a layer that is muted, and most forget it, so muting is only a look: the .ifcdata does not get it.
Then

    stage.layer("Fire")                                  # Fire.usda, to write into it
    stage.save(who="Cleo")                               # what is new there is in the layer Fire of the .ifcdata

Then a layer that somebody took out of stage.usda is off, and one that somebody put back is on. With layers the prims also have the
properties with one value: ifc:Pset_WallCommon:FireRating.
"""

from __future__ import annotations

import functools
import hashlib
import json
import multiprocessing
import os
import re
from collections.abc import Iterable, Iterator
from typing import Any, NamedTuple, Optional, Union

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.guid
import numpy as np
from ifcopenshell.util.placement import get_axis2placement, get_local_placement
from ifcopenshell.util.unit import calculate_unit_scale
from pxr import Gf, Sdf, Tf, Usd, UsdGeom, Vt

from . import Conflict, Draft, Entity, File, Layer, Said, Synced

__all__ = ["Aside", "Saved", "Stage", "path_of"]

MODEL, SHAPES = Sdf.Path("/Model"), Sdf.Path("/Shapes")
# a wall has its openings in its shape, and there are thousands of ports
UNSEEN = ("IfcFeatureElementSubtraction", "IfcPort")
MARK = (0.85, 0.55, 0.0)
PLACE, NAME, ACTIVE = "place", "Name", "active"
# USD has these in another way, or they are nothing that somebody would change there
OWN = frozenset(("GlobalId", "Name", "OwnerHistory"))
# what a prim has only to say what it is
KIND = ("ifc:globalId", "ifc:class", "purpose")


class Aside(NamedTuple):
    """What put_aside() or take() did."""

    #: What somebody has to decide first. If there is any, nothing changed
    conflicts: list[Conflict]
    #: The name of the draft that has all that is in mine.usda, or None if there is nothing
    draft: Optional[str]
    #: What of it is no change of the model. It goes along with the draft as it is
    left: list[str]


class Saved(NamedTuple):
    """What save() did."""

    #: What somebody has to decide first. If there is any, nothing changed
    conflicts: list[Conflict]
    #: The names of the layers that got something, or another place, or are on or off now
    layers: list[str]
    #: What is not in the .ifcdata, and why. What IFC has no word for stays with the layer as it was written
    left: list[str]


def path_of(guid: str) -> Sdf.Path:
    """The prim of the product with this GlobalId."""
    return MODEL.AppendChild(f"_{ifcopenshell.guid.expand(guid)}")


def _guid_of(name: str) -> str:
    try:
        return ifcopenshell.guid.compress(name[1:]) if len(name) == 33 else ""
    except ValueError:
        return ""


def _by_guid(file: File, guid: str) -> Optional[Entity]:
    try:
        return file.by_guid(guid)
    except RuntimeError:
        return None


def _by_id(file: File, id: int) -> Optional[Entity]:
    try:
        return file.by_id(id)
    except RuntimeError:
        return None


def _is_shown(one: Entity) -> bool:
    return not any(one.is_a(name) for name in UNSEEN)


def _placement(one: Entity) -> Optional[Entity]:
    """The placement of a product, if it is one that has numbers."""
    placement = one.ObjectPlacement
    return placement if placement and placement.is_a("IfcLocalPlacement") else None


class _Look:
    """How a file shows its products. The file does not change while this is there."""

    def __init__(self, file: File, has_sets: bool = False):
        self.file = file
        self._worlds: dict[int, Any] = {}
        self._has_sets = has_sets
        self._sets: dict[int, dict[str, Entity]] = {}

    def world(self, placement: Optional[Entity]) -> Any:
        if placement is None:
            return np.eye(4)
        known = self._worlds.get(placement.id())
        if known is None:
            if placement.is_a("IfcLocalPlacement"):
                known = self.world(placement.PlacementRelTo) @ get_axis2placement(placement.RelativePlacement)
            else:
                known = get_local_placement(placement)
            self._worlds[placement.id()] = known
        return known

    def place(self, one: Entity) -> Any:
        return self.world(one.ObjectPlacement)

    @staticmethod
    def own(one: Entity) -> Any:
        """Where it is in what it is placed in, or None."""
        placement = _placement(one)
        return get_axis2placement(placement.RelativePlacement) if placement else None

    def says(self, one: Entity) -> dict[str, Any]:
        """The attributes that have a text or a number, and such properties."""
        info = one.get_info(include_identifier=False)
        its = {NAME: one.Name, **{name: value for name, value in info.items() if name not in OWN and isinstance(value, (str, int, float))}}
        return its | {name: property.NominalValue.wrappedValue for name, property in self.sets(one).items()}

    def sets(self, one: Entity) -> dict[str, Entity]:
        """The properties of a product by the names that they have in USD, "Pset_WallCommon:FireRating", if the picture has them."""
        found: dict[str, Entity] = {}
        rels = [rel for rel in one.IsDefinedBy if rel.is_a("IfcRelDefinesByProperties")] if self._has_sets and hasattr(one, "IsDefinedBy") else ()
        for its in sorted((its for rel in rels if (its := rel.RelatingPropertyDefinition) and its.is_a("IfcPropertySet")), key=lambda its: its.id()):
            if its.id() not in self._sets:
                some = sorted((some for some in its.HasProperties or () if _has_one(some)), key=lambda some: -some.id())
                self._sets[its.id()] = {f"{_word(its.Name)}:{_word(some.Name)}": some for some in some}
            found = self._sets[its.id()] | found
        return found

    def value(self, one: Entity, name: str) -> Any:
        if ":" in name:
            property = self.sets(one).get(name)
            return property and property.NominalValue.wrappedValue
        return self.place(one) if name == PLACE else True if name == ACTIVE else getattr(one, name, None)

    def all(self, one: Entity) -> dict[str, Any]:
        """All that a picture has of a product, but for its shape."""
        return {PLACE: self.place(one), **self.says(one)}


def _has_one(property: Entity) -> bool:
    """Whether it is a property with one text or number."""
    return property.is_a("IfcPropertySingleValue") and property.NominalValue is not None and isinstance(property.NominalValue.wrappedValue, (str, int, float))


def _word(name: Optional[str]) -> str:
    """A name as a part of a name in USD."""
    word = re.sub(r"\W", "_", name or "_")
    word = f"_{word}" if word[0].isdigit() else word
    return word if Sdf.Path.IsValidIdentifier(word) else Tf.MakeValidIdentifier(word)


def _is_turned(one: Any, other: Any) -> bool:
    """Whether the axes are others. A USD program can calculate with fewer digits than IFC has."""
    return bool(np.abs(one[:3, :3] - other[:3, :3]).max() > 1e-6)


def _same(one: Any, other: Any) -> bool:
    """Whether two places are the same, but for what a calculation loses."""
    if one is None or other is None:
        return one is other
    return not _is_turned(one, other) and bool(np.abs(one[:3, 3] - other[:3, 3]).max() < 1e-9 * max(1000.0, np.abs(one[:3, 3]).max()))


#: Nothing is like this
_NOT = object()


def _alike(name: str, one: Any, other: Any) -> bool:
    if one is _NOT or other is _NOT:
        return False
    return _same(one, other) if name == PLACE else one == other


def _touched(file: File, ids: Iterable[int], has_sets: bool = False, more: Iterable[tuple[Entity, bool]] = ()) -> tuple[set[str], set[str]]:
    """The products that look other if these entities did, by GlobalId, and those of them that can have another shape. `more` are some
    with whether the shape did."""
    seen: dict[int, bool] = {}
    products: set[str] = set()
    shaped: set[str] = set()
    todo = [*((one, False) for id in ids if (one := _by_id(file, id))), *more]
    while todo:
        one, shape = todo.pop()
        id = one.id()
        if seen.get(id, False) >= shape and id in seen:
            continue
        seen[id] = shape
        if one.is_a("IfcOwnerHistory"):
            continue
        if one.is_a("IfcFeatureElementSubtraction"):
            todo += [(rel.RelatingBuildingElement, True) for rel in one.VoidsElements]
        elif one.is_a("IfcProduct"):
            products.add(one.GlobalId)
            if shape:
                shaped.add(one.GlobalId)
        elif one.is_a("IfcObjectPlacement"):
            todo += [(by, False) for by in file.get_inverse(one)]
        elif one.is_a("IfcRelVoidsElement"):
            todo.append((one.RelatingBuildingElement, True))
        elif shape and one.is_a("IfcRelAssociatesMaterial") or shape and one.is_a("IfcRelDefinesByType"):
            todo += [(of, True) for of in one.RelatedObjects]
        elif has_sets and one.is_a("IfcPropertySet"):
            todo += [(by, False) for by in file.get_inverse(one) if by.is_a("IfcRelDefinesByProperties")]
        elif has_sets and one.is_a("IfcRelDefinesByProperties"):
            todo += [(of, False) for of in one.RelatedObjects if of.is_a("IfcProduct")]
        elif one.is_a("IfcRoot") and not one.is_a("IfcTypeProduct"):
            continue
        else:
            # a point can be of a shape or of a placement: that is known one step later
            todo += [(by, by.is_a("IfcProductRepresentation") or by.is_a("IfcRepresentation") or shape) for by in file.get_inverse(one)]
            if one.is_a("IfcStyledItem") and one.Item:
                todo.append((one.Item, True))
            if one.is_a("IfcMaterialDefinitionRepresentation"):
                todo.append((one.RepresentedMaterial, True))
            elif one.is_a("IfcProductRepresentation") or one.is_a("IfcRepresentation"):
                todo += [(by, True) for by in file.get_inverse(one)]
    return products, shaped


def _other_members(one: File, other: File, ids: Iterable[int]) -> set[int]:
    """The ids of what has another material or type in the other file, because it is in another relation."""
    found: set[int] = set()
    for id in ids:
        rels = [rel for file in (one, other) if (rel := _by_id(file, id)) is not None and (rel.is_a("IfcRelAssociatesMaterial") or rel.is_a("IfcRelDefinesByType"))]
        some = [{of.id() for of in rel.RelatedObjects or ()} for rel in rels]
        is_other = len(rels) == 1 or len({rel[5] and rel[5].id() for rel in rels}) > 1
        found |= set().union(*some) if is_other else some[0] ^ some[1] if some else set()
    return found


def _shaped(file: File, ids: Iterable[int]) -> list[tuple[Entity, bool]]:
    return [(one, True) for id in ids if (one := _by_id(file, id)) is not None]


def _has_other_shape(was: Optional[Entity], one: Optional[Entity]) -> bool:
    """Whether a product that is there now had another one before, or was not there."""
    if one is None or not one.Representation:
        return one is not None and was is not None and bool(was.Representation)
    return was is None or not was.Representation or was.Representation.id() != one.Representation.id()


def _shape_of(look: _Look, guid: str) -> str:
    """All that the shape of a product is made of, but not where that is."""
    one, file = _by_guid(look.file, guid), look.file
    if one is None or not one.Representation:
        return ""
    some = [one, *(rel[5] for name in ("HasOpenings", "HasProjections") for rel in sorted(getattr(one, name, ()), key=lambda rel: rel.id()) if rel[5])]
    ids, others = ({of.id() for its in some if its[i] for of in file.traverse(its[i])} for i in (5, 6))
    ids = ids - others | {its.id() for its in some}
    lines = [line for line in file.part([one]).splitlines() if line[:1] != "#" or int(line[1 : line.index("=")]) not in ids]
    back = np.linalg.inv(look.place(one))
    return "\n".join([*lines, *(str(((back @ look.place(its)).round(9) + 0.0).tolist()) for its in some[1:])])


def _goes_with(file: File, one: Entity) -> list[Entity]:
    """What makes no sense any more without an element: its openings, and the relations that are only about it."""
    found = [one]
    for by in sorted(file.get_inverse(one), key=lambda by: by.id()):
        if not by.is_a("IfcRelationship"):
            continue
        lists = [value for value in by if isinstance(value, tuple) and one in value]
        if lists and all(any(other != one for other in value) for value in lists):
            continue
        found.append(by)
        if by.is_a("IfcRelVoidsElement") and by.RelatingBuildingElement == one and by.RelatedOpeningElement:
            found += _goes_with(file, by.RelatedOpeningElement)
    return list(dict.fromkeys(found))


def _comes_back(file: File, one: Entity) -> list[int]:
    """The ids of what comes back into a file with an element that is gone there: what went with it, but no relation that is about
    something that stays away."""
    some = [other for other in _goes_with(one.file, one) if _by_id(file, other.id()) is None]
    there = {other.id() for other in some if not other.is_a("IfcRelationship")}
    is_there = lambda other: not isinstance(other, Entity) or other.id() in there or _by_id(file, other.id()) is not None
    return [other.id() for other in some if other.id() in there or all(any(map(is_there, value)) if isinstance(value, tuple) else is_there(value) for value in other)]


def _follow(one: Entity) -> list[Entity]:
    """What fills the openings of an element, but is not placed in it: it goes along when that moves."""
    placement = one.ObjectPlacement
    found = []
    for rel in getattr(one, "HasOpenings", ()):
        opening = rel.RelatedOpeningElement
        for other in (opening, *(fills.RelatedBuildingElement for fills in opening.HasFillings)) if opening else ():
            if other is None:
                continue
            up = other.ObjectPlacement
            while up and up != placement:
                up = getattr(up, "PlacementRelTo", None)
            if not up and _placement(other):
                found.append(other)
    return found


def _property_of(look: _Look, one: Entity, name: str) -> tuple[Entity, Entity]:
    """The set and the property that a product has under a name, if they are only of this product."""
    property = look.sets(one).get(name)
    if property is None:
        raise ValueError("There is no such property")
    its = next(its for rel in one.IsDefinedBy if (its := getattr(rel, "RelatingPropertyDefinition", None)) and property in (getattr(its, "HasProperties", None) or ()))
    if sum(len(rel.RelatedObjects) for rel in look.file.get_inverse(its) if rel.is_a("IfcRelDefinesByProperties")) > 1 or look.file.get_total_inverses(property) > 1:
        raise ValueError("The property is of others too")
    return its, property


def _set(look: _Look, one: Entity, name: str, value: Any) -> None:
    """Gives a product an attribute or a property, by the name that it has in USD."""
    if ":" not in name:
        setattr(one, name, value)
        return
    _, property = _property_of(look, one, name)
    if value is None:
        look.file.remove(property)
    else:
        property.NominalValue = look.file.create_entity(property.NominalValue.is_a(), value)


def _depth(one: Entity) -> int:
    depth, up = 0, one.ObjectPlacement
    while up:
        depth, up = depth + 1, getattr(up, "PlacementRelTo", None)
    return depth


def _drop(file: File, one: Any) -> None:
    """Takes away what nothing refers to any more, and what only that referred to."""
    if not isinstance(one, Entity) or not one.id() or file.get_inverse(one):
        return
    values = list(one)
    file.remove(one)
    for value in values:
        _drop(file, value)


def _set_place(file: File, one: Entity, own: Any) -> None:
    """Puts a product to a place in what it is placed in. A number that is the same stays as it is."""
    placement = _placement(one)
    axes = placement.RelativePlacement
    old = get_axis2placement(axes)
    numbers = [float(was if abs(now - was) < 1e-9 * max(1000.0, abs(was)) else round(now, 9)) for was, now in zip(old[:3, 3], own[:3, 3])]
    turn = own if _is_turned(old, own) else old
    axis, across = ([round(float(value), 12) + 0.0 for value in turn[:3, i]] for i in (2, 0))
    if len(placement.PlacesObject) > 1 or file.get_total_inverses(axes) > 1 or not axes.is_a("IfcAxis2Placement3D"):
        new = file.create_entity(
            "IfcAxis2Placement3D",
            file.create_entity("IfcCartesianPoint", numbers),
            file.create_entity("IfcDirection", axis),
            file.create_entity("IfcDirection", across),
        )
        if len(placement.PlacesObject) > 1:
            one.ObjectPlacement = file.create_entity("IfcLocalPlacement", placement.PlacementRelTo, new)
        else:
            placement.RelativePlacement = new
            _drop(file, axes)
        return
    some = [("Location", "IfcCartesianPoint", numbers)]
    if turn is own:
        some += [("Axis", "IfcDirection", axis), ("RefDirection", "IfcDirection", across)]
    for name, type, value in some:
        part = getattr(axes, name)
        if part is not None and file.get_total_inverses(part) == 1:
            part[0] = value
        else:
            setattr(axes, name, file.create_entity(type, value))


# what the layers of a file say


class _Says(NamedTuple):
    """What a layer says, as a picture has it. What a picture does not show has a + before its name, and no value."""

    values: dict[str, dict[str, Any]]
    #: Of which the layer is the first that has them
    made: set[str]
    #: What is not there now, because something else is not: as it was when the layer said that
    lost: dict[str, tuple[_Look, Entity]]
    #: What that is in the file, by GlobalId and name
    units: dict[tuple[str, str], list[Said]]


class _Part(NamedTuple):
    """A layer of the file in the folder: what anybody can write, and what follows from that."""

    name: str
    stem: str
    says: Sdf.Layer
    follows: Sdf.Layer
    #: What was drawn, to know what somebody wrote since: the text, the values, who said them and when
    drawn: dict[str, Any]


class _Work(NamedTuple):
    """What somebody wrote into the file of a layer."""

    part: _Part
    #: All that the file says, and what of it is new and what is not there any more
    asked: dict[str, dict[str, Any]]
    new: dict[str, dict[str, Any]]
    undone: dict[str, set[str]]
    #: What the layer says before that
    says: _Says
    #: What somebody wants wherever others put it, and also if they took it away
    exact: set[str]
    left: list[str]
    #: What the model does not take of it
    refused: dict[tuple[str, str], Any]
    is_plain: bool


def _about(look: _Look, unit: Said) -> list[tuple[Entity, str]]:
    """The products that something in a layer is about, each with its name in the picture."""
    file, one = look.file, _by_id(look.file, unit.id)
    if one is None:
        return []
    name = unit.attribute
    if one.is_a("IfcProduct"):
        if name in (None, "Name", "ObjectPlacement"):
            name = {None: ACTIVE, "Name": NAME}.get(name, PLACE)
        elif name in OWN or name not in one._class.places or one.attribute_type(name).split()[0] in ("ENTITY", "AGGREGATE", "DERIVED"):
            name = f"+{name}"
        return [(one, name)] if _is_shown(one) else []
    which = None
    if one.is_a("IfcPropertySet"):
        some, which = [one], unit.member
    elif one.is_a("IfcRelDefinesByProperties"):
        some = [one.RelatingPropertyDefinition]
    elif one.is_a("IfcProperty"):
        some, which = [its for its in file.get_inverse(one) if its.is_a("IfcPropertySet")], one.id()
    else:
        return []
    found = []
    for its in some:
        ids = {its.id() for its in getattr(its, "HasProperties", None) or ()} if which is None else {which}
        of = [of for rel in file.get_inverse(its) if rel.is_a("IfcRelDefinesByProperties") for of in rel.RelatedObjects]
        if its != one and one.is_a("IfcRelDefinesByProperties"):
            of = [some for some in one.RelatedObjects if unit.member in (None, some.id())]
        for product in sorted({one for one in of if one.is_a("IfcProduct") and _is_shown(one)}, key=lambda one: one.id()):
            found += [(product, name) for name, property in look.sets(product).items() if property.id() in ids]
    return found


def _seeds(file: File, units: Iterable[Said]) -> Iterator[tuple[Entity, bool]]:
    """The entities that something in a layer is about, for _touched()."""
    for unit in units:
        one, member = _by_id(file, unit.id), unit.member and _by_id(file, unit.member)
        if one is not None:
            yield one, bool(unit.attribute) and unit.attribute in one._class.inverses
            if member:
                yield member, one.is_a("IfcRelAssociatesMaterial") or one.is_a("IfcRelDefinesByType")


def _parts_of(one: File, other: File, units: Iterable[Said]) -> set[int]:
    """The ids of what is not the same in two files, of all that belongs to what is said. Something else can use it too."""
    found = set()
    for unit in units:
        texts: dict[int, list[str]] = {}
        for file in (one, other):
            its = _by_id(file, unit.id)
            if its is None or its.is_a("IfcRelationship"):
                continue
            values = [getattr(its, name) for name in its._class.attributes if unit.attribute in (None, name)] if unit.member is None else [_by_id(file, unit.member)]
            for part in (part for value in values for some in (value if isinstance(value, tuple) else (value,)) if isinstance(some, Entity) and some.id() for part in file.traverse(some)):
                texts.setdefault(part.id(), []).append(part.to_string())
        found |= {id for id, some in texts.items() if len({*some}) > 1 or len(some) % 2}
    return found


def _plain(values: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """As JSON can have it."""
    return {guid: {name: value.ravel().tolist() if name == PLACE else value for name, value in its.items()} for guid, its in values.items()}


def _rich(values: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {guid: {name: np.array(value).reshape(4, 4) if name == PLACE else value for name, value in its.items()} for guid, its in values.items()}


def _hash(text: str) -> str:
    return text and hashlib.sha256(text.encode()).hexdigest()


def _stem_of(title: str) -> str:
    """A title as the name of a file that each system can have."""
    stem = " ".join(re.sub(r'[\x00-\x1f<>"?*]', "", re.sub(r"[\\/|:]+", "-", title)).split())[:60].rstrip(". ")
    return stem if stem and not re.match(r"(?i)(con|prn|aux|nul|com\d|lpt\d)(\.|$)", stem) else f"Layer {stem}".strip()


# USD


@functools.lru_cache(4096)
def _real(path: str) -> str:
    """The one name of a file that has more of them."""
    return os.path.normcase(os.path.realpath(path))


def _matrix(place: Any) -> Gf.Matrix4d:
    return Gf.Matrix4d(*(float(value) for value in place.T.ravel()))


def _place_of(matrix: Gf.Matrix4d) -> Any:
    return np.array(matrix).T


_TYPES = ((bool, Sdf.ValueTypeNames.Bool), (int, Sdf.ValueTypeNames.Int64), (float, Sdf.ValueTypeNames.Double), (str, Sdf.ValueTypeNames.String))


def _put(prim: Sdf.PrimSpec, name: str, value: Any) -> None:
    """Gives a prim what a picture has under this name."""
    if name == ACTIVE:
        prim.active = value
    elif name == NAME:
        prim.SetInfo("displayName", value or "")
    elif name == PLACE:
        _attribute(prim, "xformOp:transform", Sdf.ValueTypeNames.Matrix4d, _matrix(value))
        _attribute(prim, "xformOpOrder", Sdf.ValueTypeNames.TokenArray, Vt.TokenArray(["xformOp:transform"]), Sdf.VariabilityUniform)
    elif value is None:
        _attribute(prim, f"ifc:{name}", Sdf.ValueTypeNames.String, Sdf.ValueBlock())
    else:
        _attribute(prim, f"ifc:{name}", next(type for of, type in _TYPES if isinstance(value, of)), value)


def _attribute(prim: Sdf.PrimSpec, name: str, type: Sdf.ValueTypeName, value: Any, variability: Any = Sdf.VariabilityVarying) -> None:
    spec = prim.properties.get(name)
    if spec is not None and spec.typeName != type:
        del prim.properties[name]
        spec = None
    if spec is None:
        spec = Sdf.AttributeSpec(prim, name, type, variability)
    if name.startswith("ifc:"):
        spec.custom = True
    spec.default = value


def _is_place(name: str) -> bool:
    return name == "xformOpOrder" or name.startswith("xformOp:")


def _prune(layer: Sdf.Layer, path: Sdf.Path) -> None:
    """Takes a prim out of a layer if it says nothing."""
    while path != Sdf.Path.absoluteRootPath:
        prim, above = layer.GetPrimAtPath(path), path.GetParentPath()
        if prim.properties or prim.nameChildren or prim.specifier != Sdf.SpecifierOver or set(prim.ListInfoKeys()) - {"specifier"}:
            return
        del layer.GetPrimAtPath(above).nameChildren[path.name]
        path = above


def _text(layer: Sdf.Layer) -> str:
    """A layer as a text, or nothing if it is empty."""
    text = layer.ExportToString()
    return "" if text == Sdf.Layer.CreateAnonymous(".usda").ExportToString() else text


class Stage:
    """A folder with a USD stage of a file. If there is one already, only what the file did since then is made again."""

    def __init__(self, file: File, folder: Union[str, os.PathLike[str]], shapes: bool = True):
        self.file = file
        self.folder = os.path.abspath(os.fspath(folder))
        #: What a USD program opens
        self.path = os.path.join(self.folder, "stage.usda")
        self._has_shapes = shapes
        self.mine, self._follows, self._marks, self._model, self._shapes = (
            self._layer(name) for name in ("mine.usda", "follows.usdc", "marks.usdc", "model.usdc", "shapes.usdc")
        )
        if not os.path.exists(self.path):
            top = Sdf.Layer.CreateAnonymous(".usda")
            top.subLayerPaths = [f"./{os.path.basename(layer.realPath)}" for layer in (self.mine, self._follows, self._marks, self._model)]
            top.defaultPrim = MODEL.name
            top.pseudoRoot.SetInfo("upAxis", "Z")
            # the numbers are the ones of the IFC, so none of them changes on its way
            top.pseudoRoot.SetInfo("metersPerUnit", float(calculate_unit_scale(file)))
            top.Export(self.path)
        project = file.by_type("IfcProject")[0]
        self._of = f"{project.GlobalId} {file.header.file_name.time_stamp}"
        info = self._model.customLayerData
        self._draft: str = info.get("ifcdata:draft", "")
        # what mine.usda was when it was put aside, and which draft of which version the picture has
        self._mine: str = info.get("ifcdata:mine", "")
        self._has: str = info.get("ifcdata:has", "")
        # the version of the picture, and the file as it was in it
        self._version: str = info.get("ifcdata:version", "")
        self._seen: Optional[File] = None
        # the layers of the file that the picture has, the weakest first, and which of them are on
        self._parts: dict[str, _Part] = {}
        self._past: dict[str, _Look] = {}
        self._on: list[str] = []
        for name, stem, is_on in json.loads(info.get("ifcdata:layers", "[]")):
            if os.path.exists(os.path.join(self.folder, "layers", f"{stem}.usda")):
                self._parts[name] = self._part(name, stem)
                self._on += [name] * is_on
        if info.get("ifcdata:of") == self._of and self._version in self._versions():
            self._seen = file.at(self._version)
        self.update()

    def _layer(self, name: str) -> Sdf.Layer:
        path = os.path.join(self.folder, name)
        if os.path.exists(path):
            return Sdf.Layer.FindOrOpen(path)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        layer = Sdf.Layer.Find(path) or Sdf.Layer.CreateNew(path)
        layer.Clear()
        layer.Save(True)
        return layer

    def _part(self, name: str, stem: str) -> _Part:
        says, follows = self._layer(f"layers/{stem}.usda"), self._layer(f"layers/{stem}.follows.usdc")
        return _Part(name, stem, says, follows, json.loads(follows.customLayerData.get("ifcdata:drawn", "{}")))

    def layer(self, layer: Union[Layer, str]) -> Sdf.Layer:
        """The USD file of a layer of the file: a Layer, its name, or its title. What somebody writes into it goes into that layer with
        save()."""
        name = layer if isinstance(layer, str) else layer.name
        found = [self._parts[one.name].says for one in self.file.layers if name in (one.name, one.title) and one.name in self._parts]
        if len(found) != 1:
            raise RuntimeError(f"There are two layers '{name}': use the name" if found else f"This stage has no layer '{name}'")
        return found[0]

    @property
    def draft(self) -> Optional[Draft]:
        """The draft that mine.usda shows, as it was at the last put_aside() or show()."""
        return self._find(self._draft) if self._draft else None

    def _find(self, name: str) -> Optional[Draft]:
        return next((one for one in self.file.drafts if one.name == name), None)

    def _is_on_top(self, draft: Draft) -> bool:
        """Whether it was made on what the model is now."""
        versions = self._versions()
        return draft.version == versions[-1] or len(versions) == 1

    def _versions(self) -> list[str]:
        return ["", *(one.name for one in self.file.versions)]

    # the picture of the model

    def update(self) -> bool:
        """Makes the picture as the last save of the file is, for a program that changed the file itself. But if somebody wrote something
        that is not in the file yet, the picture stays as it was, until put_aside() for mine.usda, and save() for the file of a layer.
        Gives whether it is up to date."""
        self._read()
        known, waits = self._digest() == self._mine, bool(self._written() or self._stacked() is not None)
        if self._seen and (waits or not known):
            return False
        self._refresh()
        if known:
            self._show()
        # files that were there before this stage can have something too
        return known and not self._written() and self._stacked() is None

    def _read(self) -> None:
        for name in [name for name, part in self._parts.items() if not os.path.exists(part.says.realPath)]:
            # somebody took the file away, and gets a new one
            del self._parts[name]
        for layer in (self.mine, *(part.says for part in self._parts.values()), *([Sdf.Layer.FindOrOpen(self.path)] if self._parts else ())):
            # a program in this process can have changes of the layer that are not on the disk
            if layer.dirty:
                layer.Save()
            else:
                layer.Reload(True)

    def _digest(self) -> str:
        return _hash(_text(self.mine))

    def _refresh(self, ids: Optional[Iterable[int]] = None) -> set[str]:
        """Makes the picture again of what changed, and gives the GlobalIds of that. `ids` are the entities that did, or else it is
        what the saves since the version of the picture changed."""
        versions = self._versions()
        now, before = self.file.at(versions[-1]), self._seen
        stack, had = now.layers, before.layers if before else []
        # without layers the base is the model
        base, old = (one.look([]) if one and layers else one for one, layers in ((now, stack), (before, had)))
        changed: set[str] = set()
        shaped: set[str] = set()
        if ids is None and self._version in versions:
            since = versions[versions.index(self._version) + 1 :]
            ids = {edit["id"] for name in since for action in self.file.edits(name) for edit in action["edits"]}
        if before is None or ids is None:
            for layer in (self._model, self._shapes, self._follows, self._marks):
                layer.Clear()
            some = [one for one in base.by_type("IfcProduct") if _is_shown(one)]
            changed, shaped = {one.GlobalId for one in some}, {one.GlobalId for one in some if one.Representation}
            self._has = ""
        else:
            # what a layer says can be what the base says too, and then no edit has that
            is_new = ids or self._version != versions[-1]
            units = [unit for file, layers in ((before, had), (now, stack)) for layer in layers for unit in file.says(layer)] if is_new else []
            more = {*ids, *_parts_of(old, base, units), *({*old._ids()} ^ {*base._ids()} if units else ())}
            members = _other_members(old, base, more)
            for file in (old, base):
                products, others = _touched(file, more, bool(stack), [*_seeds(file, units), *_shaped(file, members)])
                changed |= products
                shaped |= others
            shaped |= {guid for guid in changed if _has_other_shape(_by_guid(old, guid), _by_guid(base, guid))}
            if units:
                shaped = {guid for guid in shaped if _shape_of(_Look(old), guid) != _shape_of(_Look(base), guid)}
            if bool(stack) != bool(had):
                # only a picture with layers has the properties
                changed |= {one.GlobalId for file in (old, base) for one in file.by_type("IfcProduct")}
        look = _Look(base, bool(stack))
        with Sdf.ChangeBlock():
            root = self._model.GetPrimAtPath(MODEL) or Sdf.CreatePrimInLayer(self._model, MODEL)
            if root.specifier != Sdf.SpecifierDef:
                root.specifier, root.typeName = Sdf.SpecifierDef, "Xform"
            for guid in changed:
                one = _by_guid(base, guid)
                if one is not None and _is_shown(one):
                    self._draw(self._model, look, one)
                elif self._model.GetPrimAtPath(path_of(guid)):
                    del root.nameChildren[path_of(guid).name]
        self._shape(base, shaped, self._shapes, self._model)
        is_drawn = before is not None and self._version == versions[-1] and all(part.drawn.get("is_plain") for part in self._parts.values())
        if (stack or self._parts) and not (is_drawn and [*self._parts] == [layer.name for layer in stack]):
            self._draw_stack(now)
        if before and ids is not None and stack:
            # and what looks other with all layers
            changed = {guid for file in (before, now) for guid in _touched(file, ids, True)[0]}
        for file in {old, base, before} - {now, None}:
            file.close()
        self._seen, self._version = now, versions[-1]
        self._remember()
        return changed

    def _remember(self) -> None:
        its = {"of": self._of, "version": self._version, "draft": self._draft, "mine": self._mine, "has": self._has}
        its = {f"ifcdata:{name}": value for name, value in its.items()}
        if self._parts:
            its["ifcdata:layers"] = json.dumps([[name, part.stem, name in self._on] for name, part in self._parts.items()])
        if self._model.customLayerData != its:
            self._model.customLayerData = its
        for layer in (self._shapes, self._follows, self._marks, self._model):
            layer.Save()

    @staticmethod
    def _draw(layer: Sdf.Layer, look: _Look, one: Entity) -> None:
        """Defines the prim of a product with all that a picture has of it."""
        prim = Sdf.CreatePrimInLayer(layer, path_of(one.GlobalId))
        for name in list(prim.properties.keys()):
            del prim.properties[name]
        Stage._define(prim, one)
        if prim.hasPayloads and not one.Representation:
            prim.ClearPayloadList()
        for name, value in look.all(one).items():
            _put(prim, name, value)

    @staticmethod
    def _define(prim: Sdf.PrimSpec, one: Entity) -> None:
        prim.specifier, prim.typeName = Sdf.SpecifierDef, "Xform"
        _attribute(prim, "ifc:globalId", Sdf.ValueTypeNames.String, one.GlobalId, Sdf.VariabilityUniform)
        _attribute(prim, "ifc:class", Sdf.ValueTypeNames.Token, one.is_a(), Sdf.VariabilityUniform)
        if one.is_a("IfcSpace") or one.is_a("IfcSpatialZone"):
            # it is around what is in it
            _attribute(prim, "purpose", Sdf.ValueTypeNames.Token, "guide", Sdf.VariabilityUniform)

    def _shape(self, file: File, guids: Iterable[str], to: Sdf.Layer, layer: Sdf.Layer, under: Sdf.Path = SHAPES) -> None:
        """Makes the shapes of products in one layer, and lets their prims in another one load them."""
        if not self._has_shapes:
            return
        there = [one for guid in guids if (one := _by_guid(file, guid)) is not None and _is_shown(one)]
        some = [one for one in there if one.Representation]
        done = self._make_shapes(file, some, to, layer, under) if some else set()
        for one in there:
            if one.GlobalId not in done:
                # it has none, or none any more
                self._load(Sdf.CreatePrimInLayer(layer, path_of(one.GlobalId)), [])

    @staticmethod
    def _load(prim: Sdf.PrimSpec, some: list[Sdf.Payload]) -> None:
        prim.payloadList.ClearEditsAndMakeExplicit()
        prim.payloadList.explicitItems = some

    def _make_shapes(self, file: File, some: list[Entity], to: Sdf.Layer, layer: Sdf.Layer, under: Sdf.Path) -> set[str]:
        look = _Look(file)
        places = {one.GlobalId: look.place(one) for one in some}
        ifc = ifcopenshell.file.from_string(file.part(some))
        settings = ifcopenshell.geom.settings()
        settings.set("convert-back-units", True)
        iterator = ifcopenshell.geom.iterator(settings, ifc, multiprocessing.cpu_count(), include=[ifc.by_id(one.id()) for one in some])
        done = set()
        asset = "" if to == layer else f"./{os.path.basename(to.realPath)}"
        if iterator.initialize():
            while True:
                shape = iterator.get()
                guid = shape.guid
                # most often it is the place of the product, and then nothing changes
                place = np.array(shape.transformation.matrix).reshape((4, 4), order="F")
                rest = np.linalg.inv(places[guid]) @ place
                verts = np.array(shape.geometry.verts).reshape(-1, 3)
                if not _same(rest, np.eye(4)):
                    verts = verts @ rest[:3, :3].T + rest[:3, 3]
                if len(verts) and len(shape.geometry.faces):
                    done.add(guid)
                    with Sdf.ChangeBlock():
                        path = under.AppendChild(path_of(guid).name)
                        self._mesh(to, path, verts, shape.geometry)
                        self._load(Sdf.CreatePrimInLayer(layer, path_of(guid)), [Sdf.Payload(asset, path)])
                if not iterator.next():
                    break
        return done

    @staticmethod
    def _mesh(layer: Sdf.Layer, path: Sdf.Path, verts: Any, geometry: Any) -> None:
        above = Sdf.CreatePrimInLayer(layer, path)
        above.specifier = Sdf.SpecifierDef
        root = layer.GetPrimAtPath(path.GetParentPath())
        # nobody sees it here, only where a product has it
        root.specifier = Sdf.SpecifierClass
        prim = Sdf.CreatePrimInLayer(layer, path.AppendChild("Shape"))
        for name in list(prim.properties.keys()):
            del prim.properties[name]
        prim.specifier, prim.typeName = Sdf.SpecifierDef, "Mesh"
        faces = np.array(geometry.faces, dtype=np.int32)
        types = Sdf.ValueTypeNames
        _attribute(prim, "points", types.Point3fArray, Vt.Vec3fArray.FromNumpy(verts.astype(np.float32)))
        _attribute(prim, "faceVertexIndices", types.IntArray, Vt.IntArray.FromNumpy(faces))
        _attribute(prim, "faceVertexCounts", types.IntArray, Vt.IntArray(len(faces) // 3, 3))
        _attribute(prim, "extent", types.Float3Array, Vt.Vec3fArray([Gf.Vec3f(*map(float, end)) for end in (verts.min(axis=0), verts.max(axis=0))]))
        _attribute(prim, "subdivisionScheme", types.Token, "none", Sdf.VariabilityUniform)
        colors = [tuple(one.diffuse.components) if hasattr(one.diffuse, "components") else tuple(one.diffuse) for one in geometry.materials]
        of = np.array(geometry.material_ids, dtype=np.int32)
        if len(colors):
            alike = len(colors) == 1 or not len(of)
            table = np.array([*colors, (0.8, 0.8, 0.8)], dtype=np.float32)
            _attribute(prim, "primvars:displayColor", types.Color3fArray, Vt.Vec3fArray.FromNumpy(table[:1] if alike else table[of]))
            prim.properties["primvars:displayColor"].SetInfo("interpolation", "constant" if alike else "uniform")

    # the layers of the file

    def _levels(self, file: File) -> Iterator[tuple[Layer, list[_Look], _Look]]:
        """Each layer, the weakest first: the base and then the model with each layer that is on below it, and the model with it on top."""
        on: list[Layer] = []
        below = [_Look(file.look([]), True)]
        try:
            for layer in file.layers:
                there = _Look(file.look([*on, layer]), True)
                yield layer, below, there
                if layer.on:
                    on.append(layer)
                    below.append(there)
                else:
                    there.file.close()
        finally:
            for look in (*below, *self._past.values()):
                look.file.close()
            self._past.clear()

    def _at(self, version: str) -> _Look:
        if version not in self._past:
            self._past[version] = _Look(self.file.at(version), True)
        return self._past[version]

    def _says(self, layer: Layer, below: list[_Look], there: _Look) -> _Says:
        """What a layer says, also if a stronger one covers that. A value is how it is with the layer on top."""
        under, all = below[-1], there.file.says(layer)
        by_id: dict[int, list[Said]] = {}
        for unit in all:
            by_id.setdefault(unit.id, []).append(unit)
        values: dict[str, dict[str, Any]] = {}
        units: dict[tuple[str, str], list[Said]] = {}
        made: set[str] = set()
        lost: dict[str, tuple[_Look, Entity]] = {}
        for unit in all:
            for guid, name in dict.fromkeys((one.GlobalId, name) for one, name in _about(there, unit) or _about(under, unit) or _about(self._at(unit.version), unit)):
                look, one = there, _by_guid(there.file, guid)
                is_there, is_new = one is not None, not any(_by_guid(some.file, guid) is not None for some in below)
                if not is_there:
                    # then it is as it was when the layer said it
                    look = self._at(unit.version)
                    one = _by_guid(look.file, guid)
                if name == ACTIVE and one is None:
                    its: dict[str, Any] = {ACTIVE: False}
                elif name == ACTIVE and is_new:
                    its = look.all(one)
                    if is_there:
                        made.add(guid)
                    else:
                        lost[guid] = look, one
                elif name == ACTIVE:
                    its = {ACTIVE: True} if is_there else {"+there": None}
                elif name[0] == "+" or one is None:
                    its = {f"+{name.lstrip('+')}": None}
                else:
                    its = {name: look.value(one, name)}
                values.setdefault(guid, {}).update(its)
                for name in its:
                    units.setdefault((guid, name), []).append(unit)
        for guid, its in values.items():
            if guid in made or its.get(ACTIVE) is False and _by_guid(under.file, guid) is not None:
                along = self._goes_along(under if ACTIVE in its else there, there, guid, by_id)
                for name in its if guid in made else (ACTIVE,):
                    units[guid, name] += along
        for guid in [guid for guid, its in values.items() if PLACE in its]:
            one, was = _by_guid(there.file, guid), _by_guid(under.file, guid)
            if one is None or was is None or PLACE not in values[guid]:
                continue
            shift = there.place(one) @ np.linalg.inv(under.place(was))
            for other in _follow(was) if not _same(shift, np.eye(4)) else ():
                # it stands in the wall, and is there because of that
                to, along = _by_guid(there.file, other.GlobalId), [unit for unit in by_id.get(other.id(), ()) if unit.attribute == "ObjectPlacement"]
                if to is None or not along or not _same(there.place(to), shift @ under.place(other)):
                    continue
                units[guid, PLACE] += along
                if units.pop((other.GlobalId, PLACE), None):
                    del values[other.GlobalId][PLACE]
        return _Says({guid: its for guid, its in values.items() if its}, made, lost, units)

    @staticmethod
    def _goes_along(look: _Look, there: _Look, guid: str, by_id: dict[int, list[Said]]) -> list[Said]:
        """What a layer says only because it made a product or took it away: of its openings, and of relations."""
        goes = _goes_with(look.file, look.file.by_guid(guid))
        found = [unit for other in goes[1:] for unit in by_id.get(other.id(), ())]
        for rel in goes if look is not there else ():
            for other in (one for value in rel for one in (value if isinstance(value, tuple) else (value,)) if rel.is_a("IfcRelationship") and isinstance(one, Entity)):
                its = _by_id(there.file, other.id())
                for unit in by_id.get(other.id(), ()) if its is not None else ():
                    if unit.attribute in other._class.inverses and rel in getattr(other, unit.attribute) and not getattr(its, unit.attribute):
                        found.append(unit)
        return list(dict.fromkeys(found))

    def _draw_stack(self, now: File) -> None:
        """Makes the files of the layers again where they have to say something else, and puts them into stage.usda. A file that somebody
        wrote into waits for save()."""
        order = self._stacked()
        self._name_parts(now.layers, {part.name for part in self._written()})
        waits = {part.name for part in self._written()}
        # what a stage has with all layers so far: whether a product is defined, whether it is active, and its values
        state: dict[str, tuple[bool, bool, dict[str, Any]]] = {}
        for layer, below, there in self._levels(now):
            says = self._says(layer, below, there)
            under, units = below[-1], there.file.says(layer)
            ids = {*there.file._ids()} ^ {*under.file._ids()} | _parts_of(under.file, there.file, units)
            changed, shaped = {*says.values}, set()
            members = _other_members(under.file, there.file, {*ids, *(unit.id for unit in units)})
            for look in (under, there):
                products, others = _touched(look.file, ids, True, [*_seeds(look.file, units), *_shaped(look.file, members)])
                changed |= products
                shaped |= others
            follows: dict[str, dict[str, Any]] = {}
            defined: set[str] = set()
            shapes: dict[str, str] = {}
            for guid in sorted(changed):
                was, one = _by_guid(under.file, guid), _by_guid(there.file, guid)
                if not _is_shown(was if one is None else one) if was is not None or one is not None else guid not in says.values:
                    continue
                if guid not in state:
                    first = _by_guid(below[0].file, guid)
                    state[guid] = (True, True, below[0].all(first)) if first is not None else (False, True, {})
                is_defined, is_active, its = state[guid]
                said = says.values.get(guid, {})
                if self._has_shapes and one is not None and (guid in shaped or _has_other_shape(was, one)):
                    shape = _shape_of(there, guid)
                    if shape != _shape_of(under, guid) or was is None and is_defined:
                        shapes[guid] = _hash(shape)
                is_active = said.get(ACTIVE, is_active)
                its = its | {name: value for name, value in said.items() if name != ACTIVE and name[0] != "+"}
                more: dict[str, Any] = {}
                if one is None:
                    if (is_defined or guid in says.made) and is_active:
                        more[ACTIVE] = is_active = False
                else:
                    has = there.all(one)
                    if not is_defined and guid not in says.made:
                        defined.add(guid)
                        its = {name: _NOT for name in its}
                    if not is_active:
                        more[ACTIVE] = True
                    more |= {name: value for name, value in has.items() if not _alike(name, its.get(name, _NOT), value)}
                    more |= {name: None for name, value in its.items() if name not in has and value is not None}
                    is_defined, is_active, its = True, True, has
                if more:
                    follows[guid] = more
                if layer.on:
                    state[guid] = is_defined, is_active, its
            if layer.name not in waits:
                part = self._parts[layer.name]
                self._fill(part, layer, says, there)
                self._fill_follows(part, there, follows, defined, shapes)
        if order is None:
            self._put_in_stage(now.layers)

    def _name_parts(self, layers: list[Layer], waits: set[str]) -> None:
        """Gives each layer a file with its title as the name. If two have the same, one of them also has digits of its own."""
        parts, self._parts = self._parts, {}
        names = {layer.name: [stem := _stem_of(layer.title), f"{stem} {layer.name[:8]}", f"{stem} {layer.name}"] for layer in layers}
        keep = {name: part for name, part in parts.items() if name in waits or part.stem in names.get(name, ())}
        for name, part in parts.items():
            for file in (part.says, part.follows) if name not in keep else ():
                try:
                    os.remove(file.realPath)
                except OSError:
                    # another program has it open, and it is in no stage any more
                    pass
        used = {part.stem.casefold() for part in keep.values()}
        for layer in layers:
            part = keep.get(layer.name)
            for stem in names[layer.name] if part is None else ():
                if stem.casefold() in used:
                    continue
                part = self._part(layer.name, stem)
                if part.says.customLayerData.get("ifcdata", {}).get("layer", layer.name) == layer.name:
                    break
            used.add(part.stem.casefold())
            self._parts[layer.name] = part
        # what somebody wrote for a layer that is not in the file any more stays
        self._parts |= {name: part for name, part in keep.items() if name not in self._parts}
        self._on = [layer.name for layer in layers if layer.on]

    def _kept(self, part: _Part, layer: Layer) -> str:
        """What is in the file of a layer and has no word in IFC. The layer has it as its text, if no other program has one there."""
        return layer.text if not layer.text or layer.text.startswith("#usda") else part.drawn.get("rest", "")

    def _fill(self, part: _Part, layer: Layer, says: _Says, there: _Look) -> None:
        kept = self._kept(part, layer)
        new = Sdf.Layer.CreateAnonymous(".usda")
        if kept:
            new.ImportFromString(kept)
        with Sdf.ChangeBlock():
            for guid, its in sorted(says.values.items()):
                prim = Sdf.CreatePrimInLayer(new, path_of(guid))
                if guid in says.made:
                    self._define(prim, there.file.by_guid(guid))
                elif guid in says.lost:
                    self._define(prim, says.lost[guid][1])
                    prim.specifier = Sdf.SpecifierOver
                for name in sorted(its):
                    if name[0] != "+":
                        _put(prim, name, its[name])
                if more := [name[1:] for name in sorted(its) if name[0] == "+"]:
                    prim.SetInfo("customData", {**prim.customData, "ifcdata": {**prim.customData.get("ifcdata", {}), "says": Vt.StringArray(more)}})
        self._sign(part, layer, new)
        facts = [sorted(says.made), sorted(says.lost), layer.title, layer.owner, kept]
        is_same = part.drawn.get("is_plain") and part.drawn["facts"] == facts and self._is_like(_rich(part.drawn["values"]), says.values)
        if not is_same and new.ExportToString() != part.says.ExportToString():
            part.says.TransferContent(new)
        part.says.Save()
        self._note(part, says, facts, kept)

    def _sign(self, part: _Part, layer: Layer, new: Sdf.Layer) -> None:
        """Whose it is, for people and for this program, and what another program keeps of a layer as such."""
        for name in part.says.pseudoRoot.ListInfoKeys():
            if name not in ("subLayers", "subLayerOffsets", "customLayerData"):
                new.pseudoRoot.SetInfo(name, part.says.pseudoRoot.GetInfo(name))
        new.customLayerData = {**part.says.customLayerData, "ifcdata": {"layer": layer.name, "title": layer.title, "owner": layer.owner}}
        new.subLayerPaths = [f"./{part.stem}.follows.usdc", *new.subLayerPaths]
        new.defaultPrim = MODEL.name
        new.pseudoRoot.SetInfo("upAxis", "Z")
        new.pseudoRoot.SetInfo("metersPerUnit", float(calculate_unit_scale(self.file)))

    @staticmethod
    def _note(part: _Part, says: _Says, facts: list[Any], rest: str, is_plain: bool = True) -> None:
        """Keeps what is in the file of a layer now. So what is other there later is what somebody wrote."""
        when = {f"{guid} {name}": [some[0].who, str(some[0].when)] for (guid, name), some in says.units.items() if some}
        part.drawn.update(text=_hash(part.says.ExportToString()), values=_plain(says.values), when=when, facts=facts, rest=rest, is_plain=is_plain)
        text = json.dumps(part.drawn)
        if part.follows.customLayerData.get("ifcdata:drawn") != text:
            part.follows.customLayerData = {"ifcdata:drawn": text}
        part.follows.Save()

    def _fill_follows(self, part: _Part, there: _Look, follows: dict[str, dict[str, Any]], defined: set[str], shapes: dict[str, str]) -> None:
        its, had = part.follows, part.drawn.get("shapes", {})
        said = _hash(json.dumps([_plain(follows), sorted(defined)]))
        if (said, shapes) == (part.drawn.get("follows"), had):
            return
        under = Sdf.Path(f"/Shapes_{part.name[:8]}")
        with Sdf.ChangeBlock():
            if its.GetPrimAtPath(MODEL):
                del its.pseudoRoot.nameChildren[MODEL.name]
            for guid, sign in had.items():
                if shapes.get(guid) != sign and its.GetPrimAtPath(path := under.AppendChild(path_of(guid).name)):
                    del its.GetPrimAtPath(under).nameChildren[path.name]
            for guid, says in follows.items():
                prim = Sdf.CreatePrimInLayer(its, path_of(guid))
                if guid in defined:
                    self._define(prim, there.file.by_guid(guid))
                for name, value in says.items():
                    _put(prim, name, value)
            for guid, sign in shapes.items():
                if had.get(guid) == sign:
                    path = under.AppendChild(path_of(guid).name)
                    self._load(Sdf.CreatePrimInLayer(its, path_of(guid)), [Sdf.Payload("", path)] if its.GetPrimAtPath(path) else [])
        self._shape(there.file, [guid for guid, sign in shapes.items() if had.get(guid) != sign], its, its, under)
        part.drawn.update(follows=said, shapes=shapes)
        its.customLayerData = {"ifcdata:drawn": json.dumps(part.drawn)}
        its.Save()

    # who has which place in stage.usda

    def _path(self, root: Sdf.Layer, path: str) -> str:
        return _real(root.ComputeAbsolutePath(path))

    def _put_in_stage(self, layers: list[Layer]) -> None:
        """Lets stage.usda have the layers that are on, in their order. What else somebody put there stays."""
        root = Sdf.Layer.FindOrOpen(self.path)
        info = dict(root.customLayerData)
        ours = {self._path(root, path) for name in ("on", "off") for path in info.get("ifcdata", {}).get(name, ())}
        some = [layer for layer in reversed(layers) if layer.name in self._parts]
        on, off = ([f"./layers/{self._parts[layer.name].stem}.usda" for layer in some if layer.on == is_on] for is_on in (True, False))
        ours |= {self._path(root, path) for path in (*on, *off)}
        paths = list(root.subLayerPaths)
        places = [i for i, path in enumerate(paths) if self._path(root, path) in ours]
        if len(places) == len(on):
            for i, path in zip(places, on):
                paths[i] = path
        else:
            base = next((i for i, path in enumerate(paths) if self._path(root, path) == _real(self._model.realPath)), len(paths))
            first = places[0] if places else base
            paths = [*paths[:first], *on, *(path for i, path in enumerate(paths) if i >= first and i not in places)]
        info["ifcdata"] = {"on": Vt.StringArray(on), "off": Vt.StringArray(off)}
        if not layers:
            del info["ifcdata"]
        if paths != list(root.subLayerPaths):
            root.subLayerPaths = paths
        if info != root.customLayerData:
            root.customLayerData = info
        root.Save()

    def _stacked(self) -> Optional[list[str]]:
        """The layers that stage.usda has, the weakest first, if somebody put them in another order, took one out or put one in."""
        root = Sdf.Layer.FindOrOpen(self.path) if self._parts else None
        was = root and root.customLayerData.get("ifcdata", {}).get("on")
        paths = [self._path(root, path) for path in reversed(root.subLayerPaths)] if root else []
        if was is None or _real(self._model.realPath) not in paths:
            return None
        ours = {_real(part.says.realPath): name for name, part in self._parts.items()}
        now, then = ([ours[path] for path in some if path in ours] for some in (paths, [self._path(root, path) for path in reversed(was)]))
        return now if now != then else None

    def _written(self) -> list[_Part]:
        """The layers whose file has something that is not in the .ifcdata."""
        return [part for part in self._parts.values() if _hash(part.says.ExportToString()) != part.drawn.get("text") and (part.drawn or _text(part.says))]

    # what somebody wrote into the files of the layers

    def save(self, who: Optional[str] = None, keep: Optional[dict[int, str]] = None, rest: Optional[str] = None) -> Saved:
        """Puts what somebody wrote into the files of the layers into these layers of the .ifcdata, and saves that. What is taken out of a
        file, the layer says no more. If somebody took a layer out of stage.usda, put one back, or changed their order there, it is so in
        the .ifcdata too. What is new in the file itself is a save of its own first.

        If somebody else changed the same in the same layer since the picture was made, it can ask as File.sync() does, and has the same
        answers. put_aside(), take(), show() and sync() do this first."""
        file = self.file
        file.save(who)
        self._read()
        written, order = {part.name: part for part in self._written()}, self._stacked()
        if not written and order is None:
            return Saved([], [], [])
        stack = {layer.name: layer for layer in file.layers}
        left = [f"{part.stem}.usda stays as it is, because the file has no such layer any more" for name, part in written.items() if name not in stack]
        conflicts: list[Conflict] = []
        work = {
            layer.name: self._compare(written[layer.name], self._says(layer, below, there), there.file, keep or {}, rest, conflicts)
            for layer, below, there in self._levels(file)
            if layer.name in written
        }
        if conflicts:
            return Saved(conflicts, [], left)
        order = None if order is None else [name for name in order if name in stack]
        on = [name for name in order or () if not stack[name].on]
        off = [name for name, layer in stack.items() if layer.on and name in self._parts and name not in order] if order is not None else []
        for_others = [name for name, some in work.items() if some.new or some.undone]
        self._check_current(for_others, on)
        for name in on:
            file.change_layer(name, on=True, who=who)
        done = {*on, *off, *for_others, *self._put_in_order(order or [], who)}
        for name in for_others:
            # nobody can write into a layer that is off
            waits, now = not stack[name].on and name not in on, file.layer
            if waits:
                file.change_layer(name, on=True, who=who)
            file.layer = name
            try:
                self._say(work[name], stack[name], who)
            finally:
                file.layer = now
                if waits:
                    file.change_layer(name, on=False, who=who)
        for name, some in work.items():
            left += (f"{stack[name].title}: {what}" for what in some.left)
            text = _text(self._rest({guid: {*its} for guid, its in some.asked.items()}, some.part, some.refused))
            if text == self._kept(some.part, stack[name]):
                continue
            done.add(name)
            if not stack[name].text or stack[name].text.startswith("#usda"):
                file.change_layer(name, text=text, who=who)
            else:
                some.part.drawn["rest"] = text
                left.append(f"{stack[name].title}: what is no change of the model is only in {some.part.stem}.usda, because another program has a text in the layer")
        for name in off:
            file.change_layer(name, on=False, who=who)
        file.save(who)
        for layer, below, there in self._levels(file):
            if layer.name in work:
                part, asked = work[layer.name].part, work[layer.name].asked
                says, facts = self._says(layer, below, there), part.drawn.get("facts", [None, None])
                kept, made = self._kept(part, layer), [sorted(says.made), sorted(says.lost)]
                # if it says the same in the way of this program, it can stay as somebody wrote it
                is_plain = work[layer.name].is_plain and facts[:2] == made and self._is_like(asked, says.values)
                self._note(part, says, [*made, layer.title, layer.owner, kept], kept, is_plain)
        self._put_in_stage(file.layers)
        self.update()
        return Saved([], [name for name in stack if name in done], left)

    def _check_current(self, names: Iterable[str], on: Iterable[str] = ()) -> None:
        """Another layer is the current one for a moment, and nobody can come back to one that is off."""
        now = self.file.layer
        if now and not now.on and now.name not in on and any(name != now.name for name in names):
            raise RuntimeError(f"The layer '{now.title}' is off, and is the current one: set another one first")

    def _put_in_order(self, order: list[str], who: Optional[str]) -> list[str]:
        """Gives the layers of the file the order that these have in stage.usda. The others stay where they are."""
        if order == [name for name in self._parts if name in order]:
            return []
        now, moved = [layer.name for layer in self.file.layers], []
        without = lambda some, name: [one for one in some if one != name]
        while (had := [name for name in now if name in order]) != order:
            # most often only one has another place
            one = next((name for name in order if without(had, name) == without(order, name)), None) or next(name for name, was in zip(order, had) if name != was)
            i, now = order.index(one), without(now, one)
            place = now.index(order[i - 1]) + 1 if i else now.index(order[1])
            self.file.change_layer(one, above=now[place - 1] if place else "", who=who)
            now.insert(place, one)
            moved.append(one)
        return moved

    def _compare(self, part: _Part, says: _Says, there: File, keep: dict[int, str], rest: Optional[str], conflicts: list[Conflict]) -> _Work:
        """What somebody wrote into the file of a layer and took out of it since it was drawn. If others changed the same in the layer since
        then, somebody has to say what counts."""
        asked, left, is_plain = self._asked(part)
        was, when = _rich(part.drawn.get("values", {})), part.drawn.get("when", {})
        is_new = lambda guid, name, value: not any(_alike(name, value, some.get(guid, {}).get(name, _NOT)) for some in (was, says.values))
        new = {guid: {name: value for name, value in its.items() if is_new(guid, name, value)} for guid, its in asked.items()}
        undone = {guid: {name for name in its if name not in asked.get(guid, {}) and (guid, name) in says.units} for guid, its in was.items()}
        if part.says.customLayerData.get("ifcdata", {}).get("layer") != part.name and any(undone.values()):
            left.append(f"{part.stem}.usda is another file now, so what it does not say any more stays in the layer")
            undone = {}
        exact = set()
        for guid in sorted({*new, *undone}):
            names = {*new.get(guid, ()), *undone.get(guid, ())}
            is_other = {}
            for name in {*names, ACTIVE}:
                some = says.units.get((guid, name))
                its = [some[0].who, str(some[0].when)] if some else None
                is_other[name] = some[0] if some and its != when.get(f"{guid} {name}") else its != when.get(f"{guid} {name}")
            is_gone = is_other[ACTIVE] and says.values.get(guid, {}).get(ACTIVE) is False
            one = _by_guid(there, guid)
            for name in sorted(names):
                other = is_other[ACTIVE] if is_gone else is_other[name]
                if not other:
                    continue
                id = one.id() if one is not None else says.units[guid, ACTIVE][0].id if (guid, ACTIVE) in says.units else 0
                answer = keep.get(id) or rest
                if answer == "theirs":
                    new.get(guid, {}).pop(name, None)
                    undone.get(guid, set()).discard(name)
                elif answer:
                    exact.add(guid)
                else:
                    what = {PLACE: "ObjectPlacement", ACTIVE: None}.get(name, name)
                    by = (other.who, other.when) if isinstance(other, Said) else (None, None)
                    conflicts.append(Conflict(id, "gone" if is_gone else "same", None if is_gone else what, "", None, *by))
        # who moved something saw it as the picture had it. If others moved it since, or what it is in, it goes along
        stack = self._seen.layers
        i = next((i for i, one in enumerate(stack) if one.name == part.name), len(stack))
        look, seen = _Look(there), _Look(self._seen.look([*(one for one in stack[:i] if one.on), *stack[i : i + 1]]))
        for guid, its in new.items():
            one, saw = _by_guid(there, guid), _by_guid(seen.file, guid)
            if PLACE in its and guid not in exact and one is not None and saw is not None and not _same(look.place(one), seen.place(saw)):
                its[PLACE] = look.place(one) @ np.linalg.inv(seen.place(saw)) @ its[PLACE]
        seen.file.close()
        return _Work(part, asked, {guid: its for guid, its in new.items() if its}, {guid: its for guid, its in undone.items() if its}, says, exact, left, {}, is_plain)

    def _say(self, some: _Work, layer: Layer, who: Optional[str]) -> None:
        """Does in the file what is new in the file of the current layer, and what is not there any more."""
        file, says, new = self.file, some.says, some.new
        titles = lambda guid: self._title(path_of(guid))
        undone = {(guid, name) for guid, names in some.undone.items() for name in names}
        for guid, name in sorted(undone):
            if name == ACTIVE and some.asked.get(guid):
                # it still says something else about it
                undone.discard((guid, name))
                if says.values[guid][ACTIVE] is False:
                    new.setdefault(guid, {})[ACTIVE] = True
                else:
                    some.left.append(f"{titles(guid)}: that it is there, because the layer says more about it")
        of: dict[Said, set[tuple[str, str]]] = {}
        for key, units in says.units.items():
            for unit in units:
                of.setdefault(unit, set()).add(key)
        forget = dict.fromkeys(unit for key in sorted(undone) for unit in says.units[key] if of[unit] <= undone)
        for guid, name in sorted(undone):
            if any(unit not in forget for unit in says.units[guid, name]):
                if guid in says.made and name != PLACE:
                    # the layer made it, so it says all of it
                    new.setdefault(guid, {})[name] = None
                else:
                    some.left.append(f"{titles(guid)}: {name.lstrip('+')}, which cannot be taken out alone")
        for unit in sorted(forget, key=lambda unit: unit.attribute is not None):
            try:
                file.forget(layer, unit.id, unit.attribute, unit.member, who)
            except RuntimeError as error:
                # with the thing it said nothing about its attributes any more. And who makes a thing says all of it
                if "nothing about" not in str(error):
                    raise
                if "all of it" in str(error):
                    some.left.extend(f"{titles(guid)}: {name.lstrip('+')}, which cannot be taken out alone" for guid, name in sorted(of[unit]))
        refused: list[tuple[str, str]] = []
        levels = self._levels(file)
        below, there = next((below, there) for one, below, there in levels if one.name == layer.name)
        try:
            self._apply([look.file for look in reversed(below)], some.asked, new, {}, {}, some.exact, refused, there.file)
        except BaseException:
            # the layer does not get a half of it
            file.put_aside(f"What is in {some.part.stem}.usda", who=who)
            raise
        finally:
            levels.close()
        file.save(who)
        levels = self._levels(file)
        there = next(there for one, _, there in levels if one.name == layer.name)
        for guid, its in new.items():
            one = _by_guid(there.file, guid)
            for name, value in its.items() if one is not None or its.get(ACTIVE) is not False else ():
                if value != (one is not None) if name == ACTIVE else one is None or not _alike(name, there.value(one, name), value):
                    refused.append((guid, name))
        levels.close()
        some.refused.update({(guid, name): new[guid].get(name) for guid, name in refused if name in new.get(guid, ())})
        for guid, name in some.refused:
            why = "which the model refuses" if _by_guid(file, guid) is not None else "but a stronger layer took it away"
            some.left.append(f"{titles(guid)}: {name}, {why}")

    # what is in mine.usda, or in the file of a layer

    def _under(self, name: str = "") -> list[Sdf.Layer]:
        """What a stage has below a layer, or below all that is no layer of the file, the strongest first."""
        some = [*self._parts]
        some = [one for one in (some[: some.index(name)] if name else some) if one in self._on]
        return [*(self._parts[one].says for one in reversed(some)), self._model]

    @staticmethod
    def _composed(layers: Iterable[Sdf.Layer], paths: Iterable[Sdf.Path]) -> Usd.Stage:
        top = Sdf.Layer.CreateAnonymous()
        top.subLayerPaths = [layer.identifier for layer in layers]
        return Usd.Stage.OpenMasked(top, Usd.StagePopulationMask([*paths]), Usd.Stage.LoadNone)

    def _asked(self, part: Optional[_Part] = None) -> tuple[dict[str, dict[str, Any]], list[str], bool]:
        """What mine.usda or the file of a layer says of the products, by GlobalId, and what of it is no change of the model. Then
        whether all places are there as this program writes them."""
        layer, drawn = (part.says, part.drawn.get("values", {})) if part else (self.mine, {})
        root = layer.GetPrimAtPath(MODEL)
        found: dict[str, dict[str, Any]] = {}
        left = [f"{prim.name} is not in the model" for prim in layer.rootPrims if prim != root]
        is_plain = True
        if not root:
            return found, left, is_plain
        if [path for path in layer.subLayerPaths if not part or os.path.basename(path) != f"{part.stem}.follows.usdc"]:
            left.append(f"Layers under {part.stem if part else 'mine'}.usda")
        left += [f"{MODEL.name}: {name}" for name in (*root.properties.keys(), *root.ListInfoKeys()) if name not in ("specifier", "typeName")]
        under = [layer, *self._under(part.name)] if part else [layer, self._follows, *self._under()]
        now = self._composed(under, (spec.path for spec in root.nameChildren)) if root.nameChildren else None
        for spec in root.nameChildren:
            guid = _guid_of(spec.name)
            prim = now.GetPrimAtPath(spec.path)
            its = prim.GetAttribute("ifc:globalId").Get() if prim else None
            if not guid or its != guid and spec.active and guid not in drawn:
                left.append(f"{spec.name} is not in the model")
                continue
            if not spec.active and not part:
                # what else it says stays there, and counts again if somebody makes it active
                found[guid] = {ACTIVE: False}
                continue
            title = spec.GetInfo("displayName") or self._title(spec.path)
            says = found[guid] = {name: None for name in drawn.get(guid, ()) if name[0] == "+"}
            for name in spec.ListInfoKeys():
                if name == "displayName":
                    says[NAME] = spec.GetInfo("displayName") or None
                elif name == "active" and part:
                    says[ACTIVE] = spec.active
                elif name not in ("specifier", "typeName", "active") and not (name == "customData" and part and {*spec.customData} == {"ifcdata"}):
                    left.append(f"{title}: {name}")
            places = False
            for name, attribute in spec.properties.items():
                if part and name in KIND and guid in drawn:
                    continue
                if _is_place(name):
                    places = True
                    is_plain &= name in ("xformOp:transform", "xformOpOrder") and "xformOp:transform" in spec.properties
                elif name.startswith("ifc:") and name[4:] not in OWN and name not in ("ifc:globalId", "ifc:class") and self._is_simple(attribute):
                    says[name[4:]] = None if isinstance(attribute.default, Sdf.ValueBlock) else attribute.default
                else:
                    left.append(f"{title}: {name}")
            left += [f"{title}: {child.name}" for child in spec.nameChildren]
            if places:
                place = self._place_in(prim, spec)
                if place is None:
                    left.append(f"{title}: a scale, or a place that moves in time")
                else:
                    says[PLACE] = place
        return found, left, is_plain

    def _title(self, path: Sdf.Path) -> str:
        for layer in (self._follows, *self._under(), *(part.says for part in self._parts.values())):
            if (prim := layer.GetPrimAtPath(path)) and prim.HasInfo("displayName"):
                return prim.GetInfo("displayName") or path.name
        return path.name

    @staticmethod
    def _is_simple(attribute: Any) -> bool:
        return isinstance(attribute, Sdf.AttributeSpec) and isinstance(attribute.default, (str, int, float, Sdf.ValueBlock)) and not attribute.layer.ListTimeSamplesForPath(attribute.path)

    @staticmethod
    def _place_in(prim: Usd.Prim, spec: Sdf.PrimSpec) -> Any:
        """The place that a prim has with all of its operations, or None if IFC cannot say it."""
        if any(spec.layer.ListTimeSamplesForPath(attribute.path) for name, attribute in spec.properties.items() if _is_place(name)):
            return None
        place = _place_of(UsdGeom.Xformable(prim).GetLocalTransformation())
        turn = place[:3, :3]
        if np.abs(turn @ turn.T - np.eye(3)).max() > 1e-6 or np.linalg.det(turn) < 0 or np.abs(place[3] - (0, 0, 0, 1)).max() > 1e-9:
            return None
        return place

    def _rest(self, understood: dict[str, set[str]], part: Optional[_Part] = None, refused: Optional[dict[tuple[str, str], Any]] = None) -> Sdf.Layer:
        """mine.usda or the file of a layer without what is a change of the model. What the model refused of a layer stays there as a note,
        so the picture is as the model."""
        rest = Sdf.Layer.CreateAnonymous(".usda")
        if part:
            rest.subLayerPaths = [path for path in part.says.subLayerPaths if os.path.basename(path) != f"{part.stem}.follows.usdc"]
            for prim in part.says.rootPrims:
                Sdf.CopySpec(part.says, prim.path, rest, prim.path)
        else:
            rest.TransferContent(self.mine)
        for guid, names in understood.items():
            prim = rest.GetPrimAtPath(path_of(guid))
            if not prim:
                continue
            if part and guid in part.drawn.get("values", ()):
                prim.specifier, prim.typeName = Sdf.SpecifierOver, ""
                for name in KIND:
                    if name in prim.properties:
                        del prim.properties[name]
            if part:
                others = dict(prim.customData)
                notes = {name: value for name, value in others.pop("ifcdata", {}).get("refused", {}).items() if name.replace("/", ":") not in names}
                notes |= {name.replace(":", "/"): _matrix(value) if name == PLACE else "" if value is None else value for (of, name), value in (refused or {}).items() if of == guid}
                if notes:
                    others["ifcdata"] = {"refused": notes}
                if others:
                    prim.SetInfo("customData", others)
                else:
                    prim.ClearInfo("customData")
            if ACTIVE in names:
                prim.ClearInfo("active")
            if NAME in names:
                prim.ClearInfo("displayName")
            for name in list(prim.properties.keys()):
                if PLACE in names and _is_place(name) or name.startswith("ifc:") and name[4:] in names:
                    del prim.properties[name]
            _prune(rest, prim.path)
        return rest

    # drafts

    def _look(self, file: File) -> _Look:
        return _Look(file, bool(self._parts))

    def put_aside(
        self, title: Optional[str] = None, shared: Optional[bool] = None, who: Optional[str] = None, keep: Optional[dict[int, str]] = None, rest: Optional[str] = None
    ) -> Aside:
        """Puts all that mine.usda says into a draft of the .ifcdata, and saves that. The model stays as it is, and what follows from
        the changes comes into the picture. Nobody else gets the draft until it is `shared`. If the model changed since, it can ask as
        File.sync() does, and has the same answers."""
        file = self.file
        # what is new in the file or in its layers is of the model, and not of this draft
        saved = self.save(who, keep, rest)
        if saved.conflicts:
            return Aside(saved.conflicts, self._draft or None, saved.left)
        asked, left, _ = self._asked()
        left = saved.left + left
        others = self._rest({guid: {*says} for guid, says in asked.items()})
        text = _text(others)
        old = self.draft or self._found(asked, text)
        wants: dict[str, dict[str, Any]] = {}
        places: dict[str, Any] = {}
        if old:
            with file.at(old) as there:
                wants, follows, _ = self._wants(old, self._seen, there)
            places = {guid: its[PLACE] for some in (follows, wants) for guid, its in some.items() if PLACE in its}
        new = {guid: its for guid, says in asked.items() if (its := {name: value for name, value in says.items() if not _alike(name, value, wants.get(guid, {}).get(name, _NOT))})}
        undone = {guid: names for guid, says in wants.items() if (names := says.keys() - asked.get(guid, {}).keys())}
        head = self._versions()[-1]
        waits = old and next((layer.title for layer in file.layers if layer.name == old.layer and not layer.on), None)
        if old and not new and not undone and (waits or self._is_on_top(old)) and old.text == text and title in (None, old.title) and shared in (None, old.shared):
            self._draft, self._mine = old.name, self._digest()
            self.update()
            if waits and not self._is_on_top(old):
                left.append(f"The draft waits, because its layer '{waits}' is off")
            return Aside([], old.name, left)
        self._check_current([old.layer or ""] if old else [])
        now = file.layer
        conflicts, exact = self._behind(new, keep or {}, rest)
        if not conflicts and old:
            conflicts = file.take(old, keep, rest).conflicts
        if conflicts:
            return Aside(conflicts, old.name if old else None, left)
        title = title or (old.title if old else "Staging")
        refused: list[tuple[str, str]] = []
        try:
            with file.at(head) as base:
                self._apply([base, self._seen], asked, new, undone, places, exact, refused)
        except BaseException:
            # the model does not get a half of it
            self._draft = file.put_aside(title, self.mine.ExportToString(), shared, who)
            raise
        if refused:
            others = self._rest({guid: {name for name in says if (guid, name) not in refused} for guid, says in asked.items()})
            text = _text(others)
            left += [f"{self._title(path_of(guid))}: {name}, which the model refuses" for guid, name in refused]
        if not asked and not old and not others.rootPrims and not others.subLayerPaths:
            # what a program says of the layer as such is nothing without the rest
            text = ""
        try:
            self._draft = file.put_aside(title, text, shared, who)
        except RuntimeError as error:
            if "Nothing changed" not in str(error):
                raise
            # there is nothing, or all of it was undone
            if old:
                file.drop(old)
            self._draft = ""
        file.save(who)
        if old:
            # it is of its own layer
            file.layer = now
        self._mine = self._digest()
        self.update()
        return Aside([], self._draft or None, left)

    def _found(self, asked: dict[str, dict[str, Any]], text: str) -> Optional[Draft]:
        """The draft that says what mine.usda does: a program can have stopped after the draft was in the file, and before the picture
        knew that."""
        for one in reversed(self.file.drafts if asked or text else ()):
            with self.file.at(one) as there:
                if one.text == text and self._is_like(asked, self._wants(one, self._seen, there)[0]):
                    return one
        return None

    @staticmethod
    def _is_like(some: dict[str, dict[str, Any]], others: dict[str, dict[str, Any]]) -> bool:
        some = {guid: says for guid, says in some.items() if says}
        return some.keys() == others.keys() and all(
            says.keys() == others[guid].keys() and all(_alike(name, value, others[guid][name]) for name, value in says.items()) for guid, says in some.items()
        )

    def _behind(self, new: dict[str, dict[str, Any]], keep: dict[int, str], rest: Optional[str]) -> tuple[list[Conflict], set[str]]:
        """If the file got versions without this stage: what is new in mine.usda and changed in them too. What an answer lets go goes out
        of `new`. And then the products that go where mine.usda says, wherever others put them."""
        found: list[Conflict] = []
        exact: set[str] = set()
        if self._version == self._versions()[-1]:
            return found, exact
        before, now = self._look(self._seen), self._look(self.file)
        for guid, says in new.items():
            was, one = _by_guid(self._seen, guid), _by_guid(self.file, guid)
            if was is None:
                continue
            for name in list(says):
                if one is not None:
                    # a place is another one if it is in what it is placed in
                    had, has = (before.own(was), now.own(one)) if name == PLACE else (before.value(was, name), now.value(one, name))
                    if name == ACTIVE or _alike(name, had, has):
                        continue
                answer = keep.get(was.id()) or rest
                if answer == "theirs" or one is None and name == ACTIVE:
                    del says[name]
                elif answer:
                    exact.add(guid)
                else:
                    attribute = "ObjectPlacement" if name == PLACE else name
                    found.append(Conflict(was.id(), "same" if one is not None else "gone", attribute if one is not None else None, "", None, None, None))
        return found, exact

    def _apply(
        self,
        olds: list[File],
        asked: dict[str, dict[str, Any]],
        new: dict[str, dict[str, Any]],
        undone: dict[str, Any],
        places: dict[str, Any],
        exact: set[str],
        refused: list[tuple[str, str]],
        there: Optional[File] = None,
    ) -> None:
        """Does in the file what is new in mine.usda, and takes back what a draft did and is not there any more. `olds` are the file as it
        was: before the draft, and other ones that can have what is gone. `places` are where somebody saw what a draft moves. What the
        model refuses comes into `refused`.

        For what is new in the file of a layer, `there` is the model with nothing above that layer. Where something is in the world, and
        what goes along with it, is as it is there. So all is done there first, and then in the file."""
        file, base = there or self.file, olds[0]
        before = self._look(base)

        def act(what: str, guid: str, name: str, do: Any) -> None:
            for on in (there, self.file) if there else (file,):
                one = _by_guid(on, guid)
                title = (one.Name if one is not None else "") or self._title(path_of(guid))
                on.begin_transaction(f"{what} {title}", [one] if one is not None else [])
                try:
                    do(on, one)
                except (AttributeError, RuntimeError, TypeError, ValueError):
                    on.discard_transaction()
                    refused.append((guid, name))
                    return
                on.end_transaction()

        def is_said(on: File, one: Entity, name: str, *unit: Any) -> bool:
            # what is there already is no change, but the layer says it now
            if there is None or on is there:
                return False
            on.confirm(one, *unit)
            return True

        def put(on: File, one: Entity, name: str, value: Any, was: Optional[Entity]) -> None:
            look = self._look(on)
            if there and ":" in name:
                _property_of(look, one, name)
            if _alike(name, look.value(one, name), value) and there:
                its = _property_of(look, one, name) if ":" in name else None
                is_said(on, its[0], name, "HasProperties", its[1]) if its else is_said(on, one, name, name)
                return
            if ":" in name and name not in look.sets(one) and was is not None and (gone := before.sets(was).get(name)):
                on.restore(gone.id())
            _set(self._look(on), one, name, value)

        def move(on: File, one: Entity, own: Any) -> None:
            if not (_same(_Look.own(one), own) and is_said(on, one, PLACE, "ObjectPlacement")):
                _set_place(on, one, own)

        # who changes what is gone wants it back. In a layer they have to say that
        for guid in {**undone, **new}:
            says = new.get(guid, {})
            if _by_guid(file, guid) is None and says.get(ACTIVE) is not False and (not there or says.get(ACTIVE) or guid in exact):
                of = next((some for some in olds if some and _by_guid(some, guid) is not None), None)
                if of is not None:
                    act("Bring back", guid, ACTIVE, lambda on, _: [on.restore(id) for id in _comes_back(on, of.by_guid(guid))])
            if says.get(ACTIVE):
                act("Confirm", guid, ACTIVE, lambda on, one: is_said(on, one, ACTIVE))
        for guid in {**new, **undone}:
            one, was = _by_guid(file, guid), _by_guid(base, guid)
            if one is None:
                refused += [(guid, name) for name in new.get(guid, ()) if there and name != ACTIVE]
                continue
            back = {name: before.value(was, name) if was is not None else None for name in undone.get(guid, ())}
            for name, value in {**back, **new.get(guid, {})}.items():
                if name not in (PLACE, ACTIVE) and (there or ":" not in name and name not in one._class.places or not _alike(name, self._look(file).value(one, name), value)):
                    act("Rename" if name == NAME else f"Set {name} of", guid, name, lambda on, one: put(on, one, name, value, was))
        # where somebody wants a product is where that is in the world. If what it is in is somewhere else than they saw it, it goes along
        look, seen = self._look(file), self._seen and self._look(self._seen)
        worlds: dict[str, Any] = {}
        owns: dict[str, Any] = {}
        for guid, says in asked.items():
            one, was = _by_guid(file, guid), seen and _by_guid(self._seen, guid)
            if PLACE not in says or one is None:
                continue
            now = worlds[guid] = look.place(one)
            if there and PLACE in new.get(guid, {}):
                worlds[guid] = new[guid][PLACE]
            elif PLACE in new.get(guid, {}):
                saw = places[guid] if guid in places else seen.place(was) if was is not None else now
                worlds[guid] = says[PLACE] if guid in exact or _same(saw, now) else now @ np.linalg.inv(saw) @ says[PLACE]
        for guid, says in new.items():
            for other in _follow(file.by_guid(guid)) if PLACE in says and guid in worlds else ():
                if other.GlobalId not in worlds:
                    worlds[other.GlobalId] = worlds[guid] @ np.linalg.inv(look.place(file.by_guid(guid))) @ look.place(other)
        for guid, names in undone.items():
            was = _by_guid(base, guid)
            for other in (was, *_follow(was)) if PLACE in names and was is not None else ():
                if other.GlobalId not in worlds:
                    owns[other.GlobalId] = before.own(other)
        some = [(one, guid) for guid in {**worlds, **owns} if (one := _by_guid(file, guid)) is not None]
        for one, guid in sorted(some, key=lambda some: (_depth(some[0]), some[1])):
            placement = _placement(one)
            if placement is None:
                refused += [(guid, PLACE)] if not there or PLACE in new.get(guid, {}) else []
                continue
            own = owns[guid] if guid in owns else np.linalg.inv(self._look(file).world(placement.PlacementRelTo)) @ worlds[guid]
            if not _same(_Look.own(one), own) or there and PLACE in new.get(guid, {}):
                act("Move", guid, PLACE, lambda on, one: move(on, one, own))
        if there and any(len(says) > 1 for says in new.values() if says.get(ACTIVE) is False):
            # what the layer says more about it can only be read in a version that has it
            self.file.save()
        for guid, says in new.items():
            if says.get(ACTIVE) is False and _by_guid(file, guid) is not None:
                act("Remove", guid, ACTIVE, lambda on, one: [on.remove(other) for other in reversed(_goes_with(on, one))])

    def _wants(self, draft: Draft, now: File, there: File) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], set[str]]:
        """What mine.usda says to show a draft on top of a version of the file, what follows from that, and which products are new or
        have another shape. `there` is the file as the draft has it."""
        wants: dict[str, dict[str, Any]] = {}
        follows: dict[str, dict[str, Any]] = {}
        shapes = set()
        gone: dict[str, Any] = {}
        ids = {edit["id"] for action in self.file.edits(draft) for edit in action["edits"]}
        with self.file.at(draft.version) as base:
            members = _other_members(base, there, ids)
            (some, shaped), (others, reshaped) = (_touched(file, ids, bool(self._parts), _shaped(file, members)) for file in (base, there))
            before, look, today = self._look(base), self._look(there), self._look(now)
            for guid in some | others:
                was, one, its = _by_guid(base, guid), _by_guid(there, guid), _by_guid(now, guid)
                if was is None and one is not None and _is_shown(one):
                    shapes.add(guid)
                if was is None or its is None or not _is_shown(was):
                    # it is new, or others took it away
                    continue
                # others can have moved it since the draft was made
                is_there = _same(today.place(its), before.place(was))
                shift = np.eye(4) if is_there else today.place(its) @ np.linalg.inv(before.place(was))
                if one is None:
                    wants[guid] = {ACTIVE: False}
                    gone[guid] = shift
                    continue
                if guid in shaped or guid in reshaped or _has_other_shape(was, one):
                    shapes.add(guid)
                had, has = before.says(was), look.says(one)
                changes = {name: has.get(name) for name in {*had, *has} if had.get(name) != has.get(name)}
                if not _same(before.place(was), look.place(one)):
                    place = shift @ look.place(one)
                    is_own = _placement(one) is not None and not _same(before.own(was), look.own(one))
                    (changes if is_own else follows.setdefault(guid, {}))[PLACE] = place
                if changes:
                    wants[guid] = changes
            # what fills an opening goes with the wall, and is there because of that
            for guid in [guid for guid, its in wants.items() if PLACE in its]:
                was = base.by_guid(guid)
                shift = look.place(there.by_guid(guid)) @ np.linalg.inv(before.place(was))
                for other in _follow(was):
                    its, one = wants.get(other.GlobalId, {}), _by_guid(there, other.GlobalId)
                    if PLACE in its and one is not None and _same(look.place(one), shift @ before.place(other)):
                        follows.setdefault(other.GlobalId, {})[PLACE] = its.pop(PLACE)
                        if not its:
                            del wants[other.GlobalId]
            if gone:
                # who wants something back sees it where it is then: what it was in can have moved
                with self.file.at(draft) as back:
                    for guid in gone:
                        for id in _comes_back(back, base.by_guid(guid)):
                            back.restore(id)
                    then = self._look(back)
                    for guid, shift in gone.items():
                        place = then.place(back.by_guid(guid))
                        if not _same(place, before.place(base.by_guid(guid))):
                            follows[guid] = {PLACE: shift @ place}
        return wants, follows, shapes

    def show(self, draft: Union[Draft, str, None]) -> None:
        """Shows a draft of the file in mine.usda, to look at it or to go on with it: a Draft, its name, or its title. None shows
        nothing. What mine.usda has now is put aside first."""
        name = draft if isinstance(draft, str) else draft.name if draft else ""
        found = next((one for one in reversed(self.file.drafts) if name in (one.name, one.title)), None) if name else None
        if name and not found:
            raise RuntimeError(f"This file has no draft '{name}'")
        if self.put_aside().conflicts:
            raise RuntimeError("The model changed the same as mine.usda: call put_aside() with the answers first")
        if not found or self._find(found.name):
            # or else it was the one of mine.usda, and has another name now
            self._draft = found.name if found else ""
        self._show()

    def _show(self) -> None:
        """Makes mine.usda and follows.usdc as the draft is. If mine.usda says the same already, it stays as somebody wrote it."""
        draft = self.draft
        self._draft = draft.name if draft else ""
        has = f"{self._draft} {self._version}"
        if has == self._has:
            self._remember()
            return
        self._follows.Clear()
        wants: dict[str, dict[str, Any]] = {}
        if draft:
            now = self._seen
            with self.file.at(draft) as there:
                wants, follows, shapes = self._wants(draft, now, there)
                look = self._look(there)
                with Sdf.ChangeBlock():
                    for guid, its in follows.items():
                        prim = Sdf.CreatePrimInLayer(self._follows, path_of(guid))
                        for name, value in its.items():
                            _put(prim, name, value)
                    for guid in shapes:
                        if _by_guid(now, guid) is None:
                            self._draw(self._follows, look, there.by_guid(guid))
                self._shape(there, shapes, self._follows, self._follows)
        self._write(wants, draft.text if draft else "")
        self._mine, self._has = self._digest(), has
        self._remember()

    def _write(self, wants: dict[str, dict[str, Any]], text: str) -> None:
        asked = self._asked()[0]
        if self._is_like(asked, wants) and _text(self._rest({guid: {*says} for guid, says in asked.items()})) == text:
            return
        new = Sdf.Layer.CreateAnonymous(".usda")
        if text:
            new.ImportFromString(text)
        with Sdf.ChangeBlock():
            for guid, its in wants.items():
                prim = Sdf.CreatePrimInLayer(new, path_of(guid))
                for name, value in its.items():
                    _put(prim, name, value)
        self.mine.TransferContent(new)
        self.mine.Save()

    def take(self, who: Optional[str] = None, keep: Optional[dict[int, str]] = None, rest: Optional[str] = None) -> Aside:
        """Makes all that mine.usda says part of the model, and saves it. What is no change of the model stays there, and in a draft."""
        aside = self.put_aside(who=who, keep=keep, rest=rest)
        draft = self.draft
        if aside.conflicts or not draft:
            return aside
        asked, now = self._asked()[0], self.file.layer
        self._check_current([draft.layer or ""])
        root = self._follows.GetPrimAtPath(MODEL)
        for spec in root.nameChildren if root else ():
            if "xformOp:transform" in spec.properties and (guid := _guid_of(spec.name)):
                asked.setdefault(guid, {PLACE: _place_of(spec.properties["xformOp:transform"].default)})
        self.file.take(draft)
        self.file.save(who)
        if self._find(draft.name):
            # it was no change of the model
            self.file.drop(draft)
        others = Sdf.Layer.CreateAnonymous(".usda")
        others.ImportFromString(draft.text or "#usda 1.0")
        self._draft = self.file.put_aside(draft.title, draft.text, who=who) if others.rootPrims or others.subLayerPaths else ""
        self.file.save(who)
        self.file.layer = now
        self._refresh()
        look, left = self._look(self._seen), aside.left
        for guid, says in asked.items() if self._parts else ():
            one = _by_guid(self._seen, guid)
            for name, value in says.items():
                if one is not None and (name in (ACTIVE, PLACE, NAME) or name in look.all(one)) and not _alike(name, look.value(one, name), value):
                    left.append(f"{self._title(path_of(guid))}: {name}, which a stronger layer covers")
        self._show()
        return aside._replace(draft=self._draft or None, left=left)

    def sync(self, shared: Union[str, os.PathLike[str]] = "", keep: Optional[dict[int, str]] = None, rest: Optional[str] = None, who: Optional[str] = None) -> Synced:
        """Puts mine.usda aside, does File.sync(), and shows what others changed, with a mark. The draft stays on top of that, and only
        a shared one goes to others. A conflict can be of the draft too: then the file has what others did already, and only the draft
        waits for the answers."""
        aside = self.put_aside(who=who, keep=keep, rest=rest)
        if aside.conflicts:
            return Synced(aside.conflicts, (), {}, 0, 0)
        old = self.draft
        done = self.file.sync(shared, keep, rest, who)
        if done.conflicts:
            return done
        if old and not self.draft:
            # on top of other versions it has another name
            self._draft = next((one.name for one in self.file.drafts if (one.title, one.when, one.who, one.text) == (old.title, old.when, old.who, old.text)), "")
        changed = self._refresh(done.changed)
        if done.received:
            self._mark(changed)
        self._show()
        if self.draft and not self._is_on_top(self.draft):
            # now it can be put on top of what came, or somebody has to be asked
            return done._replace(conflicts=self.put_aside(who=who, keep=keep, rest=rest).conflicts)
        return done

    def _mark(self, guids: Iterable[str]) -> None:
        self._marks.Clear()
        with Sdf.ChangeBlock():
            for guid in guids:
                if any(layer.GetPrimAtPath(path_of(guid)) for layer in (*self._under(), *(self._parts[name].follows for name in self._on))):
                    prim = Sdf.CreatePrimInLayer(self._marks, path_of(guid).AppendChild("Shape"))
                    _attribute(prim, "primvars:displayColor", Sdf.ValueTypeNames.Color3fArray, Vt.Vec3fArray([Gf.Vec3f(*MARK)]))
                    prim.properties["primvars:displayColor"].SetInfo("interpolation", "constant")
