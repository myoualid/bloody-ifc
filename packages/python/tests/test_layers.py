# This file was generated with the assistance of an AI coding tool.
"""Tests of the layers of ifcdata: python -m unittest packages/python/tests/test_layers.py

An architect, Ann, an engineer, Ben, and a fire consultant, Cleo, have a layer each above the house of the white paper."""

import json
import os
import shutil
import tempfile
import unittest
from datetime import datetime, timezone

import ifcdata

HOUSE = os.path.join(os.path.dirname(__file__), "../../../whitepaper/house/house.ifcdata")
WHEN = datetime(2026, 2, 28, 12, 30, tzinfo=timezone.utc)
MILLISECONDS = int(WHEN.timestamp() * 1000)


def by_name(file, name):
    return next(one for one in file.by_type("IfcProduct") if one.Name == name)


def rated(rating):
    """What a rating is in Covered: only what differs of the property."""
    return {"NominalValue": {"type": "IfcLabel", "value": rating}}


def names(file):
    return [one.Name for one in file.by_type("IfcElement")]


class Case(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder, True)
        self.file = self.copy("house")

    def path(self, name):
        return os.path.join(self.folder, f"{name}.ifcdata")

    def copy(self, name, of=HOUSE):
        shutil.copy(of, self.path(name))
        return self.open(name)

    def open(self, name):
        file = ifcdata.open(self.path(name))
        self.addCleanup(file.close)
        return file


class Stack(Case):
    """The house with the three layers, and nothing in them."""

    def setUp(self):
        super().setUp()
        self.base = self.file.to_string()
        self.architecture = self.file.add_layer("Architecture", owner="Ann", who="Ann")
        self.structure = self.file.add_layer("Structure", owner="Ben", who="Ben")
        self.fire = self.file.add_layer("Fire", owner="Cleo", who="Cleo")
        self.file.save()

    @staticmethod
    def wall(file):
        return by_name(file, "South wall")

    def pset(self, file):
        (one,) = (rel.RelatingPropertyDefinition for rel in self.wall(file).IsDefinedBy)
        return one

    def property(self, file, name="FireRating"):
        return next(one for one in self.pset(file).HasProperties if one.Name == name)

    def rating(self, file):
        return self.property(file).NominalValue.wrappedValue

    def rate(self, file, rating):
        self.property(file).NominalValue = file.create_entity("IfcLabel", rating)

    def say(self, layer, who, **says):
        """Somebody changes the south wall in a layer, and saves that."""
        self.file.layer = layer
        for name, value in says.items():
            if name == "FireRating":
                self.rate(self.file, value)
            else:
                setattr(self.wall(self.file), name, value)
        self.assertGreater(self.file.save(who), 0)

    def titles(self, file=None):
        return [one.title for one in (file or self.file).layers]

    def fails(self, does, *of, **named):
        """It is refused with a reason, and nothing changes. It gives the reason."""
        before = self.file.layers, self.file.layer, self.file.to_string()
        with self.assertRaises(RuntimeError) as error:
            does(*of, **named)
        self.assertEqual((self.file.layers, self.file.layer, self.file.to_string()), before)
        return str(error.exception)


