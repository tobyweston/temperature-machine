import {expect, test} from '@playwright/test';

// What happens as time passes. These control the page's clock, so nothing has to wait.

const host = name => ({name, utcOffset: 'Z', timezone: 'Europe/London'});
const reading = (name, seconds, celsius) => ({host: host(name), seconds, sensors: [{name: '28-1', temperature: {celsius}}]});
const tile = (page, name) => page.locator('.tile').filter({hasText: name});

/** Takes over the live connection. Returns a function that sends readings. */
function live(page) {
  const connected = new Promise(resolve => page.routeWebSocket('/temperatures/live', resolve));
  return async (...measurements) => (await connected).send(JSON.stringify({measurements}));
}

/** An hour of readings that are all the same temperature */
function history(celsius) {
  const now = Math.floor(Date.now() / 30_000) * 30;
  return [{label: 'study-sensor-1', data: Array.from({length: 120}, (_, i) => ({x: (now - (119 - i) * 30) * 1000, y: String(celsius)}))}];
}

test('says when a room\'s readings have stopped changing', async ({page}) => {
  await page.clock.install();
  const send = live(page);
  await page.goto('/');
  await expect(page.locator('.status')).toHaveText('Connecting');
  for (let i = 1; i <= 8; i++) { // the connection counts as lost after 10 seconds of silence
    await send(reading('stuck', 1, 20), reading('study', i, 20 + i));
    await expect(tile(page, 'study').locator('.now')).toHaveText(`${20 + i}.0°`);
    if (i === 6) await expect(tile(page, 'stuck')).not.toContainText('Not updating');
    await page.clock.runFor(9_000);
  }
  await send(reading('stuck', 1, 20), reading('study', 9, 29));
  await expect(tile(page, 'stuck')).toContainText('Not updating');
  await expect(tile(page, 'study')).not.toContainText('Not updating');
});

test('refreshes the chart every 5 minutes, and keeps it if that fails', async ({page}) => {
  await page.clock.install();
  let answer = route => route.fulfill({json: history(20)}), requests = 0;
  await page.route('/temperature.json', route => { requests++; return answer(route); });
  await page.goto('/');
  await expect(tile(page, 'study')).toContainText('20.0° to 20.0° in 24h');

  answer = route => route.fulfill({json: history(25)});
  await page.clock.runFor(4 * 60_000);
  expect(requests).toBe(1);
  await page.clock.runFor(75_000);
  await expect(tile(page, 'study')).toContainText('25.0° to 25.0° in 24h');

  answer = route => route.fulfill({status: 500});
  const failed = page.waitForResponse(response => response.status() === 500);
  await page.clock.runFor(5 * 60_000 + 15_000);
  await failed;
  await page.clock.runFor(1_000);
  await expect(tile(page, 'study')).toContainText('25.0° to 25.0° in 24h');
  await expect(page.locator('.plot canvas')).toBeVisible();
});

test('says when the chart can\'t be loaded, then tries again', async ({page}) => {
  await page.clock.install();
  let broken = true;
  await page.route('/temperature.json', route => broken ? route.fulfill({status: 500}) : route.fulfill({json: history(20)}));
  await page.goto('/');
  await expect(page.getByText('Couldn’t load the last 24 hours. The server answered 500')).toBeVisible();
  broken = false;
  await page.clock.runFor(30_000);
  await expect(page.locator('.plot canvas')).toBeVisible();
});

test('refreshes a machine\'s details every 30 seconds', async ({page}) => {
  await page.clock.install();
  const send = live(page);
  let load = 0.1;
  await page.route(/\/connections/, route => route.fulfill({json: [{host: host('study'), ip: {value: '192.0.2.1'}}]}));
  await page.route('http://192.0.2.1:11900/machine', route => route.fulfill({headers: {'access-control-allow-origin': '*'}, json: {
    version: '2.3', mode: 'client', sensors: [{name: '28-1', lastGood: 0, lastFault: null, hours: []}],
    machine: {
      os: 'Debian', kernel: '6', architecture: 'arm', model: null, cores: 1, uptime: 60, load: [load, load, load], cpuTemperature: null,
      memory: null, disk: null, java: {version: '11', uptime: 60, memory: {used: 1, total: 2}}
    }
  }}));
  await page.goto('/#/system/study');
  await expect(page.locator('.status')).toHaveText('Connecting');
  await send(reading('study', 1, 20));
  await expect(page.locator('.facts')).toContainText('0.10 on 1 core');
  load = 0.9;
  for (let i = 1; i <= 4; i++) { // stay connected, as reconnecting would refresh it too
    await page.clock.runFor(9_000);
    await send(reading('study', i, 20 + i));
    await expect(page.locator('.health')).toContainText(`${20 + i}.0`);
  }
  await expect(page.locator('.facts')).toContainText('0.90 on 1 core');
  await expect(page.locator('.status')).toHaveText('Live');
});
