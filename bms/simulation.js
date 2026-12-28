// This file was generated with the assistance of an AI coding tool.

/**
 * The invented values of the facility for one summer day: a value for each minute and each time series. It stands in for the controllers
 * and the database of a real building, so the page only knows it by the ids of the series that the Brick graph has.
 *
 * It is the same every time. `events` has what a person did, and the day goes on from there: `{ at, what, id, value }`, with
 * `what` "want" (a temperature), "switch" (a pump) or "repair" (a device).
 */

export const MINUTES = 1440;
/** What goes wrong on this day, and when. */
export const FAULTS = { pump: { id: 'chwp-1', at: 12 * 60 + 38 }, damper: { id: 'vav-1.07', at: 8 * 60 + 50, position: 14 }, filter: { id: 'air-filter' } };

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from, to, value) => { const t = clamp((value - from) / (to - from)); return t * t * (3 - 2 * t); };
/** 1 between two hours, with soft ends. */
const between = (hour, from, to, soft = 0.4) => smooth(from - soft, from + soft, hour) * (1 - smooth(to - soft, to + soft, hour));
const grains = {}; // each number of the noise is made once
/** A little noise that is the same each time: -1 to 1. */
const noise = (seed, minute, slow = 7) => {
  const at = minute / slow;
  const row = grains[seed] ??= [];
  const point = n => row[n] ??= (x => (x - Math.floor(x)) * 2 - 1)(Math.sin(n * 127.1 + seed * 311.7) * 43758.5453);
  const [low, part] = [Math.floor(at), at % 1];
  return point(low) + (point(low + 1) - point(low)) * part * part * (3 - 2 * part);
};
const seedOf = text => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);

const PEOPLE = { // the part of the seats that is taken
  Office: hour => 0.85 * between(hour, 8.4, 17.4, 0.8) * (1 - 0.6 * between(hour, 12.2, 13)),
  Meeting: (hour, seed) => 0.8 * (between(hour, 9 + (seed % 3) / 4, 10.7, 0.1) + between(hour, 11.1, 12, 0.1) * (seed % 2) + between(hour, 13.2 + (seed % 2) / 4, 14.8, 0.1) + 0.6 * between(hour, 15.5, 16.6, 0.1)),
  Training: hour => 0.9 * (between(hour, 9, 12, 0.15) + between(hour, 13, 16, 0.15)),
  Café: hour => 0.35 * between(hour, 9.6, 10.6) + 0.9 * between(hour, 11.9, 13.3) + 0.4 * between(hour, 14.8, 15.8),
  Laboratory: hour => 0.7 * between(hour, 8, 17, 0.7),
  Lounge: hour => 0.45 * between(hour, 8, 18, 0.6),
};
/** How strong the sun is on a wall, in W/m², for its side. */
const SUN = {
  South: hour => 420 * Math.max(0, Math.sin((hour - 6.6) / 13.2 * Math.PI)) ** 1.5, North: hour => 85 * between(hour, 6, 21, 1.5),
  East: hour => 520 * between(hour, 6.2, 10.8, 1.3), West: hour => 560 * between(hour, 15, 20, 1.6),
};

