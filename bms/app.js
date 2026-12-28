// This file was generated with the assistance of an AI coding tool.

/** The page: the building in 3D or the system as a drawing. Over it are the numbers of now, which open the lists, and one panel with a list or with one thing. */

import { DAY, FAR, Facility, VISIT, clock, idOf, named } from './facility.js';

// Another version of the viewer can need another .ifcview: then make that again
const VIEWER = 'https://cdn.jsdelivr.net/npm/@aeco-dev/viewer@0.0.3-horsepower/dist';
const STORE = 'harbour-lab';
const START = 13 * 60 + 10; // when the page opens: the pump stopped half an hour ago
const [MORNING, EVENING] = [5 * 60, 21 * 60]; // what the charts show of the day
const [PLAY, FAST] = [2, 20]; // minutes of the building in one second
const [SIDE, STOREYS] = [354, 182]; // pixels that the panel and the storeys take from the width
const [LIFT, HANG] = [7.5, 3]; // metres between the storeys when the building is open, and between the rooms and what hangs above them
const LOW = 0.3; // the part of a wall that stays then

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const size = bytes => (bytes < 1000 ? `${bytes} bytes` : bytes < 1e6 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const counted = (count, one) => `${count} ${count === 1 ? one : `${one}s`}`;
const long = minutes => (minutes < 60 ? counted(minutes, 'minute') : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);
const kilo = (value, digits = 1) => `${value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })}\u00a0kW`;

/** An element with its attributes and children. What starts with "on" is a listener. */
function make(name, attributes = {}, ...children) {
  const svg = /^(svg|path|rect|line|circle|g|text|polygon)$/.test(name);
  const one = svg ? document.createElementNS('http://www.w3.org/2000/svg', name) : document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith('on')) one.addEventListener(key.slice(2), value);
    else if (typeof value === 'boolean' && key.startsWith('aria-')) one.setAttribute(key, String(value));
    else if (value === true) one.setAttribute(key, '');
    else if (value !== false && value != null) one.setAttribute(key, value);
  }
  one.append(...children.flat(Infinity).filter(child => child != null && child !== false));
  return one;
}
const ICONS = { alarm: 'M8 1.6 15 14.2H1L8 1.6zM8 6v4.2M8 11.8v1', notice: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM8 7v4.5M8 4.4v1.2', good: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM5 8.2l2.1 2.1L11 6.2' };
const SAID = { alarm: 'Alarm', notice: 'Notice', good: 'Good' };
const icon = level => make('svg', { class: `icon ${level}`, viewBox: '0 0 16 16', role: 'img', 'aria-label': SAID[level] }, make('path', { d: ICONS[level] }));

// ---- What the page remembers ----

