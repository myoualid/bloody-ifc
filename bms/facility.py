# This file was generated with the assistance of an AI coding tool.
# facility.ifc: a small invented research building with all its equipment, connected with ports. Lengths in metres.
# python facility.py, with ifcopenshell. link.py makes the other files from it.
import math
import random
import uuid

import ifcopenshell
import ifcopenshell.guid
import numpy as np
from ifcopenshell.api import run

random.seed(11)
ifcopenshell.guid.new = lambda: ifcopenshell.guid.compress(uuid.UUID(int=random.getrandbits(128), version=4).hex)
f = run("project.create_file", version="IFC4X3_ADD2")
new = f.create_entity
project = run("root.create_entity", f, ifc_class="IfcProject", name="Harbour Lab")
run("unit.assign_unit", f, length={"is_metric": True, "raw": "METERS"})
model = run("context.add_context", f, context_type="Model")
body = run("context.add_context", f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=model)

# ---- Shapes ----

dot, way = lambda *p: new("IfcCartesianPoint", [float(x) for x in p]), lambda *p: new("IfcDirection", [float(x) for x in p])


def style(name, r, g, b, transparency=0.0):
    s = run("style.add_style", f, name=name)
    colour = {"SurfaceColour": {"Name": None, "Red": r, "Green": g, "Blue": b}, "Transparency": transparency}
    run("style.add_surface_style", f, style=s, ifc_class="IfcSurfaceStyleShading", attributes=colour)
    return s


WALL, SLAB, FLOOR = style("Wall", 0.91, 0.93, 0.92), style("Concrete", 0.74, 0.78, 0.77), style("Floor", 0.84, 0.87, 0.86)
GROUND, WOOD, FRAME = style("Ground", 0.66, 0.73, 0.68), style("Wood", 0.74, 0.61, 0.45), style("Frame", 0.27, 0.34, 0.33)
GLASS, STEEL, DARK = style("Glass", 0.55, 0.72, 0.76, 0.6), style("Galvanised steel", 0.71, 0.76, 0.78), style("Dark metal", 0.20, 0.26, 0.26)
CASE, GREEN, RACK = style("Casing", 0.86, 0.89, 0.88), style("Pump green", 0.07, 0.42, 0.34), style("Rack", 0.16, 0.19, 0.20)
SUPPLY, RETURN = style("Supply air", 0.50, 0.68, 0.76), style("Return air", 0.78, 0.72, 0.58)
CHILLED, HOT = style("Chilled water", 0.13, 0.42, 0.74), style("Hot water", 0.80, 0.33, 0.16)
FILTER, CELL = style("Filter", 0.93, 0.90, 0.76), style("Solar cell", 0.10, 0.17, 0.30)


def solid(profile, at, depth, axis=(0, 0, 1), ref=(1, 0, 0)):
    return new("IfcExtrudedAreaSolid", profile, new("IfcAxis2Placement3D", dot(*at), way(*axis), way(*ref)), way(0, 0, 1), float(depth))


def box(x, y, z, w, d, h):
    place = new("IfcAxis2Placement2D", dot(w / 2, d / 2))
    return solid(new("IfcRectangleProfileDef", "AREA", None, place, float(w), float(d)), (x, y, z), h)


def cylinder(at, radius, depth, axis=(0, 0, 1)):
    ref = (1, 0, 0) if abs(axis[0]) < 0.9 else (0, 1, 0)
    return solid(new("IfcCircleProfileDef", "AREA", None, None, float(radius)), at, depth, axis, ref)


def duct(points, w, h):
    """A rectangular duct along straight legs that are parallel to the axes."""
    legs = []
    for a, b in zip(points, points[1:]):
        size = (w, w, h) if a[2] == b[2] else (w, w, 0)
        low = [min(p, q) - s / 2 for p, q, s in zip(a, b, size)]
        legs.append(box(*low, *(abs(p - q) + s for p, q, s in zip(a, b, size))))
    return legs


def pipe(points, radius, bend=None):
    """A pipe along straight legs, with a round bend at each corner."""
    points, bend = [np.array(p, float) for p in points], bend or radius * 2.5
    line, parts = [points[0]], []
    for a, b, c in zip(points, points[1:], points[2:]):
        into, out = (a - b) / np.linalg.norm(a - b), (c - b) / np.linalg.norm(c - b)
        if np.allclose(into, -out):
            continue
        centre = b + (into + out) * bend
        middle = centre + (b - centre) / np.linalg.norm(b - centre) * bend
        n = len(line)
        line += [b + into * bend, middle, b + out * bend]
        parts += [new("IfcLineIndex", [n, n + 1]), new("IfcArcIndex", [n + 1, n + 2, n + 3])]
    line.append(points[-1])
    parts.append(new("IfcLineIndex", [len(line) - 1, len(line)]))
    curve = new("IfcIndexedPolyCurve", new("IfcCartesianPointList3D", [[float(x) for x in p] for p in line]), parts, False)
    return [new("IfcSweptDiskSolid", curve, float(radius))]


def rotor(radius, blades, chord, hub=0.22, thick=0.16):
    """What turns in a fan: its shaft is the Z of the object, so a page can turn it."""
    parts = [(cylinder((0, 0, -thick / 2), radius * hub, thick), DARK)]
    for i in range(blades):
        a, pitch = 2 * math.pi * i / blades, math.radians(32)
        along, side = (math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0)
        ref = [side[0] * math.cos(pitch), side[1] * math.cos(pitch), math.sin(pitch)]
        profile = new("IfcRectangleProfileDef", "AREA", None, None, float(chord), 0.02)
        parts.append((solid(profile, [x * radius * hub * 0.8 for x in along], radius * (1 - hub * 0.8), along, ref), STEEL))
    return parts


# ---- What the building is made of ----

HEIGHT = {"Ground floor": 0.0, "First floor": 3.8, "Roof": 7.6}
site = run("root.create_entity", f, ifc_class="IfcSite", name="Harbour")
building = run("root.create_entity", f, ifc_class="IfcBuilding", name="Harbour Lab")
storeys = {}
for name, z in HEIGHT.items():
    storeys[name] = one = run("root.create_entity", f, ifc_class="IfcBuildingStorey", name=name)
    one.Elevation = z
run("aggregate.assign_object", f, products=[site], relating_object=project)
run("aggregate.assign_object", f, products=[building], relating_object=site)
run("aggregate.assign_object", f, products=list(storeys.values()), relating_object=building)
for name, z in HEIGHT.items():
    run("geometry.edit_object_placement", f, product=storeys[name], matrix=np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, z], [0, 0, 0, 1]], float))


