import assert from 'node:assert/strict';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const proof = process.argv[2];
if (!proof) {
  console.error('Usage: node apps/desktop/tools/test-settings-print.mjs <proof path or URL>');
  process.exit(2);
}
const proofUrl = isAbsolute(proof) || !URL.canParse(proof) ? pathToFileURL(proof).href : proof;

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 640 }, deviceScaleFactor: 1, reducedMotion: 'reduce',
    recordVideo: process.env.CAPTURE ? { dir: process.env.CAPTURE, size: { width: 960, height: 640 } } : undefined,
  });
  await page.goto(proofUrl);
  const heading = page.getByRole('heading', { name: 'Settings', exact: true });
  await heading.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const layers = heading.locator('.settings-print-ink');
  const idle = () => layers.evaluateAll(nodes => nodes.map(node => ({
    mask: getComputedStyle(node).maskImage,
    duration: getComputedStyle(node).animationDuration,
    state: getComputedStyle(node).animationPlayState,
    opacity: getComputedStyle(node).opacity,
  })));
  assert.equal(await layers.count(), 2, 'the heading needs solid and screened impressions');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await heading.scrollIntoViewIfNeeded();
  const textWidths = await layers.evaluateAll(nodes => nodes.map(node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect().width;
  }));
  assert.equal(textWidths[0], textWidths[1]);
  const bounds = await heading.boundingBox();
  const initial = await idle();
  assert.notEqual(initial[1].mask, 'none');
  assert.equal(initial[1].duration, '3.6s');
  assert.equal(initial[1].state, 'running');
  if (process.env.CAPTURE) await page.waitForTimeout(7300);
  await heading.hover();
  for (const delay of [0, 1000]) {
    if (delay) await page.waitForTimeout(delay);
    const solid = await idle();
    assert.equal(solid[0].opacity, '1');
    assert.equal(solid[1].opacity, '0');
    assert.deepEqual(await heading.boundingBox(), bounds);
  }
  await page.mouse.move(0, 0);
  assert.equal((await idle())[0].opacity, '0');
  const setPaused = checked => page.getByRole('checkbox', { name: 'Pause toner particles' }).setChecked(checked);
  await setPaused(true);
  assert.equal((await idle())[1].state, 'paused');
  await setPaused(false);
  assert.equal((await idle())[1].state, 'running');
  if (process.env.CAPTURE) await page.waitForTimeout(1100);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal((await idle())[1].state, 'paused');
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal((await idle())[0].opacity, '1');
  assert.equal((await idle())[1].opacity, '0');
  console.log('Settings print: idle, held solid hover, unchanged bounds, exit, reduced motion and forced colors');
} finally {
  await browser.close();
}
