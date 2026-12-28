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
"""

from __future__ import annotations

import hashlib
import multiprocessing
import os
from collections.abc import Iterable
from typing import Any, NamedTuple, Optional, Union

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.guid
import numpy as np
from ifcopenshell.util.placement import get_axis2placement, get_local_placement
from ifcopenshell.util.unit import calculate_unit_scale
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

from . import Conflict, Draft, Entity, File, Synced

__all__ = ["Aside", "Stage", "path_of"]

MODEL, SHAPES = Sdf.Path("/Model"), Sdf.Path("/Shapes")
# a wall has its openings in its shape, and there are thousands of ports
UNSEEN = ("IfcFeatureElementSubtraction", "IfcPort")
MARK = (0.85, 0.55, 0.0)
PLACE, NAME, ACTIVE = "place", "Name", "active"
# USD has these in another way, or they are nothing that somebody would change there
OWN = frozenset(("GlobalId", "Name", "OwnerHistory"))


class Aside(NamedTuple):
    """What put_aside() or take() did."""

    #: What somebody has to decide first. If there is any, nothing changed
    conflicts: list[Conflict]
    #: The name of the draft that has all that is in mine.usda, or None if there is nothing
    draft: Optional[str]
    #: What of it is no change of the model. It goes along with the draft as it is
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

    def __init__(self, file: File):
        self.file = file
        self._worlds: dict[int, Any] = {}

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

    @staticmethod
    def says(one: Entity) -> dict[str, Any]:
        """The attributes that have a text or a number."""
        info = one.get_info(include_identifier=False)
        return {NAME: one.Name, **{name: value for name, value in info.items() if name not in OWN and isinstance(value, (str, int, float))}}

    def value(self, one: Entity, name: str) -> Any:
        return self.place(one) if name == PLACE else True if name == ACTIVE else getattr(one, name, None)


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


def _touched(file: File, ids: Iterable[int]) -> tuple[set[str], set[str]]:
    """The products that look other if these entities did, by GlobalId, and those of them that can have another shape."""
    seen: dict[int, bool] = {}
    products: set[str] = set()
    shaped: set[str] = set()
    todo = [(one, False) for id in ids if (one := _by_id(file, id))]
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


def _has_other_shape(was: Optional[Entity], one: Optional[Entity]) -> bool:
    """Whether a product that is there now had another one before, or was not there."""
    if one is None or not one.Representation:
        return one is not None and was is not None and bool(was.Representation)
    return was is None or not was.Representation or was.Representation.id() != one.Representation.id()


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


# USD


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
        os.makedirs(self.folder, exist_ok=True)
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
        if info.get("ifcdata:of") == self._of and self._version in self._versions():
            self._seen = file.at(self._version)
        self.update()

    def _layer(self, name: str) -> Sdf.Layer:
        path = os.path.join(self.folder, name)
        if os.path.exists(path):
            return Sdf.Layer.FindOrOpen(path)
        layer = Sdf.Layer.Find(path) or Sdf.Layer.CreateNew(path)
        layer.Clear()
        layer.Save(True)
        return layer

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
        """Makes the picture as the last save of the file is, for a program that changed the file itself. But if mine.usda has something
        that is in no draft yet, the picture stays as it was for who wrote that, until put_aside(). Gives whether it is up to date."""
        self._read()
        known = self._digest() == self._mine
        if self._seen and not known:
            return False
        self._refresh()
        if known:
            self._show()
        return known

    def _read(self) -> None:
        # a program in this process can have changes of the layer that are not on the disk
        if self.mine.dirty:
            self.mine.Save()
        else:
            self.mine.Reload(True)

    def _digest(self) -> str:
        text = _text(self.mine)
        return text and hashlib.sha256(text.encode()).hexdigest()

    def _refresh(self, ids: Optional[Iterable[int]] = None) -> set[str]:
        """Makes the picture again of what changed, and gives the GlobalIds of that. `ids` are the entities that did, or else it is
        what the saves since the version of the picture changed."""
        versions = self._versions()
        now, before = self.file.at(versions[-1]), self._seen
        changed: set[str] = set()
        shaped: set[str] = set()
        if ids is None and self._version in versions:
            since = versions[versions.index(self._version) + 1 :]
            ids = {edit["id"] for name in since for action in self.file.edits(name) for edit in action["edits"]}
        if before is None or ids is None:
            for layer in (self._model, self._shapes, self._follows, self._marks):
                layer.Clear()
            some = [one for one in now.by_type("IfcProduct") if _is_shown(one)]
            changed, shaped = {one.GlobalId for one in some}, {one.GlobalId for one in some if one.Representation}
            self._has = ""
        else:
            for file in (before, now):
                products, others = _touched(file, ids)
                changed |= products
                shaped |= others
            shaped |= {guid for guid in changed if _has_other_shape(_by_guid(before, guid), _by_guid(now, guid))}
        look = _Look(now)
        with Sdf.ChangeBlock():
            root = Sdf.CreatePrimInLayer(self._model, MODEL)
            root.specifier, root.typeName = Sdf.SpecifierDef, "Xform"
            for guid in changed:
                one = _by_guid(now, guid)
                if one is not None and _is_shown(one):
                    self._draw(self._model, look, one)
                elif self._model.GetPrimAtPath(path_of(guid)):
                    del root.nameChildren[path_of(guid).name]
        self._shape(now, shaped, self._shapes, self._model)
        if before:
            before.close()
        self._seen, self._version = now, versions[-1]
        self._remember()
        return changed

    def _remember(self) -> None:
        its = {"of": self._of, "version": self._version, "draft": self._draft, "mine": self._mine, "has": self._has}
        its = {f"ifcdata:{name}": value for name, value in its.items()}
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
        prim.specifier, prim.typeName = Sdf.SpecifierDef, "Xform"
        if prim.hasPayloads and not one.Representation:
            prim.ClearPayloadList()
        _attribute(prim, "ifc:globalId", Sdf.ValueTypeNames.String, one.GlobalId, Sdf.VariabilityUniform)
        _attribute(prim, "ifc:class", Sdf.ValueTypeNames.Token, one.is_a(), Sdf.VariabilityUniform)
        if one.is_a("IfcSpace") or one.is_a("IfcSpatialZone"):
            # it is around what is in it
            _attribute(prim, "purpose", Sdf.ValueTypeNames.Token, "guide", Sdf.VariabilityUniform)
        _put(prim, PLACE, look.place(one))
        for name, value in look.says(one).items():
            _put(prim, name, value)

    def _shape(self, file: File, guids: Iterable[str], to: Sdf.Layer, layer: Sdf.Layer) -> None:
        """Makes the shapes of products in one layer, and lets their prims in another one load them."""
        if not self._has_shapes:
            return
        there = [one for guid in guids if (one := _by_guid(file, guid)) is not None and _is_shown(one)]
        some = [one for one in there if one.Representation]
        done = self._make_shapes(file, some, to, layer) if some else set()
        for one in there:
            if one.GlobalId not in done:
                # it has none, or none any more
                Sdf.CreatePrimInLayer(layer, path_of(one.GlobalId)).payloadList.ClearEditsAndMakeExplicit()

    def _make_shapes(self, file: File, some: list[Entity], to: Sdf.Layer, layer: Sdf.Layer) -> set[str]:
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
                        self._mesh(to, SHAPES.AppendPath(path_of(guid).name), verts, shape.geometry)
                        prim = Sdf.CreatePrimInLayer(layer, path_of(guid))
                        prim.payloadList.ClearEditsAndMakeExplicit()
                        prim.payloadList.explicitItems = [Sdf.Payload(asset, SHAPES.AppendPath(path_of(guid).name))]
                if not iterator.next():
                    break
        return done

    @staticmethod
    def _mesh(layer: Sdf.Layer, path: Sdf.Path, verts: Any, geometry: Any) -> None:
        above = Sdf.CreatePrimInLayer(layer, path)
        above.specifier = Sdf.SpecifierDef
        root = layer.GetPrimAtPath(SHAPES)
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

    # what is in mine.usda

    def _asked(self) -> tuple[dict[str, dict[str, Any]], list[str]]:
        """What mine.usda says of the products, by GlobalId, and what of it is no change of the model."""
        root = self.mine.GetPrimAtPath(MODEL)
        found: dict[str, dict[str, Any]] = {}
        left = [f"{prim.name} is not in the model" for prim in self.mine.rootPrims if prim != root]
        if not root:
            return found, left
        if self.mine.subLayerPaths:
            left.append("Layers under mine.usda")
        left += [f"{MODEL.name}: {name}" for name in (*root.properties.keys(), *root.ListInfoKeys()) if name not in ("specifier", "typeName")]
        top = Sdf.Layer.CreateAnonymous()
        top.subLayerPaths = [layer.identifier for layer in (self.mine, self._follows, self._model)]
        now = Usd.Stage.OpenMasked(top, Usd.StagePopulationMask([spec.path for spec in root.nameChildren]), Usd.Stage.LoadNone) if root.nameChildren else None
        for spec in root.nameChildren:
            guid = _guid_of(spec.name)
            prim = now.GetPrimAtPath(spec.path)
            its = prim.GetAttribute("ifc:globalId").Get() if prim else None
            if not guid or its != guid and spec.active:
                left.append(f"{spec.name} is not in the model")
                continue
            if not spec.active:
                # what else it says stays there, and counts again if somebody makes it active
                found[guid] = {ACTIVE: False}
                continue
            title = spec.GetInfo("displayName") or self._title(spec.path)
            says = found[guid] = {}
            for name in spec.ListInfoKeys():
                if name == "displayName":
                    says[NAME] = spec.GetInfo("displayName") or None
                elif name not in ("specifier", "typeName", "active"):
                    left.append(f"{title}: {name}")
            places = False
            for name, attribute in spec.properties.items():
                if _is_place(name):
                    places = True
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
        return found, left

    def _title(self, path: Sdf.Path) -> str:
        for layer in (self._follows, self._model):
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

    def _rest(self, understood: dict[str, set[str]]) -> Sdf.Layer:
        """mine.usda without what is a change of the model."""
        rest = Sdf.Layer.CreateAnonymous(".usda")
        rest.TransferContent(self.mine)
        for guid, names in understood.items():
            prim = rest.GetPrimAtPath(path_of(guid))
            if not prim:
                continue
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

    def put_aside(
        self, title: Optional[str] = None, shared: Optional[bool] = None, who: Optional[str] = None, keep: Optional[dict[int, str]] = None, rest: Optional[str] = None
    ) -> Aside:
        """Puts all that mine.usda says into a draft of the .ifcdata, and saves that. The model stays as it is, and what follows from
        the changes comes into the picture. Nobody else gets the draft until it is `shared`. If the model changed since, it can ask as
        File.sync() does, and has the same answers."""
        file = self.file
        # what is new in the file is of the model, and not of this draft
        file.save(who)
        self._read()
        asked, left = self._asked()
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
        if old and not new and not undone and self._is_on_top(old) and old.text == text and title in (None, old.title) and shared in (None, old.shared):
            self._draft, self._mine = old.name, self._digest()
            self.update()
            return Aside([], old.name, left)
        conflicts, exact = self._behind(new, keep or {}, rest)
        if not conflicts and old:
            conflicts = file.take(old, keep, rest).conflicts
        if conflicts:
            return Aside(conflicts, old.name if old else None, left)
        title = title or (old.title if old else "Staging")
        refused: list[tuple[str, str]] = []
        try:
            with file.at(head) as base:
                self._apply(base, asked, new, undone, places, exact, refused)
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
        before, now = _Look(self._seen), _Look(self.file)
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
        self, base: File, asked: dict[str, dict[str, Any]], new: dict[str, dict[str, Any]], undone: dict[str, Any], places: dict[str, Any], exact: set[str], refused: list[tuple[str, str]]
    ) -> None:
        """Does in the file what is new in mine.usda, and takes back what a draft did and is not there any more. `places` are where
        somebody saw what a draft moves. What the model refuses comes into `refused`."""
        file, before, seen = self.file, _Look(base), _Look(self._seen)

        def act(what: str, guid: str, name: str, do: Any) -> None:
            one = _by_guid(file, guid)
            title = (one.Name if one is not None else "") or self._title(path_of(guid))
            file.begin_transaction(f"{what} {title}", [one] if one is not None else [])
            try:
                do(one)
            except (AttributeError, RuntimeError, TypeError, ValueError):
                file.discard_transaction()
                refused.append((guid, name))
                return
            file.end_transaction()

        # who changes what is gone wants it back
        for guid in {**undone, **new}:
            if _by_guid(file, guid) is None and new.get(guid, {}).get(ACTIVE) is not False:
                of = next((some for some in (base, self._seen) if _by_guid(some, guid) is not None), None)
                if of is not None:
                    away = _comes_back(file, of.by_guid(guid))
                    act("Bring back", guid, ACTIVE, lambda _: [file.restore(id) for id in away])
        for guid in {**new, **undone}:
            one, was = _by_guid(file, guid), _by_guid(base, guid)
            if one is None:
                continue
            back = {name: before.value(was, name) if was is not None else None for name in undone.get(guid, ())}
            for name, value in {**back, **new.get(guid, {})}.items():
                if name not in (PLACE, ACTIVE) and (name not in one._class.places or not _alike(name, getattr(one, name), value)):
                    act("Rename" if name == NAME else f"Set {name} of", guid, name, lambda one: setattr(one, name, value))
        # where somebody wants a product is where that is in the world. If what it is in is somewhere else than they saw it, it goes along
        look = _Look(file)
        worlds: dict[str, Any] = {}
        owns: dict[str, Any] = {}
        for guid, says in asked.items():
            one, was = _by_guid(file, guid), _by_guid(self._seen, guid)
            if PLACE not in says or one is None:
                continue
            now = worlds[guid] = look.place(one)
            if PLACE in new.get(guid, {}):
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
                refused.append((guid, PLACE))
                continue
            own = owns[guid] if guid in owns else np.linalg.inv(_Look(file).world(placement.PlacementRelTo)) @ worlds[guid]
            if not _same(_Look.own(one), own):
                act("Move", guid, PLACE, lambda one: _set_place(file, one, own))
        for guid, says in new.items():
            if says.get(ACTIVE) is False and _by_guid(file, guid) is not None:
                act("Remove", guid, ACTIVE, lambda one: [file.remove(other) for other in reversed(_goes_with(file, one))])

    def _wants(self, draft: Draft, now: File, there: File) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], set[str]]:
        """What mine.usda says to show a draft on top of a version of the file, what follows from that, and which products are new or
        have another shape. `there` is the file as the draft has it."""
        wants: dict[str, dict[str, Any]] = {}
        follows: dict[str, dict[str, Any]] = {}
        shapes = set()
        gone: dict[str, Any] = {}
        ids = {edit["id"] for action in self.file.edits(draft) for edit in action["edits"]}
        with self.file.at(draft.version) as base:
            (some, shaped), (others, reshaped) = _touched(base, ids), _touched(there, ids)
            before, look, today = _Look(base), _Look(there), _Look(now)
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
                    then = _Look(back)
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
                look = _Look(there)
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
        self.file.take(draft)
        self.file.save(who)
        if self._find(draft.name):
            # it was no change of the model
            self.file.drop(draft)
        others = Sdf.Layer.CreateAnonymous(".usda")
        others.ImportFromString(draft.text or "#usda 1.0")
        self._draft = self.file.put_aside(draft.title, draft.text, who=who) if others.rootPrims or others.subLayerPaths else ""
        self.file.save(who)
        self._refresh()
        self._show()
        return aside._replace(draft=self._draft or None)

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
                if self._model.GetPrimAtPath(path_of(guid)):
                    prim = Sdf.CreatePrimInLayer(self._marks, path_of(guid).AppendChild("Shape"))
                    _attribute(prim, "primvars:displayColor", Sdf.ValueTypeNames.Color3fArray, Vt.Vec3fArray([Gf.Vec3f(*MARK)]))
                    prim.properties["primvars:displayColor"].SetInfo("interpolation", "constant")
