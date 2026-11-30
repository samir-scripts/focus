<script lang="ts">
  let { hideAiOverviews, grayscale }: { hideAiOverviews: boolean; grayscale: boolean } = $props();
  const rows = [
    ['AI Overview', 'A lunar eclipse occurs when Earth’s shadow falls on the Moon.', '✧'],
    ['Web result · Observatory', 'Lunar eclipse viewing guide and local viewing times.', 'O'],
    ['People also ask', 'How often does a lunar eclipse happen?', '?'],
  ];
</script>

<section class="preview" aria-label="Search results preview">
  <header><h2>Feed preview</h2><small>Illustrative sample content</small></header>
  <div class="comparison">
    {#each ['Before', 'With rules'] as label, index (label)}
      <section class="pane" aria-label={label}>
        <h3>{label}</h3>
        <div class="search" style:filter={index === 1 && grayscale ? 'grayscale(1)' : undefined}>
          <div class="mast"><b class="wordmark" aria-label="Google">{#each 'Google'.split('') as letter, i (i)}<span aria-hidden="true">{letter}</span>{/each}</b>All results · lunar eclipse</div>
          {#each rows as [title, copy, mark], row (title)}
            {#if row !== 0 || index === 0 || !hideAiOverviews}
              <article>
                <span class="mark" aria-hidden="true">{mark}</span>
                <p><strong class:result={row === 1}>{title}</strong>{copy}</p>
              </article>
            {/if}
          {/each}
        </div>
      </section>
    {/each}
  </div>
</section>

<style>
  .preview { margin-block-start: 12px; padding-block: 10px 12px; border-block-start: 1px solid var(--divider); container-type: inline-size; }
  header { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; align-items: baseline; margin-block-end: 8px; }
  h2, h3, p { margin: 0; }
  h2 { font-size: 15px; }
  small { color: var(--muted); }
  h3 { font-size: 15px; padding: 5px 8px; background: var(--rail); border-block-end: 1px solid var(--divider); }
  .comparison { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .pane { background: var(--surface); border: 1px solid var(--edge); border-radius: 3px; overflow: hidden; }
  .search { color-scheme: light; background: #fff; color: #202124; padding: 0 8px 5px; font-size: 13px; }
  .mast { font-weight: 700; color: #3c4043; font-size: 12px; padding-block: 6px; }
  .wordmark { display: inline-flex; margin-inline-end: 8px; letter-spacing: -.08em; }
  .wordmark span:nth-child(1), .wordmark span:nth-child(4) { color: #3367d6; }
  .wordmark span:nth-child(2), .wordmark span:nth-child(6) { color: #c5221f; }
  .wordmark span:nth-child(3) { color: #946000; }
  .wordmark span:nth-child(5) { color: #188038; }
  article { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 7px; border-block-start: 1px solid #dadce0; padding: 7px 0; }
  .mark { align-self: start; text-align: center; font-size: 12px; font-weight: 700; line-height: 20px; border: 1px solid #dadce0; background: #e8f0fe; color: #202124; }
  p { color: #4d5156; font-size: 12px; line-height: 1.4; }
  strong { display: block; color: #202124; margin-block-end: 2px; }
  .result { color: #1a0dab; }
  @container (max-width: 380px) { .comparison { grid-template-columns: 1fr; } }
</style>
