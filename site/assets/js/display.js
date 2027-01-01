// The external display, drawn in SVG. Mirrors esp32-dashboard/components/temperature_dashboard/dashboard.cpp, in the
// same pixels, so change them together. It leaves out the settings. The readings are made up.

export const WIDTH = 320, HEIGHT = 240, POINTS = 144;

const INK = '#efefef', INK_2 = '#a6a6a6', TILE = '#1b1b1b', BUTTON = '#242424', LINE = '#303030';
const COLOURS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
// how far the baseline is below the top of the text, for each size the display uses
const ASCENT = {12: 12, 14: 13, 18: 17, 24: 22, 32: 29, 40: 36};
const HOUR = 3600 * 1000, DAY = 24 * HOUR;
const CHART = {left: 38, top: 88, width: 274, height: 82};

export const RANGES = [
  {name: '24h', label: '24 hours', span: DAY},
  {name: '7d', label: '7 days', span: 7 * DAY},
  {name: '30d', label: '30 days', span: 30 * DAY}
];

// In the order they join, which also decides their colours. `warm` is how far each
// one rises at its peaks, which are the hour and how wide it is
const HOUSE = [
  {name: 'study', mean: 18.6, warm: 1.6, peaks: [[10.5, 9]]},
  {name: 'lounge', mean: 19.4, warm: 2.1, peaks: [[7.5, 3], [20, 9]]},
  {name: 'bedroom1', mean: 17.2, warm: 1.2, peaks: [[7, 4], [22, 5]]},
  {name: 'kitchen', mean: 19.9, warm: 1.9, peaks: [[8, 2], [13, 2], [18.5, 4]], sensors: 3},
  {name: 'hall', mean: 16.4, warm: 1.1, peaks: [[7.5, 5], [17.5, 12]]},
  {name: 'garage', mean: 8.3, warm: .7, peaks: [[14.5, 20]]},
  {name: 'bedroom2', mean: 17.8, warm: 1.3, peaks: [[21, 8]], sensors: 2},
  {name: 'office', mean: 18.1, warm: 1.5, peaks: [[13, 18]]}
];

/** The same wobble each time, somewhere between -1 and 1. */
const wobble = (seed, i) => Math.sin(i * .37 + seed * 5) * .5 + Math.sin(i * .113 + seed * 11) * .35 + Math.sin(i * 1.9 + seed) * .15;

function temperature(room, seed, time) {
  const date = new Date(time), hour = date.getHours() + date.getMinutes() / 60;
  const bump = (at, width) => Math.exp(-(((hour - at + 36) % 24 - 12) ** 2) / width / 2);
  const heating = Math.max(...room.peaks.map(([at, width]) => bump(at, width))) - .35;
  return room.mean + room.warm * heating + wobble(seed, time / HOUR / 2) * .2 + wobble(seed + 3, time / DAY) * .7;
}

/** What the display knows about the first `count` rooms, sorted by name as it sorts them. */
export function readings(count, now) {
  return HOUSE.slice(0, count).map((room, seed) => {
    const history = RANGES.map(({span}) => {
      const points = Array.from({length: POINTS}, (_, i) => temperature(room, seed, now - span + (i + 1) * span / POINTS));
      return {points, low: Math.min(...points), high: Math.max(...points), mean: points.reduce((a, b) => a + b) / POINTS};
    });
    const current = history[0].points.at(-1);
    return {name: room.name, sensors: room.sensors ?? 1, colour: COLOURS[seed], history, now: current, change: current - history[0].points.at(-7)};
  }).sort((a, b) => a.name < b.name ? -1 : 1);
}

const zero = text => text.replace(/^[+-]0\.0$/, '0.0');
const degrees = value => `${zero(value.toFixed(1))}°`;
const change = value => `${zero((value > 0 ? '+' : '') + value.toFixed(1))}°`;
const two = number => String(number).padStart(2, '0');

const box = (x, y, width, height, fill, radius = 0) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
const text = (words, size, colour, x, y, anchor = 'start') => `<text x="${x}" y="${y + ASCENT[size]}" font-size="${size}" fill="${colour}" text-anchor="${anchor}">${words}</text>`;
const key = (colour, x, y) => box(x, y, 12, 4, colour, 2);
const button = (id, label, inside, more = '') => `<g role="button" tabindex="0" data-do="${id}" aria-label="${label}"${more}>${inside}</g>`;

