import { afterEach, expect, test, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { startGoogleSearch } from '../../apps/extension/src/sites/google-search';
import html from './fixtures/google-search.html?raw';

const origin = 'https://www.google.com';
const route = '/search?q=example';
const marker = 'data-focus-feed-hidden';
afterEach(() => vi.unstubAllGlobals());

function fixture(url = origin + route, signedOut = false) {
  const { window } = new JSDOM(html, { url });
  vi.stubGlobal('MutationObserver', window.MutationObserver);
  const doc = window.document;
  if (signedOut) {
    const template = doc.querySelector<HTMLTemplateElement>('#signed-out-overview')!;
    doc.querySelector('#Odp5De')!.replaceWith(template.content.cloneNode(true));
  }
  const marked = () => Array.from(doc.querySelectorAll(`[${marker}]`), node => node.id);
  return { window, doc, marked };
}

const layouts = [['signed in', false, '#B2Jtyd'], ['signed out', true, '#m-x-content']] as const;
test.each(layouts)('%s: hides only the overview when its heading arrives, and restores on filter, replacement and disable', async (_, signedOut, content) => {
  const { window, doc, marked } = fixture(origin + route, signedOut);
  const boundary = doc.querySelector('#Odp5De')!;
  const heading = boundary.querySelector('[role=heading]')!;
  heading.remove();
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual([]);
  boundary.querySelector(content)!.append(heading);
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
  replacement.removeAttribute(marker);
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

test.each([
  ['wrong origin', 'http://www.google.com' + route],
  ['alias', 'https://google.com' + route],
  ['dedicated route', origin + '/aimode?q=example'],
  ['Web', origin + route + '&udm=14'],
  ['Images', origin + route + '&udm=2'],
  ['AI Mode', origin + route + '&udm=50'],
])('signed out: preserves %s', (_, url) => {
  const { window, doc, marked } = fixture(url, true);
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual([]);
  stop(); window.close();
});

test.each([
  'missing template marker', 'wrong jsname', 'missing content', 'misplaced content',
  'misplaced heading', 'duplicate content', 'duplicate root', 'duplicate heading',
  'nonexact heading', 'partial legacy chain', 'protected descendant', 'protected ancestor',
])('signed out: fails open for %s', variant => {
  const { window, doc, marked } = fixture(origin + route, true);
  const boundary = doc.querySelector('#Odp5De')!;
  const root = doc.querySelector('#eKIzJc')!;
  const content = doc.querySelector('#m-x-content')!;
  const heading = content.querySelector('[role=heading]')!;
  if (variant === 'missing template marker') root.removeAttribute('data-lf-template-root');
  if (variant === 'wrong jsname') root.setAttribute('jsname', 'other');
  if (variant === 'missing content') content.removeAttribute('id');
  if (variant === 'misplaced content') boundary.append(content);
  if (variant === 'misplaced heading') root.append(heading);
  if (variant === 'duplicate content') root.append(content.cloneNode());
  if (variant === 'duplicate root') doc.body.append(root.cloneNode());
  if (variant === 'duplicate heading') root.append(heading.cloneNode(true));
  if (variant === 'nonexact heading') heading.textContent = 'Article quoting AI Overview';
  if (variant === 'partial legacy chain') root.insertAdjacentHTML('beforeend', '<div id="B2Jtyd"></div>');
  if (variant === 'protected descendant') boundary.append(doc.querySelector('#center_col')!);
  if (variant === 'protected ancestor') doc.querySelector('#rhs')!.append(boundary);
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual([]);
  stop(); window.close();
});

test('signed out: restores and rehides when the template marker changes', async () => {
  const { window, doc, marked } = fixture(origin + route, true);
  const stop = startGoogleSearch(doc);
  expect(marked()).toEqual(['Odp5De']);
  const root = doc.querySelector('#eKIzJc')!;
  root.removeAttribute('data-lf-template-root');
  await Promise.resolve();
  expect(marked()).toEqual([]);
  root.setAttribute('data-lf-template-root', '');
  await Promise.resolve();
  expect(marked()).toEqual(['Odp5De']);
  stop(); window.close();
});
