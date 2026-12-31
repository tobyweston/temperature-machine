import test from 'node:test';
import assert from 'node:assert/strict';
import {crc, hex, scratchpad, sixteenths} from '../assets/js/sensor.js';

const bytes = (celsius, bits) => scratchpad(celsius, bits).map(hex).join(' ');
const roundTrip = (celsius, bits) => sixteenths(scratchpad(celsius, bits)) / 16;

test('checksum matches readings from real sensors', () => {
  for (const reading of ['51 01 4b 46 7f ff 0c 10 ab', '53 ff 4b 46 7f ff 0c 10 16', '64 00 4b 46 7f ff 0c 10 3c', '75 01 4b 46 7f ff 7f 10 f5', '78 01 4b 46 1f ff 0c 10 fa']) {
    const all = reading.split(' ').map(byte => parseInt(byte, 16));
    assert.equal(crc(all.slice(0, 8)), all[8]);
  }
});

test('gives all nine bytes, checksum last', () => {
  assert.equal(bytes(20.6875), '4b 01 4b 46 7f ff 05 10 e1');
});

test('matches the examples in the datasheet', () => {
  for (const [celsius, expected] of [[125, 'd0 07'], [25.0625, '91 01'], [0, '00 00'], [-0.5, 'f8 ff'], [-10.125, '5e ff'], [-55, '90 fc']]) {
    assert.equal(bytes(celsius).slice(0, 5), expected);
    assert.equal(roundTrip(celsius), celsius);
  }
});

test('lower resolutions use coarser steps', () => {
  assert.deepEqual([12, 11, 10, 9].map(bits => roundTrip(20.6875, bits)), [20.6875, 20.625, 20.5, 20.5]);
});
