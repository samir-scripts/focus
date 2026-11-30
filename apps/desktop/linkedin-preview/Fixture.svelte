<script lang="ts">
  import SiteMark from '@focus/ui/SiteMark.svelte';
  import catalog from '../../extension/src/sites/catalog.json';

  let suggested = $state(false);
  let news = $state(false);
  let grayscale = $state(false);
  const views = ['Before', 'With rules'] as const;
  let view = $state<(typeof views)[number]>('Before');
  const scopeId = $props.id();
</script>

{#snippet avatar(alternate = false)}
  <svg class="avatar" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect width="16" height="16" fill="#c4d8de" />
    <path fill="#374855" d="M2 16v-3h2v-1h3v-2h3v2h3v1h2v3z" />
    <path fill="#d39a78" d="M5 5h6v4h-1v2H7V9H5z" />
    <path fill={alternate ? '#403834' : '#553b32'} d={alternate ? 'M4 8V4h1V2h5v1h2v6h-2V5H8v1H5v2z' : 'M4 7V4h2V2h4v1h2v4h-2V5H6v2z'} />
  </svg>
{/snippet}

{#snippet landscape(id: string)}
  <!-- Original landscape from the approved slice-4 Sites proof. -->
  <svg class="landscape" viewBox="0 0 240 72" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">
    <defs><pattern {id} patternUnits="userSpaceOnUse" width="4" height="4"><path fill="#515270" d="M0 0h1v1H0zM2 2h1v1H2z" /></pattern></defs>
    <rect width="240" height="72" fill="#e4cfce" />
    <path fill="#fff0cb" d="M162 10h8v2h3v4h2v7h-2v4h-3v2h-8v-2h-3v-4h-2v-7h2v-4h3z" />
    <path fill="#c99eb0" d="M0 39h12v-5h10v-5h9v-6h6v-4h4v4h6v4h5v6h9v4h12v-5h11v-6h7v-7h6v-6h5v-3h4v6h5v8h8v5h7v5h11v5h10v-5h9v-6h9v-6h9v4h7v5h7v4h10v3h9v-5h12v-5h10v-5h8v48H0z" />
    <path fill={`url(#${id})`} opacity=".5" d="M0 43 38 22l24 18 43-27 30 28 37-16 37 13 31-12v28H0Z" />
    <path fill="#8c7498" d="M0 46q29-15 62-5t66 0q37-9 60 1t52-3v33H0z" />
    <path fill="#515270" d="M0 57q43-15 83-6t79-1q35-5 78 4v18H0z" />
    <path fill="#e9dcc6" d="M105 42q28 1 17 6t14 7q18 3 0 9l-10 8H98q9-8 26-12t-5-8q-11-3 0-6z" />
    {#each [6, 18, 38, 195, 208, 229] as x, i (x)}
      <path transform={`translate(${x} ${50 + i % 3 * 3})`} fill="#515270" d="M0-16h2v4h2v3h2v2H4v1h3v3h2v2H3v4H1v-4h-6v-2h2v-3h2v-1h-2v-2h2v-3h1z" />
    {/each}
  </svg>
{/snippet}

{#snippet post(recommended: boolean)}
  <article class="paper">
    {#if recommended}<div class="flag">Suggested</div>{/if}
    <div class="person">
      {@render avatar(recommended)}
      <div><strong>{recommended ? 'Fieldwork Studio' : 'Anika Shah'}</strong><small>{recommended ? 'Design studio · 2h' : 'Product designer · 1st'}</small></div>
    </div>
    <p>{recommended ? 'A look inside our new field guide to accessible maps.' : 'Our accessibility checklist is ready for design review.'}</p>
    {#if recommended}<div class="cover">{@render landscape(`${scopeId}-cover`)}</div>{/if}
    <div class="actions"><span>Like</span><span>Comment</span><span>Repost</span></div>
  </article>
{/snippet}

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
        <input type="checkbox" aria-labelledby={`${scopeId}-suggested-label`} aria-describedby={`${scopeId}-suggested`} bind:checked={suggested} onchange={(event) => { if (event.currentTarget.checked) view = 'With rules'; }} />
        <span><strong id={`${scopeId}-suggested-label`}>Hide suggested feed posts</strong><small id={`${scopeId}-suggested`}>Hide Home posts with the Suggested header.</small></span>
      </label>
      <label>
        <input type="checkbox" aria-labelledby={`${scopeId}-news-label`} aria-describedby={`${scopeId}-news`} bind:checked={news} onchange={(event) => { if (event.currentTarget.checked) view = 'With rules'; }} />
        <span><strong id={`${scopeId}-news-label`}>Hide LinkedIn News</strong><small id={`${scopeId}-news`}>Hide the editorial News panel on Home.</small></span>
      </label>
    </fieldset>
    <section class="preview" aria-label="Feed preview">
      <header><h2>Feed preview</h2><small>Illustrative sample content</small></header>
      <div class="compare" role="group" aria-label="Compare previews">
        {#each views as option (option)}
          <button type="button" aria-pressed={view === option} onclick={() => { view = option; }}>{option}</button>
        {/each}
      </div>
      <section class="feed" aria-label="LinkedIn Home sample" style:filter={view === 'With rules' && grayscale ? 'grayscale(1)' : undefined}>
        <div class="feed-header">
          <strong class="brand" aria-hidden="true">in</strong><span class="search">Search</span>
          <div class="feed-nav"><b>Home</b><span>My Network</span><span>Jobs</span><span>Messaging</span></div>
          {@render avatar(true)}
        </div>
        <div class="feed-grid">
          <aside class="paper profile" aria-label="Profile sample">
            <div class="banner">{@render landscape(`${scopeId}-banner`)}</div>
            {@render avatar(true)}<strong>Alex Morgan</strong><small>Product designer</small>
            <div class="flag">Profile viewers <b>24</b></div>
          </aside>
          <div class="posts">
            <div class="paper"><div class="person">{@render avatar(true)}<span class="search">Start a post</span></div><div class="actions"><span>Media</span><span>Write article</span></div></div>
            {#if view === 'Before' || !suggested}{@render post(true)}{/if}
            {@render post(false)}
          </div>
          <aside aria-label="Right sidebar sample">
            {#if view === 'Before' || !news}
              <section class="paper news"><strong>LinkedIn News</strong><small>Top stories</small><b>• New life for city parks</b><small>3h ago</small><b>• The week in design</b><small>5h ago</small></section>
            {/if}
            <p class="links"><span>About · Accessibility</span><br />Help Center · Privacy</p>
          </aside>
        </div>
      </section>
    </section>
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
  h1, h2, p { margin: 0; }
  h1 { font: 800 42px/1.15 var(--font-display); }
  .access, fieldset, .preview { border-top: 1px solid var(--divider); padding-block: 14px; }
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
  :is(button, input, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  small { display: block; font-size: 12px; }
  .preview > header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; justify-content: space-between; margin-bottom: 8px; }
  h2 { font-size: 17px; }
  .compare { display: flex; gap: 2px; margin-bottom: 9px; }
  button { font: 700 13px var(--font-ui); color: var(--ink); background: var(--surface); border: 1px solid var(--edge); border-radius: 3px; padding: 5px 11px; cursor: pointer; }
  button[aria-pressed='true'] { background: var(--ink); color: var(--surface); }
  .feed { color-scheme: light; color: #191919; background: #f4f2ee; border: 1px solid var(--edge); border-radius: 3px; overflow: hidden; font-size: 13px; container-type: inline-size; }
  .feed-header, .person, .feed-nav, .actions { display: flex; align-items: center; gap: 7px; }
  .feed-header { min-height: 39px; padding-inline: 8px; background: white; border-bottom: 1px solid #798892; }
  .brand { background: #0a66c2; color: white; border-radius: 3px; font-size: 20px; padding-inline: 3px; line-height: 26px; }
  .feed-nav { margin-inline: auto; flex-wrap: wrap; justify-content: center; color: #56636a; gap: 3px 12px; font-size: 12px; }
  .feed-nav b { color: #0a66c2; }
  .search { min-width: 0; padding: 4px 8px; background: #edf3f8; color: #56636a; border-radius: 3px; font-size: 12px; }
  .person .search { flex: 1; border: 1px solid #c2cacf; }
  .feed-grid { display: grid; grid-template-columns: minmax(0, .83fr) minmax(0, 2.4fr) minmax(0, .94fr); align-items: start; gap: 7px; padding: 8px; }
  .paper { background: white; border: 1px solid #dbd9d5; border-radius: 3px; padding: 6px; overflow-wrap: anywhere; }
  .profile { font-size: 12px; }
  .profile strong, .news b { display: block; }
  .profile .avatar { display: block; position: relative; margin-top: -12px; margin-bottom: 4px; border: 2px solid white; }
  .avatar { width: 25px; height: 25px; flex: none; }
  .landscape { display: block; width: 100%; height: 100%; }
  .banner { height: 24px; margin: -6px -6px 0; }
  .cover { height: 58px; margin: 4px -6px 0; }
  .posts { min-width: 0; display: grid; gap: 6px; }
  .feed small, .links { font-size: 11px; color: #56636a; }
  .actions, .profile .flag { border-top: 1px solid #dbd9d5; margin-top: 5px; padding-top: 4px; }
  .actions { justify-content: space-around; color: #56636a; font-size: 11px; flex-wrap: wrap; }
  article p { margin-top: 2px; }
  .posts article .flag { color: #56636a; border-bottom: 1px solid #dbd9d5; padding-bottom: 4px; margin-bottom: 4px; }
  .news { font-size: 12px; }
  .news b { margin-top: 4px; }
  .links { text-align: center; padding: 5px 2px; }
  @media (max-width: 635px) {
    .workspace { grid-template-columns: minmax(0, 1fr); }
    .library { border-right: 0; border-bottom: 1px solid var(--divider); }
    ul { display: flex; flex-wrap: wrap; }
    li:not(.selected) { display: none; }
    main { padding: 14px; }
  }
  @container (max-width: 460px) {
    .feed-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (forced-colors: active) {
    button[aria-pressed='true'] { border: 2px solid Highlight; }
    .feed { filter: none !important; }
  }
</style>