const kept = (() => { try { return JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { return {}; } })();
const toText = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
const toBytes = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
let base = 0; // a checksum of the model: what was saved goes behind this one, and behind no other
let forget = false; // set when a person starts over
function keep() {
  if (forget) return;
  try { localStorage.setItem(STORE, JSON.stringify({ base, saves: lab.saves.map(toText), events: lab.events, now, who })); } catch { /* then it is only here until the page closes */ }
}
/** Forgets all that was done on this page. */
function startOver() {
  forget = true;
  localStorage.removeItem(STORE);
  location.reload();
}

const read = async name => {
  const answer = await fetch(name);
  if (!answer.ok) throw new Error(`${name} did not load: ${answer.status}`);
  return answer;
};
let lab;
let now = START; // the time in the building
let seen = null; // an earlier time that a person looks at, or null
let speed = 0; // the day stands still until a person lets it go on
let goal = null; // a later time that a person wants to see
let who = 'Facility team';
let chosen = null; // { room } or { thing } or { guid }: what only the model knows
let opened = null; // the point that shows its chart
let look = 'warmth';
let trace = null; // "feeds" or "signal": only what is on that way of the chosen thing has its colour
let floor = null; // the storey that is alone in the view, or null for all
const layers = { all: new Set(['air', 'water', 'cables']), one: new Set() }; // what is shown of the ducts, pipes and cables: with all storeys, and with one
const ticked = new Set(); // the rooms that get the next change together
let list = innerWidth > 760 ? 'alarms' : null; // the list in the panel, or behind the chosen thing
const minute = () => seen ?? now;

/** What changes with the time says how, and does it only when it has to. */
const live = { always: [], side: [], system: [] };
const refresh = () => { for (const some of Object.values(live)) for (const update of some) update(); };
const text = (part, element, say) => { const update = () => { const next = say(); if (element.textContent !== next) element.textContent = next; }; live[part].push(update); update(); return element; };
/** After something was done: all of the page at once. */
const changed = () => { watchAlarms(); drawSide(); refresh(); view.paint(); };

// ---- What a value looks like ----

const mix = (from, to, part) => `#${[1, 3, 5].map(i => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + parseInt(to.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('')}`;
const is = (room, name, at = minute()) => lab.value(lab.point(room.unit, name) ?? lab.point(room.vav, name), at);
const wantedOf = (room, at = now) => is(room, 'Target_Zone_Air_Temperature_Setpoint', at);
const LOOKS = {
  warmth: { say: room => `${is(room, 'Zone_Air_Temperature_Sensor').toFixed(1)}°`, title: 'Too warm or too cold', ends: ['−4 °C', 'as wanted', '+4 °C'], ramp: () => [css('--cool'), css('--even'), css('--warm')],
    color: (room, at = minute()) => { const gap = lab.gap(room, at); return mix(css('--even'), css(gap < 0 ? '--cool' : '--warm'), clamp((Math.abs(gap) - 0.6) / 3.4)); } },
  co2: { say: room => `${Math.round(is(room, 'Zone_CO2_Level_Sensor')).toLocaleString('en-GB')}`, title: 'CO₂ in the room, in ppm', ends: ['450', '1,400'], ramp: () => [css('--even'), css('--co2')], color: (room, at = minute()) => mix(css('--even'), css('--co2'), clamp((is(room, 'Zone_CO2_Level_Sensor', at) - 450) / 950)) },
  power: { say: () => '', title: 'Power that a device takes, in kW', ends: ['0', '12'], ramp: () => [css('--even'), css('--power')], color: () => css('--even'),
    device: thing => { const point = lab.point(thing, 'Electric_Power_Sensor'); return point && !lab.isA(thing, 'Inverter') && !lab.isA(thing, 'Building_Electrical_Meter') ? mix(css('--even'), css('--power'), clamp(lab.value(point, minute()) / 12) ** 0.6) : null; } },
  state: { device: thing => (thing.parts.length || lab.isA(thing, 'PV_Panel') ? null : stateColor(thing)), say: () => '', title: 'Equipment', states: [['--good', 'Runs'], ['--off', 'Off'], ['--notice', 'Look at it'], ['--alarm', 'Act now']], color: () => css('--even') },
};
const LOOK_OF = { rooms: 'warmth', alarms: 'warmth', air: 'co2', things: 'state', power: 'power' }; // what the building shows with each list
const isWarm = room => lab.gap(room, minute()) > FAR;
const isCold = room => lab.gap(room, minute()) < -FAR;
/** Whether a device runs: null if it does not say it. */
function runs(thing) {
  const point = lab.point(thing, 'On_Off_Status');
  return point ? Boolean(lab.value(point, minute())) : null;
}
let alarms = [];
const troubleOf = thing => alarms.find(one => one.thing === thing);
const stateColor = thing => { const trouble = troubleOf(thing); return trouble ? css(trouble.level === 'alarm' ? '--alarm' : '--notice') : runs(thing) === false ? css('--off') : css('--good'); };
/** The points in the order in which a person wants to read them. The first one says most about a device. */
const ORDER = ['Zone_Air_Temperature_Sensor', 'Zone_Air_Temperature_Setpoint', 'Zone_CO2_Level_Sensor', 'Occupancy_Count_Sensor', 'Supply_Air_Temperature_Sensor', 'Supply_Air_Temperature_Setpoint', 'Leaving_Chilled_Water_Temperature_Sensor', 'Leaving_Hot_Water_Temperature_Sensor', 'Filter_Differential_Pressure_Sensor', 'Return_Air_Temperature_Sensor', 'Outside_Air_Temperature_Sensor', 'Solar_Irradiance_Sensor', 'Water_Flow_Sensor', 'Supply_Air_Flow_Sensor', 'Supply_Air_Flow_Setpoint', 'Supply_Air_Static_Pressure_Sensor', 'Damper_Position_Sensor', 'Damper_Position_Command', 'Reheat_Command', 'Fan_Speed_Command', 'Cooling_Command', 'Heating_Command', 'On_Off_Command', 'On_Off_Status', 'Power_Sensor'];
const placeOf = point => ORDER.findIndex(name => point.kind.endsWith(name));
const inOrder = points => [...points].sort((a, b) => placeOf(a) - placeOf(b));
const mainPoint = thing => inOrder(thing.points).find(point => point.unit) ?? thing.points[0];
const isChosen = one => (chosen?.room ? chosen.room === one || chosen.room.unit === one : chosen?.thing === one);

// ---- Charts ----

const scaleX = (at, width) => (at - MORNING) / (EVENING - MORNING) * width;
const HOURS = [6, 9, 12, 15, 18, 21];
const path = (values, until, x, y) => { let d = ''; for (let at = MORNING; at <= until; at += 4) d += `${d ? 'L' : 'M'}${x(at).toFixed(1)} ${y(values[at]).toFixed(1)}`; return `${d}L${x(until).toFixed(1)} ${y(values[until]).toFixed(1)}`; };
const range = (all, until) => { let [low, high] = [Infinity, -Infinity]; for (const values of all) for (let at = MORNING; at <= until; at += 4) { low = Math.min(low, values[at]); high = Math.max(high, values[at]); } return [low, high]; };
/** Round numbers for an axis. */
function ticks(low, high) {
  const step = [1, 2, 5, 10].map(some => some * 10 ** Math.floor(Math.log10((high - low) / 3 || 1))).find(some => (high - low) / some <= 4) ?? 1;
  const from = Math.floor(low / step), to = Math.max(from + 1, Math.ceil(high / step));
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
}

/** The day of one point, with what is wanted or allowed if `goal` says that. The pointer and the arrow keys read any minute. */
function chart(point, goal) {
  const readout = make('p', { class: 'read' });
  const svg = make('svg', { role: 'img', tabindex: 0, 'aria-label': `${point.label} over the day` });
  const table = make('details', { ontoggle: () => table.open && fill() }, make('summary', {}, 'As a table'));
  let cursor = null;
  const fill = () => {
    table.querySelector('table')?.remove();
    const hours = Array.from({ length: 17 }, (_, i) => MORNING + i * 60).filter(at => at <= minute());
    table.append(make('table', {}, make('tr', {}, make('th', {}, 'Time'), make('th', { class: 'number' }, point.label), goal && make('th', { class: 'number' }, goal.name)),
      hours.map(at => make('tr', {}, make('td', {}, clock(at)), make('td', { class: 'number' }, lab.say(point, at)), goal && make('td', { class: 'number' }, goal.say(at))))));
  };
  const draw = () => {
    const width = svg.clientWidth || 320, height = 140, left = 34, bottom = 20, until = Math.max(MORNING + 1, Math.floor(minute()));
    const all = [lab.series.get(point.series), ...(goal ? [goal.values] : [])];
    const marks = ticks(...range(all, until));
    const x = at => left + scaleX(at, width - left - 8), y = value => 8 + (1 - (value - marks[0]) / (marks.at(-1) - marks[0])) * (height - bottom - 8);
    const at = clamp(cursor ?? until, MORNING, until);
    const curve = path(all[0], until, x, y);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.replaceChildren(
      ...marks.flatMap(value => [make('line', { class: 'grid', x1: left, x2: width - 8, y1: y(value), y2: y(value) }), make('text', { x: left - 6, y: y(value) + 4, 'text-anchor': 'end' }, value.toLocaleString('en-GB'))]),
      ...HOURS.map(hour => make('text', { x: x(hour * 60), y: height - 4, 'text-anchor': hour === 21 ? 'end' : 'middle' }, hour)),
      make('path', { class: 'wash', d: `${curve}L${x(until)} ${y(marks[0])}L${x(MORNING)} ${y(marks[0])}Z` }),
      ...(goal ? [make('path', { class: 'goal', d: path(all[1], until, x, y) })] : []),
      make('path', { class: 'curve', d: curve }),
      ...(cursor === null ? [] : [make('line', { class: 'cross', x1: x(at), x2: x(at), y1: 8, y2: height - bottom })]),
      make('circle', { class: 'end', cx: x(at), cy: y(all[0][at]), r: 5 }),
    );
    readout.replaceChildren(make('span', {}, make('b', {}, clock(at))), make('span', {}, make('i'), make('b', {}, lab.say(point, at)), ` ${point.label.toLowerCase()}`),
      ...(goal ? [make('span', {}, make('i', { class: 'goal' }), make('b', {}, goal.say(at)), ` ${goal.name.toLowerCase()}`)] : []));
    svg.toMinute = place => Math.round(MORNING + (place - left) / (width - left - 8) * (EVENING - MORNING));
  };
  const move = to => { cursor = to === null ? null : clamp(to, MORNING, Math.floor(minute())); draw(); };
  svg.addEventListener('pointermove', event => move(svg.toMinute(event.clientX - svg.getBoundingClientRect().left)));
  svg.addEventListener('pointerleave', () => move(null));
  svg.addEventListener('blur', () => move(null));
  svg.addEventListener('keydown', event => {
    const step = { ArrowLeft: -10, ArrowRight: 10 }[event.key];
    if (!step) return;
    event.preventDefault();
    move((cursor ?? Math.floor(minute())) + step);
  });
  live.side.push(draw);
  requestAnimationFrame(draw);
  return make('div', { class: 'chart' }, readout, svg, table);
}

// ---- What a person does, and what comes of it ----

/** Something is done in the building. The day goes on then, so that a person sees what comes of it. */
function act(...events) {
  const at = Math.floor(now);
  lab.act(...events.map(event => ({ at, who, ...event })));
  [seen, speed] = [null, speed || PLAY];
  keep();
}

let follow = null; // the last thing that was done, until it is over or a person closes it
/** Does it, and follows these rooms until they are as wanted. `undo` has the events that take it back. */
function start(title, events, rooms, { near = FAR, until = null, undo = null, visit = null } = {}) {
  follow = { title, at: Math.floor(now), rooms, near, until, undo, visit };
  act(...events);
  measure();
  changed();
}
/** When the rooms are back. What is done later can change it. */
function measure() {
  if (!follow?.rooms.length) return;
  const { back, all, missing } = lab.forecast([], follow.rooms, follow.at, follow.near);
  Object.assign(follow, { back, until: all, missing });
}
/** Lets the day run to a time, fast enough to wait for it. */
function runTo(at) {
  seen = null;
  if (calm.matches) now = Math.min(EVENING, at);
  else goal = Math.min(EVENING, at);
  changed();
}

function drawFollow() {
  const box = $('follow');
  let key = '';
  const draw = () => {
    if (!follow || seen !== null) { if (!box.hidden) [box.hidden, key] = [true, '']; return; }
    const { title, at, rooms, near, until, back, missing, undo, visit } = follow;
    const time = Math.floor(minute());
    const there = back ? rooms.filter(room => back.get(room) !== null && back.get(room) <= time).length : 0;
    const over = until !== null && time >= until;
    const others = back ? rooms.filter(room => back.get(room) === null) : [];
    const [other] = others;
    // what still keeps the room from it: not what is repaired soon
    const cause = other ? alarms.find(one => !one.visit && one.level === 'alarm' && (one.rooms.includes(other) || one.thing === other.vav || lab.upstream(other.vav).has(one.thing))) : null;
    const [repaired, target] = [visit && time >= visit, visit && until === null ? visit : until];
    const next = [title, there, over, others.length, cause?.key, until, goal === null, undo && time - at < 30, repaired].join('|');
    if (next === key) return;
    key = next;
    box.hidden = false;
    const only = rooms.length === 1 ? rooms[0].name : null;
    const words = !rooms.length ? (visit ? '' : over ? `Done at ${clock(until)}.` : `It is done at ${clock(until)}.`)
      : until === null ? (visit && cause ? '' : `${only ?? `None of the ${rooms.length} rooms`} ${only ? 'does not get there' : 'gets there'} today.`)
        : over ? `${only ?? (missing ? `${there} of ${rooms.length} rooms` : `All ${rooms.length} rooms`)} ${only || there === 1 ? 'is' : 'are'} as wanted. It took ${long(Math.max(1, until - at))}.`
          : only ? `${only} is expected to be as wanted at ${clock(until)}.` : `${there} of ${rooms.length} rooms ${there === 1 ? 'is' : 'are'} ${near === FAR ? 'back' : 'there'}. The last one is expected at ${clock(until)}.`;
    const why = others.length > 0 && cause && make('p', {}, `${others.length === 1 ? others[0].name : `${others.length} rooms`} ${others.length === 1 ? 'stays' : 'stay'} too warm: `, make('button', { class: 'link', onclick: () => openAlarm(cause) }, cause.title), '.');
    box.replaceChildren(
      make('div', { class: 'line' }, (over || repaired) && !others.length ? icon('good') : null, make('b', {}, title), make('span', { class: 'dim' }, clock(at)), make('button', { class: 'icon', 'aria-label': 'Close', onclick: () => { follow = null; draw(); } }, make('svg', { viewBox: '0 0 24 24' }, make('path', { d: 'M7 7l10 10M17 7L7 17' })))),
      make('p', { role: 'status' }, [visit && (repaired ? `Repaired at ${clock(visit)}.` : `The technician is done at ${clock(visit)}.`), words].filter(Boolean).join(' ')), why || '',
      rooms.length > 1 && until !== null ? make('div', { class: 'steps', 'aria-hidden': true }, rooms.map((_, i) => make('i', { class: i < there ? 'on' : i >= rooms.length - missing ? 'no' : '' }))) : '',
      make('div', { class: 'acts' }, target !== null && time < target && goal === null && make('button', { class: 'main', onclick: () => runTo(target + 5) }, `Go to ${clock(target)}`), undo && time - at < 30 && make('button', { onclick: () => { follow = null; act(...undo); changed(); toast(`Undone: ${title}`); } }, 'Undo')),
    );
  };
  live.always.push(draw);
  draw();
}

const forecasts = new Map();
/** What the page can say about the action for an alarm, before a person does it. */
function forecastOf(alarm, visit = false, wait = false) {
  const at = Math.floor(now), key = `${alarm.key} ${visit} ${wait} ${lab.events.length} ${Math.floor(at / (goal !== null || speed === FAST ? 30 : 5))}`; // the whole day is simulated for it, so not at each minute
  if (!forecasts.has(key)) {
    if (forecasts.size > 40) forecasts.clear();
    const rooms = alarm.kind === 'warm' ? [alarm.thing] : alarm.rooms;
    forecasts.set(key, { rooms, ...lab.forecast(wait ? [] : [visit ? { at: at + VISIT, ...alarm.repair } : { at, ...alarm.action.event }], rooms, at) });
  }
  return forecasts.get(key);
}
const helps = ({ rooms, all, missing }) => (!rooms.length ? '' : all === null ? '' : missing ? `${rooms.length - missing} of ${rooms.length} rooms are back by ${clock(all)}.` : rooms.length === 1 ? `${rooms[0].name} is back by ${clock(all)}.` : `All ${rooms.length} rooms are back by ${clock(all)}.`);

/** When the rooms are back, if nothing else has to be done for them. */
const soon = alarm => (seen === null && (alarm.visit || alarm.level === 'notice') && !alarm.action && (alarm.kind === 'warm' || alarm.rooms.length) ? helps(forecastOf(alarm, false, true)) : '');

/** The buttons that help with an alarm. The first one is the best. */
function answers(alarm) {
  if (seen !== null) return [];
  const { action, repair, thing, fix, level } = alarm;
  const other = action || level === 'notice'; // the rooms do not wait for the technician
  const rooms = alarm.kind === 'warm' ? [alarm.thing] : alarm.rooms;
  return [
    action && { label: action.label, say: () => helps(forecastOf(alarm)), run: () => start(action.label.replace('Start', 'Started'), [action.event], rooms, { until: Math.floor(now), undo: [{ ...action.event, value: 0 }] }) },
    repair && { label: 'Send a technician', say: () => [`Repaired by ${clock(now + VISIT)}.`, helps(other ? { rooms: [] } : forecastOf(alarm, true))].filter(Boolean).join(' '), run: () => { const at = Math.floor(now); start(`Technician sent to ${thing.name}`, [{ ...repair, at: at + VISIT, sent: at, fix }], other ? [] : rooms, { visit: at + VISIT, until: at + VISIT }); } },
  ].filter(Boolean);
}

/** A technician who is done writes it down. */
function finish() {
  for (const event of lab.events) if (event.what === 'repair' && !event.logged && event.at <= now) {
    const thing = [...lab.things.values()].find(one => idOf(one) === event.id);
    lab.log(thing.guid, event.fix, 'Service team', event.at);
    event.logged = true;
    keep();
    toast(`${thing.name} is repaired.`);
    changed();
  }
}

function want(rooms, to, words) {
  const before = rooms.map(room => ({ what: 'want', id: idOf(room.unit), value: wantedOf(room) }));
  const events = rooms.map((room, i) => ({ ...before[i], value: clamp(to(room, before[i].value), 18, 27) }));
  if (events.every(({ value }, i) => value === before[i].value)) return toast('It stays between 18 and 27 °C.');
  start(rooms.length === 1 ? `${rooms[0].name} set to ${events[0].value.toFixed(1)}\u00a0°C` : `${rooms.length} rooms set ${words}`, events, rooms, { near: 0.5, undo: before });
}

// ---- The bars ----

/** The numbers of now. Each one opens its list, and the building shows the same. */
const TILES = {
  alarms: { name: 'Alarms', value: () => (alarms.length ? String(alarms.length) : 'None'), more: () => { const some = alarms.filter(one => one.level === 'alarm').length; return some ? `${some} to act on` : alarms.length ? 'to look at' : 'all in order'; }, level: () => alarms[0]?.level ?? 'good' },
  rooms: { name: 'Comfort', value: () => `${lab.served.filter(room => !isWarm(room) && !isCold(room)).length} of ${lab.served.length}`, more: () => 'rooms as wanted', level: () => (lab.served.some(isWarm) ? 'notice' : null) },
  air: { name: 'Air quality', value: () => `${Math.round(Math.max(...lab.served.map(room => is(room, 'Zone_CO2_Level_Sensor')))).toLocaleString('en-GB')} ppm`, more: () => 'highest CO₂', level: () => (lab.served.some(room => is(room, 'Zone_CO2_Level_Sensor') > 1200) ? 'notice' : null) },
  power: { name: 'Power', value: () => kilo(lab.power(minute()).grid), more: () => 'from the grid' },
  things: { name: 'Equipment', value: () => `${lab.things.size - alarms.filter(one => one.kind !== 'warm').length} of ${lab.things.size}`, more: () => 'without trouble' },
};

function drawBars() {
  const setSpeed = to => {
    [speed, goal] = [to, null];
    if (speed && now >= EVENING) now = MORNING;
    if (speed) seen = null;
    refresh();
  };
  const [play, faster, slider] = ['play', 'faster', 'slider'].map($);
  play.addEventListener('click', () => setSpeed(speed ? 0 : PLAY));
  faster.addEventListener('click', () => setSpeed(speed === FAST ? PLAY : FAST));
  slider.addEventListener('input', () => {
    seen = Number(slider.value) >= Math.floor(now) ? null : Number(slider.value);
    changed();
  });
  $('now').addEventListener('click', () => { seen = null; changed(); });
  $('date').textContent = `${new Date(DAY).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, simulated`;
  [slider.min, slider.max] = [MORNING, EVENING];
  text('always', $('time'), () => clock(minute()));
  let marked = '';
  const draw = () => {
    play.firstChild.firstChild.setAttribute('d', speed ? 'M8 5v14M16 5v14' : 'M7 5l12 7-12 7z');
    play.title = play.ariaLabel = speed ? 'Stop the clock' : 'Let the day go on';
    play.classList.toggle('main', !speed);
    document.body.classList.toggle('paused', !speed && goal === null);
    faster.setAttribute('aria-pressed', speed === FAST);
    $('now').hidden = seen === null;
    slider.value = minute();
    slider.ariaValueText = clock(minute());
    slider.style.setProperty('--part', `${scaleX(minute(), 100)}%`);
    // a dot where each trouble of the day began
    const marks = lab.watched.filter(({ kind }) => kind !== 'warm').flatMap(({ kind, since, wait }) => {
      const some = [];
      for (let at = MORNING; at <= now; at++) if (since[at] >= 0 && at - since[at] === wait) some.push(`<i style="left: ${scaleX(since[at], 100)}%; --c: var(--${kind === 'full' ? 'notice' : 'alarm'})"></i>`);
      return some;
    }).join('');
    if (marks !== marked) $('marks').innerHTML = marked = marks;
  };
  live.always.push(draw);
  draw();

  $('tiles').replaceChildren(...Object.entries(TILES).map(([key, { name, value, more, level }]) => {
    const button = make('button', { 'data-list': key }, make('span', { class: 'name' }, name), text('always', make('b'), value), text('always', make('small'), more));
    if (level) { const mark = () => { button.dataset.level = level() ?? ''; }; live.always.push(mark); mark(); }
    return button;
  }));
  document.querySelectorAll('[data-list]').forEach(button => button.addEventListener('click', () => show(list === button.dataset.list && !chosen ? null : button.dataset.list)));
  $('back').addEventListener('click', () => show(list));
  $('close').addEventListener('click', () => show(null));
  addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('side').hidden) show(chosen ? list : null);
    const writes = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) && event.target.type !== 'checkbox' && event.target.type !== 'range';
    if (event.key === '/' && !writes && !event.ctrlKey && !event.metaKey) { event.preventDefault(); show('find'); }
  });
  // the arrow keys go through the rows of a list
  $('details').addEventListener('keydown', event => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !event.target.matches('.pick, [type=search], [type=checkbox]')) return;
    const rows = [...$('details').querySelectorAll('button.pick')];
    const from = rows.indexOf(event.target.closest('.row')?.querySelector('button.pick') ?? event.target);
    event.preventDefault();
    (rows[from + step] ?? (step < 0 ? $('details').querySelector('[type=search]') : null))?.focus();
  });
}

