// Run against the desktop Vite server with a fresh Chromium context.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, reducedMotion: 'no-preference' });
  await page.goto(process.env.FOCUS_DEV_URL ?? 'http://127.0.0.1:15182/');
  for (const width of [960, 635]) {
    await page.setViewportSize({ width, height: 640 });
    for (const route of ['Home', 'Sites', 'Statistics']) {
      const control = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: route, exact: true });
      await control.click();
      assert.equal(await control.getAttribute('aria-current'), 'page');
      const selectors = route === 'Sites' ? ['header.toolbar', 'main', '.library'] : ['header.toolbar', 'main'];
      for (const selector of selectors) {
        const paint = await page.locator(selector).evaluate(surface => {
          const css = getComputedStyle(surface);
          return {
            color: css.backgroundColor,
            image: css.backgroundImage,
            stock: surface.getAnimations({ subtree: true }).map(animation => animation.animationName)
              .filter(name => /grain-static|drift-toner|toner-density/.test(name ?? '')),
          };
        });
        const state = `${route} at ${width}px: ${selector}`;
        assert.match(paint.color, /^rgb\(/, `${state} is opaque`);
        assert.equal(paint.image, 'none', `${state} has no background image`);
        assert.deepEqual(paint.stock, [], `${state} has no animated background stock`);
      }
    }
  }
  console.log('Opaque toolbar, canvas and Sites rail without animated stock on Home, Sites and Statistics at 960px and 635px.');
} finally {
  await browser.close();
}
