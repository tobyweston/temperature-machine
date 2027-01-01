import {expect, test} from '@playwright/test';

const tile = (page, name) => page.locator('.tile').filter({hasText: name});
const range = (page, name) => page.getByRole('button', {name, exact: true});

test('shows live temperatures by room, then by sensor', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('.status')).toHaveText('Live');
  await expect(tile(page, 'bedroom1').locator('.now')).toHaveText(/^\d+\.\d°$/);
  await expect(tile(page, 'loft')).toContainText('Offline since');
  await page.getByRole('button', {name: 'Sensors'}).click();
  await expect(tile(page, 'bedroom1 2')).toBeVisible();
  await expect(page.locator('.plot canvas')).toBeVisible();
});

test('puts the readout beside the pointer', async ({page}) => {
  await page.goto('/');
  await page.locator('.u-over').hover();
  const readout = page.locator('.readout');
  await expect(readout).toContainText('bedroom1');
  expect((await readout.boundingBox()).x).toBeGreaterThan(100);
});

test('reads the chart from the keyboard', async ({page}) => {
  await page.goto('/');
  await page.locator('.plot canvas').waitFor(); // keys do nothing until the chart is drawn
  await page.locator('.plot').press('ArrowLeft');
  await expect(page.locator('.readout')).toBeVisible();
});

test('drills down to a room and a sensor, and survives a reload', async ({page}) => {
  await page.goto('/');
  await tile(page, 'bedroom1').click();
  await expect(page.locator('h1')).toHaveText('bedroom1');
  await page.getByRole('link', {name: 'Sensor 2'}).click();
  await expect(page.locator('h1')).toHaveText('bedroom1 sensor 2');
  await page.reload();
  await expect(page.locator('.hero')).toContainText('28-041694e628ff');
});

test('lists everything in the dense view', async ({page}) => {
  await page.goto('/#/dense');
  await expect(page.locator('.dense tbody tr')).toHaveCount(6);
  await expect(page.locator('.dense tr').filter({hasText: 'loft'})).toContainText('offline');
});

test('charts 7 days when the server exports them', async ({page}) => {
  const now = Math.floor(Date.now() / 1000);
  const data = Array.from({length: 168}, (_, i) => ({x: (now - (167 - i) * 3600) * 1000, y: '+3.0000000000E01'}));
  await page.route('/temperature-7-days.json', route => route.fulfill({json: [{label: 'study-sensor-1', data}]}));
  await page.goto('/');
  await range(page, '7d').click();
  await expect(tile(page, 'study')).toContainText('30.0° to 30.0° in 7d');
  await expect(page.locator('.plot canvas')).toBeVisible();
});

test('falls back to the server\'s image, then to saying there isn\'t one', async ({page}) => {
  await page.route('/temperature-7-days.png', route => route.fulfill({path: 'public/favicon.png'}));
  await page.goto('/');
  await range(page, '7d').click();
  await expect(page.locator('.server-image img')).toBeVisible();
  await expect(tile(page, 'study')).toContainText('in 24h');
  await range(page, '30d').click();
  await expect(page.getByText('No chart for the last 30 days yet')).toBeVisible();
});

test('says so when the connection drops, and recovers', async ({page}) => {
  const sockets = [];
  await page.routeWebSocket('/temperatures/live', socket => {
    socket.connectToServer();
    sockets.push(socket);
  });
  await page.goto('/');
  const status = page.locator('.status');
  await expect(status).toHaveText('Live');
  await sockets[0].close();
  await expect(status).toContainText('Connection lost');
  await expect(status).toHaveText('Live');
  expect(sockets).toHaveLength(2);
});

/** Serves these machines, each at its own address: {name: {report, silent, old, unreachable}} */
async function machines(page, all) {
  const entries = Object.entries(all).map(([name, details], i) => ({name, ip: `192.0.2.${i + 1}`, ...details}));
  const connections = list => list.map(({name, ip}) => ({host: {name, utcOffset: 'Z', timezone: 'Europe/London'}, ip: {value: ip}}));
  await page.route(/\/connections$/, route => route.fulfill({json: connections(entries)}));
  await page.route(/\/connections\/active/, route => route.fulfill({json: connections(entries.filter(({silent}) => !silent))}));
  for (const {ip, report, old, unreachable} of entries)
    await page.route(`http://${ip}:11900/*`, route => {
      const headers = {'access-control-allow-origin': '*'};
      if (unreachable) return route.abort();
      if (route.request().url().endsWith('/version')) return route.fulfill({headers, json: {version: '2.2.1'}});
      return old ? route.fulfill({status: 404}) : route.fulfill({headers, json: report});
    });
}

const GB = 2 ** 30;
const report = ({machine, sensors = [{}]} = {}) => ({
  version: '2.3', latestSha: 'abc123', mode: 'client',
  machine: {
    os: 'Debian GNU/Linux 12 (bookworm)', kernel: '6.6.51', architecture: 'aarch64', model: 'Raspberry Pi Zero 2 W Rev 1.0', cores: 4,
    uptime: 41 * 86400, load: [0.2, 0.2, 0.2], cpuTemperature: 46, memory: {used: GB / 4, total: GB / 2}, disk: {used: 4 * GB, total: 29 * GB},
    java: {version: '11.0.33', uptime: 7300, memory: {used: GB / 16, total: GB / 8}}, ...machine
  },
  sensors: sensors.map((sensor, i) => ({name: `28-${i + 1}`, lastGood: 0, lastFault: null, hours: Array(24).fill({total: 3600, failed: 0}), ...sensor}))
});

const row = (page, name) => page.locator('tbody tr').filter({has: page.getByRole('link', {name, exact: true})});

