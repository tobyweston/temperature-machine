import {expect, test} from '@playwright/test';

const button = (page, name) => page.getByRole('button', {name, exact: true});

/** Temperatures every 30 seconds for an hour, up to a few seconds ago */
async function withHistory(page, celsius) {
  const end = Math.floor(Date.now() / 30_000) * 30_000;
  const data = Array.from({length: 120}, (_, i) => ({x: end - (119 - i) * 30_000, y: String(celsius(i))}));
  await page.route('/temperature.json', route => route.fulfill({json: [{label: 'study-sensor-1', data}]}));
  return end;
}

test('shows times in the chosen timezone, and remembers it', async ({page}) => {
  const latest = await withHistory(page, () => 20);
  // no daylight saving, and never the same time as the server or the browser
  const expected = new Date(latest + 4 * 3600_000).toISOString().slice(11, 16);

  await page.goto('/#/system');
  await page.getByLabel('Timezone for charts and logs').selectOption('Asia/Dubai');
  for (const reopened of [false, true]) {
    if (reopened) await page.reload();
    await page.getByRole('link', {name: 'Overview'}).click();
    await page.locator('.plot canvas').waitFor();
    await page.locator('.plot').press('ArrowRight'); // starts from the latest
    await expect(page.locator('.readout p')).toContainText(expected);
  }
  await page.getByRole('link', {name: 'System'}).click();
  await expect(page.getByLabel('Timezone for charts and logs')).toHaveValue('Asia/Dubai');
});

test('remembers whether to show rooms or sensors', async ({page}) => {
  await page.goto('/');
  await button(page, 'Sensors').click();
  await page.reload();
  await expect(button(page, 'Sensors')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tile').filter({hasText: 'bedroom1 2'})).toBeVisible();
});

test('summarises the last 24 hours in the dense view', async ({page}) => {
  await withHistory(page, i => i < 60 ? 10 : 30);
  await page.goto('/#/dense');
  const cells = page.locator('.dense tr').filter({hasText: 'study'}).locator('td');
  await expect(cells.nth(2)).toHaveText('10.0');
  await expect(cells.nth(3)).toHaveText('20.0');
  await expect(cells.nth(4)).toHaveText('30.0');
});

test('exports the last 24 hours as CSV', async ({page}) => {
  await page.goto('/#/system');
  const download = page.waitForEvent('download');
  await page.getByRole('link', {name: 'Export the last 24 hours as CSV'}).click();
  expect((await download).suggestedFilename()).toBe('temperatures.csv');
  expect(await (await download).failure()).toBeNull();
});
