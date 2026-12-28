# This file was generated with the assistance of an AI coding tool.
# Pipes and ducts as they are built: straight pieces, and a fitting at each bend, branch, joint and change of size.
# Two ports that are connected have the same place, axis and width direction, as IFC 4.3 asks for (IfcDistributionPort). `link` checks it.
import math
from dataclasses import dataclass

import ifcopenshell.guid
import numpy as np
from ifcopenshell.api import run

TUBES = {25: (33.7, 3.2), 32: (42.4, 3.2), 40: (48.3, 3.2), 50: (60.3, 3.6), 65: (76.1, 3.6), 80: (88.9, 4.0), 100: (114.3, 4.5)}  # EN 10255: outer diameter and wall in mm
FLANGES = {65: 185, 80: 200, 100: 220}  # EN 1092-1, PN 16: outer diameter in mm. Smaller pipes have a union
SHEET, FRAME, COLLAR = 0.001, 0.03, 0.05  # of a duct: its wall, the frame at each end, and what a tee has beside its branch
LONGEST = {"Pipe": 6.0, "Duct": 1.5}  # as they are delivered
UP = np.array([0.0, 0.0, 1.0])
unit = lambda v: np.array(v, float) / np.linalg.norm(v)
along = lambda a, b: abs(abs(float(np.dot(a, b))) - 1) < 1e-6
radius = lambda dn: TUBES[dn][0] / 2000
socket = lambda dn: 0.02 + 0.00025 * dn  # how long the thick end of a fitting is
swell = lambda dn: 0.003 + 0.12 * radius(dn)  # and how much thicker than the pipe


def width_way(way, side=None):
    """The direction of the width of a duct that goes this way: horizontal if nothing else is asked. One direction has one sign, so two ports can be compared."""
    side = unit(side) if side is not None else np.array([1.0, 0, 0]) if along(way, UP) else unit(np.cross(UP, way))
    return side * (1 if side[np.argmax(np.abs(side) > 1e-6)] > 0 else -1) + 0.0


@dataclass
class End:
    """Where an element connects: `out` points away from it, `side` is along the width, and `gives` says that the flow leaves it here."""
    element: object
    port: object
    at: np.ndarray
    out: np.ndarray
    size: object  # the nominal diameter of a pipe, or width and height of a duct
    side: np.ndarray
    gives: bool
    joint: str = None  # the fitting that it needs: "flange" or "flexible"


