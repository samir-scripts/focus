import { expect, it, vi } from 'vitest';
import { drawRest, titleInks } from './pixels';

it('blends the approved book paper from the active surface and ink colors', () => {
  const element = document.createElement('canvas');
  element.style.cssText = '--canvas:#ffffff;--surface:#f0f0f0;--ink:#000000';
  const inks = titleInks(element, [['--surface', '--ink', .23]]);
  expect(inks[3]).toEqual([185, 185, 185]);
});

it('renders a triangle using the third material in the software still', () => {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = '--canvas:#000000;--surface:#000000;--accent:#ff0000;--secondary:#0000ff;--third:#00ff00';
  const image = new Uint8ClampedArray(56 * 56 * 4);
  vi.spyOn(canvas, 'getContext').mockReturnValue({
    createImageData: () => ({ data: image }),
    putImageData: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  const mesh = new Float32Array([-1, -1, 0, 2, 1, -1, 0, 2, 0, 1, 0, 2]);
  drawRest(canvas, mesh, titleInks(canvas, ['--accent', '--secondary', '--third']));
  const center = (28 * 56 + 28) * 4;
  expect(image[center]).toBe(0);
  expect(image[center + 1]).toBeGreaterThan(0);
  expect(image[center + 2]).toBe(0);
  expect(image[center + 3]).toBe(255);
});
