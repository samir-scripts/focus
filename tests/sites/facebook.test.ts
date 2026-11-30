import { afterEach, expect, test } from 'vitest';
import { startFacebookReels, startFacebookShelfFilter, trackFacebookDiscovery } from '../../apps/extension/src/sites/facebook';

const hidden = 'data-focus-feed-hidden';
const shelf = '<div id="outer"><div id="shelf"><div><h3>Reels</h3></div><a href="/reel/123/">First</a><a href="/reel/456/">Second</a></div><article id="friend">Friend post</article></div>';
let stop: (() => void) | undefined;
afterEach(() => { stop?.(); stop = undefined; document.body.replaceChildren(); });

test('hides only the bounded late-mounted Facebook Home shelf and restores it on exit and disable', async () => {
  const doc = document.implementation.createHTMLDocument();
  const url = new URL('https://www.facebook.com/');
  doc.body.innerHTML = '<main role="main"><h3>Feed posts</h3><h3>Create a post</h3><article id="quote"><h3>Reels</h3><a href="/reel/333/">Shared reel</a></article><div id="foreign"><h3>Reels</h3><a href="https://example.org/reel/555/">External</a></div></main>';
  stop = startFacebookShelfFilter(doc, () => url);
  doc.querySelector('main')!.insertAdjacentHTML('beforeend', shelf);
  await Promise.resolve();
  const marked = () => [...doc.querySelectorAll(`[${hidden}]`)].map(node => node.id);
  expect(marked()).toEqual(['shelf']);
  url.pathname = '/reel/123/';
  doc.dispatchEvent(new Event('focus-route-change'));
  expect(marked()).toEqual([]);
  url.pathname = '/';
  doc.dispatchEvent(new Event('focus-route-change'));
  expect(marked()).toEqual(['shelf']);
  stop();
  expect(marked()).toEqual([]);
});

test('hides only owned Home Reels shortcuts, including the late nested-name variant', async () => {
  const url = new URL('https://www.facebook.com/');
  document.body.innerHTML = `<nav><ul>
    <li><a id="labeled" role="link" aria-label="Reels" href="/reel/">Reels</a></li>
    <li><a role="link" title="Reels" href="/reel/">Videos</a></li>
    <li><a role="link" href="/reel/"><span>More Reels</span></a></li>
    <li><a role="link" href="/reel/"><span hidden>Reels</span></a></li>
    <li><a role="link" href="https://example.org/reel/"><span>Reels</span></a></li>
    <li><a role="link" href="/reel/123/"><span>Reels</span></a></li>
    <li><a role="link" aria-label="Videos" href="/reel/"><span>Reels</span></a></li>
    </ul></nav><article><ul><li><a role="link" href="/reel/"><span>Reels</span></a></li></ul></article>
    <a role="link" href="/reel/"><span>Reels</span></a>`;
  stop = startFacebookReels(document, 'hideDiscovery', { isDiscovery: () => false }, () => url);
  document.querySelector('nav ul')!.insertAdjacentHTML('beforeend',
    '<li><a id="nested" role="link" href="https://www.facebook.com/reel/?s=tab"><span>Reels</span></a></li>');
  await Promise.resolve();
  const marked = () => [...document.querySelectorAll(`[${hidden}]`)].map(node => node.id);
  expect(marked().sort()).toEqual(['labeled', 'nested']);
  url.pathname = '/watch/';
  document.dispatchEvent(new Event('focus-route-change'));
  expect(marked()).toEqual([]);
  url.pathname = '/';
  document.dispatchEvent(new Event('focus-route-change'));
  expect(marked().sort()).toEqual(['labeled', 'nested']);
  stop();
  expect(marked()).toEqual([]);
});

