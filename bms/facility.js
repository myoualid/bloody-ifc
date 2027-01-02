// This file was generated with the assistance of an AI coding tool.

/**
 * The building as the page needs it, from three sources that stay apart: the `.ifcdata` says what was built, the Brick graph says what
 * each device does, and the time series have the values. The GlobalId links the first two, and the id of a series the last two.
 */

import { Graph } from './brick.js';
import { MINUTES, simulate } from './simulation.js';

// check.mjs runs this in Node, which imports nothing from a web address: there it is the build of packages/js
const ifcdata = await import(globalThis.process?.versions?.node ? '../packages/js/dist/index.js' : 'https://cdn.jsdelivr.net/npm/@aeco-dev/bloody-ifc@0.0.6/dist/index.js');

export { MINUTES };
export const DAY = '2026-07-14'; // the invented day of the values
const LAYER = 'Operations';
export const FAR = 1.5; // so many °C from what is wanted is too warm or too cold
const [OPENS, CLOSED] = [420, 1110]; // people are here between these minutes
export const VISIT = 40; // minutes until a technician has repaired something
const POINT_LINK = 'ref:hasExternalReference';
const UNITS = { DEG_C: ['°C', 1], PERCENT: ['%', 0], 'M3-PER-HR': ['m³/h', 0], 'L-PER-SEC': ['l/s', 2], KiloW: ['kW', 1], PPM: ['ppm', 0], PA: ['Pa', 0], 'W-PER-M2': ['W/m²', 0], NUM: ['', 0] };

