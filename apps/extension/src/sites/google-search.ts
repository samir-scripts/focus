import { watchFeed } from './feed';

export const googleSearchOrigin = 'https://www.google.com';
const protectedContainers = '#center_col, #rso, #rhs, nav, [role="navigation"]';

function unique(doc: Document, selector: string) {
  const matches = doc.querySelectorAll(selector);
  return matches.length === 1 ? matches[0] : undefined;
}

export function startGoogleSearch(doc: Document) {
  return watchFeed(doc, ['id', 'role', 'data-async-type', 'jsname', 'data-lf-template-root', 'aria-label', 'aria-labelledby', 'name'], next => {
    if (doc.location?.origin !== googleSearchOrigin || doc.location.pathname !== '/search') return;
    const params = new URLSearchParams(doc.location.search);
    if (!params.get('q') || params.has('udm') || params.has('tbm')) return;
    const boundary = unique(doc, '#Odp5De');
    const root = unique(doc, '#eKIzJc');
    if (!boundary || !root || !boundary.contains(root) ||
        boundary.closest(protectedContainers) || boundary.querySelector(`${protectedContainers}, input[name="q"]`)) return;

    const legacy = doc.querySelectorAll('#dEwkXc, #B2Jtyd');
    if (legacy.length) {
      const wrapper = unique(doc, '#dEwkXc');
      const content = unique(doc, '#B2Jtyd');
      if (wrapper && content?.matches('[data-async-type="folsrch"]') &&
          root.contains(wrapper) && wrapper.contains(content) && overviewHeading(content)) next.add(boundary);
      return;
    }

    // Signed-out desktop results use a template root rather than the async wrapper.
    const content = unique(doc, '#m-x-content');
    if (root.matches('[jsname="ZLxsqf"][data-lf-template-root]') && content &&
        root.contains(content) && content.contains(overviewHeading(root))) next.add(boundary);
  });
}

function overviewHeading(scope: Element) {
  let heading: Element | null = null;
  for (const node of scope.querySelectorAll('div[role="heading"]')) {
    if (node.hasAttribute('aria-labelledby') ||
        (node.getAttribute('aria-label') ?? node.textContent).trim() !== 'AI Overview') continue;
    if (heading) return null;
    heading = node;
  }
  return heading;
}
