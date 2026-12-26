// This file was generated with the assistance of an AI coding tool.

// Compares .ifcdata files with IfcOpenShell itself: each attribute and relation, and the functions of util. The proof
// is schema.test.mjs. This is a second witness, for any file.
//
//   npm run build && node tests/compare.mjs [--data | --change] <file.ifc> ...
//
// --data leaves the functions of util out. Some of them do not end on a model where a part has itself as a part.
// --change makes the same random changes in both first: it creates and removes entities, and gives attributes other values.
// Then it saves the .ifcdata and opens it again. And IfcOpenShell opens the .ifc of it, which has to be the same too. This is
// also without the functions of util, because a part can have itself as a part after that.

import { readFileSync } from 'node:fs';
import { EntityInstance, File, init } from '@aeco-dev/ifcopenshell';
import * as classification from '@aeco-dev/ifcopenshell/util/classification';
import * as element from '@aeco-dev/ifcopenshell/util/element';
import * as geolocation from '@aeco-dev/ifcopenshell/util/geolocation';
import * as representation from '@aeco-dev/ifcopenshell/util/representation';
import * as system from '@aeco-dev/ifcopenshell/util/system';
import * as unit from '@aeco-dev/ifcopenshell/util/unit';
import * as ifcdata from '../dist/index.js';

const OF_FILE = {
  scale: file => unit.calculateUnitScale(file),
  unit: file => unit.getProjectUnit(file, 'LENGTHUNIT'),
  north: file => geolocation.getTrueNorth(file),
  map: file => geolocation.getHelmertTransformationParameters(file),
  zero: file => geolocation.getWcs(file),
};
const OF_ELEMENT = {
  getPsets: one => element.getPsets(one),
  'getPsets of its own': one => element.getPsets(one, { shouldInherit: false, verbose: true }),
  'getPsets of quantities': one => element.getPsets(one, { qtosOnly: true }),
  'getMaterial without usage': one => element.getMaterial(one, { shouldSkipUsage: true }),
  getLayers: one => new Set(element.getLayers(one.file(), one)),
  getReferences: one => classification.getReferences(one),
  getElementSystems: one => system.getElementSystems(one),
  getPorts: one => system.getPorts(one),
  getRepresentation: one => representation.getRepresentation(one, 'Model', 'Body'),
};
for (const name of ['getPredefinedType', 'getType', 'getMaterial', 'getMaterials', 'getStyles', 'getContainer', 'getAggregate', 'getParent', 'getFilledVoid', 'getVoidedElement', 'getNest', 'getGroups', 'getDecomposition', 'getParts']) OF_ELEMENT[name] = one => element[name](one);

const runtime = await init();
for (const schema of ['ifc2x3', 'ifc4', 'ifc4x3_add2']) await runtime.loadPlugin('schema', schema);

