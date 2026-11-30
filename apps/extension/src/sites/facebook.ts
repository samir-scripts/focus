import { watchFeed } from './feed';
import type { FacebookReelsMode } from './facebook-policy';
import { startNavigationLock } from './short-video-navigation';

const origin = 'https://www.facebook.com';
const discoveryPath = /^\/reel\/?$/;
const reelPath = /^\/reel\/\d+\/?$/;
const heading = 'h1,h2,h3,h4,h5,h6,[role="heading"]';
const article = 'article,[role="article"]';

export function startFacebookShelfFilter(doc: Document, currentUrl = () => new URL(doc.URL)) {
  return watchFeed(doc, ['href', 'role'], marked => {
    const url = currentUrl();
    if (url.origin !== origin || url.pathname !== '/') return;
    for (const title of doc.querySelectorAll('[role="main"] h3')) {
      if (title.textContent?.trim() !== 'Reels' || title.closest(article)) continue;
      const main = title.closest('[role="main"]')!;
      for (let node = title.parentElement; node && node !== main; node = node.parentElement) {
        if (node.querySelector(article) || node.querySelectorAll(heading).length !== 1) break;
        if (node.tagName !== 'DIV') continue;
        const ids = new Set<string>();
        for (const link of node.querySelectorAll('a[href]')) {
          const target = URL.parse(link.getAttribute('href')!, url);
          if (!target || target.origin !== origin || !reelPath.test(target.pathname)) continue;
          ids.add(target.pathname.replace(/\/$/, ''));
          if (ids.size > 1) break;
        }
        if (ids.size > 1) { marked.add(node); break; }
      }
    }
  });
}

const shortcut = 'li a[role="link"][href], [role="listitem"] a[role="link"][href]';
const record = 'div[data-index][data-video-id][data-video-length]';
const advance = `[role="button"]:is([aria-label="Next Card"],[aria-label="Previous Card"]):not(${record} *)`;
const hidden = '[hidden], [aria-hidden="true"], [inert]';
const commentEditor = '[contenteditable]:not([contenteditable="false"])[role="textbox"][aria-label="Write a comment…"]';

export function trackFacebookDiscovery(doc: Document, currentUrl = () => new URL(doc.URL)) {
  const win = doc.defaultView;
  const navigation = (win as (Window & { navigation?: EventTarget }) | null)?.navigation;
  let previous = currentUrl();
  let discovery = previous.origin === origin && discoveryPath.test(previous.pathname);
  let individualLink: { href: string; expires: number } | undefined;
  const clicked = (event: MouseEvent) => {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || ![null, '', '_self'].includes(link.getAttribute('target'))) return;
    const url = URL.parse(link.getAttribute('href')!, currentUrl());
    if (url?.origin === origin && reelPath.test(url.pathname)) {
      individualLink = { href: url.href, expires: Date.now() + 3000 };
    }
  };
  const observe = (url: URL) => {
    if (url.href === previous.href) return;
    const direct = individualLink?.href === url.href && individualLink.expires >= Date.now();
    discovery = url.origin === origin && (discoveryPath.test(url.pathname) ||
      (discovery && reelPath.test(url.pathname) && !direct));
    individualLink = undefined;
    previous = url;
  };
  const update = () => observe(currentUrl());
  const reset = () => {
    previous = currentUrl();
    discovery = previous.origin === origin && discoveryPath.test(previous.pathname);
    individualLink = undefined;
  };
  const changed = (event: Event) => {
    if ((event as Event & { navigationType?: string }).navigationType === 'traverse') reset();
    else update();
    doc.dispatchEvent(new Event('focus-route-change'));
  };
  const back = () => { reset(); doc.dispatchEvent(new Event('focus-route-change')); };
  const restored = (event: PageTransitionEvent) => { if (event.persisted) back(); };
  navigation?.addEventListener('currententrychange', changed);
  win?.addEventListener('popstate', back);
  win?.addEventListener('pageshow', restored);
  doc.addEventListener('click', clicked, true);
  doc.addEventListener('focus-route-change', update);
  return {
    isDiscovery: () => { update(); return discovery; },
    observeRoute(href?: string) {
      const url = !navigation && href ? URL.parse(href) : null;
      if (url?.origin === origin) observe(url);
    },
    reset,
    stop() {
      navigation?.removeEventListener('currententrychange', changed);
      win?.removeEventListener('popstate', back);
      win?.removeEventListener('pageshow', restored);
      doc.removeEventListener('click', clicked, true);
      doc.removeEventListener('focus-route-change', update);
    },
  };
}

