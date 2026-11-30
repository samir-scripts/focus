import { afterEach, expect, test, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { startGoogleSearch } from '../../apps/extension/src/sites/google-search';
import html from './fixtures/google-search.html?raw';

const origin = 'https://www.google.com';
const route = '/search?q=example';
const marker = 'data-focus-feed-hidden';
afterEach(() => vi.unstubAllGlobals());

function fixture(url = origin + route) {
  const { window } = new JSDOM(html, { url });
  vi.stubGlobal('MutationObserver', window.MutationObserver);
  const doc = window.document;
  const marked = () => Array.from(doc.querySelectorAll(`[${marker}]`), node => node.id);
  return { window, doc, marked };
}

test('hides only the overview when its heading arrives, and restores on filter, replacement and disable', async () => {
  const { window, doc, marked } = fixture();
  const boundary = doc.querySelector('#Odp5De')!;
  const heading = boundary.querySelector('[role=heading]')!;
  heading.remove();
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual([]);
  boundary.querySelector('#B2Jtyd')!.append(heading);
  await Promise.resolve();
  expect(marked()).toEqual(['Odp5De']);
  window.history.pushState({}, '', `${route}&udm=2`);
  doc.dispatchEvent(new window.Event('focus-route-change'));
  expect(marked()).toEqual([]);
  const back = Promise.withResolvers<void>();
  window.addEventListener('popstate', () => back.resolve(), { once: true });
  window.history.back(); await back.promise;
  expect(marked()).toEqual(['Odp5De']);
  const replacement = boundary.cloneNode(true) as Element;
  boundary.replaceWith(replacement);
  await Promise.resolve();
  expect(boundary.hasAttribute(marker)).toBe(false);
  expect(marked()).toEqual(['Odp5De']);
  stop(); expect(marked()).toEqual([]);
  window.close();
});

test.each(['&udm=14', '&udm=2', '&udm=50', '&tbm=isch'])('preserves explicit filters: %s', filter => {
  const { window, doc, marked } = fixture(origin + route + filter);
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual([]);
  stop(); window.close();
});

test.each(['missing', 'quoted', 'protected descendant', 'duplicate marker', 'duplicate heading'])('fails open for %s', variant => {
  const { window, doc, marked } = fixture();
  const boundary = doc.querySelector('#Odp5De')!;
  const heading = boundary.querySelector('[role=heading]')!;
  if (variant === 'missing') boundary.remove();
  if (variant === 'quoted') heading.textContent = 'Article quoting AI Overview';
  if (variant === 'protected descendant') boundary.append(doc.querySelector('#center_col')!);
  if (variant === 'duplicate marker') doc.body.append(boundary.cloneNode(true));
  if (variant === 'duplicate heading') heading.after(heading.cloneNode(true));
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual([]);
  stop(); window.close();
});
