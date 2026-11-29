import type { TitleMesh } from './pixels';

type Point = [number, number, number];
type Pair = [number, number];
const colors: TitleMesh['materials'] = ['--accent', '--secondary', ['--accent', '--secondary', .39]];
const glass = 3;
const sand = 5;
const tau = 2 * Math.PI;

// Packet 11: geometry and material assignments from the frozen desktop replay.
function build(hourglass: boolean): TitleMesh {
  const packed: number[] = [];
  function face(points: Point[], ink: number) {
    for (let i = 1; i < points.length - 1; i++) packed.push(...points[0], ink, ...points[i], ink, ...points[i + 1], ink);
  }
  function sides(a: Point[], b: Point[], ink: number) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face([a[i], a[j], b[j], b[i]], ink);
    }
  }
  function corners(width: number, height: number, cut: number): Pair[] {
    const a = width / 2, b = height / 2, c = Math.min(cut, a / 2, b / 2);
    return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, cut: number, ink: number, bevel = .04) {
    const poly = corners(w, h, cut);
    const loop = (scale: number, depth: number): Point[] => poly.map(([u,v]) => [x + u * scale, y + v * scale, z + depth]);
    const back = loop(.96,-d/2), edge = loop(1,d/2-Math.min(.045,d*.22)), front = loop(1-bevel,d/2);
    sides(back, edge, ink); sides(edge, front, ink);
    face(front, ink); face(back.reverse(), ink);
  }
  if (!hourglass) {
    box(0,-.82,0,2.25,.17,.72,.04,0);
    [.58,1.12,1.76].forEach((h,i) => box((i-1)*.71,-.73+h/2,0,.49,h,.52,.035,i===2?2:0));
    return { mesh: new Float32Array(packed), materials: colors };
  }
  for (const s of [-1,1]) {
    const loop = (r: number, y: number): Point[] => corners(r*2,r*1.72,.15).map(([x,z]) => [x,s*y,z]);
    const inner = loop(.71,.76), lower = loop(.78,.80), upper = loop(.78,.96), outer = loop(.71,1.025);
    sides(inner,lower,0); sides(lower,upper,8); sides(upper,outer,0);
    face(inner,8); face(outer,0);
  }
  for (const [x,z] of [[-.60,-.42],[.60,.42]]) {
    box(x,0,z,.086,1.56,.086,.012,8,.02);
    for (const y of [-.72,.72]) box(x,y,z,.13,.115,.13,.022,0);
  }
  const point = ([y,r]: Pair, angle: number): Point => [r*Math.sin(angle),y,r*Math.cos(angle)];
  function shell(profile: Pair[], n: number, ink: number, closed = false) {
    const loops = profile.map(p => Array.from({length:n}, (_,i) => point(p,tau*i/n)));
    for (let j=1; j<loops.length; j++) sides(loops[j-1],loops[j],ink);
    if (closed) { face(loops[0],ink); face(loops[loops.length-1],ink); }
  }
  const profile: Pair[] = [[-.81,.65],[-.69,.64],[-.52,.54],[-.25,.23],[-.065,.076],[.065,.076],[.25,.23],[.52,.54],[.69,.64],[.81,.65]];
  shell(profile,10,glass);
  for (let i=0; i<6; i++) {
    const a=tau*i/6;
    for (let j=1; j<profile.length; j++) {
      const p=profile[j-1], q=profile[j];
      face([point(p,a-.047),point(p,a+.047),point(q,a+.047),point(q,a-.047)],4);
    }
  }
  shell([[.015,.043],[.25,.19],[.52,.485],[.56,.50]],12,1,true);
  shell([[-.79,.565],[-.746,.575],[-.64,.39],[-.48,.04]],12,1,true);
  for (let i=0; i<3; i++) box(0,0,0,.085,.095,.085,.015,sand+i,.01);
  return { mesh: new Float32Array(packed), hourglass: { glass, sand }, materials: [
    ...colors, ['--ink','--accent',.4], ['--ink','--accent',.55],
    '--secondary', '--secondary', '--secondary', ['--accent','--canvas',.45],
  ] };
}

export const statisticsModel = build(false);
export const hourglassModel = build(true);