/** The storeys, each with its rooms that are not as wanted, and what is shown of the ducts, pipes and cables. */
function drawLevels() {
  const names = [...lab.file.byType('IfcBuildingStorey')].sort((a, b) => a.Elevation - b.Elevation).map(one => one.Name);
  const pick = (name, number, rooms) => {
    const badge = make('i', { class: 'badge' });
    const button = make('button', { onclick: () => { floor = number; view.floor(); refresh(); } }, make('span', {}, name), badge);
    const draw = () => {
      const count = rooms.filter(isWarm).length;
      if (badge.textContent !== String(count || '')) badge.textContent = count || '';
      badge.title = count ? `${counted(count, 'room')} too warm` : '';
      button.setAttribute('aria-pressed', floor === number);
    };
    live.always.push(draw);
    draw();
    return button;
  };
  const layer = (key, name) => {
    const button = make('button', { class: 'layer', onclick: () => { const some = floor === null ? layers.all : layers.one; if (!some.delete(key)) some.add(key); refresh(); view.paint(); } }, make('i', { class: key }), name);
    const draw = () => button.setAttribute('aria-pressed', (floor === null ? layers.all : layers.one).has(key));
    live.always.push(draw);
    draw();
    return button;
  };
  $('levels').replaceChildren(
    make('div', { class: 'storeys', role: 'group', 'aria-label': 'Storeys' }, pick('Whole building', null, []), names.map((name, i) => pick(name, i, lab.served.filter(room => room.storey === name))).reverse()),
    make('div', { class: 'layers', role: 'group', 'aria-label': 'Show' }, layer('air', 'Air ducts'), layer('water', 'Water pipes'), layer('cables', 'Cables')),
    make('button', { class: 'desk', onclick: () => { chooseDesk(); } }, make('svg', { class: 'icon', viewBox: '0 0 24 24' }, make('path', { d: 'M4 5h16v10H4zM9 19h6M12 15v4' })), 'Control room'),
  );
}

// ---- The panel: a list, or one thing ----

/** Opens a list, or closes the panel. */
function show(name) {
  [chosen, list, trace] = [null, name, null];
  if (LOOK_OF[name] && look !== LOOK_OF[name]) { look = LOOK_OF[name]; drawLegend(); }
  if (name !== 'rooms') ticked.clear();
  drawSide();
  view.paint();
  refresh();
  if (name === 'find') $('details').querySelector('input').focus();
}

function choose(what, { way = null, open = null } = {}) {
  if (!what) return chosen || list ? show(chosen ? list : null) : undefined;
  [chosen, trace, opened] = [what, way, open];
  drawSide();
  view.paint();
  refresh();
}

function openAlarm(alarm) { choose(alarm.kind === 'warm' ? { room: alarm.thing } : { thing: alarm.thing }, { way: 'feeds' }); }

/** The place where all signals come together. */
function chooseDesk() {
  choose({ thing: lab.desk }, { way: 'signal' });
  view.zoom(lab.desk.guid);
}

const LISTS = { alarms: ['Alarms', listAlarms], rooms: ['Comfort', listRooms], air: ['Air quality', listAir], power: ['Power', listPower], things: ['Equipment', listThings], find: ['Find', listFind], sources: ['Sources', listSources] };
let drawn = null; // what the panel shows
function drawSide() {
  const [side, details] = [$('side'), $('details')];
  const what = chosen ? chosen.room ?? chosen.thing ?? chosen.guid : list;
  const focus = side.contains(document.activeElement) ? document.activeElement.dataset.key ?? '' : null;
  live.side.length = 0;
  side.hidden = !what;
  if (what) details.before($('follow')); else $('day').before($('follow')); // near the button that was pressed
  $('back').hidden = !chosen || !list;
  document.querySelectorAll('[data-list]').forEach(button => button.setAttribute('aria-pressed', !chosen && button.dataset.list === list));
  const [title, parts] = chosen ? drawThing() : list ? [LISTS[list][0], LISTS[list][1]()] : ['', []];
  const top = what === drawn ? details.scrollTop : 0;
  $('title').textContent = $('title').title = title;
  details.replaceChildren(...parts.flat(Infinity).filter(Boolean));
  details.scrollTop = top;
  if (focus !== null && what) (details.querySelector(`[data-key="${CSS.escape(focus)}"]`) ?? $('title')).focus({ preventScroll: true });
  if (Boolean(drawn) !== Boolean(what)) view.home();
  drawn = what;
}

/** A row of a list. What is at its right changes with the time, and the building shows which one is under the pointer. */
function row({ name, more, value, color, open, one, extra, ...rest }) {
  const dot = color && make('i', { class: 'dot' });
  if (dot) {
    const draw = () => dot.style.setProperty('--c', color());
    live.side.push(draw);
    draw();
  }
  const point = one && { onpointerenter: () => view.point(one), onpointerleave: () => view.point(null), onfocus: () => view.point(one), onblur: () => view.point(null) };
  return make('button', { class: 'pick', onclick: open, ...point, ...rest }, dot, make('span', { class: 'name' }, name, more && make('span', { class: 'dim' }, ` ${more}`)), extra, value && text('side', make('span', { class: 'value' }), value));
}

/** The day of a room in one line: how far it was from what is wanted, or its CO₂. */
function strip(room, kind) {
  const one = make('i', { class: 'strip', 'aria-hidden': true });
  let last = '';
  const draw = () => {
    const until = Math.floor(minute() / 10);
    const key = `${until} ${lab.events.length}`;
    if (key === last) return;
    last = key;
    const colors = [];
    for (let at = MORNING; at <= until * 10; at += 20) colors.push(LOOKS[kind].color(room, at));
    one.style.background = `linear-gradient(90deg, ${colors.join(', ')}) no-repeat 0 / ${scaleX(until * 10, 100)}% 100%, var(--fill)`;
  };
  live.side.push(draw);
  draw();
  return one;
}

/** A part of the panel that a person can fold. It stays as it was left, also for the next thing. */
const folds = new Map([['more', false], ['built', false], ['saves', false]]);
const fold = (name, title, ...children) => {
  const one = make('details', { open: folds.get(name) ?? true, ontoggle: () => folds.set(name, one.open) }, make('summary', { 'data-key': `fold-${name}` }, title), children);
  return one;
};

/** What needs a person now. The panel is made again only if other alarms are there, so that it holds still while the time goes on. */
function watchAlarms() {
  const next = lab.alarms(minute());
  const key = some => some.map(one => `${one.key} ${one.level} ${one.action?.label} ${one.visit?.at} ${Boolean(one.repair)}`).join('|');
  const same = key(next) === key(alarms);
  const fresh = next.filter(one => one.level === 'alarm' && !alarms.some(other => other.key === one.key));
  alarms = next;
  if (same) return;
  document.title = `${alarms.length ? `(${alarms.length}) ` : ''}Harbour Lab, building management`;
  if (speed && fresh.length) toast(`${fresh[0].title}.`);
  if ((chosen || list === 'alarms') && !$('details').querySelector('form:not([hidden])')) drawSide();
}

const effectOf = ({ rooms, kind, level, visit }) => (kind === 'warm' ? '' : rooms.length ? `${counted(rooms.length, 'room')} too warm.` : level === 'alarm' ? 'No room is too warm yet.' : kind === 'stopped' ? '' : 'No room is too warm.') + (visit ? ` Technician there until ${clock(visit.at)}.` : '');

function listAlarms() {
  const at = one => alarms.find(other => other.key === one.key) ?? one;
  const past = lab.history(minute());
  return [
    seen !== null && make('p', { class: 'dim' }, `This is how it was at ${clock(seen)}.`),
    alarms.length ? alarms.map(one => {
      const some = answers(one);
      return make('section', { class: `trouble ${one.level}` },
        make('button', { class: 'pick', 'data-key': one.key, onclick: () => openAlarm(at(one)), onpointerenter: () => view.point(one.thing), onpointerleave: () => view.point(null) }, icon(one.level), make('span', { class: 'name' }, make('b', {}, one.title), text('side', make('small'), () => [effectOf(at(one)) || at(one).text, soon(at(one))].filter(Boolean).join(' '))), make('span', { class: 'value' }, clock(one.since))),
        some.length > 0 && make('div', { class: 'acts' }, make('button', { class: one.level === 'alarm' ? 'main' : '', onclick: some[0].run }, some[0].label)),
        text('side', make('small', { class: 'then' }), () => answers(at(one))[0]?.say() ?? ''));
    }) : make('p', { class: 'fine' }, icon('good'), 'No alarms. All devices do what they are asked.'),
    past.length > 0 && make('h3', {}, 'Today'),
    make('ol', { class: 'past' }, past.map(({ at: when, thing, level, what, who: by }) => make('li', {}, make('time', {}, clock(when)), make('i', { class: `dot ${level ?? 'did'}` }), make('span', { class: 'name' }, make('button', { class: 'link', onclick: () => choose(thing.unit ? { room: thing } : { thing }) }, what), by && make('small', {}, by))))),
    (lab.events.length > 0 || now > START + 10) && make('button', { class: 'link', onclick: startOver }, 'Start this day over'),
  ];
}

