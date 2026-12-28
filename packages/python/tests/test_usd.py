# This file was generated with the assistance of an AI coding tool.
"""Tests of ifcdata.usd: python -m unittest packages/python/tests/test_usd.py

It needs usd-core and ifcopenshell. What an artist does here is only USD, as in any USD program."""

import os
import shutil
import subprocess
import sys
import tempfile
import unittest

import ifcopenshell
import ifcopenshell.api.aggregate
import ifcopenshell.api.context
import ifcopenshell.api.feature
import ifcopenshell.api.geometry
import ifcopenshell.api.owner
import ifcopenshell.api.owner.settings
import ifcopenshell.api.project
import ifcopenshell.api.pset
import ifcopenshell.api.root
import ifcopenshell.api.spatial
import ifcopenshell.api.type
import ifcopenshell.api.unit
import numpy as np
from ifcopenshell.util.placement import get_local_placement
from pxr import Gf, Sdf, Usd, UsdGeom

import ifcdata
from ifcdata import usd


def house(schema="IFC4", millimetres=False):
    """An .ifc with a wall that has a window and a door in it, another wall, a terrace, a chimney, a room, and a chair of a type."""
    ifc = ifcopenshell.api.project.create_file(schema)
    one = 1000.0 if millimetres else 1.0
    if schema == "IFC2X3":
        # this schema wants to know whose it is
        person = ifcopenshell.api.owner.add_person(ifc)
        organisation = ifcopenshell.api.owner.add_organisation(ifc)
        ifcopenshell.api.owner.add_person_and_organisation(ifc, person, organisation)
        ifcopenshell.api.owner.add_application(ifc)
        ifcopenshell.api.owner.settings.get_user = lambda file: next(iter(file.by_type("IfcPersonAndOrganization")), None)
        ifcopenshell.api.owner.settings.get_application = lambda file: next(iter(file.by_type("IfcApplication")), None)

    def make(type, name, parent=None):
        made = ifcopenshell.api.root.create_entity(ifc, type, name=name)
        if parent is not None:
            ifcopenshell.api.aggregate.assign_object(ifc, [made], parent)
        return made

    project = make("IfcProject", "House")
    ifcopenshell.api.unit.assign_unit(ifc, length={"is_metric": True, "raw": "MILLIMETERS" if millimetres else "METERS"})
    context = ifcopenshell.api.context.add_context(ifc, "Model")
    body = ifcopenshell.api.context.add_context(ifc, "Model", "Body", "MODEL_VIEW", context)
    site = make("IfcSite", "Site", project)
    building = make("IfcBuilding", "Building", site)
    storey = make("IfcBuildingStorey", "Ground floor", building)

    def put(what, x, y, z, turn=0.0):
        place = np.eye(4)
        c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
        place[:2, :2] = ((c, -s), (s, c))
        place[:3, 3] = (x * one, y * one, z * one)
        ifcopenshell.api.geometry.edit_object_placement(ifc, what, place, is_si=False)

    def box(what, x, y, z):
        def corner(*of):
            return ifc.create_entity("IfcCartesianPoint", tuple(value * one for value in of))

        profile = ifc.create_entity("IfcRectangleProfileDef", "AREA", None, ifc.create_entity("IfcAxis2Placement2D", corner(x / 2, y / 2)), x * one, y * one)
        up = ifc.create_entity("IfcDirection", (0.0, 0.0, 1.0))
        solid = ifc.create_entity("IfcExtrudedAreaSolid", profile, ifc.create_entity("IfcAxis2Placement3D", corner(0.0, 0.0, 0.0)), up, z * one)
        ifcopenshell.api.geometry.assign_representation(ifc, what, ifc.create_entity("IfcShapeRepresentation", body, "Body", "SweptSolid", [solid]))

    def add(type, name, size, at, turn=0.0):
        made = make(type, name)
        ifcopenshell.api.spatial.assign_container(ifc, [made], storey)
        put(made, *at, turn)
        box(made, *size)
        return made

    put(storey, 0, 0, 1)
    south = add("IfcWall", "South wall", (6.0, 0.3, 3.0), (0, 0, 1))
    add("IfcWall", "East wall", (4.0, 0.3, 3.0), (6, 0, 1), 90)
    add("IfcSlab", "Terrace", (6.0, 2.0, 0.2), (0, -2, 0.8))
    add("IfcBuildingElementProxy", "Chimney", (0.5, 0.5, 5.0), (3, 2, 1))
    for name, type, size, at in (("Door", "IfcDoor", (1.0, 0.1, 2.1), (1, 0.1, 1)), ("Window", "IfcWindow", (1.0, 0.1, 1.0), (4, 0.1, 2))):
        opening = make("IfcOpeningElement", f"Hole of the {name.lower()}")
        put(opening, at[0], -0.1, at[2])
        box(opening, size[0], 0.5, size[2])
        ifcopenshell.api.feature.add_feature(ifc, opening, south)
        filling = add(type, name, size, at)
        ifcopenshell.api.feature.add_filling(ifc, opening, filling)
    room = make("IfcSpace", "Kitchen", storey)
    put(room, 0.3, 0.3, 1)
    box(room, 5.0, 3.0, 2.5)
    chair = make("IfcFurnishingElement" if schema == "IFC2X3" else "IfcFurniture", "Chair")
    ifcopenshell.api.spatial.assign_container(ifc, [chair], storey)
    put(chair, 2, 1, 1)
    type = make("IfcFurnitureType", "Oak chair")
    type.AssemblyPlace = "FACTORY"
    box(type, 0.5, 0.5, 0.9)
    ifcopenshell.api.type.assign_type(ifc, [chair], type)
    ifcopenshell.api.pset.edit_pset(ifc, ifcopenshell.api.pset.add_pset(ifc, south, "Pset_WallCommon"), properties={"FireRating": "EI30"})
    return ifc


