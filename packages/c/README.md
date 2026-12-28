<!-- This file was generated with the assistance of an AI coding tool. -->

# ifcdata

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** This is its package for C and C++, and the command line tool. [The project](https://github.com/myoualid/bloody-ifc#readme) has the rest.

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
ifcdata house.ifcdata restore '#12'
ifcdata house.ifcdata versions    # each save: when it was, who it is of, what was done, and the size of the file with it
ifcdata house.ifcdata name '{"title": "Tender"}'
ifcdata house.ifcdata back Tender # makes all as it was then

ifcdata house.ifcdata layer '{"title": "Fire", "owner": "Cleo"}'      # a layer above the model, for what Cleo is responsible for
ifcdata house.ifcdata into Fire set '#12' Name '"Fire wall"'          # a change in this layer
ifcdata house.ifcdata layer '{"name": "Fire", "on": false}'           # the model without it

ifcdata house.ifcdata sync shared.ifcdata    # brings your copy and the shared file together

ifcdata part house.ifcdata wall.ifc '#12'    # an .ifc with only what the shape of #12 needs
```

Each answer is one line of JSON. Without a question it reads questions and changes from its input, one on each line, and gives a line
for each. The word `save` writes the changes into the file, and `save {"who": "Ann"}` also says who made them. So a script or an AI can start it once and go on with it.

A sync first brings what others saved, and then sends yours. If you and somebody else changed the same thing, it writes the
conflicts, changes nothing, and gives 2 as its exit code. Then do it again with the answers:
`sync shared.ifcdata '{"keep": {"12": "mine"}, "rest": "theirs"}'`. `aside`, `drafts`, `take` and `drop` are for
[drafts](https://myoualid.github.io/bloody-ifc/#draft), and `layers`, `layer`, `into`, `covered`, `says`, `forget` and `confirm` for
[layers](https://myoualid.github.io/bloody-ifc/#layer). A change is of the model below all layers, unless `into` stands before it. If the
program reads its input, all that follows `into Fire` is of that layer. Write `save` before the next `into`. `ifcdata --help` has all of
them.

## C++

```cpp
#include "ifcdata.hpp"

ifcdata::pack("house.ifc", "house.ifcdata");
ifcdata::File file("house.ifcdata");
for (const auto &wall : file.by_type("IfcWall")) std::cout << wall.id() << " " << wall.get("Name").text() << "\n";

const auto wall = file.create(R"({"type": "IfcWall", "Name": "Garden wall"})");
wall.set("Description", R"("Behind the house")"); // values are in JSON
file.save("Ann");
```

The file keeps its history. `file.versions()` has each save, and the first bytes of the file, as many as its `size` says, are that
version. `file.restore(id)` brings an entity back that was taken away, with all that referred to it. `file.begin("Move the wall",
{wall})` gives what follows until `file.keep()` a name. `file.name_version("Tender")` gives a version a name, and
`file.go_back_to("Tender")` makes everything as it was then.

With `file.sync("//server/house.ifcdata")`, your copy and a shared file come together: what others saved comes first, and then yours
goes on top of it. If it has `conflicts`, nothing was changed: call it again with the answers. `put_aside()`, `drafts()` and `take()`
are for changes that are not part of the model yet.

A layer above the base model says who is responsible for what, and has only what was changed in it:

```cpp
file.add_layer("Fire", "Cleo");               // above all others, so it is the strongest
file.set_layer("Fire");                       // what is changed from here on is of this layer
file.by_id(12).set("Name", R"("Fire wall")");
file.save("Cleo");
file.change_layer("Fire", {}, {}, false);     // the model without it, and with true exactly as it was
```

If two layers say something about the same thing, the stronger one counts, and nobody is asked. `file.covered()` has what the model does
not show because of that. What is new shows until you save it. If one of these is `newer`, the owner of the stronger layer had not seen it
yet, and should look at it.
`file.layers()` has them all, the weakest first, `file.says("Fire")` lists all that a layer says, `file.forget("Fire", 12, "Name")` takes a
part of that back, and `file.look({"Fire"})` opens the model with only these layers. A layer says something when a value changes, and
`file.confirm(12, "Name")` says that what is there is right. `file.set_layer("")` is the base, and `file.drop_layer("Fire")` takes a layer
out.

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

For a program that is built with Emscripten, `node build.mjs emscripten` in the repository makes `out/emscripten/libifcdata.a`, and
`libifcdata-mt.a` for one with threads. There the library opens no files itself: your program gives it the bytes, with the two
functions `ifcdata_host_read` and `ifcdata_host_write` of `ifcdata.h`. IfcOpenShell reads an `.ifcdata` in the browser with it.

## License

LGPL-3.0-or-later. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled files.
