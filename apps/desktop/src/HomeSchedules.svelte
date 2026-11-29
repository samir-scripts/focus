<script lang="ts">
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '@tauri-apps/api/event';
  import { onMount, tick, type Snippet } from 'svelte';
  import { dateLabel, localDate, moveMonth, occurrenceLabel } from './calendar';
  import CalendarPanel from './CalendarPanel.svelte';
  import PlannerAgenda from './PlannerAgenda.svelte';
  import { graceMessage } from './grace';
  import ScheduleDialog from './ScheduleDialog.svelte';
  import type { Schedule, ScheduleEntry, ScheduleOccurrence } from './schedules';

  let { calendar = false, sessions = false, launch, history }: {
    calendar?: boolean; sessions?: boolean; launch?: Snippet; history?: Snippet;
  } = $props();
  let selected = $state(localDate(new Date()));
  let month = $state(localDate(new Date()).slice(0, 7));
  let occurrences = $state<ScheduleOccurrence[]>([]);
  let available = $state<boolean>();
  let entries = $state<ScheduleEntry[]>([]);
  let loaded = $state(false);
  let now = $state(Date.now() / 1000);
  let next = $derived.by(() => {
    let first: ScheduleEntry | undefined;
    let at = Infinity;
    for (const entry of entries) {
      if (entry.nextAt !== null && entry.nextAt > now && entry.nextAt < at) {
        at = entry.nextAt;
        first = entry;
      }
    }
    return first;
  });
  let active = $state<Schedule>();
  let error = $state('');
  let removing = $state<string>();
  let add = $state<HTMLButtonElement>();
  let opener: HTMLButtonElement | undefined;
  let dayOpener: HTMLButtonElement | undefined;
  let agendaDay = $state<string>();
  let monthColumn = $state<HTMLDivElement>();
  let request = 0;

  async function refresh() {
    const current = ++request;
    try {
      const [result, dates] = await Promise.all([
        invoke<ScheduleEntry[]>('list_schedules'),
        calendar ? invoke<ScheduleOccurrence[]>('schedule_occurrences', {
          start: new Date(`${month}-01T00:00:00`).getTime() / 1000,
          end: new Date(`${moveMonth(month, 1)}-01T00:00:00`).getTime() / 1000,
        }) : [],
      ]);
      if (current === request) {
        const focusedEdit = sessions && document.activeElement instanceof HTMLButtonElement &&
          document.activeElement.matches('.schedule-edit') ? document.activeElement : sessions ? opener : undefined;
        now = Date.now() / 1000;
        loaded = true;
        entries = result;
        occurrences = dates;
        error = '';
        if (focusedEdit) {
          await tick();
          if (!focusedEdit.isConnected && document.activeElement === document.body) add?.focus();
        }
      }
    } catch {
      if (current === request) error = 'Could not load schedules.';
    }
  }

  onMount(() => {
    let current = true;
    let stop: (() => void) | undefined;
    void invoke<boolean>('scheduling_available').then(value => {
      if (!current) return;
      available = value;
      if (value) void refresh();
    }, () => { if (current) error = 'Could not check scheduling availability.'; });
    void listen('schedules-changed', () => { void refresh(); }).then(unlisten => {
      if (current) stop = unlisten;
      else unlisten();
    }, () => {});
    const refreshOnRestore = () => {
      if (available && document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', refreshOnRestore);
    window.addEventListener('focus', refreshOnRestore);
    const timer = setInterval(() => { if (available) void refresh(); }, 30_000);
    return () => {
      current = false;
      ++request;
      stop?.();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshOnRestore);
      window.removeEventListener('focus', refreshOnRestore);
    };
  });

  function create(day: string | undefined, source: HTMLButtonElement) {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 5, 0, 0);
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    opener = source;
    active = { id: crypto.randomUUID(), date: day ?? localDate(now), time, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, weekdays: null };
  }

  function edit(schedule: Schedule, source: HTMLButtonElement) {
    opener = source;
    active = { ...schedule, editing: true };
  }

  function navigate(next: string) {
    month = next;
    selected = `${next}-01`;
    occurrences = [];
    if (agendaDay) {
      dayOpener = undefined;
      agendaDay = selected;
    }
    if (available) void refresh();
  }

  function openDay(day: string, source: HTMLButtonElement) {
    selected = day;
    dayOpener = source;
    agendaDay = day;
  }

  async function closeAgenda() {
    agendaDay = undefined;
    await tick();
    if (dayOpener?.isConnected) dayOpener.focus();
    else monthColumn?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
  }

  async function close() {
    active = undefined;
    await tick();
    (opener?.isConnected ? opener : add)?.focus();
  }

  async function remove(id: string) {
    if (removing) return;
    removing = id;
    error = '';
    try {
      await invoke('delete_schedule', { id });
      await refresh();
      add?.focus();
    } catch {
      error = 'Could not remove this schedule. Try again.';
    } finally {
      removing = undefined;
    }
  }
