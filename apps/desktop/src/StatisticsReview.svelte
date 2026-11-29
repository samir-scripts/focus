<script lang="ts">
  import SiteMark from '@focus/ui/SiteMark.svelte';

  const states = { populated: 'Populated', off: 'Off', empty: 'Enabled, empty', revoked: 'Access revoked' };
  const messages = { off: 'Screen Time tracking is off.', empty: 'No time recorded yet.', revoked: 'Screen Time access was revoked.' };
  let state = $state<keyof typeof states>('populated');
  const apps = [
    { name: 'Google Chrome', minutes: 62, mark: 'M2 3h16v14H2zm2 4v8h12V7z' },
    { name: 'Visual Studio Code', minutes: 34, mark: 'M2 3h16v14H2zm2 2v10h12V5z M6 7h8v2H6zm0 4h5v2H6z' },
    { name: 'Other apps', minutes: 12, mark: 'M2 2h7v7H2zm9 0h7v7h-7zM2 11h7v7H2zm9 0h7v7h-7z' },
  ];
  const sites = [
    { id: 'youtube', host: 'youtube.com', minutes: 12 },
    { id: 'reddit', host: 'reddit.com', minutes: 8 },
  ];
  const browser = apps[0];
  const total = apps.reduce((minutes, app) => minutes + app.minutes, 0);
  const detail = $props.id();
  let { heading, compact = false }: { heading: import('svelte').Snippet; compact?: boolean } = $props();
</script>

<div class="review-heading">
  {@render heading()}
  <div class="controls">
    <small>Sample data · development only</small>
    {#if !compact}
      <label for={`${detail}-state`}>Tracking fixture</label>
      <select id={`${detail}-state`} bind:value={state}>
        {#each Object.entries(states) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    {/if}
  </div>
</div>
{#if state === 'populated'}
  <div class="total">{Math.floor(total / 60)}h {total % 60}m</div>
  <small>Recorded in this sample day</small>
  <ul class="apps" aria-label="App time" role="list">
    {#each apps as app (app.name)}
      <li>
        <div class="row">
          <strong class="identity"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor" fill-rule="evenodd" shape-rendering="crispEdges"><path d={app.mark} /></svg>{app.name}</strong>
          <span>{app.minutes} min</span>
        </div>
        <div class="bar" style:width={`${app.minutes / browser.minutes * 100}%`} aria-hidden="true"></div>
      </li>
    {/each}
  </ul>
  {#if !compact}
  <div role="group" aria-labelledby={detail}>
    <small id={detail}>Website detail within {browser.name}’s {browser.minutes} min</small>
    <ul class="sites" role="list">
      {#each sites as site (site.id)}
        <li class="identity"><SiteMark id={site.id} size={18} /><span>{site.host} · {site.minutes} min</span></li>
      {/each}
    </ul>
  </div>
  {/if}
{:else}
  <p role="status">{messages[state]}</p>
{/if}

<style>
  .review-heading, .row, .identity, .sites, .controls { display: flex; align-items: center; }
  .review-heading, .row { justify-content: space-between; gap: 8px 16px; }
  .review-heading, .sites, .controls { flex-wrap: wrap; }
  .controls { gap: 6px; justify-content: end; font-size: .875rem; }
  .controls small { flex-basis: 100%; text-align: end; }
  select { font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--muted); max-width: 100%; }
  .total { font-family: var(--font-display); font-size: 2rem; font-weight: bold; }
  .apps, .sites { padding: 0; list-style: none; }
  .apps { max-width: 740px; margin: 0 0 6px; }
  .apps li { padding: 10px 0; border-bottom: 1px solid var(--divider); }
  .identity { gap: 7px; }
  .identity :global(svg) { flex: none; color: var(--accent); }
  .row > span { flex: none; }
  .bar { height: 8px; margin-top: 6px; background: var(--accent); }
  .sites { gap: 8px 20px; margin: 10px 0; font-size: .875rem; }
  @media (max-width: 635px) { .controls small { text-align: start; } }
  @media (forced-colors: active) { .bar { background: CanvasText; forced-color-adjust: none; } }
</style>
