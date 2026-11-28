import type { TitleMesh } from './pixels';

// Original Focus gear from the approved desktop replay's mountHeading/washer.
// Three concentric solids: toothed body and two raised secondary-ink collars.
export const gear: TitleMesh = { mesh: new Float32Array(makeGear()), materials: ['--accent', '--secondary'] };

function makeGear() {
  const vertices: number[] = [];
  for (const [outside, inside, depth, center, teeth] of [
    [1.06, .40, .47, 0, 1], [.58, .405, .085, .242, 0], [.58, .405, .085, -.242, 0],
  ]) {
    const count = teeth ? 40 : 36;
    const rings = [0, 1, 2, 3].map(k => Array.from({ length: count }, (_, i) => {
      const angle = 2 * Math.PI * i / count;
      const radius = k < 2 ? outside * (teeth && (i % 4 === 0 || i % 4 === 3) ? .78 : 1) : inside;
      return [radius * Math.cos(angle), radius * Math.sin(angle), center + (k === 0 || k === 3 ? -depth : depth) / 2, 1 - teeth];
    }));
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      for (let k = 0; k < 4; k++) {
        const l = (k + 1) % 4;
        const a = rings[k][i], b = rings[k][j], c = rings[l][j], d = rings[l][i];
        vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
  }
  return vertices;
}
