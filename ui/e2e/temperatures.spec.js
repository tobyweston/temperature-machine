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

test('shows machines and their logs', async ({page}) => {
  await page.goto('/#/system');
  const study = page.locator('tr').filter({hasText: 'study'});
  await expect(study).toContainText('3.0-mock');
  await study.getByRole('link', {name: 'View log'}).click();
  await expect(page.locator('.log li')).toHaveCount(200);
  await page.getByLabel('Warnings and errors only').check();
  await expect(page.locator('.log li').first()).not.toContainText('INFO');
});

test('lists the machines by itself once the server is back', async ({page}) => {
  let down = true;
  await page.route(/\/(connections|version|log)/, route => down ? route.abort() : route.continue());
  await page.routeWebSocket('/temperatures/live', socket => down ? socket.close() : socket.connectToServer());
  await page.goto('/#/system/study');
  await expect(page.getByText('Waiting for the server')).toBeVisible();
  down = false;
  await expect(page.locator('tr').filter({hasText: 'study'})).toContainText('3.0-mock');
  await expect(page.locator('.log li')).toHaveCount(200);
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
  await expect(page.locator('tr').filter({hasText: 'study'})).toContainText('127.0.0.1');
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
