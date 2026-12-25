// This file was generated with the assistance of an AI coding tool.

// Compares .ifcdata files with IfcOpenShell itself: each attribute and relation, and the functions of util. The proof
// is schema.test.mjs. This is a second witness, for any file.
//
//   npm run build && node tests/compare.mjs [--data] <file.ifc> ...
//
// --data leaves the functions of util out. Some of them do not end on a model where a part has itself as a part.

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

const paths = process.argv.slice(2);
const onlyData = paths[0] === '--data' && paths.shift();
for (const path of paths) {
  const name = path.split(/[\\/]/).pop();
  const bytes = readFileSync(path);
  let truth, file;
  try {
    file = await ifcdata.open(await ifcdata.write(bytes));
    truth = File.open(bytes);
  } catch (error) {
    console.log(`${name}: not compared. ${error.message.slice(0, 100)}`);
    file?.destroy();
    continue;
  }
  const { ids } = file;
  const wrong = new Map();
  let asked = 0;
  const check = (what, where, its, mine) => {
    asked++;
    if (its === mine) return;
    if (!wrong.has(what)) wrong.set(what, []);
    wrong.get(what).push(`${where}: ${its.slice(0, 160)} / ${mine.slice(0, 160)}`);
  };
  const step = Math.ceil(ids.length / 40000); // enough of a large model
  for (const id of ids.filter((_, i) => i % step === 0)) {
    const [its, mine] = [truth.byId(id), file.byId(id)];
    check('class', `#${id}`, its.isA(true), mine.isA(true));
    check('names', `#${id}`, said(its.attributes()), said(mine.attributes()));
    for (const attribute of its.attributes()) check(`${its.isA()}.${attribute}`, `#${id}`, attempt(one => one[attribute], its), attempt(one => one[attribute], mine));
    for (const inverse of its.inverseAttributes()) check(`${its.isA()}.${inverse}`, `#${id}`, said(its[inverse]), said(mine[inverse]));
    const all = { allowDuplicate: true, withAttributeIndices: true };
    check('getInverse', `#${id}`, ...[truth, file].map(one => `[${one.getInverse(one.byId(id), all).map(([from, at]) => `${from.id()}:${at}`)}]`));
  }
  for (const ifcClass of ['IfcRoot', 'IfcProduct', 'IfcRelationship', 'IfcPropertySet', 'IfcTypeObject', 'IfcMaterial']) check('byType', ifcClass, said(truth.byType(ifcClass)), said(file.byType(ifcClass)));
  if (!onlyData) for (const [what, ask] of Object.entries(OF_FILE)) check(what, 'the file', attempt(ask, truth), attempt(ask, file));
  const some = onlyData ? [] : file.byType('IfcObjectDefinition');
  for (let i = 0; i < some.length; i += Math.ceil(some.length / 1000)) for (const [what, ask] of Object.entries(OF_ELEMENT)) check(what, `#${some[i].id()}`, attempt(ask, truth.byId(some[i].id())), attempt(ask, some[i]));
  console.log(`${name}: ${asked} answers, ${[...wrong.values()].reduce((sum, { length }) => sum + length, 0)} differ`);
  for (const [what, all] of wrong) console.log(`    ${what}, ${all.length} times. ${all[0]}`);
  truth.destroy();
  file.destroy();
}