const byStorey = () => [...new Set(lab.served.map(room => room.storey))].reverse().map(storey => [storey, lab.served.filter(room => room.storey === storey)]);

function listRooms() {
  const tick = (some, label) => {
    const box = make('input', { type: 'checkbox', 'aria-label': label, 'data-key': `tick ${label}`, onchange: () => { for (const room of some) if (box.checked) ticked.add(room); else ticked.delete(room); drawSide(); } });
    const count = some.filter(room => ticked.has(room)).length;
    [box.checked, box.indeterminate] = [count === some.length, count > 0 && count < some.length];
    return box;
  };
  const some = [...ticked];
  const step = by => () => want(some, (_, value) => value + by, `${Math.abs(by)}° ${by < 0 ? 'cooler' : 'warmer'}`);
  return [
    ...byStorey().flatMap(([storey, rooms]) => [make('h3', { class: 'row' }, tick(rooms, `All of ${storey.toLowerCase()}`), storey),
      ...rooms.map(room => make('div', { class: 'row' }, tick([room], room.name), row({ name: room.name, one: room, extra: strip(room, 'warmth'), 'data-key': room.node, value: () => lab.say(lab.point(room.unit, 'Zone_Air_Temperature_Sensor'), minute()), open: () => choose({ room }) })))]),
    some.length && seen === null ? make('div', { class: 'bulk' }, make('b', {}, counted(some.length, 'room')), make('button', { onclick: step(-0.5), 'aria-label': 'Half a degree cooler', 'data-key': 'cooler' }, '− 0.5°'), make('button', { onclick: step(0.5), 'aria-label': 'Half a degree warmer', 'data-key': 'warmer' }, '+ 0.5°'), make('button', { onclick: () => want(some, room => room.wanted, 'as designed'), 'data-key': 'designed' }, 'As designed'))
      : make('p', { class: 'dim end' }, 'Tick rooms to change them together.'),
  ];
}

function listAir() {
  const co2 = room => is(room, 'Zone_CO2_Level_Sensor');
  return [make('p', { class: 'dim' }, 'CO₂ says if enough fresh air comes. Below 1,000 ppm is good.'),
    ...[...lab.served].sort((a, b) => co2(b) - co2(a)).map(room => row({ name: room.name, one: room, extra: strip(room, 'co2'), 'data-key': room.node, value: () => lab.say(lab.point(room.unit, 'Zone_CO2_Level_Sensor'), minute()), open: () => choose({ room }, { open: lab.point(room.unit, 'Zone_CO2_Level_Sensor') }) }))];
}

function listPower() {
  const the = name => [...lab.things.values()].find(thing => lab.isA(thing, name));
  const [meter, solar] = [the('Building_Electrical_Meter'), the('Inverter')];
  const power = () => lab.power(minute());
  const share = make('div', { class: 'share' }, make('i'), make('i'));
  const draw = () => { const { grid, used } = power(); share.style.setProperty('--part', `${clamp(1 - grid / used) * 100}%`); };
  live.side.push(draw);
  draw();
  const uses = power().uses.map(({ name, things }, i) => {
    const value = () => power().uses[i].value;
    const bar = make('i', { class: 'amount' }, make('i'));
    const size_ = () => bar.style.setProperty('--part', `${clamp(value() / power().used) * 100}%`);
    live.side.push(size_);
    size_();
    const more = [make('span', { class: 'name' }, name), bar, text('side', make('span', { class: 'value' }), () => kilo(value()))];
    return things.length ? make('button', { class: 'pick', 'data-key': name, onclick: () => choose({ thing: things[0].whole ?? things[0] }) }, more) : make('div', { class: 'pick' }, more);
  });
  const facts = [['Bought today', () => `${Math.round(lab.energy(minute()).bought)} kWh`], ['From the roof today', () => `${Math.round(lab.energy(minute()).solar)} kWh`], ['Highest from the grid', () => { const { peak, peakAt } = lab.energy(minute()); return `${kilo(peak)} at ${clock(peakAt)}`; }]];
  return [
    make('div', { class: 'both' }, make('div', {}, text('side', make('b'), () => kilo(Math.max(0, power().used - power().grid))), make('small', {}, 'from the roof')), make('div', {}, text('side', make('b'), () => kilo(power().grid)), make('small', {}, 'from the grid'))), share,
    make('h3', {}, 'Where it goes'), ...uses,
    make('h3', {}, 'From the grid today'), chart(mainPoint(meter)),
    make('dl', {}, facts.map(([name, say]) => make('div', {}, make('dt', {}, name), text('side', make('dd'), say)))),
    make('div', { class: 'acts' }, make('button', { onclick: () => choose({ thing: meter }) }, 'Meter'), make('button', { onclick: () => choose({ thing: solar }) }, 'Solar inverter')),
  ];
}

const rowOf = (thing, part = false) => {
  const point = mainPoint(thing);
  return row({ class: `pick ${part ? 'part' : ''}`, one: thing, name: thing.name, more: /-\d/.test(thing.name) && (thing.room?.name ?? named(thing.kind).replace('Condensing natural gas b', 'B')), color: () => stateColor(thing), value: point && (() => (runs(thing) === false ? 'Off' : point.unit ? lab.say(point, minute()) : 'On')), 'data-key': thing.node, open: () => choose({ thing }) });
};

function listThings() {
  const byName = (a, b) => a.name.localeCompare(b.name);
  const all = [...lab.things.values()];
  const more = [{ name: 'Weather', things: all.filter(thing => lab.isA(thing, 'Weather_Station')) }, { name: 'Controls', things: [lab.desk, ...all.filter(thing => thing.controls.length)] }];
  return [...['Supply air', 'Chilled water', 'Hot water', 'Electricity'].map(name => lab.systems.find(system => system.name === name)).filter(Boolean), ...more].flatMap(({ name, things }) => [make('h3', {}, name),
    ...things.filter(thing => name !== 'Hot water' || !thing.zones.length).sort(byName).flatMap(thing => [rowOf(thing), ...[...thing.parts].sort(byName).map(part => rowOf(part, true))])]);
}

let asked = ''; // what a person looks for
function listFind() {
  const found = make('div', { class: 'found' });
  const draw = () => {
    const words = asked.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (...some) => { const all = some.filter(Boolean).join(' ').toLowerCase(); return words.every(word => all.includes(word)); };
    const rooms = lab.rooms.filter(room => fits(room.name, room.number, room.storey, 'room'));
    const things = [...lab.things.values()].filter(thing => fits(thing.name, named(thing.kind), thing.room?.name, thing.whole?.name));
    found.replaceChildren(...(words.length ? [
      ...(rooms.length ? [make('h3', {}, 'Rooms'), ...rooms.slice(0, 8).map(room => row({ name: room.name, more: room.number, one: room.unit && room, value: room.unit && (() => lab.say(lab.point(room.unit, 'Zone_Air_Temperature_Sensor'), minute())), open: () => { choose({ room }); view.zoom(room.guid); } }))] : []),
      ...(things.length ? [make('h3', {}, 'Equipment'), ...things.slice(0, 12).map(thing => rowOf(thing))] : []),
      ...(rooms.length || things.length ? [] : [make('p', { class: 'dim' }, `Nothing here is called "${asked}". Try "pump", "damper" or "1.07".`)]),
    ] : [make('p', { class: 'dim' }, 'A room, a device or a number, such as "training", "pump" or "1.07".')]));
  };
  const field = make('input', { type: 'search', placeholder: 'Room or device', 'aria-label': 'Find a room or a device', value: asked, 'data-key': 'find', autocomplete: 'off', oninput: () => { asked = field.value; draw(); }, onkeydown: event => { if (event.key === 'Enter') found.querySelector('.pick')?.click(); } });
  draw();
  return [field, found];
}
function listSources() {
  const { versions } = lab;
  const save = (name, content) => { const link = make('a', { download: name, href: URL.createObjectURL(new Blob([content])) }); link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); };
  const source = (name, facts, words) => [make('div', { class: 'pick' }, make('b', { class: 'name' }, name), make('span', { class: 'value' }, facts)), make('p', { class: 'dim' }, words)];
  const layer = version => lab.file.layers.find(({ name }) => name === version.layer)?.title;
  return [
    ...source('.ifcdata', `${lab.file.count.toLocaleString('en-GB')} objects, ${size(lab.bytes.length)}`, 'What was built: rooms, devices with their maker and warranty, and which duct or pipe goes where. The work on them goes into it too.'),
    ...source('Brick graph', `${lab.statements.toLocaleString('en-GB')} statements`, `What each of the ${lab.things.size} devices does, what feeds what, and ${[...lab.things.values()].reduce((sum, thing) => sum + thing.points.length, 0)} points with their units.`),
    ...source('Time series', `${lab.series.size} series`, 'The values, one for each minute. Here they are simulated, with three faults. In a real building this is the database of the controllers.'),
    make('div', { class: 'acts' }, make('button', { onclick: () => save('facility.ifcdata', lab.bytes) }, 'Save the .ifcdata'), make('button', { onclick: () => save('facility.ifc', lab.file.toIfc()) }, 'Save as .ifc'),
      (lab.saves.length > 0 || lab.events.length > 0) && make('button', { onclick: startOver }, 'Undo all I did here')),
    fold('saves', 'What was saved in the .ifcdata', versions.map((version, i) => make('div', { class: 'pick' }, make('span', { class: 'name' }, version.actions.map(({ what }) => what).filter(Boolean).join(', ') || (i ? 'Changed the layers' : 'Links to the Brick graph'), make('small', { class: 'dim' }, `${version.who || 'Unknown'}${layer(version) ? `, layer ${layer(version)}` : ''}`)), make('span', { class: 'value' }, i ? `+${size(version.size - versions[i - 1].size)}` : size(version.size)))).reverse()),
  ];
}

// ---- One thing ----

const chip = one => {
  const thing = one.unit ? null : one;
  const dot = make('i', { class: 'dot' });
  const draw = () => dot.style.setProperty('--c', thing ? stateColor(thing) : LOOKS.warmth.color(one));
  live.side.push(draw);
  draw();
  return make('button', { class: 'chip', onclick: () => choose(thing ? { thing } : { room: one }, { way: trace }), onpointerenter: () => view.point(one), onpointerleave: () => view.point(null) }, dot, one.name);
};

/** What gives something to a thing, step by step: one step is one `brick:feeds`. */
function steps(thing) {
  const [found, rows] = [new Set([thing, ...thing.parts]), []];
  for (let some = [thing, ...thing.parts]; ; ) {
    const next = [...new Set(some.flatMap(one => [one, ...(rows.length ? one.parts : [])]).flatMap(one => one.fedBy))].filter(one => !found.has(one) && !found.has(one.whole));
    if (!next.length) return rows;
    next.forEach(one => found.add(one));
    rows.push(next.sort((a, b) => a.name.localeCompare(b.name)));
    some = next;
  }
}

