import { afterEach, expect, test, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { startLinkedInNews } from '../../apps/extension/src/sites/linkedin';

const news = `<div class="card"><div><div data-display-contents><div componentkey="f03676e0-7e46-49ad-aacd-751d73ced693" class="news">
  <div><p>LinkedIn News</p><button aria-label="Information"></button></div>
  <a href="/news/story/example/">Story</a><a href="/news/daily-rundown/example/">Show all news</a>
</div></div></div></div>`;
const origin = 'https://www.linkedin.com';
const home = '/feed/foryou/';
afterEach(() => vi.unstubAllGlobals());
const marker = 'data-focus-feed-hidden';
function fixture(url = origin + home, card = news) {
  const window = new JSDOM(`<main><p>LinkedIn News</p><article>Connection post</article></main>
    <aside aria-label="Aside"><div class="right">${card}<div componentkey="feedRightNavGamesComponentRef">
    <a href="/games/example/">Puzzle</a></div></div><div class="ad">Advertisement</div><footer>Footer</footer></aside>`, { url }).window;
  vi.stubGlobal('MutationObserver', window.MutationObserver);
  const doc = window.document;
  return { window, doc, marked: () => Array.from(doc.querySelectorAll(`[${marker}]`), node => node.className) };
}

test('hides only the confirmed News component; restores on route change, replacement and disable', async () => {
  const { window, doc, marked } = fixture();
  expect(marked()).toEqual([]);
  const stop = startLinkedInNews(doc);
  expect(marked()).toEqual(['news']);
  window.history.pushState({}, '', '/jobs/');
  doc.dispatchEvent(new window.Event('focus-route-change'));
  expect(marked()).toEqual([]);
  const back = Promise.withResolvers<void>();
  window.addEventListener('popstate', () => back.resolve(), { once: true });
  window.history.back(); await back.promise;
  expect(marked()).toEqual(['news']);
  const old = doc.querySelector('.card')!;
  old.remove(); await Promise.resolve();
  expect(old.querySelector(`[${marker}]`)).toBeNull();
  doc.querySelector('.right')!.insertAdjacentHTML('afterbegin', news); await Promise.resolve();
  expect(marked()).toEqual(['news']);
  stop(); expect(marked()).toEqual([]);
  window.close();
});

test.each([
  ['ambiguous titles', origin + home, news + '<p>LinkedIn News</p>'],
  ['quoted title', origin + home, news.replace('>LinkedIn News<', '>Read LinkedIn News today<')],
  ['other story origin', origin + home, news.replace('href="/news/story/', 'href="https://other.example/news/story/')],
  ['other rundown origin', origin + home, news.replace('href="/news/daily-rundown/', 'href="https://other.example/news/daily-rundown/')],
  ['non-www', 'https://linkedin.com' + home, news],
  ['http', 'http://www.linkedin.com' + home, news],
  ['other feed route', origin + '/feed/', news],
  ['misplaced title', origin + home, news.replace(' aria-label="Information"', '').replace('<p>LinkedIn News</p>', '<span>LinkedIn News</span>')],
])('leaves %s alone', (_, url, card) => {
  const { doc, marked, window } = fixture(url, card);
  const stop = startLinkedInNews(doc);
  expect(marked()).toEqual([]);
  stop(); window.close();
});
