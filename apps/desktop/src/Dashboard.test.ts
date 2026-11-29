import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, it } from 'vitest';
import App from './App.svelte';

const key = 'focus.dashboardLayout';
const button = (name: string) => screen.getByRole('button', { name });
const edit = () => fireEvent.click(button('Edit dashboard'));
const order = () => screen.getAllByRole('checkbox').map(input => input.closest('label')?.textContent?.trim());
const checkbox = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });

afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', location.pathname);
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
  expect(document.activeElement).toBe(button('Move Screen Time down'));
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
