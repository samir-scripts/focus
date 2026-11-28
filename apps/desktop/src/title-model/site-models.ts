import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Shape, TorusGeometry, type BufferGeometry } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { siteMarkPaths } from '@focus/ui/site-mark-paths';
import type { TitleMesh } from './pixels';

const meshes = new Map<string, TitleMesh>();
const brandInks: Record<string, TitleMesh['materials']> = {
  youtube: ['--youtube-red', '--site-white'],
  reddit: ['--reddit-orange', '--site-white'],
  instagram: ['--camera-body', '--camera-trim', '--camera-lens', '--camera-base', '--camera-rim', '--camera-detail'],
  x: ['--ink'],
  facebook: ['--facebook-blue'],
  tiktok: ['--ink'],
  whatsapp: ['--whatsapp-green'],
  'google-search': ['--google-blue', '--google-red', '--google-yellow', '--google-green'],
};

type Point = [number, number, number];
type Boundary = (point: Point) => number;

// Cut across triangles so triangulation cannot leak ink across a color seam.
function clip(points: Point[], distance: Boundary): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const da = distance(a), db = distance(b);
    if (da >= 0) result.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
    }
  }
  return result;
}

// Each entry clips the pinned outline to one explicit, contiguous color region.
const googleRegions: [ink: number, boundaries: Boundary[]][] = [
  [0, [([x]) => x, ([x, y]) => .44 + .25 * x - y, ([x, y]) => y + .42 + .38 * x]],
  [1, [([x, y]) => y - .44 - .25 * x]],
  [2, [([x]) => -x, ([x, y]) => .44 + .25 * x - y, ([x, y]) => y + .42 + .55 * x]],
  [3, [([x]) => -x, ([x, y]) => -.42 - .55 * x - y]],
  [3, [([x]) => x, ([x, y]) => -.42 - .38 * x - y]],
];

export function siteTitleModel(id: string): TitleMesh | undefined {
  const globe = id.startsWith('custom:');
  const materials = globe ? ['--accent'] as const : Object.hasOwn(brandInks, id) ? brandInks[id] : undefined;
  if (!materials) return;
  const key = globe ? 'globe' : id;
  const cached = meshes.get(key);
  if (cached) return cached;

  const packed: number[] = [];
  function append(geometry: BufferGeometry, material: number, splitGoogle = false) {
    const { index } = geometry;
    const point = geometry.getAttribute('position');
    for (let i = 0; i < (index?.count ?? point.count); i += 3) {
      const a = index?.getX(i) ?? i, b = index?.getX(i + 1) ?? i + 1, c = index?.getX(i + 2) ?? i + 2;
      if (splitGoogle) {
        const triangle = [a, b, c].map((j): Point => [point.getX(j), point.getY(j), point.getZ(j)]);
        for (const [ink, boundaries] of googleRegions) {
          const polygon = boundaries.reduce(clip, triangle);
          for (let j = 1; j + 1 < polygon.length; j++) {
            packed.push(...polygon[0], ink, ...polygon[j], ink, ...polygon[j + 1], ink);
          }
        }
      } else {
        for (const j of [a, b, c]) packed.push(point.getX(j), point.getY(j), point.getZ(j), material);
      }
    }
    geometry.dispose();
  }

  if (globe) {
    // Original grid: three meridians, equator and two latitudes. No filled sphere.
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      append(new TorusGeometry(.96, .045, 4, 36).rotateY(angle), 0);
    }
    for (const height of [-.46, 0, .46]) {
      append(new TorusGeometry(Math.sqrt(.96 ** 2 - height ** 2), .041, 4, 36)
        .rotateX(Math.PI / 2).translate(0, height, 0), 0);
    }
  } else if (id === 'instagram') {
    // Original faceted instant camera, not the archived camera mesh or texture.
    const camera = (geometry: BufferGeometry, ink: number) => append(geometry.rotateY(-.23).rotateX(.19), ink);
    camera(new BoxGeometry(1.98, .24, 1.48).translate(0, -.51, .20), 1);
    camera(new BoxGeometry(1.91, .18, 1.39).translate(0, -.37, .20), 3);
    camera(new BoxGeometry(1.53, .94, .81).translate(0, .15, -.15), 0);
    camera(new BoxGeometry(1.55, .72, .72).translate(0, .08, -.17), 1);
    camera(new BoxGeometry(1.52, .20, .13).translate(0, -.21, .27), 3);
    camera(new BoxGeometry(1.48, .07, .04).translate(0, -.40, .91), 1);
    camera(new CylinderGeometry(.37, .42, .23, 12).rotateX(Math.PI / 2).translate(.06, .09, .34), 1);
    camera(new CylinderGeometry(.29, .32, .08, 12).rotateX(Math.PI / 2).translate(.06, .09, .48), 4);
    camera(new CylinderGeometry(.22, .23, .05, 12).rotateX(Math.PI / 2).translate(.06, .09, .537), 2);
    camera(new BoxGeometry(.30, .16, .08).translate(-.47, .42, .282), 3);
    camera(new BoxGeometry(.12, .13, .07).translate(-.51, .20, .28), 5);
  } else {
    const { viewBox, path } = siteMarkPaths[id];
    const [, , w, h] = viewBox.split(' ').map(Number);
    const scale = 2.06 / Math.max(w, h);
    const depth = (id === 'youtube' ? .60 : .46) / scale;
    const loader = new SVGLoader();
    const extrude = (data: string, thickness: number) => {
      const [outline] = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${data}"/></svg>`).paths;
      return new ExtrudeGeometry(SVGLoader.createShapes(outline), { depth: thickness, bevelEnabled: false, curveSegments: 5 })
        .translate(-w / 2, -h / 2, -thickness / 2).scale(scale, -scale, scale);
    };
    if (id === 'reddit') {
      // The second closed contour is Snoo; recess its white insert behind
      // the orange outline and face details on both sides.
      const snoo = path.split(/(?<=z)(?=M)/i)[1];
      append(extrude(snoo, depth * .92), 1);
    }
    append(extrude(path, depth), 0, id === 'google-search');
    if (id === 'youtube') {
      const play = new Shape().moveTo(-.20, .27).lineTo(.28, 0).lineTo(-.20, -.27).closePath();
      append(new ExtrudeGeometry(play, { depth: .54, bevelEnabled: false }).translate(0, 0, -.27), 1);
    }
  }

  const model = { mesh: new Float32Array(packed), materials };
  meshes.set(key, model);
  return model;
}