/** The devices whose signal goes through a cable, or through what they are chosen with. */
function signalsOf({ room, thing, guid }) {
  const all = [...lab.things.values()].filter(one => one.points.length);
  if (room) return room.unit ? [room.unit, room.vav] : room.devices.filter(one => one.points.length);
  if (thing === lab.desk) return all;
  if (thing) return thing.controls.length ? thing.controls : [thing, ...thing.parts].filter(one => one.points.length);
  return all.filter(one => lab.signal(one.guid).includes(guid));
}

/** The most important thing about a room, in words. */
function verdict(room) {
  const gap = lab.gap(room, minute());
  return Math.abs(gap) <= FAR ? ['good', 'As wanted'] : gap > 0 ? ['warm', `${gap.toFixed(1)}° too warm`] : ['cold', `${(-gap).toFixed(1)}° too cold`];
}
const hero = (...some) => make('div', { class: 'hero' }, some.filter(Boolean).map(([say, words]) => make('div', {}, text('side', make('b'), say), typeof words === 'function' ? words() : make('small', {}, words))));

function drawThing() {
  const { room } = chosen;
  const thing = room ? room.vav : chosen.thing;
  const guid = room?.guid ?? thing?.guid ?? chosen.guid;
  const built = lab.built(thing?.guid ?? guid);
  const where = thing && !room ? lab.rooms.find(one => one.node === thing.place) : null;
  const about = room ? `Room ${room.number}, ${room.storey.toLowerCase()}. ${Math.round(room.area)} m²${room.people ? `, ${counted(room.people, 'seat')}` : ''}.`
    : thing ? `${named(thing.kind)}${thing.whole ? ` in ${thing.whole.name}` : ''}. ${where && where !== thing.room ? where.name : thing.room?.name ?? built.storey}.` : `${built.storey}.`;
  const parts = [make('p', { class: 'dim' }, about)];

  const trouble = alarms.find(one => one.thing === (room ?? thing)) ?? (room && (alarms.find(one => one.thing === room.vav) ?? alarms.find(one => one.rooms.includes(room))));
  if (trouble) parts.push(drawTrouble(trouble, room));

  // The numbers that a person came for, and what can be changed
  const points = inOrder(room ? [...room.unit?.points ?? [], ...room.vav?.points ?? []] : thing?.points ?? []);
  if (room?.unit) {
    const say = () => { const one = make('small'); const draw = () => { [one.className, one.textContent] = verdict(room); }; live.side.push(draw); draw(); return one; };
    parts.push(hero([() => lab.say(lab.point(room.unit, 'Zone_Air_Temperature_Sensor'), minute()), say], [() => lab.say(lab.point(room.unit, 'Zone_CO2_Level_Sensor'), minute()), 'CO₂'], [() => `${is(room, 'Occupancy_Count_Sensor')} of ${room.people}`, 'seats taken']));
    const step = by => () => want([room], (_, value) => value + by);
    if (seen === null) parts.push(make('div', { class: 'want' }, make('span', {}, 'Wanted'), wantedOf(room) !== room.wanted && make('button', { class: 'link', onclick: () => want([room], () => room.wanted) }, `Back to ${room.wanted}°`),
      make('button', { class: 'round', onclick: step(-0.5), 'aria-label': 'Half a degree cooler', 'data-key': 'cooler' }, '−'), text('side', make('output'), () => `${wantedOf(room, minute()).toFixed(1)}\u00a0°C`), make('button', { class: 'round', onclick: step(0.5), 'aria-label': 'Half a degree warmer', 'data-key': 'warmer' }, '+')));
  } else if (thing) {
    const main = mainPoint(thing), status = lab.point(thing, 'On_Off_Status');
    const reads = signalsOf(chosen).flatMap(one => one.points), gives = reads.filter(point => /(Command|Setpoint)$/.test(point.kind));
    if (thing.controls.length || thing === lab.desk) parts.push(hero([() => String(new Set(signalsOf(chosen)).size), 'devices'], [() => String(reads.length - gives.length), 'values read'], [() => String(gives.length), 'commands given']));
    else if (main) parts.push(hero(status && [() => (runs(thing) ? 'Runs' : troubleOf(thing) ? 'Stopped' : 'Off'), 'now'], main.unit && [() => lab.say(main, minute()), main.label.toLowerCase()]));
    if (lab.isA(thing, 'Pump') && seen === null) parts.push(drawSwitch(thing));
  }

  const cable = lab.wires.has(guid), flows = room ? room.ends.length > 0 : thing ? !thing.controls.length && thing !== lab.desk && (thing.feeds.length > 0 || thing.fedBy.length > 0 || thing.parts.length > 0) : !cable;
  const toggle = (name, words, title) => make('button', { 'data-key': name, 'aria-pressed': trace === name, title, onclick: () => { trace = trace === name ? null : name; drawSide(); view.paint(); } }, words);
  parts.push(make('div', { class: 'acts only3d' }, (room || thing) && make('button', { onclick: () => view.zoom(guid) }, 'Zoom in'),
    flows && toggle('feeds', 'Connections', 'Show only what comes to it and what goes from it'), (cable || room?.unit || signalsOf(chosen).length > 0) && toggle('signal', 'Signal', 'Show its cables to the control room')));

  // All values, each with its day
  const first = trouble?.kind === 'stuck' && trouble.thing === thing ? points.find(point => point.kind === 'brick:Damper_Position_Sensor') : points.find(point => point.unit) ?? points[0];
  if (opened === null) opened = first;
  const values = points.map(point => [point, room?.unit && point.kind === 'brick:Target_Zone_Air_Temperature_Setpoint' ? null : drawPoint(point, points, thing)]).filter(([, one]) => one);
  const main = ([point], i) => i < 4 || point === first || point === opened;
  parts.push(...values.filter(main).flatMap(([, one]) => one));
  const more = values.filter((one, i) => !main(one, i));
  if (more.length) parts.push(fold('more', 'More values', more.map(([, one]) => one)));

  const links = [];
  const chain = (words, rows) => rows.some(some => some.length) && links.push(make('ol', { class: 'chain' }, words && make('li', { class: 'dim' }, words), rows.filter(some => some.length).map(some => make('li', {}, some.map(chip)))));
  if (thing === lab.desk) chain('The automation panels', [[...lab.things.values()].filter(one => one.controls.length)]);
  else if (thing?.controls.length) chain('Reads and controls', [[...new Set(thing.controls.map(one => one.room ?? one))]]);
  else if (thing) {
    const serves = room ? [] : [...new Set([thing, ...lab.downstream(thing)].flatMap(one => (one.zones.length ? [one.room] : [])))];
    chain(room ? 'What serves this room' : 'What feeds it', [...(room ? [[thing]] : []), ...steps(thing)]);
    if (!room) chain('What it feeds', [thing.feeds.filter(one => !one.zones.length || !serves.length), serves]);
    if (!room) chain('Parts', [thing.parts]);
  } else if (room) chain('In this room', [room.devices]);
  else if (cable) chain('Has the signals of', [signalsOf(chosen).map(one => one.room ?? one).filter((one, i, all) => all.indexOf(one) === i)]);
  else {
    const along = lab.ways([chosen.guid]);
    const devices = [...new Set([...along].map(one => lab.byGuid.get(one)).filter(one => one && !one.zones.length).map(one => one.whole ?? one))].sort((a, b) => a.name.localeCompare(b.name));
    chain(null, [devices, lab.served.filter(one => one.ends.some(end => along.has(end)))]);
  }
  if (thing?.panel || room?.unit) chain('Read and controlled by', [[thing.panel, lab.desk]]);
  if (thing && !room && thing !== lab.desk && !thing.panel && !thing.controls.length && thing.whole?.panel) chain('Read and controlled by', [[thing.whole.panel, lab.desk]]);
  if (links.length) parts.push(fold('feeds', 'Connected to', links));

  if (thing && !room) parts.push(drawWork(thing, trouble));
  const facts = room ? [...(room.glass.length ? [['Windows', `${room.glass.length} to the ${[...new Set(room.glass.map(({ side }) => side.toLowerCase()))].join(' and ')}, ${Math.round(room.glass.reduce((sum, { area }) => sum + area, 0))} m²`]] : []), ...(thing ? [['Air volume box', thing.name], ...built.facts] : [])] : built.facts;
  if (facts.length) parts.push(fold('built', 'As built', make('dl', {}, facts.map(([name, value]) => make('div', {}, make('dt', {}, name), make('dd', {}, value))))));
  return [room ? room.name : built.name, parts];
}

/** What is wrong, what it does to the rooms, and what helps. */
function drawTrouble(trouble, room) {
  const own = room && trouble.thing !== room;
  const now_ = () => alarms.find(one => one.key === trouble.key) ?? trouble;
  const said = own ? [] : answers(trouble);
  return make('section', { class: `trouble ${trouble.level}` }, make('b', {}, icon(trouble.level), own ? `Because of ${trouble.thing.name}` : trouble.title, make('span', { class: 'value' }, `since ${clock(trouble.since)}`)),
    text('side', make('p'), () => (own ? `${now_().title}.` : `${now_().text} ${effectOf(now_()).replace(/^(1 room) too/, '$1 is too').replace(/^(\d+ rooms) too/, '$1 are too')}`)),
    !own && trouble.action && seen === null && text('side', make('p'), () => { const { without, with: after } = forecastOf(now_().action ? now_() : trouble); return without.count > after.count ? `If nobody acts, ${without.count === lab.served.length ? `all ${without.count} rooms` : counted(without.count, 'room')} will be too warm by ${clock(without.at)}.` : ''; }),
    said.length > 0 && make('ol', { class: 'todo' }, said.map((one, i) => make('li', {}, make('button', { class: i ? '' : 'main', 'data-key': `answer ${i}`, onclick: one.run }, one.label), text('side', make('small'), () => answers(now_())[i]?.say() ?? '')))),
    !own && text('side', make('p'), () => soon(now_())),
    own && make('div', { class: 'acts' }, make('button', { onclick: () => openAlarm(now_()) }, `Go to ${trouble.thing.name}`)));
}

/** Switches a pump by hand. If rooms depend on it, the page says so first. */
function drawSwitch(thing) {
  const on = Boolean(lab.value(lab.point(thing, 'On_Off_Command'), now));
  const event = { what: 'switch', id: idOf(thing), value: Number(!on) };
  const turn = () => start(`${thing.name} switched ${on ? 'off' : 'on'}`, [event], [], { until: Math.floor(now), undo: [{ ...event, value: Number(on) }] });
  const ask = make('section', { class: 'trouble notice', hidden: true });
  const button = make('button', { role: 'switch', class: 'switch', 'aria-checked': on, 'aria-label': `${thing.name} is switched on`, 'data-key': 'switch', onclick: () => {
    const { worse } = lab.forecast([{ at: Math.floor(now), ...event }], [], now);
    if (!on || worse.with <= worse.without + 1) return turn();
    ask.replaceChildren(make('b', {}, icon('notice'), 'Rooms depend on it'), make('p', {}, `Without it ${counted(worse.with, 'room')} will be too warm at ${clock(worse.at)}. If it stays on: ${worse.without || 'none'}.`), make('div', { class: 'acts' }, make('button', { onclick: turn }, 'Switch it off'), make('button', { class: 'main', onclick: () => { ask.hidden = true; button.focus(); } }, 'Leave it on')));
    ask.hidden = false;
  } }, make('i'));
  return [make('div', { class: 'want' }, make('span', {}, 'Switched on'), button), ask];
}

