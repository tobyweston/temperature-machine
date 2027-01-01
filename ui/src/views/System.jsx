import {getConnections, useFetched, useReports} from '../server.js';
import {byName, machineProblems, sensorProblem, serverAddresses, shortModel, shortSystem} from '../model.js';
import {duration} from '../format.js';
import {Machine} from './Machine.jsx';

const GITHUB = 'https://github.com/tobyweston/temperature-machine';

export function System({timezone, name, live}) {
  const online = live.status === 'live';
  const waiting = live.status === 'lost';
  // just after the server starts, it only knows the machines that have sent it a reading
  const reporting = live.measurements.map(({host}) => host.name);
  const [{data, error, loading}, reload] = useFetched(getConnections, [], online && `live ${[...reporting].sort()}`,
    ({all}) => reporting.every(name => all.some(({host}) => host.name === name)));
  const known = data ? data.all.map(({host, ip}) => ({
    name: host.name, host, ip: ip.value,
    active: data.active.some(other => other.host.name === host.name && other.ip.value === ip.value),
    // the server itself is reached by whatever address got us here; the rest directly
    url: serverAddresses(data.forwardedHost).includes(ip.value) ? '' : `http://${ip.value}:11900`
  })).sort(byName) : [];
  const reports = useReports([...new Set(known.map(({url}) => url))], live.status);
  const machines = known.map(machine => ({
    ...machine, ...reports[machine.url],
    readings: (live.measurements.find(({host}) => host.name === machine.name) || {sensors: []}).sensors
  }));
  const chosen = machines.find(machine => machine.name === name);

  if (chosen) return <div class="system"><Machine key={name} machine={chosen} zone={timezone.zone} live={live}/></div>;

  return <div class="system">
    <section>
      <h1>Machines</h1>
      {!data && waiting && <p class="note">Waiting for the server. It can take a couple of minutes to start, and the machines will appear here when it has.</p>}
      {error && !waiting && <p class="note">Couldn’t load the list of machines. {error.message}. <button type="button" onClick={reload}>Try again</button></p>}
      {loading && !data && !waiting && <p class="note">Loading…</p>}
      {data && !machines.length && <p class="note">No machines have sent a reading since the server started.</p>}
      {data && name && <p class="note">There’s no machine called {name}.</p>}
      {machines.length > 0 && <Machines machines={machines}/>}
    </section>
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

function Machines({machines}) {
  const problems = machines.flatMap(machine => machineProblems(machine).map(problem => ({machine, problem})));
  const answered = machines.every(({report, error}) => report || error);
  return <>
    {problems.length > 0 && <ul class="problems">{problems.map(({machine, problem}) =>
      <li key={machine.name + problem}><b>{machine.name}</b> {problem}</li>)}</ul>}
    {!problems.length && answered && <p class="quiet">No problems found.</p>}
    <div class="scroll"><table>
      <thead><tr><th scope="col">Name</th><th scope="col">Last 5 minutes</th><th scope="col">Version</th><th scope="col">System</th><th scope="col">Model</th><th scope="col">Up</th><th scope="col">Sensors</th></tr></thead>
      <tbody>{machines.map(({name, ip, active, report, error}) => {
        const {machine, sensors} = report || {};
        const failing = (sensors || []).filter(sensorProblem).length;
        const or = value => value || (report || error ? '–' : '…');
        return <tr key={name + ip}>
          <th scope="row"><a class="machine" href={`#/system/${encodeURIComponent(name)}`}>{name}</a></th>
          <td class={active ? '' : 'bad'}>{active ? 'Active' : 'Silent'}</td>
          <td>{report ? <span title={report.latestSha}>{report.version}</span> : error ? 'Unknown' : '…'}</td>
          <td>{or(machine && shortSystem(machine.os))}</td>
          <td>{or(machine && machine.model && shortModel(machine.model))}</td>
          <td>{or(machine && machine.uptime !== null && duration(machine.uptime))}</td>
          <td class={failing ? 'bad' : ''}>{or(sensors && (failing ? `${failing} of ${sensors.length} failing` : `${sensors.length} working`))}</td>
        </tr>;
      })}</tbody>
    </table></div>
  </>;
}
