import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Shape, TorusGeometry, type BufferGeometry } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { siteMarkPaths } from '@focus/ui/site-mark-paths';
import type { TitleMesh } from './pixels';

const meshes = new Map<string, TitleMesh>();
const brandInks: Record<string, TitleMesh['materials']> = {
  youtube: ['--youtube-red', '--site-white'],
  reddit: ['--reddit-orange'],
  instagram: ['--camera-body', '--camera-trim', '--camera-lens'],
  x: ['--ink'],
  facebook: ['--facebook-blue'],
  tiktok: ['--ink'],
  whatsapp: ['--whatsapp-green'],
  'google-search': ['--google-blue', '--google-red', '--google-yellow', '--google-green'],
};

export function siteTitleModel(id: string): TitleMesh | undefined {
  const globe = id.startsWith('custom:');
  const materials = globe ? ['--accent'] as const : Object.hasOwn(brandInks, id) ? brandInks[id] : undefined;
  if (!materials) return;
  const key = globe ? 'globe' : id;
  const cached = meshes.get(key);
  if (cached) return cached;

  const packed: number[] = [];
  function append(geometry: BufferGeometry, material: number) {
    const { index } = geometry;
    const point = geometry.getAttribute('position');
    for (let i = 0; i < (index?.count ?? point.count); i += 3) {
      const a = index?.getX(i) ?? i, b = index?.getX(i + 1) ?? i + 1, c = index?.getX(i + 2) ?? i + 2;
      let ink = material;
      if (id === 'google-search') {
        const x = (point.getX(a) + point.getX(b) + point.getX(c)) / 3;
        const y = (point.getY(a) + point.getY(b) + point.getY(c)) / 3;
        ink = y > .25 ? 1 : x < -.36 && y > -.40 ? 2 : y < -.34 && x < .52 ? 3 : 0;
      }
      for (const j of [a, b, c]) packed.push(point.getX(j), point.getY(j), point.getZ(j), ink);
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
    append(new BoxGeometry(1.84, .31, 1.18).translate(0, -.45, .06), 1);
    append(new BoxGeometry(1.55, .82, .76).translate(0, .08, -.13), 0);
    append(new BoxGeometry(1.53, .29, .16).translate(0, -.22, .30), 1);
    append(new CylinderGeometry(.34, .39, .22, 12).rotateX(Math.PI / 2).translate(0, .05, .30), 1);
    append(new CylinderGeometry(.25, .25, .06, 10).rotateX(Math.PI / 2).translate(0, .05, .43), 2);
    append(new BoxGeometry(.26, .16, .09).translate(-.50, .27, .27), 1);
  } else {
    const { viewBox, path } = siteMarkPaths[id];
    const [, , w, h] = viewBox.split(' ').map(Number);
    const scale = 2.06 / Math.max(w, h);
    const depth = (id === 'youtube' ? .60 : .46) / scale;
    const [outline] = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${path}"/></svg>`).paths;
    append(new ExtrudeGeometry(SVGLoader.createShapes(outline), { depth, bevelEnabled: false, curveSegments: 5 })
      .translate(-w / 2, -h / 2, -depth / 2).scale(scale, -scale, scale), 0);
    if (id === 'youtube') {
      const play = new Shape().moveTo(-.20, .27).lineTo(.28, 0).lineTo(-.20, -.27).closePath();
      append(new ExtrudeGeometry(play, { depth: .54, bevelEnabled: false }).translate(0, 0, -.27), 1);
    }
  }

  const model = { mesh: new Float32Array(packed), materials };
  meshes.set(key, model);
  return model;
}
