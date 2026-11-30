/// <reference lib="es2024.promise" />

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import type { Accessibility, EntryPolicy } from '../../extension/src/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App.svelte';
import { nativeBrowserBridge, type BrowserState } from './browser';
import { mountTypewriter } from './typewriter/viewer';

vi.mock('./typewriter/viewer', () => ({ mountTypewriter: vi.fn() }));

const mountViewer = vi.mocked(mountTypewriter);
const artName = 'Blue typewriter floating over a pink disc';
const canvasName = 'Cobalt typewriter';

function prepareViewer() {
  const viewer = { destroy: vi.fn(), reset: vi.fn(), setPaused: vi.fn() };
  mountViewer.mockReturnValueOnce(viewer);
  return viewer;
}

afterEach(() => {
  cleanup();
  history.replaceState(null, '', location.pathname);
  window.localStorage.clear();
  mountViewer.mockReset();
  document.documentElement.dataset.theme = 'system';
  delete document.documentElement.dataset.paletteLight;
  delete document.documentElement.dataset.paletteDark;
});

describe('desktop shell', () => {
  it('keeps the live viewer in Sessions and disposes it when leaving', async () => {
    const viewer = prepareViewer();
    history.replaceState(null, '', '#sessions');
    render(App);
    expect(screen.getByRole('img', { name: artName })).toBeTruthy();
    await waitFor(() => expect(mountViewer).toHaveBeenCalledOnce());
    const [canvas, options] = mountViewer.mock.calls[0];
    options.onMode('live');
    expect(await screen.findByRole('application', { name: canvasName })).toBe(canvas);
    expect(canvas.tabIndex).toBe(0);
    expect(document.getElementById(canvas.getAttribute('aria-describedby') ?? '')?.textContent).toMatch(/Esc resets/);
    expect(screen.queryByRole('img', { name: artName })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(viewer.destroy).toHaveBeenCalledOnce();
    expect(canvas.isConnected).toBe(false);
  });

  it('opens Sessions in the shell and restores the Home action on Back without duplicate history', async () => {
    const startGrace = vi.fn(async () => 'started' as const);
    render(App, { startGrace });
    await fireEvent.click(screen.getByRole('button', { name: 'Open sessions' }));
    const heading = screen.getByRole('heading', { level: 1, name: 'Sessions' });
    expect(document.activeElement).toBe(heading);
    const length = history.length;
    await fireEvent.click(screen.getByRole('button', { name: 'Quick switch' }));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Sessions', current: 'page' }));
    expect(history.length).toBe(length);
    expect(startGrace).not.toHaveBeenCalled();
    history.back();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open sessions' })));
  });

  it('retains saved toner pause and launches Grace during loading and after renderer failure', async () => {
    window.localStorage.setItem('focus.tonerPaused', 'true');
    prepareViewer();
    const startGrace = vi.fn(async () => 'unconfirmed' as const);
    history.replaceState(null, '', '#sessions');
    render(App, { startGrace });
    const start = screen.getByRole('button', { name: 'Start in Grace' });
    expect(screen.getByRole('img', { name: artName })).toBeTruthy();
    expect(screen.queryByRole('application', { name: canvasName })).toBeNull();
    await fireEvent.click(start);
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/could not confirm/i));
    await waitFor(() => expect(mountViewer).toHaveBeenCalledOnce());
    const [canvas, options] = mountViewer.mock.calls[0];
    expect(options.paused).toBe(true);
    options.onMode('static');
    await waitFor(() => expect(canvas.hidden).toBe(true));
    expect(screen.getByRole('img', { name: artName })).toBeTruthy();
    await fireEvent.click(start);
    expect(startGrace).toHaveBeenCalledTimes(2);
  });

  it.each([['ArrowDown', 'Home'], ['ArrowUp', 'Settings']])(
    'opens Quick switch with %s at %s and restores focus on Escape', async (key, first) => {
      render(App);
      const mark = screen.getByRole('button', { name: 'Quick switch' });
      mark.focus();
      await fireEvent.keyDown(mark, { key });
      const menu = within(screen.getByRole('menu', { name: 'Quick switch' }));
      expect(document.activeElement).toBe(menu.getByRole('menuitem', { name: first }));
      await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(menu.getByRole('menuitem', { name: first === 'Home' ? 'Sessions' : 'Home' }));
      await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(mark);
    },
  );

  it('opens on a short click, marks the current destination, and dismisses outside', async () => {
    render(App);
    const mark = screen.getByRole('button', { name: 'Quick switch' });
    await fireEvent.click(mark, { detail: 1 });
    const menu = within(screen.getByRole('menu', { name: 'Quick switch' }));
    expect(menu.getByRole('menuitem', { name: 'Home', current: 'page' })).toBeTruthy();
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent?.trim()))
      .toEqual(['Home', 'Sessions', 'Sites', 'Statistics', 'Settings']);
    await fireEvent.click(menu.getByRole('menuitem', { name: 'Settings' }));
    expect(screen.queryByRole('menu')).toBeNull();
    const appearance = screen.getByRole('heading', { name: 'Appearance' });
    expect(document.activeElement).toBe(appearance);
    // Native buttons emit a zero-detail click for Enter and Space activation.
    await fireEvent.click(mark, { detail: 0 });
    expect(screen.getByRole('menuitem', { name: 'Settings', current: 'page' })).toBeTruthy();
    await fireEvent.pointerDown(appearance);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(mark.getAttribute('aria-expanded')).toBe('false');
  });

  it('restores the selected Sites destination when returning from Quick switch Sessions', async () => {
    render(App);
    const navigation = within(screen.getByRole('navigation', { name: 'Main' }));
    for (const name of ['Sites', 'Statistics', 'Settings']) {
      const button = navigation.getByRole('button', { name });
      expect(button.textContent?.trim()).toBe('');
      expect(button.title).toBe(name);
    }
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'WhatsApp Web' }));
    await fireEvent.keyDown(navigation.getByRole('button', { name: 'Quick switch' }), { key: 'ArrowDown' });
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Sessions' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Sessions' }));
    history.back();
    await waitFor(() => expect(document.activeElement).toBe(navigation.getByRole('button', { name: 'Quick switch' })));
    expect(screen.getByRole('heading', { level: 1, name: 'WhatsApp Web' })).toBeTruthy();
  });

  it('restores the Browser settings opener on direct Back and the newer Sites selection on Back from Sessions', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'X / Twitter' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Browser settings' }));
    history.back();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Browser settings' })));
    expect(screen.getByRole('heading', { level: 1, name: 'X / Twitter' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Browser settings' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Back to site' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Reddit' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Quick switch' }));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Sessions' }));
    history.back();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quick switch' })));
    expect(screen.getByRole('heading', { level: 1, name: 'Reddit' })).toBeTruthy();
  });

  it('restores the Settings category on Back from Sessions', async () => {
    history.replaceState(null, '', '#settings/accessibility');
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Quick switch' }));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Sessions' }));
    history.back();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Accessibility' })).toBeTruthy());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quick switch' }));
  });

  it('reports a confirmed start without treating the acknowledgment as session history', async () => {
    history.replaceState(null, '', '#sessions');
    render(App, { startGrace: async () => 'started' });
    await fireEvent.click(screen.getByRole('button', { name: 'Start in Grace' }));
    expect(await screen.findByText(/session started in grace/i)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Work streak' }))
      .getByText('Completed work history is unavailable from Grace.')).toBeTruthy();
  });

  it('returns focus to the mark when a second click closes Quick switch', async () => {
    render(App);
    const mark = screen.getByRole('button', { name: 'Quick switch' });
    await fireEvent.click(mark, { detail: 1 });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Home' }));
    // WebKit does not have to focus a button before dispatching its click.
    await fireEvent.click(mark, { detail: 1 });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(mark);
  });

  it('does not dispatch a second Grace start while waiting or claim success without acceptance', async () => {
    const { promise, resolve } = Promise.withResolvers<'unconfirmed'>();
    let calls = 0;
    history.replaceState(null, '', '#sessions');
    render(App, { startGrace: () => {
      calls++;
      return promise;
    } });
    const start = screen.getByRole('button', { name: 'Start in Grace' });
    await fireEvent.click(start);
    await fireEvent.click(start);
    expect(calls).toBe(1);
    expect(screen.getByRole('status').textContent).not.toMatch(/session started/i);
    resolve('unconfirmed');
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/could not confirm.*check Grace/i));
  });

  it('moves between branded site rows and shows the selected hostname', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    const library = within(screen.getByRole('region', { name: 'Site Library' }));
    const rows = library.getAllByRole('button');
    const names = ['YouTube', 'Reddit', 'Instagram', 'X / Twitter', 'Facebook', 'TikTok', 'LinkedIn', 'WhatsApp Web', 'Google Search'];
    expect(rows).toEqual(names.map((name) => library.getByRole('button', { name })));
    await fireEvent.click(library.getByRole('button', { name: 'WhatsApp Web' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'WhatsApp Web' })).toBeTruthy();
    expect(within(screen.getByRole('main')).getByText('web.whatsapp.com')).toBeTruthy();
    expect(library.getByRole('button', { name: 'WhatsApp Web' }).getAttribute('aria-pressed')).toBe('true');
    expect(library.getByRole('button', { name: 'YouTube' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('can save Hide Shorts before any browser is connected', async () => {
    let enabled = false;
    let revision = 0;
    render(App, { browserBridge: {
      state: async () => ({ revision, hideShorts: enabled, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        sites: [{ id: 'linkedin', label: 'LinkedIn', hosts: ['www.linkedin.com'], entry: { mode: 'allow' }, grayscale: false, rules: {} }],
        pending: [], profiles: [], open: null }),
      scan: async () => ({ supported: true, targets: [] }),
      install: async () => 'cancelled',
      removeInstallation: async () => 'cancelled',
      openPairedBrowser: async () => {},
      setContentRules: async (expected, next) => {
        expect(expected).toBe(revision);
        expect(next.site).toBe('youtube');
        enabled = next.site === 'youtube' && next.hideShorts;
        revision += 1;
      },
      setEntry: async () => {}, setGrayscale: async () => {}, setAccessibility: async () => {}, designateSite: async () => '',
      decidePair: async () => {},
      revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    const rule = await screen.findByRole<HTMLInputElement>('checkbox', { name: /Hide Shorts/ });
    expect(rule.disabled).toBe(false);
    await fireEvent.click(rule);
    await screen.findByText('No browsers connected');
    expect(enabled).toBe(true);
    expect(rule.checked).toBe(true);
    await fireEvent.click(screen.getByRole('button', { name: 'LinkedIn' }));
    const info = screen.getByRole('button', { name: 'Where content rules apply' });
    info.focus();
    expect(await screen.findByRole('tooltip')).toBeTruthy();
    await fireEvent.keyDown(info, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(document.activeElement).toBe(info);
  });

  it('previews a pending feed choice without changing Before and rolls back to the latest saved rules', async () => {
    let revision = 0;
    let rules = { 'youtube.hide-shorts': false, 'youtube.hide-home-recommendations': false };
    const pending = Promise.withResolvers<void>();
    render(App, { browserBridge: {
      state: async () => ({ revision, hideShorts: rules['youtube.hide-shorts'],
        accessibility: { holdSeconds: 15, twoStepConfirmation: false }, pending: [], profiles: [], open: null,
        sites: [{ id: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
          grayscale: false, entry: { mode: 'allow' }, rules }] }),
      scan: async () => ({ supported: true, targets: [] }), install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: async () => pending.promise,
      openPairedBrowser: async () => {},
      setEntry: async () => {}, setGrayscale: async () => {}, setAccessibility: async () => {},
      designateSite: async () => '', decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    const before = await screen.findByRole('region', { name: 'Before' });
    const after = screen.getByRole('region', { name: 'With rules' });
    const baseline = before.innerHTML;
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Hide Home recommendations' }));
    expect(within(after).getByText('Recommendations hidden · Shorts stay')).toBeTruthy();
    expect(before.innerHTML).toBe(baseline);
    rules = { ...rules, 'youtube.hide-shorts': true };
    revision++;
    pending.reject('stale_revision');
    await within(after).findByText('Shorts hidden · Recommendations stay');
    expect(before.innerHTML).toBe(baseline);
    expect(screen.getByText('Rules changed. Review the current setting and try again.')).toBeTruthy();
  });

  it('previews Instagram choices immediately and restores the saved choices on rejection', async () => {
    const pending = Promise.withResolvers<void>();
    const save = vi.fn(async () => pending.promise);
    render(App, { browserBridge: {
      state: async () => ({ revision: 2, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        pending: [], profiles: [], open: null, sites: [{
          id: 'instagram', label: 'Instagram', hosts: ['instagram.com', 'www.instagram.com'], grayscale: false,
          entry: { mode: 'allow' }, rules: { 'instagram.hide-reels-discovery': true },
        }] }),
      scan: async () => ({ supported: true, targets: [] }), install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: save, openPairedBrowser: async () => {}, setEntry: async () => {}, setGrayscale: async () => {},
      setAccessibility: async () => {}, designateSite: async () => '', decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Instagram' }));
    const suggested = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Hide suggested Home posts', description: 'Keep posts from accounts you follow.' });
    const reels = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Hide Reels discovery', description: 'Keep individually opened reels playable.' });
    const before = screen.getByRole('region', { name: 'Before' });
    const after = screen.getByRole('region', { name: 'With rules' });
    const baseline = before.innerHTML;
    const saved = after.textContent;
    expect(reels.checked).toBe(true);
    await fireEvent.click(suggested);
    expect(save).toHaveBeenCalledWith(2, { site: 'instagram', hideSuggestedHome: true, hideReelsDiscovery: true, navigationMode: 'off' });
    expect(after.textContent).not.toBe(saved);
    expect(before.innerHTML).toBe(baseline);
    pending.reject('stale_revision');
    await screen.findByText('Rules changed. Review the current setting and try again.');
    await waitFor(() => expect(suggested.checked).toBe(false));
    expect(after.textContent).toBe(saved);
    expect(before.innerHTML).toBe(baseline);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Off' }).checked).toBe(true);
    await fireEvent.click(screen.getByRole('radio', { name: 'Opened videos' }));
    expect(save).toHaveBeenLastCalledWith(2, {
      site: 'instagram', hideSuggestedHome: false, hideReelsDiscovery: true, navigationMode: 'openedVideos',
    });
    const info = screen.getByRole('button', { name: 'Where content rules apply' });
    await fireEvent.focus(info);
    expect(screen.getByRole('tooltip').textContent).toBe('Rules apply in browser profiles with access to the exact site address.');
    await fireEvent.keyDown(info, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('saves Facebook Reels at the current revision and previews only the saved mode', async () => {
    const pending = Promise.withResolvers<void>();
    let revision = 2;
    let rules: Record<string, boolean> = {};
    const save = vi.fn(async () => {
      await pending.promise;
      revision++;
      rules = { 'facebook.hide-reels-discovery': true };
    });
    render(App, { browserBridge: {
      state: async () => ({ revision, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        pending: [], profiles: [], open: null, sites: [{
          id: 'facebook', label: 'Facebook', hosts: ['facebook.com', 'www.facebook.com'], grayscale: false,
          entry: { mode: 'allow' }, rules,
        }] }),
      scan: async () => ({ supported: true, targets: [] }), install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: save, openPairedBrowser: async () => {}, setEntry: async () => {}, setGrayscale: async () => {},
      setAccessibility: async () => {}, designateSite: async () => '', decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Facebook' }));
    expect((await screen.findByRole<HTMLInputElement>('radio', { name: 'Off' })).checked).toBe(true);
    expect(screen.queryByRole('checkbox', { name: /hide recommended|hide suggestion/i })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Reels discovery' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Hide discovery' }));
    expect(save).toHaveBeenCalledWith(2, { site: 'facebook', reelsMode: 'hideDiscovery' });
    expect(screen.queryByText('Reels discovery feed hidden.')).toBeNull();
    pending.resolve();
    const after = await screen.findByRole('region', { name: 'With rules' });
    expect(await within(after).findByText('Reels discovery feed hidden.')).toBeTruthy();
  });

  it('only offers LinkedIn News and restores its preview when a revision-checked edit is rejected', async () => {
    const pending = Promise.withResolvers<void>();
    const save = vi.fn(() => pending.promise);
    render(App, { browserBridge: {
      ...nativeBrowserBridge,
      state: async () => ({ revision: 2, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        pending: [], profiles: [], open: null, sites: [{
          id: 'linkedin', label: 'LinkedIn', hosts: ['linkedin.com', 'www.linkedin.com'], grayscale: false,
          entry: { mode: 'allow' }, rules: { 'linkedin.hide-news': false },
        }] }),
      setContentRules: save,
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'LinkedIn' }));
    const rule = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Hide LinkedIn News' });
    const feed = within(screen.getByRole('region', { name: 'LinkedIn Home sample' }));
    expect(rule.checked).toBe(false);
    expect(screen.queryByRole('checkbox', { name: /suggested/i })).toBeNull();
    expect(feed.getByText('LinkedIn News')).toBeTruthy();
    await fireEvent.click(rule);
    expect(save).toHaveBeenCalledWith(2, { site: 'linkedin', hideNews: true });
    expect(feed.queryByText('LinkedIn News')).toBeNull();
    expect(feed.getByText('Fieldwork Studio')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Before' }));
    expect(feed.getByText('LinkedIn News')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'With rules' }));
    pending.reject('stale_revision');
    await screen.findByText('Rules changed. Review the current setting and try again.');
    await waitFor(() => expect(rule.checked).toBe(false));
    expect(feed.getByText('LinkedIn News')).toBeTruthy();
  });

  it('previews the Search rule only in With rules and rolls back a stale edit', async () => {
    const pending = Promise.withResolvers<void>();
    const save = vi.fn(() => pending.promise);
    render(App, { browserBridge: {
      ...nativeBrowserBridge,
      state: async () => ({ revision: 2, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        pending: [], profiles: [], open: null, sites: [{
          id: 'google-search', label: 'Google Search', hosts: ['google.com', 'www.google.com'], grayscale: false,
          entry: { mode: 'allow' }, rules: { 'google-search.hide-ai-overviews': false },
        }] }),
      setContentRules: save,
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Google Search' }));
    const rule = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Hide AI Overviews' });
    const before = within(screen.getByRole('region', { name: 'Before' }));
    const after = within(screen.getByRole('region', { name: 'With rules' }));
    expect(rule.checked).toBe(false);
    expect(after.getByText('AI Overview')).toBeTruthy();
    await fireEvent.click(rule);
    expect(save).toHaveBeenCalledWith(2, { site: 'google-search', hideAiOverviews: true });
    expect(before.getByText('AI Overview')).toBeTruthy();
    expect(after.queryByText('AI Overview')).toBeNull();
    expect(after.getByText('Web result · Observatory')).toBeTruthy();
    expect(after.getByText('People also ask')).toBeTruthy();
    pending.reject('stale_revision');
    await screen.findByText('Rules changed. Review the current setting and try again.');
    expect(await after.findByText('AI Overview')).toBeTruthy();
  });

  it('shows the missing schemes and aliases instead of claiming partial grants are applied', async () => {
    render(App, { browserBridge: {
      state: async () => ({
        revision: 7, hideShorts: true, accessibility: { holdSeconds: 15, twoStepConfirmation: false }, sites: [], pending: [], open: null,
        profiles: [{ id: 'sample', label: 'Test browser', browser: 'chrome', online: true, ackRevision: 7,
          origins: ['https://www.youtube.com/*', 'https://youtu.be/*', 'https://reddit.com/*'] }],
      }),
      scan: async () => ({ supported: true, targets: [] }),
      install: async () => 'cancelled',
      removeInstallation: async () => 'cancelled',
      setContentRules: async () => {},
      openPairedBrowser: async () => {},
      setEntry: async () => {}, setGrayscale: async () => {}, setAccessibility: async () => {}, designateSite: async () => '',
      decidePair: async () => {},
      revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    expect(await screen.findByText(/Needs access/)).toBeTruthy();
    expect(screen.getByText(/Missing:.*http:\/\/www\.youtube\.com\/\*/)).toBeTruthy();
    expect(screen.getByText(/Missing:.*https:\/\/m\.youtube\.com\/\*/)).toBeTruthy();
    expect(screen.queryByText(/· Applied/)).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Reddit' }));
    expect(screen.getByText(/Needs access/)).toBeTruthy();
    expect(screen.getByText(/Missing:.*https:\/\/old\.reddit\.com\/\*/)).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Hide Shorts/ })).toBeNull();
  });

  it.each([
    ['YouTube', 'youtube', 'www.youtube.com', 5],
    ['Instagram', 'instagram', 'www.instagram.com', 6],
  ])('opens %s only in the chosen eligible paired profile and waits for confirmation', async (label, siteId, hostname, protocol) => {
    const results: unknown[] = [];
    const open = Promise.withResolvers<void>();
    const profile = { id: 'home', label: 'Home profile', browser: 'chrome' as const,
      online: true, protocol, ackRevision: 3, origins: [`https://${hostname}/*`] };
    let workOrigins = profile.origins;
    render(App, { browserBridge: {
      state: async () => ({ revision: 3, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        sites: [], pending: [], open: null, profiles: [profile, { ...profile, id: 'work', label: 'Work profile', origins: workOrigins },
          { ...profile, id: 'old', label: 'Old profile', protocol: protocol - 1 },
          { ...profile, id: 'alias', label: 'Alias only', origins: [`https://${hostname.replace(/^www\./, '')}/*`] }] }),
      openPairedBrowser: async (...args: unknown[]) => { results.push(args); await open.promise; },
      scan: async () => ({ supported: true, targets: [] }), install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: async () => {}, setEntry: async () => {}, setGrayscale: async () => {},
      setAccessibility: async () => {}, designateSite: async () => '', decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.queryByRole('option', { name: /Old profile/ })).toBeNull();
    expect(screen.queryByRole('option', { name: /Alias only/ })).toBeNull();
    const chooser = await screen.findByRole('combobox', { name: 'Browser profile' });
    await fireEvent.change(chooser, { target: { value: 'work' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Open in paired browser' }));
    expect(results).toEqual([['work', siteId, 3]]);
    expect(screen.queryByText('Opened in Work profile.')).toBeNull();
    open.resolve();
    expect(await screen.findByText('Opened in Work profile.')).toBeTruthy();

    workOrigins = [];
    await waitFor(() => expect(screen.queryByRole('option', { name: /Work profile/ })).toBeNull(), { timeout: 2000 });
    const recovery = screen.getByRole<HTMLButtonElement>('button', { name: 'Open in paired browser' });
    expect(recovery.disabled).toBe(true);
    await fireEvent.click(recovery);
    expect(results).toEqual([['work', siteId, 3]]);
    const remaining = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Browser profile' });
    expect(remaining.value).toBe('');
    await fireEvent.change(remaining, { target: { value: 'home' } });
    expect(recovery.disabled).toBe(false);
    await fireEvent.click(recovery);
    expect(results).toEqual([['work', siteId, 3], ['home', siteId, 3]]);
  });

  it('edits site entry before pairing and shows Pause controls only while paused', async () => {
    let entry: EntryPolicy = { mode: 'allow' };
    let revision = 0;
    render(App, { browserBridge: {
      state: async () => ({ revision, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false }, pending: [], profiles: [], open: null, entryAvailable: true,
        sites: [{ id: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
          grayscale: false, rules: { 'youtube.hide-shorts': false }, entry }] }),
      scan: async () => ({ supported: true, targets: [] }),
      install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: async () => {}, setGrayscale: async () => {}, setAccessibility: async () => {}, designateSite: async () => '',
      openPairedBrowser: async () => {},
      setEntry: async (expected: number, id: string, next: EntryPolicy) => {
        expect([expected, id]).toEqual([revision, 'youtube']);
        entry = next;
        revision += 1;
      },
      decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await screen.findByRole('radio', { name: 'Allow' });
    expect(screen.queryByLabelText('Wait (seconds)')).toBeNull();
    await fireEvent.click(screen.getByRole('radio', { name: 'Pause' }));
    expect((await screen.findByLabelText<HTMLInputElement>('Wait (seconds)')).value).toBe('15');
    expect(entry).toEqual({ mode: 'pause', seconds: 15, finish: 'manual', frequency: 'visit' });
    await waitFor(() => expect((screen.getByRole('radio', { name: 'Block' }) as HTMLInputElement).disabled).toBe(false));
    await fireEvent.click(screen.getByRole('radio', { name: 'Block' }));
    await waitFor(() => expect(screen.queryByLabelText('Wait (seconds)')).toBeNull());
    expect(entry).toEqual({ mode: 'block' });
  });

  it('moves focus into Add site and returns it to the trigger on cancel', async () => {
    render(App, { browserBridge: {
      state: async () => ({ revision: 0, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
        sites: [], pending: [], profiles: [], open: null }),
      scan: async () => ({ supported: true, targets: [] }),
      install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: async () => {}, setGrayscale: async () => {}, setAccessibility: async () => {},
      openPairedBrowser: async () => {},
      setEntry: async () => {}, designateSite: async () => '', decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    const library = within(screen.getByRole('region', { name: 'Site Library' }));
    await fireEvent.click(await library.findByRole('button', { name: 'Add site' }), { detail: 0 });
    expect(document.activeElement).toBe(library.getByRole('textbox', { name: 'Hostname or URL' }));
    await fireEvent.click(library.getByRole('button', { name: 'Cancel' }), { detail: 0 });
    expect(document.activeElement).toBe(library.getByRole('button', { name: 'Add site' }));
  });

  it('saves global accessibility settings with the revision displayed when editing began', async () => {
    let revision = 2;
    let accessibility = { holdSeconds: 15, twoStepConfirmation: false };
    const saved: unknown[] = [];
    render(App, { browserBridge: {
      state: async () => ({ revision, hideShorts: false, accessibility, sites: [], pending: [], profiles: [], open: null }),
      scan: async () => ({ supported: true, targets: [] }),
      install: async () => 'cancelled', removeInstallation: async () => 'cancelled',
      setContentRules: async () => {}, setGrayscale: async () => {}, setEntry: async () => {}, designateSite: async () => '',
      openPairedBrowser: async () => {},
      setAccessibility: async (expected: number, next: Accessibility) => { saved.push([expected, next]); accessibility = next; revision++; },
      decidePair: async () => {}, revoke: async () => {},
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.click(screen.getByRole('link', { name: 'Accessibility' }));
    const duration = await screen.findByLabelText<HTMLInputElement>('Hold duration (seconds)');
    await waitFor(() => expect(duration.matches(':disabled')).toBe(false));
    expect(duration.value).toBe('15');
    await fireEvent.input(duration, { target: { value: '45' } });
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Use two-step confirmation instead of holding' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Save accessibility settings' }));
    await waitFor(() => expect(saved).toEqual([[2, { holdSeconds: 45, twoStepConfirmation: true }]]));
  });

  it('opens Settings directly into Appearance and switches categories', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(window.location.hash).toBe('#settings');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Appearance' }));
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('link', { name: 'Accessibility' }));
    expect(window.location.hash).toBe('#settings/accessibility');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Accessibility' }));
    expect(screen.queryByRole('radio', { name: 'Dark' })).toBeNull();
  });

  it('replaces the detailed Sites identity immediately and keeps LinkedIn neutral', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'LinkedIn' }));
    expect(screen.getByRole('img', { name: 'LinkedIn neutral monogram' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'YouTube' }));
    expect(screen.queryByRole('img', { name: 'LinkedIn neutral monogram' })).toBeNull();
    expect(screen.getByRole('img', { name: 'YouTube site mark' }).querySelector('svg')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'YouTube' })).toBeTruthy();
  });

  it('keeps the selected SVG when an earlier model import settles after navigation', async () => {
    render(App);
    screen.getByRole('button', { name: 'Sites' }).click();
    await Promise.resolve();
    screen.getByRole('button', { name: 'LinkedIn' }).click();
    await vi.dynamicImportSettled();
    expect(screen.getByRole('img', { name: 'LinkedIn neutral monogram' }).querySelector('svg')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /YouTube (site mark|title model)/ })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'LinkedIn' })).toBeTruthy();
  });

  it('reports disconnected and empty states without presenting active filtering or tracking controls', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    expect(screen.getByText('No browsers connected')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Statistics' }));
    expect(await screen.findByText('Screen Time data is unavailable.')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.click(screen.getByRole('link', { name: 'Browser setup' }));
    expect(await screen.findByRole('heading', { name: 'Browsers' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'YouTube' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Reddit' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Browser settings' }));
    const settings = await screen.findByRole('heading', { level: 1, name: 'Browser setup' });
    expect(document.activeElement).toBe(settings);
    expect(window.location.hash).toBe('#settings/browser');
    await fireEvent.click(screen.getByRole('button', { name: 'Back to site' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Reddit' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Browser settings' }));
  });

  it('clears the Settings return context when a browser opens the desktop', async () => {
    let nextOpen: BrowserState['open'] = null;
    render(App, { browserBridge: {
      ...nativeBrowserBridge,
      state: async () => {
        const open = nextOpen;
        nextOpen = null;
        return {
          revision: 1, hideShorts: false, accessibility: { holdSeconds: 15, twoStepConfirmation: false },
          sites: [], pending: [], profiles: [], open,
        };
      },
      scan: async () => ({ supported: true, targets: [] }),
    } });
    await fireEvent.click(screen.getByRole('button', { name: 'Sites' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Reddit' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Browser settings' }));
    expect(screen.getByRole('button', { name: 'Back to site' })).toBeTruthy();

    nextOpen = { siteId: 'instagram' };
    await screen.findByRole('heading', { level: 1, name: 'Instagram' }, { timeout: 2000 });
    expect(location.hash).toBe('');
    expect(history.state?.settingsFromSite).toBeUndefined();

    await fireEvent.click(screen.getByRole('button', { name: 'Browser settings' }));
    expect(screen.getByRole('button', { name: 'Back to site' })).toBeTruthy();
    nextOpen = { siteId: null };
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Back to site' })).toBeNull(), { timeout: 2000 });
    expect(screen.getByRole('heading', { level: 1, name: 'Browser setup' })).toBeTruthy();
    expect(location.hash).toBe('#settings/browser');
    expect(history.state).toBeNull();
  });

  it('starts at system appearance, retains a choice across remount and can return to system', async () => {
    const shell = render(App);
    expect(document.documentElement.dataset.theme).toBe('system');
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    shell.unmount();
    render(App);
    expect(document.documentElement.dataset.theme).toBe('dark');
    await fireEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(document.documentElement.dataset.theme).toBe('system');
  });

  it('moves palette focus without saving and restores the trigger on Escape', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const trigger = screen.getByRole('button', { name: /^Light palette/ });
    await fireEvent.click(trigger);
    expect(document.activeElement?.textContent).toContain('Sage');
    await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toContain('Cobalt');
    expect(window.localStorage.getItem('focus.palette.light')).toBeNull();
    expect(trigger.textContent).toContain('Sage');
    await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('edits the inactive palette independently and restores both choices', async () => {
    window.localStorage.setItem('focus.appearance', 'dark');
    const shell = render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const picker = (mode: string) => screen.getByRole('button', { name: new RegExp(`^${mode} palette`) });
    expect(picker('Dark').textContent).toContain('Sage');
    await fireEvent.click(picker('Light'));
    await fireEvent.click(screen.getByRole('radio', { name: 'Cobalt' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(picker('Dark').textContent).toContain('Sage');
    await fireEvent.click(picker('Dark'));
    expect(picker('Light').getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(screen.getByRole('radio', { name: 'Plum' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Print illustrations' }));
    shell.unmount();
    render(App);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(picker('Light').textContent).toContain('Cobalt');
    expect(picker('Dark').textContent).toContain('Plum');
    expect((screen.getByRole('checkbox', { name: 'Print illustrations' }) as HTMLInputElement).checked).toBe(false);
  });

  it('discards an unknown palette without discarding the other preference', async () => {
    window.localStorage.setItem('focus.palette.light', 'unknown');
    window.localStorage.setItem('focus.palette.dark', 'graphite-clay');
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('button', { name: /^Light palette/ }).textContent).toContain('Sage');
    expect(screen.getByRole('button', { name: /^Dark palette/ }).textContent).toContain('Graphite & Clay');
  });

  it('shows no qualified Screen Time or sample identities by default', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Statistics' }));
    expect(screen.getByText('Screen Time data is unavailable.')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Tracking fixture' })).toBeNull();
    expect(screen.queryByText('Google Chrome')).toBeNull();
  });

  it('reviews app identities and nested site time without adding site minutes to the total', async () => {
    vi.stubEnv('VITE_FOCUS_STATISTICS_REVIEW', '1');
    try {
      render(App);
      await fireEvent.click(screen.getByRole('button', { name: 'Statistics' }));
      const fixture = await screen.findByRole('combobox', { name: 'Tracking fixture' });
      expect(screen.getByText('1h 48m')).toBeTruthy();
      for (const [name, minutes] of [['Google Chrome', 62], ['Visual Studio Code', 34], ['Other apps', 12]]) {
        const row = screen.getByText(name).closest('li')!;
        expect(within(row).getByText(`${minutes} min`)).toBeTruthy();
      }
      const details = screen.getByRole('group', { name: 'Website detail within Google Chrome’s 62 min' });
      expect(within(details).getByText('youtube.com · 12 min')).toBeTruthy();
      expect(within(details).getByText('reddit.com · 8 min')).toBeTruthy();
      for (const [value, copy] of [
        ['off', 'Screen Time tracking is off.'],
        ['empty', 'No time recorded yet.'],
        ['revoked', 'Screen Time access was revoked.'],
      ]) {
        await fireEvent.change(fixture, { target: { value } });
        expect(screen.getByText(copy)).toBeTruthy();
        expect(screen.queryByText('1h 48m')).toBeNull();
        expect(screen.queryByText('Google Chrome')).toBeNull();
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('disables illustrations across pages and keeps them off on restart', async () => {
    const shell = render(App);
    const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const impression = () => screen.getByRole('main').querySelector('[data-print]');

    expect(impression()).not.toBeNull();
    await open('Sites');
    expect(impression()).toBeNull();
    expect(screen.getByRole('img', { name: 'YouTube site mark' })).toBeTruthy();
    await open('Statistics');
    expect(impression()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Screen Time' })).toBeTruthy();
    await open('Settings');
    expect(impression()).toBeNull();
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Print illustrations' }));
    await open('Statistics');
    expect(impression()).toBeNull();
    await open('Sites');
    expect(impression()).toBeNull();
    expect(screen.queryByRole('img', { name: 'YouTube title model' })).toBeNull();

    shell.unmount();
    render(App);
    expect(impression()).toBeNull();
    await open('Settings');
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Print illustrations' }));
    await open('Sites');
    expect(screen.getByRole('img', { name: 'YouTube site mark' })).toBeTruthy();
  });

  it('keeps toner particles paused across restart independently of print illustrations', async () => {
    const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const pause = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Pause toner particles' });
    const print = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Print illustrations' });
    const shell = render(App);
    await open('Settings');
    expect(pause().checked).toBe(false);
    await fireEvent.click(pause());
    expect(print().checked).toBe(true);
    await fireEvent.click(print());
    expect(pause().checked).toBe(true);
    shell.unmount();

    const restored = render(App);
    expect(pause().checked).toBe(true);
    expect(print().checked).toBe(false);
    await fireEvent.click(pause());
    restored.unmount();

    render(App);
    expect(pause().checked).toBe(false);
    expect(print().checked).toBe(false);
  });
});
