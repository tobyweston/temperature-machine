export const degrees = value => value === null || value === undefined ? '–' : tidy(value.toFixed(1));

export function signed(value) {
  if (value === null || value === undefined) return '–';
  const text = tidy(value.toFixed(1));
  if (text === '0.0') return '0.0';
  return value > 0 ? `+${text}` : text;
}

const tidy = text => text === '-0.0' ? '0.0' : text.replace('-', '−');

const formatters = new Map();

export function time(seconds, timeZone, options) {
  const key = timeZone + JSON.stringify(options);
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat('en-GB', {timeZone, ...options}));
  return formatters.get(key).format(new Date(seconds * 1000));
}

export const CLOCK = {hour: '2-digit', minute: '2-digit'};
export const DAY = {day: 'numeric', month: 'short'};
export const MOMENT = {weekday: 'short', day: 'numeric', month: 'short', ...CLOCK};

/** The largest whole unit, such as "3 hours" */
export function duration(seconds) {
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    const count = Math.floor(seconds / size);
    if (count) return `${count} ${unit}${count > 1 ? 's' : ''}`;
  }
  return 'less than a minute';
}

export const megabytes = bytes => String(Math.round(bytes / 2 ** 20));
export const gigabytes = bytes => (bytes / 2 ** 30).toFixed(1);

/** A fraction as a percentage. Never rounds a few failures down to none. */
export function percentage(fraction) {
  if (fraction === null) return '–';
  if (fraction === 0) return '0%';
  return fraction < 0.001 ? '<0.1%' : `${(fraction * 100).toFixed(1)}%`;
}