function commentPane(doc: Document, controls: HTMLElement) {
  const win = doc.defaultView!;
  const editors = [...doc.querySelectorAll(commentEditor)].filter(editor => {
    const box = editor.getBoundingClientRect();
    return !controls.contains(editor) && !editor.closest(hidden) && box.width > 0 && box.height > 0 &&
      win.getComputedStyle(editor).visibility === 'visible';
  });
  if (editors.length !== 1) return;
  let pane: HTMLElement | undefined;
  for (let node = editors[0].parentElement; node && node !== doc.body && node !== doc.documentElement; node = node.parentElement) {
    if (node.contains(controls) || node.querySelector(record)) break;
    if (node.tagName !== 'DIV' || node.clientHeight <= 0 || node.scrollHeight <= node.clientHeight + 1 ||
      !/^(auto|scroll)$/.test(win.getComputedStyle(node).overflowY)) continue;
    const box = node.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) continue;
    if (pane) return;
    pane = node;
  }
  return pane;
}

function viewerAt(doc: Document, url: URL, pinned?: HTMLElement) {
  if (url.origin !== origin || (!reelPath.test(url.pathname) && !discoveryPath.test(url.pathname))) return;
  const id = url.pathname.split('/')[2];
  const win = doc.defaultView!;
  const result = new Map<HTMLElement, { scroller: HTMLElement; video: HTMLVideoElement; controls: HTMLElement; comments?: Element }>();
  for (const player of doc.querySelectorAll<HTMLElement>(record)) {
    if (id && player.dataset.videoId !== id || player.closest('[hidden], [aria-hidden="true"], [inert]')) continue;
    const video = player.querySelector('video');
    if (!video || video.closest('[hidden], [aria-hidden="true"], [inert]')) continue;
    for (let scroller = player.parentElement; scroller; scroller = scroller.parentElement) {
      const controls = scroller.parentElement;
      if (controls?.getAttribute('role') !== 'main') continue;
      if (scroller.tagName !== 'DIV') break;
      const names = new Set([...controls.querySelectorAll(advance)].filter(button => {
        const box = button.getBoundingClientRect();
        return !scroller!.contains(button) && !button.closest(hidden) && box.width > 0 && box.height > 0;
      }).map(button => button.getAttribute('aria-label')));
      if (names.size !== 2) break;
      if (scroller !== pinned && (!/^(y|block) mandatory$/.test(win.getComputedStyle(scroller).scrollSnapType) ||
        scroller.clientHeight <= 0 || scroller.scrollHeight <= scroller.clientHeight)) break;
      const box = video.getBoundingClientRect();
      const bounds = scroller.getBoundingClientRect();
      if (!box.width || !box.height || box.bottom <= bounds.top || box.top >= bounds.bottom) break;
      result.set(scroller, { scroller, video, controls });
      break;
    }
  }
  if (result.size !== 1) return;
  const viewer = result.values().next().value!;
  return { ...viewer, comments: commentPane(doc, viewer.controls) };
}

