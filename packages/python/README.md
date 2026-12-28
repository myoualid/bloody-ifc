<!-- This file was generated with the assistance of an AI coding tool. -->

# bloody-ifc

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** This is its package for Python. [The project](https://github.com/myoualid/bloody-ifc#readme) has the rest.

An `.ifcdata` is an IFC file as a store on a disk. It opens at once, reads only what is asked for, and can be changed. This is the package for
Python 3.9 and later. [How it works](https://myoualid.github.io/bloody-ifc/) has the format, the process and the numbers.

Get the wheel for your system from the [releases](https://github.com/myoualid/bloody-ifc/releases) and install it with `pip`.
The module is `ifcdata`:

```python
import ifcdata

ifcdata.pack("house.ifc", "house.ifcdata")
with ifcdata.open("house.ifcdata") as file:
    for wall in file.by_type("IfcWall"):
        print(wall.id(), wall.Name, wall.IsTypedBy)
```

The names are those of IfcOpenShell: `by_id`, `by_guid`, `by_type`, `get_inverse`, `traverse`, `is_a`, `get_info`, `wrappedValue`
and so on. To change a file there are `create_entity`, `remove`, `add`, `wall.Name = "It"` and the transactions. `save()` writes the
changes behind the file, and gives how many bytes that were:

```python
with ifcdata.open("house.ifcdata") as file:
    wall = file.create_entity("IfcWall", Name="Garden wall")
    wall.Description = "Behind the house"
    file.save(who="Ann")
```

The file keeps its history. `versions` has each save: who it is of, when it was, what was done, and the `size` of the file with it.
The first bytes of the file, as many as that, are this version of it: a copy of them opens as any other file. `restore(id)` brings
an entity back that was taken away, with all that referred to it. `begin_transaction("Move the wall", [wall])` gives what follows a
name. `name_version("Tender")` gives the last version a name, `at("Tender")` opens it, and `go_back_to("Tender")` makes everything as
it was then. That is one more save, so nothing is lost.

## With other people

There is one shared file, and each person has a copy of it. A sync brings both together, and saves both:

```python
with ifcdata.open("my-house.ifcdata") as file:
    file.by_guid("2kbxgKqEr8Buzj1LXE_Aeu").Name = "Garden wall"
    done = file.sync("//server/house.ifcdata", who="Ann")
    for one in done.conflicts:
        print(one.id, one.why, one.mine, one.theirs, one.who)
    if done.conflicts:
        file.sync("//server/house.ifcdata", who="Ann", keep={12: "mine"}, rest="theirs")
```

What others saved comes first, and then yours goes on top of it. Only if you and somebody else changed the same thing there are
`conflicts`, and then nothing is changed until you say what stays. The shared file only ever gets more. If there is none, it is
made. A new entity can have another id after a sync: `moved` has these, and an entity that you have in a variable stays the same one.

A draft is changes that are in the file, but not part of the model yet. Nobody else gets it until you share it:

```python
file.put_aside("Wider terrace")        # all that is new since the last save
file.at(file.drafts[0])                # the model with it, to look at
file.take("Wider terrace")             # now it is part of the model. It can ask, as a sync does
```

The version that has it still says who made the draft: `file.versions[-1].drafts`.

## With layers

A layer says who is responsible for what. It is above the base model, and has only what was changed in it. The fire consultant has one
with the fire ratings, for example:

```python
file.add_layer("Structure", owner="Ben")
file.add_layer("Fire", owner="Cleo")   # above all others, so it is the strongest
file.layer = "Fire"                    # what is changed from here on is of this layer
rating.NominalValue = file.create_entity("IfcLabel", "REI 120")
file.save(who="Cleo")
file.layer = None                      # the base again

file.change_layer("Fire", on=False)    # the model without it
file.change_layer("Fire", on=True)     # and exactly as it was
```

The model is what the base says, with what each layer that is on says above it. If two of them say something about the same thing, the
stronger one counts, and nobody is asked. Nothing is lost: `covered` has what the model does not show. If one of these is `newer`, the
owner of the stronger layer did not see it yet, and should look at it:

```python
for one in file.covered:
    if one.newer:
        print(one.who, one.value, one.shown)
# Ben {'NominalValue': {'type': 'IfcLabel', 'value': 'REI 90'}} {'NominalValue': {'type': 'IfcLabel', 'value': 'REI 120'}}
```

`layers` has them all, the weakest first. `change_layer` also gives a layer another title, owner or place: `above="Structure"` is
directly above that one, and `above=""` is directly above the base. `drop_layer("Fire")` takes a layer out. `says("Fire")` lists all that
a layer says. `forget("Fire", wall, "Name")` takes a part of that back, and `forget("Fire", pset, "HasProperties", rating)` only one
property. `look(["Structure"])` opens the model with only these layers, and `look([])` is the base.

If the fire consultant finds that a value of somebody else is right, `confirm` says so in the current layer, and a weaker layer cannot
change it any more:

```python
file.layer = "Fire"
file.confirm(pset, "HasProperties", rating)
file.save(who="Cleo")
```

A thing that is in something of another layer goes with it: without the layer of a wall, the window that somebody else put into it is not
there. `covered` has it as `gone`, and it comes back with the wall.

A file starts with the base as the current layer. Save before you set another one. If somebody switches the current layer off, `save()`
refuses what is new, because you have to say whose it is: switch the layer on again, or set another one, and it is of that.

Everybody gets the layers and their switches with a sync. It asks only if two people changed the same thing in the same layer. A version
also has the layers of then, so `at("Tender")` gives the model that you had, whatever was switched since. `go_back_to("Tender")` brings
the model and the layers back, and `go_back_to("Tender", layer=True)` only what the current layer says.

A program with version 0.0.5 or older also shows the right model, but it knows no layers: what it saves is of the base. Do not sync with
it if you have saves in a layer that the others do not have yet, because these become a part of the base then.

## With USD programs

`ifcdata.usd` shows a model as a USD stage, and makes a draft of what somebody does there. It needs `usd-core` and `ifcopenshell`:
`pip install "bloody-ifc[usd]"`.

```python
from ifcdata import usd

stage = usd.Stage(file, "house")       # open house/stage.usda in a USD program, and move something
stage.put_aside("Wider terrace")       # that is a draft in the .ifcdata
stage.sync("//server/house.ifcdata")   # what others did is in the picture, with a mark
stage.take()                           # the draft is part of the model
```

The USD files are only a picture of the `.ifcdata`, so you can delete them and make them again.
[This page](https://myoualid.github.io/bloody-ifc/#usd) says what becomes a change of the model, and what stays as it is in the draft.

If the file has layers, the stage has them too, in the same order: `layers/Fire.usda` has what the layer "Fire" says, and
`layers/Fire.follows.usdc` what follows from that, such as the door in a wall that moves. The title and the owner are in
`customLayerData`. With layers the products also have their properties, such as `ifc:Pset_WallCommon:FireRating`.

```python
stage.layer("Fire")                    # layers/Fire.usda. Write into it with any USD program
stage.save(who="Cleo")                 # what is new in it is in the layer "Fire" of the .ifcdata, and saved
```

What you take out of `layers/Fire.usda`, the layer says no more. If somebody else changed the same in that layer since the stage was
made, `save` asks, as a sync does. What IFC has no word for stays in the layer, in its `text`. `Saved.left` lists that, and what the
model refuses. `put_aside`, `take` and `sync` do a `save` first. `mine.usda` is above all layers, and what you do there becomes a draft
of the current layer.

A layer that is off has its files in the folder too, but `stage.usda` does not have it. If you take a layer out of the list in
`stage.usda`, put one back, or give them another order, `save` does the same in the `.ifcdata`, for everybody. To mute a layer in a USD
program is only a look: `save` does not see it, and what a stronger layer did to the same things can be wrong then. To see the right
model without a layer, use `change_layer("Fire", on=False)` and `stage.update()`.

## With IfcOpenShell

`ifcopenshell.util` and `ifcopenshell.api` work on these files:

```python
import ifcopenshell.api.pset
import ifcopenshell.util.element

pset = ifcopenshell.api.pset.add_pset(file, product=wall, name="Pset_WallCommon")
ifcopenshell.api.pset.edit_pset(file, pset=pset, properties={"IsExternal": True})
print(ifcopenshell.util.element.get_psets(wall))
```

The iterator needs the entities in the memory of IfcOpenShell. `part()` gives an `.ifc` with some products and only what their shapes
need, so the rest of the model stays on the disk:

```python
import ifcopenshell.geom

part = ifcopenshell.file.from_string(file.part([wall]))
shapes = ifcopenshell.geom.iterator(ifcopenshell.geom.settings(), part, include=[part.by_id(wall.id())])
```

## For large models

Two are for large models: `count(ifc_class)` counts without a read, and `page(ifc_class, start, stop)` gives a part of the
entities. `file.write("house.ifc")` writes the `.ifc` with all changes. What was not changed is there byte by byte, as it was in
the first `.ifc`.

[What it does not do](https://myoualid.github.io/bloody-ifc/#limits) has the few differences to IfcOpenShell.

## License

LGPL-3.0-or-later. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled library.
