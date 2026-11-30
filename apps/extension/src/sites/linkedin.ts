import { watchFeed } from './feed';

export const linkedInNewsOrigin = 'https://www.linkedin.com';
const home = '/feed/foryou/';
const heading = 'LinkedIn News';

export function startLinkedInNews(doc: Document) {
  return watchFeed(doc, ['aria-label', 'componentkey', 'data-display-contents', 'href'], next => {
    if (doc.location?.origin !== linkedInNewsOrigin || doc.location.pathname !== home) return;
    const asides = doc.querySelectorAll('aside[aria-label="Aside"]');
    if (asides.length !== 1) return;
    let title: Element | undefined;
    for (const paragraph of asides[0].querySelectorAll('p')) {
      if (paragraph.textContent.trim() !== heading) continue;
      if (title) return;
      title = paragraph;
    }
    const row = title?.parentElement;
    const component = row?.parentElement;
    if (!row?.querySelector(':scope > button') || !component?.matches('div[componentkey]') ||
      !component.parentElement?.matches('div[data-display-contents]') ||
      component.querySelector('[componentkey="feedRightNavGamesComponentRef"]')) return;
    let story = false;
    let rundown = false;
    for (const link of component.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const url = URL.parse(link.getAttribute('href')!, doc.URL);
      if (url?.origin !== linkedInNewsOrigin) continue;
      if (url.pathname.startsWith('/games/')) return;
      story ||= url.pathname.startsWith('/news/story/') && url.pathname.length > '/news/story/'.length;
      rundown ||= url.pathname.startsWith('/news/daily-rundown/') && url.pathname.length > '/news/daily-rundown/'.length;
    }
    // Only the inner component is structurally identifiable; the outer card has no stable boundary.
    if (story && rundown) next.add(component);
  });
}
