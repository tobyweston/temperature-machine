// Stands in for a temperature-machine: same API, invented readings. Serves the last `npm run build` too,
// and like the real thing answers 404 for paths it doesn't know.
//   npm run mock -- --rooms 8 --long-history
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {WebSocketServer} from 'ws';

const {values: options} = parseArgs({options: {
  port: {type: 'string', default: '11900'},
  rooms: {type: 'string', default: '4'},
  'long-history': {type: 'boolean', default: false} // export 7 and 30 days as data, as newer servers do
}});

const BUILD = fileURLToPath(new URL('../build/', import.meta.url));
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json'};
const DAY = 86400;

const rooms = [
  {name: 'bedroom1', base: 20.4, sensors: ['28-03168c8b6fff', '28-041694e628ff']},
  {name: 'bedroom2', base: 18.2, sensors: ['28-0115910f5eff']},
  {name: 'loft', base: 13.5, sensors: ['28-0416a1b2c3ff'], offline: true},
  {name: 'study', base: 19.3, sensors: ['28-031591c760ff']},
  {name: 'kitchen', base: 21.2, sensors: ['28-05170000a1ff', '28-05170000a2ff', '28-05170000a3ff']},
  {name: 'garage', base: 9, sensors: ['28-05170000b1ff']},
  {name: 'lounge', base: 20.8, sensors: ['28-05170000c1ff']},
  {name: 'bathroom', base: 22, sensors: ['28-05170000d1ff']},
  {name: 'greenhouse', base: 6, sensors: ['28-05170000e1ff']}
].slice(0, Number(options.rooms));

/** Heating morning and evening, weather drifting over days, in the DS18B20's sixteenths of a degree. */
function reading(room, sensor, seconds) {
  const hour = (seconds % DAY) / 3600;
  const heat = 1.8 * Math.exp(-(((hour - 8) / 2) ** 2)) + 2.4 * Math.exp(-(((hour - 20) / 2.5) ** 2));
  const weather = 1.2 * Math.sin(seconds / (4.3 * DAY)) + 0.6 * Math.sin(seconds / (1.7 * DAY) + room.base);
  const wobble = 0.12 * Math.sin(seconds / 700 + room.base * 7) + 0.08 * Math.sin(seconds / 190 + sensor);
  return Math.round((room.base - 1 + heat + weather + wobble + sensor * 0.6) * 16) / 16;
}

function history(period, step) {
  const end = Math.floor(Date.now() / 1000 / step) * step;
  const count = period / step;
  return rooms.flatMap(room => room.sensors.map((_, sensor) => ({
    label: `${room.name}-sensor-${sensor + 1}`,
    data: Array.from({length: count + 1}, (_, i) => {
      const at = end - (count - i) * step;
      const age = end - at;
      const gap = i === 0 || (room.offline && age < 5 * 3600) || (room.name === 'study' && age > 9 * 3600 && age < 10 * 3600);
      return {x: at * 1000, y: gap ? 'NaN' : '+' + reading(room, sensor, at).toExponential(10).toUpperCase()};
    })
  })));
}

const live = () => ({measurements: rooms.filter(room => !room.offline).map(room => ({
  host: {name: room.name, utcOffset: 'Z', timezone: 'Europe/London'},
  seconds: Math.floor(Date.now() / 1000),
  sensors: room.sensors.map((name, i) => ({name, temperature: {celsius: reading(room, i, Date.now() / 1000)}}))
}))});

const connections = active => rooms.filter(room => !active || !room.offline).map(room => (
  {host: {name: room.name, utcOffset: 'Z', timezone: 'Europe/London'}, ip: {value: '127.0.0.1'}}));

const log = () => Array.from({length: 450}, (_, i) => ({
  time: new Date(Date.now() - (450 - i) * 90_000).toISOString(), thread: 'graphing-thread-1',
  level: i % 97 === 5 ? 'ERROR' : i % 41 === 3 ? 'WARN' : 'INFO',
  message: i % 97 === 5 ? 'Error writing study: Bad sample time' : i % 41 === 3 ? 'Sensor spike ignored on bedroom1' : 'Generating RRD chart for last 7 days'
}));

// every machine here has the same address, so they all give this answer
const started = Date.now() - 12 * DAY * 1000;
const machine = () => ({
  version: '3.0-mock', latestSha: 'abc1234', mode: 'server',
  machine: {
    os: 'Raspbian GNU/Linux 13 (trixie)', kernel: '6.12.47+rpt-rpi-v6', architecture: 'arm', model: 'Raspberry Pi Zero W Rev 1.1',
    cores: 1, uptime: 41 * DAY, load: [0.62, 0.55, 0.51], cpuTemperature: 44.388,
    memory: {used: 231 * 2 ** 20, total: 427 * 2 ** 20}, disk: {used: 3.1 * 2 ** 30, total: 14.6 * 2 ** 30},
    java: {version: '11.0.33.1', uptime: Math.floor((Date.now() - started) / 1000), memory: {used: 71 * 2 ** 20, total: 128 * 2 ** 20}}
  },
  sensors: rooms[0].sensors.map((name, i) => ({
    name, lastGood: 0, lastFault: i ? 'Checksum error' : null,
    hours: Array.from({length: 24}, (_, hour) => ({total: 3600, failed: i && hour === 9 ? 4 : 0}))
  }))
});

const api = {
  '/machine': machine,
  '/temperature.json': () => history(DAY, 30),
  '/temperatures': live,
  '/connections': () => connections(false),
  '/connections/active/within/5/mins': () => connections(true),
  '/version': () => ({name: 'temperature-machine', version: '3.0-mock', latestSha: 'abc1234'}),
  '/log': log,
  ...(options['long-history'] && {
    '/temperature-7-days.json': () => history(7 * DAY, 3600),
    '/temperature-30-days.json': () => history(30 * DAY, 7200)
  })
};

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://mock').pathname);
  if (api[path]) {
    response.writeHead(200, {'content-type': 'application/json', 'x-forwarded-host': '127.0.0.1, 192.168.1.10'});
    return response.end(JSON.stringify(api[path](), null, 2));
  }
  if (path === '/temperatures.csv') {
    response.writeHead(200, {'content-type': 'text/csv', 'content-disposition': 'attachment; filename="temperatures.csv"'});
    return response.end('"Sensor","Time","Temperature","Difference"\n');
  }
  try {
    const file = normalize(join(BUILD, path === '/' ? 'index.html' : path));
    if (!file.startsWith(BUILD)) throw new Error('outside the build');
    const content = await readFile(file);
    response.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream'});
    response.end(content);
  } catch {
    response.writeHead(404).end('Not found');
  }
});

new WebSocketServer({server, path: '/temperatures/live'}).on('connection', socket => {
  const timer = setInterval(() => socket.send(JSON.stringify(live(), null, 2)), 1000);
  socket.on('close', () => clearInterval(timer));
});

server.listen(Number(options.port), '127.0.0.1', () => console.log(`Mock temperature-machine on http://localhost:${options.port}`));
