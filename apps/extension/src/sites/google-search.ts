import { watchFeed } from './feed';

export const googleSearchOrigin = 'https://www.google.com';
const chain = ['Odp5De', 'eKIzJc', 'dEwkXc', 'B2Jtyd'];

export function startGoogleSearch(doc: Document) {
  return watchFeed(doc, ['id', 'role', 'data-async-type', 'aria-label', 'aria-labelledby', 'name'], next => {
    if (doc.location?.origin !== googleSearchOrigin || doc.location.pathname !== '/search') return;
    const params = new URLSearchParams(doc.location.search);
    if (!params.get('q') || params.has('udm') || params.has('tbm')) return;
    // The approved desktop All-results capture is the only qualified layout.
    let boundary: Element | undefined;
    let parent: Element | undefined;
    for (const id of chain) {
      const matches = doc.querySelectorAll(`#${id}`);
      if (matches.length !== 1 || (parent && !parent.contains(matches[0]))) return;
      parent = matches[0];
      boundary ??= parent;
    }
    if (!boundary || !parent?.matches('[data-async-type="folsrch"]') ||
        boundary.closest('#center_col, #rso, #rhs, nav, [role="navigation"]') ||
        boundary.querySelector('#center_col, #rso, #rhs, input[name="q"], nav, [role="navigation"]')) return;
    const headings = parent.querySelectorAll('div[role="heading"]');
    if (Array.from(headings).filter(node => !node.hasAttribute('aria-labelledby') &&
        (node.getAttribute('aria-label') ?? node.textContent).trim() === 'AI Overview').length === 1) next.add(boundary);
  });
}
