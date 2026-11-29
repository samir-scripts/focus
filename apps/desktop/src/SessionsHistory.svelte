<script lang="ts">
  import { onDestroy } from 'svelte';
  import { sessionWeekView, type SessionWeek } from './sessionWeek';
  let { week, paused = false }: { week?: SessionWeek; paused?: boolean } = $props();
  const labels = ['Work', 'Short break', 'Long break', 'Pauses'];
  const inks = ['work', 'short', 'long', 'pauses'];
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const format = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  let view = $derived(week && sessionWeekView(week));
  let picked = $state<number>();
  let selected = $derived(picked ?? view?.index ?? 0);
  let open = $state(false);
  let inspected = $state(0);
  let sliding = $state(false);
  let inspectedColumn = $derived(view?.columns[inspected]);
  let position = $state('0px');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chart = $state<HTMLDivElement>();

  function show(index: number) {
    clearTimeout(timer);
    sliding = open && inspected !== index;
    inspected = index;
    const width = chart?.clientWidth ?? 0;
    const half = Math.min(212, width) / 2;
    position = `${Math.max(0, Math.min(width - 2 * half, width * (index + 0.5) / 7 - half))}px`;
    open = true;
  }
  function hide() {
    clearTimeout(timer);
    sliding = false;
    open = false;
  }
  function dismissLater() {
    clearTimeout(timer);
    timer = setTimeout(hide, 160);
  }
  onDestroy(() => clearTimeout(timer));
</script>