class Artist:
    """A USD program that has the stage open. It knows names and prims, and no IFC."""

    def __init__(self, stage):
        self.stage = Usd.Stage.Open(stage.path)
        self.mine = Sdf.Layer.FindOrOpen(os.path.join(stage.folder, "mine.usda"))
        self.stage.SetEditTarget(self.mine)

    def __getitem__(self, name):
        return next(prim for prim in Usd.PrimRange.AllPrims(self.stage.GetPrimAtPath("/Model")) if prim.GetDisplayName() == name)

    def place(self, name):
        return np.array(UsdGeom.Xformable(self[name]).GetLocalTransformation()).T

    def at(self, name):
        return self.place(name)[:3, 3].round(6).tolist()

    def move(self, name, *by):
        attribute = self[name].GetAttribute("xformOp:transform")
        place = Gf.Matrix4d(attribute.Get())
        place.SetTranslateOnly(place.ExtractTranslation() + Gf.Vec3d(*by))
        attribute.Set(place)

    def color(self, name):
        prim = self[name].GetChild("Shape")
        return [round(value, 2) for value in UsdGeom.Mesh(prim).GetDisplayColorAttr().Get()[0]]

    def size(self, name):
        points = np.array(UsdGeom.Mesh(self[name].GetChild("Shape")).GetPointsAttr().Get())
        return [round(float(value), 3) for value in points.max(axis=0) - points.min(axis=0)]

    def all(self):
        """All that somebody sees."""
        prims = {prim.GetName(): prim for prim in Usd.PrimRange.AllPrims(self.stage.GetPrimAtPath("/Model")) if prim.HasAttribute("ifc:globalId")}
        seen = {}
        for name, prim in prims.items():
            shape = prim.GetChild("Shape")
            seen[name] = (
                prim.IsActive(),
                prim.GetDisplayName(),
                np.array(UsdGeom.Xformable(prim).GetLocalTransformation()).round(6).tolist() if prim.IsActive() else None,
                {one.GetName(): one.Get() for one in prim.GetAttributes() if one.GetName().startswith("ifc:")} if prim.IsActive() else None,
                len(UsdGeom.Mesh(shape).GetPointsAttr().Get()) if shape and UsdGeom.Mesh(shape) else 0,
            )
        return seen


