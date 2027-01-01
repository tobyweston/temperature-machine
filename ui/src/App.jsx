import {useEffect, useMemo, useState} from 'preact/hooks';
import {RANGES, remember, remembered, useHistory, useLive, useTimezone} from './server.js';
import {assignColours, joinRooms} from './model.js';
import {Overview} from './views/Overview.jsx';
import {Dense} from './views/Dense.jsx';
import {Room} from './views/Room.jsx';
import {System} from './views/System.jsx';

// Hash routes, as the server only knows real files and /connections is already part of its API
function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').map(part => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => {
      setRoute(read());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return route;
}

export function App() {
  const [page, ...rest] = useRoute();
  const [rangeId, setRangeId] = useState('24h');
  const [bySensor, setBySensor] = useState(() => remembered('bySensor', false));
  const live = useLive();
  const timezone = useTimezone();

  const range = RANGES.find(({id}) => id === rangeId);
  const day = useHistory(RANGES[0]);
  const selected = useHistory(range === RANGES[0] ? null : range) || day;
  // until there's data for the longer ranges, figures beside the image are for the last 24 hours, and say so
  const shown = selected.history ? {range, history: selected.history} : {range: RANGES[0], history: day.history};

  const rooms = useMemo(() => joinRooms(live.measurements, day.history), [live.measurements, day.history]);
  const names = rooms.map(({name}) => name).join('\n');
  const colours = useMemo(() => {
    const before = remembered('colours', {});
    const now = assignColours(names ? names.split('\n') : [], before);
    if (names) remember('colours', {...before, ...now});
    return now;
  }, [names]);

  const view = {
    rooms, colours, live, day, range, selected, shown, bySensor, zone: timezone.zone,
    chooseRange: setRangeId,
    chooseBySensor: value => {
      remember('bySensor', value);
      setBySensor(value);
    }
  };

  return <div class={`app ${page === 'dense' ? 'dark mono' : ''}`}>
    <header>
      <a class="name" href="#/">temperature-machine</a>
      <Status live={live}/>
      <nav aria-label="Views">
        <NavLink to="#/" current={page === '' || page === 'room'}>Overview</NavLink>
        <NavLink to="#/dense" current={page === 'dense'}>Dense</NavLink>
        <NavLink to="#/system" current={page === 'system'}>System</NavLink>
      </nav>
    </header>
    <main>
      {page === 'dense' ? <Dense {...view}/>
        : page === 'room' ? <Room {...view} name={rest[0]} sensor={rest[1] ? Number(rest[1]) : null}/>
        : page === 'system' ? <System timezone={timezone} name={rest[0]} live={live}/>
        : <Overview {...view}/>}
    </main>
  </div>;
}

function NavLink({to, current, children}) {
  return <a href={to} aria-current={current ? 'page' : undefined}>{children}</a>;
}

function Status({live}) {
  const text = {connecting: 'Connecting', live: 'Live', lost: 'Connection lost, retrying'}[live.status];
  return <span class={`status ${live.status}`} role="status">{text}</span>;
}
