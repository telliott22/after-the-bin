const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../docs/index.html')).href;
async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const errors = [];
    const page = await browser.newPage({
      viewport: { width: 1376, height: 840 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(7500);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url, { timeout: 30000 });
    await page.waitForSelector('#keys button');
    assert.match(await page.innerText('#summary'), /25,150,954 t/);
    assert.match(await page.innerText('#summary'), /321 authorities · 20,947 mapped links/);
    assert.equal(await page.getAttribute('#pause', 'title'), 'Play animation');
    await page.click('#pause');
    await page.waitForTimeout(100);
    const traffic = () =>
      page.evaluate(() => document.getElementById('traffic').toDataURL().slice(-8000));
    const f = await traffic();
    await page.waitForTimeout(250);
    assert.notEqual(f, await traffic());
    await page.click('#pause');
    await page.click('#county');
    // Centrally located in Oxfordshire at the default camera.
    await page.mouse.move(737, 567);
    await page.waitForSelector('#tooltip:not([hidden])');
    assert.match(await page.innerText('#tooltip'), /Oxfordshire County Council/);
    const highlight = () => page.evaluate(() => document.getElementById('labels').toDataURL().length);
    const dimmed = await highlight();
    await page.mouse.move(400, 400);
    assert.equal(await page.isVisible('#tooltip'), false);
    assert.notEqual(dimmed, await highlight());
    await page.mouse.click(737, 567);
    assert.match(await page.innerText('#panel h2'), /Oxfordshire/);
    await page.click('#panel .close');
    await page.click('#local');
    await page.click('#trace');
    assert(await page.isVisible('#ramp'));
    await page.click('#isolate');
    await page.click('#keys button:nth-child(3)');
    assert.equal(await page.locator('#keys [aria-pressed=true]').count(), 1);
    await page.fill('#query', 'harrow');
    await page.keyboard.press('Enter');
    assert.match(await page.innerText('#panel'), /5,915 t/);
    assert.equal(await page.innerText('.score'), '100.0%');
    await page.click('#showAll');
    assert.equal(await page.innerText('.score'), '72.6%');
    await page.click('.dest:has-text("Riverside")');
    assert.match(await page.innerText('#panel'), /5,915.14 t/);
    await page.click('.dest:has-text("Composting")');
    await page.click('[data-do=return]');
    await page.click('[data-do=abroad]');
    await page.click('.dest:has-text("Farmsum")');
    assert.match(await page.innerText('#panel'), /1,066.03 t/);
    assert.match(await page.innerText('#panel'), /Treatment unknown/);
    if (url.startsWith('http')) {
      assert.match(page.url(), /#council=Harrow%20LB&step=/);
      await page.reload();
      await page.waitForSelector('#panel .heroNum');
      assert.match(await page.innerText('#panel'), /Farmsum/);
    }
    await page.click('#panel .close');
    await page.click('#home');
    await page.click('#world');
    assert.equal(await page.getAttribute('#world', 'aria-pressed'), 'true');
    await page.click('#in');
    await page.click('#out');
    await page.click('#confidence');
    await page.selectOption('#scope', 'review');
    await page.click('#browse');
    await page.fill('#look', 'Hoban');
    await page.click('#rows button:has-text("Cornwall")');
    assert.match(await page.innerText('#panel'), /different postcode/);
    await page.click('.back:has-text("Coleshill")');
    assert.match(await page.innerText('.evidence'), /road-sweepings/);
    await page.click('#panel .close');
    await page.selectOption('#scope', 'operator');
    assert.match(await page.innerText('#browse'), /25 links/);
    await page.click('#browse');
    await page.fill('#look', 'Bromsgrove');
    await page.locator('#rows button').first().click();
    assert.match(await page.innerText('.evidence'), /Severn Waste Services/);
    await page.click('#panel .close');
    await page.selectOption('#scope', 'external');
    assert.match(await page.innerText('#browse'), /100 links/);
    await page.selectOption('#scope', 'destinations');
    assert.match(await page.innerText('#browse'), /13 links/);
    await page.selectOption('#scope', 'supported');
    await page.click('#browse');
    await page.fill('#look', 'Harrow');
    await page.click('#rows button:has-text("Riverside")');
    assert.match(await page.innerText('.evidence'), /West London Waste/);
    assert.match(await page.innerText('.evidence'), /earlier years/);
    await page.click('#panel .close');
    await page.click('#confidence');
    await page.click('#info');
    await page.keyboard.press('Escape');
    assert(!(await page.isVisible('#about')));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#home');
    await page.waitForSelector('.compact');
    await page.click('#legendHead');
    await page.click('#keys button:nth-child(1)');
    await page.click('#legendHead');
    await page.fill('#query', 'devon county');
    await page.keyboard.press('Enter');
    assert.match(await page.innerText('#panel h2'), /Devon County Council/);
    const box = await page.locator('#panel').boundingBox();
    assert(box.width <= 390 && box.y > 400);
    await page.click('#panel .close');
    assert.deepEqual(errors, []);
    console.log('Passed desktop, mobile, motion, search, hover, county, trace and route checks', url);
  } finally {
    await browser.close();
  }
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
