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