/** A value, and its day if a person opens it. */
function drawPoint(point, points, thing) {
  const open = opened === point;
  const goal = { Zone_Air_Temperature_Sensor: 'Target_Zone_Air_Temperature_Setpoint', Supply_Air_Flow_Sensor: 'Supply_Air_Flow_Setpoint', Damper_Position_Sensor: 'Damper_Position_Command', Supply_Air_Temperature_Sensor: 'Supply_Air_Temperature_Setpoint' }[point.kind.slice(6)];
  const wanted = goal && points.find(one => one.kind === `brick:${goal}`);
  const line = wanted ? { name: 'Wanted', values: lab.series.get(wanted.series), say: at => lab.say(wanted, at) } : thing.limit && { name: 'Limit', values: new Float32Array(24 * 60).fill(thing.limit), say: () => lab.format(point, thing.limit) };
  return [row({ name: point.label, value: () => lab.say(point, minute()), 'data-key': point.series, 'aria-expanded': open, open: () => { opened = open ? false : point; drawSide(); } }), ...(open ? [chart(point, line)] : [])];
}

function drawWork(thing, trouble) {
  const done = lab.work(thing.guid);
  const form = make('form', { hidden: true, onsubmit: event => {
    event.preventDefault();
    const { what, name, fixes } = form.elements;
    who = name.value.trim();
    lab.log(thing.guid, what.value.trim(), who, now);
    if (fixes?.checked) act({ what: 'repair', id: idOf(thing), sent: Math.floor(now), logged: true });
    keep();
    toast('The work is saved.');
    form.hidden = true;
    measure();
    changed();
  } }, make('label', {}, 'What was done', make('textarea', { name: 'what', required: true }, trouble?.fix ?? '')), make('label', {}, 'By', make('input', { name: 'name', required: true, value: who, autocomplete: 'name' })),
  trouble && make('label', { class: 'check' }, make('input', { type: 'checkbox', name: 'fixes', checked: true }), 'This repairs it'), make('div', { class: 'acts' }, make('button', { class: 'main' }, 'Save work')));
  const button = make('button', { onclick: () => { form.hidden = false; button.hidden = true; form.elements.what.focus(); } }, 'Log work');
  return fold('work', 'Work on it',
    make('ol', { class: 'work' }, done.length ? done.map(({ what, when }) => make('li', {}, make('small', {}, new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })), what)) : make('li', { class: 'dim' }, 'Nobody wrote down any work yet.')), make('div', { class: 'acts' }, button), form);
}

let toasted;
function toast(words) {
  $('toast').textContent = words;
  clearTimeout(toasted);
  toasted = setTimeout(() => { $('toast').textContent = ''; }, 6000);
}

// ---- The system as a drawing, made from what feeds what ----

function drawSystem() {
  live.system.length = 0;
  const things = [...lab.things.values()];
  const the = name => things.filter(thing => lab.isA(thing, name));
  const [ahu] = the('AHU');
  const part = name => ahu.parts.find(one => lab.isA(one, name));
  // the way of the supply air through the unit: back from the supply fan
  const line = [part('Supply_Fan')];
  for (let one; (one = line[0].fedBy.find(other => other.whole === ahu && !lab.isA(other, 'Return_Fan'))); ) line.unshift(one);
  const [first, step_] = [286, 42.5], bottom = first + lab.served.length * step_ + 4;
  const svg = make('svg', { viewBox: `0 0 900 ${bottom}`, role: 'group', 'aria-label': 'The system: what feeds what' });
  const [lines, nodes] = [make('g'), make('g')];
  svg.append(lines, nodes);
  const button = (one, ...children) => {
    const open = () => choose(one.unit ? { room: one } : { thing: one });
    return make('g', { role: 'button', tabindex: 0, onclick: open, onkeydown: event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); open(); } } }, children);
  };
  /** A box for a device or a room. A flat one has its value at the right, not below the name. */
  const node = (one, x, y, w, h, label = one.name) => {
    const flat = h < 50;
    const point = one.unit ? lab.point(one.unit, 'Zone_Air_Temperature_Sensor') : mainPoint(one);
    const line = flat ? y + h / 2 + 5 : y + 23;
    const dot = make('circle', { cx: x + 14, cy: line - 5, r: 5 });
    const value = make('text', { class: 'value soft', x: flat ? x + w - 10 : x + 27, y: flat ? line : y + 42, 'text-anchor': flat ? 'end' : 'start' });
    const group = button(one, make('rect', { x, y, width: w, height: h, rx: 10 }), dot, make('text', { x: x + 27, y: line }, label), value);
    text('system', value, () => (!one.unit && runs(one) === false ? 'Off' : point?.unit ? lab.say(point, minute()) : point ? 'On' : ''));
    const draw = () => {
      dot.setAttribute('fill', one.unit ? LOOKS.warmth.color(one) : stateColor(one));
      const trouble = troubleOf(one);
      group.setAttribute('class', trouble ? `trouble ${trouble.level}` : '');
      group.setAttribute('aria-pressed', isChosen(one));
    };
    live.system.push(draw);
    draw();
    nodes.append(group);
  };
  const pipe = (d, color, flows) => {
    const flow = make('path', { d, class: 'flow', style: `--c: var(${color})` });
    lines.append(make('path', { d, class: 'halo' }), make('path', { d, class: 'line', style: `--c: var(${color})` }), flow);
    const draw = () => flow.classList.toggle('still', !flows());
    live.system.push(draw);
    draw();
  };
  const say = (x, y, words) => nodes.append(make('text', { class: 'soft', x, y }, words));
  const air = () => runs(part('Supply_Fan'));

  // The air unit at the top: the return air above, the supply air below, and the wheel in both
  const [step, wide, tall] = [144, 128, 54];
  const [above, below] = [46, 142];
  const at = i => 26 + i * step;
  const last = line.length - 1;
  const wheel = line.findIndex(one => lab.isA(one, 'Heat_Wheel'));
  const names = { Outside_Damper: 'Outside air', Final_Filter: 'Filter', Heating_Coil: 'Heating', Cooling_Coil: 'Cooling', Supply_Fan: 'Supply fan', Return_Fan: 'Return fan', Exhaust_Damper: 'Exhaust air', Heat_Wheel: 'Heat wheel' };
  const short = one => names[one.kind.slice(6)] ?? one.name;
  nodes.append(make('rect', { class: 'case', x: 10, y: 8, width: 880, height: 202, rx: 22 }));
  const title = button(ahu, make('rect', { x: 18, y: 13, width: 78, height: 27, rx: 13 }), make('text', { x: 28, y: 32 }, ahu.name));
  live.system.push(() => title.setAttribute('aria-pressed', isChosen(ahu)));
  nodes.append(title);
  pipe(`M${at(last) + wide / 2} ${above + 27}H${at(0) + 40}`, '--off', air);
  pipe(`M0 ${below + 27}H${at(last) + wide / 2}V228H426V${bottom - 21}`, '--air', air);
  line.forEach((one, i) => node(one, at(i), i === wheel ? above : below, wide, i === wheel ? below + tall - above : tall, short(one)));
  node(part('Return_Fan'), at(last), above, wide, tall, short(part('Return_Fan')));
  node(part('Exhaust_Damper'), at(0), above, wide, tall, short(part('Exhaust_Damper')));

  // What makes the water warm and cold at the left: the source, its two pumps, and the way up to the coil
  for (const [coil, name, y, color, turn, high] of [['Heating_Coil', 'Hot water', 312, '--hot', 340, 246], ['Cooling_Coil', 'Chilled water', 484, '--water', 360, 264]]) {
    const x = at(line.findIndex(one => lab.isA(one, coil))) + wide / 2;
    const pumps = part(coil).fedBy.filter(one => lab.isA(one, 'Pump')).sort((a, b) => a.name.localeCompare(b.name));
    say(10, y - 12, name);
    const some = () => pumps.some(runs);
    pumps.forEach((one, i) => {
      const middle = y + i * 66 + 27;
      pipe(`M160 ${y + 27}V${middle}H${turn}V${y + 27}`, color, () => runs(one));
      node(one, 185, middle - 27, 125, tall);
    });
    pipe(`M130 ${y + 27}H162`, color, some);
    pipe(`M${turn} ${y + 29}V${high}H${x}V${below + tall}`, color, some);
    if (coil === 'Heating_Coil') pipe(`M408 ${high}V${bottom - 13}`, color, some);
    node(pumps[0].fedBy[0], 10, y, 125, tall);
  }
  const [inverter] = the('Inverter');
  say(10, 644, 'Electricity');
  inverter.fedBy.sort((a, b) => a.name.localeCompare(b.name)).forEach((one, i) => {
    pipe(`M130 ${674 + i * 44}H160V710H190`, '--power', () => lab.value(mainPoint(inverter), minute()) > 0);
    node(one, 10, 656 + i * 44, 125, 36);
  });
  inverter.feeds.forEach(one => {
    pipe('M247 710V760', '--power', () => lab.value(mainPoint(inverter), minute()) > 0);
    node(one, 185, 748, 125, 36);
  });
  node(inverter, 185, 683, 125, tall);

  // Each room with its air volume box at the right
  lab.served.forEach((room, i) => {
    const y = first + i * step_;
    const flows = () => lab.value(lab.point(room.vav, 'Supply_Air_Flow_Sensor'), minute()) > 1;
    pipe(`M410 ${y + 26}H450`, '--hot', () => lab.value(lab.point(room.vav, 'Reheat_Command'), minute()) > 1);
    pipe(`M428 ${y + 10}H450`, '--air', flows);
    pipe(`M620 ${y + 18}H660`, '--air', flows);
    node(room.vav, 446, y, 190, 36);
    node(room, 660, y, 230, 36);
  });
  $('system').replaceChildren(svg);
}

// ---- The building ----

const view = { paint() {}, zoom() {}, home() {}, floor() {}, point() {} };