/** "Chilled water pump" of `brick:Chilled_Water_Pump`. */
const LONG = { 'brick:BACnet_Controller': 'Automation panel', 'brick:Server': 'Computer of the control room', 'brick:PV_Panel': 'Solar panels', 'brick:AHU': 'Air handling unit', 'brick:CRAC': 'Computer room air conditioner' };
export const named = kind => { const words = LONG[kind] ?? kind.replace(/^\w+:/, '').replaceAll('_', ' ').replace(/(?<=[a-z])(?=[A-Z])/g, ' '); return words === words.toUpperCase() ? words : words[0] + words.slice(1).toLowerCase().replace('co2', 'CO₂'); };
export const clock = minute => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`;
const join = (...parts) => { const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) { all.set(part, at); at += part.length; } return all; };
const plain = value => value?.wrappedValue ?? value;
/** The name of a device in the ids of its series and of what people do: "air-filter" of "Air filter". */
export const idOf = thing => thing.name.toLowerCase().replaceAll(' ', '-');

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
    one.saves = saves;
    one.events = events;
    one.bytes = join(model, ...saves);
    one.file = await ifcdata.open({ size: one.bytes.length, read: (at, into) => into.set(one.bytes.subarray(at, at + into.length)) });
    one.#things();
    one.#rooms();
    one.#pipes();
    one.run();
    return one;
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
      thing.controls = some(graph.all(node, 'brick:controls'));
      thing.panel = some(graph.from('brick:controls', node))[0];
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
      const inside = space.ContainsElements.flatMap(rel => rel.RelatedElements).map(one => one.GlobalId);
      return {
        node, guid, name: graph.one(node, 'rdfs:label'), number: graph.one(reference, 'ref:ifcName'), storey: space.Decomposes[0].RelatingObject.Name,
        floor: space.HasCoverings[0].RelatedCoverings[0].GlobalId, middle: [x + width / 2, y + depth / 2, z], size: [width, depth],
        unit: [...this.things.values()].find(thing => thing.place === node && this.isA(thing, 'Thermostat')), devices: [...this.things.values()].filter(thing => thing.place === node),
        vav: zone && this.things.get(graph.from('brick:feeds', zone)[0]), zone,
        inside, ends: inside.filter(guid => file.byGuid(guid).isA('IfcAirTerminal')),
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

  // ---- Which duct, pipe or cable goes where, from the ports in the model ----

  #pipes() {
    this.to = new Map();
    this.back = new Map();
    this.wires = new Map(); // a signal goes both ways, and it feeds nothing: so the cables are apart
    const element = port => port.Nests[0].RelatingObject.GlobalId;
    for (const rel of this.file.byType('IfcRelConnectsPorts')) {
      const [a, b] = [element(rel.RelatingPort), element(rel.RelatedPort)];
      const cable = rel.RelatingPort.SystemType === 'CONTROL';
      for (const [map, from, to] of cable ? [[this.wires, a, b], [this.wires, b, a]] : [[this.to, a, b], [this.back, b, a]]) map.set(from, [...(map.get(from) ?? []), to]);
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

  /** The way of the signal from a device to the computer in the control room: its conduit, the trays, its automation panel. */
  signal(guid) {
    const goal = this.desk.guid, panel = this.byGuid.get(guid)?.panel?.guid;
    const find = (from, to) => {
      const before = new Map([[from, null]]);
      for (const one of before.keys()) {
        if (one === to) { const way = []; for (let at = one; at; at = before.get(at)) way.push(at); return way.reverse(); }
        for (const next of this.wires.get(one) ?? []) if (!before.has(next) && (next === to || !this.byGuid.has(next))) before.set(next, one); // not through another device
      }
      return [];
    };
    return [...new Set(panel && panel !== goal ? [...find(guid, panel), ...find(panel, goal)] : guid === goal ? [guid] : find(guid, goal))];
  }

  get desk() { return [...this.things.values()].find(thing => this.isA(thing, 'Server')); }

  /** What the view has to know to open the building: the storey of each element, what gets low, what hangs on that, and what turns. */
  parts() {
    const { file } = this;
    const storeys = file.byType('IfcBuildingStorey').sort((a, b) => a.Elevation - b.Elevation);
    const levels = storeys.map(one => ({ name: one.Name, z: one.Elevation }));
    const [level, turns] = [new Map(), new Map()];
    const add = (one, number) => {
      level.set(one.GlobalId, number);
      for (const rel of one.IsDecomposedBy ?? []) for (const part of rel.RelatedObjects) add(part, number);
      for (const rel of one.ContainsElements ?? []) for (const part of rel.RelatedElements) add(part, number);
    };
    storeys.forEach(add);
    const low = new Set(['IfcWall', 'IfcDoor', 'IfcWindow', 'IfcUnitaryControlElement'].flatMap(name => file.byType(name)).filter(one => level.get(one.GlobalId) < levels.length - 1).map(one => one.GlobalId));
    for (const thing of this.things.values()) if (this.isA(thing, 'Fan') || this.isA(thing, 'Heat_Wheel')) {
      const [, , axis, origin] = placeOf(file.byGuid(thing.guid).ObjectPlacement);
      turns.set(thing.guid, { thing, axis, origin });
    }
    // of which kind each duct, pipe and cable is, with the devices that hang between them
    const kind = new Map();
    for (const name of ['IfcFlowSegment', 'IfcFlowFitting', 'IfcAirTerminal', 'IfcAirTerminalBox']) for (const one of file.byType(name)) kind.set(one.GlobalId, one.isA('IfcPipeSegment') || one.isA('IfcPipeFitting') ? 'water' : ['IfcCableCarrierSegment', 'IfcCableCarrierFitting', 'IfcCableSegment', 'IfcCableFitting'].some(cable => one.isA(cable)) ? 'cables' : 'air');
    const hangs = new Set([...low].flatMap(guid => this.wires.get(guid) ?? [])); // the conduit of a room unit ends where that is
    return { levels, level, low, hangs, kind, turns };
  }

  whereIs(thing) { return placeOf(this.file.byGuid(thing.guid).ObjectPlacement)[3]; }

  // ---- The values ----

  /** Runs the day with all that people did. */
  run() {
    this.asked = this.served.map(({ vav, unit, ...room }) => ({ ...room, vav: vav.name.toLowerCase(), unit: unit.name.toLowerCase() }));
    this.series = simulate(this.asked, this.events);
    this.#watch();
  }

  act(...events) {
    this.events.push(...events);
    this.run();
  }

  /** The day as it would be with these events, to compare it with the day as it is. */
  #with(events) { return simulate(this.asked, [...this.events, ...events]); }

  /** How far a room is from what is wanted, in °C. */
  gap(room, minute, series = this.series) {
    const read = name => series.get(this.point(room.unit, name).series)[Math.floor(minute)];
    return read('Zone_Air_Temperature_Sensor') - read('Target_Zone_Air_Temperature_Setpoint');
  }

  /** From which minute on a room is near enough to what is wanted, and stays there for a while. Null: not on this day. */
  #back(room, minute, series, near) {
    for (let at = Math.floor(minute), good = 0; at < CLOSED; at++) {
      good = this.gap(room, at, series) <= near && this.gap(room, at, series) >= -near ? good + 1 : 0;
      if (good === 10) return at - 9;
    }
    return null;
  }

  /** What comes of an action: when each of these rooms is back, how many are too warm then, and how many without it. */
  forecast(events, rooms, minute, near = FAR) {
    const [next, as] = [this.#with(events), this.series];
    const back = new Map(rooms.map(room => [room, this.#back(room, minute, next, near)]));
    const known = [...back.values()].filter(at => at !== null);
    const all = known.length ? Math.max(...known) : null;
    const warm = (series, at) => this.served.filter(room => this.gap(room, at, series) > FAR).length;
    const hours = Array.from({ length: Math.max(1, Math.ceil((CLOSED - minute) / 15)) }, (_, i) => Math.min(CLOSED - 1, Math.floor(minute) + i * 15));
    const both = hours.map(at => ({ at, with: warm(next, at), without: warm(as, at) }));
    const most = name => { const one = both.reduce((most, one) => (one[name] > most[name] ? one : most)); return { at: one.at, count: one[name] }; };
    const worse = both.reduce((most, one) => (one.with - one.without > most.with - most.without ? one : most)); // when the action does the most harm
    return { back, all, missing: rooms.length - known.length, with: most('with'), without: most('without'), worse };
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
      watch('warm', room, minute => minute > OPENS && minute < CLOSED && is(minute) - wanted(minute) > FAR, 8);
    }
  }

  /** The alarms of this minute: the important ones first, then the new ones, so that they keep their places. A room that is too warm belongs to what causes it, if Brick leads there. */
  alarms(minute) {
    const now = Math.floor(minute);
    const active = this.watched.filter(({ kind, since, wait }) => since[now] >= 0 && (kind === 'warm' || now - since[now] >= wait)).map(one => ({ ...one, since: one.since[now], rooms: [] }));
    const causes = active.filter(one => one.kind !== 'warm');
    const alone = [];
    for (const one of active.filter(each => each.kind === 'warm')) {
      const near = [one.thing.vav, ...this.upstream(one.thing.vav)]; // near ones first
      const cause = causes.filter(({ kind, thing, since }) => kind !== 'full' && since <= one.since && near.includes(thing)) // a cause is there before the room gets warm
        .sort((a, b) => near.indexOf(a.thing) - near.indexOf(b.thing))[0];
      if (cause) cause.rooms.push(one.thing);
      else if (now - one.since >= one.wait) alone.push(one); // without a cause it can be over in a moment
    }
    const say = (thing, name) => this.say(this.point(thing, name), now);
    return [...causes, ...alone].map(one => {
      const { kind, thing, rooms, since } = one;
      const id = idOf(thing);
      const visit = this.events.find(event => event.what === 'repair' && event.id === id && event.at > now && event.sent <= now);
      const repaired = this.events.find(event => event.what === 'repair' && event.id === id && event.at <= now && event.at >= since); // it needs a few minutes to get where it has to be
      const base = { key: `${kind} ${thing.node}`, kind, thing, rooms, since, visit, level: repaired ? 'notice' : 'alarm', repair: kind !== 'warm' && !visit && !repaired && { what: 'repair', id } };
      if (kind === 'stopped') {
        const [target] = thing.feeds;
        const others = target.fedBy.filter(other => other !== thing && other.kind === thing.kind);
        const helper = others.find(other => this.value(this.point(other, 'On_Off_Status'), now));
        const spare = others.find(other => !this.value(this.point(other, 'On_Off_Command'), now));
        const serves = [...this.downstream(thing)].filter(other => other.zones.length).length;
        return { ...base, level: helper ? 'notice' : 'alarm', title: `${thing.name} stopped`,
          text: helper ? `${helper.name} has taken over.` : `It is switched on but does not run, so the ${target.name.toLowerCase()} gets no water. ${serves} rooms depend on it.`,
          action: !helper && spare && { label: `Start ${spare.name}`, thing: spare, event: { what: 'switch', id: idOf(spare), value: 1 } }, fix: 'New bearing, and tested' };
      }
      if (kind === 'stuck') return { ...base, title: `Damper of ${thing.name} ${repaired ? 'moves again' : 'is stuck'}`, text: `${repaired ? `Repaired at ${clock(repaired.at)}. ` : ''}It is ${say(thing, 'Damper_Position_Sensor')} open. The controller wants ${say(thing, 'Damper_Position_Command')}.`, fix: 'New actuator for the damper' };
      if (kind === 'full') return { ...base, level: 'notice', title: 'Air filter is full', text: `The pressure drop is ${say(thing, 'Filter_Differential_Pressure_Sensor')}. The limit of this filter is ${thing.limit} Pa.`, fix: 'Changed the filter bags' };
      const pumps = [...this.upstream(thing.vav)].filter(other => this.isA(other, 'Chilled_Water_Pump'));
      const dry = !pumps.some(other => this.value(this.point(other, 'On_Off_Status'), now));
      const spare = dry && pumps.sort((a, b) => a.name.localeCompare(b.name)).at(-1);
      return { ...base, level: 'notice', action: spare && { label: `Start ${spare.name}`, thing: spare, event: { what: 'switch', id: idOf(spare), value: 1 } }, title: `${thing.name} is too warm`, text: `It is ${say(thing.unit, 'Zone_Air_Temperature_Sensor')}, and ${say(thing.unit, 'Target_Zone_Air_Temperature_Setpoint')} is wanted. ${dry ? 'No chilled water pump runs.' : 'All devices that serve it work.'}` };
    }).sort((a, b) => (a.level === 'notice') - (b.level === 'notice') || b.since - a.since);
  }

  /** What happened on this day until now, the last first: each trouble with its end, and what people did. */
  history(minute) {
    const now = Math.floor(minute), all = [];
    const ends = { stopped: 'runs again', stuck: 'moves again', full: 'is changed' };
    for (const { kind, thing, since, wait } of this.watched) {
      if (kind === 'warm') continue;
      for (let at = 1; at <= now; at++) {
        if (since[at] >= 0 && at - since[at] === wait) all.push({ at: since[at], thing, level: kind === 'full' ? 'notice' : 'alarm', what: { stopped: `${thing.name} stopped`, stuck: `Damper of ${thing.name} is stuck`, full: 'Air filter is full' }[kind] });
        if (since[at] < 0 && since[at - 1] >= 0 && at - 1 - since[at - 1] >= wait && this.events.find(event => event.what === 'repair' && event.id === idOf(thing) && Math.abs(event.at - at) < 20)) all.push({ at, thing, level: 'good', what: `${kind === 'stuck' ? `Damper of ${thing.name}` : thing.name} ${ends[kind]}` });
      }
    }
    const devices = new Map([...this.things.values()].map(thing => [idOf(thing), thing]));
    for (const { at, sent, what, id, value, who } of this.events) {
      const thing = devices.get(id);
      if (what === 'repair') { if (sent < at && sent <= now) all.push({ at: sent, thing, who, what: `Technician sent to ${thing.name}` }); } else if (at <= now) all.push({ at, thing: thing.room ?? thing, who, what: what === 'want' ? `${thing.room.name} set to ${value.toFixed(1)} °C` : `${thing.name} switched ${value ? 'on' : 'off'}` });
    }
    return all.sort((a, b) => b.at - a.at);
  }

  /** Where the power goes at a minute, in kW: the devices that say it, and the rest. */
  power(minute) {
    const read = some => some.reduce((sum, thing) => sum + this.value(this.point(thing, 'Electric_Power_Sensor'), minute), 0);
    const all = [...this.things.values()], the = (...names) => all.filter(thing => names.some(name => this.isA(thing, name)));
    const [grid, solar] = [read(the('Building_Electrical_Meter')), read(the('Inverter'))];
    const uses = [['Chiller', the('Chiller')], ['Fans', the('AHU').flatMap(one => one.parts.filter(part => this.isA(part, 'Fan')))], ['Pumps', the('Pump')], ['Server room', the('CRAC')]].map(([name, things]) => ({ name, things, value: read(things) }));
    const used = grid + solar;
    return { grid, solar, used, uses: [...uses, { name: 'Light and sockets', things: [], value: Math.max(0, used - uses.reduce((sum, one) => sum + one.value, 0)) }] };
  }

  /** The energy of the day until a minute, in kWh, and the highest power from the grid. */
  energy(minute) {
    let [bought, solar, peak, peakAt] = [0, 0, 0, 0];
    for (let at = 0; at <= minute; at++) {
      const one = { grid: this.series.get('em-1/electric_power_sensor')[at], solar: this.series.get('inv-1/electric_power_sensor')[at] };
      bought += Math.max(0, one.grid) / 60;
      solar += one.solar / 60;
      if (one.grid > peak) [peak, peakAt] = [one.grid, at];
    }
    return { bought, solar, peak, peakAt };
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
    return { name: entity.Name, storey: this.#storeyOf(entity), facts: Object.entries(facts).filter(([, value]) => value) };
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
}
