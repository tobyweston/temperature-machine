import test from 'node:test';
import assert from 'node:assert/strict';
import {draw, POINTS, readings, scale, tap} from '../assets/js/display.js';

const now = new Date(2027, 0, 1, 16, 20).getTime();
const home = {count: 2, open: null, range: 0, picked: -1, now};
const count = (svg, pattern) => [...svg.matchAll(pattern)].length;

test('shows every room from two to eight, sorted by name', () => {
  for (let rooms = 2; rooms <= 8; rooms++) {
    const names = [...draw({...home, count: rooms}).matchAll(/data-do="open:(\w+)"/g)].map(([, name]) => name);
    assert.equal(names.length, rooms);
    assert.deepEqual(names, [...names].sort());
  }
});

test('has a line for each room, until there are too many to fit', () => {
  assert.deepEqual([2, 3, 4, 5, 8].map(rooms => count(draw({...home, count: rooms}), /<path/g)), [2, 3, 4, 0, 0]);
});

test('a room keeps its colour as others join', () => {
  const colour = rooms => readings(rooms, now).find(({name}) => name === 'lounge').colour;
  assert.equal(colour(2), colour(8));
});

test('opens a room at 24 hours, and goes back', () => {
  const open = tap({...home, range: 2}, 'open:lounge');
  assert.equal(open.open, 'lounge');
  assert.equal(open.range, 0);
  assert.match(draw(open), /Past hour/);
  assert.equal(tap(open, 'back').open, null);
});

test('reads a point on the chart, and tapping it again puts it away', () => {
  const open = tap(home, 'open:study'), read = tap(open, 'chart', 70);
  assert.match(draw(read), /<circle/);
  assert.equal(tap(read, 'chart', 73).picked, -1);
  assert.equal(tap(read, 'chart', 100).picked, 100);
  assert.equal(tap(read, 'range:1').picked, -1);
});

test('says when a room is an average', () => {
  assert.match(draw({...home, count: 4, open: 'kitchen'}), /Average of 3 sensors/);
  assert.doesNotMatch(draw({...home, open: 'study'}), /Average of/);
});

test('draws every room, range and point without a gap', () => {
  for (const {name} of readings(8, now)) for (const range of [0, 1, 2]) for (const picked of [-1, 0, POINTS - 1])
    assert.doesNotMatch(draw({...home, count: 8, open: name, range, picked}), /NaN|undefined/);
});

test('the chart runs between round numbers', () => {
  assert.deepEqual(scale(17.3, 19.9), {step: 1, bottom: 17, top: 20});
  assert.deepEqual(scale(18, 18), {step: .5, bottom: 18, top: 18.5});
});