class Layers(Stack):
    def test_a_stack(self):
        self.assertEqual(
            self.file.layers,
            [
                (self.architecture, "Architecture", "Ann", True, ""),
                (self.structure, "Structure", "Ben", True, ""),
                (self.fire, "Fire", "Cleo", True, ""),
            ],
        )
        self.assertRegex(self.fire, "^[0-9a-f]{32}$")
        self.assertIsNone(self.file.layer)
        self.assertEqual((self.file.covered, self.file.says("Fire")), ([], []))
        # nobody said anything yet
        self.assertEqual(self.file.to_string(), self.base)
        # one between two others, by a layer and by a name
        heating = self.file.add_layer("Heating", above=self.file.layers[0], text="any text")
        self.assertEqual(self.titles(), ["Architecture", "Heating", "Structure", "Fire"])
        self.file.change_layer(heating, title="Cooling", owner="Dan", above=self.structure, text="")
        self.assertEqual(self.titles(), ["Architecture", "Structure", "Cooling", "Fire"])
        self.assertEqual(self.file.layers[2], (heating, "Cooling", "Dan", True, ""))
        self.file.change_layer("Cooling", above="")
        self.assertEqual(self.titles(), ["Cooling", "Architecture", "Structure", "Fire"])
        self.file.drop_layer("Cooling")
        self.assertEqual(self.titles(), ["Architecture", "Structure", "Fire"])
        # one that starts off
        self.file.add_layer("Later", on=False)
        self.assertEqual([one.on for one in self.file.layers], [True, True, True, False])

    def test_the_current_layer(self):
        file = self.file
        for one in ("Fire", self.fire, file.layers[2]):
            file.layer = one
            self.assertEqual(file.layer, file.layers[2])
            file.layer = None
            self.assertIsNone(file.layer)
        # a new layer can be the current one at once
        file.add_layer("Heating")
        file.layer = "Heating"
        self.assertEqual(file.layer.title, "Heating")

    def test_each_says_something_else(self):
        self.say("Architecture", "Ann", Description="Bricks")
        self.say("Structure", "Ben", Tag="W1")
        self.say("Fire", "Cleo", FireRating="REI 120")
        self.assertEqual((self.wall(self.file).Description, self.wall(self.file).Tag, self.rating(self.file)), ("Bricks", "W1", "REI 120"))
        self.assertEqual(self.file.covered, [])
        # each save is of a layer
        said = [one for one in self.file.versions if one.layer]
        self.assertEqual(
            [(one.layer, one.who, one.settles, one.drafts) for one in said[-3:]],
            [(self.architecture, "Ann", False, ()), (self.structure, "Ben", False, ()), (self.fire, "Cleo", False, ())],
        )
        # and what a layer says is only what somebody did there
        (one,) = self.file.says("Architecture")
        wall = self.wall(self.file).id()
        self.assertEqual(one, (wall, "IfcWall", "Description", None, said[-3].name, "Ann", said[-3].when))
        (one,) = self.file.says("Fire")
        self.assertEqual(
            (one.id, one.type, one.attribute, one.member), (self.pset(self.file).id(), "IfcPropertySet", "HasProperties", self.property(self.file).id())
        )
        self.assertEqual((one.version, one.who), (said[-1].name, "Cleo"))

    def test_the_stronger_one_counts(self):
        # Ben knows nothing of what Cleo says above him: his is newer
        self.say("Fire", "Cleo", FireRating="REI 120", Description="Fire wall")
        self.say("Structure", "Ben", FireRating="REI 90", Description="Load bearing")
        self.assertEqual((self.rating(self.file), self.wall(self.file).Description), ("REI 120", "Fire wall"))
        wall, pset, property = self.wall(self.file).id(), self.pset(self.file).id(), self.property(self.file).id()
        covered = {one.attribute: one for one in self.file.covered}
        self.assertEqual({*covered}, {"Description", "HasProperties"})
        one = covered["Description"]
        self.assertEqual((one.layer, one.by, one.why, one.newer, one.who), (self.structure, self.fire, "covered", True, "Ben"))
        self.assertEqual((one.id, one.type, one.member, one.value, one.shown), (wall, "IfcWall", None, "Load bearing", "Fire wall"))
        self.assertLess(abs(datetime.now(timezone.utc) - one.when).total_seconds(), 60)
        one = covered["HasProperties"]
        self.assertEqual(
            (one.layer, one.by, one.why, one.newer, one.id, one.type, one.member),
            (self.structure, self.fire, "covered", True, pset, "IfcPropertySet", property),
        )
        self.assertEqual((one.value, one.shown), (rated("REI 90"), rated("REI 120")))
        # Ben's save says what he did, and then there is one that only makes the model right
        his, settled = self.file.versions[-2:]
        self.assertEqual((his.layer, his.settles, his.who, settled.settles), (self.structure, False, "Ben", True))
        with self.file.at(his) as there:
            self.assertEqual((self.rating(there), self.wall(there).Description), ("REI 90", "Load bearing"))
        # Cleo looks at it and says it again: it is still covered, but she knows
        self.say("Fire", "Cleo", FireRating="REI 180", Description="Thick fire wall")
        self.assertEqual({(one.attribute, one.newer) for one in self.file.covered}, {("Description", False), ("HasProperties", False)})

    def test_what_the_base_says_later_is_covered_too(self):
        self.say(None, "Dan", Description="A wall")
        self.say("Fire", "Cleo", Description="Fire wall")
        self.assertEqual(self.file.covered, [])
        self.say(None, "Dan", Description="A long wall")
        self.assertEqual(self.wall(self.file).Description, "Fire wall")
        (one,) = self.file.covered
        self.assertEqual((one.layer, one.by, one.newer, one.value, one.shown, one.who), (None, self.fire, True, "A long wall", "Fire wall", "Dan"))
        self.file.change_layer("Fire", on=False)
        self.assertEqual(self.wall(self.file).Description, "A long wall")

    def test_off_and_on_again(self):
        self.say("Structure", "Ben", FireRating="REI 90", Tag="W1")
        without = self.file.to_string()
        self.say("Fire", "Cleo", FireRating="REI 120")
        with_it = self.file.to_string()
        self.assertNotEqual(with_it, without)
        self.file.change_layer("Fire", on=False, who="Ann")
        self.assertEqual([one.on for one in self.file.layers], [True, True, False])
        self.assertEqual((self.rating(self.file), self.file.covered), ("REI 90", []))
        self.assertEqual(self.file.to_string(), without)
        self.file.change_layer("Fire", on=True)
        self.assertEqual(self.file.to_string(), with_it)
        self.assertGreater(self.file.save(), 0)
        self.assertEqual(self.file.save(), 0)
        for one in self.file.layers:
            self.file.change_layer(one, on=False)
        self.assertEqual(self.file.to_string(), self.base)

    def test_the_order(self):
        self.say("Structure", "Ben", FireRating="REI 90")
        self.say("Fire", "Cleo", FireRating="REI 120")
        before = self.file.to_string()
        self.file.change_layer("Fire", above="")
        self.assertEqual(self.titles(), ["Fire", "Architecture", "Structure"])
        self.assertEqual(self.rating(self.file), "REI 90")
        (one,) = self.file.covered
        self.assertEqual((one.layer, one.by), (self.fire, self.structure))
        self.file.change_layer("Fire", above="Structure")
        self.assertEqual((self.titles(), self.file.to_string()), (["Architecture", "Structure", "Fire"], before))

    def test_what_is_made_in_a_layer(self):
        file = self.file
        file.layer = "Structure"
        wall = file.create_entity("IfcWall", GlobalId="0000000000000000000001", Name="Pier")
        opening = file.create_entity("IfcOpeningElement", GlobalId="0000000000000000000002", Name="Opening of the hatch")
        file.create_entity("IfcRelVoidsElement", GlobalId="0000000000000000000003", RelatingBuildingElement=wall, RelatedOpeningElement=opening)
        file.save("Ben")
        file.layer = "Architecture"
        window = file.create_entity("IfcWindow", GlobalId="0000000000000000000004", Name="Hatch")
        file.create_entity("IfcRelFillsElement", GlobalId="0000000000000000000005", RelatingOpeningElement=opening, RelatedBuildingElement=window)
        file.save("Ann")
        before, id = file.to_string(), window.id()
        # her window goes with his wall, and is not lost
        file.change_layer("Structure", on=False)
        self.assertFalse({"Pier", "Hatch"} & {*names(file)})
        self.assertIn((self.architecture, id, "gone"), [(one.layer, one.id, one.why) for one in file.covered])
        file.change_layer("Structure", on=True)
        self.assertEqual(file.to_string(), before)
        self.assertEqual((file.by_guid("0000000000000000000004").id(), window.Name, file.covered), (id, "Hatch", []))
        # nothing of the base goes
        file.change_layer("Architecture", on=False)
        self.assertEqual({*names(file)} - {*names(file.at(""))}, {"Pier", "Opening of the hatch"})
        self.assertEqual({*names(file.at(""))} - {*names(file)}, set())
        file.change_layer("Architecture", on=True)
        # she cannot have a window without its name, but no window at all, also if it is not there now
        self.fails(file.forget, "Architecture", window, "Name")
        file.change_layer("Structure", on=False)
        file.forget("Architecture", id, who="Ann")
        self.assertNotIn(id, [one.id for one in file.says("Architecture")])
        file.change_layer("Structure", on=True)
        self.assertEqual({"Pier", "Hatch"} & {*names(file)}, {"Pier"})

    def test_what_is_in_a_wall_goes_with_it(self):
        # a layer takes a wall of the base away, and the layer above it had put something on the door in it
        self.say("Structure", "Ben", Tag="W1")
        self.file.layer = "Fire"
        door = by_name(self.file, "Front door")
        id, door.Description = door.id(), "Fire door"
        self.file.save("Cleo")
        before = self.file.to_string()
        self.file.layer = "Structure"
        self.file.remove(self.wall(self.file))
        self.file.save("Ben")
        self.assertFalse({"South wall", "Opening of Front door", "Front door"} & {*names(self.file)})
        self.assertIn((self.fire, id, "Description", "gone"), [(one.layer, one.id, one.attribute, one.why) for one in self.file.covered])
        self.file.change_layer("Structure", on=False)
        self.assertEqual((by_name(self.file, "Front door").Description, self.wall(self.file).Tag), ("Fire door", None))
        # and somebody takes all of that back
        self.file.change_layer("Structure", on=True)
        self.file.go_back_to(next(one for one in reversed(self.file.versions) if one.layer == self.fire), who="Ann")
        self.assertEqual(self.file.to_string(), before)

    def test_confirm(self):
        file, fire = self.file, self.fire
        file.layer = "Fire"
        file.confirm(self.pset(file), "HasProperties", self.property(file))
        file.confirm(by_name(file, "Beam"))
        # it is new, as any change
        self.fails(setattr, file, "layer", None)
        self.assertGreater(file.save("Cleo"), 0)
        self.assertEqual(file.to_string(), self.base)
        self.assertEqual(
            {(one.id, one.attribute, one.member) for one in file.says("Fire")},
            {(self.pset(file).id(), "HasProperties", self.property(file).id()), (by_name(file, "Beam").id(), None, None)},
        )
        by_name(file, "Chimney").Description = by_name(file, "Beam").Description = "Checked"
        file.save("Cleo")
        # what she said is right stays, and what she only wrote something on does not
        self.say("Structure", "Ben", FireRating="REI 30")
        file.remove(by_name(file, "Beam"))
        chimney = by_name(file, "Chimney").id()
        file.remove(by_name(file, "Chimney"))
        file.save("Ben")
        self.assertEqual((self.rating(file), {"Beam", "Chimney"} & {*names(file)}), ("REI 60", {"Beam"}))
        covered = [(one.layer, one.id, one.attribute, one.why, one.by) for one in file.covered]
        self.assertIn((self.structure, self.pset(file).id(), "HasProperties", "covered", fire), covered)
        self.assertIn((self.structure, by_name(file, "Beam").id(), None, "covered", fire), covered)
        self.assertIn((fire, chimney, "Description", "gone", self.structure), covered)

    def test_to_agree(self):
        file, wall = self.file, self.wall(self.file)
        self.say("Fire", "Cleo", Description="Fire wall")
        # to write what is there already says nothing
        file.layer = "Structure"
        wall.Description = "Fire wall"
        file.save("Ben")
        self.assertEqual(file.says("Structure"), [])
        # but it does if the layer said something else before
        self.say("Structure", "Ben", Description="Load bearing")
        self.assertEqual(len(file.covered), 1)
        wall.Description = "Fire wall"
        file.save("Ben")
        self.assertEqual(file.covered, [])
        file.change_layer("Fire", on=False)
        self.assertEqual(wall.Description, "Fire wall")

    def test_where_something_is(self):
        file = self.file

        def move(who, layer, to):
            file.layer = layer
            thing = by_name(file, "Chimney")
            (rel,) = thing.ContainedInStructure
            rel.RelatedElements = tuple(one for one in rel.RelatedElements if one != thing)
            (rel,) = by_name(file, to).ContainsElements
            rel.RelatedElements = (*rel.RelatedElements, thing)
            file.save(who)

        def place():
            (rel,) = by_name(file, "Chimney").ContainedInStructure
            return rel.RelatingStructure.Name

        move("Cleo", "Fire", "Ground floor")
        move("Ben", "Structure", "Garden")
        self.assertEqual(place(), "Ground floor")
        (one,) = file.covered
        self.assertEqual(
            (one.layer, one.id, one.type, one.attribute, one.member),
            (self.structure, by_name(file, "Chimney").id(), "IfcChimney", "ContainedInStructure", None),
        )
        self.assertEqual((one.value["id"], one.shown["id"]), (by_name(file, "Garden").id(), by_name(file, "Ground floor").id()))
        self.assertEqual([one.attribute for one in file.says("Fire")], ["ContainedInStructure"])
        file.change_layer("Fire", on=False)
        self.assertEqual(place(), "Garden")
        file.change_layer("Structure", on=False)
        self.assertEqual(place(), "Attic")

    def test_look(self):
        self.say("Structure", "Ben", FireRating="REI 90")
        self.say("Fire", "Cleo", FireRating="REI 120")
        self.file.change_layer("Fire", on=False)
        self.file.save()
        size = os.path.getsize(self.path("house"))
        for some, rating in (
            ([], "REI 60"),
            (["Fire"], "REI 120"),
            ("Fire", "REI 120"),
            (self.file.layers[2], "REI 120"),
            (["Fire", "Structure"], "REI 120"),
            (["Structure"], "REI 90"),
        ):
            with self.file.look(some) as there:
                self.assertEqual(self.rating(there), rating)
        with self.file.look([one for one in self.file.layers if one.on]) as there:
            self.assertEqual(there.to_string(), self.file.to_string())
        with self.file.look([]) as there:
            self.assertEqual(there.to_string(), self.base)
            self.wall(there).Name = "Another name"
            self.assertRaises(RuntimeError, there.save)
        self.assertEqual((self.rating(self.file), [one.on for one in self.file.layers]), ("REI 90", [True, True, False]))
        self.assertEqual((self.file.save(), os.path.getsize(self.path("house"))), (0, size))

    def test_forget(self):
        self.say("Structure", "Ben", Description="Load bearing", FireRating="REI 90")
        self.say("Fire", "Cleo", Description="Fire wall", Tag="F1", FireRating="REI 120")
        wall = self.wall(self.file)
        self.file.forget("Fire", wall, "Description", who="Cleo")
        self.assertEqual((wall.Description, wall.Tag, self.rating(self.file)), ("Load bearing", "F1", "REI 120"))
        self.assertEqual({one.attribute for one in self.file.says("Fire")}, {"Tag", "HasProperties"})
        # with an id, and all of the thing
        self.file.forget(self.fire, wall.id())
        self.assertIsNone(wall.Tag)
        # one property, and all of them
        transmittance = self.property(self.file, "ThermalTransmittance")
        transmittance.NominalValue = self.file.create_entity("IfcThermalTransmittanceMeasure", 0.2)
        self.file.save()
        self.file.forget("Fire", self.pset(self.file), "HasProperties", member=self.property(self.file))
        self.assertEqual((self.rating(self.file), transmittance.NominalValue.wrappedValue), ("REI 90", 0.2))
        self.assertEqual([one.member for one in self.file.says("Fire")], [transmittance.id()])
        self.file.forget("Fire", self.pset(self.file))
        self.assertEqual((self.rating(self.file), transmittance.NominalValue.wrappedValue), ("REI 90", 0.18))
        self.assertEqual((self.file.says("Fire"), self.file.covered), ([], []))
        before = self.file.to_string()
        self.file.save()
        self.assertEqual(self.open("house").to_string(), before)

    def test_a_version_has_the_stack_of_then(self):
        self.say("Structure", "Ben", FireRating="REI 90")
        self.say("Fire", "Cleo", FireRating="REI 120")
        self.file.name_version("Tender")
        stack, model = self.file.layers, self.file.to_string()
        self.file.change_layer("Fire", on=False)
        self.file.change_layer("Structure", title="Concrete", above="")
        self.file.drop_layer("Architecture")
        self.say("Concrete", "Ben", Description="Later")
        with self.file.at("Tender") as there:
            self.assertEqual((there.layers, there.to_string(), self.rating(there)), (stack, model, "REI 120"))
            self.assertIsNone(there.layer)
        with self.file.at("") as there:
            self.assertEqual((there.layers, there.to_string()), ([], self.base))
        # the front of the file is this version too
        (tender,) = (one for one in self.file.versions if "Tender" in one.titles)
        with open(self.path("house"), "rb") as its, open(self.path("tender"), "wb") as out:
            out.write(its.read(tender.size))
        self.assertEqual((self.open("tender").layers, self.open("tender").to_string()), (stack, model))

    def test_go_back(self):
        def said():
            return [{(one.id, one.attribute, one.member) for one in self.file.says(layer)} for layer in (self.structure, self.fire)]

        self.say("Structure", "Ben", FireRating="REI 90")
        self.say("Fire", "Cleo", FireRating="REI 120")
        self.file.name_version("Tender")
        before = self.file.layers, said(), self.file.covered, self.file.to_string()
        self.say("Structure", "Ben", Description="Load bearing")
        self.say("Fire", "Cleo", FireRating="REI 180", Tag="F1")
        self.file.change_layer("Fire", above="", title="Smoke")
        # only the current layer, and the others stay
        self.file.go_back_to("Tender", layer=True, who="Cleo")
        self.file.change_layer("Smoke", above="Structure")
        self.assertEqual((self.wall(self.file).Description, self.wall(self.file).Tag, self.rating(self.file)), ("Load bearing", None, "REI 120"))
        # and all of it, with the stack
        self.file.go_back_to("Tender", who="Ann")
        self.assertEqual((self.file.layers, said()), before[:2])
        self.assertEqual(
            [(one.layer, one.id, one.value, one.shown) for one in self.file.covered], [(one.layer, one.id, one.value, one.shown) for one in before[2]]
        )
        self.assertEqual(self.file.to_string(), before[3])
        version = self.file.versions[-1]
        self.assertEqual(version.who, "Ann")
        self.assertLess(abs(datetime.now(timezone.utc) - version.when).total_seconds(), 60)

    def test_two_with_one_title(self):
        other = self.file.add_layer("Fire", owner="Dan")
        for does in (self.file.says, self.file.drop_layer, lambda one: self.file.look([one]), lambda one: setattr(self.file, "layer", one)):
            self.assertIn("There are two layers 'Fire'", self.fails(does, "Fire"))
        self.file.layer = other
        self.assertEqual(self.file.layer.owner, "Dan")
        self.file.layer = self.file.layers[2]
        self.assertEqual(self.file.layer.owner, "Cleo")

    def test_open_it_again(self):
        self.say("Fire", "Cleo", FireRating="REI 120", Description="Fire wall")
        self.say("Structure", "Ben", FireRating="REI 90", Description="Load bearing")
        self.file.change_layer("Architecture", on=False, text="any text")
        self.file.save()
        its = [(one.layers, one.covered, one.says("Fire"), one.versions, one.to_string()) for one in (self.file, self.open("house"))]
        self.assertEqual(its[0], its[1])
        # the current layer is not in the file
        self.assertEqual(self.file.layer.title, "Structure")
        again = self.open("house")
        self.assertIsNone(again.layer)
        again.layer = "Fire"
        again.change_layer("Fire", on=True)
        self.assertEqual(self.rating(again), "REI 120")

    def test_drop_a_layer(self):
        self.say("Fire", "Cleo", FireRating="REI 120")
        self.file.layer = None
        self.file.drop_layer("Fire", who="Ann")
        self.assertEqual((self.titles(), self.file.to_string()), (["Architecture", "Structure"], self.base))
        self.fails(self.file.says, "Fire")
        self.fails(self.file.look, ["Fire"])
        self.fails(self.file.change_layer, "Fire", on=True)

    def test_errors(self):
        file, wall = self.file, self.wall(self.file)

        def into(layer):
            file.layer = layer

        self.say("Fire", "Cleo", FireRating="REI 120")
        for reason in (
            self.fails(into, "Heating"),
            self.fails(file.change_layer, "Heating", on=False),
            self.fails(file.change_layer, "Fire", above="Heating"),
            self.fails(file.add_layer, "Cooling", above="Heating"),
            self.fails(file.drop_layer, "Heating"),
            self.fails(file.says, "Heating"),
            self.fails(file.look, ["Fire", "Heating"]),
            self.fails(file.forget, "Heating", wall),
        ):
            self.assertIn("Heating", reason)
        # what is not saved would be of the wrong layer
        wall.Description = "Fire wall"
        self.fails(into, "Structure")
        self.fails(into, None)
        file.save("Cleo")
        self.assertEqual({one.attribute for one in file.says("Fire")}, {"Description", "HasProperties"})
        # nobody can work in a layer that is off
        file.layer = None
        file.change_layer("Fire", on=False)
        self.fails(into, "Fire")
        file.change_layer("Fire", on=True)
        file.layer = "Fire"
        self.assertRaises(AttributeError, setattr, file, "layers", [])

    def test_the_current_layer_goes_off(self):
        file, wall = self.file, self.wall(self.file)
        file.layer = "Fire"
        wall.Description = "Fire wall"
        # what is new is saved first, so that is still of the layer
        file.change_layer("Fire", on=False, who="Cleo")
        self.assertEqual((file.layer, wall.Description), ((self.fire, "Fire", "Cleo", False, ""), None))
        self.assertGreater(file.save(), 0)
        wall.Description = "Load bearing"
        self.assertIn("The layer 'Fire' is off", self.fails(file.save))
        # somebody has to say whose it is
        file.layer = "Structure"
        file.save("Ben")
        self.assertEqual((wall.Description, [one.attribute for one in file.says("Structure")]), ("Load bearing", ["Description"]))
        self.assertEqual([one.who for one in file.says("Fire")], ["Cleo"])
        # the same with one that is taken out
        file.drop_layer("Structure")
        self.assertEqual(file.layer, (self.structure, "", "", False, ""))
        wall.Description = "Bricks"
        self.fails(file.save)
        file.layer = None
        self.assertGreater(file.save("Ann"), 0)
        self.assertEqual((wall.Description, file.versions[-1].layer), ("Bricks", None))

    def test_the_current_layer_goes_on_again(self):
        file, wall = self.file, self.wall(self.file)
        file.layer = "Fire"
        file.change_layer("Fire", on=False)
        wall.Description = "Fire wall"
        # somebody else's switch does not help
        self.fails(file.change_layer, "Structure", on=False)
        self.fails(file.sync, self.path("shared"))
        file.change_layer("Fire", on=True, who="Cleo")
        self.assertEqual((wall.Description, [(one.attribute, one.who) for one in file.says("Fire")]), ("Fire wall", [("Description", "Cleo")]))
        # a draft of a layer that is off can wait
        file.change_layer("Fire", on=False)
        wall.Description = "Try"
        file.put_aside("Try")
        self.assertEqual((wall.Description, file.drafts[0].layer), (None, self.fire))
        file.layer = None
        self.fails(file.take, "Try")
        file.change_layer("Fire", on=True)
        self.assertEqual(file.take("Try").conflicts, [])
        self.assertEqual((wall.Description, file.layer.title), ("Try", "Fire"))


