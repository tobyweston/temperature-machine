import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import {useEffect, useRef, useState} from 'preact/hooks';
import {CLOCK, DAY, MOMENT, degrees, time} from './format.js';

const DASHES = [undefined, [6, 4], [2, 3], [10, 4, 2, 4], [1, 5]];
const LABEL_ROOM = 104;

/**
 * times: [seconds]; series: [{key, label, colour: 0-8, dash: 0-4, values}]
 * highlight: key of the series to pick out, if any
 */
export function Chart({times, series, zone, highlight, label}) {
  const frame = useRef(null);
  const plot = useRef(null);
  const zoomed = useRef(false);
  const [cursor, setCursor] = useState(null);
  const theme = useDarkMode();
  const shape = JSON.stringify(series.map(({key, label, colour, dash}) => [key, label, colour, dash]));

  useEffect(() => {
    const element = frame.current;
    const colour = name => getComputedStyle(element).getPropertyValue(name).trim();
    const font = `12px ${getComputedStyle(element).fontFamily}`;
    const size = () => ({width: element.clientWidth, height: element.clientHeight});
    const labelled = () => element.clientWidth > 640 && series.length > 1 && series.length <= 4;
    const axis = {stroke: colour('--ink-2'), font, ticks: {show: false}, border: {show: false}};

    const u = new uPlot({
      ...size(),
      padding: [12, () => labelled() ? LABEL_ROOM : 12, 0, 0],
      tzDate: seconds => uPlot.tzDate(new Date(seconds * 1000), zone),
      legend: {show: false},
      focus: {alpha: 0.2},
      cursor: {y: false, points: {size: 9, width: 2, stroke: colour('--surface'), fill: (u, i) => colour(slot(series[i - 1]))}},
      scales: {y: {range: (u, min, max) => comfortable(min, max)}},
      axes: [
        {...axis, grid: {show: false}, space: 64, values: (u, splits, i, space, step) => splits.map(at => {
          const clock = time(at, zone, CLOCK);
          return step >= 86400 || clock === '00:00' ? time(at, zone, DAY) : clock;
        })},
        {...axis, size: 44, grid: {stroke: colour('--line'), width: 1}, values: (u, splits) => splits.map(v => `${Number(v.toFixed(1))}°`)}
      ],
      series: [{}, ...series.map(s => ({
        label: s.label, stroke: colour(slot(s)), width: 2, dash: DASHES[s.dash || 0], points: {show: false}, spanGaps: false
      }))],
      hooks: {
        setCursor: [u => setCursor(u.cursor.idx == null || u.cursor.left < 0 ? null : {index: u.cursor.idx, left: u.cursor.left + u.bbox.left / devicePixelRatio, width: element.clientWidth})],
        setSelect: [u => { if (u.select.width) zoomed.current = true; }],
        draw: [u => labelled() && drawLabels(u, series, colour, font)]
      }
    }, [times, ...series.map(s => s.values)], element);

    u.over.addEventListener('dblclick', () => { zoomed.current = false; });
    zoomed.current = false;
    plot.current = u;
    const resize = new ResizeObserver(() => u.setSize(size()));
    resize.observe(element);
    return () => {
      resize.disconnect();
      u.destroy();
      plot.current = null;
    };
  }, [shape, zone, theme]);

  // new readings slide in without disturbing someone who has zoomed
  useEffect(() => {
    const u = plot.current;
    if (u && u.data[0] !== times) u.setData([times, ...series.map(s => s.values)], !zoomed.current);
  }, [times, series]);

  useEffect(() => {
    const index = series.findIndex(s => s.key === highlight);
    if (plot.current) plot.current.setSeries(index < 0 ? null : index + 1, {focus: true});
  }, [highlight, shape, theme]);

  const step = event => {
    const u = plot.current;
    const by = {ArrowLeft: -1, ArrowRight: 1}[event.key];
    if (event.key === 'Escape') return u.setCursor({left: -10, top: -10});
    if (!by) return;
    event.preventDefault();
    const stride = Math.max(1, Math.round(times.length / 150));
    const from = cursor ? cursor.index : times.length - 1;
    const index = Math.min(times.length - 1, Math.max(0, from + by * stride));
    u.setCursor({left: u.valToPos(times[index], 'x'), top: 0});
  };

  return <div class="chart">
    <div class="plot" ref={frame} tabIndex={0} role="img" aria-label={label} onKeyDown={step}
         onBlur={() => plot.current && plot.current.setCursor({left: -10, top: -10})}/>
    {cursor && cursor.index < times.length && <Readout cursor={cursor} times={times} series={series} zone={zone}/>}
  </div>;
}

function Readout({cursor, times, series, zone}) {
  const rows = series
    .map(s => ({...s, value: s.values[cursor.index]}))
    .filter(s => s.value !== null && s.value !== undefined)
    .sort((a, b) => b.value - a.value);
  const side = cursor.left > cursor.width / 2 ? {right: `${cursor.width - cursor.left + 14}px`} : {left: `${cursor.left + 14}px`};
  return <div class="readout" style={side} role="status">
    <p>{time(times[cursor.index], zone, MOMENT)}</p>
    {rows.length === 0 && <p>No readings</p>}
    {rows.map(s => <div key={s.key}><Key colour={s.colour} dash={s.dash}/><b>{degrees(s.value)}°</b><span>{s.label}</span></div>)}
  </div>;
}

/** The short stroke that ties a name to its line. */
export function Key({colour, dash = 0}) {
  return <svg class="key" width="16" height="4" aria-hidden="true">
    <line x1="0" y1="2" x2="16" y2="2" stroke={`var(--s${colour})`} stroke-width="3" stroke-dasharray={(DASHES[dash] || []).join(' ')}/>
  </svg>;
}

const slot = series => `--s${series.colour}`;

/** Sensors step in 1/16ths of a degree; don't blow that up into mountains. */
function comfortable(min, max) {
  if (min == null || max == null) return [15, 25];
  const spare = Math.max(0, 4 - (max - min)) / 2;
  const margin = Math.max(0.3, (max - min) * 0.06);
  return [min - spare - margin, max + spare + margin];
}

function drawLabels(u, series, colour, font) {
  const ratio = devicePixelRatio;
  const labels = series.map(s => {
    let index = u.series[0].idxs[1];
    while (index >= 0 && s.values[index] == null) index--;
    return index < 0 ? null : {text: s.label, y: u.valToPos(s.values[index], 'y', true)};
  }).filter(Boolean).sort((a, b) => a.y - b.y);
  const gap = 16 * ratio;
  labels.forEach((label, i) => { if (i) label.y = Math.max(label.y, labels[i - 1].y + gap); });
  const overflow = labels.length ? labels[labels.length - 1].y - (u.bbox.top + u.bbox.height) : 0;
  if (overflow > 0) labels.forEach((label, i) => { label.y = Math.min(label.y, u.bbox.top + u.bbox.height - (labels.length - 1 - i) * gap); });
  const {ctx, bbox} = u;
  ctx.save();
  ctx.font = font.replace('12px', `${12 * ratio}px`);
  ctx.fillStyle = colour('--ink-2');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const {text, y} of labels) ctx.fillText(text, bbox.left + bbox.width + 10 * ratio, y, (LABEL_ROOM - 14) * ratio);
  ctx.restore();
}

function useDarkMode() {
  const query = matchMedia('(prefers-color-scheme: dark)');
  const [dark, setDark] = useState(query.matches);
  useEffect(() => {
    const update = () => setDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return dark;
}
