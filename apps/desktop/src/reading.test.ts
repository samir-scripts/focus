import { expect, it } from 'vitest';
import { parsePreview, webUrl } from './reading';

import partial from './test-fixtures/glance/partial.html?raw';
import empty from './test-fixtures/glance/empty.html?raw';
import offline from './test-fixtures/glance/offline.html?raw';

it('reads actual pinned Glance RSS/Atom results, retaining successes during partial failure', () => {
  const preview = parsePreview(partial);
  expect(preview.state).toBe('partial');
  expect(preview.items).toEqual([
    { title: 'Newest & literal <script>', source: 'Renamed fixture', url: 'https://example.com/new', mark: 'neutral' },
    { title: 'Atom story', source: 'Atom fixture', url: 'https://example.com/atom', mark: 'neutral' },
    { title: 'Old story', source: 'Renamed fixture', url: 'https://example.com/old', mark: 'neutral' },
  ]);
});

it('requires matching allowlisted article and publisher origins, not the feed label', () => {
  const nasa = 'https://www.nasa.gov';
  for (const [article, publisher, mark] of [
    [nasa, nasa, 'nasa'],
    ['https://science.nasa.gov', nasa, 'nasa'],
    ['https://science.nasa.gov.example.org', nasa, 'neutral'],
    [nasa, 'https://example.org', 'neutral'],
    ['https://www.nasa.gov.example.org', nasa, 'neutral'],
    [nasa, 'https://www.nasa.gov@example.org', 'neutral'],
    [nasa, 'https://www.nasa.gov:8443', 'neutral'],
    [nasa, 'not a URL', 'neutral'],
  ]) {
    const html = partial.replace('https://example.com/new', `${article}/new`)
      .replace('href="https://example.com"', `href="${publisher}"`)
      .replace('Renamed fixture', '&lt;b&gt;NASA&lt;/b&gt;');
    expect(parsePreview(html).items[0]).toMatchObject({
      mark, source: '<b>NASA</b>', title: 'Newest & literal <script>',
    });
  }
});

it('distinguishes a valid empty feed and an unavailable feed', () => {
  expect(parsePreview(empty)).toEqual({ state: 'empty', items: [] });
  expect(parsePreview(offline)).toEqual({ state: 'offline', items: [] });
});

it('accepts HTTP(S) article links and rejects credentials and pseudo URLs', () => {
  expect(webUrl('https://example.com/a?q=1#article')).toBe('https://example.com/a?q=1#article');
  for (const url of ['javascript:alert(1)', 'file:///tmp/file', 'https://name@example.com/', '/relative']) {
    expect(webUrl(url)).toBeNull();
  }
});
