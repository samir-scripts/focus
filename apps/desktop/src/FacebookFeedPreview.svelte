<script lang="ts">
  import SiteMark from '@focus/ui/SiteMark.svelte';
  import type { FacebookReelsMode } from '../../extension/src/sites/facebook-policy';
  import riverReel from './assets/facebook-river-reel.mp4';

  let { reelsMode, grayscale }: { reelsMode: FacebookReelsMode; grayscale: boolean } = $props();
  const scenes = ['Home', 'Reels discovery', 'Reel from a friend'] as const;
  let surface = $state<(typeof scenes)[number]>('Home');
  let homeButton = $state<HTMLButtonElement>();
  const views = ['Before', 'With rules'] as const;
  let view = $state<(typeof views)[number]>('Before');
  let previousMode: FacebookReelsMode = 'off';
  $effect(() => {
    if (reelsMode !== 'off' && reelsMode !== previousMode) view = 'With rules';
    previousMode = reelsMode;
  });
  function stopPlayback(video: HTMLVideoElement) {
    return { destroy() {
      if (!video.paused) video.pause();
      if (video.currentTime) video.currentTime = 0;
    } };
  }
  function replay(button: HTMLButtonElement) {
    const video = button.closest('article')?.querySelector('video');
    if (!video) return;
    video.currentTime = 0;
    void video.play().catch(() => { video.focus(); });
  }
  const icons = {
    home: 'M4 0h2v1h1v1h1v1h1v1h1v2H9v4H6V7H4v3H1V6H0V4h1V3h1V2h1V1h1z',
    friends: 'M1 1h3v3H1zm5 0h3v3H6zM0 6h1V5h3v1h2V5h3v1h1v3H0z',
    saved: 'M2 0h6v10H7V9H6V8H4v1H3v1H2z',
    video: 'M0 2h7v2h1V3h1V2h1v6H9V7H8V6H7v2H0z',
    search: 'M2 0h4v1h1v1h1v4H7v1h1v1h1v1h1v1H8V9H7V8H6V7H2V6H1V5H0V2h1V1h1zm0 2v3h1v1h2V5h1V2z',
    photo: 'M0 1h10v8H0zm1 1v5h1V6h1V5h1v1h1V5h1V4h1v1h1v1h1V2z',
    like: 'M0 4h2v5H0zm3 0h1V3h1V1h2v3h3v3H9v2H3z',
    comment: 'M0 1h10v6H5v1H4v1H2V7H0zm2 2v2h6V3z',
    share: 'M5 0h1v1h1v1h1v1h1v1h1v2H9v1H8v1H7v1H5V6H3v1H2v1H1v1H0V6h1V5h1V4h3z',
  };
</script>

