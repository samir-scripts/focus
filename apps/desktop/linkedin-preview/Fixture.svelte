<script lang="ts">
  import SiteMark from '@focus/ui/SiteMark.svelte';
  import catalog from '../../extension/src/sites/catalog.json';
  import LinkedInFeedPreview from '../src/LinkedInFeedPreview.svelte';

  let suggested = $state(false);
  let news = $state(false);
  let grayscale = $state(false);
  const scopeId = $props.id();
</script>


<div class="workspace">
  <header class="toolbar">focus.</header>
  <aside class="library" aria-label="Site Library">
    <strong>Site Library</strong>
    <ul>
      {#each catalog as site (site.id)}
        <li class:selected={site.id === 'linkedin'}><SiteMark id={site.id} sites /><div>{site.label}<small>{site.hosts[0].replace(/^www\./, '')}</small></div></li>
      {/each}
    </ul>
  </aside>
  <main>
    <header class="identity">
      <SiteMark id="linkedin" size={42} sites />
      <div><h1>LinkedIn</h1><span>linkedin.com</span></div>
    </header>
    <section class="access" aria-label="Browser access"><strong>Browser access</strong><p>Fixture only · No browser connection</p></section>
    <fieldset>
      <legend>Content rules</legend>
      <details>
        <summary aria-label="Rule scope">i</summary>
        <p>Rules apply in browser profiles with access to the exact site address.</p>
      </details>
      <label><input type="checkbox" bind:checked={grayscale} /> Grayscale</label>
      <label>
        <input type="checkbox" aria-labelledby={`${scopeId}-suggested-label`} aria-describedby={`${scopeId}-suggested`} bind:checked={suggested} />
        <span><strong id={`${scopeId}-suggested-label`}>Hide suggested feed posts</strong><small id={`${scopeId}-suggested`}>Hide Home posts with the Suggested header.</small></span>
      </label>
      <label>
        <input type="checkbox" aria-labelledby={`${scopeId}-news-label`} aria-describedby={`${scopeId}-news`} bind:checked={news} />
        <span><strong id={`${scopeId}-news-label`}>Hide LinkedIn News</strong><small id={`${scopeId}-news`}>Hide the editorial News panel on Home.</small></span>
      </label>
    </fieldset>
    <LinkedInFeedPreview hideNews={news} hideSuggested={suggested} {grayscale} />
  </main>
</div>

<style>
  .workspace { min-height: 100vh; display: grid; grid-template: auto 1fr / 196px minmax(0, 1fr); color: var(--ink); background: var(--canvas); font: 15px/1.32 var(--font-ui); }
  .toolbar { grid-column: 1 / -1; text-align: center; background: var(--rail); border-bottom: 1px solid var(--divider); font: 700 26px/45px var(--font-wordmark); }
  .library { background: var(--rail); border-right: 1px solid var(--divider); padding-top: 16px; }
  .library > strong { padding-inline: 13px; }
  ul { padding: 0; margin: 6px 0; list-style: none; }
  li { display: flex; align-items: center; gap: 10px; padding: 6px 13px; }
  li.selected { background: var(--selected); font-weight: 700; }
  li small { font-weight: 400; }
  main { padding: 24px; min-width: 0; }
  .identity { display: flex; align-items: center; gap: 20px; padding: 8px 12px 12px; }
  h1, p { margin: 0; }
  h1 { font: 800 42px/1.15 var(--font-display); }
  .access, fieldset { border-top: 1px solid var(--divider); padding-block: 14px; }
  .access p { margin-top: 4px; color: var(--muted); }
  fieldset { border-inline: 0; border-bottom: 0; margin: 0; padding-inline: 0; position: relative; }
  legend { float: left; font-weight: 700; padding: 0; }
  details { margin-left: 7px; display: inline-block; vertical-align: top; }
  summary { display: block; cursor: pointer; border: 1px solid currentColor; color: var(--accent); border-radius: 50%; width: 14px; text-align: center; font: 700 11px/14px var(--font-ui); }
  details p { position: absolute; z-index: 1; max-width: 24ch; padding: 6px; border: 1px solid var(--edge); background: var(--surface); }
  label { display: flex; align-items: start; gap: 7px; margin: 4px 8px 8px; width: fit-content; cursor: pointer; }
  label:first-of-type { clear: both; margin-bottom: 12px; }
  label input { appearance: none; flex: none; display: grid; place-items: center; box-sizing: border-box; width: 15px; height: 15px; margin: 2px 0 0; border: 1px solid var(--edge); background: var(--surface); color: var(--ink); cursor: inherit; }
  label input:checked::after { content: ''; width: 7px; height: 4px; margin-top: -2px; border: solid currentColor; border-width: 0 0 2px 2px; transform: rotate(-45deg); }
  :is(input, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  small { display: block; font-size: 12px; }
  @media (max-width: 635px) {
    .workspace { grid-template-columns: minmax(0, 1fr); }
    .library { border-right: 0; border-bottom: 1px solid var(--divider); }
    ul { display: flex; flex-wrap: wrap; }
    li:not(.selected) { display: none; }
    main { padding: 14px; }
  }
</style>
