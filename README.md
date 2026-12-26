<!-- This file was generated with the assistance of an AI coding tool. -->

# bloody-ifc

[![One small house in three files. The .ifc is how it is written: 1,069 lines of text, in any order. The .ifcview is what you see: 19 shapes, in 25 places. The .ifcdata is what it knows: 1,069 objects, and all links between them.](docs/banner.webp)](https://myoualid.github.io/bloody-ifc/)

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** It is part of the HorsePower Pack, together with [IfcOpenShell C++ Core (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/faster-horsepower#horsepower), [IfcOpenShell JS (HorsePower)](https://www.npmjs.com/package/@aeco-dev/ifcopenshell) and [IfcViewer (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/ifcviewer-horsepower#ifcviewer-horsepower). The pack is made by the community for [IfcOpenShell](https://github.com/IfcOpenShell/IfcOpenShell), and it is not an official release.
>
> IfcOpenShell v0.9.0 has nothing of what is here. It adds:
>
> - the `.ifcdata` format, a store on the disk that opens at once and reads only what is asked for;
> - one core with the same questions and changes for a shell, C, C++, Python and TypeScript;
> - the relations of a model as a graph, to follow from one entity to the next;
> - files that `ifcopenshell.util` and `ifcopenshell.api` can work on.
>
> It is a project of its own, so no PR has been opened upstream.

An `.ifcdata` is an IFC file as a store on a disk. It has all that the `.ifc` has: each entity, attribute, relation and
shape. It opens at once, and reads only what is asked for, so the size of a model does not decide how much memory it takes. You can
change it and save it, and IfcOpenShell can make shapes from a part of it.

[![An .ifc of 164 MB becomes an .ifcdata of 25 MB in 1,287 blocks. A question reads only the blocks that have the answer.](docs/overview.svg)](https://myoualid.github.io/bloody-ifc/)

**[How it works: the format, the process and the numbers](https://myoualid.github.io/bloody-ifc/)**, with a graph that shows what
is in memory and what is on the disk.
**[See it at work](https://myoualid.github.io/bloody-ifc/demo/viewer/)** with a viewer, an `.ifcview` and as little of IfcOpenShell as
possible: see 120 building sites at once, ask them, follow two years of work, change something, and write the `.ifc` again.
Or drop your own `.ifc` files on it.
**[Try it with your own model](https://myoualid.github.io/bloody-ifc/demo/)** in the browser. The model stays on your computer.
**[Read the white paper](https://myoualid.github.io/bloody-ifc/whitepaper/)**: what IFC really is, and how `.ifcdata`, `.ifcview` and USD can share the work.

## What it is for

It is for large models that you open again and again:

1. **Once**, a program makes two files from the `.ifc`: an `.ifcview` with all shapes, which IfcOpenShell makes, and an `.ifcdata`
   with all data.
2. **Each time you work**, it opens only these two, and the `.ifc` stays closed. The `.ifcview` shows the model. The `.ifcdata`
   answers all questions and keeps your changes. `ifcopenshell.util` and `ifcopenshell.api` work with it, and most of
   their functions do not need the engine of IfcOpenShell. It is needed when a shape changes.
3. **When you share it**, it writes the `.ifc` again. It is [the same file, byte by byte](https://myoualid.github.io/bloody-ifc/#back),
   with its comments and also with its errors. Only what you changed is different.

[This page](https://myoualid.github.io/bloody-ifc/#role) shows it as a graph, with the times.
[The stack](https://myoualid.github.io/bloody-ifc/#stack) shows each layer, from your code down to the disk.

## Use it

There is one core, in [Blood](https://github.com/anomalyco/blood), and it knows the format and the IFC schemas. It is compiled
to a command line tool, to a library with a C interface, and to WebAssembly. The packages for each language are thin: they only
give it the names and the objects that people there expect.

| For | What it is | What to get |
| --- | --- | --- |
| [a shell, or any language that can start a program](packages/c/README.md#command-line) | `ifcdata`, 1.2 MB, answers in JSON | `ifcdata-<system>.tar.gz` |
| [C, and any language that can call C](packages/c/README.md#c-and-any-other-language) | a library and `ifcdata.h`, 9 functions | the same |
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
| `index.html` | the page to try it |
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

On GitHub, `.github/workflows/build.yml` does all of this on each system for each push to `main`, and puts the pages on
GitHub Pages. Start it by hand with `publish` on, and it puts the version of `packages/js/package.json` on npm and makes a
release with the other files.

`packages/js/tests/compare.mjs` compares any `.ifc` with what IfcOpenShell says, also after changes by chance.

## License

LGPL-3.0-or-later, as that of IfcOpenShell. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled files.