{#snippet icon(name: keyof typeof icons)}
  <svg viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true"><path fill-rule="evenodd" d={icons[name]} /></svg>
{/snippet}

{#snippet avatar(tone = '#4f3938')}
  <svg class="avatar" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#cadce2" d="M0 0h16v16H0z" />
    <path fill="#374855" d="M2 16v-3h2v-1h3v-2h3v2h3v1h1v3z" />
    <path fill="#cf9876" d="M5 4h6v5h-1v2H7V9H5z" />
    <path fill={tone} d="M4 8V3h2V2h4v1h2v5h-2V5H6v3z" />
  </svg>
{/snippet}

{#snippet print(tone: 'clay' | 'river' | 'plum')}
  <svg class="print {tone}" viewBox="0 0 120 40" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">
    <path class="sky" d="M0 0h120v40H0z" />
    <path fill="#fff0bb" d="M83 5h7v2h2v7h-2v2h-7v-2h-2V7h2z" />
    <path class="hill" d="M0 20h7v-3h6v-4h6v-3h5v3h6v4h7v4h8v-5h6v-4h5V8h6v4h5v5h7v5h9v-4h8v-3h7v4h8v3h14v18H0z" />
    <path class="bank" d="M0 26h13v-2h17v3h17v-2h27v-3h17v3h15v-1h14v16H0z" />
    <path fill="#fff0cb" d="M57 24h10v3h-5v2h9v3h-4v3H55v2h9v3H47v-3h5v-3h8v-3h-6v-3h3z" />
    <path class="ink" d="M7 26h2v4h2v3h2v2H9v5H7v-5H3v-2h2v-3h2zm97-3h2v4h2v4h2v2h-4v7h-2v-7h-4v-2h2v-4h2zM16 33h2v1h-2zm4 2h2v1h-2zm4-2h2v1h-2zm4 2h2v1h-2zm4-2h2v1h-2zm44 2h2v1h-2zm4-2h2v1h-2zm4 2h2v1h-2zm4-2h2v1h-2z" />
  </svg>
{/snippet}

{#snippet post(author: string, detail: string, copy: string, suggested = false)}
  <article class="paper">
    {#if suggested}<p class="flag">Suggested for you</p>{/if}
    <div class="person">{@render avatar(suggested ? '#765044' : undefined)}<div><strong>{author}</strong><small>{detail}</small></div></div>
    <p>{copy}</p>
    {#if suggested}<div class="cover">{@render print('river')}</div>{/if}
    <div class="actions"><span>{@render icon('like')} Like</span><span>{@render icon('comment')} Comment</span><span>{@render icon('share')} Share</span></div>
  </article>
{/snippet}

{#snippet player()}
  <!-- Silent original pixel animation from the approved discovery proof. -->
  <!-- svelte-ignore a11y_media_has_caption -->
  <video src={riverReel} controls playsinline preload="none" aria-label="River crossing sample" use:stopPlayback></video>
{/snippet}

{#snippet onward()}
  <article class="paper"><strong>More Reels</strong><p>Explore another fictional reel.</p><div class="cover">{@render print('plum')}</div></article>
{/snippet}

{#snippet scene(apply: boolean)}
  {@const mode = apply ? reelsMode : 'off'}
  {@const discovery = mode === 'off' || mode === 'hideHomeShelves'}
  <div class="scene" role="group" aria-label={`Facebook ${surface} sample`} style:filter={apply && grayscale ? 'grayscale(1)' : undefined}>
    <div class="mast">
      <span class="brand" aria-hidden="true"><SiteMark id="facebook" size={17} /></span>
      <span class="search">{@render icon('search')} Search Facebook</span>
      <span class="mast-icons">{@render icon('home')}{#if discovery}{@render icon('video')}{/if}{@render icon('friends')}</span>
      {@render avatar()}
    </div>
    {#if surface === 'Home'}
    <div class="layout">
      <aside class="links" aria-hidden="true">
        {@render avatar()}
        <span>{@render icon('home')} Home</span><span>{@render icon('friends')} Friends</span>
        <span>{@render icon('saved')} Saved</span>{#if discovery}<span>{@render icon('video')} Video</span>{/if}
      </aside>
      <div class="feed">
        {#if discovery}<strong class="shortcut">Reels shortcut</strong>{/if}
        <div class="stories" role="group" aria-label="Stories">
          <div>{@render print('clay')}<b>Create story</b></div>
          <div>{@render print('river')}<b>Nora Lee</b></div>
          <div>{@render print('plum')}<b>City Walks</b></div>
        </div>
        <div class="paper">
          <div class="person">{@render avatar()}<span class="search prompt">What’s on your mind?</span></div>
          <div class="actions composer"><span>{@render icon('video')} Live video</span><span>{@render icon('photo')} Photo/video</span></div>
        </div>
        {@render post('Small Plot Journal', '2h · Public', 'This weekend’s illustrated guide to the river valley.', true)}
        {@render post('Mari Chen', '1h · Friends', 'The seed exchange is Saturday. I saved you some basil!')}
        {@render post('Neighborhood Garden', 'Joined group', 'Saturday’s volunteer sign-up is open.')}
        {#if mode === 'off'}
          <article class="paper"><strong>Reels shelf</strong><p>Short clips to discover.</p><div class="cover">{@render print('plum')}</div></article>
        {/if}
      </div>
      <aside class="contacts" aria-hidden="true"><strong>Contacts</strong>
        {#each ['Mari', 'Nora', 'Ari'] as name}<span>{@render avatar()} {name}</span>{/each}
      </aside>
    </div>
    {:else}
      <div class="stage">
        <h4>{surface}</h4>
        {#if surface === 'Reels discovery'}
          {#if discovery}
            <article class="paper"><strong>River crossings</strong>{@render player()}</article>
            {@render onward()}
          {:else}
            <p class="paper">Reels discovery feed hidden.</p>
          {/if}
        {:else}
          <article class="paper">
            <strong>Mari Chen · Shared message</strong>
            <p>Thought you’d like this river crossing.</p>
            {#if mode === 'blockAllReels'}
              <p class="notice">Reel unavailable because Block all Reels is on.</p>
              <button class="tactile-action" type="button" onclick={() => { surface = 'Home'; homeButton?.focus(); }}>Back</button>
            {:else}
              {@render player()}
              <div class="clip-actions">
                <button class="tactile-action" type="button" onclick={(event) => replay(event.currentTarget)}>Replay</button>
                <details><summary>Share</summary><p>Sample only · No Facebook link.</p></details>
              </div>
              <details><summary>Comments</summary><p>Nora Lee: Look at the reflection!</p></details>
            {/if}
          </article>
          {#if discovery}{@render onward()}{/if}
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

<section class="preview" aria-label="Feed preview">
  <header><h2>Feed preview</h2><span>Illustrative sample content</span></header>
  <div class="choices scenes" role="group" aria-label="Preview scene">
    {#each scenes as choice, index (choice)}
      {#if index === 0}
        <button bind:this={homeButton} class="tactile-action" type="button" aria-pressed={surface === choice} onclick={() => surface = choice}>{choice}</button>
      {:else}
        <button class="tactile-action" type="button" aria-pressed={surface === choice} onclick={() => surface = choice}>{choice}</button>
      {/if}
    {/each}
  </div>
  <div class="comparison">
    <div class="choices" role="group" aria-label="Sample comparison">
      {#each views as choice}
        <button class="tactile-action" type="button" aria-pressed={view === choice} onclick={() => view = choice}>{choice}</button>
      {/each}
    </div>
    {#each views as choice}
      <section class="pane" class:inactive={view !== choice} aria-label={choice}>
        <h3>{choice}</h3>
        {@render scene(choice === 'With rules')}
      </section>
    {/each}
  </div>
</section>

<style>
  .preview { container-type: inline-size; color: var(--ink); font: 400 13px/1.32 var(--font-ui); }
  header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; padding-block: 8px; }
  header span { color: var(--muted); }
  h2, h3, p { margin: 0; }
  h2 { font-size: 17px; }
  .comparison { display: grid; gap: 8px; }
  .choices { display: flex; gap: 8px; flex-wrap: wrap; }
  button { min-height: 30px; padding: 5px 12px; font: inherit; font-weight: 700; border: 1px solid var(--edge); border-radius: 3px; background: var(--surface); color: var(--ink); cursor: pointer; }
  button[aria-pressed='true'] { background: var(--ink); color: var(--surface); }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .scenes { margin-bottom: 8px; }
  .stage { display: grid; gap: 7px; padding: 10px; }
  .stage h4 { margin: 0; font-size: 15px; }
  .stage video { display: block; width: min(100%, 240px); aspect-ratio: 5 / 7; margin-block: 6px; background: #244951; image-rendering: pixelated; }
  .stage button { --tactile-fill: #1c1e21; --tactile-ink: white; background: white; color: #1c1e21; border-color: #81909e; }
  .stage :is(video, button, summary):focus-visible { outline: 2px solid #0866ff; outline-offset: 3px; }
  .stage summary { cursor: pointer; }
  .clip-actions { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-block: 6px; }
  .notice { border: 1px solid var(--fb-line); background: #f0f2f5; padding: 6px 8px; }
  .shortcut { color: var(--fb-muted); }
  .pane { min-width: 0; border: 1px solid var(--edge); border-radius: 3px; overflow: hidden; }
  .pane.inactive, h3 { display: none; }
  @container (min-width: 1000px) {
    .comparison { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
    .comparison .choices { display: none; }
    .pane.inactive, h3 { display: block; }
    h3 { padding: 6px 10px; background: var(--rail); border-bottom: 1px solid var(--edge); font-size: 14px; }
  }
  .scene { container-type: inline-size; color-scheme: light; background: #f0f2f5; color: #1c1e21; --fb-muted: #58616b; --fb-line: #d5d9df; --fb-accent: #0866ff; }
  .scene svg { width: 13px; height: 13px; flex: none; fill: currentColor; }
  .mast, .person, .search, .actions, .actions span, .mast-icons, .links span, .contacts span { display: flex; align-items: center; gap: 6px; }
  .mast { background: white; border-bottom: 1px solid #81909e; padding: 5px 9px; }
  .brand { display: grid; place-items: center; flex: none; width: 26px; height: 26px; background: var(--fb-accent); color: white; border-radius: 50%; }
  .mast-icons { margin-inline: auto; gap: 12px; color: var(--fb-muted); }
  .mast-icons svg:first-child, .links svg:not(.avatar) { color: var(--fb-accent); }
  .search { min-width: 0; padding: 4px 7px; border-radius: 3px; color: var(--fb-muted); background: #f0f2f5; }
  .prompt { flex: 1; border: 1px solid var(--fb-line); }
  .scene .avatar { width: 25px; height: 25px; border-radius: 2px; }
  .layout { display: grid; grid-template-columns: minmax(70px, .65fr) minmax(0, 3fr) minmax(65px, .7fr); gap: 7px; align-items: start; padding: 8px; }
  .links span, .contacts span { margin-top: 7px; }
  .links, .contacts, small { font-size: 11px; color: var(--fb-muted); }
  .scene .contacts .avatar { width: 17px; height: 17px; }
  .feed { display: grid; gap: 6px; min-width: 0; }
  .stories { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
  .stories > div { position: relative; height: 58px; overflow: hidden; border: 1px solid var(--fb-line); border-radius: 2px; }
  .stories b { position: absolute; bottom: 2px; left: 2px; right: 2px; width: fit-content; padding-inline: 3px; background: white; font-size: 10px; overflow-wrap: anywhere; }
  .scene .print { display: block; width: 100%; height: 100%; }
  .clay { --sky: #f9d4a0; --hill: #d4a182; --bank: #b16d55; --mark: #624b50; }
  .river { --sky: #c9e4e0; --hill: #89b5a3; --bank: #497f70; --mark: #264f52; }
  .plum { --sky: #e4cfce; --hill: #c99eb0; --bank: #8c7498; --mark: #515270; }
  .sky { fill: var(--sky); } .hill { fill: var(--hill); } .bank { fill: var(--bank); } .ink { fill: var(--mark); }
  .cover { height: 58px; margin: 6px -8px 0; }
  .paper { min-width: 0; padding: 8px; background: white; border: 1px solid var(--fb-line); border-radius: 3px; }
  .paper p { margin-block: 5px; }
  .paper .flag { margin-top: 0; padding-bottom: 4px; border-bottom: 1px solid var(--fb-line); font-weight: 700; color: var(--fb-muted); }
  small { display: block; }
  .actions { justify-content: space-around; flex-wrap: wrap; border-top: 1px solid var(--fb-line); padding-top: 4px; margin-top: 6px; color: var(--fb-muted); font-size: 11px; }
  .actions svg { width: 11px; height: 11px; }
  .composer span:first-child svg { color: #d63f60; }
  .composer span:last-child svg { color: #287d50; }
  @container (max-width: 500px) {
    .layout { grid-template-columns: 25px minmax(0, 1fr) 56px; }
    .links span { font-size: 0; justify-content: center; }
  }
  @container (max-width: 330px) {
    .layout { grid-template-columns: minmax(0, 1fr); }
    .links, .contacts, .mast-icons { display: none; }
    .mast > .avatar { margin-inline-start: auto; }
  }
  @media (prefers-reduced-motion: reduce) {
    button.tactile-action { transition: none; }
    button.tactile-action:active { transform: none; }
  }
  @media (forced-colors: active) {
    .scene { filter: none !important; }
    button[aria-pressed='true'] { background: Highlight; color: HighlightText; forced-color-adjust: none; }
    button:focus-visible { outline-color: Highlight; }
  }
</style>
