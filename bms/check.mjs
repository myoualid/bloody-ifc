// This file was generated with the assistance of an AI coding tool.
// Checks the facility without a page: node bms/check.mjs, after a build of packages/js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Facility, VISIT, clock, idOf } from './facility.js';

const read = name => readFileSync(new URL(name, import.meta.url));
const open = (more = {}) => Facility.open({ model: new Uint8Array(read('facility.ifcdata')), brick: read('facility.brick.ttl').toString(), classes: read('brick.classes.ttl').toString(), ...more });
const thing = (lab, name) => [...lab.things.values()].find(one => one.name === name);
const names = some => [...some].map(one => one.name);

test('the model and the graph have the same devices, linked in both directions', async () => {
  const lab = await open();
  assert.equal(lab.things.size, 55);
  for (const { guid, name, node } of lab.things.values()) {
    const entity = lab.file.byGuid(guid);
    const [link] = entity.HasAssociations.filter(rel => rel.isA('IfcRelAssociatesLibrary')).map(rel => rel.RelatingLibrary.Identification);
    assert.equal(entity.Name, name);
    assert.equal(link.split('#')[1], node);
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

test('each air terminal is in the storey that it belongs to, so it goes up with it when the building opens', async () => {
  const lab = await open();
  const { levels, level } = lab.parts();
  const height = one => { let z = 0; for (let place = one.ObjectPlacement; place; place = place.PlacementRelTo) z += place.RelativePlacement.Location.Coordinates[2]; return z; };
  const terminals = lab.file.byType('IfcAirTerminal');
  assert.ok(terminals.length > 20);
  for (const one of terminals) assert.equal(levels.findLastIndex(({ z }) => z <= height(one)), level.get(one.GlobalId), `${one.Name} is ${height(one).toFixed(2)} m high`);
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

test('pipes and ducts are straight pieces and fittings, and each one meets the next at its ports', async () => {
  const { file } = await open();
  const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
  const place = one => { // its three directions and its origin in the building
    const { Location, Axis, RefDirection } = one.RelativePlacement;
    const [z, x] = [Axis?.DirectionRatios ?? [0, 0, 1], RefDirection?.DirectionRatios ?? [1, 0, 0]];
    const own = [x, cross(z, x), z, Location.Coordinates];
    if (!one.PlacementRelTo) return own;
    const above = place(one.PlacementRelTo);
    return own.map((v, n) => [0, 1, 2].map(i => v[0] * above[0][i] + v[1] * above[1][i] + v[2] * above[2][i] + (n === 3 ? above[3][i] : 0)));
  };
  const ports = one => one.IsNestedBy.flatMap(rel => rel.RelatedObjects).filter(port => port.isA('IfcDistributionPort'));
  const straight = ['IfcPipeSegment', 'IfcDuctSegment'].flatMap(name => file.byType(name));
  const fittings = ['IfcPipeFitting', 'IfcDuctFitting'].flatMap(name => file.byType(name));
  assert.ok(straight.length > 200 && fittings.length > 150);
  for (const one of straight) assert.equal(ports(one).length, 2, one.Name);
  const theirs = new Set([...straight, ...fittings].flatMap(ports).map(port => port.GlobalId));
  const joints = file.byType('IfcRelConnectsPorts').map(rel => [rel.RelatingPort, rel.RelatedPort]).filter(ends => ends.some(port => theirs.has(port.GlobalId)));
  assert.ok(joints.length > 500);
  for (const [a, b] of joints) {
    const [one, other] = [place(a.ObjectPlacement), place(b.ObjectPlacement)];
    one.forEach((v, n) => v.forEach((value, i) => assert.ok(Math.abs(value - other[n][i]) < 1e-5, `${a.Name} and ${b.Name} do not meet`)));
  }
});

test('each value and command goes through a cable to an automation panel, and from there to the computer', async () => {
  const lab = await open();
  assert.equal(lab.desk.name, 'BMS-1');
  const panels = [...lab.things.values()].filter(one => one.controls.length);
  assert.deepEqual(names(panels).sort(), ['AP-1', 'AP-2', 'AP-3']);
  for (const one of lab.things.values()) if (one.points.length && !(one.whole && lab.isA(one.whole, 'Chiller'))) {
    assert.ok(one.panel, `${one.name} has no panel`);
    const way = lab.signal(one.guid);
    assert.equal(way[0], one.guid);
    assert.equal(way.at(-1), lab.desk.guid, one.name);
    assert.deepEqual(way.filter(guid => lab.byGuid.has(guid)).map(guid => lab.byGuid.get(guid)), [one, one.panel, lab.desk]);
    assert.ok(way.some(guid => lab.file.byGuid(guid).PredefinedType === 'CABLETRAYSEGMENT'), one.name);
  }
  for (const map of [lab.to, lab.back]) for (const guid of map.keys()) assert.ok(!lab.file.byGuid(guid).isA('IfcCableCarrierSegment')); // a cable feeds nothing
  for (const one of panels) assert.deepEqual([one.feeds, one.fedBy], [[], []]);
});

test('the forecast of an action is what happens after it', async () => {
  const lab = await open(), at = 13 * 60 + 10;
  const [alarm] = lab.alarms(at);
  const rooms = lab.served.filter(room => lab.gap(room, at) > 1.5);
  const next = lab.forecast([{ at, ...alarm.action.event }], rooms, at);
  assert.ok(next.without.count > next.with.count, `${next.with.count} rooms with it, ${next.without.count} without`);
  lab.act({ at, ...alarm.action.event });
  for (const [room, back] of next.back) if (back !== null) assert.ok(lab.gap(room, back) <= 1.5 && (back === at || lab.gap(room, back - 1) > 1.5 || lab.gap(room, back + 9) <= 1.5), room.name);
  console.log('back:', [...next.back].map(([room, back]) => `${room.name} ${back && clock(back)}`).join(', '), '| most with it', next.with.count, 'without', next.without.count, 'at', clock(next.without.at));
});

test('a technician repairs a device after a while, and the day knows both', async () => {
  const lab = await open(), at = 13 * 60 + 10;
  const vav = thing(lab, 'VAV-1.07');
  const stuck = minute => lab.alarms(minute).find(one => one.thing === vav);
  assert.equal(stuck(at).visit, undefined);
  lab.act({ at: at + VISIT, sent: at, who: 'Ada', what: 'repair', id: idOf(vav) });
  assert.equal(stuck(at + 1).visit.at, at + VISIT);
  assert.equal(stuck(at + VISIT + 20), undefined);
  const said = lab.history(at + VISIT + 20).filter(one => one.thing === vav).map(one => one.what);
  assert.deepEqual(said, ['Damper of VAV-1.07 moves again', 'Technician sent to VAV-1.07', 'Damper of VAV-1.07 is stuck']);
});

test('the power of the parts is the power of the building', async () => {
  const lab = await open();
  for (const minute of [180, 540, 790, 1100]) {
    const { grid, solar, used, uses } = lab.power(minute);
    assert.ok(Math.abs(grid + solar - used) < 1e-6 && Math.abs(uses.reduce((sum, one) => sum + one.value, 0) - used) < 0.01, clock(minute));
    assert.ok(uses.at(-1).value > 1, `${clock(minute)}: ${uses.at(-1).value}`);
  }
  const { bought, peak, peakAt } = lab.energy(1439);
  console.log(`${Math.round(bought)} kWh, at most ${peak.toFixed(1)} kW at ${clock(peakAt)}`);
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

test('a pump that stopped later is not the cause of a room that was warm before', async () => {
  const lab = await open();
  const [start] = lab.alarms(13 * 60 + 30);
  lab.act({ at: 13 * 60 + 30, ...start.action.event });
  const ash = lab.rooms.find(room => room.number === '1.07');
  const causes = () => lab.alarms(15 * 60 + 30).filter(one => one.thing === ash || one.rooms.includes(ash)).map(one => one.title);
  assert.deepEqual(causes(), ['Damper of VAV-1.07 is stuck']);
  lab.act({ at: 15 * 60, what: 'repair', id: 'vav-1.07' });
  assert.deepEqual(causes(), ['Meeting room Ash is too warm']);
  const [moving] = lab.alarms(15 * 60 + 1).filter(one => one.kind === 'stuck'); // the damper needs some minutes, and nobody has to go there again
  assert.deepEqual([moving.title, moving.level, moving.repair], ['Damper of VAV-1.07 moves again', 'notice', false]);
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