class Line:
    """The pipes or ducts of one system: `look` is the style of the pipe, and `dark` of the ends of its fittings."""

    def __init__(self, f, body, axis, storeys, kind, medium, flow, members, look, dark):
        self.f, self.body, self.axis, self.storeys, self.medium, self.flow, self.members, self.kind = f, body, axis, storeys, medium, flow, members, kind
        self.look, self.dark, self.types, self.sections = look, dark, {}, {}

    # ---- Shapes, in the coordinates of a piece ----

    def _new(self, name, *values, **named):
        return self.f.create_entity(name, *values, **named)

    def _place(self, at, axis, ref):
        point, ways = self._new("IfcCartesianPoint", [float(x) for x in at]), [self._new("IfcDirection", [float(x) for x in v]) for v in (axis, ref)]
        return self._new("IfcAxis2Placement3D", point, *ways)

    def _profile(self, size, wall=None, grow=0.0):
        """What a pipe or duct is when it is cut: hollow, or full if the wall is 0. `grow` makes the outside larger."""
        if self.kind == "Pipe":
            outer, thick = radius(size) + grow, (TUBES[size][1] / 1000 if wall is None else wall) + grow
            return self._new("IfcCircleHollowProfileDef", "AREA", None, None, outer, thick) if wall != 0 else self._new("IfcCircleProfileDef", "AREA", None, None, outer)
        w, h, thick = size[0] + 2 * grow, size[1] + 2 * grow, SHEET if wall is None else wall
        return self._new("IfcRectangleHollowProfileDef", "AREA", None, None, w, h, thick) if thick else self._new("IfcRectangleProfileDef", "AREA", None, None, w, h)

    def _pull(self, profile, at, way, ref, depth, to=None):
        """An extrusion from `at`. With `to` it ends as that profile."""
        z = self._new("IfcDirection", [0.0, 0.0, 1.0])
        if to:
            return self._new("IfcExtrudedAreaSolidTapered", profile, self._place(at, way, ref), z, float(depth), to)
        return self._new("IfcExtrudedAreaSolid", profile, self._place(at, way, ref), z, float(depth))

    def _rim(self, size, at, inward, ref):
        """The end of a fitting: a socket on a pipe, or the frame that a duct is bolted together with. It starts at the port and goes into the piece."""
        if self.kind == "Pipe":
            return self._pull(self._profile(size, None, swell(size)), at, inward, ref, socket(size))
        return self._pull(self._profile(size, FRAME, FRAME), at, inward, ref, 0.02)

    def _rep(self, items, kind):
        for item, look in items:
            self._new("IfcStyledItem", item, [look], None)
        return self._new("IfcShapeRepresentation", self.body, "Body", kind, [item for item, _ in items])

    # ---- Elements ----

    def _type(self, key, name, predefined, items, kind="SweptSolid", part="Fitting", **sets):
        """The type of a piece. The shape of a fitting is in its type, once for all that are the same."""
        if key not in self.types:
            self.types[key] = one = run("root.create_entity", self.f, ifc_class=f"Ifc{self.kind}{part}Type", name=f"{name}, {self.medium}", predefined_type=predefined)
            if items:
                run("geometry.assign_representation", self.f, product=one, representation=self._rep(items(), kind))
            for title, values in sets.items():
                run("pset.edit_pset", self.f, pset=run("pset.add_pset", self.f, product=one, name=title), properties=values)
        return self.types[key]

    def _element(self, name, type_of, frame, heights, own=None):
        """A piece in the building. It is in the storey where it starts, and the others that it goes through refer to it."""
        fitting = own is None
        one = run("root.create_entity", self.f, ifc_class=f"Ifc{self.kind}{'Fitting' if fitting else 'Segment'}", name=name, predefined_type=type_of.PredefinedType)
        inside = [s for s in self.storeys if s.Elevation - 0.3 <= min(heights)] or self.storeys[:1]
        run("spatial.assign_container", self.f, products=[one], relating_structure=inside[-1])
        for storey in self.storeys:
            if min(heights) < storey.Elevation - 0.3 < max(heights):
                run("spatial.reference_structure", self.f, products=[one], relating_structure=storey)
        if own:
            for representation in own:
                run("geometry.assign_representation", self.f, product=one, representation=representation)
        run("type.assign_type", self.f, related_objects=[one], relating_type=type_of, should_map_representations=fitting)
        run("geometry.edit_object_placement", self.f, product=one, matrix=np.round(frame, 9))
        return one

    def port(self, element, at, out, size, gives, side=None, joint=None, name=None):
        """A port. Its axis goes with the flow: out of the element where that gives, and into it where that takes."""
        at, out = np.array(at, float), unit(out)
        side = width_way(out, side)
        one = run("system.add_port", self.f, element=element)
        one.Name, one.FlowDirection = name or ("Outlet" if gives else "Inlet"), "SOURCE" if gives else "SINK"
        one.PredefinedType, one.SystemType = self.kind.upper(), self.flow
        if element not in self.members:
            self.members.append(element)
        return self._put(End(element, one, at, out, size, side, gives, joint))

    def _put(self, end):
        axis, frame = end.out if end.gives else -end.out, np.eye(4)
        frame[:3, 0], frame[:3, 1], frame[:3, 2], frame[:3, 3] = end.side, np.cross(axis, end.side), axis, end.at
        run("geometry.edit_object_placement", self.f, product=end.port, matrix=np.round(frame, 9))
        return end

    def link(self, a, b):
        """Connects two ends, if they meet."""
        square = self.kind == "Pipe" or abs(a.size[0] - a.size[1]) < 1e-9
        if not (a.gives and not b.gives and a.size == b.size and np.allclose(a.at, b.at, atol=1e-6) and np.allclose(a.out, -b.out, atol=1e-6) and (square or along(a.side, b.side))):
            raise ValueError(f"{a.element.Name} and {b.element.Name} do not meet: {a} {b}")
        if not np.allclose(a.side, b.side, atol=1e-6):  # what is round or square fits either way, but the two ports say the same
            b.side = a.side
            self._put(b)
        self._new("IfcRelConnectsPorts", ifcopenshell.guid.new(), RelatingPort=a.port, RelatedPort=b.port)

    def _label(self, size):
        return f"DN{size}" if self.kind == "Pipe" else f"{round(size[0] * 1000)}×{round(size[1] * 1000)}"

    def _straight(self, last, way, length, name):
        """One straight piece. Its section comes from its type, and its axis goes from the inlet to the outlet."""
        size, f = last.size, self.f
        if ("straight", size) not in self.types:
            profile, what = self._profile(size), "Steel" if self.kind == "Pipe" else "Galvanised steel"
            profile.ProfileName = f"{self.kind} {self._label(size)}"
            facts = {"Pset_PipeSegmentTypeCommon": {"NominalDiameter": size / 1000, "OuterDiameter": 2 * radius(size), "InnerDiameter": 2 * radius(size) - TUBES[size][1] / 500}} if self.kind == "Pipe" else {"Pset_DuctSegmentTypeCommon": {"CrossSectionShape": ["RECTANGULAR"], "NominalDiameterOrWidth": size[0], "NominalHeight": size[1]}}
            type_of = self._type(("straight", size), profile.ProfileName, "RIGIDSEGMENT", None, part="Segment", **facts)
            material = next((m for m in f.by_type("IfcMaterial") if m.Name == what), None) or self._new("IfcMaterial", what)
            layers = self._new("IfcMaterialProfileSet", profile.ProfileName, None, [self._new("IfcMaterialProfile", profile.ProfileName, None, material, profile)])
            self._new("IfcRelAssociatesMaterial", ifcopenshell.guid.new(), None, None, None, [type_of], layers)
            self.sections[size] = (profile, self._new("IfcMaterialProfileSetUsage", layers))
        profile, usage = self.sections[size]
        items = [(self._pull(profile, (0, 0, 0), (0, 0, 1), (1, 0, 0), length), self.look)]
        if self.kind == "Duct":  # it comes with a frame at each end, and two frames are bolted together
            items += [(self._rim(size, (0, 0, z), (0, 0, way_in), (1, 0, 0)), self.dark) for z, way_in in ((0, 1), (length, -1))]
        body = self._rep(items, "SweptSolid")
        line = self._new("IfcPolyline", [self._new("IfcCartesianPoint", [0.0, 0.0, z]) for z in (0.0, float(length))])
        axis = self._new("IfcShapeRepresentation", self.axis, "Axis", "Curve3D", [line])
        end = last.at + way * length
        one = self._element(name, self.types["straight", size], self._frame(last.at, last.side, way), (last.at[2], end[2]), (axis, body))
        used = next((rel for rel in usage.AssociatedTo), None)
        if used:
            used.RelatedObjects = [*used.RelatedObjects, one]
        else:
            self._new("IfcRelAssociatesMaterial", ifcopenshell.guid.new(), None, None, None, [one], usage)
        run("pset.edit_qto", f, qto=run("pset.add_qto", f, product=one, name=f"Qto_{self.kind}SegmentBaseQuantities"), properties={"Length": round(float(length), 4)})
        return self._through(one, last, end, way)

    def _frame(self, at, x, z):
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, np.cross(z, x), z, at
        return m

    def _through(self, one, last, at, way, size=None, side=None):
        """Gives a new piece its two ports, connects the first to what is there, and returns the second."""
        self.link(last, self.port(one, last.at, last.out * -1, last.size, False, last.side))
        return self.port(one, at, way, size or last.size, True, last.side if side is None else side)

    # Fittings on a straight line: their Z goes with the flow, from the inlet at 0

    def _inline(self, last, name, length, type_of, size=None, side=None):
        end = last.at + last.out * length
        one = self._element(name, type_of, self._frame(last.at, last.side, last.out), (last.at[2], end[2]))
        return self._through(one, last, end, last.out, size, side)

    def _coupling(self, last, name):
        size, half = last.size, socket(last.size)
        make = lambda: [(self._pull(self._profile(size, None, swell(size)), (0, 0, 0), (0, 0, 1), (1, 0, 0), 2 * half), self.dark)]
        return self._inline(last, f"{name}, coupling", 2 * half, self._type(("coupling", size), f"Coupling {self._label(size)}", "CONNECTOR", make))

    def _joint(self, last, name, what):
        """What connects a pipe or duct with a device, so that a person can take the device out."""
        size, length = last.size, self._joint_length(last.size)
        if self.kind == "Duct":
            make = lambda: [(self._pull(self._profile(size), (0, 0, 0), (0, 0, 1), (1, 0, 0), length), self.dark), (self._rim(size, (0, 0, 0), (0, 0, 1), (1, 0, 0)), self.look), (self._rim(size, (0, 0, length), (0, 0, -1), (1, 0, 0)), self.look)]
        else:
            disc = FLANGES[size] / 2000 if size in FLANGES else radius(size) + 0.012
            ring = lambda grow, z, depth: self._pull(self._profile(size, None, grow), (0, 0, z), (0, 0, 1), (1, 0, 0), depth)
            make = lambda: [(ring(disc - radius(size), z, length * 0.42), self.dark) for z in (0, length * 0.58)] + [(ring(0, length * 0.42, length * 0.16), self.look)]
        return self._inline(last, f"{name}, {what}", length, self._type((what, size), f"{what.capitalize()} {self._label(size)}", "CONNECTOR", make))

    def _joint_length(self, size):
        return 0.12 if self.kind == "Duct" else 0.05

    def _taper_length(self, a, b):
        if self.kind == "Pipe":
            return 0.04 + 0.0006 * max(a, b) + socket(a) + socket(b)
        return max(0.2, 1.5 * max(abs(p - q) for p, q in zip(a, b)))

    def _taper(self, last, name, size, side):
        """From one size to another, around the same middle."""
        first, length = last.size, self._taper_length(last.size, size)
        turned = self.kind == "Duct" and not along(side, last.side)
        there = (size[1], size[0]) if turned else size
        ends = lambda: [(self._rim(first, (0, 0, 0), (0, 0, 1), (1, 0, 0)), self.dark), (self._rim(there, (0, 0, length), (0, 0, -1), (1, 0, 0)), self.dark)]
        cut = lambda dn: socket(dn) if self.kind == "Pipe" else 0
        make = lambda: [(self._pull(self._profile(first), (0, 0, cut(first)), (0, 0, 1), (1, 0, 0), length - cut(first) - cut(size), self._profile(there)), self.look), *ends()]
        type_of = self._type(("taper", first, there), f"Reducer {self._label(first)} to {self._label(there)}", "TRANSITION", make, "AdvancedSweptSolid", Pset_FittingTransition={"NominalLength": length})
        return self._inline(last, f"{name}, reducer", length, type_of, size, side)

    # Bends: X is the flow that comes in, the corner is at 0, and it turns to Y

    def _bend_size(self, size, side, way, on):
        """The radius of a bend, what it takes from each leg, its angle, and its height in the plane of the bend."""
        angle = math.acos(max(-1.0, min(1.0, float(np.dot(way, on)))))
        if self.kind == "Pipe":
            turn = 0.0015 * size  # a long bend: 1.5 times the diameter
            return turn, turn * math.tan(angle / 2) + socket(size), angle, None
        flat = along(side, unit(np.cross(way, on)))  # the width stays as it is
        deep = size[1] if flat else size[0]
        turn = deep / 2 + (0.1 if deep <= 0.3 else 0.15)
        return turn, turn * math.tan(angle / 2), angle, flat

    def _bend(self, last, on, name):
        size, way = last.size, last.out
        turn, take, angle, flat = self._bend_size(size, last.side, way, on)
        normal = unit(np.cross(way, on))
        corner = last.at + way * take
        leg = socket(size) if self.kind == "Pipe" else 0

        def make():
            c, s = math.cos(angle), math.sin(angle)
            start = np.array([leg - take, 0.0, 0.0])
            spot = lambda r, a: start + [r * math.sin(a), turn - r * math.cos(a), 0]  # so far from the middle of the turn, after so much of it
            width = lambda x, y: (0, 0, 1) if flat else (x, y, 0)  # of the duct at this end
            points = lambda some: self._new("IfcCartesianPointList3D", [[float(x) for x in p] for p in some])
            if self.kind == "Pipe":
                curve = self._new("IfcIndexedPolyCurve", points([spot(turn, angle * i / 2) for i in range(3)]), [self._new("IfcArcIndex", [1, 2, 3])], False)
                arc = self._new("IfcSweptDiskSolid", curve, radius(size), radius(size) - TUBES[size][1] / 1000)
            else:
                deep, wide = (size[1], size[0]) if flat else size
                solids = []
                for less, more in ((0, 0), (SHEET, 0.01)):  # the outside, and what is hollow in it: that goes on at both ends, so they are open
                    near, far, on_ = turn - deep / 2 + less, turn + deep / 2 - less, np.array([c, s, 0]) * more
                    corners = [spot(far, 0), spot(far, angle / 2), spot(far, angle), spot(near, angle), spot(near, angle / 2), spot(near, 0)]
                    if more:
                        corners = [*corners[:3], corners[2] + on_, corners[3] + on_, *corners[3:], corners[5] - [more, 0, 0], corners[0] - [more, 0, 0]]
                        parts = [("IfcArcIndex", [1, 2, 3]), ("IfcLineIndex", [3, 4, 5, 6]), ("IfcArcIndex", [6, 7, 8]), ("IfcLineIndex", [8, 9, 10, 1])]
                    else:
                        parts = [("IfcArcIndex", [1, 2, 3]), ("IfcLineIndex", [3, 4]), ("IfcArcIndex", [4, 5, 6]), ("IfcLineIndex", [6, 1])]
                    outline = self._new("IfcIndexedPolyCurve", self._new("IfcCartesianPointList2D", [[float(p[0]), float(p[1])] for p in corners]), [self._new(name_, index) for name_, index in parts], False)
                    solids.append(self._pull(self._new("IfcArbitraryClosedProfileDef", "AREA", None, outline), (0, 0, less - wide / 2), (0, 0, 1), (1, 0, 0), wide - 2 * less))
                arc = self._new("IfcCsgSolid", self._new("IfcBooleanResult", "DIFFERENCE", *solids))
            return [(arc, self.look), (self._rim(size, (-take, 0, 0), (1, 0, 0), width(0, 1)), self.dark), (self._rim(size, (take * c, take * s, 0), (-c, -s, 0), width(-s, c)), self.dark)]

        type_of = self._type(("bend", size, flat, round(angle, 4)), f"Bend {round(math.degrees(angle))}° {self._label(size)}{'' if flat is not False else ', flat'}", "BEND", make, "AdvancedSweptSolid" if self.kind == "Pipe" else "SolidModel", Pset_FittingBend={"BendAngle": angle, "BendRadius": turn})
        end = corner + on * take
        frame = self._frame(corner, way, normal)
        one = self._element(f"{name}, bend", type_of, frame, (last.at[2], end[2]))
        side = last.side * math.cos(angle) + np.cross(normal, last.side) * math.sin(angle) + normal * np.dot(normal, last.side) * (1 - math.cos(angle))  # it turns with the bend
        return self._through(one, last, end, on, None, side)

    def tee(self, name, at, way, branch, size, small, side=None, gives=(False, True, True)):
        """A straight piece with a branch, around a point: the ends before and after that point, and the end of the branch."""
        way, branch, at = unit(way), unit(branch), np.array(at, float)
        side, normal = width_way(way, side), np.cross(way, branch)
        aside = width_way(branch, side if along(branch, UP) else None)
        if self.kind == "Pipe":
            half, out, key = radius(small) + socket(size) + 0.01, radius(size) + socket(small) + 0.01, ("tee", size, small)
            sections = lambda grow: (self._new("IfcCircleProfileDef", "AREA", None, None, radius(size) - (0 if grow else TUBES[size][1] / 1000)), self._new("IfcCircleProfileDef", "AREA", None, None, radius(small) - (0 if grow else TUBES[small][1] / 1000)))
        else:
            deep, wide = (size if along(side, branch) else size[::-1]), (small if along(aside, way) else small[::-1])  # along the branch and across, along the way and across
            half, out, key = wide[0] / 2 + COLLAR, deep[0] / 2 + COLLAR, ("tee", tuple(deep), tuple(wide))
            less = lambda pair, grow: [x - (0 if grow else 2 * SHEET) for x in pair]
            sections = lambda grow: (self._new("IfcRectangleProfileDef", "AREA", None, None, *less(deep, grow)), self._new("IfcRectangleProfileDef", "AREA", None, None, *less(wide, grow)))

        def make():
            solids = []
            for grow in (True, False):  # the outside, and what is hollow in it
                more, (a, b) = 0 if grow else 0.01, sections(grow)
                main = self._pull(a, (-half - more, 0, 0), (1, 0, 0), (0, 1, 0), 2 * (half + more))
                other = self._pull(b, (0, 0, 0), (0, 1, 0), (1, 0, 0), out + more)
                solids.append(self._new("IfcBooleanResult", "UNION", main, other))
            whole = self._new("IfcCsgSolid", self._new("IfcBooleanResult", "DIFFERENCE", *solids))
            across, beside = ((0, 1, 0) if along(side, branch) else (0, 0, 1)), ((1, 0, 0) if along(aside, way) else (0, 0, 1))
            return [(whole, self.look), (self._rim(size, (-half, 0, 0), (1, 0, 0), across), self.dark), (self._rim(size, (half, 0, 0), (-1, 0, 0), across), self.dark), (self._rim(small, (0, out, 0), (0, -1, 0), beside), self.dark)]

        type_of = self._type(key, f"Tee {self._label(size)} with {self._label(small)}{', in the wide side' if self.kind == 'Duct' and not along(side, branch) else ''}", "JUNCTION", make, "SolidModel", Pset_FittingJunction={"JunctionType": ["TEE"]})
        places = [(at - way * half, -way, size, side, "Before"), (at + way * half, way, size, side, "After"), (at + branch * out, branch, small, aside, "Branch")]
        one = self._element(f"{name}, tee", type_of, self._frame(at, way, normal), [p[0][2] for p in places])
        return [self.port(one, where, outward, dim, give, wide, name=title) for (where, outward, dim, wide, title), give in zip(places, gives)]

    # ---- A run from one end to another ----

    def route(self, start, *steps, size=None, side=None):
        """Goes from one end through corners to another end, with all the fittings on the way. A name is for all that comes after it, a size too, and a point on a straight line is a joint."""
        *steps, end = steps
        name, names, points, sizes = None, [], [start.at], {}
        for step in steps:
            if isinstance(step, str):
                name = step
            elif isinstance(step, int) or len(step) == 2:
                sizes[len(names)] = step
            else:
                points.append(np.array(step, float))
                names.append(name)
        points.append(end.at)
        names.append(name)
        ways = [unit(b - a) for a, b in zip(points, points[1:])]
        if not (np.allclose(start.out, ways[0]) and np.allclose(end.out, -ways[-1])):
            raise ValueError(f"{names[0]}: it does not leave or arrive in the direction of its ends")
        size = size or start.size
        last = start
        if start.joint:
            last = self._joint(last, names[0], start.joint)
        side = width_way(ways[0], side if side is not None else last.side if self.kind == "Duct" else None)
        if last.size != size:
            last = self._taper(last, names[0], size, side)
        for i, way in enumerate(ways):
            final = i == len(ways) - 1
            if sizes.get(i, size) != size:
                size = sizes[i]
                last = self._taper(last, names[i], size, last.side)
            if final:
                after = (self._taper_length(size, end.size) if size != end.size else 0) + (self._joint_length(end.size) if end.joint else 0)
            elif np.allclose(way, ways[i + 1]):
                after = socket(size) if self.kind == "Pipe" else 0
            else:
                after = self._bend_size(size, last.side, way, ways[i + 1])[1]
            room = float(np.dot(points[i + 1] - last.at, way)) - after
            if room < -1e-6:
                raise ValueError(f"{names[i]}: the fittings need {-room:.3f} m more before {np.round(points[i + 1], 2)}")
            if room > 1e-6:
                count = math.ceil(room / LONGEST[self.kind] - 1e-9)
                between = 2 * socket(size) if self.kind == "Pipe" else 0
                for n in range(count):
                    if n and between:
                        last = self._coupling(last, names[i])
                    last = self._straight(last, way, (room - (count - 1) * between) / count, names[i])
            if not final:
                if not np.allclose(way, ways[i + 1]):
                    last = self._bend(last, ways[i + 1], names[i])
                elif self.kind == "Pipe":
                    last = self._coupling(last, names[i])
        if size != end.size:
            last = self._taper(last, names[-1], end.size, end.side)
        if end.joint:
            last = self._joint(last, names[-1], end.joint)
        self.link(last, end)