def shape(element, parts, at, turned=None):
    """Gives an element its parts, each with a style. `at` is in the building, and `turned` has its axes."""
    representation = new("IfcShapeRepresentation", body, "Body", "AdvancedSweptSolid" if any(s.is_a("IfcSweptDiskSolid") for s, _ in parts) else "SweptSolid", [s for s, _ in parts])
    run("geometry.assign_representation", f, product=element, representation=representation)
    for item, look in parts:
        if look:
            new("IfcStyledItem", item, [look], None)
    m = np.eye(4)
    m[:3, 3] = at
    if turned is not None:
        m[:3, :3] = turned
    run("geometry.edit_object_placement", f, product=element, matrix=m)


def put(cls, name, parts, at, storey, kind=None, whole=None, turned=None, **attributes):
    """`at` has its height above the storey. A part of something else says what that is with `whole`."""
    element = run("root.create_entity", f, ifc_class=cls, name=name, predefined_type=kind)
    for key, value in attributes.items():
        setattr(element, key, value)
    if whole:
        run("aggregate.assign_object", f, products=[element], relating_object=whole)
    elif storey:
        run("spatial.assign_container", f, products=[element], relating_structure=storeys[storey])
    shape(element, parts, (at[0], at[1], at[2] + HEIGHT.get(storey, 0)), turned)
    return element


def props(element, **sets):
    for name, values in sets.items():
        if name.startswith("Qto_"):
            run("pset.edit_qto", f, qto=run("pset.add_qto", f, product=element, name=name), properties=values)
        else:
            run("pset.edit_pset", f, pset=run("pset.add_pset", f, product=element, name=name), properties=values)


put("IfcGeographicElement", "Ground", [(box(0, 0, 0, 38, 23, 0.12), GROUND)], (-4, -4, -0.42), None, "TERRAIN")
W, D, T, H = 30.0, 15.0, 0.3, 3.5  # width, depth, thickness of the outer walls, height of a room
SHAFT, STAIR = (13.72, 15.2), (15.32, 18.5)
slabs = {
    "Ground floor": put("IfcSlab", "Ground slab", [(box(0, 0, 0, W, D, 0.3), SLAB)], (0, 0, -0.3), "Ground floor", "BASESLAB"),
    "First floor": put("IfcSlab", "First floor slab", [(box(0, 0, 0, W, D, 0.3), SLAB)], (0, 0, -0.3), "First floor", "FLOOR"),
    "Roof": put("IfcSlab", "Roof slab", [(box(0, 0, 0, W, D, 0.3), SLAB)], (0, 0, -0.3), "Roof", "ROOF"),
}


def hole(host, x, y, z, w, d, h, storey):
    opening = put("IfcOpeningElement", f"Opening in {host.Name}", [(box(0, 0, 0, w, d, h), None)], (x, y, z), None, "OPENING")
    shape(opening, [(box(0, 0, 0, w, d, h), None)], (x, y, z + HEIGHT[storey]))
    run("feature.add_feature", f, feature=opening, element=host)
    return opening


for level in ("First floor", "Roof"):
    hole(slabs[level], SHAFT[0] + 0.1, 8.7, -0.4, 1.28, 5.4, 0.6, level)
hole(slabs["First floor"], STAIR[0] + 0.1, 8.7, -0.4, 1.4, 5.3, 0.6, "First floor")
rim = [box(0, 0, 0, W, 0.2, 0.45), box(0, D - 0.2, 0, W, 0.2, 0.45), box(0, 0.2, 0, 0.2, D - 0.4, 0.45), box(W - 0.2, 0.2, 0, 0.2, D - 0.4, 0.45)]
put("IfcWall", "Parapet", [(one, WALL) for one in rim], (0, 0, 0), "Roof", "PARAPET")

outer = run("root.create_entity", f, ifc_class="IfcWallType", name="Outer wall 300", predefined_type="SOLIDWALL")
inner = run("root.create_entity", f, ifc_class="IfcWallType", name="Partition 120", predefined_type="PARTITIONING")
walls = {}


def wall(name, storey, x, y, w, d, kind=inner):
    walls[storey, name] = one = put("IfcWall", name, [(box(0, 0, 0, w, d, H), WALL)], (x, y, 0), storey, kind.PredefinedType)
    run("type.assign_type", f, related_objects=[one], relating_type=kind, should_map_representations=False)
    props(one, Pset_WallCommon={"IsExternal": kind == outer, "ThermalTransmittance": 0.18} if kind == outer else {"IsExternal": False})
    return one


def filled(cls, name, host, storey, along, at, z, w, h):
    """A window or a door in a wall that runs along x or y, `at` metres from the corner of the building."""
    x, y, _ = np.array(host.ObjectPlacement.RelativePlacement.Location.Coordinates)
    thick = 0.3 if host.Name in ("South wall", "North wall", "West wall", "East wall") else 0.12
    turn = (lambda a, t, u, sa, st, su: box(a, t, u, sa, st, su)) if along == "x" else (lambda a, t, u, sa, st, su: box(t, a, u, st, sa, su))
    place = (at, y) if along == "x" else (x, at)
    size = (w, thick + 0.1) if along == "x" else (thick + 0.1, w)
    shift = (0, -0.05) if along == "x" else (-0.05, 0)
    opening = hole(host, place[0] + shift[0], place[1] + shift[1], z, *size, h, storey)
    b, m = 0.06, thick / 2
    if cls == "IfcWindow":
        panes = max(1, round(w / 1.3))
        parts = [turn(0, m - 0.04, 0, w, 0.08, b), turn(0, m - 0.04, h - b, w, 0.08, b)]
        parts += [turn((w - b) * i / panes, m - 0.04, b, b, 0.08, h - 2 * b) for i in range(panes + 1)]
        parts = [(p, FRAME) for p in parts] + [(turn(b, m - 0.01, b, w - 2 * b, 0.02, h - 2 * b), GLASS)]
    else:
        parts = [(turn(0, m - 0.03, 0, w, 0.06, h), GLASS if name == "Entrance" else WOOD)]
    element = put(cls, name, parts, (*place, z), storey, OverallWidth=float(w), OverallHeight=float(h))
    run("feature.add_filling", f, opening=opening, element=element)
    return element


