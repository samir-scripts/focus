import type { TitleMesh } from './pixels';

type Category = 'appearance' | 'accessibility' | 'browser' | 'reading' | 'retention';
type Point = [number, number, number];
const materials: TitleMesh['materials'] = [
  '--accent',
  '--secondary',
  ['--accent', '--secondary', .39],
  ['--accent', '--canvas', .45],
  ['--canvas', '--accent', .18],
  ['--surface', '--ink', .23],
];
const models = new Map<Category, TitleMesh>();

// Geometry from the frozen packet 07 proof, packed for the shared title renderer.
export function settingsTitleModel(category: Category): TitleMesh {
  const cached = models.get(category);
  if (cached) return cached;
  const packed: number[] = [];
  function face(points: Point[], ink: number) {
    for (let i = 1; i < points.length - 1; i++) {
      packed.push(...points[0], ink, ...points[i], ink, ...points[i + 1], ink);
    }
  }
  function sides(a: Point[], b: Point[], ink: number) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face([a[i], a[j], b[j], b[i]], ink);
    }
  }
  function bevel(poly: [number, number][], z: number, depth: number, ink: number, inset: number) {
    const x = poly.reduce((sum, p) => sum + p[0], 0) / poly.length;
    const y = poly.reduce((sum, p) => sum + p[1], 0) / poly.length;
    const ring = (scale: number, height: number): Point[] => poly.map(([px, py]) => [
      x + (px - x) * scale, y + (py - y) * scale, height,
    ]);
    const back = ring(.96, z - depth / 2);
    const edge = ring(1, z + depth / 2 - Math.min(.045, depth * .22));
    const front = ring(1 - inset, z + depth / 2);
    sides(back, edge, ink);
    sides(edge, front, ink);
    face(front, ink);
    face(back.reverse(), ink);
  }
  function box(x: number, y: number, z: number, width: number, height: number, depth: number, cut: number, ink: number) {
    const a = width / 2, b = height / 2, c = Math.min(cut, a / 2, b / 2);
    const corners = [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];
    bevel(corners.map(([px, py]) => [x + px, y + py]), z, depth, ink, .04);
  }
  function limb(x1: number, y1: number, x2: number, y2: number, width: number, depth: number) {
    const dx = x2 - x1, dy = y2 - y1;
    const scale = width / (2 * Math.hypot(dx, dy)), a = dy * scale, b = -dx * scale;
    bevel([[x1-a,y1-b],[x1+a,y1+b],[x2+a,y2+b],[x2-a,y2-b]], 0, depth, 0, .035);
  }
  switch (category) {
    case 'appearance':
      box(0,.17,-.31,1.63,1.14,.86,.17,3);
      box(0,.18,.14,1.92,1.4,.38,.14,0);
      box(0,.22,.345,1.55,1.01,.06,.12,3);
      box(0,.22,.389,1.40,.85,.045,.10,4);
      [0, 2, 1].forEach((ink, i) => box(-.40+i*.39,.22,.422,.32,.49,.02,.018,ink));
      box(0,-.67,-.03,.39,.36,.44,.045,3);
      box(0,-.88,.01,1.08,.15,.71,.065,0);
      break;
    case 'accessibility':
      bevel(Array.from({ length: 14 }, (_, i) => {
        const angle = i * Math.PI / 7;
        return [.235 * Math.cos(angle), .70 + .235 * Math.sin(angle)];
      }), .04, .37, 1, .07);
      box(0,.07,0,.33,.74,.35,.055,0);
      for (const side of [-1, 1]) {
        limb(side*.075,.27,side*.86,.41,.195,.30);
        limb(side*.065,-.15,side*.46,-.85,.22,.34);
      }
      break;
    case 'browser':
      box(-.12,.12,-.12,1.88,1.44,.39,.13,0);
      box(-.12,.01,.088,1.60,.92,.022,.06,4);
      for (let i = 0; i < 3; i++) box(-.83+.18*i,.63,.092,.09,.09,.032,.012,i === 0 ? 1 : 3);
      for (const x of [.37,.68]) box(x,-.025,.30,.105,.40,.17,.014,0);
      box(.525,-.36,.30,.69,.42,.34,.06,1);
      box(.525,-.64,.30,.25,.22,.25,.03,1);
      box(.525,-.83,.28,.13,.24,.14,.024,3);
      break;
    case 'reading':
      for (const side of [-1, 1]) {
        const page = (u1: number, u2: number, lo: number, hi: number, d1: number, d2: number, ink: number) => {
          const coords = [[u1,lo],[u2,lo],[u2,hi],[u1,hi]];
          const plane = (depth: number): Point[] => coords.map(([u, y]) => [side*(.04+u*.90), y+u*.10, depth+u*.27]);
          const back = plane(d1), front = plane(d2);
          sides(back, front, ink);
          face(side === 1 ? back.reverse() : back, ink);
          face(side === 1 ? front : front.reverse(), ink);
        };
        page(-.02,1.04,-.73,.74,-.20,-.115,0);
        page(.015,.97,-.66,.69,-.11,.05,5);
        for (const [y, width] of [[.35,.64],[.13,.56],[-.09,.62]]) page(.17,.17+width,y,y+.065,.054,.061,0);
        if (side === 1) page(.61,.80,-.78,-.49,.057,.063,1);
      }
      box(0,0,-.08,.13,1.47,.21,.045,3);
      break;
    case 'retention':
      box(0,-.10,0,1.75,1.22,1.19,.07,0);
      box(0,.57,0,1.91,.23,1.32,.07,3);
      box(0,.71,0,1.85,.09,1.27,.055,0);
      box(0,-.02,.63,.90,.37,.073,.037,3);
      box(0,-.015,.679,.70,.225,.032,.018,5);
      box(0,-.014,.699,.40,.05,.014,.008,3);
      break;
  }
  const model = { mesh: new Float32Array(packed), materials };
  models.set(category, model);
  return model;
}
