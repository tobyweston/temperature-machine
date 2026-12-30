import {Chart} from '../Chart.jsx';
import {RANGES} from '../server.js';
import {time, CLOCK} from '../format.js';
import {lastSeen} from '../model.js';

export function Controls({range, chooseRange, bySensor, chooseBySensor}) {
  return <div class="controls">
    <Choice label="Range" options={RANGES.map(({id, name}) => [id, id, name])} value={range.id} choose={chooseRange}/>
    {chooseBySensor && <Choice label="Lines" options={[[false, 'Rooms', 'Average of each room'], [true, 'Sensors', 'Every sensor']]}
                               value={bySensor} choose={chooseBySensor}/>}
  </div>;
}

function Choice({label, options, value, choose}) {
  return <div class="choice" role="group" aria-label={label}>
    {options.map(([id, text, title]) =>
      <button key={text} type="button" title={title} aria-pressed={id === value} onClick={() => choose(id)}>{text}</button>)}
  </div>;
}

/** The chart for a range, or whatever stands in for it. */
export function History({range, selected, series, times, zone, highlight, everyRoom}) {
  const {status, error} = selected;
  if (status === 'loading') return <div class="chart"><p class="note">Loading the last {range.name}…</p></div>;
  if (status === 'error') return <div class="chart"><p class="note">Couldn’t load the last {range.name}. {error.message}. Trying again shortly.</p></div>;
  if (status === 'missing') return <ServerImage key={range.id} range={range} everyRoom={everyRoom}/>;
  if (!series.length) return <div class="chart"><p class="note">Nothing recorded in the last {range.name} yet.</p></div>;
  return <Chart times={times} series={series} zone={zone} highlight={highlight}
                label={`Temperature over the last ${range.name}. Use the arrow keys to read values.`}/>;
}

function ServerImage({range, everyRoom}) {
  const unavailable = event => event.currentTarget.closest('figure').classList.add('unavailable');
  return <figure class="server-image">
    <img src={range.image} alt={`Temperatures for the last ${range.name}, drawn by the server`} onError={unavailable}/>
    <figcaption>{everyRoom && 'Shows every room. '}Drawn by the server, which doesn’t share this range as data.</figcaption>
    <p class="note">No chart for the last {range.name} yet. The server draws it once or twice a day.</p>
  </figure>;
}

/** Why there's no live number, in a few words; null when there is one. */
export function absence(room, live, day, zone) {
  if (room.now === null) {
    if (live.status !== 'live') return 'Waiting for a reading';
    const last = day.history && lastSeen(day.history.times, room.mean);
    return last ? `Offline since ${time(last.time, zone, CLOCK)}` : 'Offline';
  }
  if (live.stale.has(room.name)) return 'Not updating';
  return null;
}

export function Empty({live, day}) {
  const waiting = live.status === 'connecting' || (live.status === 'live' && day.status === 'loading');
  return <p class="note">{waiting ? 'Waiting for readings…'
    : live.status === 'lost' ? 'Can’t reach the temperature-machine. It may be restarting.'
    : 'No sensors have reported in the last five minutes.'}</p>;
}

export const roomLink = (name, sensor) => `#/room/${encodeURIComponent(name)}${sensor ? `/${sensor}` : ''}`;

export const roomSeries = (history, colours) => history.rooms.map(room =>
  ({key: room.name, label: room.name, colour: colours[room.name] || 0, values: room.mean}));

export const sensorSeries = (history, colours) => history.rooms.flatMap(room => room.sensors.map((sensor, i) => ({
  key: `${room.name}/${sensor.number}`,
  label: room.sensors.length > 1 ? `${room.name} ${sensor.number}` : room.name,
  colour: colours[room.name] || 0, dash: i, values: sensor.values
})));