for level in ("Ground floor", "First floor"):
    wall("South wall", level, 0, 0, W, T, outer), wall("North wall", level, 0, D - T, W, T, outer)
    wall("West wall", level, 0, T, T, D - 2 * T, outer), wall("East wall", level, W - T, T, T, D - 2 * T, outer)
    wall("Corridor wall south", level, T, 6.2, W - 2 * T, 0.12), wall("Corridor wall north", level, T, 8.2, W - 2 * T, 0.12)

# number, name, storey, west, east, south, north, people, wanted temperature, glass (wall: count and width), door, furniture
LOW, HIGH = (0.3, 6.2), (8.32, 14.7)
ROOMS = [
    ("0.01", "Reception", "Ground floor", 0.3, 8.0, LOW, 6, 23, {"South wall": (2, 2.4), "West wall": (1, 2.6)}, 4.0, "lounge"),
    ("0.02", "Café", "Ground floor", 8.12, 17.0, LOW, 24, 23, {"South wall": (3, 2.4)}, 12.0, "cafe"),
    ("0.03", "Workshop", "Ground floor", 17.12, 29.7, LOW, 10, 21, {"South wall": (4, 2.4), "East wall": (1, 2.6)}, 23.0, "bench"),
    ("0.04", "Corridor, ground floor", "Ground floor", 0.3, 29.7, (6.32, 8.2), 0, None, {}, None, None),
    ("0.05", "Plant room", "Ground floor", 0.3, 9.5, HIGH, 0, None, {}, 7.6, None),
    ("0.06", "Server room", "Ground floor", 9.62, 13.6, HIGH, 0, None, {}, 11.2, "racks"),
    ("0.07", "Meeting room Elm", "Ground floor", 18.62, 23.8, HIGH, 10, 22, {"North wall": (2, 1.8)}, 20.6, "meeting"),
    ("0.08", "Meeting room Oak", "Ground floor", 23.92, 29.7, HIGH, 12, 22, {"North wall": (2, 1.8), "East wall": (1, 2.6)}, 26.0, "meeting"),
    ("1.01", "Open office", "First floor", 0.3, 14.0, LOW, 22, 23, {"South wall": (5, 2.1), "West wall": (1, 2.6)}, 7.0, "desks"),
    ("1.02", "Studio", "First floor", 14.12, 22.0, LOW, 10, 23, {"South wall": (3, 2.1)}, 18.0, "desks"),
    ("1.03", "Laboratory", "First floor", 22.12, 29.7, LOW, 8, 21, {"South wall": (2, 2.4), "East wall": (1, 2.6)}, 25.0, "bench"),
    ("1.04", "Corridor, first floor", "First floor", 0.3, 29.7, (6.32, 8.2), 0, None, {}, None, None),
    ("1.05", "Finance", "First floor", 0.3, 6.5, HIGH, 6, 23, {"North wall": (2, 1.8), "West wall": (1, 2.6)}, 3.4, "desks"),
    ("1.06", "Quiet room", "First floor", 6.62, 13.6, HIGH, 8, 23, {"North wall": (2, 1.8)}, 9.6, "lounge"),
    ("1.07", "Meeting room Ash", "First floor", 18.62, 23.8, HIGH, 12, 22, {"North wall": (2, 1.8)}, 20.6, "meeting"),
    ("1.08", "Training room", "First floor", 23.92, 29.7, HIGH, 20, 22, {"North wall": (2, 1.8), "East wall": (1, 2.6)}, 26.0, "desks"),
]
for level in ("Ground floor", "First floor"):
    here = [r for r in ROOMS if r[2] == level]
    for side in (LOW, HIGH):
        row = [r for r in here if r[5] == side]
        for r in row:
            if r[4] < 29.6 and (side == LOW or r[4] not in (13.6,)):
                wall(f"Partition {r[0]}", level, r[4], side[0], 0.12, side[1] - side[0])
    for x, name in ((SHAFT[0] - 0.12, "Shaft wall west"), (SHAFT[1], "Shaft wall east"), (STAIR[1], "Stair wall")):
        wall(name, level, x, HIGH[0], 0.12, HIGH[1] - HIGH[0])

spaces = {}
USE = {"desks": "Office", "meeting": "Meeting", "cafe": "Café", "bench": "Laboratory", "lounge": "Lounge"}


def table(x, y, w, d, h=0.74, look=WOOD):
    legs = [box(x + a, y + b, 0, 0.05, 0.05, h - 0.04) for a in (0.06, w - 0.11) for b in (0.06, d - 0.11)]
    return [(box(x, y, h - 0.04, w, d, 0.04), look)] + [(leg, FRAME) for leg in legs]


def seat(x, y):
    return [(box(x, y, 0.42, 0.42, 0.42, 0.05), GREEN), (cylinder((x + 0.21, y + 0.21, 0), 0.04, 0.42), FRAME)]


