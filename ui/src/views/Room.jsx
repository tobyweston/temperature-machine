import {useMemo, useState} from 'preact/hooks';
import {changeOverHour, stats} from '../model.js';
import {degrees, signed} from '../format.js';
import {Key} from '../Chart.jsx';
import {Controls, Empty, History, absence, roomLink} from './shared.jsx';

/** One room, or one of its sensors. */
export function Room(view) {
  const {rooms, colours, live, day, range, selected, shown, zone, name, sensor: number} = view;
  const [pointed, setPointed] = useState(null);
  const room = rooms.find(room => room.name === name);
  // each sensor gets its own colour here, starting from the room's own
  const colourOf = sensor => colours[name] ? (colours[name] + sensor - 2) % 8 + 1 : 0;

  const linesFrom = history => {
    const past = history && history.rooms.find(room => room.name === name);
    return !past ? [] : past.sensors
      .filter(sensor => !number || sensor.number === number)
      .map(sensor => ({key: String(sensor.number), label: `Sensor ${sensor.number}`, colour: colourOf(sensor.number), values: sensor.values}));
  };
  const series = useMemo(() => linesFrom(selected.history), [selected.history, colours, name, number]);
  const summaries = useMemo(() => {
    const past = shown.history && shown.history.rooms.find(room => room.name === name);
    if (!past) return {};
    return {room: stats(past.mean), ...Object.fromEntries(past.sensors.map(s => [s.number, stats(s.values)]))};
  }, [shown.history, name]);

  if (!rooms.length) return <Empty live={live} day={day}/>;
  const only = room && number ? room.sensors.find(sensor => sensor.number === number) : null;
  if (!room || (number && !only))
    return <p class="note">{number ? `${name} has no sensor ${number}` : `There’s no room called ${name}`}. <a href="#/">See all rooms</a></p>;

  const now = only ? only.now : room.now;
  const summary = summaries[only ? number : 'room'];
  const change = day.history ? changeOverHour(day.history.times, only ? only.values : room.mean, now) : null;
  const missing = absence(room, live, day, zone);
  const working = room.sensors.filter(({now}) => now !== null).length;

  return <>
    <p class="back"><a href={only ? roomLink(name) : '#/'}>← {only ? name : 'All rooms'}</a></p>
    <section class={`hero ${live.status} ${missing ? 'absent' : ''}`}>
      <div>
        <h1>{name}{only && ` sensor ${number}`}</h1>
        <p class="now">{degrees(now)}{now !== null && <small>°</small>}</p>
        <p class="detail">{missing || (only ? only.id : working < room.sensors.length ? `${working} of ${room.sensors.length} sensors working` : working > 1 ? `Average of ${working} sensors` : room.sensors[0].id)}</p>
      </div>
      <dl>
        <div><dt>Past hour</dt><dd>{signed(change)}{change !== null && '°'}</dd></div>
        {[['Low', 'min'], ['Mean', 'mean'], ['High', 'max']].map(([title, key]) =>
          <div key={key}><dt>{title}, {shown.range.id}</dt><dd>{summary ? `${degrees(summary[key])}°` : '–'}</dd></div>)}
      </dl>
    </section>
    <Controls range={range} chooseRange={view.chooseRange}/>
    <History range={range} selected={selected} times={selected.history && selected.history.times} series={series} zone={zone} highlight={pointed} everyRoom/>
    {!only && room.sensors.length > 1 && <div class="scroll">
      <table class="sensors">
        <thead><tr><th scope="col">Sensor</th><th scope="col">Now</th><th scope="col">Low</th><th scope="col">Mean</th><th scope="col">High</th></tr></thead>
        <tbody>{room.sensors.map(sensor => {
          const past = summaries[sensor.number] || {};
          return <tr key={sensor.number} onMouseEnter={() => setPointed(String(sensor.number))} onMouseLeave={() => setPointed(null)}>
            <th scope="row"><a href={roomLink(name, sensor.number)}><Key colour={colourOf(sensor.number)}/>Sensor {sensor.number} <small>{sensor.id}</small></a></th>
            <td>{degrees(sensor.now)}</td><td>{degrees(past.min)}</td><td>{degrees(past.mean)}</td><td>{degrees(past.max)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </>;
}