async function startView() {
  if (!navigator.gpu) throw new Error('This browser has no WebGPU, so there is no 3D view.');
  const script = name => new Promise((resolve, reject) => document.head.append(make('script', { src: `${VIEWER}/${name}`, crossorigin: 'anonymous', onload: resolve, onerror: () => reject(new Error('The 3D view did not load. Check the network, and load the page again.')) })));
  const { sidecarFormatVersion } = await (await fetch(`${VIEWER}/build.json`)).json();
  await script('IfcViewerWeb.js');
  await script('ifcviewer.js');
  const viewer = await window.IfcViewer.create({ canvas: $('canvas'), sidecarFormatVersion, navPreset: 'map', grid: true });
  await viewer.ready;
  viewer.setBackground(css('--haze'));
  viewer.setShading({ smoothNormals: true });
  viewer.setAmbientOcclusion({ enabled: true, intensity: 0.9 });
  viewer.setShadows({ enabled: true, strength: 0.5, softness: 4 });
  viewer.setGround({ enabled: true, height: -0.4, extent: 8 });
  viewer.upsertGrid({ id: 'base', plane: 'xy', origin: [0, 0, -0.4], spacing: 1, divisions: 500, colorU: [0.45, 0.5, 0.56], colorV: [0.45, 0.5, 0.56], opacity: 0.2 });
  viewer.setCamera({ fov: 22 });
  viewer.setDetail({ minRadius: 1, movingMinRadius: 1 }); // else short ducts are not drawn while the camera moves
  await viewer.addUrl(new URL('facility.ifcview', location.href).href);
  viewer.setFalseOrigin({ xyz: [0, 0, 0] });
  // It draws only when it is asked to. The poses have to wait until the shapes are there
  for (let tries = 0; !viewer.stats().objects.visible && tries < 200; tries++) {
    viewer.requestRedraw();
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const rows = await viewer.getObjects();
  const idOfPart = new Map(rows.map(({ guid, objectId }) => [guid, objectId]));
  const guidOf = new Map(rows.map(({ guid, objectId }) => [objectId, guid]));
  const typeOf = new Map(rows.map(({ guid, type }) => [guid, type]));
  const boxes = viewer.boxesOf(rows.map(({ objectId }) => objectId));
  const reach = new Map(rows.map(({ guid }, i) => [guid, boxes[i] ? [boxes[i].min[2], boxes[i].max[2]] : null])); // how high each part begins and ends
  const { levels, level, low, hangs, kind, turns } = lab.parts();

  // How open the building is, 0 to 1. Each storey goes up, the walls get low, and the ducts, pipes and cables hang higher above the rooms
  let open = 1, aim = 1; // how open it is, and how open it will be
  const angle = new Map([...turns.keys()].map(guid => [guid, 0]));
  const up = number => number * LIFT * open;
  const shrink = () => 1 - (1 - LOW) * open;
  /** Where a height of the closed building is now. What is under a ceiling hangs higher. */
  const raised = z => {
    const number = Math.max(0, levels.findLastIndex(level => level.z <= z));
    return z + up(number) + (number < levels.length - 1 && z > levels[number].z + 2.2 ? HANG * open : 0);
  };
  function matrixOf(guid) {
    const number = level.get(guid) ?? 0, floor = levels[number].z;
    const stretched = (from, to, a, b) => { const scale = to - from > 0.02 ? (b - a) / (to - from) : 1; return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, scale, 0, 0, 0, a - scale * from, 1]; };
    if (low.has(guid)) return stretched(floor, floor + 1, floor + up(number), floor + up(number) + shrink());
    if (kind.has(guid) && reach.get(guid)) { // what goes from one height to another gets longer
      const [from, to] = reach.get(guid);
      return stretched(from, to, hangs.has(guid) ? floor + up(number) + (from - floor) * shrink() : raised(from), raised(to));
    }
    const turn = turns.get(guid);
    if (!turn) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, up(number), 1];
    const [[x, y, z], [ox, oy, oz], c, s] = [turn.axis, turn.origin, Math.cos(angle.get(guid)), Math.sin(angle.get(guid))];
    const t = 1 - c;
    const m = [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c];
    const move = [0, 1, 2].map(i => [ox, oy, oz][i] - (m[i] * ox + m[i + 3] * oy + m[i + 6] * oz));
    return [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, move[0], move[1], move[2] + up(number), 1];
  }
  const pose = guids => { const some = [...guids].filter(guid => idOfPart.has(guid)); viewer.setPoses(new Uint32Array(some.map(guid => idOfPart.get(guid))), new Float32Array(some.flatMap(matrixOf))); };

  // The camera
  let flight = 0;
  /** A view of a place, in the middle of what the bars and the panel leave free. */
  const seenFrom = ([x, y, z], distance, yaw, pitch) => {
    const { clientWidth, clientHeight } = $('canvas');
    const [sheet, side] = [clientWidth <= 760, !$('side').hidden];
    const metres = 2 * distance * Math.tan(11 * Math.PI / 180) / clientHeight; // of one pixel
    const [right, down] = [sheet ? 0 : ((side ? SIDE : 0) - STOREYS) / 2 * metres, side && sheet ? clientHeight * 0.22 * metres : 0];
    const [a, b] = [yaw * Math.PI / 180, pitch * Math.PI / 180];
    return { target: [x - Math.sin(a) * right + Math.sin(b) * Math.cos(a) * down, y + Math.cos(a) * right + Math.sin(b) * Math.sin(a) * down, z - Math.cos(b) * down], distance, yaw, pitch };
  };
  const homeOf = () => {
    const { clientWidth, clientHeight } = $('canvas');
    const free = clientHeight / (clientWidth - (clientWidth <= 760 ? 0 : STOREYS + ($('side').hidden ? 0 : SIDE)));
    const wide = Math.max(1.12, 1.02 * free);
    if (floor !== null) return seenFrom([15, 7.5, levels[floor].z + floor * LIFT * aim], Math.max(56, 90 * free), 270, 58);
    return aim ? seenFrom([15, 7.5, 12.5], 95 * wide, 292, 27) : seenFrom([15, 7.5, 4.5], 86 * wide, 304, 24);
  };
  function fly(to, time = 900) {
    cancelAnimationFrame(flight);
    const from = viewer.getCamera(), begin = performance.now();
    const step = () => {
      const t = calm.matches ? 1 : Math.min(1, (performance.now() - begin) / time);
      const part = t * t * (3 - 2 * t);
      viewer.setCamera({ target: from.target.map((value, i) => value + (to.target[i] - value) * part), distance: from.distance ** (1 - part) * to.distance ** part, yaw: from.yaw + (((to.yaw - from.yaw + 540) % 360) - 180) * part, pitch: from.pitch + (to.pitch - from.pitch) * part });
      if (t < 1) flight = requestAnimationFrame(step);
    };
    step();
  }
  let lifting = 0;
  let atHome = true;
  viewer.onUserNavigate(() => {
    cancelAnimationFrame(flight);
    const [home, from] = [atHome, JSON.stringify(viewer.getCamera())];
    atHome = false;
    // a click on a device is not a move of the camera
    addEventListener('mouseup', () => { if (home && JSON.stringify(viewer.getCamera()) === from) atHome = true; }, { once: true });
  });
  function lift(to) {
    cancelAnimationFrame(lifting);
    aim = to;
    $('lift').setAttribute('aria-pressed', to > 0);
    const from = open, begin = performance.now();
    const step = () => {
      const t = calm.matches ? 1 : Math.min(1, (performance.now() - begin) / 1500);
      open = from + (to - from) * (1 - (1 - t) ** 3);
      pose(idOfPart.keys());
      view.paint(false);
      if (t < 1) lifting = requestAnimationFrame(step);
    };
    step();
    if (atHome) fly(homeOf(), 1500);
  }

  // What is on the way that a person wants to see. All else is only a shadow of itself then
  let way = null;
  const office = lab.rooms.find(one => one.node === lab.desk.place); // where all signals come together
  function wayOf() {
    if (!trace || !chosen) return null;
    const { room, thing, guid } = chosen;
    if (trace === 'signal') {
      const own = signalsOf(chosen);
      const guids = new Set([...own.flatMap(one => lab.signal(one.guid)), ...office.inside, ...(thing ? [thing.guid] : [])]);
      return { guids, rooms: [...new Set([...(room ? [room] : []), ...own.map(one => one.room).filter(Boolean), office])] };
    }
    if (thing) {
      const trouble = troubleOf(thing);
      const rooms = trouble?.rooms.length ? trouble.rooms : [...new Set([thing, ...lab.downstream(thing)].flatMap(one => (one.zones.length ? [one.room] : [])))];
      const own = [thing, ...thing.parts].map(one => one.guid);
      return { guids: new Set([...own, ...(trouble && rooms.length ? lab.way(thing, rooms) : lab.ways(own))]), rooms };
    }
    const guids = lab.ways(room ? room.ends : [guid]);
    return { guids, rooms: room ? [room] : lab.served.filter(one => one.ends.some(end => guids.has(end))) };
  }

  let hidden = new Set();
  /** Hides the other storeys, and the ducts, pipes or cables that nobody wants to see. */
  function hide() {
    const some = floor === null ? layers.all : layers.one;
    const next = new Set();
    for (const guid of idOfPart.keys()) {
      const number = level.get(guid) ?? 0, high = reach.get(guid)?.[1] ?? 0;
      const here = floor === null || number === floor || (kind.has(guid) && number < floor && high > levels[floor].z + 0.3);
      const asked = way?.guids.has(guid) || chosen?.guid === guid || (lab.byGuid.has(guid) && troubleOf(lab.byGuid.get(guid))) || chosen?.thing?.guid === guid;
      if (typeOf.get(guid) === 'IfcGeographicElement' || !here || (kind.has(guid) && !asked && (way ? floor !== null : !some.has(kind.get(guid))))) next.add(guid); // the ground has only shadows
    }
    const ids = some => some.map(guid => idOfPart.get(guid));
    const [gone, back] = [[...next].filter(guid => !hidden.has(guid)), [...hidden].filter(guid => !next.has(guid))];
    if (gone.length) viewer.setVisible(ids(gone), false);
    if (back.length) viewer.setVisible(ids(back), true);
    hidden = next;
  }

  // Colours: the floors have what the rooms say, and a wall or a slab stays behind them
  const plain = new Map([...typeOf].flatMap(([guid, type]) => (type === 'IfcSlab' ? [[guid, css('--slab')]] : type === 'IfcWall' ? [[guid, css('--wall')]] : type === 'IfcCovering' ? [[guid, css('--hall')]] : [])));
  let painted = new Map();
  view.paint = (again = true) => {
    if (again) { way = wayOf(); hide(); }
    const next = new Map(plain);
    if (way) for (const guid of idOfPart.keys()) if (!way.guids.has(guid)) next.set(guid, `${css('--ghost')}${typeOf.get(guid) === 'IfcSlab' ? '22' : '16'}`);
    for (const room of lab.served) next.set(room.floor, way && !way.rooms.includes(room) ? `${LOOKS[look].color(room)}30` : trace === 'signal' ? css('--even') : LOOKS[look].color(room));
    if (LOOKS[look].device && !way) for (const thing of lab.things.values()) { const color = LOOKS[look].device(thing); if (color) next.set(thing.guid, color); }
    for (const { thing, level: how } of alarms) if (thing.guid && !thing.unit) next.set(thing.guid, css(how === 'alarm' ? '--alarm' : '--notice'));
    const groups = new Map();
    for (const guid of new Set([...painted.keys(), ...next.keys()])) {
      const color = next.get(guid) ?? null;
      if ((painted.get(guid) ?? null) !== color) groups.set(color, [...(groups.get(color) ?? []), idOfPart.get(guid)]);
    }
    for (const [color, ids] of groups) viewer.setColor(ids.filter(Boolean), color);
    painted = next;
    const guid = chosen?.room ? null : chosen?.thing?.guid ?? chosen?.guid;
    if (again) viewer.setSelection(guid && idOfPart.has(guid) ? [idOfPart.get(guid)] : []);
    drawTags();
  };

  // A tag at each room, at the large devices and at what needs attention. They are buttons, so the keyboard gets there too
  const tags = new Map();
  let pointed = null; // the room or device under the pointer
  function drawTags() {
    const wanted = new Map(lab.served.map(room => [room, 'room']));
    for (const thing of lab.things.values()) if (['AHU', 'Chiller', 'Boiler'].some(name => lab.isA(thing, name)) || troubleOf(thing) || ((chosen?.thing === thing || pointed === thing) && !thing.room)) wanted.set(thing, 'device');
    if (trace === 'signal') for (const thing of lab.things.values()) if (thing.controls.length && way?.guids.has(thing.guid)) wanted.set(thing, 'device');
    if (chosen?.thing === lab.desk) wanted.delete(office); // it would lie over the desk
    for (const [one, what] of wanted) {
      const number = what === 'room' ? levels.findIndex(({ name }) => name === one.storey) : level.get(one.guid);
      // from outside, only what needs somebody, what is chosen and what is on the roof
      const quiet = open < 0.5 && !isChosen(one) && number < levels.length - 1 && !(what === 'room' ? isWarm(one) : troubleOf(one));
      if (floor === null ? quiet : number !== floor) wanted.delete(one);
    }
    for (const [one, { button }] of tags) if (!wanted.has(one)) { button.remove(); tags.delete(one); }
    for (const [one, what] of wanted) {
      let tag = tags.get(one);
      if (!tag) {
        const button = make('button', { onclick: () => { const trouble = what === 'device' && troubleOf(one); if (trouble) openAlarm(trouble); else choose(what === 'room' ? { room: one } : { thing: one }, { open: what === 'room' && look === 'co2' ? lab.point(one.unit, 'Zone_CO2_Level_Sensor') : null }); }, onpointerenter: () => view.point(one), onpointerleave: () => view.point(null) }, make('span'), make('b'));
        const [x, y, z] = what === 'room' ? one.middle : lab.whereIs(one);
        const shift = what === 'room' ? [0, 0, 0.4] : lab.isA(one, 'AHU') ? [4.8, 0, 4.6] : lab.isA(one, 'Chiller') ? [2.3, 0, 2.6] : one.whole ? [0.2, 0, 2] : [0, 0, one.controls.length ? 2.4 : 1.4];
        tag = { button, place: [x + shift[0], y + shift[1], z + shift[2]], hangs: kind.has(one.guid) ? z : null, level: what === 'room' ? levels.findIndex(({ name }) => name === one.storey) : level.get(one.guid) };
        tags.set(one, tag);
        $('tags').append(button);
      }
      const trouble = what === 'device' && troubleOf(one);
      const [name, value] = what === 'room' ? [one.name, LOOKS[look].say(one)] : [one.name, ''];
      const [first, second] = tag.button.children;
      if (first.textContent !== name) first.textContent = name;
      if (second.textContent !== value) second.textContent = value;
      const state = trouble ? ` trouble ${trouble.level}` : what === 'room' && look === 'warmth' && isWarm(one) ? ' warm' : what === 'room' && look === 'co2' && is(one, 'Zone_CO2_Level_Sensor') > 1000 ? ' stale' : '';
      tag.button.className = `${what}${state}${way && !(what === 'room' ? way.rooms.includes(one) : way.guids.has(one.guid)) ? ' far' : ''}${pointed === one ? ' hot' : ''}`;
      tag.button.setAttribute('aria-label', what === 'room' ? `${name}: ${value || verdict(one)[1]}` : `${name}${trouble ? `: ${trouble.title}` : ''}`);
      tag.button.setAttribute('aria-pressed', isChosen(one));
    }
  }
  const heightOf = tag => (tag.hangs === null ? tag.place[2] + up(tag.level) : tag.place[2] + raised(tag.hangs) - tag.hangs);

  // The edge of the room that is chosen, and of the one under the pointer
  const edges = [make('polygon', { class: 'pointed' }), make('polygon', { class: 'chosen' })];
  $('edges').append(...edges);
  const edge = room => {
    if (!room?.unit) return '';
    const number = levels.findIndex(({ name }) => name === room.storey);
    if (floor !== null && floor !== number) return '';
    const [x, y, z] = room.middle, [w, d] = room.size.map(value => value / 2);
    const spots = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => viewer.projectWorld([x + a, y + b, z + 0.03 + up(number)]));
    return spots.every(Boolean) ? spots.map(spot => `${spot.x.toFixed(1)},${spot.y.toFixed(1)}`).join(' ') : '';
  };
  view.point = one => { if (pointed === one) return; pointed = one; drawTags(); viewer.requestRedraw(); };

  let before = performance.now();
  viewer.onFrame(() => {
    const time = performance.now(), gone = Math.min(0.1, (time - before) / 1000);
    before = time;
    if (!calm.matches && speed) {
      const some = [];
      for (const [guid, { thing }] of turns) {
        const point = lab.point(thing, 'Fan_Speed_Command') ?? lab.point(thing, 'On_Off_Status');
        const rate = lab.value(point, minute()) / (point.unit ? 100 : 1) * (lab.isA(thing, 'Heat_Wheel') ? 0.9 : 9); // in radians per second: slow enough to see
        if (!rate) continue;
        angle.set(guid, angle.get(guid) + rate * gone);
        some.push(guid);
      }
      if (some.length) pose(some);
    }
    // the names are there if there is room for them
    const [a, b] = [[0, 0, 0], [6, 0, 0]].map(([x, y, z]) => viewer.projectWorld([12 + x, 3 + y, z + up(floor ?? 1)]));
    $('tags').classList.toggle('short', Boolean(a && b) && Math.hypot(a.x - b.x, a.y - b.y) < 70);
    for (const tag of tags.values()) {
      const spot = viewer.projectWorld([tag.place[0], tag.place[1], heightOf(tag)]);
      tag.button.style.transform = spot ? `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -50%)` : 'translate(-999px, 0)';
    }
    [pointed, chosen?.room].forEach((one, i) => { const points = edge(one); if (edges[i].getAttribute('points') !== points) edges[i].setAttribute('points', points); });
  });

  /** What a person means with a part of the building. */
  const meant = guid => {
    const thing = lab.byGuid.get(guid), room = lab.roomByGuid.get(guid);
    if (room) return { room };
    if (thing && lab.isA(thing, 'Thermostat')) return { room: thing.room };
    return thing ? { thing } : lab.to.has(guid) || lab.back.has(guid) || lab.wires.has(guid) ? { guid } : null;
  };
  viewer.onSelect(one => {
    const what = one && meant(guidOf.get(one.objectId));
    choose(what, { way: what?.guid ? (lab.wires.has(what.guid) ? 'signal' : 'feeds') : null, open: what?.room?.unit && look === 'co2' ? lab.point(what.room.unit, 'Zone_CO2_Level_Sensor') : null });
  });

  // What is under the pointer says what it is
  const hint = $('hint');
  let [place, asking] = [null, false];
  const forgetHint = () => { [place, hint.hidden] = [null, true]; view.point(null); $('canvas').style.cursor = ''; };
  async function ask() {
    if (asking) return;
    asking = true;
    while (place) {
      const [x, y] = place, from = place;
      const hit = await viewer.pickSurface(x, y);
      if (place !== from) { if (place) continue; break; }
      place = null;
      const what = hit && meant(guidOf.get(hit.objectId));
      if (!what) { forgetHint(); break; }
      const { room, thing } = what;
      view.point(room ?? thing ?? null);
      const point = thing && mainPoint(thing);
      const words = room ? (room.unit ? [LOOKS.warmth.say(room).replace('°', ' °C'), verdict(room)[1].toLowerCase(), `${Math.round(is(room, 'Zone_CO2_Level_Sensor'))} ppm CO₂`] : []) : thing ? [troubleOf(thing)?.title ?? (runs(thing) === null ? '' : runs(thing) ? 'runs' : 'off'), point?.unit && lab.say(point, minute())] : [];
      hint.replaceChildren(make('b', {}, room?.name ?? thing?.name ?? lab.file.byGuid(what.guid).Name), make('small', {}, words.filter(Boolean).join(', ')));
      hint.hidden = false;
      const width = hint.offsetWidth;
      hint.style.transform = `translate(${clamp(x + 14, 8, innerWidth - width - 8)}px, ${y + 16}px)`;
      $('canvas').style.cursor = 'pointer';
    }
    asking = false;
  }
  if (matchMedia('(hover: hover)').matches) {
    $('canvas').addEventListener('pointermove', event => { if (event.buttons) forgetHint(); else { place = [event.offsetX, event.offsetY]; ask(); } });
    $('canvas').addEventListener('pointerdown', forgetHint);
    $('canvas').addEventListener('pointerleave', forgetHint);
  }

  view.zoom = guid => {
    const room = lab.roomByGuid.get(guid), thing = lab.byGuid.get(guid);
    const spot = room ? [...room.middle] : thing ? lab.whereIs(thing) : null;
    if (!spot) return;
    const number = room ? levels.findIndex(({ name }) => name === room.storey) : level.get(guid);
    if (floor !== null && floor !== number) { floor = number; view.paint(); refresh(); }
    const big = lab.isA(thing ?? { node: '' }, 'AHU');
    atHome = false;
    const high = kind.has(guid) ? raised(spot[2]) : spot[2] + up(number) + (thing === lab.desk ? 0 : 1);
    fly(seenFrom([spot[0] + (big ? 4.8 : 0), spot[1], high], room || big ? 34 : thing === lab.desk ? 21 : 18, thing === lab.desk ? 306 : 292, thing === lab.desk ? 38 : 34));
  };
  view.home = () => { if (atHome) fly(homeOf(), 400); };
  view.floor = () => { atHome = true; view.paint(); fly(homeOf()); };
  $('home').addEventListener('click', () => { atHome = true; fly(homeOf()); });
  $('lift').addEventListener('click', () => { atHome = true; lift(1 - aim); });
  new ResizeObserver(() => { if (atHome) viewer.setCamera(homeOf()); }).observe($('canvas'));

  viewer.setCamera(homeOf());
  pose(idOfPart.keys());
  view.paint();
  $('state').textContent = '';
}