export function startFacebookReels(doc: Document, mode: Exclude<FacebookReelsMode, 'off'>,
  entry: { isDiscovery: () => boolean }, currentUrl = () => new URL(doc.URL)) {
  const stopShelf = startFacebookShelfFilter(doc, currentUrl);
  if (mode === 'hideHomeShelves') return stopShelf;
  const win = doc.defaultView!;
  const blocking = mode === 'blockAllReels';
  const stopShortcut = watchFeed(doc, ['href', 'role', 'aria-label', 'aria-labelledby', 'hidden', 'aria-hidden', 'inert', 'class', 'style'], marked => {
    const url = currentUrl();
    if (url.origin !== origin || url.pathname !== '/') return;
    for (const a of doc.querySelectorAll<HTMLAnchorElement>(shortcut)) {
      const target = URL.parse(a.getAttribute('href')!, url);
      if (target?.origin !== origin || target.pathname !== '/reel/' || a.closest(`${article}, ${hidden}`) ||
        a.hasAttribute('aria-labelledby')) continue;
      const label = a.getAttribute('aria-label');
      if (label !== null) {
        if (label === 'Reels') marked.add(a);
        continue;
      }
      if (a.textContent?.trim() !== 'Reels') continue;
      for (const span of a.querySelectorAll('span')) {
        if (span.childElementCount || span.textContent?.trim() !== 'Reels' || span.closest(hidden) ||
          win.getComputedStyle(span).visibility !== 'visible') continue;
        // Ignore the anchor's own display: our marker hides it after the first match.
        let node: Element | null = span;
        while (node && node !== a && win.getComputedStyle(node).display !== 'none') node = node.parentElement;
        if (node === a) { marked.add(a); break; }
      }
    }
  });
  let pinned: HTMLElement | undefined;
  const stopLock = startNavigationLock(doc, 'openedVideos', (_doc, prior) => {
    const viewer = viewerAt(doc, currentUrl(), prior);
    pinned = viewer?.scroller;
    return viewer ? { ...viewer, entry: 'opened', advance } : undefined;
  });
  let scroller: HTMLElement | undefined;
  let notice: HTMLElement | undefined;
  let message: Text | undefined;
  const muted = new Map<HTMLVideoElement, boolean>();
  const suppress = (video: HTMLVideoElement) => {
    if (!muted.has(video)) muted.set(video, video.muted);
    if (!video.muted) video.muted = true;
    if (!video.paused) video.pause();
  };
  const restore = (video: HTMLVideoElement, original: boolean) => {
    muted.delete(video);
    video.muted = original;
  };
  const update = () => {
    const viewer = viewerAt(doc, currentUrl(), pinned);
    const discovery = entry.isDiscovery();
    const next = viewer && (discovery || blocking) ? viewer.scroller : undefined;
    if (next !== scroller) {
      scroller?.removeAttribute('data-focus-facebook-reels');
      notice?.remove();
      notice = undefined;
      scroller = next;
    }
    if (scroller) {
      scroller.setAttribute('data-focus-facebook-reels', discovery ? 'discovery' : 'blocked');
      if (!notice?.isConnected) {
        notice = doc.createElement('p');
        notice.className = 'focus-facebook-reels-notice';
        const status = doc.createElement('span');
        status.setAttribute('role', 'status');
        message = doc.createTextNode('');
        status.append(message);
        const back = doc.createElement('a');
        back.href = `${origin}/`;
        back.textContent = 'Back to Facebook Home';
        notice.append(status, ' ', back);
        scroller.before(notice);
      }
      const text = discovery ? 'Reels discovery is hidden.'
        : 'Reel unavailable because Block all Reels is on.';
      if (message!.data !== text) message!.data = text;
    }
    const videos = new Set(scroller?.querySelectorAll<HTMLVideoElement>(`${record} video`));
    for (const [video, original] of muted) if (!videos.has(video)) restore(video, original);
    for (const video of videos) suppress(video);
  };
  const media = (event: Event) => {
    const video = event.target as HTMLVideoElement;
    if (video.localName === 'video' && video.closest(record) && scroller?.contains(video)) suppress(video);
  };
  const observer = new MutationObserver(update);
  observer.observe(doc, { subtree: true, childList: true,
    attributeFilter: ['class', 'hidden', 'inert', 'aria-hidden', 'aria-label', 'contenteditable', 'data-index', 'data-video-id', 'data-video-length'] });
  for (const event of ['play', 'playing', 'volumechange']) win.addEventListener(event, media, true);
  win.addEventListener('resize', update);
  win.addEventListener('loadedmetadata', update, true);
  doc.addEventListener('focus-route-change', update);
  update();
  return () => {
    observer.disconnect();
    for (const event of ['play', 'playing', 'volumechange']) win.removeEventListener(event, media, true);
    win.removeEventListener('resize', update);
    win.removeEventListener('loadedmetadata', update, true);
    doc.removeEventListener('focus-route-change', update);
    stopLock(); stopShortcut(); stopShelf();
    scroller?.removeAttribute('data-focus-facebook-reels');
    notice?.remove();
    for (const [video, original] of muted) restore(video, original);
  };
}
