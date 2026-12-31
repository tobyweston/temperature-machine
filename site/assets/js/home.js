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

// The examples move on by themselves until the reader takes over, and never for people who ask for less motion.
const slides = document.querySelector('.slides');
const controls = document.querySelector('.controls');
const play = controls.querySelector('[data-play]');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let playing = !calm.matches;
let inView = false;
let resting = false;

function current() {
  const lefts = [...slides.children].map(slide => Math.abs(slide.getBoundingClientRect().left - slides.children[0].getBoundingClientRect().left - slides.scrollLeft));
  const atEnd = slides.scrollLeft >= slides.scrollWidth - slides.clientWidth - 2;
  return atEnd ? lefts.length - 1 : lefts.indexOf(Math.min(...lefts));
}

function move(step) {
  const next = (current() + step + slides.children.length) % slides.children.length;
  const left = slides.children[next].getBoundingClientRect().left - slides.children[0].getBoundingClientRect().left;
  slides.scrollTo({left, behavior: calm.matches ? 'auto' : 'smooth'});
}

function setPlaying(value) {
  playing = value;
  play.textContent = playing ? 'Pause' : 'Play';
}

controls.hidden = false;
setPlaying(playing);
controls.addEventListener('click', ({target}) => {
  if (target === play) return setPlaying(!playing);
  if (target.dataset.step) { setPlaying(false); move(Number(target.dataset.step)); }
});
for (const event of ['pointerdown', 'wheel', 'keydown']) slides.addEventListener(event, () => setPlaying(false), {passive: true});
slides.addEventListener('pointerenter', () => { resting = true; });
slides.addEventListener('pointerleave', () => { resting = false; });
new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }, {threshold: .5}).observe(slides);
setInterval(() => { if (playing && inView && !resting && !document.hidden) move(1); }, 5000);
