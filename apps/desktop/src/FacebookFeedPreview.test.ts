import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { expect, test } from 'vitest';
import FacebookFeedPreview from './FacebookFeedPreview.svelte';

test('Home shelf mode changes only With rules and leaves adjacent samples intact', async () => {
  const { rerender } = render(FacebookFeedPreview, { reelsMode: 'off', grayscale: false });
  const before = within(screen.getByRole('region', { name: 'Before', hidden: true }));
  const after = within(screen.getByRole('region', { name: 'With rules', hidden: true }));
  expect(after.getByText('Reels shelf')).toBeTruthy();

  await rerender({ reelsMode: 'hideHomeShelves', grayscale: true });
  expect(before.getByText('Reels shelf')).toBeTruthy();
  expect(after.queryByText('Reels shelf')).toBeNull();
  for (const text of ['Create story', 'What’s on your mind?', 'Mari Chen', 'Neighborhood Garden', 'Small Plot Journal', 'Reels shortcut']) {
    expect(before.getByText(text)).toBeTruthy();
    expect(after.getByText(text)).toBeTruthy();
  }
  expect(getComputedStyle(before.getByRole('group', { name: 'Facebook Home sample', hidden: true })).filter).not.toBe('grayscale(1)');
  expect(getComputedStyle(after.getByRole('group', { name: 'Facebook Home sample', hidden: true })).filter).toBe('grayscale(1)');

  await rerender({ reelsMode: 'off', grayscale: false });
  expect(after.getByText('Reels shelf')).toBeTruthy();
});

test('applying the rule selects With rules without locking manual comparison', async () => {
  const { rerender } = render(FacebookFeedPreview, { reelsMode: 'off', grayscale: false });
  const before = screen.getByRole('button', { name: 'Before', pressed: true });
  const after = screen.getByRole('button', { name: 'With rules', pressed: false });
  before.focus();

  await rerender({ reelsMode: 'hideDiscovery', grayscale: false });
  expect(screen.getByRole('button', { name: 'With rules', pressed: true })).toBe(after);
  expect(document.activeElement).toBe(before);

  await fireEvent.click(before, { detail: 0 });
  expect(screen.getByRole('region', { name: 'Before' }).textContent).toContain('Reels shelf');
  await rerender({ reelsMode: 'hideDiscovery', grayscale: true });
  expect(screen.getByRole('button', { name: 'Before', pressed: true })).toBe(before);

  await fireEvent.click(after, { detail: 0 });
  expect(screen.getByRole('button', { name: 'With rules', pressed: true })).toBe(after);
  expect(screen.getByRole('region', { name: 'With rules' }).textContent).not.toContain('Reels shelf');
});

test('Hide discovery preserves a shared player while Block all keeps the message and provides Back', async () => {
  const { rerender } = render(FacebookFeedPreview, { reelsMode: 'hideDiscovery', grayscale: false });
  await fireEvent.click(screen.getByRole('button', { name: 'Reels discovery' }));
  const after = within(screen.getByRole('region', { name: 'With rules' }));
  expect(after.getByText('Reels discovery feed hidden.')).toBeTruthy();
  await fireEvent.click(screen.getByRole('button', { name: 'Reel from a friend' }));
  expect(after.getByLabelText('River crossing sample')).toBeTruthy();
  expect(after.getByText('Comments')).toBeTruthy();
  expect(after.queryByText('More Reels')).toBeNull();
  await rerender({ reelsMode: 'blockAllReels', grayscale: false });
  expect(after.queryByLabelText('River crossing sample')).toBeNull();
  expect(after.getByText('Mari Chen · Shared message')).toBeTruthy();
  await fireEvent.click(after.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { name: 'Home', pressed: true })).toBeTruthy();
});
