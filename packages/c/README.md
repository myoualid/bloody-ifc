<!-- This file was generated with the assistance of an AI coding tool. -->

# ifcdata

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** This is its package for C and C++, and the command line tool. It is part of the HorsePower Pack, which the community makes for [IfcOpenShell](https://github.com/IfcOpenShell/IfcOpenShell), and it is not an official release. IfcOpenShell v0.9.0 does not have the `.ifcdata` format, and no PR has been opened upstream, because this is a project of its own.
>
> [What it adds](https://github.com/myoualid/bloody-ifc#readme), and the rest of the pack: [IfcOpenShell C++ Core (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/faster-horsepower#horsepower), [IfcOpenShell JS (HorsePower)](https://www.npmjs.com/package/@aeco-dev/ifcopenshell) and [IfcViewer (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/ifcviewer-horsepower#ifcviewer-horsepower).

An `.ifcdata` is an IFC file as a store on a disk. It opens at once, reads only what is asked for, and can be changed. This is the command line
tool, and the library with its headers for C and C++. All of it is in `ifcdata-<system>.tar.gz` of the
[releases](https://github.com/myoualid/bloody-ifc/releases). [How it works](https://myoualid.github.io/bloody-ifc/) has the
format, the process and the numbers.

## Command line

```sh
ifcdata pack house.ifc            # writes house.ifcdata
ifcdata unpack house.ifcdata      # writes the .ifc back, byte by byte

ifcdata house.ifcdata about       # the schema, the header, and how many entities of each class
ifcdata house.ifcdata count IfcWall
ifcdata house.ifcdata get '#12'   # or a GlobalId, or a class
ifcdata house.ifcdata inverse '#12' IsDefinedBy
ifcdata house.ifcdata traverse '#12' 2
ifcdata house.ifcdata class IfcWall

ifcdata house.ifcdata set '#12' Name '"Garden wall"'
ifcdata house.ifcdata create '{"type": "IfcWall", "Name": "Another wall"}'
ifcdata house.ifcdata remove '#12'

ifcdata part house.ifcdata wall.ifc '#12'    # an .ifc with only what the shape of #12 needs
```

Each answer is one line of JSON. Without a question it reads questions and changes from its input, one on each line, and gives a line
for each. The word `save` writes the changes into the file. So a script or an AI can start it once and go on with it.

## C++

```cpp
#include "ifcdata.hpp"

ifcdata::pack("house.ifc", "house.ifcdata");
ifcdata::File file("house.ifcdata");
for (const auto &wall : file.by_type("IfcWall")) std::cout << wall.id() << " " << wall.get("Name").text() << "\n";

const auto wall = file.create(R"({"type": "IfcWall", "Name": "Garden wall"})");
wall.set("Description", R"("Behind the house")"); // values are in JSON
file.save();
```

```sh
clang++ -std=c++17 app.cpp -I ifcdata -L ifcdata -lifcdata    # the folder that you got
```

## C, and any other language

`ifcdata.h` is all of it. There is one function to ask, `ifcdata_ask`, with a number for each
[question and change](https://myoualid.github.io/bloody-ifc/#questions). An answer is always one value, and a value has one of the ten forms
that a STEP file knows: a number, a string, a list, an entity and so on. So a language needs one small function that reads a
value, and then it has all questions, those of the schema too. In Python that is `_read` in
[`packages/python/ifcdata/__init__.py`](https://github.com/myoualid/bloody-ifc/blob/main/packages/python/ifcdata/__init__.py):
30 lines.

## License

LGPL-3.0-or-later. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled files.
