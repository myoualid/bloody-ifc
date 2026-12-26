# This file was generated with the assistance of an AI coding tool.
# house.ifc: a small invented house, for the pictures and the trial of the white paper. Lengths in metres.
import ifcopenshell.util.placement, ifcopenshell, ifcopenshell.api, ifcopenshell.guid, random, numpy as np, uuid
from ifcopenshell.api import run
random.seed(7)
ifcopenshell.guid.new = lambda: ifcopenshell.guid.compress(uuid.UUID(int=random.getrandbits(128), version=4).hex)
f = run("project.create_file", version="IFC4X3_ADD2")
new = f.create_entity
project = run("root.create_entity", f, ifc_class="IfcProject", name="Small house")
run("unit.assign_unit", f, length={"is_metric": True, "raw": "METERS"})
model = run("context.add_context", f, context_type="Model")
body = run("context.add_context", f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=model)
site = run("root.create_entity", f, ifc_class="IfcSite", name="Garden")
house = run("root.create_entity", f, ifc_class="IfcBuilding", name="House")
ground = run("root.create_entity", f, ifc_class="IfcBuildingStorey", name="Ground floor")
attic = run("root.create_entity", f, ifc_class="IfcBuildingStorey", name="Attic")
run("aggregate.assign_object", f, products=[site], relating_object=project)
run("aggregate.assign_object", f, products=[house], relating_object=site)
run("aggregate.assign_object", f, products=[ground, attic], relating_object=house)

def style(name, r, g, b, t=0.):
    s = run("style.add_style", f, name=name)
    run("style.add_surface_style", f, style=s, ifc_class="IfcSurfaceStyleShading", attributes={"SurfaceColour": {"Name": None, "Red": r, "Green": g, "Blue": b}, "Transparency": t})
    return s
render, timber, tile, glass, stone, grass = (style(*a) for a in (("White render", .90, .89, .86), ("Larch", .66, .50, .34), ("Slate", .33, .39, .41), ("Glass", .45, .62, .68, .55), ("Stone", .60, .62, .61), ("Grass", .62, .70, .60)))
dot = lambda *p: new("IfcCartesianPoint", [float(x) for x in p]); way = lambda *p: new("IfcDirection", [float(x) for x in p])
def solid(points, depth, at=(0, 0, 0), axis=(0, 0, 1), ref=(1, 0, 0)):  # a profile, pushed along the axis of its place
    line = new("IfcIndexedPolyCurve", new("IfcCartesianPointList2D", [[float(a) for a in p] for p in points]), [new("IfcLineIndex", [*range(1, len(points) + 1), 1])])
    return new("IfcExtrudedAreaSolid", new("IfcArbitraryClosedProfileDef", "AREA", None, line), new("IfcAxis2Placement3D", dot(*at), way(*axis), way(*ref)), way(0, 0, 1), float(depth))
box = lambda w, d, h, at=(0, 0, 0): solid([(0, 0), (w, 0), (w, d), (0, d)], h, at)
def put(cls, name, solids, look, at=(0, 0, 0), turn=0, storey=ground, kind=None, **attributes):
    e = run("root.create_entity", f, ifc_class=cls, name=name, predefined_type=kind)
    for k, v in attributes.items(): setattr(e, k, v)
    shape = new("IfcShapeRepresentation", body, "Body", "SweptSolid", solids)
    run("geometry.assign_representation", f, product=e, representation=shape)
    if look: run("style.assign_representation_styles", f, shape_representation=shape, styles=look if isinstance(look, list) else [look])
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn)); m = np.array([[c, -s, 0, at[0]], [s, c, 0, at[1]], [0, 0, 1, at[2]], [0, 0, 0, 1]], float)
    run("geometry.edit_object_placement", f, product=e, matrix=m)
    if storey: run("spatial.assign_container", f, products=[e], relating_structure=storey)
    return e
L, W, H, T, R = 9., 6., 2.6, .3, 2.6  # length, width, height of the walls, their thickness, height of the roof
put("IfcGeographicElement", "Lawn", [solid([(-1.9, -3.7), (11.1, -3.7), (11.1, 7.9), (-1.9, 7.9)], .1)], grass, (0, 0, -.35), storey=site, kind="TERRAIN")
put("IfcSlab", "Floor", [box(L, W, .25)], stone, (0, 0, -.25), kind="FLOOR")
terrace = put("IfcSlab", "Terrace", [box(5.2, 2.4, .2)], stone, (3.4, -2.4, -.25), kind="FLOOR")
def wall(name, length, at, turn, points=None):
    shape = solid(points, T, (0, T, 0), (0, -1, 0)) if points else box(length, T, H)
    return put("IfcWall", name, [shape], render, at, turn, kind="SOLIDWALL")
