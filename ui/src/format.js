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
