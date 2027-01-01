import {expect, test} from '@playwright/test';

const CLIENT = 'http://localhost:11922';
const tile = (page, name) => page.locator('.tile').filter({hasText: name});
const machine = (page, name) => page.locator('tbody tr').filter({hasText: name});

test('a server and a client, from their sensors to the page', async ({page, request}) => {
  // the page asks the client directly, but its address is inside Docker's network, so go by its published port
  await page.route(/^http:\/\/[\d.]+:11900\//, async route => {
    const response = await route.fetch({url: CLIENT + new URL(route.request().url()).pathname});
    await route.fulfill({response});
  });

  await test.step('live temperatures, from both', async () => {
    await page.goto('/');
    await expect(page.locator('.status')).toHaveText('Live');
    await expect(tile(page, 'study').locator('.now')).toHaveText('21.5°', {timeout: 60_000});
    await expect(tile(page, 'bedroom').locator('.now')).toHaveText('18.5°', {timeout: 60_000});
  });

  await test.step('details of both machines', async () => {
    const {version} = await (await request.get('/version')).json();
    await page.goto('/#/system');
    await expect(machine(page, 'study')).toContainText('2 working');
    await expect(machine(page, 'study')).toContainText(version);
    await expect(machine(page, 'bedroom')).toContainText('1 working');
    await expect(machine(page, 'bedroom')).toContainText(version);
    await machine(page, 'bedroom').getByRole('link').click();
    await expect(page.locator('.health')).toContainText('28-0000bedroom');
  });

  await test.step('recorded temperatures, against the right sensors', async () => {
    // sensors are numbered in the order the server lists them, which the operating system decides
    const {measurements} = await (await request.get('/temperatures')).json();
    const expected = Object.fromEntries(measurements.flatMap(({host, sensors}) =>
      sensors.map(({temperature}, i) => [`${host.name}-sensor-${i + 1}`, [temperature.celsius]])));
    expect(Object.values(expected).flat().sort()).toEqual([18.5, 20.5, 22.5]);

    const recorded = async () => Object.fromEntries((await (await request.get('/temperature.json')).json())
      .map(({label, data}) => [label, [...new Set(data.map(({y}) => Number(y)).filter(y => !isNaN(y)))]]));
    await expect.poll(recorded, {timeout: 3 * 60_000, intervals: [2_000]})
      .toEqual(expected);

    await page.goto('/#/dense');
    await page.reload(); // or it would be 5 minutes before the page asked again
    for (const [name, mean] of [['study', '21.5'], ['28-00000study1', '20.5'], ['28-00000study2', '22.5'], ['bedroom', '18.5']]) {
      const row = page.locator('.dense tbody tr').filter({has: page.getByRole('link', {name, exact: true})});
      await expect(row.locator('td').nth(3)).toHaveText(mean);
    }
    await expect(page.locator('.plot canvas')).toBeVisible();
  });

  await test.step('everything else the page asks for', async () => {
    for (const path of ['/temperature-7-days.json', '/temperature-30-days.json', '/temperature-1-days.png', '/log']) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
    const csv = await (await request.get('/temperatures.csv')).text();
    expect(csv).toContain('bedroom-sensor-1');
  });
});