function drawLegend() {
  const { title, ends, ramp, states } = LOOKS[look];
  $('legend').replaceChildren(title, ...(states ? [make('div', { class: 'states' }, states.map(([color, words]) => make('span', {}, make('i', { class: 'dot', style: `--c: var(${color})` }), words)))] : [make('i', { style: `background: linear-gradient(90deg, ${ramp().join(', ')})` }), make('div', {}, ends.map(end => make('span', {}, end)))]));
}

// ---- Start ----

function showWay(name) {
  document.body.classList.toggle('system', name === 'system');
  $('system').hidden = name !== 'system';
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.view === name));
}

try {
  const [model, brick, classes] = await Promise.all([read('facility.ifcdata').then(answer => answer.arrayBuffer()), read('facility.brick.ttl').then(answer => answer.text()), read('brick.classes.ttl').then(answer => answer.text())]);
  base = new Uint8Array(model).reduce((sum, byte) => (sum * 31 + byte) | 0, model.byteLength);
  const mine = kept.base === base ? kept : {};
  [now, who] = [mine.now ?? now, mine.who ?? who];
  lab = await Facility.open({ model: new Uint8Array(model), brick, classes, saves: (mine.saves ?? []).map(toBytes), events: mine.events ?? [] });
  watchAlarms();
  drawBars();
  drawLevels();
  drawFollow();
  drawSide();
  drawSystem();
  drawLegend();
  const middle = document.querySelector('.middle'); // on a phone, what is above it has to know how high it is
  new ResizeObserver(() => document.body.style.setProperty('--middle', `${middle.offsetHeight}px`)).observe(middle);
  showWay('building');
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => showWay(button.dataset.view)));

  let before = performance.now(), last = -1, painted = 0;
  setInterval(() => {
    const time = performance.now(), gone = Math.min(1, (time - before) / 1000);
    before = time;
    if (goal !== null) {
      now = Math.min(goal, now + Math.max(PLAY, (goal - now) * 1.6 + 8) * gone); // fast at first, and slower at the end
      if (now >= goal) goal = null;
    } else now = Math.min(EVENING, now + gone * speed);
    if (now >= EVENING) [speed, goal] = [0, null];
    const next = Math.floor(minute());
    if (Math.floor(now) === last || time - painted < 240) return; // four times a second is enough to read
    [last, painted] = [Math.floor(now), time];
    finish();
    if (next !== Math.floor(now)) return; // a person looks at an earlier time
    watchAlarms();
    refresh();
    view.paint(false);
  }, 60);
  addEventListener('pagehide', () => { if (lab.saves.length || lab.events.length) keep(); });
  startView().catch(error => {
    console.error(error);
    $('state').textContent = error.message;
    setTimeout(() => { $('state').textContent = ''; }, 10000);
    const button = document.querySelector('[data-view=building]');
    [button.disabled, button.title] = [true, error.message];
    showWay('system');
  });
} catch (error) {
  console.error(error);
  $('state').textContent = `The building did not load. ${error.message}`;
}
