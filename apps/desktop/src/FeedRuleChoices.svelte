<script lang="ts">
  import type { ContentRules, NavigationMode } from './browser';
  import type { FacebookReelsMode } from '../../extension/src/sites/facebook-policy';

  let { rules, busy, save }: { rules: ContentRules; busy: boolean; save: (rules: ContentRules, pointer: boolean) => void } = $props();
  const labels = {
    x: [['Off', 'Show the usual Home timeline.'], ['Hide For you', 'Keep Following available.'], ['Open Following instead', 'Select X’s Following tab on Home.']],
    reddit: [['Off', 'Show the usual Home feeds.'], ['Hide recommendations', 'Keep the Following feed.'], ['Hide all Home feeds', 'Hide For You and Following feeds.']],
    youtube: [['Hide Home recommendations', 'Remove suggested videos from Home.'], ['Hide Shorts shelves and discovery', 'Keep directly opened Shorts playable.']],
    instagram: [['Hide suggested Home posts', 'Keep posts from accounts you follow.'], ['Hide Reels discovery', 'Keep individually opened reels playable.']],
    linkedin: [['Hide LinkedIn News', 'Hide the editorial News panel on Home.']],
    'google-search': [['Hide AI Overviews', 'Hide the AI Overview on the standard results page.']],
  };
  const modes: readonly [NavigationMode, string, string?][] = [
    ['off', 'Off'],
    ['openedVideos', 'Opened videos', 'Keep an individually opened video selected.'],
    ['allShortVideoViewers', 'All short-video viewers', 'Also keep the active video selected in discovery feeds.'],
  ];
  const reelsModes: readonly [FacebookReelsMode, string, string][] = [
    ['off', 'Off', 'Keep Home shelves, discovery and playback available.'],
    ['hideHomeShelves', 'Hide Home shelves', 'Hide the Reels shelf on Home only.'],
    ['hideDiscovery', 'Hide discovery', 'Also hide discovery shortcuts and the discovery feed. Reels you open directly still play.'],
    ['blockAllReels', 'Block all Reels', 'Includes reels friends send you and longer videos Facebook publishes as reels.'],
  ];
  let pointer = false;
  let independent = $derived(rules.site === 'youtube' || rules.site === 'instagram' || rules.site === 'linkedin' || rules.site === 'google-search');
  let selected = $derived(rules.site === 'youtube' ? [rules.hideHomeRecommendations, rules.hideShorts]
    : rules.site === 'instagram' ? [rules.hideSuggestedHome, rules.hideReelsDiscovery]
    : rules.site === 'linkedin' ? [rules.hideNews]
    : rules.site === 'google-search' ? [rules.hideAiOverviews]
    : rules.site === 'x' ? [!rules.hideForYou && !rules.openFollowing, rules.hideForYou, rules.openFollowing]
    : rules.site === 'reddit' ? [!rules.hideRecommendations && !rules.hideAllHome, rules.hideRecommendations, rules.hideAllHome] : []);
  function change(index: number, event: Event & { currentTarget: HTMLInputElement }) {
    if (rules.site === 'tiktok' || rules.site === 'facebook') return;
    const checked = event.currentTarget.checked;
    const next: ContentRules = rules.site === 'youtube'
      ? { ...rules, ...(index === 0 ? { hideHomeRecommendations: checked } : { hideShorts: checked }) }
      : rules.site === 'instagram' ? { ...rules, ...(index === 0 ? { hideSuggestedHome: checked } : { hideReelsDiscovery: checked }) }
      : rules.site === 'linkedin' ? { ...rules, hideNews: checked }
      : rules.site === 'google-search' ? { ...rules, hideAiOverviews: checked }
      : rules.site === 'x' ? { site: 'x', hideForYou: index === 1, openFollowing: index === 2 }
      : { site: 'reddit', hideRecommendations: index === 1, hideAllHome: index === 2 };
    save(next, pointer);
    pointer = false;
  }
</script>

