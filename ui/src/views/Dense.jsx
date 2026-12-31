import {useMemo, useState} from 'preact/hooks';
import {changeOverHour, sparkPath, stats} from '../model.js';
import {degrees, signed} from '../format.js';
import {Key} from '../Chart.jsx';
import {Controls, Empty, History, absence, roomLink, roomSeries, sensorSeries} from './shared.jsx';

/** Everything at once: one row per room, and one per sensor where a room has several. */
export function Dense(view) {
  const {rooms, colours, live, day, range, selected, shown, bySensor, zone} = view;
  const [pointed, setPointed] = useState(null);

  const series = useMemo(() => !selected.history ? []
    : (bySensor ? sensorSeries : roomSeries)(selected.history, colours), [selected.history, colours, bySensor]);

  const past = useMemo(() => {
    if (!shown.history) return {};
    const lines = [...roomSeries(shown.history, colours), ...sensorSeries(shown.history, colours)];
    return Object.fromEntries(lines.map(({key, values}) => [key, {...stats(values), spark: sparkPath(values, 160, 20)}]));
  }, [shown.history, colours]);

  if (!rooms.length) return <Empty live={live} day={day}/>;

  const rows = rooms.flatMap(room => [
    {key: room.name, name: room.name, room, now: room.now, values: room.mean, link: roomLink(room.name)},
    ...(room.sensors.length > 1 ? room.sensors.map((sensor, i) => ({
      key: `${room.name}/${sensor.number}`, name: sensor.id || `sensor ${sensor.number}`, room, sensor: true, dash: i,
      now: sensor.now, values: sensor.values, link: roomLink(room.name, sensor.number)
    })) : [])
  ]);

  return <>
    <Controls {...view}/>
    <div class="scroll">
      <table class={`dense ${live.status}`}>
        <thead><tr>
          <th scope="col">Room</th><th scope="col">Now</th><th scope="col">1h</th>
          <th scope="col">Low</th><th scope="col">Mean</th><th scope="col">High</th>
          <th scope="col" class="trend">Last {shown.range.id}</th>
        </tr></thead>
        <tbody>
        {rows.map(row => {
          const summary = past[row.key] || {};
          const missing = absence(row.room, live, day, zone);
          const change = day.history ? changeOverHour(day.history.times, row.values, row.now) : null;
          return <tr key={row.key} class={`${row.sensor ? 'sensor' : ''} ${missing ? 'absent' : ''}`}
                     onMouseEnter={() => setPointed(bySensor || !row.sensor ? row.key : row.room.name)} onMouseLeave={() => setPointed(null)}>
            <th scope="row"><a href={row.link}>{!row.sensor && <Key colour={colours[row.room.name] || 0}/>}{row.name}</a></th>
            <td class="now" title={missing || undefined}>{missing && row.now === null ? 'offline' : degrees(row.now)}</td>
            <td>{signed(change)}</td>
            <td>{degrees(summary.min)}</td><td>{degrees(summary.mean)}</td><td>{degrees(summary.max)}</td>
            <td class="trend"><svg viewBox="0 0 160 20" width="160" height="20" aria-hidden="true">
              <path d={summary.spark || ''} fill="none" stroke={`var(--s${colours[row.room.name] || 0})`} stroke-width="1.5"/>
            </svg></td>
          </tr>;
        })}
        </tbody>
      </table>
    </div>
    <History range={range} selected={selected} times={selected.history && selected.history.times} series={series} zone={zone} highlight={pointed}/>
  </>;
}