/** `rooms` has what the model says: `{ vav, unit, area, people, use, wanted, air, glass: [{ side, area }] }`, with the air in m³/h. */
export function simulate(rooms, events = []) {
  const series = new Map();
  const dayOf = id => { if (!series.has(id)) series.set(id, new Float32Array(MINUTES)); return series.get(id); };
  const put = (id, minute, value) => { dayOf(id)[minute] = value; };
  const done = (what, id, minute) => events.findLast(one => one.what === what && one.id === id && one.at <= minute);
  const most = rooms.reduce((sum, room) => sum + room.air, 0);
  const state = rooms.map(room => ({ room, seed: seedOf(room.vav), t: room.wanted + 1.3, sum: 0, co2: 430, damper: 0, days: {} })); // `days` has the series of a room, to find them only once
  for (const { room, days } of state) {
    for (const name of ['zone_air_temperature_sensor', 'target_zone_air_temperature_setpoint', 'zone_co2_level_sensor', 'occupancy_count_sensor']) days[name] = dayOf(`${room.unit}/${name}`);
    for (const name of ['supply_air_flow_sensor', 'supply_air_flow_setpoint', 'damper_position_command', 'damper_position_sensor', 'reheat_command']) days[name] = dayOf(`${room.vav}/${name}`);
  }
  let coil = 0; // how cold the cooling coil is: 0 as the air, 1 as wanted
  let water = 15, hot = 38, fires = 0, tReturn = 24, reheated = 0, cooling = 0;

  for (let minute = 0; minute < MINUTES; minute++) {
    const hour = minute / 60;
    const day = Math.max(0, Math.sin((hour - 5.3) / 16 * Math.PI));
    const outside = 18.5 + 12.5 * Math.max(0, Math.sin((hour - 7.8) / 15.4 * Math.PI)) ** 1.2 - 1.5 * between(hour, 1, 6, 2) + 0.15 * noise(1, minute, 12);
    const cloud = 1 - 0.16 * Math.max(0, noise(2, minute, 34)) * day;
    const sun = 930 * day ** 1.3 * cloud;
    const open = hour >= 6 && hour < 19;

    // The pumps, the chiller and the boiler
    const pumps = [1, 2].map(number => {
      const id = `chwp-${number}`;
      const asked = open && hour >= 6.5 && (done('switch', id, minute)?.value ?? Number(number === 1));
      const broken = id === FAULTS.pump.id && minute >= FAULTS.pump.at && !done('repair', id, minute);
      const runs = Number(asked && !broken);
      put(`${id}/on_off_command`, minute, Number(asked));
      put(`${id}/on_off_status`, minute, runs);
      put(`${id}/electric_power_sensor`, minute, runs * (0.92 + 0.02 * noise(number, minute)));
      put(`${id}/chilled_water_flow_sensor`, minute, runs * (2.35 + 0.04 * noise(number + 4, minute)));
      return runs;
    });
    const chilled = Math.min(1, pumps[0] + pumps[1]);
    water += chilled ? (7 + 0.35 * Math.sin(minute / 4) - water) * 0.18 : (Math.min(outside, 22) - water) * 0.012;
    coil += chilled ? (clamp((16 - water) / 8) - coil) * 0.14 : -coil * 0.075;
    for (const number of [1, 2]) {
      const id = `hwp-${number}`;
      const runs = Number(open && Boolean(done('switch', id, minute)?.value ?? Number(number === 1)));
      put(`${id}/on_off_command`, minute, runs);
      put(`${id}/on_off_status`, minute, runs);
      put(`${id}/electric_power_sensor`, minute, runs * (0.41 + 0.01 * noise(number + 9, minute)));
      put(`${id}/hot_water_flow_sensor`, minute, runs * (0.9 + 0.02 * noise(number + 12, minute)));
    }
    fires = Number(open && (hot < 44 || (fires && hot < 52))); // on and off, to keep the water warm
    hot += fires ? 0.65 : (24 - hot) * 0.0035 - reheated * 0.03;

    // The air handling unit, with what the rooms asked for in the minute before
    const need = state.reduce((sum, { damper, room }) => sum + damper / 100 * room.air, 0);
    const speed = open ? 34 + 61 * clamp(need / most) : 0;
    const useful = open && tReturn < outside;
    const mixed = useful ? tReturn + 0.32 * (outside - tReturn) : Math.min(outside, tReturn);
    const supply = open ? mixed - coil * Math.max(0, mixed - 13.2) + 0.8 : tReturn;
    const flow = open ? need * (0.98 + 0.01 * noise(20, minute)) : 0;
    const dirty = done('repair', FAULTS.filter.id, minute) ? 100 : 318;
    cooling = flow / 3600 * 1.2 * 1.005 * Math.max(0, mixed + 0.8 - supply); // kW
    const chiller = chilled ? 1.6 + cooling / 3.4 : 0.15;
    const fans = [5.5, 3.8].map(size => (speed / 100) ** 3 * size);
    for (const [id, value] of Object.entries({
      'ahu-1/supply_air_temperature_sensor': supply, 'ahu-1/supply_air_temperature_setpoint': 14, 'ahu-1/return_air_temperature_sensor': tReturn,
      'ahu-1/supply_air_flow_sensor': flow, 'ahu-1/supply_air_static_pressure_sensor': open ? 250 + 9 * noise(21, minute) : 0,
      'outside-air-damper/damper_position_command': open ? 100 : 0, 'exhaust-air-damper/damper_position_command': open ? 100 : 0,
      'air-filter/filter_differential_pressure_sensor': dirty * (flow / most / 0.62) ** 1.3 * (1 + 0.012 * noise(22, minute)),
      'heat-recovery-wheel/on_off_status': Number(useful), 'heating-coil/heating_command': open && hour < 6.8 ? 22 : 0,
      'cooling-coil/cooling_command': open && hour >= 6.5 ? (chilled ? clamp(18 + cooling * 1.7, 0, 100) : 100) : 0,
      'supply-fan/fan_speed_command': speed, 'supply-fan/on_off_status': Number(open), 'supply-fan/electric_power_sensor': fans[0],
      'return-fan/fan_speed_command': speed * 0.92, 'return-fan/on_off_status': Number(open), 'return-fan/electric_power_sensor': fans[1],
      'ch-1/leaving_chilled_water_temperature_sensor': water, 'ch-1/on_off_status': chilled, 'ch-1/electric_power_sensor': chiller,
      'condenser-fan-1/on_off_status': chilled, 'condenser-fan-2/on_off_status': Number(chilled && cooling > 18),
      'b-1/leaving_hot_water_temperature_sensor': hot, 'b-1/on_off_status': fires, 'b-1/thermal_power_sensor': fires * (14 + noise(16, minute)),
      'crac-1/return_air_temperature_sensor': 24.2 + 0.35 * Math.sin(minute / 9) + 0.1 * noise(23, minute), 'crac-1/on_off_status': 1, 'crac-1/electric_power_sensor': 2.5 + 0.25 * Math.sin(minute / 9),
      'ws-1/outside_air_temperature_sensor': outside, 'ws-1/solar_irradiance_sensor': sun, 'inv-1/electric_power_sensor': sun * 0.0215,
    })) put(id, minute, value);

    // The rooms
    let seated = 0, warmth = 0;
    reheated = 0;
    for (const one of state) {
      const { room, seed, days } = one;
      const wanted = done('want', room.unit, minute)?.value ?? room.wanted;
      const people = Math.round(room.people * clamp(PEOPLE[room.use](hour, seed) + 0.05 * noise(seed, minute, 25) * between(hour, 8, 17)));
      const over = one.t - wanted;
      one.sum = clamp(one.sum + over * 0.01, 0, 0.75);
      const air = clamp(Math.max(over * 0.55 + one.sum, (one.co2 - 850) / 450));
      const asked = open ? 18 + 82 * air : 0;
      const stuck = room.vav === FAULTS.damper.id && minute >= FAULTS.damper.at && !done('repair', room.vav, minute);
      one.damper += clamp((stuck ? FAULTS.damper.position : asked) - one.damper, -12, 12);
      const comes = one.damper / 100 * room.air * (open ? 1 : 0);
      const reheat = open && over < -0.8 ? clamp((-over - 0.8) / 1.5) * 100 : 0;
      const warm = reheat / 100 * room.air / 3600 * 1.2 * 1005 * 12; // W
      const glass = room.glass.reduce((sum, { side, area }) => sum + SUN[side](hour) * cloud * area * 0.19, 0);
      const things = room.area * (room.use === 'Laboratory' ? 14 : 7) * (0.15 + 0.85 * between(hour, 8, 17.6, 0.7));
      const watts = people * 85 + glass + things + warm + (outside - one.t) * (room.area * 0.45 + room.glass.reduce((sum, { area }) => sum + area, 0)) + comes / 3600 * 1.2 * 1005 * (supply - one.t);
      one.t += watts * 60 / (room.area * 3.5 * 1.2 * 1005 * 15);
      one.co2 += people * 0.0052 * 60 / 1000 * 1e6 / (room.area * 3.5) - (one.co2 - 430) * ((comes * 0.75 + room.area * 0.5) / 60 / (room.area * 3.5));
      reheated += warm / 1000;
      seated += people;
      warmth += one.t;
      days.zone_air_temperature_sensor[minute] = one.t + 0.05 * noise(seed + 1, minute, 4);
      days.target_zone_air_temperature_setpoint[minute] = wanted;
      days.zone_co2_level_sensor[minute] = one.co2 + 6 * noise(seed + 2, minute, 5);
      days.occupancy_count_sensor[minute] = people;
      days.supply_air_flow_sensor[minute] = comes * (1 + 0.012 * noise(seed + 3, minute, 3));
      days.supply_air_flow_setpoint[minute] = asked / 100 * room.air;
      days.damper_position_command[minute] = asked;
      days.damper_position_sensor[minute] = one.damper;
      days.reheat_command[minute] = reheat;
    }
    tReturn += (warmth / state.length + 0.4 - tReturn) * 0.1;
    const used = 4.2 + seated * 0.11 + 5.5 * between(hour, 7.2, 18.4, 0.8) + chiller + fans[0] + fans[1] + (pumps[0] + pumps[1]) * 0.92 + 0.41 * open + 2.5;
    put('em-1/electric_power_sensor', minute, used - sun * 0.0215 + 0.25 * noise(30, minute, 5));
  }
  return series;
}
