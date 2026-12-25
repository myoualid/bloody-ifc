<!-- This file was generated with the assistance of an AI coding tool. -->

# bloody-ifc

An `.ifcdata` is an IFC file as a store on a disk. It opens at once, and reads only what is asked for. This is the package for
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
and so on. So the functions of `ifcopenshell.util` that read also work on these files:

```python
import ifcopenshell.util.element

print(ifcopenshell.util.element.get_psets(wall))
```

Two are for large models: `count(ifc_class)` counts without a read, and `page(ifc_class, start, stop)` gives a part of the
entities. `file.write("house.ifc")` writes the `.ifc` back.

[What it does not do](https://myoualid.github.io/bloody-ifc/#limits) has the few differences to IfcOpenShell.

## License

LGPL-3.0-or-later. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled library.
