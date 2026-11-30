import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { expect, test } from 'vitest';
import Fixture from '../linkedin-preview/Fixture.svelte';

test('the fixture rules are independent and reversible without changing Before', async () => {
  render(Fixture);
  const suggested = screen.getByRole('checkbox', { name: 'Hide suggested feed posts' });
  const news = screen.getByRole('checkbox', { name: 'Hide LinkedIn News' });
  const before = screen.getByRole('button', { name: 'Before', pressed: true });
  const after = screen.getByRole('button', { name: 'With rules', pressed: false });
  const assertFeed = (hasSuggested: boolean, hasNews: boolean) => {
    const feed = within(screen.getByRole('region', { name: 'LinkedIn Home sample' }));
    expect(Boolean(feed.queryByText('Fieldwork Studio'))).toBe(hasSuggested);
    expect(Boolean(feed.queryByText('LinkedIn News'))).toBe(hasNews);
    for (const text of ['Anika Shah', 'Start a post', 'Alex Morgan', 'About · Accessibility']) {
      expect(feed.getByText(text)).toBeTruthy();
    }
  };
  expect((suggested as HTMLInputElement).checked).toBe(false);
  expect((news as HTMLInputElement).checked).toBe(false);
  await fireEvent.click(after);
  assertFeed(true, true);
  await fireEvent.click(before);
  suggested.focus();
  await fireEvent.click(suggested);
  expect(document.activeElement).toBe(suggested);
  expect(after.getAttribute('aria-pressed')).toBe('true');
  assertFeed(false, true);
  await fireEvent.click(news);
  assertFeed(false, false);
  await fireEvent.click(before);
  assertFeed(true, true);
  await fireEvent.click(after);
  await fireEvent.click(suggested);
  assertFeed(true, false);
  await fireEvent.click(news);
  assertFeed(true, true);
});

test('grayscale only affects With rules and keeps the chosen comparison', async () => {
  render(Fixture);
  const grayscale = screen.getByRole('checkbox', { name: 'Grayscale' });
  expect((grayscale as HTMLInputElement).checked).toBe(false);
  await fireEvent.click(grayscale);
  const filter = () => getComputedStyle(screen.getByRole('region', { name: 'LinkedIn Home sample' })).filter;
  expect(screen.getByRole('button', { name: 'Before', pressed: true })).toBeTruthy();
  expect(filter()).not.toBe('grayscale(1)');
  await fireEvent.click(screen.getByRole('button', { name: 'With rules' }));
  expect(filter()).toBe('grayscale(1)');
  await fireEvent.click(grayscale);
  expect(filter()).not.toBe('grayscale(1)');
});