class People(Stack):
    """The three have a copy each, and there is a shared file."""

    def setUp(self):
        super().setUp()
        self.ann = self.file
        self.ann.sync(self.path("shared"), who="Ann")
        self.ben = self.copy("ben", self.path("shared"))
        self.cleo = self.copy("cleo", self.path("shared"))

    def sync(self, *some):
        """These sync one after the other, or all do."""
        who = {self.ann: "Ann", self.ben: "Ben", self.cleo: "Cleo"}
        for one in some or who:
            done = one.sync(self.path("shared"), who=who[one])
            self.assertEqual(done.conflicts, [])
        return done

    def same(self):
        """All have what the shared file has."""
        self.sync()
        self.sync()
        some = [(one.layers, one.covered, one.to_string()) for one in (self.ann, self.ben, self.cleo, self.open("shared"))]
        for one in some[1:]:
            self.assertEqual(one, some[0])

    def test_nobody_is_asked_between_layers(self):
        self.assertEqual(self.titles(self.ben), ["Architecture", "Structure", "Fire"])
        self.ben.layer, self.cleo.layer = "Structure", "Fire"
        self.rate(self.ben, "REI 90")
        self.rate(self.cleo, "REI 120")
        self.assertEqual(self.sync(self.cleo).covered, ())
        # it is Ben who hears that nobody sees his
        done = self.sync(self.ben)
        self.assertTrue({self.pset(self.ben).id(), self.property(self.ben).id()} & {*done.covered}, done.covered)
        self.assertEqual(self.rating(self.ben), "REI 120")
        self.same()
        (one,) = self.ann.covered
        self.assertEqual((one.layer, one.by, one.who, one.value, one.shown), (self.structure, self.fire, "Ben", rated("REI 90"), rated("REI 120")))

    def test_what_somebody_did_not_see(self):
        self.ben.layer, self.cleo.layer = "Structure", "Fire"
        self.wall(self.ben).Description, self.wall(self.cleo).Description = "Load bearing", "Fire wall"
        # Ben is first now, and Cleo covers what she did not see
        self.sync(self.ben)
        self.assertEqual(self.wall(self.cleo).Description, "Fire wall")
        self.sync(self.cleo)
        self.same()
        self.assertEqual([(one.value, one.newer) for one in self.ann.covered], [("Load bearing", True)])
        self.cleo.confirm(self.wall(self.cleo), "Description")
        self.same()
        self.assertEqual([(one.value, one.newer) for one in self.ann.covered], [("Load bearing", False)])

    def drop_while_somebody_works(self, *order):
        self.ann.drop_layer("Fire")
        self.cleo.layer = "Fire"
        self.rate(self.cleo, "REI 120")
        self.sync(*order)
        self.same()
        # it is only off, because Ann did not see what Cleo did
        self.assertEqual([(one.title, one.on) for one in self.ann.layers], [("Architecture", True), ("Structure", True), ("Fire", False)])
        self.assertEqual((self.rating(self.ann), len(self.ann.says("Fire"))), ("REI 60", 1))

    def test_drop_after_somebody_saved(self):
        self.drop_while_somebody_works(self.cleo, self.ann)

    def test_drop_before_somebody_saved(self):
        self.drop_while_somebody_works(self.ann, self.cleo)

    def test_two_in_one_layer(self):
        self.ben.layer = self.ann.layer = "Structure"
        self.wall(self.ann).Description = "Ann's"
        self.wall(self.ben).Tag = "Ben's"
        self.sync(self.ann, self.ben)
        self.assertEqual((self.wall(self.ben).Description, self.wall(self.ben).Tag), ("Ann's", "Ben's"))
        # two properties of one set are two things
        self.sync()
        self.rate(self.ann, "REI 120")
        self.property(self.ben, "ThermalTransmittance").NominalValue = self.ben.create_entity("IfcThermalTransmittanceMeasure", 0.2)
        self.sync(self.ann, self.ben)
        self.assertEqual((self.rating(self.ben), self.property(self.ben, "ThermalTransmittance").NominalValue.wrappedValue), ("REI 120", 0.2))
        # but who changes the same in the same layer is asked
        self.sync()
        self.wall(self.ann).Description, self.wall(self.ben).Description = "one", "two"
        self.sync(self.ann)
        (asked,) = self.ben.sync(self.path("shared")).conflicts
        self.assertEqual((asked.id, asked.why, asked.attribute, asked.who), (self.wall(self.ben).id(), "same", "Description", "Ann"))
        self.assertEqual(self.ben.sync(self.path("shared"), rest="mine").conflicts, [])
        self.same()
        self.assertEqual(self.wall(self.ann).Description, "two")

    def add(self, file, name, value):
        """Gives the wall a property."""
        new = file.create_entity("IfcPropertySingleValue", Name=name, NominalValue=file.create_entity("IfcLabel", value))
        self.pset(file).HasProperties = [*self.pset(file).HasProperties, new]

    def test_two_properties_with_one_name(self):
        self.ben.layer = self.ann.layer = "Structure"
        self.add(self.ann, "Status", "NEW")
        self.add(self.ben, "Status", "EXISTING")
        self.add(self.ben, "Phase", "2")
        self.sync(self.ann)
        (asked,) = self.ben.sync(self.path("shared")).conflicts
        self.assertEqual((asked.id, asked.why, asked.attribute), (self.pset(self.ben).id(), "same", "HasProperties"))
        self.assertEqual(self.ben.sync(self.path("shared"), rest="theirs").conflicts, [])
        self.same()
        some = [(one.Name, one.NominalValue.wrappedValue) for one in self.pset(self.cleo).HasProperties if one.Name in ("Status", "Phase")]
        self.assertEqual(sorted(some), [("Phase", "2"), ("Status", "NEW")])

    def test_two_properties_with_one_name_in_two_layers(self):
        self.ben.layer, self.cleo.layer = "Structure", "Fire"
        self.add(self.ben, "Status", "NEW")
        self.add(self.cleo, "Status", "EXISTING")
        self.same()
        status = lambda: [one.NominalValue.wrappedValue for one in self.pset(self.ann).HasProperties if one.Name == "Status"]
        self.assertEqual(status(), ["EXISTING"])
        self.ann.change_layer("Fire", on=False)
        self.assertEqual(status(), ["NEW"])
        self.ann.change_layer("Fire", on=True)
        self.ann.change_layer("Structure", on=False)
        self.assertEqual(status(), ["EXISTING"])

    def test_a_switch_goes_to_others(self):
        self.cleo.layer = "Fire"
        self.rate(self.cleo, "REI 120")
        self.sync()
        self.sync(self.ann)
        self.ann.change_layer("Fire", on=False)
        self.ann.add_layer("Heating", above="Architecture")
        self.same()
        self.assertEqual((self.titles(self.cleo), self.rating(self.cleo)), (["Architecture", "Heating", "Structure", "Fire"], "REI 60"))

    def test_somebody_else_switches_the_current_layer_off(self):
        self.cleo.layer = "Fire"
        self.rate(self.cleo, "REI 120")
        self.sync()
        self.sync(self.ann)
        self.ann.change_layer("Fire", on=False)
        self.sync(self.ann, self.cleo)
        self.assertEqual((self.cleo.layer.title, self.cleo.layer.on, self.rating(self.cleo)), ("Fire", False, "REI 60"))
        self.assertEqual(self.sync(self.cleo).sent, 0)
        self.rate(self.cleo, "REI 180")
        with self.assertRaisesRegex(RuntimeError, "The layer 'Fire' is off"):
            self.cleo.save("Cleo")
        self.cleo.layer = "Architecture"
        self.cleo.save("Cleo")
        self.same()
        self.assertEqual((self.rating(self.ann), len(self.ann.says("Architecture"))), ("REI 180", 1))

    def test_a_draft_keeps_its_author(self):
        self.ben.layer = "Structure"
        self.wall(self.ben).Tag = "W1"
        name = self.ben.put_aside("Number the walls", shared=True, who="Ben")
        (draft,) = self.ben.drafts
        self.assertEqual((draft.name, draft.layer, draft.drafts), (name, self.structure, ()))
        self.sync(self.ben, self.ann)
        # Ann takes it, and it is of the layer that Ben had
        (draft,) = self.ann.drafts
        self.assertEqual((draft.who, draft.layer, self.ann.layer), ("Ben", self.structure, None))
        self.assertEqual(self.ann.take(draft).conflicts, [])
        self.assertEqual((self.ann.layer.title, self.wall(self.ann).Tag), ("Structure", "W1"))
        self.ann.save("Ann")
        version = self.ann.versions[-1]
        self.assertEqual((version.who, version.layer, version.settles), ("Ann", self.structure, False))
        self.assertEqual(version.drafts, ((draft.name, "Number the walls", "Ben", draft.when, (0,)),))
        self.assertEqual(self.ann.drafts, [])
        self.sync()
        self.assertEqual([one.drafts for one in self.cleo.versions if one.name == version.name], [version.drafts])

    def test_who_goes_on_with_a_draft(self):
        self.ben.layer = "Structure"
        self.wall(self.ben).Tag = "W1"
        self.ben.put_aside("Number the walls", shared=True, who="Ben")
        self.sync(self.ben, self.ann)
        self.ann.take("Number the walls")
        self.wall(self.ann).Description = "The first one"
        self.ann.put_aside("Number and describe the walls", who="Ann")
        draft = next(one for one in self.ann.drafts if one.title == "Number and describe the walls")
        self.assertEqual((draft.who, [(one.title, one.who) for one in draft.drafts]), ("Ann", [("Number the walls", "Ben")]))
        self.assertLess(len(draft.drafts[0].actions), len(draft.actions))
        # something of another layer has to be saved first
        self.ann.layer = "Architecture"
        self.wall(self.ann).ObjectType = "Bricks"
        self.assertRaises(RuntimeError, self.ann.take, draft)
        self.ann.save("Ann")
        self.ann.take(draft)
        self.ann.save("Ann")
        self.assertEqual([(one.title, one.who) for one in self.ann.versions[-1].drafts if one.who == "Ben"], [("Number the walls", "Ben")])


