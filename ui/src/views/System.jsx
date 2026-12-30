import {useEffect, useState} from 'preact/hooks';
import {getConnections, getJson} from '../server.js';
import {byName, serverAddresses} from '../model.js';
import {time} from '../format.js';

const GITHUB = 'https://github.com/tobyweston/temperature-machine';
const LOG_LINES = 200;

function useFetched(fetcher, dependencies) {
  const [result, setResult] = useState({loading: true});
  const load = () => {
    let current = true;
    setResult(previous => ({...previous, loading: true}));
    fetcher().then(data => current && setResult({data}), error => current && setResult({error}));
    return () => { current = false; };
  };
  useEffect(load, dependencies);
  return [result, load];
}

export function System({timezone, log}) {
  const [{data, error, loading}, reload] = useFetched(getConnections, []);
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
      {error && <p class="note">Couldn’t load the list of machines. {error.message}. <button type="button" onClick={reload}>Try again</button></p>}
      {loading && !data && <p class="note">Loading…</p>}
      {data && !machines.length && <p class="note">No machines have sent a reading since the server started.</p>}
      {machines.length > 0 && <div class="scroll"><table>
        <thead><tr><th scope="col">Name</th><th scope="col">Address</th><th scope="col">Last 5 minutes</th><th scope="col">Version</th><th scope="col">Timezone</th><th scope="col">Log</th></tr></thead>
        <tbody>{machines.map(machine => <tr key={machine.name + machine.ip}>
          <th scope="row">{machine.name}</th>
          <td>{machine.ip}</td>
          <td>{machine.active ? 'Active' : 'Silent'}</td>
          <td><Version url={machine.url}/></td>
          <td>{machine.host.timezone || '–'}</td>
          <td><a href={chosen === machine ? '#/system' : `#/system/${encodeURIComponent(machine.name)}`}>{chosen === machine ? 'Hide log' : 'View log'}</a></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {chosen && <Log key={chosen.name} machine={chosen} zone={timezone.zone}/>}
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

function Version({url}) {
  const [{data, error}] = useFetched(() => getJson(`${url}/version`), [url]);
  if (error) return 'Unknown';
  return data ? <span title={data.latestSha}>{data.version}</span> : '…';
}

function Log({machine, zone}) {
  const [{data, error, loading}, reload] = useFetched(() => getJson(`${machine.url}/log`), [machine.url]);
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
