import {useMemo, useState} from 'preact/hooks';
import {changeOverHour, stats} from '../model.js';
import {degrees, signed} from '../format.js';
import {Key} from '../Chart.jsx';
import {Controls, Empty, History, absence, roomLink, roomSeries, sensorSeries} from './shared.jsx';

export function Overview(view) {
  const {rooms, colours, live, day, range, selected, shown, bySensor, zone} = view;
  const [pointed, setPointed] = useState(null);

  const series = useMemo(() => !selected.history ? []
    : (bySensor ? sensorSeries : roomSeries)(selected.history, colours), [selected.history, colours, bySensor]);
  const tiles = useMemo(() => bySensor
    ? rooms.flatMap(room => room.sensors.map((sensor, i) => ({
        ...sensor, key: `${room.name}/${sensor.number}`, room, dash: i,
        label: room.sensors.length > 1 ? `${room.name} ${sensor.number}` : room.name, link: roomLink(room.name, sensor.number)
      })))
    : rooms.map(room => ({key: room.name, room, dash: 0, label: room.name, now: room.now, values: room.mean, link: roomLink(room.name)})),
    [rooms, bySensor]);

  const summaries = useMemo(() => {
    const past = shown.history;
    if (!past) return {};
    return Object.fromEntries((bySensor ? sensorSeries : roomSeries)(past, colours).map(s => [s.key, stats(s.values)]));
  }, [shown.history, colours, bySensor]);

  if (!rooms.length) return <Empty live={live} day={day}/>;

  return <>
    <ul class={`tiles ${live.status}`}>
      {tiles.map(tile => {
        const missing = absence(tile.room, live, day, zone);
        const summary = summaries[tile.key];
        const change = day.history && changeOverHour(day.history.times, tile.values, tile.now);
        return <li key={tile.key}>
          <a class={`tile ${missing ? 'absent' : ''}`} href={tile.link}
             onMouseEnter={() => setPointed(tile.key)} onMouseLeave={() => setPointed(null)}
             onFocus={() => setPointed(tile.key)} onBlur={() => setPointed(null)}>
            <span class="room"><Key colour={colours[tile.room.name] || 0} dash={tile.dash}/>{tile.label}</span>
            <span class="now">{degrees(tile.now)}{tile.now !== null && <small>°</small>}</span>
            {missing
              ? <span class="detail">{missing}</span>
              : <span class="detail">{change !== null && change !== undefined ? `${signed(change)}° past hour` : '\u00a0'}</span>}
            {summary && <span class="detail">{degrees(summary.min)}° to {degrees(summary.max)}° in {shown.range.id}</span>}
          </a>
        </li>;
      })}
    </ul>
    <Controls {...view}/>
    <History range={range} selected={selected} times={selected.history && selected.history.times} series={series} zone={zone} highlight={pointed}/>
  </>;
}
