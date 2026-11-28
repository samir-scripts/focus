// Run against the desktop Vite server; each case uses a fresh browser context.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const url = process.env.DESKTOP_URL ?? 'http://localhost:14933/';
const evidence = process.env.DESKTOP_EVIDENCE;
const failures = [];

function check(name, run) {
  try { run(); }
  catch (error) { failures.push(`${name}: ${error.message}`); }
}

async function snapshot(control) {
  return control.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      y: element.getBoundingClientRect().y,
      fill: style.backgroundColor, ink: style.color, weight: style.fontWeight,
      focus: element.matches(':focus-visible'), ring: style.outlineStyle,
      width: style.outlineWidth, offset: style.outlineOffset,
      shadow: style.boxShadow, edge: style.borderInlineStartWidth,
    };
  });
}

try {
  console.log(`Chromium ${browser.version()}`);
  for (const [name, options] of Object.entries({
    standard: {}, reduced: { reducedMotion: 'reduce' }, forced: { forcedColors: 'active' },
    reflow: { viewport: { width: 635, height: 640 } },
    '200pct-equivalent': { viewport: { width: 480, height: 320 }, deviceScaleFactor: 2 },
  })) {
    const context = await browser.newContext({ viewport: { width: 960, height: 640 }, ...options });
    const page = await context.newPage();
    const capture = async (state) => {
      if (evidence) await page.screenshot({ path: join(evidence, `candidate-${name}-${state}.png`) });
    };
    try {
      await page.goto(url);
      await page.keyboard.press('Tab'); // Home
      const tab = page.getByRole('button', { name: 'Sites', exact: true });
      await tab.hover(); // Leave pointer on the destination while entering it by keyboard.
      await page.keyboard.press('Tab');
      const focus = await snapshot(tab);
      check(`${name}: first keyboard frame over hovered Sites tab`, () => {
        assert.deepEqual([focus.focus, focus.ring, focus.width, focus.offset], [true, 'solid', '2px', '-2px']);
      });
      await page.keyboard.press('Enter');
      const library = page.getByRole('region', { name: 'Site Library' });
      const selected = library.getByRole('button', { pressed: true });
      const other = library.getByRole('button', { pressed: false }).first();
      await selected.waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      for (const [label, control] of [['sites-row', other], ['selected-row', selected], ['settings-tab', page.getByRole('button', { name: 'Settings', exact: true })]]) {
        await page.mouse.move(300, 5);
        await control.scrollIntoViewIfNeeded();
        await control.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
        const rest = await snapshot(control);
        await capture(`${label}-rest`);
        await control.hover();
        await control.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
        const hover = await snapshot(control);
        if (name === 'forced' && label === 'sites-row') {
          const mark = await control.locator('.site-mark').evaluate((element) => getComputedStyle(element).color);
          check(`${name}: hovered site mark remains readable`, () => assert.equal(mark, hover.ink));
        }
        await capture(`${label}-hover`);
        await page.mouse.down();
        await control.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
        const press = await snapshot(control);
        await capture(`${label}-press`);
        await page.mouse.move(300, 5);
        await page.mouse.up(); // Do not activate or change selection.
        check(`${name}: ${label} moves one pixel independently while held`, () => {
          assert.equal(press.y - hover.y, 1);
          assert.equal(hover.y, rest.y);
        });
        if (control === selected) {
          check(`${name}: selected Sites row keeps solid bold fill with no side edge`, () => {
            assert.notEqual(rest.fill, 'rgba(0, 0, 0, 0)');
            for (const state of [rest, hover, press]) {
              assert.deepEqual([state.fill, state.weight, state.shadow, state.edge], [rest.fill, '700', 'none', '0px']);
            }
          });
        } else {
          check(`${name}: ${label} visually reverses on hover`, () => {
            assert.notEqual(hover.fill, rest.fill);
            assert.notEqual(hover.ink, rest.ink);
          });
        }
      }
      // Pointer activation can change focus. Reload before measuring keyboard-only traversal.
      await page.reload();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const settings = page.getByRole('button', { name: 'Browser settings', exact: true });
      for (let index = 0; index < 30; index++) {
        await page.keyboard.press('Tab');
        if ((await snapshot(settings)).focus) break;
        if ((await snapshot(library.getByRole('button', { pressed: true }))).focus) await capture('selected-row-keyboard');
      }
      const ring = await snapshot(settings);
      check(`${name}: Browser settings has immediate outward keyboard focus`, () => {
        assert.deepEqual([ring.focus, ring.ring, ring.width, ring.offset], [true, 'solid', '2px', '3px']);
      });
      await capture('browser-settings-keyboard');
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      check(`${name}: no horizontal page overflow`, () => assert.equal(width, page.viewportSize().width));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
assert.equal(failures.length, 0, failures.join('\n'));
console.log('Desktop tactile checks passed in all five browser configurations.');
