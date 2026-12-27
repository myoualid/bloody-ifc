<!-- This file was generated with the assistance of an AI coding tool. -->

# @aeco-dev/bloody-ifc

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** This is its package for TypeScript and JavaScript. It is part of the HorsePower Pack, which the community makes for [IfcOpenShell](https://github.com/IfcOpenShell/IfcOpenShell), and it is not an official release. IfcOpenShell v0.9.0 does not have the `.ifcdata` format, and no PR has been opened upstream, because this is a project of its own.
>
> [What it adds](https://github.com/myoualid/bloody-ifc#readme), and the rest of the pack: [IfcOpenShell C++ Core (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/faster-horsepower#horsepower), [IfcOpenShell JS (HorsePower)](https://www.npmjs.com/package/@aeco-dev/ifcopenshell) and [IfcViewer (HorsePower)](https://github.com/myoualid/IfcOpenShell/tree/ifcviewer-horsepower#ifcviewer-horsepower).

An `.ifcdata` is an IFC file as a store on a disk. It opens at once, reads only what is asked for, and can be changed. This is the package for
TypeScript and JavaScript, in a browser and in Node. [How it works](https://myoualid.github.io/bloody-ifc/) has the format, the
process and the numbers, and there is a [page to try it](https://myoualid.github.io/bloody-ifc/demo/).

```sh
npm install @aeco-dev/bloody-ifc
```

It has no dependencies. `dist` is one module, its types, and one wasm: 269 KB together when a server compresses them. A page
or a worker can import `dist/index.js` as it is, with `ifcdata.wasm` beside it.

```js
import * as ifcdata from '@aeco-dev/bloody-ifc';

const bytes = await ifcdata.write(ifc); // or part by part: write(ifc, part => ...)
const file = await ifcdata.open(bytes);
for (const wall of file.page('IfcWall', 0, 100)) console.log(wall.id(), wall.Name, wall.IsTypedBy[0]?.RelatingType.Name);
file.destroy();
```

Both take bytes, a `Blob`, an address, or a source: something with a `size` and a `read(at, into)` that fills `into` with the
bytes from `at` on. A source is all that a disk has to be. In Node that is `readSync`, and in a worker it is the
`FileSystemSyncAccessHandle` of the browser. A `Blob` and an address work only in a worker, because only a worker can wait
for a read. The server of an address should give ranges. One that sends the whole file works too, but then all of it is in
memory.

A file has `byId`, `byGuid`, `byType`, `getInverse` and `traverse`, and an entity has `isA`, `get` and its attributes, as in
IfcOpenShell. Two are for large models: `countOf(ifcClass)` counts without a read, and `page(ifcClass, from, to)` gives a part of
the entities, where `byType()` makes an object for each one.

## Change it

```js
const wall = file.create('IfcWall', { Name: 'Garden wall' }); // or a list of its attributes
wall.Description = 'Behind the house';
file.remove(file.byId(12));

const end = file.save(); // put these bytes behind the file
```

`save()` gives only what is new, because the rest of the file stays as it is. So a program in Node appends it to the file, and a page
can put the parts together: `new Blob([bytes, end])`. `toIfc()` gives the `.ifc` with all changes. What was not changed is there
byte by byte, as it was in the first `.ifc`. `add(entity)` copies an entity of
another open file with all that it refers to, and `beginTransaction()`, `endTransaction()` and `discardTransaction()` work as in
IfcOpenShell. What the schema does not allow is an error: `IFC4.IfcWall.Name cannot be 5`.

A value with a type, such as an `IfcLabel`, comes from `create('IfcLabel', ['It'])`, and is not in the file by itself.

## With the functions of IfcOpenShell

Because the names are the same, `util` and `api` of `@aeco-dev/ifcopenshell` work on these files. Install it for that. Its wasm is
not loaded for most of `util`:

```js
import { getPsets, getType } from '@aeco-dev/ifcopenshell/util/element';

console.log(getType(wall)?.Name, getPsets(wall));
```

Some functions ask if an object is one of their own classes, and those of `api` do that often. `joinIfcOpenShell`, once, makes them
take ours:

```js
import { EntityInstance, File, init, schemaByName } from '@aeco-dev/ifcopenshell';
import { addPset, editPset } from '@aeco-dev/ifcopenshell/api/pset';

await init();
ifcdata.joinIfcOpenShell({ EntityInstance, File, schemaByName });
editPset(file, addPset(file, wall, 'Pset_WallCommon'), { properties: { IsExternal: true } });
```

For TypeScript the two are different types, so a cast is needed.

### Shapes

The iterator of IfcOpenShell needs the entities in its own memory. `part()` gives an `.ifc` with some products and only what their
shapes need, so the rest of the model stays on the disk:

```js
import { Iterator, Settings } from '@aeco-dev/ifcopenshell/geom';

const part = File.fromString(file.part([wall]));
const shapes = new Iterator(new Settings(), part, { include: [wall.id()] });
if (shapes.initialize()) do show(shapes.get()); while (shapes.next());
part.destroy();
```

The ids are those of the model. Give it many products at a time: what they share, such as a type or a style, is then there only once.

[What it does not do](https://myoualid.github.io/bloody-ifc/#limits) has the few other differences.

## License

LGPL-3.0-or-later. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled file.
