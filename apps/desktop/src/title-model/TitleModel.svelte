<script lang="ts">
  import { onMount } from 'svelte';
  import { TitleMotion } from './motion';
  import { createTitleRenderer, drawRest, titleInks } from './pixels';
  import type { TitleMesh } from './pixels';

  let { model, label, illustrations, paused, themeKey }: {
    // Immutable for this mount; remount to display another model.
    model: TitleMesh;
    label: string;
    illustrations: boolean;
    paused: boolean;
    // Change with the consumer's effective palette, including local palette changes.
    themeKey: string;
  } = $props();
  let slot: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let still: HTMLCanvasElement;
  let live = $state(false);
  let rested = $state(false);
  let forced = $state(false);
  let update: (() => void) | undefined;
  const instructions = $props.id();

  $effect(() => {
    // Read all preference dependencies before the imperative update.
    void [illustrations, paused, themeKey];
    update?.();
  });

  onMount(() => {
    if (typeof matchMedia !== 'function' || typeof IntersectionObserver === 'undefined') return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const colors = matchMedia('(forced-colors: active)');
    if (typeof reduced.addEventListener !== 'function') return;
    const appearance = matchMedia('(prefers-color-scheme: dark)');
    const listeners = new AbortController();
    const { signal } = listeners;
    const motion = new TitleMotion();
    let renderer: ReturnType<typeof createTitleRenderer>;
    let frame = 0, wake = 0, lastPaint = -Infinity;
    let inView = false, running = false, available = true, holdUntil = 0;
    let drag: { pointer: number; x: number; y: number } | undefined;
    let lastYaw = NaN, lastPitch = NaN, lastSand = -1;
    let theme = '';

    function paint(now: number) {
      const { yaw, pitch, bob } = motion.pose(now);
      // Uses the illustration's active clock, not the user-controlled orbit.
      const sand = model.hourglass ? Math.floor(motion.activeAge(now) * 6 / 1000) % 12 : 0;
      if (yaw !== lastYaw || pitch !== lastPitch || sand !== lastSand) {
        if (renderer) {
          try {
            renderer.draw(yaw, pitch, sand);
            live = true;
          } catch {
            useRest();
            sync();
            return;
          }
        }
        lastYaw = yaw;
        lastPitch = pitch;
        lastSand = sand;
      }
      canvas.style.transform = running ? `translateY(${bob}px)` : '';
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (now - lastPaint < 65) return;
      lastPaint = now;
      paint(now);
    }

    function release() {
      if (!drag) return;
      const { pointer } = drag;
      drag = undefined;
      if (slot.hasPointerCapture(pointer)) slot.releasePointerCapture(pointer);
    }

    function sync() {
      const now = performance.now();
      const visible = illustrations && !colors.matches && !document.hidden && inView;
      const eligible = visible && !paused && !reduced.matches && !!renderer;
      const orbiting = eligible && !drag && now >= holdUntil;
      if (orbiting) motion.resume(now);
      else motion.suspend(now);
      motion.setBobbing(now, eligible);
      if (!eligible && running) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      if (eligible && !running) {
        lastPaint = -Infinity;
        frame = requestAnimationFrame(tick);
      }
      running = eligible;
      clearTimeout(wake);
      if (eligible && !drag && !orbiting) wake = window.setTimeout(sync, holdUntil - now);
      if (visible && renderer) paint(now);
    }

    function useRest() {
      renderer?.destroy();
      renderer = undefined;
      live = available = false;
      release();
      try {
        rested = drawRest(still, model.mesh, titleInks(slot, model.materials), model.hourglass);
      } catch {
        rested = false;
      }
    }

    function refresh() {
      forced = colors.matches;
      if (!illustrations || forced || document.hidden || !inView) release();
      if (illustrations && !forced && !document.hidden && inView) {
        if (available && !renderer) {
          try {
            renderer = createTitleRenderer(canvas, model);
          } catch {
            renderer = undefined;
          }
          available = !!renderer;
          theme = '';
        }
        const inks = titleInks(slot, model.materials);
        const next = inks.join();
        if (next !== theme) {
          theme = next;
          lastYaw = NaN;
          try {
            if (renderer) renderer.theme(inks);
            else rested = drawRest(still, model.mesh, inks, model.hourglass);
          } catch {
            useRest();
          }
        }
      }
      sync();
    }

    const observer = new IntersectionObserver(entries => {
      inView = entries.at(-1)?.isIntersecting ?? false;
      refresh();
    });
    observer.observe(slot);
    for (const media of [reduced, colors, appearance]) media.addEventListener('change', refresh, { signal });
    document.addEventListener('visibilitychange', refresh, { signal });
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      useRest();
      refresh();
    }, { signal });
    canvas.addEventListener('webglcontextrestored', () => {
      available = true;
      refresh();
    }, { signal });

    slot.addEventListener('pointerdown', event => {
      if (!renderer || event.button !== 0 || drag) return;
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
      slot.setPointerCapture(event.pointerId);
      slot.focus({ preventScroll: true });
      sync();
    }, { signal });
    slot.addEventListener('pointermove', event => {
      if (drag?.pointer !== event.pointerId) return;
      motion.rotate((event.clientX - drag.x) * Math.PI / 74, (event.clientY - drag.y) * Math.PI / 88);
      drag.x = event.clientX;
      drag.y = event.clientY;
      paint(performance.now());
    }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      slot.addEventListener(type, event => {
        if (drag?.pointer !== (event as PointerEvent).pointerId) return;
        release();
        holdUntil = performance.now() + 2500;
        sync();
      }, { signal });
    }
    slot.addEventListener('keydown', event => {
      if (!renderer) return;
      const step = Math.PI / 8;
      switch (event.key) {
        case 'ArrowLeft': motion.rotate(-step, 0); break;
        case 'ArrowRight': motion.rotate(step, 0); break;
        case 'ArrowUp': motion.rotate(0, -step); break;
        case 'ArrowDown': motion.rotate(0, step); break;
        case 'Escape': release(); motion.reset(performance.now()); break;
        default: return;
      }
      event.preventDefault();
      holdUntil = performance.now() + 2500;
      sync();
    }, { signal });
    update = refresh;
    refresh();
    return () => {
      update = undefined;
      listeners.abort();
      observer.disconnect();
      observer.takeRecords();
      cancelAnimationFrame(frame);
      clearTimeout(wake);
      release();
      renderer?.destroy();
    };
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Only the live application role participates in keyboard navigation.) -->
<div bind:this={slot} class="model" class:live class:concealed={!illustrations || forced || (!live && !rested)}
  data-title-rendered={illustrations && !forced && (live || rested) ? '' : undefined}
  role={live ? 'application' : 'img'} aria-label={label} aria-hidden={!illustrations || forced || (!live && !rested)}
  aria-describedby={live ? instructions : undefined} tabindex={live && illustrations && !forced ? 0 : undefined}>
  <canvas bind:this={canvas} width="56" height="56" hidden={!live} aria-hidden="true"></canvas>
  <canvas bind:this={still} width="56" height="56" hidden={live} aria-hidden="true"></canvas>
  <span class="instruction" id={instructions}>Drag or use arrow keys to rotate. Escape resets the view.</span>
</div>

<style>
  .model { position: relative; flex: none; width: var(--title-model-size, 56px); aspect-ratio: 1; }
  .live { cursor: grab; touch-action: none; }
  .live:active { cursor: grabbing; }
  .live:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .concealed { visibility: hidden; }
  canvas:not([hidden]) { display: block; }
  canvas { width: 100%; height: 100%; image-rendering: pixelated; pointer-events: none; }
  .instruction { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
  @media (forced-colors: active) { .model { visibility: hidden; } }
</style>
