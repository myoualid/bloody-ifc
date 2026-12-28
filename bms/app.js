// This file was generated with the assistance of an AI coding tool.

/** The page: what needs attention, the building in 3D, the system as a drawing, and what is known about one thing. */

import { DAY, Facility, clock, named } from './facility.js';

// Another version of the viewer can need another .ifcview: then make that again
const VIEWER = 'https://cdn.jsdelivr.net/npm/@aeco-dev/viewer@0.0.3-horsepower/dist';
const STORE = 'harbour-lab';
const START = 13 * 60 + 10; // when the page opens: the pump stopped half an hour ago
const [MORNING, EVENING] = [5 * 60, 21 * 60]; // what the charts show of the day
const LIFT = 7.5; // metres between the storeys when the building is open

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const size = bytes => (bytes < 1000 ? `${bytes} bytes` : bytes < 1e6 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const counted = (count, one) => `${count} ${count === 1 ? one : `${one}s`}`;

/** An element with its attributes and children. What starts with "on" is a listener. */
function make(name, attributes = {}, ...children) {
  const svg = /^(svg|path|rect|line|circle|g|text|polyline)$/.test(name);
  const one = svg ? document.createElementNS('http://www.w3.org/2000/svg', name) : document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith('on')) one.addEventListener(key.slice(2), value);
    else if (value === true) one.setAttribute(key, '');
    else if (value !== false && value != null) one.setAttribute(key, value);
  }
  one.append(...children.flat().filter(child => child != null && child !== false));
  return one;
}
const ICONS = { alarm: 'M8 1.6 15 14.2H1L8 1.6zM8 6v4.2M8 11.8v1', notice: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM8 7v4.5M8 4.4v1.2' };
const icon = level => make('svg', { class: 'icon', viewBox: '0 0 16 16', role: 'img', 'aria-label': level === 'alarm' ? 'Alarm' : 'Notice' }, make('path', { d: ICONS[level], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linejoin': 'round' }));

// ---- What the page remembers ----

const kept = (() => { try { return JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { return {}; } })();
const toText = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
const toBytes = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
let forget = false; // set when a person starts over
function keep() {
  if (forget) return;
  try { localStorage.setItem(STORE, JSON.stringify({ saves: lab.saves.map(toText), events: lab.events, now, who })); } catch { /* then it is only here until the page closes */ }
}

const read = async name => {
  const answer = await fetch(name);
  if (!answer.ok) throw new Error(`${name} did not load: ${answer.status}`);
  return answer;
};
let lab;
let now = kept.now ?? START; // the time in the building
let seen = null; // an earlier time that a person looks at, or null
let speed = calm.matches ? 0 : 1;
let who = kept.who ?? 'Facility team';
let chosen = null; // { room } or { thing } or { guid }: what only the model knows
let alarmed = null; // the key of the alarm that was opened
let opened = null; // the point that shows its chart
let look = 'warmth';
let connected = false; // only what is connected to the chosen thing has its colour
let list = 'rooms';
const minute = () => seen ?? now;

/** Something was done in the building. The time goes on, so that a person sees what comes of it. */
function act(event) {
  lab.act({ at: Math.floor(now), ...event });
  seen = null;
  speed ||= 1;
}

/** What changes with the time says how, and does it only when it has to. */
const live = { always: [], alarms: [], list: [], panel: [], system: [], day: [] };
const refresh = () => { for (const some of Object.values(live)) for (const update of some) update(); };
const text = (part, element, say) => { const update = () => { const next = say(); if (element.textContent !== next) element.textContent = next; }; live[part].push(update); update(); return element; };

// ---- What a value looks like ----

const mix = (from, to, part) => `#${[1, 3, 5].map(i => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - part) + parseInt(to.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('')}`;
const is = (room, name) => lab.value(lab.point(room.unit, name) ?? lab.point(room.vav, name), minute());
const off = room => is(room, 'Zone_Air_Temperature_Sensor') - is(room, 'Target_Zone_Air_Temperature_Setpoint');
const LOOKS = {
  warmth: { say: room => `${is(room, 'Zone_Air_Temperature_Sensor').toFixed(1)}°`, title: 'Room against what is wanted', ends: ['−4 °C', 'as wanted', '+4 °C'], ramp: () => [css('--cool'), css('--even'), css('--warm')],
    color: room => { const gap = off(room); return mix(css('--even'), css(gap < 0 ? '--cool' : '--warm'), clamp((Math.abs(gap) - 0.4) / 3.6)); } },
  co2: { say: room => Math.round(is(room, 'Zone_CO2_Level_Sensor')).toLocaleString('en-GB'), title: 'CO₂ in the room, in ppm', ends: ['450', '1,400'], ramp: () => [css('--even'), css('--co2')], color: room => mix(css('--even'), css('--co2'), clamp((is(room, 'Zone_CO2_Level_Sensor') - 450) / 950)) },
  air: { say: room => Math.round(is(room, 'Supply_Air_Flow_Sensor')).toLocaleString('en-GB'), title: 'Air into the room, in m³/h', ends: ['0', '1,600'], ramp: () => [css('--even'), css('--air')], color: room => mix(css('--even'), css('--air'), clamp(is(room, 'Supply_Air_Flow_Sensor') / 1600)) },
};
/** Whether a device runs: null if it does not say it. */
function runs(thing) {
  const point = lab.point(thing, 'On_Off_Status');
  return point ? Boolean(lab.value(point, minute())) : null;
}
let alarms = [];
const troubleOf = thing => alarms.find(one => one.thing === thing);
const stateColor = thing => { const trouble = troubleOf(thing); return trouble ? css(trouble.level === 'alarm' ? '--alarm' : '--now') : runs(thing) === false ? css('--even') : css('--good'); };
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

function spark(point) {
  const line = make('path');
  const one = make('svg', { class: 'spark', viewBox: '0 0 74 19', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, line);
  const draw = () => {
    const values = lab.series.get(point.series), until = Math.max(MORNING, Math.floor(minute()));
    const [low, high] = range([values], until);
    line.setAttribute('d', path(values, until, at => scaleX(at, 74), value => 17.5 - (value - low) / (high - low || 1) * 16));
  };
  live.panel.push(draw);
  draw();
  return one;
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
    const width = svg.clientWidth || 320, height = 152, left = 34, bottom = 20, until = Math.max(MORNING + 1, Math.floor(minute()));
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
  live.panel.push(draw);
  requestAnimationFrame(draw);
  return make('div', { class: 'chart' }, readout, svg, table);
}

// ---- The header and the day ----

function drawHeader() {
  text('always', $('time'), () => clock(minute()));
  $('date').textContent = new Date(DAY).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const [weather, meter, inverter] = ['Weather_Station', 'Building_Electrical_Meter', 'Inverter'].map(name => [...lab.things.values()].find(thing => lab.isA(thing, name)));
  for (const [label, thing] of [['Outside', weather], ['From the grid', meter], ['Solar', inverter]]) {
    const value = make('b');
    $('facts').append(make('button', { onclick: () => choose({ thing }), title: `Show ${thing.name}` }, `${label} `, value));
    text('always', value, () => lab.say(mainPoint(thing), minute()));
  }
  const buttons = [...document.querySelectorAll('[data-speed]')];
  const press = () => buttons.forEach(button => button.setAttribute('aria-pressed', Number(button.dataset.speed) === speed));
  buttons.forEach(button => button.addEventListener('click', () => {
    speed = Number(button.dataset.speed);
    if (speed && now >= EVENING) now = MORNING;
    if (speed) seen = null;
    press();
    refresh();
  }));
  live.always.push(press);
  press();
  $('openSources').addEventListener('click', showSources);
  drawDay(meter);
}

function drawDay(meter) {
  const point = mainPoint(meter);
  const value = make('span'), back = make('button', { onclick: () => { seen = null; refresh(); } }, 'Back to now');
  const plot = make('svg', { preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const slider = make('input', { type: 'range', min: MORNING, max: EVENING, step: 1, 'aria-label': 'Look at an earlier time' });
  slider.addEventListener('input', () => {
    seen = Number(slider.value) >= Math.floor(now) ? null : Number(slider.value);
    refresh();
  });
  $('day').append(make('div', { class: 'say' }, make('b', {}, 'Power from the grid'), value, back), make('div', { class: 'plot' }, plot, slider, make('div', { class: 'frame' })));
  text('day', value, () => `${lab.say(point, minute())} at ${clock(minute())}`);
  const draw = () => {
    back.hidden = seen === null;
    slider.value = minute();
    slider.ariaValueText = clock(minute());
    const width = plot.clientWidth || 900, height = 74, base = 54, until = Math.max(MORNING + 1, Math.floor(now));
    const values = lab.series.get(point.series);
    const high = Math.max(20, range([values], until)[1]);
    const x = at => scaleX(at, width), y = some => base - Math.max(0, some) / high * 40;
    const curve = path(values, until, x, y);
    const marks = lab.watched.filter(one => one.kind !== 'warm').flatMap(({ kind, since, wait }) => {
      const parts = [];
      for (let at = MORNING; at <= until; at++) if (since[at] >= 0 && at - since[at] === wait) { let end = at; while (end < until && since[end + 1] === since[at]) end++; parts.push([since[at], end, kind === 'full' ? 'notice' : 'alarm']); at = end; }
      return parts;
    });
    plot.setAttribute('viewBox', `0 0 ${width} ${height}`);
    plot.replaceChildren(make('line', { class: 'grid', x1: 0, x2: width, y1: base, y2: base }), ...HOURS.map(hour => make('text', { x: x(hour * 60), y: height - 4, 'text-anchor': hour === 21 ? 'end' : 'middle' }, `${hour}:00`)),
      make('path', { class: 'wash', d: `${curve}L${x(until)} ${base}L0 ${base}Z` }), make('path', { class: 'curve', d: curve }),
      ...marks.map(([from, to, level], i) => make('line', { class: `event ${level}`, x1: x(from), x2: Math.max(x(from) + 4, x(to)), y1: 3 + i * 6, y2: 3 + i * 6 })),
      make('line', { class: 'cross', x1: x(minute()), x2: x(minute()), y1: 0, y2: base }), make('circle', { class: 'end', cx: x(minute()), cy: y(values[Math.floor(minute())]), r: 5 }));
  };
  live.day.push(draw);
  new ResizeObserver(draw).observe(plot);
}

// ---- The lists ----

/** The list of alarms is made again only if other alarms are in it, so that a person can use it while the time goes on. */
function drawAlarms() {
  const next = lab.alarms(minute());
  const key = some => some.map(one => `${one.key} ${one.level} ${one.action?.label}`).join('|');
  const same = key(next) === key(alarms) && $('alarms').children.length;
  alarms = next;
  if (!same) {
    live.alarms.length = 0;
    $('alarms').replaceChildren(...(alarms.length ? alarms : [null]).map(one => {
      if (!one) return make('li', { class: 'faint' }, 'Nothing. All rooms are as wanted, and all devices do what they are asked.');
      const more = make('span', { class: 'text' });
      const at = () => alarms.find(other => other.key === one.key);
      text('alarms', more, () => { const { rooms, kind, level } = at() ?? one; return kind === 'warm' ? 'Its devices all work' : rooms.length ? `${counted(rooms.length, 'room')} too warm` : level === 'alarm' ? 'No room is too warm yet' : kind === 'stopped' ? 'The other pump runs' : 'No room is too warm'; });
      const button = make('button', { class: one.level, onclick: () => openAlarm(at() ?? one) }, icon(one.level), make('b', {}, one.title), make('time', {}, clock(one.since)), more);
      const press = () => button.setAttribute('aria-pressed', alarmed === one.key);
      live.alarms.push(press);
      press();
      return make('li', {}, button);
    }));
    if (chosen) drawPanel();
  }
}

function drawList() {
  live.list.length = 0;
  const box = $('list');
  document.querySelectorAll('[data-list]').forEach(tab => { tab.ariaSelected = tab.dataset.list === list; tab.tabIndex = tab.dataset.list === list ? 0 : -1; });
  box.setAttribute('aria-labelledby', list === 'rooms' ? 'tabRooms' : 'tabThings');
  const pressed = (button, one) => { const press = () => button.setAttribute('aria-pressed', isChosen(one)); live.list.push(press); press(); return button; };
  if (list === 'rooms') {
    const storeys = [...new Set(lab.served.map(room => room.storey))].reverse();
    box.replaceChildren(...storeys.flatMap(storey => [make('h3', {}, storey), ...lab.served.filter(room => room.storey === storey).map(room => {
      const bar = make('i'), value = make('span');
      const draw = () => {
        const gap = clamp(off(room), -4, 4);
        bar.style.cssText = `background: ${css(gap < 0 ? '--cool' : '--warm')}; ${gap < 0 ? 'right' : 'left'}: 50%; width: ${Math.abs(gap) * 12.5}%`;
      };
      live.list.push(draw);
      draw();
      text('list', value, () => lab.say(lab.point(room.unit, 'Zone_Air_Temperature_Sensor'), minute()));
      return pressed(make('button', { class: 'row', onclick: () => choose({ room }) }, make('span', { class: 'faint' }, room.number), make('span', { class: 'name', title: room.name }, room.name), make('span', { class: 'off', 'aria-hidden': 'true' }, bar), value), room);
    })]));
  } else {
    const row = (thing, part) => {
      const dot = make('i', { class: 'dot' }), value = make('span');
      const draw = () => dot.style.setProperty('--c', stateColor(thing));
      live.list.push(draw);
      draw();
      const point = mainPoint(thing);
      if (point) text('list', value, () => (runs(thing) === false ? 'Off' : point.unit ? lab.say(point, minute()) : 'On'));
      return pressed(make('button', { class: `row thing ${part ? 'part' : ''}`, onclick: () => choose({ thing }) }, dot, make('span', { class: 'name', title: `${thing.name}, ${named(thing.kind)}` }, thing.name, /-\d/.test(thing.name) && make('span', { class: 'faint' }, ` ${thing.room?.name ?? named(thing.kind).replace('Condensing natural gas b', 'B')}`)), value), thing);
    };
    const others = [...lab.things.values()].filter(thing => lab.isA(thing, 'Weather_Station'));
    box.replaceChildren(...[...['Supply air', 'Chilled water', 'Hot water', 'Electricity'].map(name => lab.systems.find(system => system.name === name)).filter(Boolean), { name: 'Weather', things: others }].flatMap(system => [make('h3', {}, system.name),
      ...system.things.filter(thing => system.name !== 'Hot water' || !thing.zones.length).sort((a, b) => a.name.localeCompare(b.name)).flatMap(thing => [row(thing), ...[...thing.parts].sort((a, b) => a.name.localeCompare(b.name)).map(part => row(part, true))])]));
  }
}

// ---- One thing ----

function choose(what, { keepAlarm = false } = {}) {
  chosen = what;
  $('toast').textContent = '';
  if (!keepAlarm) alarmed = null;
  opened = null;
  drawPanel();
  view.paint();
  refresh();
  if (what && matchMedia('(max-width: 58rem)').matches) $('stage').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
}

function openAlarm(alarm) {
  alarmed = alarm.key;
  connect(true);
  choose(alarm.kind === 'warm' ? { room: alarm.thing } : { thing: alarm.thing }, { keepAlarm: true });
}

const chip = one => {
  const thing = one.unit ? null : one;
  const dot = make('i', { class: 'dot' });
  const draw = () => dot.style.setProperty('--c', thing ? stateColor(thing) : LOOKS.warmth.color(one));
  live.panel.push(draw);
  draw();
  return make('button', { class: 'chip', onclick: () => choose(thing ? { thing } : { room: one }) }, dot, one.name);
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

function drawPanel() {
  live.panel.length = 0;
  const panel = $('panel');
  if (!chosen) {
    panel.replaceChildren(make('p', { class: 'title' }, 'Choose a room or a device'), make('p', { class: 'faint', style: 'margin-top: .5rem' }, 'Click it in the building or in a list. This is an invented building on an invented day, and all values are simulated.'));
    return;
  }
  const { room } = chosen;
  const thing = room ? room.vav : chosen.thing;
  const guid = room?.guid ?? thing?.guid ?? chosen.guid;
  const { answer: built, bytes, count } = lab.cost(() => lab.built(thing?.guid ?? guid));
  const where = thing && !room ? lab.rooms.find(one => one.node === thing.place) : null;
  const title = room ? room.name : built.name;
  const about = room ? `Room ${room.number}, ${room.storey.toLowerCase()}. ${Math.round(room.area)} m²${room.people ? `, ${room.people} seats` : ''}.`
    : thing ? `${named(thing.kind)}${thing.whole ? ` in ${thing.whole.name}` : ''}. ${where && where !== thing.room ? where.name : built.storey}.` : `${built.storey}. Brick does not know it, because no program controls it.`;
  const zoom = make('button', { class: 'only3d', title: 'Bring it closer in the building', onclick: () => view.zoom(guid) }, 'Zoom in');
  const parts = [make('header', {}, make('div', { class: 'head' }, make('p', { class: 'title' }, title), (room || thing) && zoom), make('p', { class: 'faint' }, about))];

  const trouble = alarms.find(one => one.thing === (room ?? thing)) ?? (room && (alarms.find(one => one.thing === room.vav) ?? alarms.find(one => one.rooms.includes(room))));
  if (trouble) parts.push(drawTrouble(trouble, room));

  if (room?.unit) {
    const [is, wanted] = ['Zone_Air_Temperature_Sensor', 'Target_Zone_Air_Temperature_Setpoint'].map(name => lab.point(room.unit, name));
    const warmer = step => () => { act({ what: 'want', id: room.unit.name.toLowerCase(), value: clamp(lab.value(wanted, now) + step, 18, 27) }); keep(); refresh(); };
    parts.push(make('div', { class: 'big' }, text('panel', make('output', { 'aria-label': 'Temperature' }), () => lab.say(is, minute())),
      make('div', { class: 'want' }, make('span', { id: 'wantLabel' }, 'Wanted'), make('div', { class: 'group', role: 'group', 'aria-labelledby': 'wantLabel' }, make('button', { onclick: warmer(-0.5), 'aria-label': 'Half a degree cooler' }, '−'), text('panel', make('output'), () => lab.say(wanted, minute())), make('button', { onclick: warmer(0.5), 'aria-label': 'Half a degree warmer' }, '+')))));
  }
  const points = inOrder(room ? [...room.unit?.points ?? [], ...room.vav?.points ?? []] : thing?.points ?? []);
  if (opened === null) opened = (trouble?.kind === 'stuck' && points.find(point => point.kind === 'brick:Damper_Position_Sensor')) || points[0];
  if (points.length) parts.push(drawPoints(points, thing));

  if (thing) {
    const rows = steps(thing);
    const serves = room ? [] : [...new Set([thing, ...lab.downstream(thing)].flatMap(one => (one.zones.length ? [one.room] : [])))];
    const next = room ? [] : thing.feeds.filter(one => !one.zones.length || !serves.length);
    if (room || rows.length) parts.push(make('h3', {}, room ? 'What serves this room' : 'What feeds it', make('span', { class: 'of' }, 'Brick')), make('ol', { class: 'chain' }, [...(room ? [[thing]] : []), ...rows].map(row => make('li', {}, row.map(chip)))));
    if (next.length || serves.length) parts.push(make('h3', {}, 'What it feeds', make('span', { class: 'of' }, 'Brick')), make('ol', { class: 'chain' }, next.length > 0 && make('li', {}, next.map(chip)), serves.length > 0 && make('li', {}, serves.map(chip))));
    if (!room && thing.parts.length) parts.push(make('h3', {}, 'Parts', make('span', { class: 'of' }, 'Brick')), make('ol', { class: 'chain' }, make('li', {}, thing.parts.map(chip))));
  } else if (chosen.guid) {
    const along = lab.ways([chosen.guid]);
    const devices = [...new Set([...along].map(one => lab.byGuid.get(one)).filter(one => one && !one.zones.length).map(one => one.whole ?? one))].sort((a, b) => a.name.localeCompare(b.name));
    const rooms = lab.served.filter(one => one.ends.some(end => along.has(end)));
    parts.push(make('h3', {}, 'What is connected to it', make('span', { class: 'of' }, '.ifcdata, from its ports')), make('ol', { class: 'chain' }, devices.length > 0 && make('li', {}, devices.map(chip)), rooms.length > 0 && make('li', {}, rooms.map(chip))));
  }

  const facts = room ? [...(room.glass.length ? [['Windows', `${room.glass.length} to the ${[...new Set(room.glass.map(({ side }) => side.toLowerCase()))].join(' and ')}, ${Math.round(room.glass.reduce((sum, { area }) => sum + area, 0))} m²`]] : []), ...(thing ? [['Air volume box', thing.name], ...built.facts] : [])] : built.facts;
  if (facts.length) parts.push(make('h3', {}, 'What was built', make('span', { class: 'of' }, '.ifcdata')), make('dl', { class: 'facts' }, facts.flatMap(([name, value]) => [make('dt', {}, name), make('dd', {}, value)])));
  if (thing && !room) parts.push(...drawWork(thing, trouble));
  if (guid && (thing || room)) parts.push(drawLinks(room?.unit ?? thing ?? { guid }, points.find(point => point === opened) ?? points[0], bytes, count));
  panel.replaceChildren(...parts);
}

function drawTrouble(trouble, room) {
  const own = room && trouble.thing !== room;
  const now_ = () => alarms.find(one => one.key === trouble.key) ?? trouble;
  const buttons = [
    trouble.action && !own && make('button', { class: 'main', onclick: () => { act(trouble.action.event); keep(); toast(`${trouble.action.label.replace('Start', 'Started')}. The rooms cool down now.`); drawAlarms(); drawPanel(); refresh(); view.paint(); } }, trouble.action.label),
    own && make('button', { onclick: () => openAlarm(now_()) }, `Go to ${trouble.thing.name}`),
  ].filter(Boolean);
  return make('section', { class: `trouble ${trouble.level}` }, make('b', {}, icon(trouble.level), own ? `Because of ${trouble.thing.name}` : trouble.title),
    text('panel', make('p'), () => (own ? `${now_().title}, since ${clock(trouble.since)}.` : now_().text)),
    !own && trouble.rooms.length > 0 && text('panel', make('p'), () => `${counted(now_().rooms.length, 'room')} ${now_().rooms.length === 1 ? 'is' : 'are'} too warm because of it.`),
    buttons.length > 0 && make('div', {}, buttons));
}

function drawPoints(points, thing) {
  const items = points.map(point => {
    const goal = { Zone_Air_Temperature_Sensor: 'Target_Zone_Air_Temperature_Setpoint', Supply_Air_Flow_Sensor: 'Supply_Air_Flow_Setpoint', Damper_Position_Sensor: 'Damper_Position_Command', Supply_Air_Temperature_Sensor: 'Supply_Air_Temperature_Setpoint' }[point.kind.slice(6)];
    const wanted = goal && points.find(one => one.kind === `brick:${goal}`);
    const line = wanted ? { name: 'Wanted', values: lab.series.get(wanted.series), say: at => lab.say(wanted, at) } : thing.limit && { name: 'Limit', values: new Float32Array(24 * 60).fill(thing.limit), say: () => lab.format(point, thing.limit) };
    const item = make('li');
    const draw = () => {
      const open = opened === point;
      item.replaceChildren(make('button', { 'aria-expanded': open, title: named(point.kind), onclick: () => { opened = open ? false : point; drawPanel(); } }, make('span', {}, point.label), spark(point), text('panel', make('span'), () => lab.say(point, minute()))), ...(open ? [chart(point, line)] : []));
    };
    draw();
    return item;
  });
  return make('ul', { class: 'points', 'aria-label': 'Values' }, items);
}

function drawWork(thing, trouble) {
  const done = lab.work(thing.guid);
  const form = make('form', { hidden: true, onsubmit: event => {
    event.preventDefault();
    const { what, name, fixes } = form.elements;
    who = name.value.trim();
    const save = lab.log(thing.guid, what.value.trim(), who, now);
    if (fixes?.checked) act({ what: 'repair', id: thing.name.toLowerCase().replaceAll(' ', '-') });
    keep();
    toast(`Saved. ${size(save.length)} are new behind the ${size(lab.bytes.length - save.length)} of the .ifcdata.`);
    drawAlarms();
    drawPanel();
    refresh();
    view.paint();
  } }, make('label', {}, 'What was done', make('textarea', { name: 'what', required: true }, trouble?.fix ?? '')), make('label', {}, 'By', make('input', { name: 'name', required: true, value: who, autocomplete: 'name' })),
  trouble && make('label', { class: 'check' }, make('input', { type: 'checkbox', name: 'fixes', checked: true }), 'This repairs it'), make('div', { class: 'group' }, make('button', { class: 'main' }, 'Save work')));
  const button = make('button', { onclick: () => { form.hidden = false; button.hidden = true; form.elements.what.focus(); } }, 'Log work');
  return [make('h3', {}, 'Work on it', make('span', { class: 'of' }, '.ifcdata, layer Operations')),
    make('ol', { class: 'work' }, done.length ? done.map(({ what, when }) => make('li', {}, make('time', { datetime: when }, new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })), what)) : make('li', { class: 'faint' }, 'Nobody wrote down any work yet.')), button, form];
}

/** The same thing in all three sources, with what links them. */
function drawLinks(thing, point, bytes, count) {
  const links = lab.links(thing.guid, point);
  const code = (...some) => make('pre', {}, some);
  return make('details', { style: 'margin-top: 1.4rem' }, make('summary', {}, 'How the sources are linked'),
    make('p', { class: 'faint' }, `The .ifcdata. To answer, the page read ${count ? `${counted(count, 'part')} of it, ${size(bytes)}` : 'nothing new of it'}.`), code(`${links.entity}\nGlobalId '`, make('mark', {}, links.guid), `'\nIfcLibraryReference\n…harbour-lab#`, make('mark', {}, links.node)),
    make('p', { class: 'faint' }, 'The Brick graph. The GlobalId links it.'), code(`lab:`, make('mark', {}, links.node), ` a ${links.kind}`, ...(point ? [` ;\n  brick:hasPoint [ a ${point.kind} ;\n    ref:hasTimeseriesId "`, make('mark', { style: 'background: color-mix(in srgb, var(--air) 35%, transparent)' }, point.series), '" ] .'] : [' .'])),
    ...(point ? [make('p', { class: 'faint' }, 'The time series. Its id links it.'), code(make('mark', { style: 'background: color-mix(in srgb, var(--air) 35%, transparent)' }, point.series), '\n', text('panel', make('span'), () => `${clock(minute())}  ${lab.say(point, minute())}`))] : []));
}

let toasted;
function toast(words) {
  $('toast').textContent = words;
  clearTimeout(toasted);
  toasted = setTimeout(() => { $('toast').textContent = ''; }, 6000);
}

// ---- The sources ----

function showSources() {
  const { versions } = lab;
  const save = (name, content) => { const link = make('a', { download: name, href: URL.createObjectURL(new Blob([content])) }); link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); };
  const mine = lab.saves.length || lab.events.length;
  const sizes = versions.map(({ size: end }, i) => end - (versions[i - 1]?.size ?? 0));
  $('sources').replaceChildren(
    make('div', { class: 'head' }, make('h2', { id: 'sourcesTitle' }, 'Three sources, and no copy'), make('button', { onclick: () => $('sources').close() }, 'Close')),
    make('p', { style: 'margin-top: .5rem' }, 'Each source stays where it is kept up to date. The page joins them when you ask something.'),
    make('div', { class: 'three' },
      make('section', { style: '--c: var(--good)' }, make('h3', {}, '.ifcdata: what was built'), make('p', {}, `${lab.file.count.toLocaleString('en-GB')} objects in ${size(lab.bytes.length)}: rooms, windows, devices with their maker and warranty, and which duct or pipe goes where. Work on a device goes into it too. The page has read ${size(lab.reads.bytes)} of it, some parts more than once.`)),
      make('section', { style: '--c: var(--now)' }, make('h3', {}, 'Brick: what each device does'), make('p', {}, `${lab.statements.toLocaleString('en-GB')} statements: ${lab.things.size} devices, what feeds what, and ${[...lab.things.values()].reduce((sum, thing) => sum + thing.points.length, 0)} points with their units. The devices, their places and what feeds what come from the model.`)),
      make('section', { style: '--c: var(--air)' }, make('h3', {}, 'Time series: the values'), make('p', {}, `${lab.series.size} series with a value for each minute. Here they are simulated, with three faults. In a real building this is the database of the controllers.`))),
    make('h3', {}, 'What was saved in the .ifcdata'),
    make('table', {}, make('tr', {}, make('th', {}, 'By'), make('th', {}, 'What'), make('th', {}, 'Layer'), make('th', { class: 'number' }, 'Size')),
      versions.map((version, i) => make('tr', {}, make('td', {}, version.who || 'Unknown'), make('td', {}, version.actions.map(({ what }) => what).filter(Boolean).join(', ') || (i ? 'Changed the layers' : 'Links to the Brick graph')), make('td', {}, lab.file.layers.find(({ name }) => name === version.layer)?.title ?? 'Base'), make('td', { class: 'number' }, i ? `+${size(sizes[i])}` : size(sizes[0])))).reverse()),
    make('div', { class: 'buttons' }, make('button', { onclick: () => save('facility.ifcdata', lab.bytes) }, 'Save the .ifcdata'), make('button', { onclick: () => save('facility.ifc', lab.file.toIfc()) }, 'Save it as an .ifc'),
      mine > 0 && make('button', { onclick: () => { forget = true; localStorage.removeItem(STORE); location.reload(); } }, 'Undo all I did here')),
  );
  $('sources').showModal();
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
  const svg = make('svg', { viewBox: '0 0 900 800', role: 'group', 'aria-label': 'The system: what feeds what' });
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
    const group = button(one, make('rect', { x, y, width: w, height: h, rx: 3 }), dot, make('text', { x: x + 27, y: line }, label), value);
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
  nodes.append(make('rect', { class: 'case', x: 10, y: 8, width: 880, height: 202, rx: 3 }));
  const title = button(ahu, make('rect', { x: 18, y: 13, width: 78, height: 27, rx: 3 }), make('text', { x: 28, y: 32 }, ahu.name));
  live.system.push(() => title.setAttribute('aria-pressed', isChosen(ahu)));
  nodes.append(title);
  pipe(`M${at(last) + wide / 2} ${above + 27}H${at(0) + 40}`, '--faint', air);
  pipe(`M0 ${below + 27}H${at(last) + wide / 2}V228H426V779`, '--air', air);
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
    if (coil === 'Heating_Coil') pipe(`M408 ${high}V787`, color, some);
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
    const y = 286 + i * 42.5;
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

const view = { paint() {}, zoom() {} };
const connect = on => { connected = on; $('trace').setAttribute('aria-pressed', on); };

async function startView() {
  if (!navigator.gpu) throw new Error('This browser has no WebGPU, so there is no 3D view.');
  const script = name => new Promise((resolve, reject) => document.head.append(make('script', { src: `${VIEWER}/${name}`, crossorigin: 'anonymous', onload: resolve, onerror: () => reject(new Error('The 3D view did not load. Check the network, and load the page again.')) })));
  const { sidecarFormatVersion } = await (await fetch(`${VIEWER}/build.json`)).json();
  await script('IfcViewerWeb.js');
  await script('ifcviewer.js');
  const viewer = await window.IfcViewer.create({ canvas: $('canvas'), sidecarFormatVersion, navPreset: 'map' });
  await viewer.ready;
  const light = () => {
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    viewer.setBackground(css('--sky'));
    viewer.setShading({ smoothNormals: true, key: dark ? 0.55 : 0.66, ambient: dark ? 0.45 : 0.8 });
  };
  light();
  viewer.setAmbientOcclusion({ enabled: true, intensity: 0.9 });
  viewer.setShadows({ enabled: true, strength: 0.35, sunRadius: 0.6 });
  viewer.setGround({ enabled: true, height: -0.4, opacity: 0.5 });
  viewer.setCamera({ fov: 22 });
  await viewer.addUrl(new URL('facility.ifcview', location.href).href);
  viewer.setFalseOrigin({ xyz: [0, 0, 0] });
  // It draws only when it is asked to. The poses have to wait until the shapes are there
  for (let tries = 0; !viewer.stats().objects.visible && tries < 200; tries++) {
    viewer.requestRedraw();
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const rows = await viewer.getObjects();
  const idOf = new Map(rows.map(({ guid, objectId }) => [guid, objectId]));
  const guidOf = new Map(rows.map(({ guid, objectId }) => [objectId, guid]));
  const typeOf = new Map(rows.map(({ guid, type }) => [guid, type]));
  viewer.hide(rows.filter(({ type }) => type === 'IfcGeographicElement').map(({ objectId }) => objectId)); // the ground has only shadows
  const { levels, level, risers, low, turns } = lab.parts();

  // How open the building is, 0 to 1. Each storey goes up, the walls get low, and what goes through a floor gets longer
  let open = 0;
  const angle = new Map([...turns.keys()].map(guid => [guid, 0]));
  const up = number => number * LIFT * open;
  function matrixOf(guid) {
    const number = level.get(guid) ?? 0;
    const riser = risers.get(guid);
    if (riser) {
      const [from, to] = [riser.low + up(number), riser.high + up(riser.to)];
      const scale = (to - from) / (riser.high - riser.low);
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, scale, 0, 0, 0, from - scale * riser.low, 1];
    }
    if (low.has(guid)) {
      const scale = 1 - 0.7 * open;
      return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, scale, 0, 0, 0, levels[number].z * (1 - scale) + up(number), 1];
    }
    const turn = turns.get(guid);
    if (!turn) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, up(number), 1];
    const [[x, y, z], [ox, oy, oz], c, s] = [turn.axis, turn.origin, Math.cos(angle.get(guid)), Math.sin(angle.get(guid))];
    const t = 1 - c;
    const m = [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c];
    const move = [0, 1, 2].map(i => [ox, oy, oz][i] - (m[i] * ox + m[i + 3] * oy + m[i + 6] * oz));
    return [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, move[0], move[1], move[2] + up(number), 1];
  }
  const pose = guids => { const some = [...guids].filter(guid => idOf.has(guid)); viewer.setPoses(new Uint32Array(some.map(guid => idOf.get(guid))), new Float32Array(some.flatMap(matrixOf))); };

  // The camera
  let flight = 0;
  const homeOf = () => {
    const { clientWidth, clientHeight } = $('canvas');
    const wide = Math.max(1, 1.02 * clientHeight / clientWidth);
    return open > 0.5 ? { target: [15, 7.5, 13], distance: 95 * wide, yaw: 292, pitch: 27 } : { target: [15, 7.5, 4.5], distance: 86 * wide, yaw: 304, pitch: 24 };
  };
  function fly(to, long = 900) {
    cancelAnimationFrame(flight);
    const from = viewer.getCamera(), start = performance.now();
    const step = () => {
      const t = calm.matches ? 1 : Math.min(1, (performance.now() - start) / long);
      const part = t * t * (3 - 2 * t);
      viewer.setCamera({ target: from.target.map((value, i) => value + (to.target[i] - value) * part), distance: from.distance ** (1 - part) * to.distance ** part, yaw: from.yaw + (((to.yaw - from.yaw + 540) % 360) - 180) * part, pitch: from.pitch + (to.pitch - from.pitch) * part });
      if (t < 1) flight = requestAnimationFrame(step);
    };
    step();
  }
  let lifting = 0;
  let atHome = true;
  viewer.onUserNavigate(() => { atHome = false; cancelAnimationFrame(flight); });
  function lift(to) {
    cancelAnimationFrame(lifting);
    $('lift').setAttribute('aria-pressed', to > 0);
    const from = open, start = performance.now();
    const step = () => {
      const t = calm.matches ? 1 : Math.min(1, (performance.now() - start) / 1500);
      open = from + (to - from) * (1 - (1 - t) ** 3);
      pose(idOf.keys());
      view.paint(false);
      if (t < 1) lifting = requestAnimationFrame(step);
    };
    step();
    if (atHome) { const before = open; open = to; const goal = homeOf(); open = before; fly(goal, 1500); }
  }

  // Colours: the floors have what the rooms say. With connections, all else is only a shadow of itself
  let painted = new Map();
  function wayOf() {
    if (!connected || !chosen) return null;
    const { room, thing, guid } = chosen;
    if (thing) {
      const trouble = troubleOf(thing);
      const rooms = trouble?.rooms.length ? trouble.rooms : [...new Set([thing, ...lab.downstream(thing)].flatMap(one => (one.zones.length ? [one.room] : [])))];
      const own = [thing, ...thing.parts].map(one => one.guid);
      return { guids: new Set([...own, ...(trouble && rooms.length ? lab.way(thing, rooms) : lab.ways(own))]), rooms };
    }
    const guids = lab.ways(room ? room.ends : [guid]);
    return { guids, rooms: room ? [room] : lab.served.filter(one => one.ends.some(end => guids.has(end))) };
  }
  let way = null;
  view.paint = (again = true) => {
    if (again) way = wayOf();
    const next = new Map();
    const ghost = `${css('--faint')}16`;
    if (way) for (const guid of idOf.keys()) if (!way.guids.has(guid)) next.set(guid, typeOf.get(guid) === 'IfcSlab' ? `${css('--faint')}22` : ghost);
    for (const room of lab.served) next.set(room.floor, way && !way.rooms.includes(room) ? `${LOOKS[look].color(room)}30` : LOOKS[look].color(room));
    for (const { thing, level: how } of alarms) if (thing.guid && !thing.unit) next.set(thing.guid, css(how === 'alarm' ? '--alarm' : '--now'));
    const groups = new Map();
    for (const guid of new Set([...painted.keys(), ...next.keys()])) {
      const color = next.get(guid) ?? null;
      if ((painted.get(guid) ?? null) !== color) groups.set(color, [...(groups.get(color) ?? []), idOf.get(guid)]);
    }
    for (const [color, ids] of groups) viewer.setColor(ids.filter(Boolean), color);
    painted = next;
    const guid = chosen?.room ? chosen.room.floor : chosen?.thing?.guid ?? chosen?.guid;
    const picked = guid && idOf.has(guid) ? [idOf.get(guid)] : [];
    if (again) viewer.setSelection(chosen?.room ? [] : picked);
    drawTags();
  };

  // A tag at each room, at the large devices and at what needs attention. They are buttons, so the keyboard gets there too
  const tags = new Map();
  function drawTags() {
    const wanted = new Map(lab.served.map(room => [room, 'room']));
    for (const thing of lab.things.values()) if (['AHU', 'Chiller', 'Boiler'].some(name => lab.isA(thing, name)) || troubleOf(thing) || (chosen?.thing === thing && !thing.room)) wanted.set(thing, 'device');
    for (const [one, { button }] of tags) if (!wanted.has(one)) { button.remove(); tags.delete(one); }
    for (const [one, kind] of wanted) {
      let tag = tags.get(one);
      if (!tag) {
        const button = make('button', { onclick: () => { const trouble = kind === 'device' && troubleOf(one); if (trouble) openAlarm(trouble); else choose(kind === 'room' ? { room: one } : { thing: one }); }, title: kind === 'room' ? `${one.number} ${one.name}` : named(one.kind) });
        const [x, y, z] = kind === 'room' ? one.middle : lab.whereIs(one);
        const shift = kind === 'room' ? [0, 0, 0.4] : lab.isA(one, 'AHU') ? [4.8, 0, 4.6] : lab.isA(one, 'Chiller') ? [2.3, 0, 2.6] : one.whole ? [0.2, 0, 2] : [0, 0, 1.4];
        tag = { button, place: [x + shift[0], y + shift[1], z + shift[2]], level: kind === 'room' ? levels.findIndex(({ name }) => name === one.storey) : level.get(one.guid) };
        tags.set(one, tag);
        $('tags').append(button);
      }
      const trouble = kind === 'device' && troubleOf(one);
      const words = kind === 'room' ? LOOKS[look].say(one) : one.name;
      if (tag.button.textContent !== words) tag.button.textContent = words;
      tag.button.className = `${kind}${trouble ? ` trouble ${trouble.level}` : ''}${way && !(kind === 'room' ? way.rooms.includes(one) : way.guids.has(one.guid)) ? ' far' : ''}`;
      tag.button.setAttribute('aria-label', kind === 'room' ? `${one.name}: ${words}` : `${one.name}${trouble ? `: ${trouble.title}` : ''}`);
      tag.button.setAttribute('aria-pressed', isChosen(one));
    }
  }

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
    for (const { button, place: [x, y, z], level: number } of tags.values()) {
      const spot = viewer.projectWorld([x, y, z + up(number)]);
      button.style.transform = spot ? `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -50%)` : 'translate(-999px, 0)';
    }
  });
  viewer.onSelect(one => {
    const guid = one && guidOf.get(one.objectId);
    if (!guid) return choose(null);
    const thing = lab.byGuid.get(guid);
    const room = lab.roomByGuid.get(guid) ?? thing?.room;
    if (lab.roomByGuid.has(guid) || lab.isA(thing ?? { node: '' }, 'Thermostat')) choose({ room });
    else if (thing) choose({ thing });
    else if (lab.to.has(guid) || lab.back.has(guid)) choose({ guid });
    else choose(null);
  });

  view.zoom = guid => {
    const room = lab.roomByGuid.get(guid), thing = lab.byGuid.get(guid);
    const place = room ? [...room.middle] : thing ? lab.whereIs(thing) : null;
    if (!place) return;
    const number = room ? levels.findIndex(({ name }) => name === room.storey) : level.get(guid);
    const big = lab.isA(thing ?? { node: '' }, 'AHU');
    atHome = false;
    fly({ target: [place[0] + (big ? 4.8 : 0), place[1], place[2] + up(number) + 1], distance: room || big ? 34 : 18, yaw: 292, pitch: 34 });
  };
  $('home').addEventListener('click', () => { atHome = true; fly(homeOf()); });
  $('lift').addEventListener('click', () => lift(open > 0.5 ? 0 : 1));
  $('trace').addEventListener('click', () => { connect(!connected); if (connected && !chosen) toast('Choose a room or a device to see what is connected to it.'); view.paint(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { light(); painted.clear(); viewer.clearColors(); drawLegend(); view.paint(); refresh(); });
  new ResizeObserver(() => { if (atHome) viewer.setCamera(homeOf()); }).observe($('canvas'));

  viewer.setCamera(homeOf());
  pose(idOf.keys());
  view.paint();
  $('state').textContent = '';
  setTimeout(() => lift(1), calm.matches ? 0 : 500);
}

function drawLegend() {
  const { title, ends, ramp } = LOOKS[look];
  $('legend').replaceChildren(title, make('i', { style: `background: linear-gradient(90deg, ${ramp().join(', ')})` }), make('div', {}, ends.map(end => make('span', {}, end))));
}

// ---- Start ----

function showWay(name) {
  document.body.classList.toggle('system', name === 'system');
  $('system').hidden = name !== 'system';
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.view === name));
}

try {
  const [model, brick, classes] = await Promise.all([read('facility.ifcdata').then(answer => answer.arrayBuffer()), read('facility.brick.ttl').then(answer => answer.text()), read('brick.classes.ttl').then(answer => answer.text())]);
  lab = await Facility.open({ model: new Uint8Array(model), brick, classes, saves: (kept.saves ?? []).map(toBytes), events: kept.events ?? [] });
  drawAlarms();
  drawHeader();
  drawList();
  drawPanel();
  drawSystem();
  drawLegend();
  showWay('building');
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => showWay(button.dataset.view)));
  document.querySelectorAll('[data-list]').forEach(tab => {
    tab.addEventListener('click', () => { list = tab.dataset.list; drawList(); });
    tab.addEventListener('keydown', event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { list = list === 'rooms' ? 'things' : 'rooms'; drawList(); document.querySelector(`[data-list=${list}]`).focus(); } });
  });
  const looks = [...document.querySelectorAll('[data-look]')];
  const press = () => looks.forEach(button => button.setAttribute('aria-pressed', button.dataset.look === look));
  looks.forEach(button => button.addEventListener('click', () => { look = button.dataset.look; press(); drawLegend(); view.paint(false); }));
  press();

  let before = performance.now(), last = -1, drawn = 0;
  setInterval(() => {
    const time = performance.now();
    if (seen === null || speed) now = Math.min(EVENING, now + Math.min(1, (time - before) / 1000) * speed);
    before = time;
    if (now >= EVENING) speed = 0;
    const next = Math.floor(minute());
    if (next === last || time - drawn < 240) return; // four times a second is enough to read
    [last, drawn] = [next, time];
    drawAlarms();
    refresh();
    view.paint(false);
  }, 60);
  addEventListener('pagehide', () => { if (lab.saves.length || lab.events.length) keep(); });
  startView().catch(error => {
    console.error(error);
    $('state').textContent = error.message;
    showWay('system');
  });
} catch (error) {
  console.error(error);
  $('state').textContent = `The building did not load. ${error.message}`;
}
