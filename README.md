<!-- This file was generated with the assistance of an AI coding tool. -->

<h1 align="center">
  <img src="docs/logo.svg" width="88" alt=""><br>
  Bloody IFC
</h1>

[![One small house in three files. The .ifc is how it is written: 1,069 lines of text, in any order. The .ifcview is what you see: 19 shapes, in 25 places. The .ifcdata is what it knows: 1,069 objects, and all links between them.](docs/banner.webp)](https://myoualid.github.io/bloody-ifc/)

**Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** It is a project of its own.

An `.ifcdata` is an IFC file as a store on a disk. It has all that the `.ifc` has: each entity, attribute, relation and
shape. It opens at once, and reads only what is asked for, so the size of a model does not decide how much memory it takes. You can
change it and save it, and follow its relations as a graph, from one entity to the next. A shell, C, C++, Python and TypeScript all
have the same questions and changes, because they share one core.

It works without [IfcOpenShell](https://github.com/IfcOpenShell/IfcOpenShell). If you use both, `ifcopenshell.util` and
`ifcopenshell.api` work on these files, and IfcOpenShell can make shapes from a part of one.

[![An .ifc of 164 MB becomes an .ifcdata of 25 MB in 1,287 blocks. A question reads only the blocks that have the answer.](docs/overview.svg)](https://myoualid.github.io/bloody-ifc/)

**[How it works: the format, the process and the numbers](https://myoualid.github.io/bloody-ifc/)**, with a graph that shows what
is in memory and what is on the disk.
**[See it at work](https://myoualid.github.io/bloody-ifc/demo/viewer/)** with a viewer, an `.ifcview` and as little of IfcOpenShell as
possible: see 120 building sites at once, ask them, follow two years of work, change something, and write the `.ifc` again.
Or drop your own `.ifc` files on it.
**[Building Management System](https://myoualid.github.io/bloody-ifc/demo/bms/)**: a simulation of a building in use, with the IFC graph and
a [Brick](https://brickschema.org) graph.
**[Try it with your own model](https://myoualid.github.io/bloody-ifc/demo/)** in the browser. The model stays on your computer.
**[Read the white paper](https://myoualid.github.io/bloody-ifc/whitepaper/)**: how `.ifcdata` streams a model, keeps its versions and lets many people work on it, what STEP and IFC have for this today, and how `.ifcview` and USD go with it. You can try a sync in it.

## What it is for

It is for large models that you open again and again:

1. **Once**, a program makes two files from the `.ifc`: an `.ifcview` with all shapes, which IfcOpenShell makes, and an `.ifcdata`
   with all data.
2. **Each time you work**, it opens only these two, and the `.ifc` stays closed. The `.ifcview` shows the model. The `.ifcdata`
   answers all questions and keeps your changes. `ifcopenshell.util` and `ifcopenshell.api` work with it, and most of
   their functions do not need the engine of IfcOpenShell. It is needed when a shape changes.
3. **When you share it**, it writes the `.ifc` again. It is [the same file, byte by byte](https://myoualid.github.io/bloody-ifc/#back),
   with its comments and also with its errors. Only what you changed is different.

Several people, and several programs, can work on one model. There is one shared file, and each has a copy of it. A sync first brings
what others saved, and then sends yours. You are only asked if you and somebody else changed the same thing. No server is needed, and
the shared file only ever gets more, so each version of it stays there and can have a name.
[This is how](https://myoualid.github.io/bloody-ifc/#together). A [draft](https://myoualid.github.io/bloody-ifc/#draft) is yours
until you share it, and you can also make one [in a USD program](https://myoualid.github.io/bloody-ifc/#usd).

A model can also have [layers](https://myoualid.github.io/bloody-ifc/#layer) above its base. A layer has a title and an owner, and only
what was changed in it, so it says who is responsible for what, and it can be switched off and on. If two layers say something about the
same thing, the stronger one counts. A stage [in a USD program](https://myoualid.github.io/bloody-ifc/#usdlayer) has the same layers.

[This page](https://myoualid.github.io/bloody-ifc/#role) shows it as a graph, with the times.
[The stack](https://myoualid.github.io/bloody-ifc/#stack) shows each layer, from your code down to the disk.

## Use it

There is one core, in [Blood](https://github.com/anomalyco/blood), and it knows the format and the IFC schemas. It is compiled
to a command line tool, to a library with a C interface, and to WebAssembly. The packages for each language are thin: they only
give it the names and the objects that people there expect.

| For | What it is | What to get |
| --- | --- | --- |
| [a shell, or any language that can start a program](packages/c/README.md#command-line) | `ifcdata`, 1.8 MB, answers in JSON | `ifcdata-<system>.tar.gz` |
| [C, and any language that can call C](packages/c/README.md#c-and-any-other-language) | a library and `ifcdata.h`, 10 functions | the same |
| [C++17](packages/c/README.md#c) | `ifcdata.hpp` on top of that | the same |
| [Python 3.9 and later](packages/python/README.md) | `ifcdata`, with the names of IfcOpenShell | `bloody_ifc-*.whl` |
| [TypeScript and JavaScript](packages/js/README.md), in a browser and in Node | `@aeco-dev/bloody-ifc`, in WebAssembly | npm |

The files are in the [releases](https://github.com/myoualid/bloody-ifc/releases), for Windows and Linux on x86-64, and for Linux
and macOS on arm64.

```python
import ifcdata

ifcdata.pack("house.ifc", "house.ifcdata")
with ifcdata.open("house.ifcdata") as file:
    for wall in file.by_type("IfcWall"):
        print(wall.id(), wall.Name, wall.IsTypedBy)
    file.create_entity("IfcWall", Name="Garden wall")
    file.save()
```

The packages for Python and TypeScript have the names of IfcOpenShell, so `ifcopenshell.util` and `ifcopenshell.api` work on these
files. [With IfcOpenShell](https://myoualid.github.io/bloody-ifc/#ifcopenshell) says how, and how its iterator gets only what the
shapes of some products need.

The largest model that we measured has 164 MB and 766,998 entities:

| | `.ifcdata` | `.ifc` in IfcOpenShell (wasm) |
| --- | --- | --- |
| Size on the disk | 25 MB | 164 MB |
| Read to open it | 25 KB in 3 reads, 2 ms | all of it, 2.9 s |
| Memory of the module after that | 1.9 MB | 687 MB |

These are early versions, and the format can still change: keep the `.ifc` of each `.ifcdata`.

## Build it

| | |
| --- | --- |
| `schema/` | the IFC schemas as tables. `schema.py` makes them with IfcOpenShell, and `pack.mjs` puts them in the code |
| `src/store/` | the format, the schemas, and all questions and changes, in Blood. It knows no disk |
| `src/native/` | the disk of a computer, with the program and the library |
| `src/wasm/` | the WebAssembly module, where the page or Node is the disk |
| `packages/c/`, `packages/python/`, `packages/js/` | the package for each language |
| `docs/` | the page that explains it |
| `index.html` | the page to try it: it opens `viewer/` with your own models only |
| `bms/` | the Building Management System: a simulation of a building in use, with the IFC graph and a Brick graph. [Its README](bms/README.md) says how it is made |
| `whitepaper/` | the white paper, and the small house that it measures |
| `viewer/` | the example with the viewer, its 121 models, and the parts of IfcOpenShell that it needs |

It takes Blood 0.0.23, Node, and clang:

```sh
export BLOOD=path/to/blood
node build.mjs test native                                  # the tests of src/, and the program and the library in out/
node --test tests/native.test.mjs                           # needs clang++ and python
pip wheel packages/python --no-deps -w out                  # the package for Python
LLVM_BIN=path/to/emsdk/upstream/bin node build.mjs wasm     # packages/js/src/ifcdata.wasm, with the clang of emsdk 4.0.9
cd packages/js && npm install && npm test                   # the package for npm
npm start                                                   # the page to try it, on http://localhost:8431
```

A change of a schema is `python schema/schema.py schema` and then `node schema/pack.mjs`.

On GitHub, `.github/workflows/build.yml` does all of this on each system for each push to `main` that changes more than the pages.
Start it by hand with `publish` on, and it puts the version of `packages/js/package.json` on npm and makes a
release with the other files. `.github/workflows/pages.yml` puts the pages on GitHub Pages when one of them changes, and you can also
start it by hand.

`packages/js/tests/compare.mjs` compares any `.ifc` with what IfcOpenShell says, also after changes by chance.

## License

LGPL-3.0-or-later, as that of IfcOpenShell. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled files.
