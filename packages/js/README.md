<!-- This file was generated with the assistance of an AI coding tool. -->

# @aeco-dev/bloody-ifc

> **Bloody IFC is the `.ifcdata` format, with the tools and workflows around it.** This is its package for TypeScript and JavaScript. [The project](https://github.com/myoualid/bloody-ifc#readme) has the rest.

An `.ifcdata` is an IFC file as a store on a disk. It opens at once, reads only what is asked for, and can be changed. This is the package for
TypeScript and JavaScript, in a browser and in Node. [How it works](https://myoualid.github.io/bloody-ifc/) has the format, the
process and the numbers, and there is a [page to try it](https://myoualid.github.io/bloody-ifc/demo/).

```sh
npm install @aeco-dev/bloody-ifc
```

It has no dependencies. `dist` is one module, its types, and one wasm: 500 KB together when a server compresses them. A page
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

const end = file.save({ who: 'Ann' }); // put these bytes behind the file
```

`save()` gives only what is new since the last one, because the rest of the file stays as it is. So a program in Node appends it to
the file, and a page can put the parts together: `new Blob([bytes, end])`. The next save belongs behind this one, so keep them all. `toIfc()` gives the `.ifc` with all changes. What was not changed is there
byte by byte, as it was in the first `.ifc`. `add(entity)` copies an entity of
another open file with all that it refers to, and `beginTransaction()`, `endTransaction()` and `discardTransaction()` work as in
IfcOpenShell. What the schema does not allow is an error: `IFC4.IfcWall.Name cannot be 5`.

The file keeps its history. `versions` has each save: who it is of, when it was, what was done, and the `size` of the file with it.
The first bytes of the file, as many as that, are this version of it, so `open()` opens them too. `restore(id)` brings an entity
back that was taken away, with all that referred to it. `beginTransaction('Move the wall', [wall])` gives what follows a name. If
your program could not write the bytes of `save()`, it calls `unsave()`, and the next save has them again.
`nameVersion('Tender')` gives the last version a name, `at('Tender')` opens it, and `goBackTo('Tender')` makes everything as it was
then. That is one more save, so nothing is lost.

## With other people

There is one shared file, and each person has a copy of it. `sync()` brings both together. What others saved comes first, and then
yours goes on top of it:

```js
let done = await file.sync(shared, { who: 'Ann' });
if (done.conflicts.length) done = await file.sync(shared, { who: 'Ann', keep: { 12: 'mine' }, rest: 'theirs' });
// put done.append behind the shared file. Your copy is that file then, and done.own behind it
```

Only if you and somebody else changed the same thing there are `conflicts`: the `id` of it, what each did, and `who` that was. Then
nothing is changed until you say what stays. Only ever add to the shared file, and in one write. If somebody else was faster, what you
added does nothing there, and the next sync gives it again. So sync until it has nothing to `append`.

A draft is changes that are in the file, but not part of the model yet. `putAside('Wider terrace')` makes one of all that is new since
the last save, `drafts` has them, `at(draft)` opens the model with it, and `take(draft)` makes it part of the model. Nobody else gets
it until you share it, with `{ shared: true }`. The version that has it still says who made it: `versions.at(-1).drafts`.

A value with a type, such as an `IfcLabel`, comes from `create('IfcLabel', ['It'])`, and is not in the file by itself.

## With layers

A layer says who is responsible for what. It is above the base model, and has only what was changed in it. The fire consultant has one
with the fire ratings, for example:

```js
const wall = file.byType('IfcWall')[0];
const properties = wall.IsDefinedBy[0].RelatingPropertyDefinition;
const rating = properties.HasProperties.find(one => one.Name === 'FireRating');

file.addLayer('Structure', { owner: 'Ben' });
file.addLayer('Fire', { owner: 'Cleo' }); // above all others, so it is the strongest
file.layer = 'Fire'; // what is changed from here on is of this layer
rating.NominalValue = file.create('IfcLabel', ['REI 120']);
const end = file.save({ who: 'Cleo' });
file.layer = null; // the base again

file.changeLayer('Fire', { on: false }); // the model without it
file.changeLayer('Fire', { on: true }); // and exactly as it was
```

The model is what the base says, with what each layer that is on says above it. If two of them say something about the same thing, the
stronger one counts, and nobody is asked. Nothing is lost: `covered` has what the model does not show. If one of these is `newer`, the
owner of the stronger layer had not seen it yet, and should look at it:

```js
for (const { newer, who, type, id, attribute, value, shown } of file.covered) if (newer) console.log(who, type, id, attribute, value, shown);
```

If you change something in a layer, and a stronger one already says something about it, the model has your value until you save. Then the
stronger one counts, and yours is in `covered`.

`layers` has them all, the weakest first. `changeLayer()` also gives a layer another title, owner or place: `{ above: 'Structure' }` is
directly above that one, and `{ above: '' }` is directly above the base. `dropLayer('Fire')` takes a layer out. `says('Fire')` lists all
that a layer says, and `forget('Fire', wall, 'Name')` takes a part of that back. `look(['Structure'])` opens the model with only these
layers, and `look([])` is the base.

A layer says something when a value changes. If the fire consultant checked a rating and it is right, `confirm()` says that, and then a
weaker layer does not change it any more:

```js
file.confirm(properties, 'HasProperties', { member: rating }); // one property of a property set
```

Everybody gets the layers and their switches with a sync. It asks only if two people changed the same thing in the same layer. A version
also has the layers of then, so `at('Tender')` gives the model that you had, whatever was switched since. `goBackTo('Tender')` makes them
all as they were then, and `goBackTo('Tender', { layer: true })` only what the current layer says.

A program with version 0.0.5 of this package shows the right model too, but it does not know the layers: what it saves is of the base, and
if it syncs, also what was not sent yet.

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