class Test(unittest.TestCase):
    schema, millimetres = "IFC4", False

    def setUp(self):
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder, True)
        house(self.schema, self.millimetres).write(self.path("house.ifc"))
        ifcdata.pack(self.path("house.ifc"), self.path("shared.ifcdata"))
        self.ann, self.ann_usd = self.copy("ann")

    def path(self, name):
        return os.path.join(self.folder, name)

    def copy(self, name):
        shutil.copy(self.path("shared.ifcdata"), self.path(f"{name}.ifcdata"))
        file = ifcdata.open(self.path(f"{name}.ifcdata"))
        self.addCleanup(file.close)
        file.save(name)
        return file, usd.Stage(file, self.path(name))

    @staticmethod
    def by_name(file, name):
        return next(one for one in file.by_type("IfcProduct") if one.Name == name)

    def at(self, file, name):
        return get_local_placement(self.by_name(file, name).ObjectPlacement)[:3, 3].round(6).tolist()

    def same_picture(self, file, stage, name):
        """What a stage has step by step is what a new one has at once."""
        other = usd.Stage(file, self.path(name))
        if stage.draft:
            other.show(stage.draft)
        some, others = Artist(stage).all(), Artist(other).all()
        self.assertEqual(some.keys(), others.keys())
        for prim, its in some.items():
            self.assertEqual(its, others[prim])

    def test_shows_the_model(self):
        see = Artist(self.ann_usd)
        one = 1000 if self.millimetres else 1
        self.assertEqual(UsdGeom.GetStageMetersPerUnit(see.stage), 1 / one)
        self.assertEqual(UsdGeom.GetStageUpAxis(see.stage), "Z")
        self.assertEqual(see.at("South wall"), [0, 0, one])
        self.assertEqual(see.size("East wall"), [4 * one, 0.3 * one, 3 * one])
        self.assertEqual(see.size("Chair"), [0.5 * one, 0.5 * one, 0.9 * one])
        self.assertEqual(see["South wall"].GetAttribute("ifc:class").Get(), "IfcWall")
        # the holes are in the wall, and are nothing on their own
        self.assertGreater(len(UsdGeom.Mesh(see["South wall"].GetChild("Shape")).GetPointsAttr().Get()), 8)
        self.assertNotIn("Hole of the door", [prim.GetDisplayName() for prim in see.stage.TraverseAll()])
        self.assertEqual(UsdGeom.Imageable(see["Kitchen"]).ComputePurpose(), "guide")
        for one in self.ann.by_type("IfcElement"):
            if not one.is_a("IfcFeatureElement"):
                np.testing.assert_allclose(see.place(one.Name), get_local_placement(one.ObjectPlacement), atol=1e-9)

    def test_what_an_artist_does_is_a_draft(self):
        one = 1000 if self.millimetres else 1
        before = self.ann.to_string()
        see = Artist(self.ann_usd)
        for _ in range(100):
            see.move("South wall", 0, -0.02 * one, 0)
        # another way to say it
        UsdGeom.Xformable(see["East wall"]).AddTranslateOp(opSuffix="nudge").Set(Gf.Vec3d(0.5 * one, 0, 0))
        see["Chimney"].SetActive(False)
        see["Terrace"].SetDisplayName("Terrace, wider")
        see["Chair"].CreateAttribute("ifc:Description", Sdf.ValueTypeNames.String).Set("From the attic")
        see.mine.Save()
        aside = self.ann_usd.put_aside("Wider terrace", who="Ann")
        self.assertEqual((aside.conflicts, aside.left), ([], []))
        # the model has nothing of it
        self.assertEqual(self.ann.to_string(), before)
        (draft,) = self.ann.drafts
        self.assertEqual((draft.title, draft.who, draft.shared, draft.text), ("Wider terrace", "Ann", False, ""))
        self.assertEqual(
            sorted(action.what for action in draft.actions),
            ["Move Door", "Move East wall", "Move South wall", "Move Window", "Remove Chimney", "Rename Terrace", "Set Description of Chair"],
        )
        # what stands in the wall goes along, and mine.usda does not say that
        self.assertEqual(see.at("Door"), [one, -1.9 * one, one])
        self.assertFalse(see.mine.GetPrimAtPath(see["Door"].GetPath()))
        self.assertTrue(see["East wall"].GetAttribute("xformOp:translate:nudge"))
        self.assertEqual(see.at("East wall"), [6 * one, 0.5 * one, one])
        self.same_picture(self.ann, self.ann_usd, "again")

        aside = self.ann_usd.take("Ann")
        self.assertEqual((aside.conflicts, aside.draft, self.ann.drafts), ([], None, []))
        self.assertEqual(self.at(self.ann, "Door"), [one, -1.9 * one, one])
        self.assertEqual(self.at(self.ann, "East wall"), [6 * one, 0.5 * one, one])
        self.assertEqual(self.by_name(self.ann, "Terrace, wider").is_a(), "IfcSlab")
        self.assertEqual(self.by_name(self.ann, "Chair").Description, "From the attic")
        self.assertFalse([one for one in self.ann.by_type("IfcElement") if one.Name == "Chimney"])
        self.assertFalse(see.mine.rootPrims)
        self.assertEqual(see.at("Door"), [one, -1.9 * one, one])
        self.assertNotIn("Chimney", [prim.GetDisplayName() for prim in see.stage.TraverseAll()])
        # no number changed that nobody changed
        had, has = (set(text.splitlines()) for text in (before, self.ann.to_string()))
        self.assertLess(len(has - had), 12)
        self.same_picture(self.ann, self.ann_usd, "new")
        self.valid(self.ann)

    def valid(self, file):
        """Each relation has something on both sides, or IfcOpenShell makes no shapes of the file at all."""
        ifc = ifcopenshell.file.from_string(file.to_string())
        for rel in ifc.by_type("IfcRelationship"):
            for value in rel:
                self.assertFalse(value == (), rel)
        for rel in (*ifc.by_type("IfcRelVoidsElement"), *ifc.by_type("IfcRelFillsElement")):
            self.assertNotIn(None, tuple(rel)[4:], rel)

    def test_what_ifc_has_no_word_for_stays(self):
        see = Artist(self.ann_usd)
        UsdGeom.Sphere.Define(see.stage, "/Model/Note").GetRadiusAttr().Set(0.4)
        see["Terrace"].SetMetadata("comment", "Ask the client")
        UsdGeom.Xformable(see["East wall"]).AddScaleOp().Set(Gf.Vec3f(2, 1, 1))
        see.move("Chair", 1, 0, 0)
        see["Chair"].CreateAttribute("ifc:Nonsense", Sdf.ValueTypeNames.String).Set("x")
        see.mine.Save()
        aside = self.ann_usd.put_aside("Notes")
        self.assertEqual(len(aside.left), 4)
        self.assertEqual([action.what for action in self.ann.drafts[0].actions], ["Move Chair"])
        self.assertIn("Ask the client", self.ann.drafts[0].text)
        self.assertNotIn("Move", self.ann.drafts[0].text)
        self.same_picture(self.ann, self.ann_usd, "again")
        # taken, the chair is in the model, and the rest is still a draft
        self.assertTrue(self.ann_usd.take().draft)
        self.assertEqual(self.ann.drafts[0].actions[0].edits, 0)
        self.assertEqual(self.at(self.ann, "Chair")[0], (2000 if self.millimetres else 2) + 1)
        self.assertEqual(see.stage.GetPrimAtPath("/Model/Note").GetAttribute("radius").Get(), 0.4)
        self.assertFalse(see.mine.GetPrimAtPath(see["Chair"].GetPath()).properties.get("xformOp:transform"))
        self.same_picture(self.ann, self.ann_usd, "new")
        # only a note goes to somebody else too
        self.ann_usd.put_aside(shared=True)
        self.ann_usd.sync(self.path("shared.ifcdata"))
        ben, stage = self.copy("ben")
        stage.show("Notes")
        ben_sees = Artist(stage)
        self.assertTrue(ben_sees.stage.GetPrimAtPath("/Model/Note"))
        self.assertEqual(stage.mine.ExportToString(), see.mine.ExportToString())

    def test_what_is_undone_is_not_in_the_draft(self):
        see = Artist(self.ann_usd)
        at = see.at("Door")
        see.move("South wall", 0, 5, 0)
        see["Chimney"].SetActive(False)
        see["Terrace"].SetDisplayName("Deck")
        self.ann_usd.put_aside("Try")
        self.assertNotEqual(see.at("Door"), at)
        see.mine.GetPrimAtPath("/Model").nameChildren.clear()
        see["Terrace"].SetDisplayName("Deck")
        self.ann_usd.put_aside()
        (draft,) = self.ann.drafts
        self.assertEqual(draft.title, "Try")
        self.assertEqual(see.at("Door"), at)
        with self.ann.at(draft) as file:
            self.assertEqual(self.at(file, "Door"), self.at(self.ann, "Door"))
            self.assertTrue(self.by_name(file, "Chimney").ContainedInStructure)
            self.by_name(file, "Deck")
        self.same_picture(self.ann, self.ann_usd, "again")
        see.mine.Clear()
        self.assertIsNone(self.ann_usd.put_aside().draft)
        self.assertEqual(self.ann.drafts, [])

    def test_a_part_of_what_was_removed_comes_back(self):
        see = Artist(self.ann_usd)
        model = lambda: see.mine.GetPrimAtPath("/Model").nameChildren
        for name in ("South wall", "Door"):
            see[name].SetActive(False)
        self.ann_usd.put_aside()
        # the wall without its door
        del model()[see["South wall"].GetName()]
        see.move("South wall", 0, 5, 0)
        self.ann_usd.put_aside()
        with self.ann.at(self.ann_usd.draft) as file:
            self.valid(file)
            openings = [rel.RelatedOpeningElement for rel in self.by_name(file, "South wall").HasOpenings]
            self.assertEqual([[rel.RelatedBuildingElement.Name for rel in one.HasFillings] for one in openings], [[], ["Window"]])
        # and then the door
        del model()[see["Door"].GetName()]
        self.ann_usd.put_aside()
        with self.ann.at(self.ann_usd.draft) as file:
            self.valid(file)
            self.assertEqual(self.by_name(file, "Door").FillsVoids[0].RelatingOpeningElement.VoidsElements[0].RelatingBuildingElement.Name, "South wall")
        self.same_picture(self.ann, self.ann_usd, "again")

    def test_what_comes_back_is_in_what_moved(self):
        see = Artist(self.ann_usd)
        at = see.at("Window")
        see.move("South wall", 0, 5, 0)
        see["Window"].SetActive(False)
        self.ann_usd.put_aside()
        del see.mine.GetPrimAtPath("/Model").nameChildren[see["Window"].GetName()]
        self.assertEqual(see.at("Window"), [at[0], at[1] + 5, at[2]])
        see.move("Window", 1, 0, 0)
        self.ann_usd.put_aside()
        self.assertEqual(see.at("Window"), [at[0] + 1, at[1] + 5, at[2]])
        with self.ann.at(self.ann_usd.draft) as file:
            self.assertEqual(self.at(file, "Window"), see.at("Window"))
        self.same_picture(self.ann, self.ann_usd, "again")

    def test_two_people(self):
        shared = self.path("shared.ifcdata")
        ben, ben_usd = self.copy("ben")
        ann_sees, ben_sees = Artist(self.ann_usd), Artist(ben_usd)
        ben_sees.move("Chair", 1, 0, 0)
        ben_sees["Terrace"].SetDisplayName("Deck")
        ben_usd.take("Ben")
        self.assertEqual(ben_usd.sync(shared).sent, 1)
        ann_sees.move("East wall", 1, 0, 0)
        at = ann_sees.at("Chair")
        done = self.ann_usd.sync(shared, who="Ann")
        self.assertEqual((done.conflicts, done.received, done.sent), ([], 1, 0))
        # what Ben did is there with a mark, and her draft is still on top and only hers
        self.assertEqual(ann_sees.at("Chair"), [at[0] + 1, *at[1:]])
        self.assertEqual(ann_sees.color("Chair"), [0.85, 0.55, 0.0])
        self.assertNotEqual(ann_sees.color("South wall"), [0.85, 0.55, 0.0])
        self.assertEqual(self.ann.drafts[0].version, self.ann.versions[-1].name)
        self.assertEqual([action.what for action in self.ann.drafts[0].actions], ["Move East wall"])
        ben_usd.sync(shared)
        self.assertEqual(ben.drafts, [])
        self.same_picture(self.ann, self.ann_usd, "again")
        # she shares it, and he sees the same
        self.ann_usd.put_aside(shared=True)
        self.ann_usd.sync(shared)
        ben_usd.sync(shared)
        ben_usd.show("Staging")
        self.assertEqual(ann_sees.all(), ben_sees.all())
        # and goes on with it
        ben_sees.move("East wall", 1, 0, 0)
        ben_usd.sync(shared, who="Ben")
        self.ann_usd.sync(shared)
        self.assertEqual(len(self.ann.drafts), 1)
        self.ann_usd.show("Staging")
        self.assertEqual(ann_sees.all(), ben_sees.all())
        self.ann_usd.take()
        self.ann_usd.sync(shared)
        ben_usd.sync(shared)
        self.assertEqual(ben.drafts, [])
        self.assertEqual(ann_sees.all(), ben_sees.all())
        self.assertEqual(ben.to_string(), self.ann.to_string())

    def test_who_changes_the_same_is_asked(self):
        shared = self.path("shared.ifcdata")
        for answer in ("mine", "theirs"):
            with self.subTest(answer):
                name = f"ben, {answer}"
                ben, ben_usd = self.copy(name)
                ben_sees, ann_sees = Artist(ben_usd), Artist(self.ann_usd)
                self.ann_usd.sync(shared)
                x, y, z = ann_sees.at("Chair")
                ben_sees.move("Chair", 1, 0, 0)
                ben_sees["Chimney" if answer == "mine" else "Terrace"].SetActive(False)
                ben_usd.take(name)
                ben_usd.sync(shared)
                ann_sees.move("Chair", 0, 1, 0)
                ann_sees.move("Chimney" if answer == "mine" else "Terrace", 0, 1, 0)
                done = self.ann_usd.sync(shared)
                self.assertEqual(sorted((one.why, one.who) for one in done.conflicts), [("gone", name), ("same", name)])
                # until she says it, the model has his, and the draft waits
                self.assertEqual(self.at(self.ann, "Chair"), [x + 1, y, z])
                self.assertEqual(ann_sees.at("Chair")[1], y + 1)
                self.assertEqual(self.ann_usd.sync(shared, rest=answer).conflicts, [])
                self.assertEqual(ann_sees.at("Chair"), [x, y + 1, z] if answer == "mine" else [x + 1, y, z])
                self.assertEqual(len(self.ann.drafts), 1 if answer == "mine" else 0)
                self.same_picture(self.ann, self.ann_usd, f"again {answer}")
                self.ann_usd.take()
                self.assertEqual(bool([one for one in self.ann.by_type("IfcElement") if one.Name == ("Chimney" if answer == "mine" else "Terrace")]), answer == "mine")
                self.assertEqual(self.ann_usd.sync(shared).conflicts, [])
                self.same_picture(self.ann, self.ann_usd, f"new {answer}")

    def test_a_storey_takes_all_with_it(self):
        see = Artist(self.ann_usd)
        at = {name: see.at(name) for name in ("South wall", "Door", "Chair")}
        see.move("Ground floor", 0, 0, 1)
        see.move("Chair", 0, 0, 0.5)
        self.ann_usd.put_aside()
        self.assertEqual(see.at("Door")[2], at["Door"][2] + 1)
        # she said where that one is
        self.assertEqual(see.at("Chair")[2], at["Chair"][2] + 0.5)
        self.assertEqual({path.name for path in see.mine.GetPrimAtPath("/Model").nameChildren}, {see[name].GetName() for name in ("Ground floor", "Chair")})
        see.move("Ground floor", 0, 0, 1)
        self.ann_usd.put_aside()
        self.assertEqual((see.at("Door")[2], see.at("Chair")[2]), (at["Door"][2] + 2, at["Chair"][2] + 0.5))
        self.same_picture(self.ann, self.ann_usd, "again")
        self.ann_usd.take()
        self.assertEqual((see.at("Door")[2], see.at("Chair")[2]), (at["Door"][2] + 2, at["Chair"][2] + 0.5))
        self.same_picture(self.ann, self.ann_usd, "new")

    def test_a_draft_of_another_program(self):
        """A draft can have what USD does not show, and what only another program does: a new shape, a new thing."""
        south, chair = self.by_name(self.ann, "South wall"), self.by_name(self.ann, "Chair")
        south.Representation.Representations[0].Items[0].Depth *= 2
        south.IsDefinedBy[-1].RelatingPropertyDefinition.HasProperties[0].NominalValue = self.ann.create_entity("IfcLabel", "EI90")
        copy = ifcopenshell.api.root.copy_class(self.ann, chair)
        copy.Name = "Another chair"
        copy.Representation = self.ann.create_entity("IfcProductDefinitionShape", None, None, chair.Representation.Representations)
        self.ann.put_aside("Higher")
        self.ann.save()
        see = Artist(self.ann_usd)
        one = 1000 if self.millimetres else 1
        self.assertEqual(see.size("South wall")[2], 3 * one)
        self.ann_usd.show("Higher")
        self.assertEqual(see.size("South wall")[2], 6 * one)
        self.assertEqual(see.size("Another chair")[2], 0.9 * one)
        self.assertFalse(see.mine.rootPrims)
        # an artist goes on with it
        see.move("Another chair", one, 0, 0)
        see.move("South wall", 0, one, 0)
        self.ann_usd.put_aside()
        (draft,) = self.ann.drafts
        self.assertEqual(see.size("South wall")[2], 6 * one)
        self.assertEqual(see.at("Another chair")[0], 3 * one)
        with self.ann.at(draft) as file:
            rating = self.by_name(file, "South wall").IsDefinedBy[-1].RelatingPropertyDefinition.HasProperties[0].NominalValue.wrappedValue
            self.assertEqual(rating, "EI90")
        self.same_picture(self.ann, self.ann_usd, "again")
        self.ann_usd.show(None)
        self.assertEqual(see.size("South wall")[2], 3 * one)
        self.ann_usd.show(draft)
        self.ann_usd.take()
        self.assertEqual(see.size("South wall")[2], 6 * one)
        self.same_picture(self.ann, self.ann_usd, "new")

    def test_nothing_gets_lost_if_a_program_stops(self):
        see = Artist(self.ann_usd)
        see.move("Chair", 1, 0, 0)
        see.mine.Save()
        at = see.at("Chair")
        # somebody opens it again, and that alone takes nothing away
        stage = usd.Stage(self.ann, self.path("ann"))
        self.assertEqual(see.at("Chair"), at)
        self.assertFalse(stage.update())
        # the model gets a save, and the picture waits
        self.by_name(self.ann, "Chair").Name = "Stool"
        self.ann.save()
        self.assertFalse(stage.update())
        self.assertEqual(see.at("Chair"), at)
        stage.put_aside("One")
        self.assertEqual(see.at("Stool"), at)
        self.assertTrue(stage.update())
        # the draft is in the file, and the program stops before the picture knows it
        see.move("Stool", 1, 0, 0)
        see.mine.Save()
        shutil.copytree(stage.folder, self.path("before"))
        stage.put_aside()
        after = self.ann.drafts
        code = "import sys, ifcdata; from ifcdata import usd; file = ifcdata.open(sys.argv[1]); print(usd.Stage(file, sys.argv[2]).put_aside().draft, len(file.drafts))"
        said = subprocess.run([sys.executable, "-c", code, self.path("ann.ifcdata"), self.path("before")], capture_output=True, text=True, env=os.environ | {"PYTHONPATH": os.pathsep.join(sys.path)})
        self.assertEqual(said.stdout.split(), [after[0].name, "1"], said.stderr)

    def test_a_program_changes_the_same(self):
        see = Artist(self.ann_usd)
        see.move("Chair", 1, 0, 0)
        see["Terrace"].SetDisplayName("Deck")
        x, y, z = see.at("Chair")
        chair = self.by_name(self.ann, "Chair")
        place = get_local_placement(chair.ObjectPlacement)
        place[1, 3] += 1
        ifcopenshell.api.geometry.edit_object_placement(self.ann, chair, place, is_si=False)
        aside = self.ann_usd.put_aside()
        self.assertEqual([(one.id, one.why, one.attribute) for one in aside.conflicts], [(chair.id(), "same", "ObjectPlacement")])
        self.assertEqual(self.ann.drafts, [])
        aside = self.ann_usd.put_aside(keep={chair.id(): "mine"})
        self.assertEqual(aside.conflicts, [])
        self.assertEqual(see.at("Chair"), [x, y, z])
        self.same_picture(self.ann, self.ann_usd, "again")

    def test_what_somebody_moved_goes_along_with_what_it_is_in(self):
        """A program puts the storey higher, and an artist who did not see that yet moved the chair."""
        see = Artist(self.ann_usd)
        see.move("Chair", 1, 0, 0)
        x, y, z = see.at("Chair")
        point = self.by_name(self.ann, "Ground floor").ObjectPlacement.RelativePlacement.Location
        a, b, c = point.Coordinates
        point.Coordinates = (a, b, c + 3)
        self.assertEqual(self.ann_usd.put_aside().conflicts, [])
        self.assertEqual(see.at("Chair"), [x, y, z + 3])
        self.same_picture(self.ann, self.ann_usd, "again")
        # others do it, and the draft is there already
        ben, ben_usd = self.copy("ben")
        Artist(ben_usd).move("Ground floor", 0, 0, 4)
        ben_usd.take()
        ben_usd.sync(self.path("shared.ifcdata"))
        point.Coordinates = (a, b, c)
        self.ann.save()
        done = self.ann_usd.sync(self.path("shared.ifcdata"), rest="theirs")
        self.assertEqual(done.conflicts, [])
        self.assertEqual(see.at("Chair"), [x, y, z + 4])
        self.same_picture(self.ann, self.ann_usd, "new")

    def test_changes_nothing_twice(self):
        see = Artist(self.ann_usd)
        see.move("Chair", 1, 0, 0)
        first = self.ann_usd.put_aside()
        self.assertEqual(self.ann_usd.put_aside(), first)
        size = os.path.getsize(self.path("ann.ifcdata"))
        self.assertEqual(self.ann_usd.sync(self.path("shared.ifcdata")).conflicts, [])
        self.ann_usd.sync(self.path("shared.ifcdata"))
        self.assertEqual(os.path.getsize(self.path("ann.ifcdata")), size)


class Old(Test):
    schema, millimetres = "IFC2X3", True


class New(Test):
    schema = "IFC4X3_ADD2"


if __name__ == "__main__":
    unittest.main()
