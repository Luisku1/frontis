import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const channel = process.env.FRONTIS_BROWSER ?? 'chrome';
const origin = `http://127.0.0.1:${Number(process.env.FRONTIS_WEB_PORT ?? 5107)}`;
const offline = process.argv[2] === '--without-db';
assert.ok(['chrome', 'msedge'].includes(channel));
assert.equal(process.argv.length, offline ? 3 : 2, 'Se admite solo --without-db');
const browser = await chromium.launch({ channel });
try {
  console.log(channel, browser.version());
  for (const [size, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]] as const) {
    const mobile = size === 'mobile';
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    page.setDefaultTimeout(10000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.name));
    const health = page.waitForResponse(`${origin}/health`);
    const ready = page.waitForResponse(`${origin}/ready`);
    const [live, db] = await Promise.all([health, ready, page.goto(`${origin}/estado`)]);
    assert.equal(live.status(), 200);
    assert.equal(db.status(), offline ? 503 : 200);
    for (const response of [live, db]) {
      const id = await response.headerValue('x-request-id');
      assert.ok(id);
      console.log(size, new URL(response.url()).pathname, response.status(), id);
    }
    const button = page.getByRole('button', { name: 'Volver a comprobar' });
    await button.waitFor();
    assert.deepEqual(await page.locator('dd').allTextContents(), ['Disponible', offline ? 'No disponible' : 'Disponible']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `test-results/${size}${offline ? '-without-db' : ''}.png`, fullPage: true });
    const refresh = page.waitForResponse(`${origin}/ready`);
    if (mobile) await button.tap();
    else {
      await page.keyboard.press('Tab');
      assert.ok(await button.evaluate((el) => el === document.activeElement));
      await page.keyboard.press('Enter');
    }
    assert.equal((await refresh).status(), db.status());
    await button.waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
