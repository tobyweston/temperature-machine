import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assignColours, changeOverHour, joinRooms, lastSeen, parseHistory, serverTimezone, sparkPath, stats} from '../src/model.js';
import {degrees, signed} from '../src/format.js';

const series = (label, ...points) => ({label, data: points.map(([x, y]) => ({x: x * 1000, y}))});
const live = (name, ...celsius) => ({host: {name}, seconds: 1, sensors: celsius.map((value, i) => ({name: `28-${i}`, temperature: {celsius: value}}))});

test('reads the server\'s number format, and NaN as a gap', () => {
  const {times, rooms} = parseHistory([series('study-sensor-1', [30, '+1.9625000000E01'], [60, 'NaN'])]);
  assert.deepEqual(times, [30, 60]);
  assert.deepEqual(rooms[0].sensors[0].values, [19.625, null]);
});

test('also reads plain numbers', () => {
  assert.deepEqual(parseHistory([series('study-sensor-1', [30, 19.5], [60, null])]).rooms[0].mean, [19.5, null]);
});

test('groups sensors by room and averages the ones that have a reading', () => {
  const {rooms} = parseHistory([
    series('bed-sensor-2', [30, '22'], [60, '22']), series('bed-sensor-1', [30, '20'], [60, 'NaN']), series('my-sensor-hut-sensor-1', [30, '5'])
  ]);
  assert.deepEqual(rooms.map(room => room.name), ['bed', 'my-sensor-hut']);
  assert.deepEqual(rooms[0].sensors.map(sensor => sensor.number), [1, 2]);
  assert.deepEqual(rooms[0].mean, [21, 22]);
  assert.deepEqual(rooms[1].mean, [5, null]);
});

test('joins live sensors to history by position, and keeps rooms that have gone quiet', () => {
  const history = parseHistory([series('bed-sensor-1', [30, '20']), series('bed-sensor-2', [30, '22']), series('loft-sensor-1', [30, '12'])]);
  const [bed, loft, study] = joinRooms([live('study', 19), live('bed', 20.5, 22.5)], history);
  assert.equal(bed.now, 21.5);
  assert.deepEqual(bed.sensors.map(({number, id, now, values}) => [number, id, now, values]), [[1, '28-0', 20.5, [20]], [2, '28-1', 22.5, [22]]]);
  assert.equal(loft.now, null);
  assert.equal(study.mean, null);
});

test('copes with nothing at all', () => {
  assert.deepEqual(joinRooms([], null), []);
  assert.deepEqual(parseHistory([]), {times: [], rooms: []});
  assert.equal(stats([null]), null);
  assert.equal(sparkPath([null, null], 10, 10), '');
  assert.equal(lastSeen([1], [null]), null);
});

test('change over an hour needs a reading from about an hour ago', () => {
  assert.equal(changeOverHour([0, 1800, 3600], [18, 19, 20], 20.5), 2.5);
  assert.equal(changeOverHour([0, 1800, 3600], [null, 19, 20], 20.5), null);
});

test('colours stay with their room', () => {
  const first = assignColours(['bed', 'study']);
  assert.deepEqual(first, {bed: 1, study: 2});
  assert.deepEqual(assignColours(['attic', 'bed', 'study'], first), {bed: 1, study: 2, attic: 3});
  assert.equal(assignColours([...'abcdefghi']).i, 0);
});

test('finds the server\'s timezone among several addresses', () => {
  const connections = [{host: {timezone: 'Europe/Paris'}, ip: {value: '10.0.0.2'}}, {host: {timezone: 'Europe/London'}, ip: {value: '10.0.0.1'}}];
  assert.equal(serverTimezone(connections, '127.0.0.1, 10.0.0.1'), 'Europe/London');
  assert.equal(serverTimezone(connections, null), null);
  assert.equal(serverTimezone([], null), null);
});

test('formats numbers', () => {
  assert.equal(degrees(-0.04), '0.0');
  assert.equal(degrees(-3.25), '−3.3');
  assert.equal(signed(0.52), '+0.5');
  assert.equal(signed(null), '–');
});