function line(points, colour, {left, top, width, height}, low, high) {
  const at = points.map((value, i) => `${(left + i * width / (points.length - 1)).toFixed(1)} ${(top + (high - value) / (high - low) * height).toFixed(1)}`);
  return `<path d="M${at.join('L')}" fill="none" stroke="${colour}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
}

function drawRooms(rooms) {
  const edge = 6, gap = 5, columns = rooms.length > 4 ? 2 : 1, rows = Math.ceil(rooms.length / columns);
  const width = Math.floor((WIDTH - 2 * edge - (columns - 1) * gap) / columns);
  const height = Math.floor((HEIGHT - 2 * edge - (rows - 1) * gap) / rows);

  return rooms.map((room, i) => {
    const x = edge + i % columns * (width + gap), y = edge + Math.floor(i / columns) * (height + gap), middle = y + height / 2;
    const {low, high, points} = room.history[0];
    let inside = box(x, y, width, height, TILE, 8);
    if (columns === 2) {
      inside += key(room.colour, x + 9, middle - 15) + text(room.name, 14, INK_2, x + 27, middle - 22)
        + text(degrees(room.now), 24, INK, x + 9, middle - 5) + text(change(room.change), 12, INK_2, x + width - 8, middle + 4, 'end');
    } else {
      const roomy = height > 80, name = middle - (roomy ? 30 : 19), tall = Math.min(height - 14, 56), spare = Math.max(1 - (high - low), 0) / 2;
      const pairs = points.filter((_, i) => i % 2).map((value, i) => (value + points[i * 2]) / 2);
      inside += key(room.colour, x + 10, name + 9) + text(room.name, roomy ? 18 : 14, INK, x + 28, name + (roomy ? 0 : 2))
        + text(`${change(room.change)} past hour`, 12, INK_2, x + 10, name + 23)
        + (roomy ? text(`${degrees(low)} to ${degrees(high)}`, 12, INK_2, x + 10, name + 40) : '')
        + line(pairs, room.colour, {left: x + 124, top: middle - tall / 2, width: roomy ? 66 : 84, height: tall}, low - spare, high + spare)
        + text(degrees(room.now), rooms.length <= 2 ? 40 : 32, INK, x + width - 10, middle - (rooms.length <= 2 ? 22 : 17.5), 'end');
    }
    return button(`open:${room.name}`, `${room.name}, ${degrees(room.now)}, ${change(room.change)} in the past hour. Show its chart`, inside);
  }).join('');
}

function ticks(range, now) {
  const start = now - RANGES[range].span, all = [], at = new Date(now);
  at.setMinutes(0, 0, 0);
  at.setHours(range === 0 ? Math.floor(at.getHours() / 6) * 6 : 0);
  while (at.getTime() > start) {
    const label = range === 0 ? `${two(at.getHours())}:00` : range === 1 ? at.toLocaleDateString('en-GB', {weekday: 'short'}) : `${two(at.getDate())} ${at.toLocaleDateString('en-GB', {month: 'short'}).slice(0, 3)}`;
    all.push([(at.getTime() - start) / RANGES[range].span, label]);
    if (range === 0) at.setHours(at.getHours() - 6);
    else at.setDate(at.getDate() - (range === 1 ? 1 : 7));
  }
  return all;
}

/** The whole degrees, or halves, that the chart runs between. */
export function scale(low, high) {
  const step = [.5, 1, 2, 5, 10, 20].find(step => Math.ceil(high / step) - Math.floor(low / step) <= 4) ?? 50;
  const bottom = Math.floor(low / step) * step, top = Math.ceil(high / step) * step;
  return {step, bottom, top: top === bottom ? top + step : top};
}

function when(time, range) {
  const date = new Date(time), clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
  return range === 0 ? clock : range === 1 ? `${date.toLocaleDateString('en-GB', {weekday: 'short'})} ${clock}` : `${two(date.getDate())} ${date.toLocaleDateString('en-GB', {month: 'short'}).slice(0, 3)}`;
}

function drawRoom(room, {range, picked, now}) {
  const {left, top, width, height} = CHART, history = room.history[range], reading = picked >= 0;
  const value = degrees(reading ? history.points[picked] : room.now), averaged = room.sensors > 1;
  const time = reading ? when(now - RANGES[range].span + (picked + 1) * RANGES[range].span / POINTS, range) : '';

  let out = button('back', 'Back to all rooms', box(4, 2, 190, 46, '#000') + `<path d="M18 14L10 22L18 31" fill="none" stroke="${INK_2}" stroke-width="2"/>`
    + key(room.colour, 28, averaged ? 15 : 23) + text(room.name, 18, INK, 46, averaged ? 6 : 14) + (averaged ? text(`Average of ${room.sensors} sensors`, 12, INK_2, 46, 29) : ''));
  out += text(value, 32, INK, 312, 6, 'end');
  if (reading) out += text(time, 12, INK_2, 306 - value.length * 17, 24, 'end');

  [['Past hour', change(room.change)], ['Low', degrees(history.low)], ['Mean', degrees(history.mean)], ['High', degrees(history.high)]].forEach(([label, figure], i) => {
    out += text(label, 12, INK_2, 8 + i * 77, 50) + text(figure, 14, INK, 8 + i * 77, 64);
  });

  const {step, bottom, top: highest} = scale(history.low, history.high), lines = Math.round((highest - bottom) / step);
  for (let i = 0; i <= lines; i++) {
    const y = top + height - 1 - Math.floor(i * (height - 1) / lines);
    out += box(left, y, width, 1, LINE) + text(`${(bottom + i * step).toFixed(step < 1 ? 1 : 0)}°`, 12, INK_2, 4, y - 7);
  }
  for (const [at, label] of ticks(range, now)) {
    const x = left + at * width;
    if (x >= left + 12 && x <= WIDTH - 20) out += text(label, 12, INK_2, Math.min(x, WIDTH - 4 - label.length * 3.4), top + height + 4, 'middle');
  }
  out += line(history.points, room.colour, CHART, bottom, highest);
  if (reading) {
    const x = left + picked * width / (POINTS - 1), y = top + (highest - history.points[picked]) / (highest - bottom) * height;
    out += box(x - .5, top, 1, height, INK) + `<circle cx="${x}" cy="${y}" r="5" fill="${room.colour}" stroke="#000" stroke-width="2"/>`;
  }
  out += `<rect role="slider" tabindex="0" data-do="chart" x="0" y="${top - 4}" width="${WIDTH}" height="${height + 22}" fill="transparent" aria-label="Read the chart" aria-valuemin="0" aria-valuemax="${POINTS - 1}" aria-valuenow="${reading ? picked : POINTS - 1}" aria-valuetext="${reading ? `${value} at ${time}` : `${value} now`}"/>`;

  RANGES.forEach(({name, label}, i) => {
    const chosen = i === range, x = 8 + i * 103;
    out += button(`range:${i}`, label, box(x, 194, 98, 40, chosen ? INK : BUTTON, 8) + text(name, 14, chosen ? '#000' : INK, x + 49, 206, 'middle'), ` aria-pressed="${chosen}"`);
  });
  return out;
}

/** Everything on the screen, as SVG. */
export function draw(state) {
  const rooms = readings(state.count, state.now), room = rooms.find(({name}) => name === state.open);
  return `<rect width="${WIDTH}" height="${HEIGHT}" fill="#000"/>${room ? drawRoom(room, state) : drawRooms(rooms)}`;
}

/** What tapping something does. The chart needs to know which point was tapped. */
export function tap(state, action, point) {
  const [what, which] = action.split(':');
  if (what === 'open') return {...state, open: which, range: 0, picked: -1};
  if (what === 'back') return {...state, open: null, picked: -1};
  if (what === 'range') return {...state, range: Number(which), picked: -1};
  // tapping the same place puts it away
  return {...state, picked: state.picked >= 0 && Math.abs(point - state.picked) < 6 ? -1 : point};
}

export function start(screen, rooms) {
  let state = {count: 2, open: null, range: 0, picked: -1, now: Date.now()};
  screen.innerHTML = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="group" aria-label="The display. Choose a room to see its chart"></svg>`;
  const svg = screen.firstChild;
  const clamp = point => Math.max(0, Math.min(POINTS - 1, point));

  function show(next, focus) {
    state = {...next, now: Date.now()};
    svg.innerHTML = draw(state);
    if (focus) svg.querySelector(`[data-do="${focus}"]`)?.focus({preventScroll: true});
  }

  function act(action, point) {
    const from = state.open;
    const next = tap(state, action, point);
    show(next, action === 'back' ? `open:${from}` : action.startsWith('open') ? 'back' : action);
  }

  svg.addEventListener('click', ({target, clientX}) => {
    const action = target.closest('[data-do]')?.dataset.do;
    if (!action) return;
    const {left, width} = svg.getBoundingClientRect();
    act(action, clamp(Math.round(((clientX - left) * WIDTH / width - CHART.left) * (POINTS - 1) / CHART.width)));
  });
  svg.addEventListener('keydown', event => {
    const action = event.target.dataset.do;
    const step = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1}[event.key];
    if (action === 'chart' && step) show({...state, picked: clamp((state.picked < 0 ? POINTS - 1 : state.picked) + step)}, 'chart');
    else if (action === 'chart' && event.key === 'Escape') show({...state, picked: -1}, 'chart');
    else if (action && action !== 'chart' && ['Enter', ' '].includes(event.key)) act(action);
    else return;
    event.preventDefault();
  });

  rooms.hidden = false;
  rooms.addEventListener('change', ({target}) => show({...state, count: Number(target.value), open: null, picked: -1}));
  // a browser can remember the last choice after a reload
  show({...state, count: Number(rooms.querySelector(':checked').value)});
}

if (typeof document !== 'undefined') start(document.querySelector('.cyd .glass'), document.querySelector('.rooms'));
