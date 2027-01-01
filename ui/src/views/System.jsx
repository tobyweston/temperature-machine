import {useEffect, useRef, useState} from 'preact/hooks';
import {getConnections, getJson} from '../server.js';
import {byName, serverAddresses} from '../model.js';
import {time} from '../format.js';

const GITHUB = 'https://github.com/tobyweston/temperature-machine';
const LOG_LINES = 200;

/**
 * Fetches once, then again each time `retry` changes to something (the server's back, say) if there's nothing to show
 * or it isn't `complete`.
 */
function useFetched(fetcher, dependencies, retry, complete = () => true) {
  const [result, setResult] = useState({loading: true});
  const latest = useRef(0);
  const mounted = useRef(false);
  const load = () => {
    const mine = ++latest.current;
    const settle = next => mine === latest.current && setResult(next);
    setResult(previous => ({...previous, loading: true}));
    fetcher().then(data => settle({data}), error => settle({error}));
  };
  useEffect(() => {
    load();
    return () => { latest.current++; };
  }, dependencies);
  useEffect(() => {
    if (mounted.current && retry && !(result.data && complete(result.data))) load();
    mounted.current = true;
  }, [retry]);
  return [result, load];
}

export function System({timezone, log, live}) {
  const online = live.status === 'live';
  const waiting = live.status === 'lost';
  // just after the server starts, it only knows the machines that have sent it a reading
  const reporting = live.measurements.map(({host}) => host.name);
  const [{data, error, loading}, reload] = useFetched(getConnections, [], online && `live ${[...reporting].sort()}`,
    ({all}) => reporting.every(name => all.some(({host}) => host.name === name)));
  const machines = data ? data.all.map(({host, ip}) => ({
    name: host.name, host, ip: ip.value,
    active: data.active.some(other => other.host.name === host.name && other.ip.value === ip.value),
    // the server itself is reached by whatever address got us here; the rest directly
    url: serverAddresses(data.forwardedHost).includes(ip.value) ? '' : `http://${ip.value}:11900`
  })).sort(byName) : [];
  const chosen = machines.find(machine => machine.name === log);

  return <div class="system">
    <section>
      <h1>Machines</h1>
      {!data && waiting && <p class="note">Waiting for the server. It can take a couple of minutes to start, and the machines will appear here when it has.</p>}
      {error && !waiting && <p class="note">Couldn’t load the list of machines. {error.message}. <button type="button" onClick={reload}>Try again</button></p>}
      {loading && !data && !waiting && <p class="note">Loading…</p>}
      {data && !machines.length && <p class="note">No machines have sent a reading since the server started.</p>}
      {machines.length > 0 && <div class="scroll"><table>
        <thead><tr><th scope="col">Name</th><th scope="col">Address</th><th scope="col">Last 5 minutes</th><th scope="col">Version</th><th scope="col">Timezone</th><th scope="col">Log</th></tr></thead>
        <tbody>{machines.map(machine => <tr key={machine.name + machine.ip}>
          <th scope="row">{machine.name}</th>
          <td>{machine.ip}</td>
          <td>{machine.active ? 'Active' : 'Silent'}</td>
          <td><Version url={machine.url} online={online}/></td>
          <td>{machine.host.timezone || '–'}</td>
          <td><a href={chosen === machine ? '#/system' : `#/system/${encodeURIComponent(machine.name)}`}>{chosen === machine ? 'Hide log' : 'View log'}</a></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {chosen && <Log key={chosen.name} machine={chosen} zone={timezone.zone} online={online}/>}
    <section>
      <h2>Timezone</h2>
      <select aria-label="Timezone for charts and logs" value={timezone.chosen || ''} onChange={event => timezone.choose(event.currentTarget.value || null)}>
        <option value="">Same as the server ({timezone.automatic})</option>
        {['UTC', ...(Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [])].map(zone => <option key={zone}>{zone}</option>)}
      </select>
    </section>
    <section>
      <h2>Elsewhere</h2>
      <ul class="links">
        <li><a href="/temperatures.csv" download>Export the last 24 hours as CSV</a></li>
        <li><a href={GITHUB}>Source and documentation on GitHub</a></li>
      </ul>
    </section>
  </div>;
}

function Version({url, online}) {
  const [{data, error}] = useFetched(() => getJson(`${url}/version`), [url], online);
  if (error) return 'Unknown';
  return data ? <span title={data.latestSha}>{data.version}</span> : '…';
}

function Log({machine, zone, online}) {
  const [{data, error, loading}, reload] = useFetched(() => getJson(`${machine.url}/log`), [machine.url], online);
  const [problems, setProblems] = useState(false);
  const [limit, setLimit] = useState(LOG_LINES);
  const lines = (data || []).filter(({level}) => !problems || /^(WARN|ERROR|FATAL)/i.test(level)).reverse();

  return <section class="log">
    <h2>Log for {machine.name}</h2>
    <div class="controls">
      <label><input type="checkbox" checked={problems} onChange={event => setProblems(event.currentTarget.checked)}/> Warnings and errors only</label>
      <button type="button" onClick={reload} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
    </div>
    {error && <p class="note">Couldn’t load the log from {machine.ip}. {error.message}.</p>}
    {data && !lines.length && <p class="note">{problems ? 'No warnings or errors.' : 'The log is empty.'}</p>}
    <ol>{lines.slice(0, limit).map((line, i) => <li key={i} class={line.level.toLowerCase()}>
      <time dateTime={line.time}>{time(Date.parse(line.time) / 1000, zone, {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit'})}</time>
      <span class="level">{line.level}</span>
      <span class="message" title={line.thread}>{line.message}</span>
    </li>)}</ol>
    {lines.length > limit && <button type="button" onClick={() => setLimit(limit + LOG_LINES * 5)}>Show older lines ({lines.length - limit} more)</button>}
  </section>;
}