const said = value => {
  if (value instanceof EntityInstance || value instanceof ifcdata.Entity) return value.id() ? `#${value.id()}` : `${value.isA()}(${said(value.get(0))})`;
  if (value instanceof Map) return `{${[...value].map(([key, one]) => `${said(key)}=${said(one)}`).sort()}}`;
  if (value instanceof Set) return said([...value]);
  if (Array.isArray(value) || ArrayBuffer.isView(value)) return `[${Array.from(value, said)}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${key}=${said(value[key])}`)}}`;
  return `${typeof value}:${value}`;
};
const attempt = (ask, of) => {
  try {
    return said(ask(of));
  } catch {
    return 'an error';
  }
};

/** The value of one file for the other. */
const valueFor = (file, value) => (Array.isArray(value) ? value.map(one => valueFor(file, one)) : typeof value?.isA !== 'function' ? value : value.id() ? file.byId(value.id()) : file.create(value.isA(), [value.wrappedValue]));

/** Makes the same changes in both, and gives how many that are. */
function change(truth, file) {
  let seed = 1;
  const pick = count => (seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) % count;
  const { ids } = file;
  let done = 0;
  for (let turn = 0; turn < 1500; turn++) {
    const at = pick(ids.length);
    const one = file.byId(ids[at]);
    const what = pick(8);
    let doIt;
    if (what === 0) {
      ids.splice(at, 1);
      doIt = in_ => in_.remove(in_.byId(one.id()));
    } else if (what === 1) {
      const values = one.entries().map(([, value]) => value);
      doIt = in_ => in_.create(one.isA(), values.map(value => valueFor(in_, value))).id();
    } else {
      // what another entity of the class has there, so it is something that a file has
      const all = file.byTypeExclSubtypes(one.isA());
      const attribute = pick(one.attributes().length);
      if (one.attributeType(attribute) === 'DERIVED') continue;
      const value = all[pick(all.length)].get(attribute);
      doIt = in_ => { in_.byId(one.id())[one.attributeName(attribute)] = valueFor(in_, value); };
    }
    // IfcOpenShell comes first, because the other one has the entities that the change is about
    const [its, mine] = [doIt(truth), doIt(file)];
    if (its !== mine) throw new Error(`${its} is not ${mine}`);
    if (what === 1) ids.push(mine);
    done++;
  }
  return done;
}

const paths = process.argv.slice(2);
const options = new Set();
while (paths[0]?.startsWith('--')) options.add(paths.shift());
const onlyData = options.size > 0;
for (const path of paths) {
  const name = path.split(/[\\/]/).pop();
  const bytes = readFileSync(path);
  let truth, file, changes = 0;
  try {
    const packed = await ifcdata.write(bytes);
    file = await ifcdata.open(packed);
    truth = File.open(bytes);
    if (options.has('--change')) {
      changes = change(truth, file);
      const end = file.save();
      file.destroy();
      file = await ifcdata.open(await new Blob([packed, end]).arrayBuffer());
    }
  } catch (error) {
    console.log(`${name}: not compared. ${error.message.slice(0, 100)}`);
    file?.destroy();
    continue;
  }
  const { ids } = file;
  const wrong = new Map();
  const truths = changes ? [truth, File.open(file.toIfc())] : [truth];
  // IfcOpenShell has no order for what refers to an entity after a change
  const inOrder = all => (changes ? all.sort() : all);
  let asked = 0;
  const check = (what, where, its, mine) => {
    asked++;
    if (its === mine) return;
    if (!wrong.has(what)) wrong.set(what, []);
    wrong.get(what).push(`${where}: ${its.slice(0, 160)} / ${mine.slice(0, 160)}`);
  };
  for (const truth of truths) {
    check('ids', 'the file', said(truth.ids.sort((a, b) => a - b)), said(ids));
    const step = Math.ceil(ids.length / 40000); // enough of a large model
    for (const id of ids.filter((_, i) => i % step === 0)) {
      const [its, mine] = [truth.byId(id), file.byId(id)];
      check('class', `#${id}`, its.isA(true), mine.isA(true));
      check('names', `#${id}`, said(its.attributes()), said(mine.attributes()));
      for (const attribute of its.attributes()) check(`${its.isA()}.${attribute}`, `#${id}`, attempt(one => one[attribute], its), attempt(one => one[attribute], mine));
      for (const inverse of its.inverseAttributes()) check(`${its.isA()}.${inverse}`, `#${id}`, ...[its, mine].map(one => String(inOrder(one[inverse].map(said)))));
      const all = { allowDuplicate: true, withAttributeIndices: true };
      check('getInverse', `#${id}`, ...[truth, file].map(one => String(inOrder(one.getInverse(one.byId(id), all).map(([from, at]) => `${from.id()}:${at}`)))));
    }
    for (const ifcClass of ['IfcRoot', 'IfcProduct', 'IfcRelationship', 'IfcPropertySet', 'IfcTypeObject', 'IfcMaterial']) check('byType', ifcClass, said(truth.byType(ifcClass)), said(file.byType(ifcClass)));
    if (!onlyData) for (const [what, ask] of Object.entries(OF_FILE)) check(what, 'the file', attempt(ask, truth), attempt(ask, file));
    const some = onlyData ? [] : file.byType('IfcObjectDefinition');
    for (let i = 0; i < some.length; i += Math.ceil(some.length / 1000)) for (const [what, ask] of Object.entries(OF_ELEMENT)) check(what, `#${some[i].id()}`, attempt(ask, truth.byId(some[i].id())), attempt(ask, some[i]));
  }
  console.log(`${name}: ${changes ? `${changes} changes, ` : ''}${asked} answers, ${[...wrong.values()].reduce((sum, { length }) => sum + length, 0)} differ`);
  for (const [what, all] of wrong) console.log(`    ${what}, ${all.length} times. ${all[0]}`);
  for (const truth of truths) truth.destroy();
  file.destroy();
}
