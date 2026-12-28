// This file was generated with the assistance of an AI coding tool.
// Checks the facility without a page: node bms/check.mjs, after a build of packages/js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Facility, clock } from './facility.js';

const read = name => readFileSync(new URL(name, import.meta.url));
const open = (more = {}) => Facility.open({ model: new Uint8Array(read('facility.ifcdata')), brick: read('facility.brick.ttl').toString(), classes: read('brick.classes.ttl').toString(), ...more });
const thing = (lab, name) => [...lab.things.values()].find(one => one.name === name);
const names = some => [...some].map(one => one.name);

test('the model and the graph have the same devices, linked in both directions', async () => {
  const lab = await open();
  assert.equal(lab.things.size, 49);
  for (const { guid, name, node } of lab.things.values()) {
    const links = lab.links(guid);
    assert.equal(lab.file.byGuid(guid).Name, name);
    assert.equal(links.node, node);
  }
});

test('each point has its values', async () => {
  const lab = await open();
  const ids = [...lab.things.values()].flatMap(one => one.points.map(point => point.series));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.filter(id => !lab.series.has(id)), []);
  assert.deepEqual([...lab.series.keys()].filter(id => !ids.includes(id)), []);
  for (const [id, values] of lab.series) assert.ok(values.every(Number.isFinite), id);
});

test('Brick leads from a room to the chiller, and the ports to each duct on the way', async () => {
  const lab = await open();
  const ash = lab.rooms.find(room => room.number === '1.07');
  const above = names(lab.upstream(ash.vav));
  for (const name of ['AHU-1', 'CHWP-1', 'CHWP-2', 'CH-1', 'HWP-1', 'B-1']) assert.ok(above.includes(name), name);
  const way = [...lab.way(thing(lab, 'CHWP-1'), [ash])].map(guid => lab.file.byGuid(guid).Name);
  for (const name of ['Chilled water from the pumps', 'Cooling coil', 'Supply fan', 'Supply main east, first floor', 'VAV-1.07', 'Duct in 1.07']) assert.ok(way.includes(name), name);
  for (const name of ['CH-1', 'VAV-0.02', 'Supply main west, first floor', 'Hot water main, first floor']) assert.ok(!way.includes(name), name);
});

test('one alarm for one cause, and the way out of it', async () => {
  const lab = await open();
  const at = (hour, minute = 0) => lab.alarms(hour * 60 + minute);
  const table = Array.from({ length: 13 }, (_, i) => [clock((i + 7) * 60), at(i + 7).map(one => `${one.title} (${one.rooms.length})`)]);
  console.log(table.map(([time, some]) => `${time} ${some.join(', ')}`).join('\n'));
  const [first] = at(13, 30);
  assert.equal(first.title, 'CHWP-1 stopped');
  assert.ok(first.rooms.length >= 3);
  lab.act({ at: 13 * 60 + 30, ...first.action.event });
  const [, , ...late] = at(16);
  assert.deepEqual(at(16).filter(one => one.kind === 'stopped').map(one => [one.level, one.rooms.length]), [['notice', 0]]);
  assert.ok(late.length <= 1);
});

test('work goes into the layer of the operators, and the file only gets longer', async () => {
  const lab = await open();
  const { guid } = thing(lab, 'CHWP-1');
  const before = lab.bytes.slice();
  assert.equal(lab.work(guid).length, 1);
  const save = lab.log(guid, 'New bearing', 'Ada', 820);
  assert.deepEqual(lab.bytes.subarray(0, before.length), before);
  assert.equal(lab.bytes.length, before.length + save.length);
  const again = await open({ saves: [save] });
  assert.deepEqual(again.work(guid).map(one => one.what), ['New bearing', 'The bearing makes a noise. New one ordered. Use CHWP-2 if it stops.']);
  const last = again.versions.at(-1);
  assert.deepEqual([last.who, again.file.layers.find(one => one.name === last.layer).title, last.actions[0].what], ['Ada', 'Operations', 'Log work on CHWP-1']);
  assert.equal(again.file.look([]).countOf('IfcTask'), 0); // the base model has nothing of it
  console.log('a save has', save.length, 'bytes, the file', before.length);
});