test('lists machines, and what needs attention', async ({page}) => {
  await machines(page, {
    attic: {report: report()},
    garage: {report: report({machine: {cpuTemperature: 81, disk: {used: 28 * GB, total: 29 * GB}}})},
    kitchen: {report: report({sensors: [{}, {lastGood: 7300, lastFault: 'Not connected'}]})},
    loft: {silent: true, unreachable: true},
    study: {old: true}
  });
  await page.goto('/#/system');
  await expect(row(page, 'attic')).toContainText('Debian 12 (bookworm)Pi Zero 2 W41 days1 working');
  await expect(row(page, 'kitchen')).toContainText('1 of 2 failing');
  await expect(row(page, 'loft')).toContainText('SilentUnknown');
  await expect(row(page, 'study')).toContainText('Active2.2.1–');
  await expect(page.locator('.problems li')).toHaveText([
    'garage is running hot, at 81°C', 'garage has 1.0 GB of disk left', 'kitchen sensor 28-2 hasn’t been read for 2 hours',
    'loft has stopped sending readings and isn’t answering'
  ]);
});

test('says when there are no problems', async ({page}) => {
  await page.goto('/#/system');
  await expect(row(page, 'bedroom1')).toContainText('3.0-mockRaspbian 13 (trixie)Pi Zero W41 days2 working');
  await machines(page, {attic: {report: report()}});
  await page.reload();
  await expect(page.getByText('No problems found.')).toBeVisible();
});

test('shows everything about a machine, and its log when asked', async ({page}) => {
  let logs = 0;
  page.on('request', request => request.url().endsWith('/log') && logs++);
  await page.goto('/#/system');
  await page.getByRole('link', {name: 'bedroom1'}).click();
  await expect(page.locator('h1')).toHaveText('bedroom1');
  await expect(page.locator('.facts')).toContainText('0.62 on 1 core, steady');
  await expect(page.locator('.facts')).toContainText('Raspbian 13 (trixie), 32-bit');
  await expect(page.locator('.health tbody tr').nth(1)).toContainText(/28-041694e628ff.*<0\.1%\d+\.\dJust nowChecksum error/);
  expect(logs).toBe(0);
  await page.getByRole('button', {name: 'Show log'}).click();
  await expect(page.locator('.log li')).toHaveCount(200);
  await page.getByLabel('Warnings and errors only').check();
  await expect(page.locator('.log li').first()).not.toContainText('INFO');
  await page.getByRole('link', {name: 'All machines'}).click();
  await expect(row(page, 'study')).toBeVisible();
});

test('explains when a machine is too old or can’t be reached', async ({page}) => {
  await machines(page, {loft: {silent: true, unreachable: true}, study: {old: true}});
  await page.goto('/#/system/study');
  await expect(page.getByText('running version 2.2.1, which doesn’t report on itself')).toBeVisible();
  await page.goto('/#/system/loft');
  await expect(page.getByText('Couldn’t reach loft at 192.0.2.1')).toBeVisible();
});

test('lists the machines by itself once the server is back', async ({page}) => {
  let down = true;
  await page.route(/\/(connections|version|machine|log)/, route => down ? route.abort() : route.continue());
  await page.routeWebSocket('/temperatures/live', socket => down ? socket.close() : socket.connectToServer());
  await page.goto('/#/system');
  await expect(page.getByText('Waiting for the server')).toBeVisible();
  down = false;
  await expect(row(page, 'study')).toContainText('3.0-mock');
  await expect(page.getByText('Waiting for the server')).toBeHidden();
});

test('adds a machine when it starts reporting', async ({page}) => {
  const host = {name: 'study', utcOffset: 'Z', timezone: 'Europe/London'};
  let reporting = false;
  await page.route(/\/connections/, route => route.fulfill({json: reporting ? [{host, ip: {value: '127.0.0.1'}}] : []}));
  let send;
  await page.routeWebSocket('/temperatures/live', socket => { send = measurements => socket.send(JSON.stringify({measurements})); send([]); });
  await page.goto('/#/system');
  await expect(page.getByText('No machines have sent a reading')).toBeVisible();
  reporting = true;
  send([{host, seconds: 1, sensors: [{name: '28-0', temperature: {celsius: 20}}]}]);
  await expect(page.locator('tr').filter({hasText: 'study'})).toContainText('Active');
});

test('averages the working sensors when one has failed', async ({page}) => {
  const sensors = [{name: '28-0', temperature: {celsius: null}}, {name: '28-1', temperature: {celsius: 21}}];
  await page.routeWebSocket('/temperatures/live', socket => socket.send(JSON.stringify({measurements: [{host: {name: 'bedroom1'}, seconds: 1, sensors}]})));
  await page.goto('/#/room/bedroom1');
  await expect(page.locator('.hero')).toContainText('21.0°1 of 2 sensors working');
});

test('explains when no sensors are reporting', async ({page}) => {
  await page.route('/temperature.json', route => route.fulfill({json: []}));
  await page.routeWebSocket('/temperatures/live', socket => socket.send('{"measurements":[]}'));
  await page.goto('/');
  await expect(page.getByText('No sensors have reported')).toBeVisible();
});

test('fetches the last 24 hours once', async ({page}) => {
  const requests = [];
  page.on('request', request => request.url().endsWith('/temperature.json') && requests.push(request));
  await page.goto('/');
  await expect(page.locator('.plot canvas')).toBeVisible();
  await range(page, '7d').click();
  await range(page, '24h').click();
  await expect(page.locator('.plot canvas')).toBeVisible();
  expect(requests).toHaveLength(1);
});
