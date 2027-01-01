import {useState} from 'preact/hooks';
import {getJson, useFetched} from '../server.js';
import {failureRate, isFull, isHot, machineProblems, sensorProblem, shortSystem} from '../model.js';
import {degrees, duration, gigabytes, megabytes, percentage, time} from '../format.js';

const LOG_LINES = 200;

/** Everything one machine says about itself, its sensors and, if asked, its log. */
export function Machine({machine, zone, live}) {
  const {name, report, error} = machine;
  const problems = machineProblems(machine);
  const about = report && report.machine;
  return <>
    <p class="back"><a href="#/system">← All machines</a></p>
    <h1>{name}</h1>
    {problems.length > 0 && <ul class="problems">{problems.map(problem => <li key={problem}>{name} {problem}</li>)}</ul>}
    {!report && !error && <p class="note">Loading…</p>}
    {error && <p class="note">Couldn’t reach {name} at {machine.ip}. It may be switched off, or only reachable from its own network.</p>}
    {report && !about && <p class="note">This machine is running version {report.version}, which doesn’t report on itself. Update it to 2.3 or newer to see how it’s doing.</p>}
    {about && <Facts machine={machine} about={about}/>}
    {about && <Sensors sensors={report.sensors} readings={machine.readings}/>}
    <Log machine={machine} zone={zone} online={live.status === 'live'}/>
  </>;
}

function Facts({machine, about}) {
  const {report} = machine;
  const {load, cpuTemperature, memory, disk, java} = about;
  return <div class="facts">
    <List title="Right now" facts={[
      ['Load', load && `${load[0].toFixed(2)} on ${about.cores} core${about.cores > 1 ? 's' : ''}, ${trend(load)}`],
      ['CPU temperature', cpuTemperature !== null && `${Math.round(cpuTemperature)}°C`, isHot(about)],
      ['Memory', memory && `${megabytes(memory.used)} of ${megabytes(memory.total)} MB used`],
      ['Disk', disk && `${gigabytes(disk.used)} of ${gigabytes(disk.total)} GB used`, isFull(about)]
    ]}/>
    <List title="Machine" facts={[
      ['Model', about.model],
      ['System', `${shortSystem(about.os)}, ${/64/.test(about.architecture) ? 64 : 32}-bit`],
      ['Kernel', about.kernel],
      ['Address', machine.ip],
      ['Timezone', machine.host.timezone],
      ['Started', about.uptime !== null && `${duration(about.uptime)} ago`]
    ]}/>
    <List title="Temperature-machine" facts={[
      ['Version', <span title={report.latestSha}>{report.version}, {report.mode}</span>],
      ['Started', `${duration(java.uptime)} ago`],
      ['Java', java.version],
      ['Java memory', `${megabytes(java.memory.used)} of ${megabytes(java.memory.total)} MB used`]
    ]}/>
  </div>;
}

/** Leaves out anything the machine couldn't tell us. */
function List({title, facts}) {
  return <section>
    <h2>{title}</h2>
    <dl>{facts.filter(([, value]) => value).flatMap(([name, value, bad]) => [<dt key={name}>{name}</dt>, <dd key={`${name} value`} class={bad ? 'bad' : ''}>{value}</dd>])}</dl>
  </section>;
}

/** Comparing the last minute with the last 15 */
function trend([latest, , earlier]) {
  return latest > earlier * 1.25 + 0.05 ? 'rising' : latest < earlier * 0.8 - 0.05 ? 'falling' : 'steady';
}

function Sensors({sensors, readings}) {
  return <section>
    <h2>Sensors</h2>
    <div class="scroll"><table class="health">
      <thead><tr><th scope="col">Sensor</th><th scope="col">Last 24 hours</th><th scope="col" class="number">Failed reads</th><th scope="col" class="number">Now</th><th scope="col">Last good reading</th><th scope="col">Last fault</th></tr></thead>
      <tbody>{sensors.map(sensor => {
        const reading = readings.find(({name}) => name === sensor.name);
        const bad = sensorProblem(sensor) ? 'bad' : '';
        return <tr key={sensor.name}>
          <th scope="row">{sensor.name}</th>
          <td><Hours hours={sensor.hours}/></td>
          <td class={`number ${bad}`}>{percentage(failureRate(sensor))}</td>
          <td class="number">{degrees(reading && reading.temperature.celsius)}</td>
          <td class={sensor.lastGood === null || sensor.lastGood > 60 ? bad : ''}>{sensor.lastGood === null ? 'Never' : sensor.lastGood < 60 ? 'Just now' : `${duration(sensor.lastGood)} ago`}</td>
          <td>{sensor.lastFault || 'None'}</td>
        </tr>;
      })}</tbody>
    </table></div>
    <p class="legend">
      <span><Swatch kind="good"/>Under 1% of reads failed</span><span><Swatch kind="fair"/>1 to 10%</span>
      <span><Swatch kind="poor"/>Over 10%</span><span><Swatch/>Nothing read</span>
    </p>
  </section>;
}

const Swatch = ({kind = ''}) => <svg class="hours" width="10" height="10" aria-hidden="true"><rect width="10" height="10" class={kind}/></svg>;

/** A block for each hour, oldest first. The figures are in the table, so this is hidden from screen readers. */
function Hours({hours}) {
  return <svg class="hours" width={hours.length * 11} height="18" aria-hidden="true">{hours.map(({total, failed}, i) => {
    const rate = total ? failed / total : null;
    const ago = hours.length - 1 - i;
    return <rect key={i} x={i * 11} width="9" height="18" class={rate === null ? '' : rate < 0.01 ? 'good' : rate <= 0.1 ? 'fair' : 'poor'}>
      <title>{`${ago ? `${ago} hour${ago > 1 ? 's' : ''} ago` : 'This hour'}: ${rate === null ? 'nothing read' : `${percentage(rate)} failed`}`}</title>
    </rect>;
  })}</svg>;
}

/** Only fetched when asked for, as it's the most work for the machine. */
function Log(props) {
  const [shown, setShown] = useState(false);
  return <section class="log">
    <h2>Log</h2>
    {shown ? <Lines {...props}/> : <button type="button" onClick={() => setShown(true)}>Show log</button>}
  </section>;
}

function Lines({machine, zone, online}) {
  const [{data, error, loading}, reload] = useFetched(() => getJson(`${machine.url}/log`), [machine.url], online);
  const [problems, setProblems] = useState(false);
  const [limit, setLimit] = useState(LOG_LINES);
  const lines = (data || []).filter(({level}) => !problems || /^(WARN|ERROR|FATAL)/i.test(level)).reverse();

  return <>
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
  </>;
}
