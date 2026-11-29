import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { isTauri } from '@tauri-apps/api/core';
import App from './App.svelte';

vi.mock('@tauri-apps/api/core', async importOriginal => ({
  ...await importOriginal<object>(),
  isTauri: vi.fn(() => false),
  invoke: vi.fn(async () => false),
}));

const key = 'focus.dashboardLayout';
const button = (name: string) => screen.getByRole('button', { name });
const edit = () => fireEvent.click(button('Edit dashboard'));
const order = () => screen.getAllByRole('checkbox').map(input => input.closest('label')?.textContent?.trim());
const checkbox = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', location.pathname);
  vi.restoreAllMocks();
  vi.mocked(isTauri).mockReturnValue(false);
});

it.each([null, '{', '{}', '["obsolete"]'])('restores the default for %s', async saved => {
  if (saved !== null) localStorage.setItem(key, saved);
  render(App);
  await edit();
  expect(order()).toEqual(['Calendar', 'Sessions', 'Reading', 'Screen Time']);
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(3);
});

it('keeps intentional empty layouts and can recover them', async () => {
  localStorage.setItem(key, '[]');
  render(App);
  expect(screen.getByText(/Your dashboard is empty/)).toBeTruthy();
  await edit();
  await fireEvent.click(checkbox('Sessions'));
  await fireEvent.click(button('Save'));
  expect(document.activeElement).toBe(button('Edit dashboard'));
  expect(button('Open sessions')).toBeTruthy();
  expect(localStorage.getItem(key)).toBe('["Sessions"]');
});

it('deduplicates, isolates drafts, and saves order across relaunch', async () => {
  const saved = '["obsolete","Sessions","Sessions","Screen Time"]';
  localStorage.setItem(key, saved);
  render(App);
  await edit();
  expect(order()).toEqual(['Sessions', 'Screen Time', 'Calendar', 'Reading']);
  expect((button('Move Calendar up') as HTMLButtonElement).disabled).toBe(true);
  await fireEvent.click(checkbox('Sessions'));
  await fireEvent.click(checkbox('Sessions'));
  expect(order()).toEqual(['Screen Time', 'Sessions', 'Calendar', 'Reading']);
  expect(localStorage.getItem(key)).toBe(saved);
  await fireEvent.click(button('Cancel'));
  expect(document.activeElement).toBe(button('Edit dashboard'));
  await edit();
  const up = button('Move Screen Time up');
  up.focus();
  await fireEvent.click(up);
  expect(order()).toEqual(['Screen Time', 'Sessions', 'Calendar', 'Reading']);
  expect((up as HTMLButtonElement).disabled).toBe(true);
  expect(document.activeElement).toBe(checkbox('Screen Time'));
  await fireEvent.click(button('Save'));
  cleanup();
  render(App);
  expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent?.trim())).toEqual(['Screen Time', 'Sessions']);
});

it('returns to Home from its editor through Quick switch without saving', async () => {
  render(App);
  await edit();
  await fireEvent.click(checkbox('Sessions'));
  await fireEvent.click(button('Quick switch'));
  await fireEvent.click(screen.getByRole('menuitem', { name: 'Home' }));
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Home' }));
  expect(button('Open sessions')).toBeTruthy();
  expect(localStorage.getItem(key)).toBeNull();
});

it('opens enabled Reading from Quick switch even when hidden on Home', async () => {
  localStorage.setItem(key, '["Sessions"]');
  const open = vi.fn(async () => {});
  const save = vi.fn();
  render(App, { readingBridge: {
    settings: async () => ({ enabled: true, feeds: [], page: 'https://example.com' }),
    preview: vi.fn(), save, reset: vi.fn(), open, article: vi.fn(), onConfirmed: async () => () => {},
  } });
  await fireEvent.click(button('Quick switch'));
  await fireEvent.click(await screen.findByRole('menuitem', { name: 'Reading' }));
  expect(open).toHaveBeenCalledWith(false);
  expect(save).not.toHaveBeenCalled();
});

it('only offers Calendar in Quick switch while it is saved on Home', async () => {
  vi.mocked(isTauri).mockReturnValue(true);
  localStorage.setItem(key, '["Sessions"]');
  render(App, { browserBridge: null, startGrace: null, readingBridge: undefined });
  await fireEvent.click(button('Quick switch'));
  expect(screen.queryByRole('menuitem', { name: 'Calendar' })).toBeNull();
  await fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  await edit();
  await fireEvent.click(checkbox('Calendar'));
  await fireEvent.click(button('Save'));
  await fireEvent.click(button('Quick switch'));
  await fireEvent.click(screen.getByRole('menuitem', { name: 'Calendar' }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Calendar' })));
});

it('preserves the saved layout and draft when saving fails and can retry', async () => {
  localStorage.setItem(key, '["Sessions"]');
  render(App);
  await edit();
  await fireEvent.click(checkbox('Sessions'));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('Storage is full', 'QuotaExceededError');
  });
  await fireEvent.click(button('Save'));
  expect(screen.getByRole('alert').textContent).toMatch(/could not save/i);
  expect(checkbox('Sessions').checked).toBe(false);
  expect(localStorage.getItem(key)).toBe('["Sessions"]');
  await fireEvent.click(button('Save'));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(/Your dashboard is empty/)).toBeTruthy();
  expect(localStorage.getItem(key)).toBe('[]');
});
