import {hex, scratchpad, sixteenths} from './sensor.js';

const find = id => document.getElementById(id);
const slider = find('celsius');
const DETAIL = {9: 'half a degree', 10: 'a quarter of a degree', 11: 'an eighth of a degree', 12: 'a sixteenth of a degree'};
const TIME = {9: '94', 10: '188', 11: '375', 12: '750'};
const minus = value => String(value).replace('-', '−');

function show() {
  const bits = Number(document.querySelector('[name=bits]:checked').value);
  const bytes = scratchpad(Number(slider.value), bits);
  const [low, high, ...rest] = bytes.map(hex);
  const value = sixteenths(bytes);
  const celsius = value / 16;
  const others = rest.join(' ');

  for (const element of document.querySelectorAll('[data-low]')) element.textContent = low;
  for (const element of document.querySelectorAll('[data-high]')) element.textContent = high;
  for (const element of document.querySelectorAll('[data-rest]')) element.textContent = others;
  find('crc').textContent = rest.at(-1);
  find('milli').textContent = Math.trunc(celsius * 1000);
  find('whole').textContent = minus(value);
  find('negative').hidden = value >= 0;
  find('answer').textContent = `${minus(celsius)} °C`;
  find('detail').textContent = `${bits} bits measures to ${DETAIL[bits]} and takes up to ${TIME[bits]} ms.`;
  slider.setAttribute('aria-valuetext', `${celsius} degrees`);
}

document.querySelector('.decoder').addEventListener('input', show);
show();
