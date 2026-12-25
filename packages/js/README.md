<!-- This file was generated with the assistance of an AI coding tool. -->

# @aeco-dev/bloody-ifc

An `.ifcdata` is an IFC file as a store on a disk. It opens at once, and reads only what is asked for. This is the package for
TypeScript and JavaScript, in a browser and in Node. [How it works](https://myoualid.github.io/bloody-ifc/) has the format, the
process and the numbers, and there is a [page to try it](https://myoualid.github.io/bloody-ifc/demo/).

```sh
npm install @aeco-dev/bloody-ifc
```

It has no dependencies. `dist` is one module, its types, and one wasm: 206 KB together when a server compresses them. A page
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
for a read. The server of an address has to give ranges.

A file has `byId`, `byGuid`, `byType`, `getInverse` and `traverse`, and an entity has `isA`, `get` and its attributes, as in
IfcOpenShell. Two are for large models: `countOf(ifcClass)` counts without a read, and `page(ifcClass, from, to)` gives a part of
the entities, where `byType()` makes an object for each one.

## With the functions of IfcOpenShell

Because the names are the same, `ifcopenshell.util` works on these files. Install `@aeco-dev/ifcopenshell` for that. Its wasm is
not loaded:

```js
import { getPsets, getType } from '@aeco-dev/ifcopenshell/util/element';

console.log(getType(wall)?.Name, getPsets(wall));
```

- Some functions ask for the class of an object, such as `getElementValue` and `isRepresentationOfContext`, and give a wrong
  answer for ours. This line, once, with `EntityInstance` of `@aeco-dev/ifcopenshell/core`, makes ours one of theirs:
  `Object.setPrototypeOf(ifcdata.Entity.prototype, EntityInstance.prototype)`
- Functions that change a file or ask for the `declaration()` of an entity do not work. `getPropertyUnit` does that for a quantity.
- For TypeScript the two are different types, so a cast is needed.

[What it does not do](https://myoualid.github.io/bloody-ifc/#limits) has the few other differences.

## License

LGPL-3.0-or-later. `THIRD-PARTY-NOTICES.md` has the licenses of what else is in the compiled file.