test('canonicalization keeps discovery provenance but Back and direct loads do not', () => {
  const doc = document.implementation.createHTMLDocument();
  let url = new URL('https://www.facebook.com/reel/123/');
  const tracker = trackFacebookDiscovery(doc, () => url);
  const route = (path: string, back = false) => {
    url = new URL(path, url);
    if (back) tracker.reset();
    doc.dispatchEvent(new Event('focus-route-change'));
  };
  expect(tracker.isDiscovery()).toBe(false);
  route('/reel/');
  route('/reel/123/');
  expect(tracker.isDiscovery()).toBe(true);
  route('/reel/456/');
  expect(tracker.isDiscovery()).toBe(true);
  doc.body.innerHTML = '<a href="/reel/789/">Open an individual reel</a>';
  doc.querySelector('a')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  route('/reel/789/');
  expect(tracker.isDiscovery()).toBe(false);
  route('/reel/');
  route('/reel/123/');
  route('/reel/456/', true);
  expect(tracker.isDiscovery()).toBe(false);
  tracker.stop();
});

test('direct viewer retains playback and carousel controls in Hide discovery, then blocks only confirmed reel media', () => {
  const url = new URL('https://www.facebook.com/reel/123/');
  document.body.innerHTML = `<div role="main"><div id="viewer" style="scroll-snap-type:y mandatory">
    <div data-index="0" data-video-id="123" data-video-length="8"><video></video><button aria-label="Next items">Carousel</button></div>
    <div data-index="1" data-video-id="456" data-video-length="8"><video></video></div></div>
    <button role="button" aria-label="Next Card">Advance</button><button role="button" aria-label="Previous Card">Previous</button>
    </div><a aria-label="Close viewer and return to feed" href="/">Close</a>
    <div id="comments" style="overflow-y:auto"><div contenteditable role="textbox" aria-label="Write a comment…"></div></div>
    <div id="unowned" style="overflow-y:auto"><div contenteditable role="textbox" aria-label="Message"></div></div><video id="unrelated"></video>`;
  const viewer = document.querySelector<HTMLElement>('#viewer')!;
  Object.defineProperties(viewer, { clientHeight: { value: 100 }, scrollHeight: { value: 200 } });
  const video = viewer.querySelector('video')!;
  viewer.getBoundingClientRect = video.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  const comments = document.querySelector<HTMLElement>('#comments')!;
  const editor = comments.querySelector('[role="textbox"]')!;
  const unowned = document.querySelector<HTMLElement>('#unowned')!;
  for (const element of [comments, unowned]) {
    Object.defineProperties(element, { clientHeight: { value: 50 }, scrollHeight: { value: 150 } });
    element.getBoundingClientRect = () => new DOMRect(110, 0, 100, 50);
  }
  editor.getBoundingClientRect = comments.getBoundingClientRect;
  for (const button of document.querySelectorAll('[role="button"]')) button.getBoundingClientRect = viewer.getBoundingClientRect;
  const advance = document.querySelector('[aria-label="Next Card"]')!;
  const carousel = document.querySelector('[aria-label="Next items"]')!;
  const activate = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  stop = startFacebookReels(document, 'hideDiscovery', { isDiscovery: () => false }, () => url);
  expect(video.muted).toBe(false);
  expect(activate(advance)).toBe(false);
  expect(activate(carousel)).toBe(true);
  const wheel = (element: HTMLElement) => element.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 20 }));
  comments.scrollTop = 20;
  expect(wheel(comments)).toBe(true);
  comments.scrollTop = 100;
  expect(wheel(comments)).toBe(false);
  expect(wheel(unowned)).toBe(true);
  expect(editor.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowDown' }))).toBe(true);
  expect(activate(document.querySelector('#comments [role="textbox"]')!)).toBe(true);
  stop();
  stop = startFacebookReels(document, 'blockAllReels', { isDiscovery: () => false }, () => url);
  expect(video.muted).toBe(true);
  expect(document.querySelector<HTMLVideoElement>('#unrelated')!.muted).toBe(false);
  expect(document.querySelector('[role="status"]')?.textContent).toContain('Block all Reels');
  const back = document.querySelector<HTMLAnchorElement>('.focus-facebook-reels-notice a');
  expect(back?.textContent).toBe('Back to Facebook Home');
  expect(back?.href).toBe('https://www.facebook.com/');
  url.pathname = '/';
  document.dispatchEvent(new Event('focus-route-change'));
  expect(video.muted).toBe(false);
  expect(activate(advance)).toBe(true);
  expect(document.querySelector('[role="status"]')).toBeNull();
});