</script>

{#if sessions}
  <section class="next-session dashboard-rule" aria-labelledby="next-session-heading">
    <div>
      <h2 id="next-session-heading">
        {#if !error && next?.nextAt != null}
          {@const at = new Date(next.nextAt * 1000)}
          {@const zone = next.schedule.zone}
          {@const day = new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: 'long' })}
          {@const sameDay = new Intl.DateTimeFormat('en-CA', { timeZone: zone, dateStyle: 'short' })}
          Next start · {sameDay.format(at) === sameDay.format(new Date(now * 1000)) ? 'Today' : day.format(at)} at {new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(at)}
        {:else}Next start{/if}
      </h2>
      {#if available === false || error}
        <p>Upcoming schedules are unavailable.</p>
      {:else if !loaded}
        <p>Loading schedules…</p>
      {:else if next?.nextAt != null}
        <p><small>{occurrenceLabel(next.nextAt, next.schedule.zone)}</small></p>
      {:else}
        <p>No upcoming session.</p>
      {/if}
    </div>
    <div class="next-actions">
      {@render launch?.()}
      {#if available}<button type="button" class="tactile-action" bind:this={add} onclick={(event) => create(undefined, event.currentTarget)}>New schedule</button>{/if}
    </div>
  </section>
{/if}

<div class:sessions-columns={sessions}>
<section class:calendar class:schedule-management={sessions} class:planner-open={agendaDay !== undefined}
  class:dashboard-rule={calendar && !agendaDay} aria-label={agendaDay ? 'Day planner' : undefined}
  aria-labelledby={agendaDay ? undefined : 'schedules-heading'}>
  <header hidden={agendaDay !== undefined}>
    <h2 id="schedules-heading" tabindex="-1">{calendar ? 'Calendar' : sessions ? 'Saved schedules' : 'Schedules'}</h2>
    {#if sessions && loaded && !error}<small>{entries.length} saved</small>{/if}
    {#if available && !calendar && !sessions}<button type="button" class="tactile-action" bind:this={add} onclick={(event) => create(undefined, event.currentTarget)}>New schedule</button>{/if}
  </header>
  {#if calendar}
    <div class="calendar-content">
      <div class="month-column" bind:this={monthColumn}>
        <CalendarPanel {month} {selected} {entries} {navigate} {openDay} create={available && !agendaDay ? create : undefined} />
      </div>
      {#if agendaDay}
        {#key agendaDay}<PlannerAgenda day={agendaDay} {occurrences} {edit} create={available ? create : undefined} back={closeAgenda} />{/key}
      {/if}
    </div>
  {:else if available}
    {#if loaded && entries.length === 0 && !error}<p>No scheduled starts yet.</p>{/if}
    <ul>
      {#each entries as { schedule, nextAt, outcome } (schedule.id)}
        {@const label = nextAt === null ? `${dateLabel(schedule.date, { dateStyle: 'medium' })} · ${schedule.time} · ${schedule.zone}` : occurrenceLabel(nextAt, schedule.zone)}
        {#snippet details()}
          {#if outcome && outcome !== 'started'}
            <p role="status">{outcome === 'notApproved' ? 'Use Start in Grace once and choose Allow in Grace, then schedule another start.' : graceMessage[outcome]}</p>
          {:else if nextAt === null}<p>This start was missed. Edit the schedule to choose a future time.</p>{/if}
        {/snippet}
        <li>
          {#if sessions}
            <time>{new Date(`2000-01-01T${schedule.time}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
            <div>
              <strong>{schedule.weekdays === null ? 'One time' : schedule.weekdays === 31 ? 'Weekdays' : 'Weekly'}</strong>
              <small>{schedule.weekdays === null ? dateLabel(schedule.date, { dateStyle: 'medium' }) :
                schedule.weekdays === 31 ? 'Mon – Fri' : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].filter((_, i) => (schedule.weekdays! & (1 << i)) !== 0).join(', ')}</small>
              {@render details()}
            </div>
            <button type="button" class="tactile-action schedule-edit" aria-label={`Edit ${label}`} onclick={(event) => edit(schedule, event.currentTarget)}>Edit</button>
          {:else}
            <div><strong>{label}</strong>{#if schedule.weekdays !== null}<small>Repeats weekly</small>{/if}{@render details()}</div>
            <div class="actions">
              <button type="button" class="tactile-action" aria-label={`Edit ${label}`} onclick={(event) => edit(schedule, event.currentTarget)}>Edit</button>
              <button type="button" class="tactile-action" aria-label={`Remove ${label}`} disabled={removing === schedule.id} onclick={() => remove(schedule.id)}>Remove</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="schedule-note">Keep Focus open for scheduled starts.</p>
  {:else if available === false}
    <p>Grace scheduling is available only on macOS.</p>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</section>
{#if sessions}{@render history?.()}{/if}
</div>

{#if active}<ScheduleDialog initial={active} {close} saved={() => { void tick().then(refresh); }}
  deletable={sessions && Boolean(active.editing)} />{/if}

<style>
  section { position: relative; margin-inline: 16px; border-top: 1px solid var(--edge); padding: 14px 9px; }
  section.next-session { margin: 0; padding: 9px 0; min-height: 64px; box-sizing: border-box; border-block: 1px solid var(--edge); display: flex; justify-content: space-between; align-items: center; gap: 12px; line-height: 1.2; }
  .next-session h2 { font-size: 15px; }
  .next-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 12px; }
  .next-actions button { min-height: 29px; }
  .sessions-columns { display: grid; grid-template-columns: 1.03fr 1fr; gap: 24px; padding-block: 18px; }
  section.calendar, section.schedule-management { margin-inline: 0; padding: 10px 0; }
  section.schedule-management { min-width: 0; border: 0; border-inline-end: 1px solid var(--edge); padding: 0 28px 0 0; }
  .schedule-management ul { margin: 0; }
  .schedule-management li { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; min-height: 66px; border: 0; border-bottom: 1px solid var(--edge); box-sizing: border-box; }
  .schedule-management time { color: var(--accent); font-weight: bold; }
  .schedule-management .schedule-note { margin-top: 8px; font-size: 13px; }
  @media (max-width: 635px) {
    section.next-session { flex-direction: column; align-items: flex-start; gap: 7px; }
    .next-actions { justify-content: flex-start; }
    .sessions-columns { grid-template-columns: minmax(0, 1fr); }
    section.schedule-management { border: 0; padding: 0; }
  }
  header[hidden] { display: none; }
  .planner-open { border-top: 0; }
  .planner-open .calendar-content { display: grid; grid-template-columns: minmax(180px, 30%) minmax(0, 1fr); gap: 24px; align-items: start; }
  .planner-open .month-column { border-inline-end: 1px solid var(--edge); padding-inline-end: 16px; }
  @media (max-width: 635px) {
    .planner-open .calendar-content { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .planner-open .month-column { padding-inline-end: 0; border-inline-end: 0; }
  }
  header, li, .actions { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; justify-content: space-between; }
  h2 { font-size: 19px; margin: 0; }
  p { margin: 4px 0 0; }
  small { display: block; }
  ul { list-style: none; padding: 0; margin: 12px 0 0; }
  li { border-top: 1px solid var(--edge); padding-block: 8px; }
  button { border: 1px solid var(--ink); border-radius: var(--radius-control); background: var(--surface); color: var(--ink); font: inherit; padding: 3px 9px; }
  header button { border-color: var(--accent); color: var(--accent); }
</style>