<svelte:window onkeydown={(event) => { if (event.key === 'Escape') hide(); }} onresize={hide} />
<section class="history" aria-labelledby="work-streak">
  <h2 id="work-streak">Work streak</h2>
  {#if view}
    {@const active = view.columns[selected]}
    {#if view.streak !== null}
      <p class="streak"><strong>{view.streak} {view.streak === 1 ? 'day' : 'days'}</strong> in a row</p>
    {:else}
      <p>Not enough completed history to establish a streak.</p>
    {/if}
    <div class="barchart" class:paused bind:this={chart} role="group" aria-label="Time in session" onpointerleave={dismissLater} onpointerenter={() => clearTimeout(timer)}>
      <div class="chart-head"><b>Time in session</b><small>Minutes this week</small></div>
      <div class="bars" role="group" aria-label="Daily time in session">
        {#each view.columns as column, index (column.date)}
          {@const name = `${weekdays[index]}, ${format.format(new Date(column.date))}`}
          <button class="daybar" type="button" disabled={!column.day}
            aria-label={column.day ? `${name}, ${column.total} minutes, ${labels.map((label, i) => `${label} ${column.day?.minutes[i]} minutes`).join(', ')}` : `${name}, upcoming`}
            aria-pressed={column.day ? index === selected : undefined}
            onpointerenter={(event) => { if (column.day && event.pointerType !== 'touch') show(index); }}
            onfocus={() => show(index)} onblur={hide} onclick={() => { picked = index; show(index); }}>
            <strong>{column.total ?? '–'}</strong>
            <span class="plot"><span class="fillbar" style:height={`${view.maximum ? (column.total ?? 0) / view.maximum * 100 : 0}%`}></span></span>
            <span class="daylabel">{weekdays[index]}</span>
          </button>
        {/each}
      </div>
      {#if inspectedColumn?.day}
        <div class="breaktip" class:open class:sliding role="tooltip" aria-hidden={!open} style:left={position}>
          <div class="tiphead"><b class="tipdate"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path fill-rule="evenodd" d="M3 1h2v2h6V1h2v2h2v12H1V3h2zm0 6v6h10V7z"/><path d="M4 8h2v2H4zm3 0h2v2H7zm3 0h2v2h-2zm-6 3h2v1H4zm3 0h2v1H7z"/></svg>{weekdays[inspected]}, {format.format(new Date(inspectedColumn.date))}</b><b>{inspectedColumn.total} min</b></div>
          <div class="mix" aria-hidden="true">
            {#each inspectedColumn.day.minutes as value, i (inks[i])}
              <i style:flex={value} style:--chip={`var(--${inks[i]})`}></i>
            {/each}
          </div>
          {#each labels as label, i (label)}
            <div class="kind"><span><i aria-hidden="true" style:--chip={`var(--${inks[i]})`}></i>{label}</span><b>{inspectedColumn.day.minutes[i]} min</b></div>
          {/each}
        </div>
      {/if}
    </div>
    <div class="section-title"><h3>Completed sessions</h3><small>{weekdays[selected]}, {format.format(new Date(active.date))}</small></div>
    {#each active.day?.rounds ?? [] as round (round.id)}
      <div class="round"><span>{round.range}</span><b>{round.minutes} min</b></div>
    {:else}
      <p>No completed rounds this day.</p>
    {/each}
  {:else}
    <p class="unavailable">Completed work history is unavailable from Grace.</p>
    <h3>Completed sessions</h3>
    <small>A streak can be shown once completed rounds are available.</small>
  {/if}
</section>

<style>
  .history { min-width: 0; }
  h2, h3, p { margin: 0; }
  h2 { font-size: 19px; }
  h3 { font-size: 16px; }
  .unavailable { margin: 16px 0 12px; }
  .streak { margin-top: 5px; }
  .streak strong { color: var(--accent); font: 32px/1 var(--font-display); }
  .barchart { position: relative; margin: 10px 0 14px; --work: var(--accent); --short: #38725c; --long: #9c446d; --pauses: #92631f; }
  :global(html[data-theme='dark']) .barchart { --short: #93d2b8; --long: #fa9ac8; --pauses: #edc47e; }
  @media (prefers-color-scheme: dark) {
    :global(html[data-theme='system']) .barchart { --short: #93d2b8; --long: #fa9ac8; --pauses: #edc47e; }
  }
  .chart-head, .tiphead, .kind, .section-title, .round { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
  .chart-head { margin: 12px 0; font-size: 13px; }
  .chart-head small { font-size: 11px; }
  .bars { position: relative; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .bars::before { content: ''; position: absolute; inset: auto 0 24px; border-bottom: 1px solid var(--edge); }
  .daybar { position: relative; display: grid; grid-template-rows: 16px 81px 24px; align-items: end; justify-items: center; color: var(--ink); background: transparent; border: 0; border-radius: 0; padding: 0; min-width: 0; font: inherit; font-size: 12px; transform: none; }
  .daybar:enabled:hover, .daybar:focus-visible { background: var(--rail); }
  .daybar:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; z-index: 1; }
  .daybar:disabled { opacity: .6; }
  .daybar strong, .round b { color: var(--accent); }
  .daylabel { align-self: stretch; display: grid; place-items: center; }
  .daybar[aria-pressed=true] .daylabel { border-bottom: 2px solid var(--accent); font-weight: bold; }
  .plot { display: flex; align-items: end; height: 100%; width: min(23px, 70%); }
  .fillbar { display: block; width: 100%; background: var(--work); }
  .daybar:enabled:hover .fillbar:not([style='height: 0%;']), .daybar:focus-visible .fillbar:not([style='height: 0%;']) { outline: 1px solid var(--ink); outline-offset: 1px; }
  .breaktip { position: absolute; z-index: 5; bottom: 128px; width: min(212px, 100%); box-sizing: border-box; padding: 9px 12px 10px; background: var(--surface); color: var(--ink); border: 1px solid var(--edge); border-radius: 3px; font-size: 13px; line-height: 1.35; opacity: 0; transform: translateY(4px); pointer-events: none; transition: opacity 120ms ease-out, transform 120ms ease-out; }
  .breaktip.open { opacity: 1; transform: none; pointer-events: auto; transition: opacity 150ms var(--ease), transform 150ms var(--ease); }
  .breaktip.open.sliding { transition: opacity 150ms var(--ease), transform 150ms var(--ease), left 150ms var(--ease); }
  .tiphead { padding-bottom: 6px; border-bottom: 1px solid var(--edge); }
  .tipdate, .kind span { display: flex; align-items: center; gap: 6px; }
  .tipdate svg { color: var(--accent); }
  .kind { padding-top: 2px; }
  .kind i { width: 10px; height: 10px; }
  .mix { display: flex; height: 5px; margin: 7px 0; }
  i { background: var(--chip); }
  .round { padding: 7px 0; border-bottom: 1px solid var(--edge); }
  .paused .breaktip, .paused .breaktip.open.sliding { transition: none; }
  @media (prefers-reduced-motion: reduce) { .breaktip, .breaktip.open, .breaktip.open.sliding { transition: none; } }
  @media (forced-colors: active) {
    .fillbar, .kind i, .mix i { forced-color-adjust: none; background: ButtonText; }
    .daybar[aria-pressed=true] .daylabel { border-color: Highlight; }
  }
</style>
