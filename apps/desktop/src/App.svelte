<script lang="ts">
  import { onMount, tick } from 'svelte';
  import SiteMark from '@focus/ui/SiteMark.svelte';
  import TypewriterMark from '@focus/ui/TypewriterMark.svelte';
  import { isTauri } from '@tauri-apps/api/core';
  import { palettes, readAppearance, saveAppearance, type Mode, type Palette, type PaletteMode } from './appearance';
  import { sites as curatedSites } from './sites';
  import BrowserSettings from './BrowserSettings.svelte';
  import SettingsPrint from './SettingsPrint.svelte';
  import PairBrowser from './PairBrowser.svelte';
  import { browsers, nativeBrowserBridge, siteAccess, type BrowserBridge, type BrowserState, type ContentRules } from './browser';
  import SiteEntryEditor from './SiteEntryEditor.svelte';
  import FeedPreview from './FeedPreview.svelte';
  import InstagramFeedPreview from './InstagramFeedPreview.svelte';
  import FacebookFeedPreview from './FacebookFeedPreview.svelte';
  import LinkedInFeedPreview from './LinkedInFeedPreview.svelte';
  import GoogleSearchPreview from './GoogleSearchPreview.svelte';
  import FeedRuleChoices from './FeedRuleChoices.svelte';
  import OpenPairedBrowser from './OpenPairedBrowser.svelte';
  import { normalizeHost } from '../../extension/src/protocol';
  import { facebookReelsMode } from '../../extension/src/sites/facebook-policy';
  import { graceMessage, startGraceSession, type GraceOutcome } from './grace';
  import graceMark from './assets/grace-mark.svg';
  import HomeTypewriter from './typewriter/HomeTypewriter.svelte';
  import HomeSchedules from './HomeSchedules.svelte';
  import SessionsHistory from './SessionsHistory.svelte';
  const reviewWeek = import.meta.env.DEV && import.meta.env.VITE_FOCUS_SESSIONS_REVIEW === '1'
    ? import('./sessionsReviewFixture').then(module => module.sessionReviewWeek) : undefined;
  import typewriterStill from './typewriter/assets/rest.png';
  import ReadingPanel from './ReadingPanel.svelte';
  import ReadingSetup from './ReadingSetup.svelte';
  import PlannerRetention from './PlannerRetention.svelte';
  import { reading, readingSettingsRecovery, type ReadingSettings } from './reading';
  import TitleModel from './title-model/TitleModel.svelte';
  import { siteMarkPixels } from './site-mark-pixels';
  const loadSiteModel = (id: string) => import('./title-model/site-models').then(
    ({ siteTitleModel }) => siteTitleModel(id)
  ).catch(() => undefined);
  const loadSettingsModel = (key: Category) => import('./title-model/settings-models').then(
    ({ settingsTitleModel }) => settingsTitleModel(key)
  );
  const loadStatisticsModels = () => import('./title-model/statistics-models');
  const reviewStatistics = import.meta.env.DEV && import.meta.env.VITE_FOCUS_STATISTICS_REVIEW === '1'
    ? () => import('./StatisticsReview.svelte') : undefined;

  let {
    browserBridge = isTauri() ? nativeBrowserBridge : null,
    startGrace = isTauri() ? startGraceSession : null,
    readingBridge = isTauri() ? reading : undefined,
  }: {
    browserBridge?: BrowserBridge | null;
    startGrace?: (() => Promise<GraceOutcome>) | null;
    readingBridge?: typeof reading;
  } = $props();

  const pages = ['Sites', 'Statistics', 'Settings'] as const;
  // Original 16px toolbar marks from the Packet 08 frozen desktop replay.
  const toolbarIcons = {
    Sites: 'M5 0h6v1H5zM5 14h6v1H5zM3 1h2v1H3zM7 1h2v1H7zM11 1h2v1h-2zM3 13h2v1H3zM7 13h2v1H7zM11 13h2v1h-2zM2 2h1v1H2zM6 2h1v1H6zM9 2h1v1H9zM13 2h1v1h-1zM2 12h1v1H2zM6 12h1v1H6zM9 12h1v1H9zM13 12h1v1h-1zM1 3h1v2H1zM5 3h1v2H5zM10 3h1v2h-1zM14 3h1v2h-1zM1 10h1v2H1zM5 10h1v2H5zM10 10h1v2h-1zM14 10h1v2h-1zM0 5h16v1H0zM0 9h16v1H0zM0 6h1v3H0zM4 6h1v3H4zM11 6h1v3h-1zM15 6h1v3h-1z',
    Statistics: 'M11 1h3v12h-3zM7 4h3v9H7zM3 8h3v5H3zM1 13h14v1H1z',
    Settings: 'M6 0h4v3H6zM2 2h2v1H2zM12 2h2v1h-2zM2 3h12v1H2zM3 4h4v1H3zM9 4h4v1H9zM3 5h3v1H3zM10 5h3v1h-3zM0 6h5v1H0zM11 6h5v1h-5zM0 7h4v2H0zM12 7h4v2h-4zM0 9h5v1H0zM11 9h5v1h-5zM3 10h3v1H3zM10 10h3v1h-3zM3 11h4v1H3zM9 11h4v1H9zM2 12h12v1H2zM2 13h2v1H2zM12 13h2v1h-2zM6 13h4v3H6z',
  };
  const nativeMacToolbar = isTauri() && navigator.platform.startsWith('Mac');
  const modes = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ] as const;
  type Page = 'Home' | 'Sessions' | (typeof pages)[number];
  const paletteModes = [
    { value: 'light', label: 'Light palette' },
    { value: 'dark', label: 'Dark palette' },
  ] as const;
  const paletteIds = Object.keys(palettes) as Palette[];

  const categories = {
    appearance: { label: 'Appearance', icon: 'M3 3h18v13H3zM8 21h8m-4-5v5' },
    accessibility: { label: 'Accessibility', icon: 'M10 3h4v4h-4zM4 9h16m-8 0v6m0-2-5 8m5-8 5 8' },
    browser: { label: 'Browser setup', icon: 'M3 4h18v16H3zM3 9h18M6 6.5h1m2 0h1' },
    reading: { label: 'Reading', icon: 'M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3zM12 7v14' },
    retention: { label: 'Data retention', icon: 'M3 3h18v5H3zM5 8h14v13H5zM9 12h6' },
  };
  type Category = keyof typeof categories;
  function settingsRoute() {
    const hash = location.hash;
    if (hash === '#settings') return 'appearance';
    const key = hash.startsWith('#settings/') ? hash.slice(10) : '';
    return Object.hasOwn(categories, key) ? key as Category : undefined;
  }
  let category = $state<Category>(settingsRoute() ?? 'appearance');
  let returnSite = $state<string | undefined>(history.state?.settingsFromSite);
  let browserSettingsTrigger = $state<HTMLButtonElement>();
  function routePage(): Page {
    if (settingsRoute()) return 'Settings';
    if (location.hash === '#sessions') return 'Sessions';
    if (location.hash) return 'Home';
    return history.state?.page === 'Sites' || history.state?.page === 'Statistics' ? history.state.page : 'Home';
  }
  let page = $state<Page>(routePage());
  let launchPending = $state(false);
  let launchOutcome = $state<GraceOutcome>();
  let sessionsOpen = $state<HTMLButtonElement>();

  const dashboardKey = 'focus.dashboardLayout';
  const dashboardModules = ['Calendar', 'Sessions', 'Reading', 'Screen Time'] as const;
  type DashboardModule = typeof dashboardModules[number];
  const defaultDashboard = dashboardModules.slice(0, 3);
  function loadDashboard(): DashboardModule[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(dashboardKey) ?? 'null');
      if (Array.isArray(saved)) {
        const modules = [...new Set(saved.filter((item): item is DashboardModule => dashboardModules.some(module => item === module)))];
        if (!saved.length || modules.length) return modules;
      }
    } catch { /* Fall back to the default on invalid or unavailable storage. */ }
    return defaultDashboard;
  }
  let dashboardLayout = $state.raw(loadDashboard());
  let dashboardDraft = $state.raw<DashboardModule[] | null>(null);
  let dashboardTrigger = $state<HTMLButtonElement>();
  let classicDashboard = $derived(dashboardLayout.length === defaultDashboard.length &&
    defaultDashboard.every((module, index) => dashboardLayout[index] === module));

  async function editDashboard() {
    dashboardDraft = [...dashboardLayout];
    await tick();
    heading?.focus();
  }

  async function closeDashboard(save: boolean) {
    actionError = '';
    if (save && dashboardDraft) {
      try {
        localStorage.setItem(dashboardKey, JSON.stringify(dashboardDraft));
      } catch {
        actionError = 'Could not save dashboard layout. Try again.';
        return;
      }
      dashboardLayout = dashboardDraft;
    }
    dashboardDraft = null;
    await tick();
    dashboardTrigger?.focus();
  }

  async function changeDashboard(module: DashboardModule, event: Event, direction?: -1 | 1) {
    if (!dashboardDraft) return;
    const control = event.currentTarget as HTMLButtonElement | HTMLInputElement;
    const row = control.closest('.dashboard-edit-row');
    const next = [...dashboardDraft];
    const index = next.indexOf(module);
    if (direction === undefined) {
      if (index === -1) next.push(module);
      else next.splice(index, 1);
    } else {
      const target = index + direction;
      if (index < 0 || target < 0 || target >= next.length) return;
      [next[index], next[target]] = [next[target], next[index]];
    }
    dashboardDraft = next;
    await tick();
    if (control.disabled) row?.querySelector<HTMLInputElement>('input')?.focus();
    else control.focus();
  }
  let browserState = $state.raw<BrowserState>();
  let siteId = $state<string>(history.state?.siteId ?? curatedSites[0].id);
  let libraryList: HTMLUListElement | undefined = $state();
  let sites = $derived([...curatedSites, ...(browserState?.sites ?? [])
    .filter((entry) => entry.id.startsWith('custom:'))
    .map((entry) => ({ id: entry.id, label: entry.label, hosts: entry.hosts, hostname: entry.hosts[0], rules: [] }))]);
  let site = $derived(sites.find((entry) => entry.id === siteId) ?? curatedSites[0]);
  let currentPolicy = $derived(browserState?.sites.find((entry) => entry.id === siteId));
  let pendingContent = $state.raw<ContentRules>();
  let feedPulse = $state(0);
  let feedPulseCount = 0;
  let feedRules = $derived.by((): ContentRules | undefined => {
    if (pendingContent && pendingContent.site === siteId) return pendingContent;
    const rules = currentPolicy?.rules;
    const navigationMode = rules?.[`${siteId}.lock-all-short-video-viewers`] ? 'allShortVideoViewers'
      : rules?.[`${siteId}.lock-opened-videos`] ? 'openedVideos' : 'off';
    switch (siteId) {
      case 'x': return { site: 'x', hideForYou: rules?.['x.hide-for-you'] === true, openFollowing: rules?.['x.open-following'] === true };
      case 'reddit': return { site: 'reddit', hideRecommendations: rules?.['reddit.hide-recommendations'] === true,
        hideAllHome: rules?.['reddit.hide-all-home'] === true };
      case 'youtube': return { site: 'youtube', hideShorts: browserState?.hideShorts === true,
        hideHomeRecommendations: rules?.['youtube.hide-home-recommendations'] === true, navigationMode };
      case 'instagram': return { site: 'instagram', hideSuggestedHome: rules?.['instagram.hide-suggested-home'] === true,
        hideReelsDiscovery: rules?.['instagram.hide-reels-discovery'] === true, navigationMode };
      case 'facebook': return { site: 'facebook', reelsMode: facebookReelsMode(rules) };
      case 'linkedin': return currentPolicy && { site: 'linkedin', hideNews: rules?.['linkedin.hide-news'] === true };
      case 'google-search': return currentPolicy && { site: 'google-search', hideAiOverviews: rules?.['google-search.hide-ai-overviews'] === true };
      case 'tiktok': return { site: 'tiktok', navigationMode };
    }
  });
  let showRuleScope = $state(false);
  let adding = $state(false);
  let hostInput = $state('');
  let hostField: HTMLInputElement | undefined = $state();
  let addTrigger: HTMLButtonElement | undefined = $state();
  let customHost = $derived(normalizeHost(hostInput.trim().match(/^https?:\/\/([^/?#\\]+)/i)?.[1] ?? hostInput));
  let revealPage = $state(false);
  let revealSite = $state(false);
  let appearance = $state(readAppearance());
  let windowHidden = $state(document.hidden);
  let openPalette = $state<PaletteMode | null>(null);
  let heading: HTMLHeadingElement | undefined = $state();
  let browserError = $state('');
  let actionError = $state('');
  let pairError = $state('');
  let editingRule = $state(false);
  let accessibilityDirty = $state(false);
  let holdSeconds = $state<number | undefined>(15);
  let twoStepConfirmation = $state(false);
  let accessibilityRevision = 0;
  let decidingPair = $state(false);
  let pendingPair = $derived(browserState?.pending[0]);
  let pull: Promise<void> | undefined;

  function refresh() {
    if (!browserBridge) return;
    if (pull) return pull;
    pull = browserBridge.state().then(async (next) => {
      browserState = next;
      if (!accessibilityDirty && next.accessibility) {
        holdSeconds = next.accessibility.holdSeconds;
        twoStepConfirmation = next.accessibility.twoStepConfirmation;
        accessibilityRevision = next.revision;
      }
      browserError = '';
      if (next.open) {
        const target = curatedSites.some((entry) => entry.id === next.open?.siteId) || next.sites.some((entry) => entry.id === next.open?.siteId);
        if (target && next.open.siteId) siteId = next.open.siteId;
        revealPage = false;
        revealSite = false;
        openPalette = null;
        returnSite = undefined;
        page = target ? 'Sites' : 'Settings';
        if (!target) category = 'browser';
        history.replaceState(target ? { page: 'Sites', siteId } : null, '', target ? location.pathname + location.search : '#settings/browser');
        if (target) await focusSiteSelection();
        else {
          await tick();
          heading?.focus();
        }
      }
    }).catch(() => {
      browserError = 'Database unavailable';
      browserState = undefined;
    }).finally(() => { pull = undefined; });
    return pull;
  }

  onMount(() => {
    if (!browserBridge) return;
    void refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  });

  async function focusSiteSelection() {
    await tick();
    const rail = libraryList;
    // At narrow widths the list stacks into the workspace, which heading focus may scroll.
    if (!rail || getComputedStyle(rail).overflowY !== 'auto') {
      heading?.focus();
      return;
    }
    const row = rail.querySelector('button[aria-pressed="true"]');
    if (row) {
      const viewportTop = rail.getBoundingClientRect().top + rail.clientTop;
      const viewportBottom = viewportTop + rail.clientHeight;
      const { top, bottom } = row.getBoundingClientRect();
      if (top < viewportTop) rail.scrollTop += Math.floor(top - viewportTop);
      else if (bottom > viewportBottom) rail.scrollTop += Math.ceil(bottom - viewportBottom);
    }
    heading?.focus();
  }

  async function savePolicy(change: (bridge: BrowserBridge, revision: number) => Promise<void>) {
    if (!browserBridge || !browserState || editingRule) return;
    editingRule = true;
    actionError = '';
    try {
      await change(browserBridge, browserState.revision);
    } catch (error) {
      actionError = error === 'stale_revision' ? 'Rules changed. Review the current setting and try again.' : 'Could not save rule.';
    } finally {
      await pull;
      await refresh();
      editingRule = false;
    }
  }

  async function saveFeed(rules: ContentRules, pointer: boolean) {
    if (!browserBridge || !browserState || editingRule) return;
    pendingContent = rules;
    feedPulse = pointer && !appearance.tonerPaused && !windowHidden ? ++feedPulseCount : 0;
    await savePolicy((bridge, revision) => bridge.setContentRules(revision, rules));
    pendingContent = undefined;
  }

  async function saveAccessibility(event: SubmitEvent) {
    event.preventDefault();
    if (!browserBridge || !browserState || editingRule || holdSeconds === undefined ||
        !Number.isInteger(holdSeconds) || holdSeconds < 15 || holdSeconds > 600) return;
    editingRule = true;
    actionError = '';
    try {
      await browserBridge.setAccessibility(accessibilityRevision, { holdSeconds, twoStepConfirmation });
      accessibilityDirty = false;
    } catch (error) {
      actionError = error === 'stale_revision' ? 'Rules changed. Review the current setting and try again.' : 'Could not save accessibility settings.';
      if (error === 'stale_revision') accessibilityDirty = false;
    } finally {
      await pull;
      await refresh();
      editingRule = false;
    }
  }

  async function openDesignation() {
    adding = true;
    await tick();
    hostField?.focus();
  }

  async function cancelDesignation() {
    adding = false;
    hostInput = '';
    await tick();
    addTrigger?.focus();
  }

  async function addSite(event: SubmitEvent) {
    event.preventDefault();
    if (!browserBridge || !customHost || editingRule) return;
    editingRule = true;
    actionError = '';
    try {
      const id = await browserBridge.designateSite(customHost);
      await pull;
      await refresh();
      siteId = id;
      adding = false;
      revealSite = false;
      hostInput = '';
      await focusSiteSelection();
    } catch {
      actionError = 'Could not add this hostname.';
    } finally {
      editingRule = false;
    }
  }

  async function decidePair(id: string, approved: boolean, label: string | null) {
    if (!browserBridge || decidingPair) return;
    decidingPair = true;
    pairError = '';
    try {
      await browserBridge.decidePair(id, approved, label);
    } catch {
      pairError = 'Could not complete this request. Check the label or start again in the browser.';
    } finally {
      await pull;
      await refresh();
      decidingPair = false;
    }
  }

  async function revoke(id: string) {
    if (!browserBridge) return;
    actionError = '';
    try {
      await browserBridge.revoke(id);
    } catch {
      actionError = 'Could not disconnect profile.';
    }
    await pull;
    await refresh();
  }

  $effect(() => {
    const root = document.documentElement;
    // Apply theme colors together instead of transitioning controls from the old palette.
    root.dataset.themeUpdate = '';
    root.dataset.theme = appearance.mode;
    root.dataset.paletteLight = appearance.light;
    root.dataset.paletteDark = appearance.dark;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => delete root.dataset.themeUpdate);
    });
    return () => {
      cancelAnimationFrame(frame);
      delete root.dataset.themeUpdate;
    };
  });

  function setMode(mode: Mode) {
    appearance.mode = mode;
    saveAppearance('mode', mode);
  }

  function setPalette(mode: PaletteMode, palette: Palette) {
    appearance[mode] = palette;
    saveAppearance(mode, palette);
  }

  async function togglePalette(mode: PaletteMode) {
    if (openPalette === mode) { openPalette = null; return; }
    openPalette = mode;
    await tick();
    document.getElementById(`${mode}-palette-${appearance[mode]}`)?.focus();
  }

  function paletteKey(event: KeyboardEvent, mode: PaletteMode, id: Palette) {
    if (event.key === 'Escape') {
      event.preventDefault();
      openPalette = null;
      document.getElementById(`${mode}-palette-trigger`)?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const index = paletteIds.indexOf(id);
      const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + paletteIds.length) % paletteIds.length;
      document.getElementById(`${mode}-palette-${paletteIds[next]}`)?.focus();
    }
  }

  function setPrintIllustrations(enabled: boolean) {
    appearance.printIllustrations = enabled;
    saveAppearance('printIllustrations', enabled);
  }

  function setTonerPaused(paused: boolean) {
    appearance.tonerPaused = paused;
    saveAppearance('tonerPaused', paused);
  }

  async function launchGrace() {
    if (launchPending) return;
    launchPending = true;
    launchOutcome = undefined;
    try {
      launchOutcome = startGrace ? await startGrace() : 'unsupported';
    } catch {
      launchOutcome = 'unconfirmed';
    } finally {
      launchPending = false;
    }
  }

  let readingSettings = $state<ReadingSettings>();
  let readingError = $state<'load' | 'recovery'>();
  let resettingReading = $state(false);
  let readingResetError = $state('');
  let readingCollapsed = $state(false);
  $effect(() => {
    const bridge = readingBridge;
    if (!bridge) return;
    let mounted = true;
    let unlisten: (() => void) | undefined;
    void bridge.onConfirmed(() => { if (mounted) readingCollapsed = true; })
      .then(stop => { if (mounted) unlisten = stop; else stop(); }, () => {});
    void bridge.settings().then(
      settings => { if (mounted) readingSettings = settings; },
      error => { if (mounted) readingError = error === readingSettingsRecovery ? 'recovery' : 'load'; },
    );
    return () => { mounted = false; unlisten?.(); };
  });
  async function saveReading(settings: ReadingSettings) {
    if (!readingBridge) return;
    readingSettings = await readingBridge.save(settings);
    readingCollapsed = false;
  }
  async function resetReading() {
    if (!readingBridge || readingError !== 'recovery' || resettingReading) return;
    resettingReading = true;
    readingResetError = '';
    try {
      readingSettings = await readingBridge.reset();
      readingError = undefined;
      readingCollapsed = false;
      await tick();
      if (page === 'Settings' && category === 'reading') heading?.focus();
    } catch (error) {
      readingResetError = typeof error === 'string' ? error : 'Could not reset Reading settings.';
    } finally {
      resettingReading = false;
    }
  }
  async function showReading(external = false) {
    await readingBridge?.open(external);
    readingCollapsed = false;
  }

  async function openPage(next: Page, event: Event, nextCategory: Category = 'appearance') {
    if (next === page && (next !== 'Settings' || category === nextCategory)) return;
    const pageBefore = page;
    const fromSite = page === 'Sites' && next === 'Settings' && nextCategory === 'browser' ? site.id : undefined;
    const returning = next === 'Sites' && returnSite;
    if (returning) siteId = returning;
    if (page === 'Sites') history.replaceState({
      ...history.state, page, siteId, settingsReturnSite: fromSite,
    }, '');
    if (next === 'Sessions') history.replaceState({
      ...history.state, sessionsReturn: event.currentTarget === sessionsOpen ? 'home-action' : 'quick-switch',
    }, '');
    returnSite = fromSite ?? (next === 'Settings' ? returnSite : undefined);
    const fromSelector = event.currentTarget instanceof HTMLSelectElement;
    revealPage = event instanceof MouseEvent && event.detail > 0;
    revealSite = false;
    openPalette = null;
    dashboardDraft = null;
    page = next;
    category = nextCategory;
    const hash = next === 'Sessions' ? '#sessions' : next === 'Settings'
      ? `#settings${nextCategory === 'appearance' && next !== pageBefore ? '' : `/${nextCategory}`}` : '';
    history.pushState({ page: next, siteId, settingsFromSite: returnSite, settingsReturnSite: returning || undefined },
      '', hash || location.pathname + location.search);
    await tick();
    if (returning) browserSettingsTrigger?.focus();
    else if (!fromSelector) heading?.focus();
  }

  function followCategory(event: MouseEvent, next: Category) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void openPage('Settings', event, next);
  }

  async function followRoute() {
    const next = settingsRoute();
    const destination = routePage();
    const returning = destination === 'Sites' ? history.state?.settingsReturnSite as string | undefined : undefined;
    const nextSite = returning ?? history.state?.siteId;
    if (page === destination && (destination !== 'Settings' || category === next) &&
      (destination !== 'Sites' || !nextSite || siteId === nextSite)) return;
    returnSite = next ? history.state?.settingsFromSite : undefined;
    revealPage = false;
    revealSite = false;
    openPalette = null;
    dashboardDraft = null;
    if (destination === 'Sites' && nextSite) siteId = nextSite;
    page = destination;
    category = next ?? 'appearance';
    quickOpen = false;
    await tick();
    if (returning) (browserSettingsTrigger ?? heading)?.focus();
    else if (destination === 'Home' && history.state?.sessionsReturn === 'home-action') (sessionsOpen ?? heading)?.focus();
    else if (history.state?.sessionsReturn === 'quick-switch') mark?.focus();
    else heading?.focus();
  }
  let mark = $state<HTMLButtonElement>();
  let quickMenu = $state<HTMLDivElement>();
  let quickOpen = $state(false);
  let quickPages = $derived<(Page | 'Reading' | 'Calendar')[]>([
    'Home', ...(isTauri() && dashboardLayout.includes('Calendar') ? ['Calendar' as const] : []),
    ...(readingSettings?.enabled ? ['Reading' as const] : []),
    'Sessions', ...pages,
  ]);
  async function openQuick(last = false) {
    quickOpen = true;
    await tick();
    quickMenu?.querySelector<HTMLButtonElement>(last ? 'button:last-child' : 'button:first-child')?.focus();
  }
  function toggleQuick() {
    if (quickOpen) {
      quickOpen = false;
      mark?.focus();
    } else void openQuick();
  }
  function quickTriggerKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    void openQuick(event.key === 'ArrowUp');
  }
  function quickKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      quickOpen = false;
      mark?.focus();
    } else if (event.key === 'Tab') {
      mark?.focus();
      quickOpen = false;
      return;
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      const items = [...(quickMenu?.querySelectorAll('button') ?? [])];
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
        (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else return;
    event.preventDefault();
  }
  function outsideQuick(event: PointerEvent) {
    if (!mark?.contains(event.target as Node) && !quickMenu?.contains(event.target as Node)) quickOpen = false;
    if (!(event.target instanceof Element) || !event.target.closest('.rule-scope')) showRuleScope = false;
  }
</script>

<svelte:document onvisibilitychange={() => windowHidden = document.hidden} />
<svelte:window onhashchange={followRoute} onpopstate={followRoute} onpointerdown={outsideQuick}
  onkeydown={(event) => {
    if (event.key === 'Escape') showRuleScope = false;
    if (nativeMacToolbar && !event.defaultPrevented && !event.repeat && event.metaKey &&
      !event.ctrlKey && !event.altKey && !event.shiftKey && event.key === '[') {
      event.preventDefault();
      if (!document.querySelector('dialog[open]')) history.back();
    }
  }}
  onblur={() => { quickOpen = false; showRuleScope = false; }} />

{#if pendingPair}
  {#key pendingPair.id}
    <PairBrowser request={pendingPair} error={pairError} busy={decidingPair} decide={decidePair} />
  {/key}
{/if}

<div class="shell" class:toner-paused={appearance.tonerPaused || windowHidden}>
  <header class="toolbar" class:native-mac={nativeMacToolbar}>
    <nav aria-label="Main" class:move-indicator={revealPage} data-page={page}>
      <button type="button" class="brand" aria-label="Quick switch" title="Quick switch" bind:this={mark}
        aria-haspopup="menu" aria-expanded={quickOpen} aria-current={page === 'Home' ? 'page' : undefined}
        onkeydown={quickTriggerKey} onclick={toggleQuick}>
        <TypewriterMark size={32} /> <span class="toner-type">focus<span class="brand-stop">.</span></span>
      </button>
      {#if quickOpen}
        <div class="quick-menu" role="menu" aria-label="Quick switch" tabindex="-1" bind:this={quickMenu} onkeydown={quickKey}>
          {#each quickPages as entry (entry)}
            <button type="button" role="menuitem" tabindex="-1" aria-current={page === entry ? 'page' : undefined} onclick={(event) => {
              quickOpen = false;
              mark?.focus();
              if (entry === 'Home' && dashboardDraft) {
                void closeDashboard(false).then(() => heading?.focus());
                return;
              }
              if (entry === 'Reading') {
                void showReading().catch(() => { void openPage('Home', event).then(() => heading?.focus()); });
                return;
              }
              if (entry === 'Calendar') {
                if (dashboardDraft) void closeDashboard(false);
                void openPage('Home', event).then(async () => {
                  await tick();
                  const calendar = document.querySelector<HTMLElement>('.dashboard-calendar h2:not(header[hidden] h2)');
                  (calendar ?? heading)?.focus();
                });
                return;
              }
              void openPage(entry, event);
            }}>{entry}</button>
          {/each}
        </div>
      {/if}
      <div class="nav-items">
        {#each pages as entry}
          <button type="button" aria-label={entry} title={entry} aria-current={page === entry ? 'page' : undefined}
            onclick={(event) => { quickOpen = false; void openPage(entry, event); }}>
            <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges"
              aria-hidden="true" focusable="false"><path d={toolbarIcons[entry]} /></svg>
          </button>
        {/each}
      </div>
    </nav>
  </header>

  <div class="workspace" class:with-library={page === 'Sites'} class:with-settings={page === 'Settings'}>
    {#if page === 'Sites'}
      <section class="library" aria-labelledby="library-heading">
        <h2 id="library-heading">Site Library</h2>
        <ul bind:this={libraryList}>
          {#each sites as entry (entry.id)}
            {@const pixelMark = siteMarkPixels.get(entry.id)}
            <li>
              <button type="button" aria-label={entry.label} aria-pressed={siteId === entry.id} onclick={(event) => {
                if (siteId === entry.id) return;
                revealSite = event.detail > 0;
                siteId = entry.id;
              }}>
                <span class="site-mark">
                  {#if pixelMark}
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><path d={pixelMark} /></svg>
                  {:else}
                    <SiteMark id={entry.id} size={20} sites />
                  {/if}
                </span>
                <span class="library-label">{entry.label}<small>{entry.hostname}</small></span>
              </button>
            </li>
          {/each}
        </ul>
        {#if browserState}
          <div class="library-action">
            {#if adding}
              <form class="designate" onsubmit={addSite}>
                <label for="custom-host">Hostname or URL</label>
                <input id="custom-host" type="text" placeholder="example.org" bind:this={hostField} bind:value={hostInput} maxlength="2048" />
                {#if customHost}<p>Exact hostname: <strong>{customHost}</strong></p>
                {:else if hostInput}<p>Enter an exact hostname, without credentials or a port.</p>{/if}
                <div><button type="submit" class="outline" disabled={!customHost || editingRule}>Add</button>
                  <button type="button" class="outline" onclick={cancelDesignation}>Cancel</button></div>
              </form>
            {:else}
              <button type="button" class="outline designate-trigger" bind:this={addTrigger} onclick={openDesignation}>
                <span aria-hidden="true">+</span> Add site
              </button>
            {/if}
          </div>
        {/if}
      </section>
    {/if}

    {#if page === 'Settings'}
      <nav class="settings-categories" aria-label="Settings categories">
        {#each Object.entries(categories) as [key, entry]}
          <a href={`#settings/${key}`} aria-current={category === key ? 'page' : undefined}
            onclick={(event) => followCategory(event, key as Category)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              shape-rendering="crispEdges" aria-hidden="true"><path d={entry.icon} /></svg>
            {entry.label}
          </a>
        {/each}
      </nav>
    {/if}
    {#snippet screenTimeHeading()}
      <div class="statistics-title screen-time-title">
        {#if appearance.printIllustrations}
          {#await loadStatisticsModels() then { hourglassModel }}
            <TitleModel model={hourglassModel} label="Screen Time hourglass"
              illustrations={appearance.printIllustrations} paused={appearance.tonerPaused}
              themeKey={`${appearance.mode}:${appearance.light}:${appearance.dark}`} />
          {/await}
        {/if}
        <h2>Screen Time</h2>
      </div>
    {/snippet}
    <main class:home={page === 'Home'} class:sessions-main={page === 'Sessions'}>
      {#if browserError || actionError}
        <p class="browser-error" role="alert">{browserError || actionError}</p>
      {/if}
      {#key page}
        <div class="page" class:home-page={page === 'Home'} class:sessions-layout={page === 'Sessions'}
          class:statistics-page={page === 'Statistics'}
          class:reveal={revealPage && (page === 'Settings' || page === 'Sessions')}>
          {#if page === 'Home'}
            {#snippet dashboardModule(module: DashboardModule)}
              {#if module === 'Calendar' && isTauri()}
                <div class="dashboard-calendar"><HomeSchedules calendar /></div>
              {:else if module === 'Sessions'}
                <section class="sessions-summary dashboard-rule" aria-labelledby="sessions-summary-heading">
                  <h2 id="sessions-summary-heading">Sessions</h2>
                  {#if appearance.printIllustrations}
                    <img class="typewriter-still" data-print="launch" src={typewriterStill} alt="Blue typewriter floating over a pink disc" width="104" height="96" />
                  {/if}
                  <button type="button" class="dashboard-control sessions-open" bind:this={sessionsOpen}
                    onclick={(event) => openPage('Sessions', event)}>Open sessions</button>
                </section>
              {:else if module === 'Reading' && readingBridge}
                <ReadingPanel settings={readingSettings} collapsed={readingCollapsed} error={readingError}
                  setup={(event) => openPage('Settings', event, 'reading')} expand={() => readingCollapsed = false}
                  load={readingBridge.preview} open={showReading} article={readingBridge.article} />
              {:else if module === 'Screen Time'}
                <section class="dashboard-rule dashboard-screen-time" aria-label="Screen Time">
                  {#if reviewStatistics}
                    {#await reviewStatistics() then { default: Review }}
                      <Review heading={screenTimeHeading} compact />
                    {/await}
                  {:else}
                    {@render screenTimeHeading()}
                    <p>Screen Time data is unavailable.</p>
                  {/if}
                  <button type="button" class="dashboard-control" onclick={(event) => openPage('Statistics', event)}>Open Statistics</button>
                </section>
              {/if}
            {/snippet}
            <div class="dashboard">
              {#if dashboardDraft}
                <header class="dashboard-header dashboard-editor-header">
                  <h1 class="toner-type" tabindex="-1" bind:this={heading}>Edit dashboard</h1>
                  <div class="dashboard-actions">
                    <button type="button" class="outline" onclick={() => closeDashboard(false)}>Cancel</button>
                    <button type="button" class="outline dashboard-save" onclick={() => closeDashboard(true)}>Save</button>
                  </div>
                </header>
                <div class="dashboard-edit-list">
                  {#each [...dashboardDraft, ...dashboardModules.filter(module => !dashboardDraft?.includes(module))] as module, index (module)}
                    {@const visible = index < dashboardDraft.length}
                    <div class="dashboard-edit-row">
                      <label class="preference">
                        <input type="checkbox" checked={visible} onchange={(event) => changeDashboard(module, event)} />
                        <span class="choice-mark" aria-hidden="true"></span>{module}
                      </label>
                      <button type="button" class="outline" aria-label={`Move ${module} up`}
                        disabled={!visible || index === 0} onclick={(event) => changeDashboard(module, event, -1)}>↑</button>
                      <button type="button" class="outline" aria-label={`Move ${module} down`}
                        disabled={!visible || index === dashboardDraft.length - 1} onclick={(event) => changeDashboard(module, event, 1)}>↓</button>
                    </div>
                  {/each}
                </div>
              {:else}
                <header class="dashboard-header">
                  <h1 tabindex="-1" bind:this={heading}>Home</h1>
                  <button type="button" class="outline" bind:this={dashboardTrigger} onclick={editDashboard}>Edit dashboard</button>
                </header>
                {#if classicDashboard}
                  <div class="dashboard-classic">
                    <div class="dashboard-side">
                      {@render dashboardModule('Calendar')}
                      {@render dashboardModule('Sessions')}
                    </div>
                    {@render dashboardModule('Reading')}
                  </div>
                {:else if dashboardLayout.length}
                  <div class="dashboard-flow">
                    {#each dashboardLayout as module (module)}
                      {@render dashboardModule(module)}
                    {/each}
                  </div>
                {:else}
                  <p>Your dashboard is empty. Choose modules in Edit dashboard.</p>
                {/if}
              {/if}
            </div>
          {:else if page === 'Sessions'}
            <div class="sessions-page">
              <div class="sessions-title">
                {#if appearance.printIllustrations}<HomeTypewriter sessions paused={appearance.tonerPaused} />{/if}
                <h1 class="toner-type" tabindex="-1" bind:this={heading}>Sessions</h1>
                {#if reviewWeek}<small>Sample data</small>{/if}
              </div>
              <HomeSchedules sessions>
                {#snippet launch()}
                  <button class="launch-action dashboard-control" type="button" aria-disabled={launchPending} onclick={launchGrace}>
                    <img src={graceMark} alt="" width="19" height="14" />Start in Grace
                  </button>
                  <p class="launch-status" role="status">{launchPending ? 'Waiting for Grace…' : launchOutcome ? graceMessage[launchOutcome] : ''}</p>
                {/snippet}
                {#snippet history()}
                  {#await reviewWeek then week}<SessionsHistory {week} paused={appearance.tonerPaused} />{/await}
                {/snippet}
              </HomeSchedules>
            </div>
          {:else if page === 'Sites'}
            <header class="page-heading site-title-row">
              {#key site.id}
                <div class="site-heading">
                  <div class="site-title-mark">
                    {#if appearance.printIllustrations && site.id !== 'linkedin'}
                      {#await loadSiteModel(site.id) then model}
                        {#if model}
                          <div class="site-title-model">
                            <TitleModel {model} label={`${site.label} ${site.id.startsWith('custom:') ? 'wire globe' : 'title model'}`}
                              illustrations={appearance.printIllustrations} paused={appearance.tonerPaused}
                              themeKey={`${appearance.mode}:${appearance.light}:${appearance.dark}`} />
                          </div>
                        {/if}
                      {/await}
                    {/if}
                    <span class="site-mark" role="img" aria-label={site.id === 'linkedin' ? 'LinkedIn neutral monogram' : `${site.label} site mark`}>
                      <SiteMark id={site.id} size={site.id === 'linkedin' ? 42 : 27} sites />
                    </span>
                  </div>
                  <h1 class="toner-type" tabindex="-1" bind:this={heading}><span class:reveal={revealPage || revealSite}>{site.label}</span></h1>
                  <p class="host" class:reveal={revealPage || revealSite}>{site.hostname}</p>
                </div>
              {/key}
            </header>
            <section class="details access-row" class:reveal={revealPage}>
              <div>
                {#if browserState?.profiles.length}
                  {#each browserState.profiles as profile (profile.id)}
                    {@const access = siteAccess(profile, site, browserState.revision, currentPolicy?.entry)}
                    <p><strong>{profile.label}</strong> · {browsers[profile.browser]} · {access.status}</p>
                    {#if access.origins.length}<p class="origins">Granted: {access.origins.join(', ')}</p>{/if}
                    {#if access.missing.length}<p class="origins">Missing: {access.missing.join(', ')}</p>{/if}
                  {/each}
                {:else if !browserBridge || browserState}
                  <p class="connection"><span aria-hidden="true"></span>No browsers connected</p>
                {/if}
              </div>
              <button type="button" class="outline" bind:this={browserSettingsTrigger} onclick={(event) => openPage('Settings', event, 'browser')}>Browser settings</button>
            </section>
            {#if currentPolicy && browserState?.entryAvailable}
              {@const policy = currentPolicy}
              <SiteEntryEditor entry={policy.entry} busy={editingRule} save={(entry) => savePolicy((bridge, revision) => bridge.setEntry(revision, policy.id, entry))} />
            {/if}
            {#if browserState && (currentPolicy || feedRules)}
              <section class="details rule-row">
                <div class="rule-heading">
                  <h2>Content rules</h2>
                  {#key site.id}
                    <span class="rule-scope" role="group" aria-label="Rule scope" onpointerleave={(event) => {
                      if (!event.currentTarget.contains(document.activeElement)) showRuleScope = false;
                    }}>
                      <button type="button" class="rule-info" aria-label="Where content rules apply"
                        aria-expanded={showRuleScope} aria-controls="rule-scope" aria-describedby="rule-scope"
                        onfocus={() => { showRuleScope = true; }} onblur={() => { showRuleScope = false; }}
                        onpointerenter={(event) => { if (event.pointerType !== 'touch') showRuleScope = true; }}
                        onclick={() => { showRuleScope = true; }}><span aria-hidden="true">i</span></button>
                      <span id="rule-scope" role="tooltip" hidden={!showRuleScope}>Rules apply in browser profiles with access to the exact site address.</span>
                    </span>
                  {/key}
                </div>
                {#if currentPolicy}
                  {@const policy = currentPolicy}
                  <label class="preference site-grayscale">
                    <input type="checkbox" checked={policy.grayscale} disabled={editingRule} onchange={(event) => {
                      const enabled = event.currentTarget.checked;
                      event.currentTarget.checked = policy.grayscale;
                      void savePolicy((bridge, revision) => bridge.setGrayscale(revision, policy.id, enabled));
                    }} />
                    <span class="choice-mark" aria-hidden="true"></span>
                    <span>Grayscale</span>
                  </label>
                {/if}
                {#if feedRules}
                  {#key feedRules.site}
                    <FeedRuleChoices rules={feedRules} busy={editingRule} save={saveFeed} />
                  {/key}
                {/if}
              </section>
            {/if}
            {#if browserState && feedRules && feedRules.site !== 'tiktok'}
              {#if feedRules.site === 'instagram'}
                <InstagramFeedPreview rules={feedRules} grayscale={currentPolicy?.grayscale === true} />
              {:else if feedRules.site === 'facebook'}
                <FacebookFeedPreview reelsMode={facebookReelsMode(currentPolicy?.rules)} grayscale={currentPolicy?.grayscale === true} />
              {:else if feedRules.site === 'linkedin'}
                <LinkedInFeedPreview hideNews={feedRules.hideNews} grayscale={currentPolicy?.grayscale === true} />
              {:else if feedRules.site === 'google-search'}
                <GoogleSearchPreview hideAiOverviews={feedRules.hideAiOverviews} grayscale={currentPolicy?.grayscale === true} />
              {:else}
                <FeedPreview rules={feedRules} pulse={feedPulse} grayscale={currentPolicy?.grayscale === true} />
              {/if}
            {/if}
            {#if browserState && browserBridge && feedRules && feedRules.site !== 'tiktok' && feedRules.site !== 'linkedin' && feedRules.site !== 'google-search'}
              {#key site.id}
                <OpenPairedBrowser bridge={browserBridge} state={browserState} siteId={site.id} saving={editingRule} />
              {/key}
            {/if}
          {:else if page === 'Statistics'}
            <header class="page-heading statistics-title" class:reveal={revealPage}>
              {#if appearance.printIllustrations}
                {#await loadStatisticsModels() then { statisticsModel }}
                  <TitleModel model={statisticsModel} label="Statistics bar graph model"
                    illustrations={appearance.printIllustrations} paused={appearance.tonerPaused}
                    themeKey={`${appearance.mode}:${appearance.light}:${appearance.dark}`} />
                {/await}
              {/if}
              <h1 tabindex="-1" bind:this={heading}>Statistics</h1>
            </header>
            <section class="details" aria-label="Screen Time">
              {#if reviewStatistics}
                {#await reviewStatistics() then { default: Review }}
                  <Review heading={screenTimeHeading} />
                {/await}
              {:else}
                {@render screenTimeHeading()}
                <p class:reveal={revealPage}>Screen Time data is unavailable.</p>
              {/if}
            </section>
          {:else}
            {#if returnSite && category === 'browser'}
              <button class="outline settings-return" type="button" onclick={(event) => openPage('Sites', event)}>Back to site</button>
            {/if}
            <header class="page-heading">
              {#key category}
                <div class="settings-title">
                  {#if appearance.printIllustrations}
                    {#await loadSettingsModel(category) then model}
                      <TitleModel {model} label={`${categories[category].label} title model`}
                        illustrations={appearance.printIllustrations} paused={appearance.tonerPaused}
                        themeKey={`${appearance.mode}:${appearance.light}:${appearance.dark}`} />
                    {/await}
                  {/if}
                  <SettingsPrint title={categories[category].label} bind:heading />
                </div>
              {/key}
              <div class="settings-compact">
                <label for="settings-category">Category</label>
                <select id="settings-category" value={category} onchange={(event) => openPage('Settings', event, event.currentTarget.value as Category)}>
                  {#each Object.entries(categories) as [key, entry]}
                    <option value={key}>{entry.label}</option>
                  {/each}
                </select>
              </div>
            </header>
            {#if category === 'appearance'}
            <fieldset aria-label="Appearance">
              <div class="appearances">
                {#each modes as option}
                  <label>
                    <input type="radio" name="appearance" value={option.value} checked={appearance.mode === option.value}
                      onchange={() => setMode(option.value)} />
                    <span>{option.label}</span>
                  </label>
                {/each}
              </div>
              {#each paletteModes as { value, label }}
                <div class="palette-picker">
                  <button type="button" id={`${value}-palette-trigger`} class="palette-trigger" aria-expanded={openPalette === value}
                    aria-controls={`${value}-palettes`} onclick={() => togglePalette(value)}>
                    <span>{label}</span>
                    <span class="palette-value">
                      <span class="swatches" data-swatch={`${appearance[value]}-${value}`} aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
                      {palettes[appearance[value]]}
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"
                        aria-hidden="true" focusable="false"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg>
                    </span>
                  </button>
                  <fieldset class="palette-options" id={`${value}-palettes`} aria-label={label} hidden={openPalette !== value}>
                    {#each paletteIds as id}
                      <button type="button" role="radio" id={`${value}-palette-${id}`} class="palette-option" aria-checked={appearance[value] === id}
                        tabindex="-1" onclick={() => { setPalette(value, id); openPalette = null; document.getElementById(`${value}-palette-trigger`)?.focus(); }}
                        onkeydown={(event) => paletteKey(event, value, id)}>
                        <span class="swatches" data-swatch={`${id}-${value}`} aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
                        <span>{palettes[id]}</span>
                        {#if appearance[value] === id}<span class="palette-check" aria-hidden="true">✓</span>{/if}
                      </button>
                    {/each}
                  </fieldset>
                </div>
              {/each}
              <label class="preference effect-preference">
                <input type="checkbox" checked={appearance.printIllustrations}
                  onchange={(event) => setPrintIllustrations(event.currentTarget.checked)} />
                <span class="choice-mark" aria-hidden="true"></span>
                <span>Print illustrations</span>
              </label>
              <label class="preference effect-preference">
                <input type="checkbox" checked={appearance.tonerPaused}
                  onchange={(event) => setTonerPaused(event.currentTarget.checked)} />
                <span class="choice-mark" aria-hidden="true"></span>
                <span>Pause toner particles</span>
              </label>
            </fieldset>
            {:else if category === 'accessibility'}
            <fieldset disabled={!browserBridge || !browserState || editingRule}>
              <legend>Accessibility</legend>
              {#if !browserState?.entryAvailable}<p>Site entry is unavailable in this build. These settings apply only when it is enabled.</p>{/if}
              <form onsubmit={saveAccessibility}>
                <label class="accessibility-seconds">
                  <span>Hold duration (seconds)</span>
                  <input type="number" min="15" max="600" step="1" required bind:value={holdSeconds}
                    oninput={() => accessibilityDirty = true} />
                </label>
                <p>Choose a duration from 15 to 600 seconds for the press-and-hold confirmation.</p>
                <label class="preference effect-preference">
                  <input type="checkbox" bind:checked={twoStepConfirmation} onchange={() => accessibilityDirty = true} />
                  <span class="choice-mark" aria-hidden="true"></span>
                  <span>Use two-step confirmation instead of holding</span>
                </label>
                <button type="submit" class="outline" disabled={!accessibilityDirty}>Save accessibility settings</button>
              </form>
              {#if actionError}<p class="browser-error" role="alert">{actionError}</p>{/if}
            </fieldset>
            {:else if category === 'reading'}
              {#if !readingBridge}
                <p role="status">Reading settings are unavailable.</p>
              {:else if readingError === 'recovery'}
                <p role="alert">Reading is off because its settings file could not be read. Reset to start fresh and keep the original file as a backup.</p>
                <button type="button" class="outline" disabled={resettingReading} onclick={resetReading}>Reset Reading settings</button>
                {#if readingResetError}<p role="status">{readingResetError}</p>{/if}
              {:else if readingSettings}<ReadingSetup settings={readingSettings} save={saveReading} />
              {:else}<p role="status">{readingError ? 'Reading settings are unavailable.' : 'Loading Reading settings…'}</p>{/if}
            {:else if category === 'retention'}
              {#if isTauri()}<PlannerRetention />{:else}<p role="status">Data retention settings are unavailable.</p>{/if}
            {:else}
              <BrowserSettings profiles={browserState?.profiles ?? []} bridge={browserBridge} disconnect={revoke} active={true} />
            {/if}
          {/if}
        </div>
      {/key}
    </main>
  </div>
</div>

<style>
  :global(body) {
    margin: 0;
    background: var(--canvas);
    color: var(--ink);
    font: 15px/1.5 var(--font-ui);
  }

  @media (forced-colors: none) {
    :global(html) { --scrollbar-track: var(--canvas); }
    .library > ul { --scrollbar-track: var(--rail); }
    :global(.schedule-dialog) { --scrollbar-track: var(--surface); }

    /* Prefer the WebKit parts where available so the thumb can be inset
       without shrinking its hit area. A non-auto scrollbar-color overrides them. */
    @supports selector(::-webkit-scrollbar) {
      :global(html::-webkit-scrollbar),
      :global(.schedule-dialog::-webkit-scrollbar),
      :is(.workspace, .library > ul, .with-library > main)::-webkit-scrollbar {
        width: 14px;
        height: 14px;
        background: var(--scrollbar-track);
      }
      :global(html::-webkit-scrollbar-track),
      :global(.schedule-dialog::-webkit-scrollbar-track),
      :is(.workspace, .library > ul, .with-library > main)::-webkit-scrollbar-track {
        background: var(--scrollbar-track);
      }
      :global(html::-webkit-scrollbar-thumb),
      :global(.schedule-dialog::-webkit-scrollbar-thumb),
      :is(.workspace, .library > ul, .with-library > main)::-webkit-scrollbar-thumb {
        border: 3px solid transparent;
        border-radius: var(--radius-dialog);
        background: var(--edge) padding-box;
      }
    }
    @supports not selector(::-webkit-scrollbar) {
      :global(html), :global(.schedule-dialog), :is(.workspace, .library > ul, .with-library > main) {
        scrollbar-color: var(--edge) var(--scrollbar-track);
      }
    }
  }

  .shell { display: flex; flex-direction: column; min-height: 100dvh; }
  .shell:has(> .toolbar.native-mac) { height: 100dvh; }
  .toner-paused { --toner-play-state: paused; }

  .toolbar, .library, main { isolation: isolate; position: relative; }

  .toolbar {
    --home-target: 148px;
    --navigation-width: 120px;
    --traffic-inset: 0px;
    display: flex;
    min-height: 46px;
    background: var(--rail);
    border-bottom: 1px solid var(--divider);
    z-index: 1;
  }

  /* These CSS-pixel hit regions match titlebar.rs before WebKit page zoom. */
  .toolbar.native-mac { --traffic-inset: 72px; flex: none; box-sizing: border-box; height: 46px; user-select: none; }

  .workspace { flex: 1; display: flex; flex-direction: column; }
  .brand, .nav-items, .library h2, .library ul, .library-action { background: var(--rail); }
  /* Keep the scrollbar below the toolbar so AppKit and the navigation share the same right edge. */
  .toolbar.native-mac + .workspace { overflow: auto; }
  .with-library { display: grid; grid-template-columns: 196px minmax(0, 1fr); }

  nav .brand {
    position: absolute;
    inset-inline-start: var(--brand-start);
    inset-block-start: 5px;
    display: flex;
    justify-content: center;
    gap: 6px;
    width: var(--home-target);
    padding: 0;
    font: 700 24px/1 var(--font-wordmark);
  }
  .quick-menu {
    position: absolute;
    z-index: 2;
    /* Start below AppKit's drag band, including the menu's border. */
    inset-block-start: calc(100% + 1px);
    inset-inline-start: clamp(0px, calc(var(--brand-start) + (var(--home-target) - 165px) / 2), 100% - 165px);
    box-sizing: border-box;
    width: min(165px, 100%);
    max-height: calc(100dvh - 46px);
    overflow: auto;
    padding: 3px;
    border: 1px solid var(--edge);
    border-radius: var(--radius-control);
    background: var(--surface);
  }
  nav .quick-menu button { width: 100%; min-height: 30px; justify-content: start; padding-inline: 8px; }
  .quick-menu [aria-current] { font-weight: 700; }
  .brand-stop { color: var(--secondary); }
  .brand[aria-current]::after {
    content: '';
    position: absolute;
    inset: auto 9px 0;
    height: 2px;
    background: var(--accent);
    pointer-events: none;
  }

  .toolbar > nav {
    --brand-start: max(var(--traffic-inset), min(calc((100% - var(--home-target)) / 2), calc(100% - var(--navigation-width) - var(--home-target))));
    position: relative;
    display: flex;
    justify-content: end;
    width: 100%;
  }
  .nav-items {
    --nav-gap: 2px;
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex: none;
    width: var(--navigation-width);
    gap: var(--nav-gap);
    align-items: center;
    padding-inline-end: 8px;
  }
  ul { display: grid; margin: 0; padding: 0; list-style: none; }
  li { min-width: 0; }

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px;
    text-align: start;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  nav button {
    position: relative;
    justify-content: center;
    width: 36px;
    min-height: 36px;
    padding: 0;
    border-radius: var(--radius-control);
    color: var(--ink);
  }
  nav button:focus-visible { outline-offset: -2px; }
  nav .brand:focus-visible { outline-offset: -3px; }
  .nav-items::after {
    content: '';
    position: absolute;
    inset: auto auto 4px 9px;
    width: 18px;
    height: 2px;
    background: var(--accent);
    pointer-events: none;
    transform: translateX(var(--indicator-left, 0px));
  }
  nav:is([data-page='Home'], [data-page='Sessions']) .nav-items::after { display: none; }
  nav[data-page='Statistics'] .nav-items { --indicator-left: 38px; }
  nav[data-page='Settings'] .nav-items { --indicator-left: 76px; }
  li button { width: 100%; min-height: 42px; gap: 12px; }
  li button:focus-visible { outline-offset: -4px; }
  .site-mark { display: grid; place-items: center; flex: none; color: var(--muted); }
  .library .site-mark { forced-color-adjust: auto; }
  [aria-pressed='true'] .site-mark, .site-heading .site-mark { color: var(--ink); }
  li button:is(:hover, :active) .site-mark { color: var(--on-accent); }
  li button[aria-pressed='true'] {
    background: var(--selected);
    font-weight: 700;
  }

  button:not(:disabled, [aria-disabled='true']):is(:hover, :active), .appearances label:is(:hover, :active) {
    background: var(--accent);
    color: var(--on-accent);
  }
  li button[aria-pressed='true']:is(:hover, :active) {
    background: var(--selected);
    color: var(--ink);
  }
  li button[aria-pressed='true']:is(:hover, :active) .site-mark { color: inherit; }
  nav button:is(:hover, :active):focus-visible, li button:is(:hover, :active):focus-visible {
    outline-color: var(--on-accent);
  }
  li button[aria-pressed='true']:focus-visible { outline-color: var(--accent); }

  .library { display: flex; flex-direction: column; padding-block: 16px; border-inline-end: 1px solid var(--divider); background: var(--rail); }
  .library h2 { margin: 0; padding: 0 14px 4px; font-size: 15px; color: var(--ink); }
  .library-label { display: grid; min-width: 0; overflow-wrap: anywhere; }
  .library-label small { font-size: 12px; font-weight: 400; }
  .library-action { margin-block-start: auto; border-block-start: 1px solid var(--divider); padding: 10px 14px 0; }
  .designate-trigger { width: 100%; justify-content: center; font-weight: 700; }
  .designate-trigger.outline:not(:hover, :active) { border-color: var(--accent); color: var(--accent); }
  .designate input { display: block; box-sizing: border-box; width: 100%; min-width: 0; margin-top: 6px; padding: 4px; border: 1px solid var(--edge); border-radius: var(--radius-control); color: var(--ink); background: var(--surface); font: inherit; }
  .designate input::placeholder { color: var(--muted); opacity: 1; }
  .designate div { display: flex; flex-wrap: wrap; gap: 6px; }

  main { flex: 1; padding: 24px; min-width: 0; background: var(--canvas); }
  /* Keep page content on the solid canvas. */
  .page, .browser-error { background: var(--canvas); }
  .page { max-width: 760px; }
  .statistics-page { max-width: 1112px; margin-inline: auto; }
  .page:not([hidden]) { display: flow-root; }

  main.home { padding: 0; }
  .home-page { max-width: none; background: transparent; }
  .dashboard { display: grid; gap: 18px; padding: 18px 24px 24px; max-width: 1112px; margin-inline: auto; }
  .dashboard-header, .dashboard-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .dashboard-header { justify-content: space-between; }
  .dashboard-header h1 { margin: 0; }
  .dashboard-header:not(.dashboard-editor-header) h1 { font-size: 14px; }
  .dashboard-editor-header { border-bottom: 1px solid var(--divider); padding-bottom: 16px; }
  .dashboard-editor-header h1 { font: 800 34px/1.15 var(--font-display); }
  .dashboard-edit-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center;
    gap: 5px; padding-block: 12px; border-bottom: 1px solid var(--divider); }
  .dashboard-edit-row button.outline { min-width: 30px; min-height: 32px; padding-inline: 4px; }
  .dashboard-edit-row button:disabled { opacity: .5; }
  .dashboard-actions .dashboard-save:not(:hover, :active) { background: var(--accent); color: var(--on-accent); }
  .dashboard-actions .outline { min-height: 32px; }
  .dashboard-classic, .dashboard-flow { display: grid; gap: 20px; align-items: start; }
  .dashboard-classic { grid-template-columns: minmax(210px, 30%) minmax(0, 1fr); }
  .dashboard-flow { grid-template-columns: minmax(0, 1fr); }
  .dashboard-screen-time { padding-top: 12px; }
  .dashboard-side { display: grid; min-width: 0; align-content: start; gap: 16px; border-inline-end: 1px solid var(--divider); padding-inline-end: 18px; background: var(--canvas); }
  .dashboard-classic:has(:global(.planner-open)) { grid-template-columns: minmax(0, 1fr); }
  .dashboard-classic:has(:global(.planner-open)) > :global(:not(.dashboard-side)),
  .dashboard-classic:has(:global(.planner-open)) .sessions-summary,
  .dashboard-flow:has(:global(.planner-open)) > :global(:not(.dashboard-calendar)),
  .dashboard:has(:global(.planner-open)) .dashboard-header { display: none; }
  .dashboard-classic:has(:global(.planner-open)) .dashboard-side { border-inline-end: 0; padding-inline-end: 0; }
  .sessions-summary { display: grid; justify-items: start; gap: 8px; padding-top: 12px; }
  .dashboard :global(.dashboard-rule) {
    position: relative;
    border-block-start: 2px solid color-mix(in srgb, var(--divider), var(--ink) 22%);
  }
  @media (forced-colors: none) {
    .dashboard :global(.dashboard-rule)::before {
      content: '';
      position: absolute;
      inset: -2px 0 auto;
      height: 2px;
      pointer-events: none;
      background:
        repeating-linear-gradient(90deg, transparent 0 5px, currentColor 5px 10px, transparent 10px 23px) 0 0 / auto 1px repeat-x,
        repeating-linear-gradient(90deg, transparent 0 14px, currentColor 14px 17px, transparent 17px 29px) 0 1px / auto 1px repeat-x;
      opacity: .33;
    }
  }
  @media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
    .dashboard :global(.dashboard-rule)::before {
      animation: dashboard-ink 3.6s steps(1, end) infinite;
      animation-play-state: var(--toner-play-state, running);
    }
    @keyframes dashboard-ink {
      25% { background-position: 3px 0, -2px 1px; }
      50% { background-position: -2px 0, 2px 1px; }
      75% { background-position: 1px 0, -3px 1px; }
    }
  }
  @media (forced-colors: active) {
    .dashboard :global(.dashboard-rule) { border-block-start-color: CanvasText; }
  }
  .sessions-open { min-height: 36px; padding-inline: 10px; }
  .dashboard :global(button.dashboard-control) {
    border: 1px solid var(--ink);
    background: var(--surface);
    color: var(--ink);
  }
  @media (forced-colors: active) {
    .dashboard :global(button.dashboard-control:is(:hover, :active)) {
      forced-color-adjust: none;
      background: Highlight;
      border-color: Highlight;
      color: HighlightText;
    }
  }
  @media (forced-colors: none) {
    .dashboard :global(button.dashboard-control) {
      --button-fill: var(--surface);
      position: relative;
      isolation: isolate;
      border-color: transparent;
      background: transparent;
    }
    .dashboard :global(button.dashboard-control:is(:hover, :active)) {
      --button-fill: var(--ink);
      color: var(--surface);
      background: transparent;
    }
    .dashboard :global(button.dashboard-control)::before,
    .dashboard :global(button.dashboard-control)::after {
      --step: 1px;
      content: '';
      pointer-events: none;
      position: absolute;
      z-index: -1;
      clip-path: polygon(
        calc(2 * var(--step)) 0, calc(100% - 2 * var(--step)) 0,
        calc(100% - 2 * var(--step)) var(--step), calc(100% - var(--step)) var(--step),
        calc(100% - var(--step)) calc(2 * var(--step)), 100% calc(2 * var(--step)),
        100% calc(100% - 2 * var(--step)), calc(100% - var(--step)) calc(100% - 2 * var(--step)),
        calc(100% - var(--step)) calc(100% - var(--step)), calc(100% - 2 * var(--step)) calc(100% - var(--step)),
        calc(100% - 2 * var(--step)) 100%, calc(2 * var(--step)) 100%,
        calc(2 * var(--step)) calc(100% - var(--step)), var(--step) calc(100% - var(--step)),
        var(--step) calc(100% - 2 * var(--step)), 0 calc(100% - 2 * var(--step)),
        0 calc(2 * var(--step)), var(--step) calc(2 * var(--step)),
        var(--step) var(--step), calc(2 * var(--step)) var(--step)
      );
    }
    .dashboard :global(button.dashboard-control)::before { inset: -1px; background: var(--ink); }
    .dashboard :global(button.dashboard-control)::after {
      inset: 0;
      background: var(--button-fill);
      transition: background-color var(--motion-hover) ease-in-out;
    }
  }
  .typewriter-still { image-rendering: pixelated; }
  @media (max-width: 635px) {
    .dashboard-classic { grid-template-columns: minmax(0, 1fr); }
    .dashboard-side { border-inline-end: 0; padding-inline-end: 0; }
  }
  @media (forced-colors: active) { .typewriter-still { display: none; } }
  .page.sessions-layout { max-width: 952px; margin-inline: auto; }
  main.sessions-main { padding-top: 11px; }
  .sessions-title { box-sizing: border-box; display: flex; align-items: center; gap: 13px; min-height: 78px; padding-bottom: 8px; }
  .sessions-page h1 { font: 800 38px/1 var(--font-display); margin: 0; }
  .sessions-title small { margin-inline-start: auto; color: var(--accent); font-size: 12px; }
  @media (max-width: 635px) {
    .sessions-title { min-height: 56px; }
    .sessions-page h1 { font-size: 32px; }
  }
  .launch-action {
    min-height: 29px;
    padding: 4px 9px;
    border: 1px solid var(--accent);
    border-radius: var(--radius-control);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 700;
  }
  .launch-action img { flex: none; }
  .launch-action[aria-disabled='true'] { cursor: wait; }
  .launch-status { flex-basis: 100%; margin: 0; }
  .launch-status:empty { display: none; }
  .launch-action:not([aria-disabled='true']):is(:hover, :active) {
    background: var(--ink); color: var(--surface); border-color: var(--ink);
  }
  @media (forced-colors: active) {
    .launch-action { border-color: ButtonText; color: ButtonText; }
  }

  .with-settings { flex-direction: row; }
  .settings-categories { flex: none; width: 196px; box-sizing: border-box; padding: 16px 0; background: var(--rail); border-right: 1px solid var(--divider); }
  .settings-categories a {
    display: flex; align-items: center; gap: 8px; min-height: 40px; box-sizing: border-box;
    border-left: 2px solid transparent; padding: 8px 16px; text-decoration: none; color: var(--ink);
    transition: background-color 280ms ease, color 280ms ease;
  }
  .settings-categories svg { flex: none; }
  .settings-categories a[aria-current] { background: var(--selected); border-left-color: var(--accent); }
  .settings-categories a:is(:hover, :active) { background: var(--accent); color: var(--on-accent); }
  .settings-categories a:active { transform: translateY(1px); }
  .settings-categories a:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
  .settings-categories a:is(:hover, :active):focus-visible { outline-color: var(--on-accent); }
  .settings-title { display: flex; align-items: start; gap: 9px; min-height: 56px; }
  .settings-title :global(h1.settings-print) { min-width: 0; margin-top: 7px; }
  .settings-return { margin-bottom: 8px; }
  .settings-compact { display: none; }
  @media (max-width: 635px) {
    .settings-categories { display: none; }
    .settings-compact { display: flex; align-items: center; gap: 8px; margin-block: 10px; }
    .settings-compact select { min-width: 0; max-width: 100%; font: inherit; }
  }
  @media (prefers-reduced-motion: reduce) {
    .settings-categories a { transition: none; }
  }
  @media (forced-colors: active) {
    .settings-categories a[aria-current] { border-left-color: Highlight; font-weight: bold; }
    .settings-categories a:focus-visible { outline-color: Highlight; }
  }
  .page-heading { padding-bottom: 16px; border-bottom: 1px solid var(--divider); }
  @media (forced-colors: none) {
    .page-heading, .rule-row, .palette-picker, .effect-preference { position: relative; border-color: transparent; }
    .page-heading::after, .rule-row::before, .palette-picker::after, .effect-preference::after {
      content: ''; position: absolute; inset-inline: 0; height: 3px; pointer-events: none;
      background: var(--muted);
      -webkit-mask: url('./assets/ink-rule.svg') repeat-x left center / 223px 3px;
      mask: url('./assets/ink-rule.svg') repeat-x left center / 223px 3px;
    }
    .page-heading::after, .palette-picker::after, .effect-preference::after { bottom: -1px; }
    .rule-row::before { top: -1px; }
    .palette-picker:nth-of-type(even)::after, .effect-preference:nth-of-type(even)::after { mask-position: -67px center; -webkit-mask-position: -67px center; }
  }
  h1, h2, p { margin: 0; }
  h1 { font-size: 28px; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
  .site-heading h1 { font: 800 50px/.98 var(--font-display); --toner-sweep-width: 72px; }
  .site-heading h1 > span { display: block; }
  h1:focus { outline: none; }
  .statistics-title { display: flex; align-items: center; gap: 9px; }
  .statistics-title :is(h1, h2) { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .statistics-title h1 { font: 800 36px/1 var(--font-display); }
  .screen-time-title h2 { font-size: 20px; }
  .screen-time-title { --title-model-size: 56px; }
  .site-title-row { padding-bottom: 12px; }
  .site-heading {
    display: grid; grid-template-columns: 80px minmax(0, 1fr);
    grid-template-rows: minmax(62px, auto) auto; align-items: center; column-gap: 12px;
  }
  .site-title-mark { position: relative; align-self: start; margin-top: 31px; height: 0; --title-model-size: 74px; }
  .site-title-mark > * { position: absolute; left: 50%; transform: translate(-50%, -50%); }
  .site-title-mark {
    --youtube-red: #e42020; --site-white: #ffffff; --reddit-orange: #f34b16;
    --camera-body: #c5a086; --camera-trim: #343248; --camera-lens: #254c7f;
    --camera-base: #e8d9b9; --camera-rim: #6395ab; --camera-detail: #c34a49;
    --facebook-blue: #1877f2; --whatsapp-green: #25b967;
    --google-blue: #4285f4; --google-red: #ea4335; --google-yellow: #fbbc05; --google-green: #34a853;
  }
  .site-title-model:has(:global([data-title-rendered])) + .site-mark { display: none; }
  @media (forced-colors: active) {
    .site-title-model { display: none; }
    .site-title-mark .site-mark { display: grid; color: CanvasText; }
  }
  h2, legend { font-size: 15px; font-weight: 700; }
  p { margin-top: 4px; font-size: 15px; color: var(--muted); overflow-wrap: anywhere; }
  .host { grid-column: 2; margin-top: -3px; font-family: var(--font-code); font-size: 14px; letter-spacing: .03em; }
  .details, fieldset { margin-top: 16px; }
  .access-row { margin-top: 8px; display: flex; align-items: center; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; }
  .connection { display: flex; align-items: center; gap: 6px; }
  .origins { font-family: var(--font-code); font-size: 13px; }
  .browser-error { position: relative; color: var(--error); }
  .rule-row { border-block-start: 1px solid var(--divider); padding-block-start: 12px; }
  .rule-heading { position: relative; display: flex; align-items: center; gap: 4px; }
  .rule-info {
    display: grid; place-items: center; inline-size: 28px; block-size: 28px;
    padding: 0; background: transparent; font: inherit; line-height: 1;
  }
  .rule-info span {
    display: grid; place-items: center; inline-size: 16px; block-size: 16px;
    border: 1px solid currentColor; border-radius: 50%; font-size: 12px;
  }
  .rule-info:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  @media (forced-colors: active) {
    .rule-info { forced-color-adjust: none; color: CanvasText; }
    .rule-info:not(:disabled):is(:hover, :active) { background: Highlight; color: HighlightText; }
    .rule-info:focus-visible { outline-color: Highlight; }
  }
  .rule-heading [role='tooltip'] {
    /* Overlap the trigger edge so hit-test rounding cannot break hover. */
    position: absolute; z-index: 2; inset-block-start: calc(100% - 1px); inset-inline-start: 0; box-sizing: border-box;
    max-width: min(32ch, 100%); padding: 6px 8px; border: 1px solid var(--edge);
    border-radius: var(--radius-control); background: var(--surface); color: var(--ink); font-size: 12px;
  }
  .connection span { width: 5px; height: 5px; flex: none; border-radius: 50%; background: var(--secondary); }
  .access-row p { font-size: 13px; margin-block: 0; }
  .access-row .outline { min-height: 30px; }
  .outline { min-height: 36px; border: 1px solid var(--edge); border-radius: var(--radius-control); padding-inline: 10px; background: var(--surface); }
  button:disabled { color: var(--muted); cursor: default; }
  fieldset { border: 0; padding: 0; min-width: 0; }
  legend { padding: 0; margin-bottom: 8px; }
  .appearances { position: relative; display: flex; width: fit-content; max-width: 100%; }
  .appearances label { position: relative; display: flex; align-items: center; min-height: 36px; padding: 4px 16px; border: 1px solid var(--edge); font-size: 14px; cursor: pointer; }
  @media (forced-colors: none) {
    .appearances::before, .outline::before {
      content: ''; position: absolute; inset: -2px; pointer-events: none; border: 2px solid var(--ink);
      border-radius: inherit;
      -webkit-mask: url('./assets/ink-rule.svg') repeat left center / 223px 2px;
      mask: url('./assets/ink-rule.svg') repeat left center / 223px 2px;
    }
    .appearances::before { border-radius: var(--radius-control); }
    .outline { position: relative; }
  }
  .appearances label:first-child { border-radius: var(--radius-control) 0 0 var(--radius-control); }
  .appearances label:last-child { border-radius: 0 var(--radius-control) var(--radius-control) 0; }
  .appearances label + label { border-inline-start: 0; }
  .appearances label:has(:checked):not(:hover, :active) { background: var(--selected); }
  .appearances label:focus-within { z-index: 1; outline: 2px solid var(--accent); outline-offset: 3px; }
  .appearances input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; width: 100%; height: 100%; }

  :global(html[data-theme-update]) button,
  :global(html[data-theme-update]) .appearances label { transition: none; }

  .palette-picker { position: relative; }
  .palette-picker, .effect-preference { border-block-end: 1px solid var(--divider); }
  .appearances + .palette-picker { margin-block-start: 12px; }
  .palette-trigger {
    width: 100%;
    min-height: 44px;
    justify-content: space-between;
    flex-wrap: wrap;
    padding: 6px 8px;
    font-size: 14px;
    color: var(--ink);
  }
  .palette-trigger:focus-visible { outline-offset: -2px; }
  .palette-trigger:is(:hover, :active):focus-visible { outline-color: var(--on-accent); }
  .palette-trigger[aria-expanded='true'] svg { transform: rotate(180deg); }
  .palette-value { display: inline-flex; align-items: center; gap: 8px; }
  .swatches { display: inline-flex; flex: none; width: 55px; height: 14px; border: 1px solid var(--edge); }
  .swatches i { flex: 1; }
  [data-swatch$='-light'] i:nth-child(1) { background: var(--light-paper); }
  [data-swatch$='-light'] i:nth-child(2) { background: var(--light-rail); }
  [data-swatch$='-light'] i:nth-child(3) { background: var(--light-ink); }
  [data-swatch$='-light'] i:nth-child(4) { background: var(--light-accent); }
  [data-swatch$='-light'] i:nth-child(5) { background: var(--light-secondary); }
  [data-swatch$='-dark'] i:nth-child(1) { background: var(--dark-paper); }
  [data-swatch$='-dark'] i:nth-child(2) { background: var(--dark-rail); }
  [data-swatch$='-dark'] i:nth-child(3) { background: var(--dark-ink); }
  [data-swatch$='-dark'] i:nth-child(4) { background: var(--dark-accent); }
  [data-swatch$='-dark'] i:nth-child(5) { background: var(--dark-secondary); }
  .palette-options { position: absolute; z-index: 5; right: 0; top: 100%; box-sizing: border-box; width: min(235px, 100%); margin: 0; padding: 4px; border: 1px solid var(--edge); background: var(--surface); }
  .palette-options[hidden] { display: none; }
  .palette-option { width: 100%; min-height: 36px; display: flex; align-items: center; gap: 8px; padding: 4px 8px; text-align: left; color: var(--ink); background: transparent; }
  .palette-option:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; background: var(--selected); }
  .palette-check { margin-inline-start: auto; }
  .preference {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding-inline: 8px;
    font-size: 14px;
    cursor: pointer;
  }
  .preference:hover { text-decoration: underline; text-underline-offset: 3px; }
  .preference input { flex: none; margin: 0; accent-color: var(--accent); cursor: pointer; }
  .site-grayscale { padding-inline: 0; line-height: 20px; min-height: 24px; }
  .site-grayscale input { inline-size: 16px; block-size: 16px; }
  .accessibility-seconds { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .accessibility-seconds input { width: 6em; min-height: 36px; padding: 4px 8px; border: 1px solid var(--edge); border-radius: var(--radius-control); background: var(--surface); color: var(--ink); font: inherit; }
  .accessibility-seconds + p { margin-bottom: 8px; }
  form .outline { margin-top: 12px; }
  .choice-mark { display: none; }
  @media (forced-colors: none) {
    .preference { position: relative; }
    .preference input { position: absolute; inline-size: 16px; block-size: 16px; opacity: 0; }
    .choice-mark {
      display: grid; place-items: center; flex: none; box-sizing: border-box;
      inline-size: 16px; block-size: 16px; border: 1px solid var(--ink);
      background: var(--surface); pointer-events: none;
    }
    .preference input:checked + .choice-mark { background: var(--ink); }
    .preference input:checked + .choice-mark::after { content: ''; display: block; background: var(--surface); }
    .preference input[type='checkbox']:checked + .choice-mark::after {
      inline-size: 10px; block-size: 9px; clip-path: polygon(0 45%, 18% 27%, 39% 51%, 81% 4%, 100% 22%, 39% 92%);
    }
    .preference input:focus-visible + .choice-mark { outline: 2px solid var(--accent); outline-offset: 3px; }
    .preference input:disabled + .choice-mark { opacity: .55; }
    .preference:has(input:disabled) { cursor: default; }
  }
  .dashboard-edit-row .preference { min-height: 32px; padding-inline: 0; font-size: inherit; }
  .dashboard-edit-row .preference input { inline-size: 13px; block-size: 13px; }
  @media (forced-colors: none) {
    .dashboard-edit-row .choice-mark {
      inline-size: 13px; block-size: 13px; border-radius: var(--radius-control); background: var(--canvas);
    }
    .dashboard-edit-row .preference input:checked + .choice-mark { border-color: var(--accent); background: var(--accent); }
    .dashboard-edit-row .preference input:checked + .choice-mark::after { background: var(--on-accent); }
  }

  @media (min-width: 636px) {
    .shell { height: 100dvh; }
    .toolbar { flex: none; }
    .workspace { min-height: 0; }
    .with-library { grid-template-rows: minmax(0, 1fr); }
    .library > ul, .with-library > main { overflow: auto; }
    .library-action { flex-shrink: 0; }
  }

  @media (max-width: 635px) {
    .toolbar { --home-target: 112px; }
    nav .brand { font-size: 21px; }
    .with-library { display: flex; flex-direction: column; }
    .library { padding: 8px 12px; border-inline-end: 0; border-bottom: 1px solid var(--divider); }
    .library h2 { padding-inline: 8px; }
    .library-action { margin-block-start: 8px; padding-inline: 8px; }
    .designate-trigger { width: fit-content; }
    ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 4px; }
    main { padding: 16px; }
    .site-heading h1 { font-size: 42px; }
    li button { gap: 8px; padding-inline: 8px; }
    .site-heading { grid-template-columns: 60px minmax(0, 1fr); grid-template-rows: minmax(48px, auto) auto; column-gap: 8px; }
    .site-title-mark { margin-top: 24px; --title-model-size: 56px; }
  }

  @media (max-width: 340px) {
    ul { grid-template-columns: minmax(0, 1fr); }
    .appearances label { padding-inline: 10px; }
  }

  @media (forced-colors: active) {
    .brand[aria-current]::after, .nav-items::after { forced-color-adjust: none; background: CanvasText; }
    button:not(:disabled, [aria-disabled='true']):is(:hover, :active), .appearances label:is(:hover, :active) {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }
    li button:is(:hover, :active) .site-mark { color: inherit; transition: none; }
    button:is(:disabled, [aria-disabled='true']) { color: GrayText; }
    button:focus-visible { outline-color: Highlight; }
    nav button:is(:hover, :active):focus-visible, li button:is(:hover, :active):focus-visible,
    .palette-trigger:is(:hover, :active):focus-visible, .palette-option:is(:hover, :active):focus-visible {
      outline-color: HighlightText;
    }
    li button[aria-pressed='true'], li button[aria-pressed='true']:is(:hover, :active) {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }
    li button[aria-pressed='true'] .site-mark { color: inherit; }
    li button[aria-pressed='true']:focus-visible { outline-color: HighlightText; }
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none) {
    @supports (background-clip: text) or (-webkit-background-clip: text) {
      .brand:is(:hover, :active) .toner-type { --sweep-ink: var(--on-accent); }
      .toner-type:hover {
        --sweep-width: var(--toner-sweep-width, 36px);
        color: transparent;
        background-color: var(--sweep-ink, var(--ink));
        background-image: url('./assets/toner-sweep.svg');
        background-repeat: no-repeat;
        background-size: var(--sweep-width) 100%;
        background-position: left calc(-1 * var(--sweep-width)) center;
        -webkit-background-clip: text;
        background-clip: text;
        animation: sweep-toner var(--motion-toner-sweep) steps(15, end);
      }
      .toner-type::selection { background: var(--accent); color: var(--on-accent); }
      @keyframes sweep-toner {
        to { background-position: right calc(-1 * var(--sweep-width)) center; }
      }
    }
  }
  button:not(:disabled, [aria-disabled='true']):active, .appearances label:active {
    --press-duration: var(--motion-press);
    transform: translateY(1px);
  }


  @media (prefers-reduced-motion: no-preference) {
    nav.move-indicator .nav-items::after { transition: transform var(--motion-interaction) var(--ease); }
    .reveal {
      transform-origin: top left;
      animation: settle var(--motion-view) var(--ease);
    }
    @keyframes settle {
      from { opacity: .65; transform: scale(.98); }
      to { opacity: 1; transform: scale(1); }
    }
    button, .appearances label {
      --press-duration: var(--motion-interaction);
      transition:
        background-color var(--motion-hover) ease-in-out,
        color var(--motion-hover) ease-in-out,
        transform var(--press-duration) var(--ease);
    }
    li .site-mark { transition: color var(--motion-hover) ease-in-out; }
  }
</style>