{#if rules.site === 'facebook'}
  <fieldset class="navigation reels" disabled={busy}>
    <legend>Reels</legend>
    {#each reelsModes as [mode, label, hint] (mode)}
      <label onpointerdown={() => { pointer = true; }} onpointercancel={() => { pointer = false; }}>
        <input type="radio" name="facebook-reels" aria-label={label} aria-describedby={`facebook-${mode}`}
          checked={rules.reelsMode === mode} onkeydown={() => { pointer = false; }}
          onchange={() => { save({ site: 'facebook', reelsMode: mode }, pointer); pointer = false; }} />
        <span><strong>{label}</strong><small id={`facebook-${mode}`}>{hint}</small></span>
      </label>
    {/each}
  </fieldset>
  <small class="comments">Applies on www.facebook.com. Inline reels and unrecognized layouts are not blocked.</small>
{:else if rules.site !== 'tiktok'}
<fieldset aria-label={rules.site === 'instagram' ? 'Instagram content rules' : rules.site === 'google-search' ? 'Google Search content rules' : independent ? 'Discovery' : 'Home feed'} disabled={busy}>
  {#each labels[rules.site] as [label, hint], index (label)}
    <label onpointerdown={() => { pointer = true; }} onpointercancel={() => { pointer = false; }}>
      <input type={independent ? 'checkbox' : 'radio'} name={independent ? undefined : `${rules.site}-feed`}
        aria-label={label} aria-describedby={`feed-hint-${index}`} checked={selected[index]}
        onkeydown={() => { pointer = false; }} onchange={(event) => change(index, event)} />
      <span><strong>{label}</strong> <small id={`feed-hint-${index}`}>{hint}</small></span>
    </label>
  {/each}
</fieldset>
{/if}
{#if 'navigationMode' in rules}
  <fieldset class="navigation" disabled={busy}>
    <legend>Limit short-video navigation</legend>
    {#each modes as [mode, label, hint] (mode)}
      <label onpointerdown={() => { pointer = true; }} onpointercancel={() => { pointer = false; }}>
        <input type="radio" name="short-video-navigation" aria-label={label}
          aria-describedby={hint ? `navigation-${mode}` : undefined} checked={rules.navigationMode === mode}
          onkeydown={() => { pointer = false; }} onchange={() => {
            if ('navigationMode' in rules) save({ ...rules, navigationMode: mode }, pointer);
            pointer = false;
          }} />
        <span><strong>{label}</strong>{#if hint}<small id={`navigation-${mode}`}>{hint}</small>{/if}</span>
      </label>
    {/each}
  </fieldset>
  <small class="comments">Comments and replies can still scroll.</small>
{/if}

<style>
  fieldset { border: 0; padding: 0; margin: 4px 0 0; min-width: 0; }
  label { display: flex; align-items: start; gap: 8px; min-height: 24px; padding-block: 2px; font-size: 14px; line-height: 20px; cursor: pointer; }
  label:hover strong { text-decoration: underline; text-underline-offset: 3px; }
  input { margin: 2px 0 0; width: 16px; height: 16px; flex: none; accent-color: var(--accent); }
  input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  small { display: block; color: var(--muted); font-size: 12px; line-height: 16px; }
  .navigation legend { padding: 0; font-size: 14px; font-weight: 700; }
  .reels label { border-top: 1px solid var(--divider); padding-block: 6px; }
  @media (prefers-reduced-motion: no-preference) {
    .reels label { transition: background-color var(--motion-hover) var(--ease); }
    .reels label:hover { background-color: var(--rail); }
    .reels label:active input { transform: translateY(1px); }
  }
  .comments { margin: 3px 0 0 24px; }
  @media (forced-colors: none) {
    input {
      appearance: none; display: grid; place-items: center;
      border: 1px solid var(--edge); background: var(--surface);
    }
    input[type='radio'] { border-radius: 50%; }
    input:checked { border-color: var(--accent); background: var(--accent); }
    input:checked::after { content: ''; display: block; background: var(--on-accent); }
    input[type='checkbox']:checked::after {
      width: 10px; height: 9px; clip-path: polygon(0 45%, 18% 27%, 39% 51%, 81% 4%, 100% 22%, 39% 92%);
    }
    input[type='radio']:checked::after { width: 6px; height: 6px; border-radius: 50%; }
    input:disabled { opacity: .55; }
  }
  @media (forced-colors: active) { input:focus-visible { outline-color: Highlight; } }
</style>