def furniture(kind, w, d):
    """Tables and seats for a room of this size, in the coordinates of the room."""
    if kind == "desks":
        for i in range(int((w - 1.2) // 2.1)):
            for j in range(int((d - 1.8) // 2.0)):
                x, y = 0.9 + i * 2.1, 1.1 + j * 2.0
                yield "Desk", table(x, y, 1.6, 0.75) + seat(x + 0.6, y - 0.55) + [(box(x + 0.5, y + 0.5, 0.74, 0.6, 0.04, 0.36), DARK)]
    elif kind == "meeting":
        x, y = w / 2 - 1.5, d / 2 - 0.7
        seats = [s for i in range(4) for s in seat(x + 0.25 + i * 0.7, y - 0.55) + seat(x + 0.25 + i * 0.7, y + 1.55)]
        yield "Meeting table", table(x, y, 3.0, 1.4) + seats
    elif kind == "cafe":
        for i in range(4):
            for j in range(2):
                x, y = 1.0 + i * 1.95, 1.0 + j * 2.1
                yield "Café table", table(x, y, 0.8, 0.8) + seat(x + 0.2, y - 0.5) + seat(x + 0.2, y + 0.88)
    elif kind == "bench":
        for j in (1.1, 3.4):
            yield "Bench", table(1.2, j, w - 2.6, 0.9, 0.92, STEEL)
    elif kind == "lounge":
        yield "Sofa", [(box(1.0, 1.0, 0, 2.2, 0.85, 0.42), GREEN), (box(1.0, 1.0, 0.42, 2.2, 0.2, 0.4), GREEN)] + table(1.4, 2.3, 1.2, 0.7, 0.4)
        yield "Counter", [(box(w - 2.9, d - 2.4, 0, 2.2, 0.6, 1.05), WOOD)]
    elif kind == "racks":
        for i in range(4):
            yield "Server rack", [(box(0.75 + i * 0.66, 2.0, 0, 0.6, 1.0, 2.0), RACK), (box(0.79 + i * 0.66, 1.985, 0.1, 0.52, 0.02, 1.8), GREEN if i % 2 else DARK)]


zones = {}
for number, name, level, x0, x1, (y0, y1), people, wanted, glass, door, kind in ROOMS:
    w, d = x1 - x0, y1 - y0
    room = run("root.create_entity", f, ifc_class="IfcSpace", name=number, predefined_type="INTERNAL")
    room.LongName = name
    spaces[number] = room
    run("aggregate.assign_object", f, products=[room], relating_object=storeys[level])
    shape(room, [(box(0, 0, 0, w, d, H), None)], (x0, y0, HEIGHT[level]))
    props(room, Qto_SpaceBaseQuantities={"NetFloorArea": round(w * d, 1), "Height": H}, Pset_SpaceCommon={"IsExternal": False})
    if people:
        props(room, Pset_SpaceOccupancyRequirements={"OccupancyType": USE[kind] if number != "1.08" else "Training", "OccupancyNumber": people}, Pset_SpaceThermalLoad={"DryBulbTemperature": float(wanted)})
    floor = put("IfcCovering", f"Floor of {number}", [(box(0, 0, 0, w, d, 0.02), FLOOR)], (x0, y0, 0), level, "FLOORING")
    new("IfcRelCoversSpaces", ifcopenshell.guid.new(), RelatingSpace=room, RelatedCoverings=[floor])
    for i, (what, parts) in enumerate(furniture(kind, w, d)):
        put("IfcFurniture", f"{what} {number}-{i + 1}", parts, (x0, y0, 0.02), level)
    if door:
        filled("IfcDoor", f"Door {number}", walls[level, "Corridor wall south" if y0 < 1 else "Corridor wall north"], level, "x", door, 0, 1.0, 2.2)
    for side, (count, wide) in glass.items():
        along, low, long = ("x", x0, w) if side in ("South wall", "North wall") else ("y", y0, d)
        for i in range(count):
            at = low + long * (i + 0.5) / count - wide / 2
            window = filled("IfcWindow", f"Window {number} {side[:1]}{i + 1}", walls[level, side], level, along, at, 0.8, wide, 1.9)
            props(window, Qto_WindowBaseQuantities={"Area": round(wide * 1.9, 2)}, Pset_WindowCommon={"IsExternal": True, "ThermalTransmittance": 0.9})
            new("IfcRelSpaceBoundary", ifcopenshell.guid.new(), RelatingSpace=room, RelatedBuildingElement=window, PhysicalOrVirtualBoundary="PHYSICAL", InternalOrExternalBoundary="EXTERNAL")
filled("IfcDoor", "Entrance", walls["Ground floor", "West wall"], "Ground floor", "y", 6.6, 0, 1.3, 2.3)
for level in ("Ground floor", "First floor"):
    filled("IfcDoor", "Door of the stair", walls[level, "Corridor wall north"], level, "x", 16.4, 0, 1.0, 2.2)
steps = [(box(0, i * 0.255, i * 0.19, 1.2, 0.3, 0.19), SLAB) for i in range(20)]
put("IfcStair", "Stair", steps, (15.55, 8.75, 0), "Ground floor", "STRAIGHT_RUN_STAIR")

# ---- Equipment. Each thing has a type with what the maker says, and a class of Brick where the class in IFC does not say it ----

brick = run("classification.add_classification", f, classification="Brick")
brick.Source, brick.Edition, brick.Specification = "Brick", "1.5", "https://brickschema.org/schema/Brick#"
types, classes, serial = {}, {}, iter(range(4101, 9999, 7))


def called(element, name):
    """The class of Brick, as a classification reference. IfcOpenShell looks there first."""
    if name not in classes:
        address = name if name.startswith("http") else brick.Specification + name
        classes[name] = new("IfcClassificationReference", address, address.split("#")[1], address.split("#")[1].replace("_", " "), brick)
    for rel in f.by_type("IfcRelAssociatesClassification"):
        if rel.RelatingClassification == classes[name]:
            rel.RelatedObjects = [*rel.RelatedObjects, element]
            return
    new("IfcRelAssociatesClassification", ifcopenshell.guid.new(), None, None, None, [element], classes[name])


def device(cls, name, model_name, parts, at, storey, kind=None, brick_class=None, whole=None, turned=None, maker="Example Air", installed="2024-10-14", text=None, sets=None, of_type=None):
    one = put(cls, name, parts, at, storey, kind, whole, turned, **({"Description": text} if text else {}))
    if model_name not in types:
        types[model_name] = kind_of = run("root.create_entity", f, ifc_class=cls + "Type", name=model_name, predefined_type=kind)
        props(kind_of, Pset_ManufacturerTypeInformation={"Manufacturer": maker, "ModelLabel": model_name}, **(of_type or {}))
        if brick_class:
            called(kind_of, brick_class)
    run("type.assign_type", f, related_objects=[one], relating_type=types[model_name], should_map_representations=False)
    number = f"{maker.split()[1][:2].upper()}-{next(serial)}"
    props(one, Pset_ManufacturerOccurrence={"SerialNumber": number}, Pset_InstallationOccurrence={"InstallationDate": installed}, **(sets or {}))
    return one


systems = {}
for name, kind, brick_class in (("Supply air", "AIRCONDITIONING", "Air_System"), ("Chilled water", "CHILLEDWATER", "Chilled_Water_System"), ("Hot water", "HEATING", "Hot_Water_System"), ("Electricity", "ELECTRICAL", "Electrical_System")):
    systems[name] = run("system.add_system", f, ifc_class="IfcDistributionSystem")
    systems[name].Name, systems[name].PredefinedType = name, kind
    called(systems[name], brick_class)
members = {name: [] for name in systems}
flows = {"Supply air": "AIRCONDITIONING", "Chilled water": "CHILLEDWATER", "Hot water": "HEATING", "Electricity": "ELECTRICAL"}


def flow(system, *chain):
    """Connects one thing with the next: air, water or power goes from the first to the last. A list is a branch."""
    for a, b in zip(chain, chain[1:]):
        for source in a if isinstance(a, list) else [a]:
            for sink in b if isinstance(b, list) else [b]:
                out, into = run("system.add_port", f, element=source), run("system.add_port", f, element=sink)
                run("system.connect_port", f, port1=out, port2=into, direction="SOURCE")
                for port, name in ((out, f"To {sink.Name}"), (into, f"From {source.Name}")):
                    port.Name, port.PredefinedType, port.SystemType = name, "PIPE" if "water" in system else "CABLE" if system == "Electricity" else "DUCT", flows[system]
                members[system] += [one for one in (source, sink) if one not in members[system]]


def run_of(cls, name, parts, storey, look, to=None):
    """A duct or pipe that is drawn in the coordinates of the building. A riser goes on to another storey."""
    kind = "RIGIDSEGMENT"
    z = HEIGHT[storey]
    one = put(cls, name, [(p, look) for p in parts], (0, 0, -z), storey, kind)
    if to:
        run("spatial.reference_structure", f, products=[one], relating_structure=storeys[to])
    return one


def ducts(name, points, w, h, storey, look=SUPPLY, to=None):
    return run_of("IfcDuctSegment", name, duct(points, w, h), storey, look, to)


def pipes(name, points, radius, storey, look, to=None):
    return run_of("IfcPipeSegment", name, pipe(points, radius) if len(points) > 1 else points, storey, look, to)


# The air handling unit: outside air comes in at the west, and goes through each part to the shaft
ROOF, X, Y = "Roof", 3.4, 9.6
Z1, Z2, WIDE = 0.35, 2.15, 2.0  # the deck of the supply air, the deck of the return air, and how wide it is
case = [box(0, 0, 0, 9.6, WIDE, 0.22), box(0, 0, 3.9, 9.6, WIDE, 0.08), box(0, 0.05, 1.98, 2.6, WIDE - 0.1, 0.06), box(4.4, 0.05, 1.98, 5.2, WIDE - 0.1, 0.06), box(0, WIDE - 0.05, 0.22, 9.6, 0.05, 3.7)]
posts = [box(x, y, 0.22, 0.07, 0.07, 3.7) for x in (0, 2.4, 4.4, 6.9, 9.53) for y in (0, WIDE - 0.07)]
ahu = device("IfcUnitaryEquipment", "AHU-1", "Air handling unit 12000", [(c, CASE) for c in case] + [(p, FRAME) for p in posts], (X, Y, 0.1), ROOF, "AIRHANDLER", "AHU", text="Air for all rooms", sets={"Pset_Warranty": {"WarrantyPeriod": "P5Y", "PointOfContact": "service@air.example"}})
sideways = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], float)  # the shaft of a fan along the unit
louvre = lambda h: [(box(0, 0.08, 0.05 + i * 0.2, 0.16, WIDE - 0.16, 0.05), DARK) for i in range(int(h / 0.2))]
part = lambda *a, **k: device(*a, whole=ahu, **k)
intake = part("IfcDamper", "Outside air damper", "Damper 200", louvre(1.7), (X + 0.05, Y, Z1), ROOF, "CONTROLDAMPER", "Outside_Damper")
pleats = [(box(i % 2 * 0.12, 0.1 + i * 0.15, 0, 0.3, 0.145, 1.58), FILTER) for i in range(12)]
filters = part("IfcFilter", "Air filter", "Bag filter F7", pleats, (X + 1.3, Y, Z1), ROOF, "AIRPARTICLEFILTER", "Final_Filter", of_type={"Pset_FilterTypeCommon": {"InitialResistance": 90.0, "FinalResistance": 250.0}}, installed="2025-11-03")
spokes = [(cylinder((0, 0, -0.14), 1.72, 0.28), STEEL), (cylinder((0, 0, -0.18), 0.16, 0.36), DARK)]
spokes += [(solid(new("IfcRectangleProfileDef", "AREA", None, None, 0.06, 0.32), (0, 0, 0), 1.74, (math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0)), DARK) for a in (i * math.pi / 3 for i in range(6))]
wheel = part("IfcAirToAirHeatRecovery", "Heat recovery wheel", "Wheel 1750", spokes, (X + 3.4, Y + WIDE / 2, 2.05), ROOF, "ROTARYWHEEL", "Heat_Wheel", turned=sideways)


def coil(look):
    fins = [(box(0, 0.12 + i * 0.147, 0, 0.26, 0.05, 1.5), STEEL) for i in range(12)]
    return fins + [(box(-0.05, 0.04, 0.02 + i * 0.36, 0.36, WIDE - 0.1, 0.07), look) for i in range(5)] + [(cylinder((0.13, -0.1, 0), 0.06, 1.55), look)]


heating = part("IfcCoil", "Heating coil", "Hot water coil 40", coil(HOT), (X + 5.0, Y, Z1), ROOF, "WATERHEATINGCOIL", "Heating_Coil", maker="Example Water")
cooling = part("IfcCoil", "Cooling coil", "Chilled water coil 60", coil(CHILLED), (X + 5.9, Y, Z1), ROOF, "WATERCOOLINGCOIL", "Cooling_Coil", maker="Example Water")
supply = part("IfcFan", "Supply fan", "Plug fan 800", rotor(0.78, 7, 0.34), (X + 8.0, Y + WIDE / 2, Z1 + 0.82), ROOF, "CENTRIFUGALFORWARDCURVED", "Supply_Fan", turned=sideways)
extract = part("IfcFan", "Return fan", "Plug fan 710", rotor(0.7, 7, 0.32), (X + 8.0, Y + WIDE / 2, Z2 + 0.85), ROOF, "CENTRIFUGALBACKWARDINCLINEDCURVED", "Return_Fan", turned=sideways)
outlet = part("IfcDamper", "Exhaust air damper", "Damper 180", louvre(1.6), (X + 0.05, Y, Z2), ROOF, "CONTROLDAMPER", "Exhaust_Damper")

# Ducts: from the unit down the shaft, and along the corridor of each storey
AIR, BACK, RY, MID = (14.1, 10.6), (14.75, 10.6), 10.6, 7.26
level_of = {"Ground floor": 2.95, "First floor": 6.75}
top = 8.75
roof_duct = ducts("Supply duct on the roof", [(X + 9.6, RY, top), (*AIR, top)], 0.6, 0.6, ROOF)
back_duct = ducts("Return duct on the roof", [(X + 9.6, RY, 10.7), (*BACK, 10.7), (*BACK, top)], 0.55, 0.55, ROOF, RETURN)
risers = {
    "First floor": ducts("Supply riser, first floor", [(*AIR, level_of["First floor"]), (*AIR, top)], 0.6, 0.6, "First floor", to=ROOF),
    "Ground floor": ducts("Supply riser, ground floor", [(*AIR, level_of["Ground floor"]), (*AIR, level_of["First floor"])], 0.5, 0.5, "Ground floor", to="First floor"),
}
backs = {
    "First floor": ducts("Return riser, first floor", [(*BACK, level_of["First floor"]), (*BACK, top)], 0.55, 0.55, "First floor", RETURN, ROOF),
    "Ground floor": ducts("Return riser, ground floor", [(*BACK, level_of["Ground floor"]), (*BACK, level_of["First floor"])], 0.45, 0.45, "Ground floor", RETURN, "First floor"),
}
flow("Supply air", intake, filters, wheel, heating, cooling, supply, roof_duct, risers["First floor"], risers["Ground floor"])
flow("Supply air", backs["Ground floor"], backs["First floor"], back_duct, extract, wheel, outlet)
grilles = {}
for level, z in level_of.items():
    grille = ducts(f"Return duct, {level.lower()}", [(*BACK, z), (BACK[0], 7.9, z)], 0.45, 0.35, level, RETURN)
    grilles[level] = put("IfcAirTerminal", f"Return grille, {level.lower()}", [(box(-0.3, -0.06, -0.2, 0.6, 0.06, 0.4), FRAME)], (BACK[0], 7.68, z - HEIGHT[level]), level, "GRILLE")
    flow("Supply air", grilles[level], grille, backs[level])

# Water: the pumps are in the plant room, the chiller is on the roof. The pipes that bring the water back are left out
chiller_case = [(box(0, 0, 0.1, 4.6, 2.1, 0.25), FRAME), (box(0, 0, 0.35, 4.6, 2.1, 1.15), CASE), (box(0.1, -0.03, 0.5, 4.4, 0.04, 0.85), DARK), (box(0, 0, 1.5, 4.6, 2.1, 0.14), FRAME)]
chiller_case += [(cylinder((1.2 + i * 2.2, 1.05, 1.64), 0.92, 0.12), DARK) for i in range(2)]
chiller = device("IfcChiller", "CH-1", "Air cooled chiller 60", chiller_case, (20.0, 9.4, 0), ROOF, "AIRCOOLED", "Chiller", maker="Example Water", text="Chilled water for the cooling coil", sets={"Pset_Warranty": {"WarrantyPeriod": "P3Y", "PointOfContact": "service@water.example"}}, of_type={"Pset_ChillerTypeCommon": {"ChillerCapacity": 60000.0, "NominalEfficiency": 3.4}})
for i in range(2):
    device("IfcFan", f"Condenser fan {i + 1}", "Condenser fan 900", rotor(0.84, 5, 0.42, 0.2, 0.14), (21.2 + i * 2.2, 10.45, 1.86), ROOF, "PROPELLORAXIAL", "Fan", whole=chiller)
boiler = device("IfcBoiler", "B-1", "Condensing boiler 80", [(box(0, 0, 0.1, 1.0, 0.9, 1.6), CASE), (box(0, 0, 0, 1.0, 0.9, 0.1), FRAME), (box(0.2, -0.02, 1.15, 0.6, 0.03, 0.3), DARK), (cylinder((0.5, 0.6, 1.7), 0.1, 1.1), STEEL)], (0.7, 13.3, 0), "Ground floor", "WATER", "Condensing_Natural_Gas_Boiler", maker="Example Water", text="Hot water for all coils")
separator = put("IfcPipeFitting", "Hydraulic separator", [(cylinder((0, 0, 0.4), 0.17, 1.8), CASE), (cylinder((0, 0, 2.2), 0.1, 0.06), CASE), (cylinder((0, 0, 0), 0.05, 0.4), FRAME), (cylinder((0, 0, 1.2), 0.18, 0.05), HOT)], (2.7, 13.75, 0), "Ground floor", "CONNECTOR")


def pump(name, x, y, look, brick_class, text):
    parts = [(box(-0.3, -0.25, 0, 0.6, 0.5, 0.3), SLAB), (cylinder((0, 0, 0.3), 0.21, 0.28), GREEN), (cylinder((0, 0, 0.58), 0.14, 0.5), GREEN), (cylinder((0, 0, 1.08), 0.15, 0.06), DARK), (cylinder((0, -0.34, 0.44), 0.075, 0.68, (0, 1, 0)), look)]
    return device("IfcPump", name, "Inline pump 40" if look == CHILLED else "Inline pump 32", parts, (x, y, 0), "Ground floor", "VERTICALINLINE", brick_class, maker="Example Water", text=text, sets={"Pset_Warranty": {"WarrantyPeriod": "P2Y", "PointOfContact": "service@water.example"}})


chw = [pump(f"CHWP-{i + 1}", 6.9 + i * 1.2, 11.0, CHILLED, "Chilled_Water_Pump", text) for i, text in enumerate(("Chilled water, the pump that runs", "Chilled water, in reserve"))]
hwp = [pump(f"HWP-{i + 1}", 4.2 + i * 1.2, 11.0, HOT, "Hot_Water_Pump", text) for i, text in enumerate(("Hot water, the pump that runs", "Hot water, in reserve"))]
G, F1, R0, PY = 2.45, 6.25, 7.95, {"down": 11.9, "up": 12.5, "hot": 13.1}
shaft_x = 14.3
down = [
    pipes("Chilled water from the chiller", [(20.0, 11.0, 8.3), (17.5, 11.0, 8.3), (17.5, PY["down"], 8.3), (shaft_x, PY["down"], 8.3), (shaft_x, PY["down"], R0)], 0.07, ROOF, CHILLED),
    pipes("Chilled water riser down, first floor", [(shaft_x, PY["down"], F1), (shaft_x, PY["down"], R0)], 0.07, "First floor", CHILLED, ROOF),
    pipes("Chilled water riser down, ground floor", [(shaft_x, PY["down"], G), (shaft_x, PY["down"], F1)], 0.07, "Ground floor", CHILLED, "First floor"),
]
to_pumps = run_of("IfcPipeSegment", "Chilled water to the pumps", pipe([(shaft_x, PY["down"], G), (6.9, PY["down"], G), (6.9, PY["down"], 0.44), (6.9, 11.3, 0.44)], 0.07) + pipe([(8.1, PY["down"], G), (8.1, PY["down"], 0.44), (8.1, 11.3, 0.44)], 0.07), "Ground floor", CHILLED)
from_pumps = run_of("IfcPipeSegment", "Chilled water from the pumps", pipe([(6.9, 10.7, 0.44), (6.9, 10.1, 0.44), (6.9, 10.1, 2.7), (8.1, 10.1, 2.7), (9.2, 10.1, 2.7), (9.2, PY["up"], 2.7), (shaft_x, PY["up"], 2.7)], 0.07) + pipe([(8.1, 10.7, 0.44), (8.1, 10.1, 0.44), (8.1, 10.1, 2.7)], 0.07), "Ground floor", CHILLED)
up = [
    pipes("Chilled water riser up, ground floor", [(shaft_x, PY["up"], 2.7), (shaft_x, PY["up"], F1)], 0.07, "Ground floor", CHILLED, "First floor"),
    pipes("Chilled water riser up, first floor", [(shaft_x, PY["up"], F1), (shaft_x, PY["up"], R0)], 0.07, "First floor", CHILLED, ROOF),
    pipes("Chilled water to the cooling coil", [(shaft_x, PY["up"], R0), (shaft_x, PY["up"], 8.2), (13.6, PY["up"], 8.2), (13.6, 9.2, 8.2), (X + 6.03, 9.2, 8.2), (X + 6.03, 9.5, 8.2)], 0.06, ROOF, CHILLED),
]
flow("Chilled water", chiller, *down, to_pumps, chw, from_pumps, *up, cooling)
to_separator = pipes("Hot water from the boiler", [(1.7, 13.75, 1.3), (2.55, 13.75, 1.3)], 0.05, "Ground floor", HOT)
to_hwp = run_of("IfcPipeSegment", "Hot water to the pumps", pipe([(2.7, 13.6, 1.9), (2.7, 12.6, 1.9), (4.2, 12.6, 1.9), (4.2, 12.6, 0.44), (4.2, 11.3, 0.44)], 0.05) + pipe([(4.2, 12.6, 1.9), (5.4, 12.6, 1.9), (5.4, 12.6, 0.44), (5.4, 11.3, 0.44)], 0.05), "Ground floor", HOT)
from_hwp = run_of("IfcPipeSegment", "Hot water from the pumps", pipe([(4.2, 10.7, 0.44), (4.2, 9.6, 0.44), (4.2, 9.6, G), (5.4, 9.6, G), (9.0, 9.6, G), (9.0, PY["hot"], G), (shaft_x, PY["hot"], G)], 0.05) + pipe([(5.4, 10.7, 0.44), (5.4, 9.6, 0.44), (5.4, 9.6, G)], 0.05), "Ground floor", HOT)
hot_risers = {
    "Ground floor": pipes("Hot water riser, ground floor", [(shaft_x, PY["hot"], G), (shaft_x, PY["hot"], F1)], 0.05, "Ground floor", HOT, "First floor"),
    "First floor": pipes("Hot water riser, first floor", [(shaft_x, PY["hot"], F1), (shaft_x, PY["hot"], R0)], 0.05, "First floor", HOT, ROOF),
}
hot_roof = pipes("Hot water to the heating coil", [(shaft_x, PY["hot"], R0), (shaft_x, PY["hot"], 8.0), (13.3, PY["hot"], 8.0), (13.3, 9.0, 8.0), (X + 5.13, 9.0, 8.0), (X + 5.13, 9.5, 8.0)], 0.045, ROOF, HOT)
hot_mains = {}
for level, z in (("Ground floor", G), ("First floor", F1)):
    parts = pipe([(shaft_x, PY["hot"], z), (13.95, PY["hot"], z), (13.95, 7.85, z), (2.6, 7.85, z)], 0.04) + pipe([(13.95, 7.85, z), (28.4, 7.85, z)], 0.04)
    hot_mains[level] = run_of("IfcPipeSegment", f"Hot water main, {level.lower()}", parts, level, HOT)
flow("Hot water", boiler, to_separator, separator, to_hwp, hwp, from_hwp, hot_risers["Ground floor"], hot_risers["First floor"], hot_roof, heating)
flow("Hot water", from_hwp, hot_mains["Ground floor"])
flow("Hot water", hot_risers["Ground floor"], hot_mains["First floor"])

# In each room: a box that says how much air comes, with a small heater, its ducts, and a thermostat
mains = {}
for level, z in level_of.items():
    for side, end in (("west", 2.6), ("east", 28.4)):
        mains[level, side] = ducts(f"Supply main {side}, {level.lower()}", [(*AIR, z), (AIR[0], MID, z), (end, MID, z)], 0.5, 0.35, level)
        flow("Supply air", risers[level], mains[level, side])
for number, name, level, x0, x1, (y0, y1), people, wanted, glass, door, kind in ROOMS:
    if not people:
        continue
    south, z, base = y0 < 1, level_of[level], HEIGHT[level]
    s = -1 if south else 1
    x, wall_y, size = min(max((x0 + x1) / 2, x0 + 1.5), x1 - 1.5), y1 if south else y0, (x1 - x0) * (y1 - y0)
    if number == "1.02":
        x += 0.6
    air = round(max(size * 20, people * 50) / 50) * 50
    side = "west" if x < AIR[0] else "east"
    branch = ducts(f"Branch to VAV-{number}", [(x, MID + s * 0.25, z), (x, wall_y + s * 0.7, z)], 0.3, 0.25, level)
    away = lambda y, d: y if s > 0 else -y - d  # the box goes on from the corridor into the room
    vav_parts = [(box(-0.35, away(0, 1.0), -0.2, 0.7, 1.0, 0.4), CASE), (box(-0.38, away(0.36, 0.05), -0.22, 0.76, 0.05, 0.44), FRAME), (box(0.35, away(0.15, 0.32), -0.14, 0.2, 0.32, 0.28), GREEN), (box(-0.3, away(0.72, 0.2), -0.21, 0.6, 0.2, 0.42), HOT)]
    vav = device("IfcAirTerminalBox", f"VAV-{number}", f"Air volume box {'250' if air > 1000 else '200'}", vav_parts, (x, wall_y + s * 0.7, z - base), level, "VARIABLEFLOWPRESSUREINDEPENDANT", "Variable_Air_Volume_Box_With_Reheat", text=f"Air for {name}", sets={"Pset_AirTerminalBoxTypeCommon": {"NominalAirFlowRate": air / 3600}})
    hot = pipes(f"Hot water to VAV-{number}", [(x + 0.75, 7.85, z - 0.5), (x + 0.75, wall_y + s * 1.52, z - 0.5), (x + 0.3, wall_y + s * 1.52, z - 0.5)], 0.025, level, HOT)
    end, spread = wall_y + s * 2.9, min((x1 - x0) / 2 - 1.1, 4.6)
    count = 2 if spread < 3 else 3
    out = ducts(f"Duct in {number}", [(x, wall_y + s * 1.7, z), (x, end, z)], 0.3, 0.2, level)
    extra = duct([(x - spread, end, z), (x + spread, end, z)], 0.3, 0.2)
    items = out.Representation.Representations[0]
    items.Items = [*items.Items, *extra]
    for item in extra:
        new("IfcStyledItem", item, [SUPPLY], None)
    diffusers = []
    for i in range(count):
        at = (x - spread + 2 * spread * i / (count - 1), end, z - base)
        diffusers.append(put("IfcAirTerminal", f"Diffuser {number}-{i + 1}", [(box(-0.12, -0.12, -0.3, 0.24, 0.24, 0.25), SUPPLY), (box(-0.28, -0.28, -0.36, 0.56, 0.56, 0.06), CASE)], at, None, "DIFFUSER"))
    run("spatial.assign_container", f, products=diffusers, relating_structure=spaces[number])
    flow("Supply air", mains[level, side], branch, vav, out, diffusers)
    flow("Hot water", hot_mains[level], hot, vav)
    thermostat = device("IfcUnitaryControlElement", f"T-{number}", "Room unit with CO2", [(box(-0.09, 0, -0.06, 0.18, 0.03, 0.12), CASE), (box(-0.06, -0.004, -0.03, 0.12, 0.005, 0.07), DARK)], (door + 1.35, 6.17 if south else 8.32, 1.45), None, "THERMOSTAT", "Thermostat", maker="Example Controls", text=f"Room unit of {name}")
    run("geometry.edit_object_placement", f, product=thermostat, matrix=np.array([[1, 0, 0, door + 1.35], [0, 1, 0, 6.17 if south else 8.32], [0, 0, 1, 1.45 + base], [0, 0, 0, 1]], float))
    run("spatial.assign_container", f, products=[thermostat], relating_structure=spaces[number])
    zones[number] = zone = run("root.create_entity", f, ifc_class="IfcZone", name=f"Zone {number}")
    zone.LongName = name
    called(zone, "https://w3id.org/rec#HVACZone")
    here = [spaces[number]] + [spaces[n] for n, of in (("0.04", "0.01"), ("1.04", "1.01")) if of == number]  # the corridor gets its air from the largest room
    run("group.assign_group", f, products=here, group=zone)

# What has power, and what makes it
crac = device("IfcUnitaryEquipment", "CRAC-1", "Server room cooler 10", [(box(0, 0, 0, 0.9, 0.7, 1.95), CASE), (box(0.08, -0.02, 1.2, 0.74, 0.03, 0.6), DARK), (box(0.08, -0.02, 0.15, 0.74, 0.03, 0.3), DARK)], (12.4, 13.7, 0), "Ground floor", "AIRCONDITIONINGUNIT", "CRAC", text="Cools the server room by itself", sets={"Pset_Warranty": {"WarrantyPeriod": "P2Y", "PointOfContact": "service@air.example"}})
board = device("IfcElectricDistributionBoard", "MB-1", "Main board 250", [(box(0, 0, 0.1, 1.8, 0.4, 1.9), CASE), (box(0, 0, 0, 1.8, 0.4, 0.1), FRAME), (box(0.58, -0.012, 0.15, 0.02, 0.02, 1.8), FRAME), (box(1.18, -0.012, 0.15, 0.02, 0.02, 1.8), FRAME)], (4.4, 14.25, 0), "Ground floor", "DISTRIBUTIONBOARD", "Breaker_Panel", maker="Example Power")
meter = device("IfcFlowMeter", "EM-1", "Energy meter 3P", [(box(0, 0, 0, 0.3, 0.05, 0.3), DARK)], (4.55, 14.2, 1.4), "Ground floor", "ENERGYMETER", "Building_Electrical_Meter", maker="Example Power", text="Power of the whole building")
inverter = device("IfcTransformer", "INV-1", "Solar inverter 25", [(box(0, 0, 0, 0.6, 0.25, 0.8), CASE), (box(0.1, -0.01, 0.5, 0.4, 0.02, 0.18), DARK)], (6.6, 14.4, 1.0), "Ground floor", "INVERTER", "Inverter", maker="Example Power")
tilt = math.radians(14)
rows = []
for i in range(3):
    panel = []
    for j in range(12):
        x = j * 2.28
        ref = (0, math.cos(tilt), math.sin(tilt))
        axis = (0, -math.sin(tilt), math.cos(tilt))
        for w, d, h, look in ((1.1, 1.7, 0.03, FRAME), (1.05, 1.65, 0.036, CELL)):
            for k in (0, 1.12):
                panel.append((solid(new("IfcRectangleProfileDef", "AREA", None, None, d, w), (x + k + 0.56, 0.85, 0.42), h, axis, ref), look))
    rail = [(box(0, y, 0.02, 27.4, 0.05, h), FRAME) for y, h in ((0.25, 0.22), (1.4, 0.5))]
    rows.append(device("IfcSolarDevice", f"PV-{i + 1}", "Solar row 24", panel + rail, (1.3, 0.8 + i * 2.5, 0.0), ROOF, "SOLARPANEL", "PV_Panel", maker="Example Power", text="24 solar panels"))
weather = device("IfcUnitaryControlElement", "WS-1", "Weather mast", [(cylinder((0, 0, 0), 0.035, 2.6), FRAME), (box(-0.35, -0.02, 2.5, 0.7, 0.04, 0.04), FRAME), (cylinder((-0.33, 0, 2.54), 0.08, 0.16), CASE), (cylinder((0.33, 0, 2.54), 0.06, 0.1), DARK)], (28.4, 13.6, 0), ROOF, "WEATHERSTATION", "Weather_Station", maker="Example Controls", text="The weather on the roof")
flow("Electricity", rows, inverter, board)
members["Electricity"] += [meter, crac]
for name, some in members.items():
    run("system.assign_system", f, products=[one for one in some if one.is_a("IfcDistributionElement")], system=systems[name])
run("system.assign_system", f, products=[ahu], system=systems["Supply air"])

f.write("facility.ifc")
print(len(list(f)), "entities,", len(f.by_type("IfcDistributionElement")), "things for air, water and power,", len(f.by_type("IfcRelConnectsPorts")), "connections")
