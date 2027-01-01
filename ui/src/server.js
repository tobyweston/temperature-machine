import {useEffect, useRef, useState} from 'preact/hooks';
import {parseHistory, serverTimezone} from './model.js';

/*
 * Everything that talks to the temperature-machine. It's often a Raspberry Pi Zero, so: one socket,
 * closed while the page is hidden; history fetched rarely; nothing fetched until a view needs it.
 */

export const RANGES = [
  {id: '24h', name: '24 hours', json: '/temperature.json', image: '/temperature-1-days.png', refresh: 5 * 60},
  // Older servers don't export these as data (see BACKEND.md), so we show the images they draw
  {id: '7d', name: '7 days', json: '/temperature-7-days.json', image: '/temperature-7-days.png', refresh: 60 * 60},
  {id: '30d', name: '30 days', json: '/temperature-30-days.json', image: '/temperature-30-days.png', refresh: 60 * 60}
];

const SILENCE = 10_000;       // the server sends every second, so this long without a word is a dead connection
const STALE = 60_000;         // sensors are read every second
const visible = () => document.visibilityState === 'visible';

/** {status: 'connecting' | 'live' | 'lost', measurements, stale: Set of room names} */
export function useLive() {
  const [live, setLive] = useState({status: 'connecting', measurements: [], stale: new Set()});

  useEffect(() => {
    let socket, retry, watchdog, attempts = 0;
    const changed = new Map(); // room => {seconds, at}; our clock, as the server's may differ

    const staleRooms = measurements => {
      const now = Date.now();
      const stale = new Set();
      for (const {host, seconds} of measurements) {
        const previous = changed.get(host.name);
        if (!previous || previous.seconds !== seconds) changed.set(host.name, {seconds, at: now});
        else if (now - previous.at > STALE) stale.add(host.name);
      }
      return stale;
    };

    const disconnect = () => {
      clearTimeout(retry);
      clearTimeout(watchdog);
      if (socket) {
        socket.onmessage = socket.onclose = null;
        socket.close();
        socket = null;
      }
    };

    const lost = () => {
      disconnect();
      setLive(previous => ({...previous, status: 'lost'}));
      retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempts++));
    };

    const listen = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(lost, SILENCE);
    };

    const connect = () => {
      disconnect();
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${scheme}://${location.host}/temperatures/live`);
      socket.onclose = lost;
      socket.onmessage = ({data}) => {
        attempts = 0;
        listen();
        const {measurements} = JSON.parse(data);
        setLive({status: 'live', measurements, stale: staleRooms(measurements)});
      };
      listen();
    };

    const onVisibility = () => {
      if (visible()) {
        changed.clear();
        attempts = 0;
        connect();
      } else disconnect();
    };

    if (visible()) connect();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      disconnect();
    };
  }, []);

  return live;
}

async function fetchHistory(range) {
  const response = await fetch(range.json);
  const type = response.headers.get('content-type') || '';
  // (the development server answers unknown paths with a page)
  if (response.status === 404 || type.includes('text/html')) return {status: 'missing'};
  if (!response.ok) throw new Error(`The server answered ${response.status} for ${range.json}`);
  return {status: 'ready', history: parseHistory(await response.json())};
}

/** {status: 'loading' | 'ready' | 'missing' | 'error', history, error}. Keeps old data if a refresh fails. Null without a range. */
export function useHistory(range) {
  const [results, setResults] = useState({});
  const fetched = useRef({});

  useEffect(() => {
    if (!range) return;
    let current = true;
    const load = async () => {
      const age = Date.now() - (fetched.current[range.id] || 0);
      if (!visible() || age < range.refresh * 1000) return;
      fetched.current[range.id] = Date.now();
      let result;
      try {
        result = await fetchHistory(range);
      } catch (error) {
        // the server rewrites the file in place, so we can catch it half written: try again shortly
        fetched.current[range.id] = Date.now() - (range.refresh - 15) * 1000;
        result = {status: 'error', error};
      }
      setResults(all => {
        const keep = result.status !== 'ready' && all[range.id] && all[range.id].status === 'ready';
        return keep ? all : {...all, [range.id]: result};
      });
    };
    load();
    const timer = setInterval(() => current && load(), 15_000);
    document.addEventListener('visibilitychange', load);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [range]);

  return range && (results[range.id] || {status: 'loading'});
}

export async function getJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`The server answered ${response.status}`);
  return response.json();
}

export async function getConnections() {
  const [all, active] = await Promise.all([fetch('/connections'), fetch('/connections/active/within/5/mins')]);
  if (!all.ok || !active.ok) throw new Error(`The server answered ${all.ok ? active.status : all.status}`);
  return {all: await all.json(), active: await active.json(), forwardedHost: all.headers.get('x-forwarded-host')};
}

/**
 * Fetches once, then again each time `retry` changes to something (the server's back, say) if there's nothing to show
 * or it isn't `complete`.
 */
export function useFetched(fetcher, dependencies, retry, complete = () => true) {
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

/** What a machine says about itself. Before 2.3 that's only its version, and there's no `machine` or `sensors`. */
async function getReport(url) {
  const patience = new AbortController(); // a machine that's been unplugged never answers
  const timer = setTimeout(() => patience.abort(), 15_000);
  const ask = path => getJson(url + path, {signal: patience.signal});
  try {
    return await ask('/machine').catch(() => ask('/version'));
  } finally {
    clearTimeout(timer);
  }
}

/** {url: {report} or {error}}, asked again every 30 seconds. Nothing for a machine until it has answered. */
export function useReports(urls, status) {
  const [reports, setReports] = useState({});
  useEffect(() => {
    if (status === 'connecting') return;
    let current = true;
    const load = () => visible() && urls.forEach(url => {
      const settle = result => current && setReports(all => ({...all, [url]: result}));
      getReport(url).then(report => settle({report}), error => settle({error}));
    });
    load();
    const timer = setInterval(load, 30_000);
    document.addEventListener('visibilitychange', load);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [JSON.stringify(urls), status]);
  return reports;
}

const BROWSER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The chosen timezone, else the server's, else the browser's. */
export function useTimezone() {
  const [chosen, setChosen] = useState(() => remembered('timezone', null));
  const [server, setServer] = useState(null);

  useEffect(() => {
    fetch('/connections')
      .then(async response => setServer(serverTimezone(await response.json(), response.headers.get('x-forwarded-host'))))
      .catch(() => {});
  }, []);

  const choose = zone => {
    remember('timezone', zone);
    setChosen(zone);
  };
  return {zone: valid(chosen) || valid(server) || BROWSER_ZONE, chosen, automatic: valid(server) || BROWSER_ZONE, choose};
}

function valid(zone) {
  try {
    return zone && Intl.DateTimeFormat('en-GB', {timeZone: zone}) && zone;
  } catch {
    return null;
  }
}

export function remembered(key, otherwise) {
  try {
    return JSON.parse(localStorage.getItem(`temperature-machine.${key}`)) ?? otherwise;
  } catch {
    return otherwise;
  }
}

export function remember(key, value) {
  try {
    localStorage.setItem(`temperature-machine.${key}`, JSON.stringify(value));
  } catch {
    // private browsing: it just won't be remembered
  }
}
