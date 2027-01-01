// Pure functions that turn what the server sends into what the views draw. No DOM, no fetch.

import {duration, gigabytes, percentage} from './format.js';

const SENSOR_LABEL = /^(.*)-sensor-(\d+)$/;

export const SERIES_COLOURS = 8;

/** Values arrive as strings like "+1.9625000000E01" or "NaN". Gaps become null so lines break. */
function toCelsius(value) {
  if (value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * [{label: 'study-sensor-1', data: [{x: millis, y: '+1.9E01'}]}]
 *   => {times: [seconds], rooms: [{name, sensors: [{number, values}], mean: values}]}
 */
export function parseHistory(series) {
  const times = sharedTimes(series);
  const position = new Map(times.map((time, index) => [time, index]));
  const rooms = new Map();

  for (const {label, data} of series) {
    const [, name, number] = label.match(SENSOR_LABEL) || [null, label, '1'];
    const values = new Array(times.length).fill(null);
    for (const {x, y} of data) values[position.get(x / 1000)] = toCelsius(y);
    if (!rooms.has(name)) rooms.set(name, {name, sensors: []});
    rooms.get(name).sensors.push({number: Number(number), values});
  }

  for (const room of rooms.values()) {
    room.sensors.sort((a, b) => a.number - b.number);
    room.mean = meanOf(room.sensors.map(sensor => sensor.values), times.length);
  }
  return {times, rooms: [...rooms.values()].sort(byName)};
}

function sharedTimes(series) {
  const times = new Set();
  for (const {data} of series) for (const {x} of data) times.add(x / 1000);
  return [...times].sort((a, b) => a - b);
}

function meanOf(columns, length) {
  if (columns.length === 1) return columns[0];
  return Array.from({length}, (_, i) => average(columns.map(column => column[i]).filter(v => v !== null)));
}

export function average(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function byName(a, b) {
  return a.name.localeCompare(b.name, undefined, {numeric: true});
}

/**
 * Join live readings to history. The server writes a room's sensors to its database in the order
 * they're reported, so the nth live sensor is `<room>-sensor-n`.
 * Rooms with history but no live reading are kept, and are offline.
 */
export function joinRooms(measurements, history) {
  const rooms = new Map();
  for (const past of history ? history.rooms : []) {
    rooms.set(past.name, {
      name: past.name, now: null, seconds: null, mean: past.mean,
      sensors: past.sensors.map(({number, values}) => ({number, id: null, now: null, values}))
    });
  }
  for (const {host, seconds, sensors} of measurements) {
    const room = rooms.get(host.name) || {name: host.name, mean: null, sensors: []};
    sensors.forEach((reading, index) => {
      const number = index + 1;
      let sensor = room.sensors.find(s => s.number === number);
      if (!sensor) room.sensors.push(sensor = {number, values: null});
      sensor.id = reading.name;
      sensor.now = reading.temperature.celsius;
    });
    room.sensors.sort((a, b) => a.number - b.number);
    room.now = average(sensors.map(s => s.temperature.celsius).filter(v => v !== null));
    room.seconds = seconds;
    rooms.set(host.name, room);
  }
  return [...rooms.values()].sort(byName);
}

export function stats(values) {
  const present = (values || []).filter(value => value !== null);
  if (!present.length) return null;
  let min = Infinity, max = -Infinity, sum = 0;
  for (const value of present) {
    if (value < min) min = value;
    if (value > max) max = value;
    sum += value;
  }
  return {min, max, mean: sum / present.length};
}

/** The last recorded value: {value, time}, or null. */
export function lastSeen(times, values) {
  if (!values) return null;
  for (let i = values.length - 1; i >= 0; i--)
    if (values[i] !== null) return {value: values[i], time: times[i]};
  return null;
}

/** How far `now` is from the reading an hour before the end of the history, or null if there isn't one. */
export function changeOverHour(times, values, now) {
  if (!values || !times.length || now === null) return null;
  const target = times[times.length - 1] - 3600;
  let closest = null;
  for (let i = times.length - 1; i >= 0 && times[i] >= target - 300; i--)
    if (values[i] !== null && times[i] <= target + 300
        && (closest === null || Math.abs(times[i] - target) < Math.abs(times[closest] - target))) closest = i;
  return closest === null ? null : now - values[closest];
}

/** Rooms keep their colour between visits; a new room takes the first free slot. Beyond 8, slot 0 (grey). */
export function assignColours(names, remembered = {}) {
  const assigned = {};
  const free = new Set(Array.from({length: SERIES_COLOURS}, (_, i) => i + 1));
  for (const name of names)
    if (free.has(remembered[name])) {
      assigned[name] = remembered[name];
      free.delete(remembered[name]);
    }
  for (const name of names)
    if (!(name in assigned)) {
      const [slot = 0] = free;
      assigned[name] = slot;
      free.delete(slot);
    }
  return assigned;
}

/** SVG path for a sparkline, averaged into at most `buckets` points, with breaks where data is missing. */
export function sparkPath(values, width, height, buckets = 60) {
  const summary = stats(values);
  if (!summary) return '';
  const size = Math.max(1, Math.ceil(values.length / buckets));
  const points = [];
  for (let i = 0; i < values.length; i += size)
    points.push(average(values.slice(i, i + size).filter(value => value !== null)));
  const span = Math.max(summary.max - summary.min, 1);
  const middle = (summary.max + summary.min) / 2;
  let path = '', pen = 'M';
  points.forEach((value, i) => {
    if (value === null) return void (pen = 'M');
    const x = points.length === 1 ? 0 : (i / (points.length - 1)) * width;
    const y = height / 2 - ((value - middle) / span) * (height - 2);
    path += `${pen}${x.toFixed(1)} ${y.toFixed(1)}`;
    pen = 'L';
  });
  return path;
}

/** The server's own timezone, from its entry in the connections list. */
export function serverTimezone(connections, forwardedHost) {
  const own = serverAddresses(forwardedHost);
  const server = connections.find(({ip}) => own.includes(ip.value));
  if (server && server.host.timezone) return server.host.timezone;
  const zones = new Set(connections.map(({host}) => host.timezone).filter(Boolean));
  return zones.size === 1 ? [...zones][0] : null;
}

export function serverAddresses(forwardedHost) {
  return (forwardedHost || '').split(',').map(ip => ip.trim()).filter(Boolean);
}

/** The fraction of a sensor's reads that failed in the last 24 hours, or null if there weren't any. */
export function failureRate({hours}) {
  const total = hours.reduce((sum, hour) => sum + hour.total, 0);
  return total ? hours.reduce((sum, hour) => sum + hour.failed, 0) / total : null;
}

/** What's wrong with a sensor, or null. The odd failed read is normal, so it takes a few. */
export function sensorProblem(sensor) {
  const failures = sensor.hours.reduce((sum, {failed}) => sum + failed, 0);
  if (sensor.lastGood === null) return failures > 5 ? 'has never been read' : null;
  if (sensor.lastGood > 60) return `hasn’t been read for ${duration(sensor.lastGood)}`;
  const rate = failureRate(sensor);
  return failures > 5 && rate >= 0.01 ? `fails ${percentage(rate)} of reads` : null;
}

export const HOT = 80;        // a Pi slows itself down from here
const FULL = 0.9;

export const isHot = ({cpuTemperature}) => cpuTemperature !== null && cpuTemperature >= HOT;
export const isFull = ({disk}) => disk !== null && disk.used / disk.total >= FULL;

/** What needs attention on a machine, each worded to follow its name. */
export function machineProblems({active, report, error}) {
  const problems = [];
  if (!active) problems.push(error ? 'has stopped sending readings and isn’t answering' : 'hasn’t sent a reading in the last 5 minutes');
  const {machine, sensors = []} = report || {};
  if (machine && isHot(machine)) problems.push(`is running hot, at ${Math.round(machine.cpuTemperature)}°C`);
  if (machine && isFull(machine)) problems.push(`has ${gigabytes(machine.disk.total - machine.disk.used)} GB of disk left`);
  for (const sensor of sensors) {
    const problem = sensorProblem(sensor);
    if (problem) problems.push(`sensor ${sensor.name} ${problem}`);
  }
  return problems;
}

/** "Raspbian GNU/Linux 13 (trixie)" => "Raspbian 13 (trixie)" */
export const shortSystem = os => os.replace('GNU/Linux ', '');

/** "Raspberry Pi Zero W Rev 1.1" => "Pi Zero W" */
export const shortModel = model => model.replace(/^Raspberry /, '').replace(/ Rev .*$/, '');
