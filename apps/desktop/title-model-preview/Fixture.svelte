<script lang="ts">
  import TitleModel from '../src/title-model/TitleModel.svelte';
  import { gear } from '../src/title-model/gear';

  let illustrations = $state(true);
  let paused = $state(false);
  let mounted = $state(true);
  let hidden = $state(false);
  let theme = $state('dark');
  let palette = $state('cobalt');
  $effect.pre(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.paletteDark = palette;
    document.documentElement.dataset.paletteLight = palette;
  });
</script>

<main>
  <header>Packet 04 · isolated renderer fixture (not product UI)</header>
  <section aria-label="Fixture controls">
    <label><input type="checkbox" bind:checked={illustrations} /> Illustrations</label>
    <label><input type="checkbox" bind:checked={paused} /> Pause motion</label>
    <label><input type="checkbox" bind:checked={hidden} /> Hide heading</label>
    <label><input type="checkbox" bind:checked={mounted} /> Mount model</label>
    <label>Appearance <select bind:value={theme}><option value="dark">Dark</option><option value="light">Light</option></select></label>
    <label>Palette <select bind:value={palette}><option value="cobalt">Cobalt</option><option value="sage">Sage</option></select></label>
  </section>
  <div class="heading" {hidden}>
    {#if mounted}
      <TitleModel model={gear} label="Gear model" {illustrations} {paused} themeKey={`${theme}:${palette}`} />
    {:else}
      <div class="art-slot" aria-hidden="true"></div>
    {/if}
    <h1>Settings</h1>
  </div>
</main>

<style>
  :global(body) { margin: 0; background: var(--canvas); color: var(--ink); font: 16px var(--font-ui); }
  main { padding: 24px; }
  header { margin-bottom: 16px; }
  section { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: baseline; }
  select { font: inherit; }
  .heading:not([hidden]) { display: flex; align-items: center; gap: 9px; margin-top: 40px; }
  .art-slot { width: 56px; }
  h1 { margin: 0; font: 800 38px/1 var(--font-display); }
  @media (max-width: 635px) {
    main { padding: 16px; }
    section { display: grid; grid-template-columns: repeat(2, minmax(0, max-content)); }
  }
</style>