gable = [(0, 0), (W, 0), (W, H), (W / 2, H + R - .12), (0, H)]
south = wall("South wall", L - 2 * T, (T, 0, 0), 0); north = wall("North wall", L - 2 * T, (L - T, W, 0), 180)
east = wall("East wall", W, (L, 0, 0), 90, gable); west = wall("West wall", W, (0, W, 0), -90, gable)
inner = put("IfcWall", "Inner wall", [box(W - 2 * T, .12, H)], render, (3.2, T, 0), 90, kind="PARTITIONING")
floor = put("IfcSlab", "Attic floor", [box(L - 2 * T, W - 2 * T, .2)], timber, (T, T, H - .2), storey=attic, kind="FLOOR")
def hole(host, name, cls, x, z, w, h, panes, **attributes):  # an opening in a wall, and a frame with glass or a door in it
    base = np.array(ifcopenshell.util.placement.get_local_placement(host.ObjectPlacement)); turn = np.degrees(np.arctan2(base[1, 0], base[0, 0]))
    at = lambda x, y, z: tuple((base @ [x, y, z, 1])[:3])
    o = put("IfcOpeningElement", f"Opening of {name}", [box(w, T + .2, h, (0, -.1, 0))], None, at(x, 0, z), turn, storey=None, kind="OPENING")
    run("feature.add_feature", f, feature=o, element=host)
    b, parts = .07, []
    if cls == "IfcWindow":
        parts = [box(w, .08, b), box(w, .08, b, (0, 0, h - b)), box(b, .08, h - 2 * b, (0, 0, b)), box(b, .08, h - 2 * b, (w - b, 0, b))] + [box(b, .08, h - 2 * b, (w * i / panes - b / 2, 0, b)) for i in range(1, panes)] + [box(w - 2 * b, .02, h - 2 * b, (b, .03, b))]
        looks = [timber] * (len(parts) - 1) + [glass]
    else: parts, looks = [box(w, .08, h), box(.03, .06, .35, (w - .14, -.06, h * .42))], [timber, stone]
    e = put(cls, name, parts, None, at(x, .11, z), turn, OverallWidth=w, OverallHeight=h, **attributes)
    for part, look in zip(parts, looks): new("IfcStyledItem", part, [look], None)
    run("feature.add_filling", f, opening=o, element=e)
    return e
door = hole(south, "Front door", "IfcDoor", .8, 0, 1., 2.15, 1)
hole(south, "Terrace window", "IfcWindow", 3.7, .02, 3.8, 2.2, 3)
hole(north, "Kitchen window", "IfcWindow", .9, 1., 1.6, 1.2, 2); hole(north, "Bath window", "IfcWindow", 6.3, 1.3, .9, .9, 1)
hole(east, "Living window", "IfcWindow", 2.1, .9, 1.8, 1.3, 2); hole(west, "Study window", "IfcWindow", 2.1, .9, 1.8, 1.3, 2)
hole(east, "Attic window east", "IfcWindow", 2.4, 3., 1.2, 1., 2); hole(west, "Attic window west", "IfcWindow", 2.4, 3., 1.2, 1., 2)
o, k = .45, R / (W / 2); half = lambda s: [(s * -o, -o * k), (s * (W / 2), R), (s * (W / 2), R + .26), (s * -o, .26 - o * k)]
roof = [put("IfcRoof" if 0 else "IfcSlab", n, [solid(half(1), L + 2 * o)], tile, storey=attic, kind="ROOF") for n in ("Roof south", "Roof north")]
for e, m in zip(roof, ([[0, 0, 1, -o], [1, 0, 0, 0], [0, 1, 0, H], [0, 0, 0, 1]], [[0, 0, -1, L + o], [-1, 0, 0, W], [0, 1, 0, H], [0, 0, 0, 1]])): run("geometry.edit_object_placement", f, product=e, matrix=np.array(m, float))
put("IfcChimney", "Chimney", [box(.7, .7, 2.2)], render, (6.6, 3.7, H + 1.), storey=attic)
for i, x in enumerate((3.6, 5.95, 8.3)): put("IfcColumn", f"Post {i + 1}", [box(.12, .12, 2.38)], timber, (x, -2.3, -.05), kind="COLUMN")
put("IfcBeam", "Beam", [box(5.1, .12, .2)], timber, (3.45, -2.3, 2.33), kind="BEAM")
put("IfcSlab", "Canopy", [box(5.4, 2.5, .1)], tile, (3.3, -2.52, 2.53), kind="ROOF")
outer = run("root.create_entity", f, ifc_class="IfcWallType", name="Outer wall 300", predefined_type="SOLIDWALL"); part = run("root.create_entity", f, ifc_class="IfcWallType", name="Partition 120", predefined_type="PARTITIONING")
run("type.assign_type", f, related_objects=[south, north, east, west], relating_type=outer, should_map_representations=False); run("type.assign_type", f, related_objects=[inner], relating_type=part, should_map_representations=False)
def props(e, name, **values): run("pset.edit_pset", f, pset=run("pset.add_pset", f, product=e, name=name), properties=values)
for w, rating in ((south, "REI 60"), (north, "REI 60"), (east, "REI 30"), (west, "REI 60")): props(w, "Pset_WallCommon", IsExternal=True, LoadBearing=True, FireRating=rating, ThermalTransmittance=.18)
props(inner, "Pset_WallCommon", IsExternal=False, LoadBearing=False, FireRating="EI 30")
for w in f.by_type("IfcWindow"): props(w, "Pset_WindowCommon", IsExternal=True, ThermalTransmittance=.9)
props(door, "Pset_DoorCommon", IsExternal=True, FireRating="EI 30", ThermalTransmittance=1.1)
brick = run("material.add_material", f, name="Brick", category="brick"); run("material.assign_material", f, products=[south, north, east, west], material=brick)
f.write("house.ifc")
print(len(list(f)), "entities,", len(f.by_type("IfcElement")), "elements,", south.GlobalId)