class Answers(Case):
    """What the package asks the library, and what it makes of the answers. The library itself is not in this."""

    def answer(self, answer):
        """From here on this is the answer to all questions. It gives the list of what was asked."""
        asked = []

        def ask(question, a=0, b=0, c=0, text=b""):
            if question != ifcdata.SIGN:
                asked.append((question, a, json.loads(text) if text[:1] == b"{" else text.decode()))
            return answer(question) if callable(answer) else answer

        self.file._ask = ask
        return asked

    def test_versions_and_drafts(self):
        action = ("Move", (12,), 1)
        taken = ("d" * 64, "Try", "Ben", MILLISECONDS, (0, 2))
        version = (100.0, "a" * 64, MILLISECONDS, "Ann", (action,), ("Tender",))
        self.answer((version, (*version, "f" * 32, True, (taken,)), (*version, None, False, ())))
        old, new, base = self.file.versions
        self.assertEqual(old, (100, "a" * 64, "Ann", WHEN, [action], ("Tender",), None, False, ()))
        self.assertEqual((new[:6], new.layer, new.settles), (old[:6], "f" * 32, True))
        self.assertEqual(new.drafts, (ifcdata.TakenDraft("d" * 64, "Try", "Ben", WHEN, (0, 2)),))
        self.assertEqual(base, old)
        draft = ("b" * 64, "Try", None, "Ben", False, "a" * 64, (action,), "")
        self.answer((draft, (*draft, "f" * 32, (taken,))))
        old, new = self.file.drafts
        self.assertEqual(old, ("b" * 64, "Try", "Ben", None, False, "a" * 64, [action], "", None, ()))
        self.assertEqual((new[:8], new.layer, new.drafts[0].who), (old[:8], "f" * 32, "Ben"))

    def test_sync(self):
        for more, covered in (((), ()), (((12, 15),), (12, 15))):
            self.file._call = lambda *_, more=more: ((), (), (), (12,), 1, 2, "", "", *more)
            self.assertEqual(self.file.sync("shared"), ([], (12,), {}, 1, 2, covered))

    def test_layers(self):
        fire = ifcdata.Layer("f" * 32, "Fire", "Cleo", True, "")
        file, asked = self.file, self.answer(lambda question: "f" * 32 if question != ifcdata.LAYERS else (tuple(fire),))
        self.assertEqual((file.layers, file.layer), ([fire], fire))
        self.assertEqual(file.add_layer("Fire", "Cleo", above="", who="Ann"), "f" * 32)
        file.add_layer("Fire", above=fire, text="any", on=False)
        file.change_layer(fire, on=False)
        file.change_layer("Fire", above="")
        file.drop_layer("Fire")
        for one in ("Fire", fire, None):
            file.layer = one
        self.assertEqual(
            asked[3:],
            [
                (37, 0, {"title": "Fire", "owner": "Cleo", "above": ""}),
                (37, 0, {"title": "Fire", "on": False, "above": "f" * 32, "text": "any"}),
                (37, 0, {"name": "f" * 32, "on": False}),
                (37, 0, {"name": "Fire", "above": ""}),
                (37, 0, {"name": "Fire", "dropped": True}),
                (38, 1, "Fire"),
                (38, 1, "f" * 32),
                (38, 1, ""),
            ],
        )
        self.answer(None)
        self.assertIsNone(file.layer)
        # the current one that somebody took out
        self.answer(lambda question: "f" * 32 if question != ifcdata.LAYERS else ())
        self.assertEqual(file.layer, ("f" * 32, "", "", False, ""))

    def test_what_layers_say(self):
        fire = ifcdata.Layer("f" * 32, "Fire", "Cleo", True, "")
        wall = self.file.by_type("IfcWall")[0]
        id = wall.id()
        about = {"id": id, "type": "IfcWall", "attribute": "Name", "member": None}
        covered = {
            "layer": None,
            **about,
            "why": "covered",
            "by": "f" * 32,
            "newer": True,
            "value": "It",
            "shown": {"id": 12},
            "who": "Ben",
            "when": MILLISECONDS,
        }
        said = {**about, "version": "a" * 64, "who": "Ben", "when": None}
        asked = self.answer(lambda question: json.dumps([said if question == ifcdata.SAYS else covered]) if question != ifcdata.ID else id)
        self.assertEqual(self.file.covered, [(None, id, "IfcWall", "Name", None, "covered", "f" * 32, True, "It", {"id": 12}, "Ben", WHEN)])
        self.assertEqual(self.file.says(fire), [(id, "IfcWall", "Name", None, "a" * 64, "Ben", None)])
        self.file.forget(fire, wall, "Name")
        self.file.forget("Fire", id)
        self.file.forget("Fire", id, "HasProperties", member=12)
        self.file.confirm(wall)
        self.file.confirm(id, "HasProperties", 12)
        self.file.go_back_to("Tender")
        self.file.go_back_to("Tender", layer=True)
        questions = [one for one in asked if one[0] != ifcdata.ID]
        self.assertEqual(
            questions,
            [
                (39, 0, ""),
                (40, 0, "f" * 32),
                (42, 0, {"layer": "f" * 32, "id": id, "attribute": "Name"}),
                (42, 0, {"layer": "Fire", "id": id}),
                (42, 0, {"layer": "Fire", "id": id, "attribute": "HasProperties", "member": 12}),
                (43, 0, {"id": id}),
                (43, 0, {"id": id, "attribute": "HasProperties", "member": 12}),
                (33, 0, "Tender"),
                (33, 1, "Tender"),
            ],
        )

    def test_look(self):
        fire = ifcdata.Layer("f" * 32, "Fire", "Cleo", True, "")
        # the answer is the number of a file that is open
        ask, asked = self.file._ask, []

        def look(question, a=0, b=0, c=0, text=b""):
            asked.append((question, json.loads(text)))
            return ask(ifcdata.OPEN)

        self.file._ask = look
        for some in ([], ["Fire", fire], fire, "Fire"):
            with self.file.look(some) as there:
                self.assertGreater(len(there), 0)
        self.assertEqual(asked, [(41, {"layers": one}) for one in ([], ["Fire", "f" * 32], ["f" * 32], ["Fire"])])


if __name__ == "__main__":
    unittest.main()
