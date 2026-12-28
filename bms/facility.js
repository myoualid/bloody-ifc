// This file was generated with the assistance of an AI coding tool.

/**
 * The building as the page needs it, from three sources that stay apart: the `.ifcdata` says what was built, the Brick graph says what
 * each device does, and the time series have the values. The GlobalId links the first two, and the id of a series the last two.
 */

import * as ifcdata from '../packages/js/dist/index.js';
import { Graph } from './brick.js';
import { MINUTES, simulate } from './simulation.js';

export { MINUTES };
export const DAY = '2026-07-14'; // the invented day of the values
const LAYER = 'Operations';
const POINT_LINK = 'ref:hasExternalReference';
const UNITS = { DEG_C: ['°C', 1], PERCENT: ['%', 0], 'M3-PER-HR': ['m³/h', 0], 'L-PER-SEC': ['l/s', 2], KiloW: ['kW', 1], PPM: ['ppm', 0], PA: ['Pa', 0], 'W-PER-M2': ['W/m²', 0], NUM: ['', 0] };

/** "Chilled water pump" of `brick:Chilled_Water_Pump`. */
const LONG = { 'brick:AHU': 'Air handling unit', 'brick:CRAC': 'Computer room air conditioner' };
export const named = kind => { const words = LONG[kind] ?? kind.replace(/^\w+:/, '').replaceAll('_', ' ').replace(/(?<=[a-z])(?=[A-Z])/g, ' '); return words === words.toUpperCase() ? words : words[0] + words.slice(1).toLowerCase().replace('co2', 'CO₂'); };
export const clock = minute => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`;
const join = (...parts) => { const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) { all.set(part, at); at += part.length; } return all; };
const plain = value => value?.wrappedValue ?? value;

/** A new GlobalId: 128 bits by chance, in the 64 letters of IFC. */
function newGuid() {
  const letters = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  let bits = crypto.getRandomValues(new Uint8Array(16)).reduce((sum, byte) => sum * 256n + BigInt(byte), 0n);
  return Array.from({ length: 22 }, () => { const letter = letters[Number(bits % 64n)]; bits /= 64n; return letter; }).reverse().join('');
}

/** The place of a product in the building, as the columns of a matrix. */
function placeOf(placement) {
  const { Location, Axis, RefDirection } = placement.RelativePlacement;
  const z = Axis?.DirectionRatios ?? [0, 0, 1], x = RefDirection?.DirectionRatios ?? [1, 0, 0];
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const own = [x, y, z, Location.Coordinates];
  if (!placement.PlacementRelTo) return own;
  const above = placeOf(placement.PlacementRelTo);
  const turn = v => [0, 1, 2].map(i => above[0][i] * v[0] + above[1][i] * v[1] + above[2][i] * v[2]);
  return own.map((v, i) => (i < 3 ? turn(v) : turn(v).map((value, j) => value + above[3][j])));
}

export class Facility {
  /** `model` has the bytes of the .ifcdata, `saves` those that were put behind it, and the others are Turtle. */
  static async open({ model, brick, classes, saves = [], events = [] }) {
    const one = new Facility();
    one.graph = new Graph();
    one.graph.read(brick);
    one.statements = one.graph.size; // without the classes
    one.graph.read(classes);
    one.base = model.length;
    one.saves = saves;
    one.events = events;
    one.bytes = join(model, ...saves);
    one.reads = { count: 0, bytes: 0 };
    one.file = await ifcdata.open({ size: one.bytes.length, read: (at, into) => {
      into.set(one.bytes.subarray(at, at + into.length));
      one.reads.count++;
      one.reads.bytes += into.length;
    } });
    one.#things();
    one.#rooms();
    one.#pipes();
    one.run();
    return one;
  }

  /** What a question read of the .ifcdata. */
  cost(question) {
    const { count, bytes } = this.reads;
    const answer = question();
    return { answer, count: this.reads.count - count, bytes: this.reads.bytes - bytes };
  }

  // ---- What each device does, from Brick ----

  #things() {
    const { graph } = this;
    const link = (node, predicate) => graph.all(node, POINT_LINK).map(one => graph.one(one, predicate)).find(Boolean);
    this.things = new Map(graph.every('brick:Equipment').map(node => [node, { node, guid: link(node, 'ref:ifcGlobalID'), name: link(node, 'ref:ifcName'), kind: graph.kind(node) }]));
    for (const thing of this.things.values()) {
      const { node } = thing;
      thing.points = graph.all(node, 'brick:hasPoint').map(point => ({
        node: point, kind: graph.kind(point), label: graph.one(point, 'rdfs:label'), unit: graph.one(point, 'brick:hasUnit')?.slice(5), series: link(point, 'ref:hasTimeseriesId'),
      }));
      const some = nodes => nodes.map(other => this.things.get(other)).filter(Boolean);
      thing.whole = some(graph.from('brick:hasPart', node))[0];
      thing.parts = some(graph.all(node, 'brick:hasPart'));
      thing.feeds = some(graph.all(node, 'brick:feeds'));
      thing.fedBy = some(graph.from('brick:feeds', node));
      thing.zones = graph.all(node, 'brick:feeds').filter(other => graph.kind(other) === 'rec:HVACZone');
    }
    for (const thing of this.things.values()) thing.place = graph.one((thing.whole ?? thing).node, 'brick:hasLocation');
    this.systems = graph.every('brick:System').map(node => ({ name: graph.one(node, 'rdfs:label'), things: graph.all(node, 'rec:includes').map(one => this.things.get(one)) }));
    this.byGuid = new Map([...this.things.values()].map(thing => [thing.guid, thing]));
  }

  isA(thing, name) { return this.graph.isA(thing.node, `brick:${name}`); }
  /** The point of a device with this class, or with one below it. */
  point(thing, name) { return thing?.points.find(point => this.graph.isA(point.node, `brick:${name}`)); }

  /** All that gives something to these devices, near ones first. What goes into a part goes into the whole. */
  upstream(...things) {
    const found = new Set();
    for (const thing of things) for (const one of [thing, ...thing.parts]) for (const other of one.fedBy) if (!found.has(other)) found.add(other);
    for (const one of found) for (const other of [one, ...one.parts].flatMap(each => each.fedBy)) found.add(other);
    return found;
  }

  downstream(thing) {
    const found = new Set();
    const todo = [thing];
    for (let one; (one = todo.shift()); ) for (const other of [...one.feeds, ...(one.whole?.feeds ?? [])]) if (!found.has(other)) { found.add(other); todo.push(other); }
    return found;
  }

  // ---- The rooms: their size and glass are in the model, and which device serves them is in Brick ----

  #rooms() {
    const { graph, file } = this;
    this.rooms = graph.every('rec:Room').map(node => {
      const [reference] = graph.all(node, POINT_LINK);
      const guid = graph.one(reference, 'ref:ifcGlobalID');
      const space = file.byGuid(guid);
      const zone = graph.from('brick:hasPart', node)[0];
      const [[, , , [x, y, z]], solid] = [placeOf(space.ObjectPlacement), space.Representation.Representations[0].Items[0]];
      const { XDim: width, YDim: depth } = solid.SweptArea;
      return {
        node, guid, name: graph.one(node, 'rdfs:label'), number: graph.one(reference, 'ref:ifcName'), storey: space.Decomposes[0].RelatingObject.Name,
        floor: space.HasCoverings[0].RelatedCoverings[0].GlobalId, middle: [x + width / 2, y + depth / 2, z], size: [width, depth],
        unit: [...this.things.values()].find(thing => thing.place === node && this.isA(thing, 'Thermostat')), devices: [...this.things.values()].filter(thing => thing.place === node),
        vav: zone && this.things.get(graph.from('brick:feeds', zone)[0]), zone,
        ends: space.ContainsElements.flatMap(rel => rel.RelatedElements).filter(one => one.isA('IfcAirTerminal')).map(one => one.GlobalId),
        ...this.#facts(space),
      };
    }).sort((a, b) => a.number.localeCompare(b.number));
    this.served = this.rooms.filter(room => room.unit); // the others have no air of their own
    this.roomByGuid = new Map(this.rooms.flatMap(room => [[room.guid, room], [room.floor, room]]));
    for (const room of this.served) room.unit.room = room;
    for (const room of this.served) {
      room.vav.room = room;
      room.air = this.#sets(this.file.byGuid(room.vav.guid)).Pset_AirTerminalBoxTypeCommon.NominalAirFlowRate * 3600;
    }
  }

  /** What the simulation needs of a room. In a real building nobody has to know it. */
  #facts(space) {
    const sets = this.#sets(space);
    const glass = space.BoundedBy.map(rel => rel.RelatedBuildingElement).filter(one => one?.isA('IfcWindow')).map(window => ({
      side: window.FillsVoids[0].RelatingOpeningElement.VoidsElements[0].RelatingBuildingElement.Name.split(' ')[0], area: window.OverallWidth * window.OverallHeight,
    }));
    return { area: sets.Qto_SpaceBaseQuantities.NetFloorArea, people: sets.Pset_SpaceOccupancyRequirements?.OccupancyNumber ?? 0, use: sets.Pset_SpaceOccupancyRequirements?.OccupancyType, wanted: sets.Pset_SpaceThermalLoad?.DryBulbTemperature, glass };
  }

  /** The properties and quantities of an entity and of its type. */
  #sets(entity) {
    const type = entity.IsTypedBy?.[0]?.RelatingType;
    const all = [...(type?.HasPropertySets ?? []), ...(entity.IsDefinedBy ?? []).map(rel => rel.RelatingPropertyDefinition)];
    return Object.fromEntries(all.map(set => [set.Name, Object.fromEntries((set.HasProperties ?? set.Quantities).map(one => [one.Name, set.HasProperties ? plain(one.NominalValue) : plain(one[3])]))]));
  }

  // ---- Which duct or pipe goes where, from the ports in the model ----

  #pipes() {
    this.to = new Map();
    this.back = new Map();
    const element = port => port.Nests[0].RelatingObject.GlobalId;
    for (const rel of this.file.byType('IfcRelConnectsPorts')) {
      const [a, b] = [element(rel.RelatingPort), element(rel.RelatedPort)];
      for (const [map, from, to] of [[this.to, a, b], [this.back, b, a]]) map.set(from, [...(map.get(from) ?? []), to]);
    }
  }

  #reach(guids, map) {
    const found = new Set(guids);
    for (const guid of found) for (const next of map.get(guid) ?? []) found.add(next);
    return found;
  }

  /** The GlobalIds of all that is on the way from a device to these rooms: devices, ducts, pipes and diffusers. */
  way(thing, rooms) {
    const from = this.#reach([thing, ...thing.parts].map(one => one.guid), this.to);
    return new Set([...this.#reach(rooms.flatMap(room => room.ends), this.back)].filter(guid => from.has(guid)));
  }

  /** The same for one thing: all that comes to it, and all that goes from it. */
  ways(guids) { return new Set([...this.#reach(guids, this.back), ...this.#reach(guids, this.to)]); }

  /** What the view has to know to open the building: the storey of each element, what goes through two of them, and what turns. */
  parts() {
    const { file } = this;
    const storeys = file.byType('IfcBuildingStorey').sort((a, b) => a.Elevation - b.Elevation);
    const levels = storeys.map(one => ({ name: one.Name, z: one.Elevation }));
    const [level, risers, turns] = [new Map(), new Map(), new Map()];
    const add = (one, number) => {
      level.set(one.GlobalId, number);
      for (const rel of one.IsDecomposedBy ?? []) for (const part of rel.RelatedObjects) add(part, number);
      for (const rel of one.ContainsElements ?? []) for (const part of rel.RelatedElements) add(part, number);
    };
    storeys.forEach((storey, number) => {
      add(storey, number);
      for (const rel of storey.ReferencesElements) for (const one of rel.RelatedElements) {
        const heights = one.Representation.Representations[0].Items.flatMap(item => (item.isA('IfcSweptDiskSolid') ? item.Directrix.Points.CoordList.map(point => point[2]) : [item.Position.Location.Coordinates[2], item.Position.Location.Coordinates[2] + item.Depth]));
        risers.set(one.GlobalId, { to: number, low: Math.min(...heights), high: Math.max(...heights) });
      }
    });
    const low = new Set(['IfcWall', 'IfcDoor', 'IfcWindow', 'IfcUnitaryControlElement'].flatMap(name => file.byType(name)).filter(one => level.get(one.GlobalId) < levels.length - 1).map(one => one.GlobalId));
    for (const thing of this.things.values()) if (this.isA(thing, 'Fan') || this.isA(thing, 'Heat_Wheel')) {
      const [, , axis, origin] = placeOf(file.byGuid(thing.guid).ObjectPlacement);
      turns.set(thing.guid, { thing, axis, origin });
    }
    return { levels, level, risers, low, turns };
  }

  whereIs(thing) { return placeOf(this.file.byGuid(thing.guid).ObjectPlacement)[3]; }

  // ---- The values ----

  /** Runs the day with all that people did. */
  run() {
    const rooms = this.served.map(({ vav, unit, ...room }) => ({ ...room, vav: vav.name.toLowerCase(), unit: unit.name.toLowerCase() }));
    this.series = simulate(rooms, this.events);
    this.#watch();
  }

  act(event) {
    this.events.push(event);
    this.run();
  }

  value(point, minute) { return point && this.series.get(point.series)[Math.floor(minute)]; }

  /** A value as a person reads it: the unit comes from Brick. */
  say(point, minute) { return this.format(point, this.value(point, minute)); }
  format(point, value) {
    if (!point.unit) return value ? 'Yes' : 'No';
    const [unit, digits] = UNITS[point.unit];
    return `${(Math.abs(value) < 0.5 / 10 ** digits ? 0 : value).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })}${unit && `\u00a0${unit}`}`; // the unit stays on the line of the number
  }

  // ---- What needs a person ----

  #watch() {
    this.watched = [];
    const watch = (kind, thing, holds, wait) => {
      const since = new Int16Array(MINUTES).fill(-1);
      for (let minute = 0; minute < MINUTES; minute++) if (holds(minute)) since[minute] = minute && since[minute - 1] >= 0 ? since[minute - 1] : minute;
      this.watched.push({ kind, thing, since, wait });
    };
    const at = (thing, name) => { const point = this.point(thing, name); return minute => this.value(point, minute); };
    for (const thing of this.things.values()) {
      if (this.isA(thing, 'Pump')) {
        const [asked, runs] = [at(thing, 'On_Off_Command'), at(thing, 'On_Off_Status')];
        watch('stopped', thing, minute => asked(minute) && !runs(minute), 1);
      } else if (this.isA(thing, 'Variable_Air_Volume_Box')) {
        const [asked, is] = [at(thing, 'Damper_Position_Command'), at(thing, 'Damper_Position_Sensor')];
        watch('stuck', thing, minute => Math.abs(asked(minute) - is(minute)) > 25, 15);
      } else if (this.isA(thing, 'Filter')) {
        const [drop, limit] = [at(thing, 'Filter_Differential_Pressure_Sensor'), this.#sets(this.file.byGuid(thing.guid)).Pset_FilterTypeCommon.FinalResistance];
        thing.limit = limit;
        watch('full', thing, minute => drop(minute) > limit, 60); // a start with much air is over it for some minutes
      }
    }
    for (const room of this.served) {
      const [is, wanted] = [at(room.unit, 'Zone_Air_Temperature_Sensor'), at(room.unit, 'Target_Zone_Air_Temperature_Setpoint')];
      watch('warm', room, minute => minute > 420 && minute < 1110 && is(minute) - wanted(minute) > 1.5, 8);
    }
  }

  /** The alarms of this minute: the important ones first, then the new ones, so that they keep their places. A room that is too warm belongs to what causes it, if Brick leads there. */
  alarms(minute) {
    const now = Math.floor(minute);
    const active = this.watched.filter(({ since, wait }) => since[now] >= 0 && now - since[now] >= wait).map(one => ({ ...one, since: one.since[now], rooms: [] }));
    const causes = active.filter(one => one.kind !== 'warm');
    const alone = [];
    for (const one of active.filter(each => each.kind === 'warm')) {
      const near = [one.thing.vav, ...this.upstream(one.thing.vav)]; // near ones first
      const cause = causes.filter(({ kind, thing }) => kind !== 'full' && near.includes(thing)).sort((a, b) => near.indexOf(a.thing) - near.indexOf(b.thing))[0];
      if (cause) cause.rooms.push(one.thing);
      else alone.push(one);
    }
    const say = (thing, name) => this.say(this.point(thing, name), now);
    return [...causes, ...alone].map(one => {
      const { kind, thing, rooms, since } = one;
      const base = { key: `${kind} ${thing.node}`, kind, thing, rooms, since, level: 'alarm' };
      if (kind === 'stopped') {
        const [target] = thing.feeds;
        const others = target.fedBy.filter(other => other !== thing && other.kind === thing.kind);
        const helper = others.find(other => this.value(this.point(other, 'On_Off_Status'), now));
        const spare = others.find(other => !this.value(this.point(other, 'On_Off_Command'), now));
        const serves = [...this.downstream(thing)].filter(other => other.zones.length).length;
        return { ...base, level: helper ? 'notice' : 'alarm', title: `${thing.name} stopped`,
          text: helper ? `${helper.name} has taken over.` : `It is switched on but does not run, so the ${target.name.toLowerCase()} gets no water. ${serves} rooms depend on it.`,
          action: !helper && spare && { label: `Start ${spare.name}`, event: { what: 'switch', id: spare.name.toLowerCase(), value: 1 } }, fix: 'New bearing, and tested' };
      }
      if (kind === 'stuck') return { ...base, title: `Damper of ${thing.name} is stuck`, text: `It is ${say(thing, 'Damper_Position_Sensor')} open. The controller wants ${say(thing, 'Damper_Position_Command')}.`, fix: 'New actuator for the damper' };
      if (kind === 'full') return { ...base, level: 'notice', title: 'Air filter is full', text: `The pressure drop is ${say(thing, 'Filter_Differential_Pressure_Sensor')}. The limit of this filter is ${thing.limit} Pa.`, fix: 'Changed the filter bags' };
      return { ...base, level: 'notice', title: `${thing.name} is too warm`, text: `It is ${say(thing.unit, 'Zone_Air_Temperature_Sensor')}, and ${say(thing.unit, 'Target_Zone_Air_Temperature_Setpoint')} is wanted. All devices that serve it work.` };
    }).sort((a, b) => (a.level === 'notice') - (b.level === 'notice') || b.since - a.since);
  }

  // ---- What was built, and what people wrote down ----

  /** What the model knows about an element, for a person. */
  built(guid) {
    const entity = this.file.byGuid(guid);
    const type = entity.IsTypedBy?.[0]?.RelatingType;
    const sets = this.#sets(entity);
    const date = text => text && new Date(text).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const installed = sets.Pset_InstallationOccurrence?.InstallationDate;
    const years = Number(sets.Pset_Warranty?.WarrantyPeriod?.match(/\d+/)?.[0]);
    const end = years && new Date(Date.parse(installed)).setUTCFullYear(Number(installed.slice(0, 4)) + years);
    const facts = {
      Type: type?.Name, Maker: sets.Pset_ManufacturerTypeInformation?.Manufacturer, 'Serial number': sets.Pset_ManufacturerOccurrence?.SerialNumber, Installed: date(installed),
      Warranty: end && `${end > Date.parse(DAY) ? 'Until' : 'Ended'} ${date(end)}`, 'Call for service': sets.Pset_Warranty?.PointOfContact,
      'Largest air flow': sets.Pset_AirTerminalBoxTypeCommon && `${Math.round(sets.Pset_AirTerminalBoxTypeCommon.NominalAirFlowRate * 3600)} m³/h`,
      Capacity: sets.Pset_ChillerTypeCommon && `${sets.Pset_ChillerTypeCommon.ChillerCapacity / 1000} kW`, 'Pressure drop, new': sets.Pset_FilterTypeCommon && `${sets.Pset_FilterTypeCommon.InitialResistance} Pa`,
      'Pressure drop, limit': sets.Pset_FilterTypeCommon && `${sets.Pset_FilterTypeCommon.FinalResistance} Pa`,
    };
    return { isA: entity.isA(), id: entity.id(), name: entity.Name, text: entity.Description, storey: this.#storeyOf(entity), facts: Object.entries(facts).filter(([, value]) => value) };
  }

  #storeyOf(entity) {
    for (let one = entity; one; one = one.Decomposes?.[0]?.RelatingObject ?? one.ContainedInStructure?.[0]?.RelatingStructure) if (one.isA('IfcBuildingStorey')) return one.Name;
    return '';
  }

  /** The work on an element, the last one first. */
  work(guid) {
    const tasks = this.file.byGuid(guid).ReferencedBy.flatMap(rel => rel.RelatedObjects).filter(one => one.isA('IfcTask'));
    return tasks.map(task => ({ what: task.Description, when: task.TaskTime.ActualFinish })).sort((a, b) => b.when.localeCompare(a.when));
  }

  /** Writes work into the layer of the people who run the building, and gives what goes behind the file. */
  log(guid, what, who, minute) {
    const { file } = this;
    const entity = file.byGuid(guid);
    file.layer = LAYER;
    file.beginTransaction(`Log work on ${entity.Name}`, [entity]);
    const time = file.create('IfcTaskTime', { ActualFinish: `${DAY}T${clock(minute)}:00` });
    const task = file.create('IfcTask', { GlobalId: newGuid(), Name: `Work on ${entity.Name}`, Description: what, IsMilestone: false, TaskTime: time, PredefinedType: 'MAINTENANCE' });
    file.create('IfcRelAssignsToProduct', { GlobalId: newGuid(), RelatedObjects: [task], RelatingProduct: entity });
    file.endTransaction();
    const save = file.save({ who });
    file.layer = null;
    this.saves.push(save);
    this.bytes = join(this.bytes, save);
    return save;
  }

  get versions() { return this.file.versions; }

  /** How the three sources say the same thing, each in its own words. */
  links(guid, point) {
    const entity = this.file.byGuid(guid);
    const back = (entity.HasAssociations ?? []).filter(rel => rel.isA('IfcRelAssociatesLibrary')).map(rel => rel.RelatingLibrary.Identification)[0];
    return { entity: `#${entity.id()} ${entity.isA()}`, guid, back, node: back?.split('#')[1], kind: back && this.graph.kind(guid), series: point?.series };
  }
}
