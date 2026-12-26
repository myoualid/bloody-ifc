<!-- This file was generated with the assistance of an AI coding tool. -->

# bloody-ifc

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** This is its package for Python. It is part of the HorsePower Pack, which the community makes for [IfcOpenShell](https://github.com/IfcOpenShell/IfcOpenShell), and it is not an official release. IfcOpenShell v0.9.0 does not have the `.ifcdata` format, and no PR has been opened upstream, because this is a project of its own.
>
> [What it adds](https://github.com/myoualid/bloody-ifc#readme), and the rest of the pack: [IfcOpenShell C++ Core (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/faster-horsepower#horsepower), [IfcOpenShell JS (HorsePower)](https://www.npmjs.com/package/@aeco-dev/ifcopenshell) and [IfcViewer (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/ifcviewer-horsepower#ifcviewer-horsepower).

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
    file.save()
```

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
