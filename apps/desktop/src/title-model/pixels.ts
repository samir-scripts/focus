const size = 56;

type ThemeColor = `--${string}`;
type TitleMaterial = ThemeColor | readonly [ThemeColor, ThemeColor, number];

export interface TitleMesh {
  /** Packed triangle vertices: x, y, z, zero-based material index (same for all three vertices). */
  readonly mesh: Float32Array;
  /** Inherited #RRGGBB colors or sRGB blends, in mesh index order. */
  readonly materials: readonly [TitleMaterial, ...TitleMaterial[]];
  readonly hourglass?: { readonly glass: number; readonly sand: number };
}

function meshFit(mesh: Float32Array) {
  let radius = 0;
  for (let i = 0; i < mesh.length; i += 4) radius = Math.max(radius, Math.hypot(mesh[i], mesh[i + 1], mesh[i + 2]));
  return Math.min(size * .414, (size / 2 - 2) / Math.max(radius, .001));
}
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
type Color = [number, number, number];
const mix = (a: Color, b: Color, t: number): Color => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

export function titleInks(element: HTMLElement, materials: TitleMesh['materials']) {
  const style = getComputedStyle(element);
  const rgb = (name: string): Color => {
    const hex = parseInt(style.getPropertyValue(name).trim().slice(1), 16);
    return [hex >> 16, hex >> 8 & 255, hex & 255];
  };
  const paper = rgb('--canvas');
  const light = rgb(style.colorScheme === 'dark' ? '--ink' : '--surface');
  return materials.flatMap(material => {
    // Keep white logo fills opaque and recognizably white on dark paper.
    if (material === '--site-white') return [218, 228, 238, 248, 255].map((v): Color => [v, v, v]);
    const base = typeof material === 'string' ? rgb(material) : mix(rgb(material[0]), rgb(material[1]), material[2]);
    return [mix(paper, base, .15), mix(paper, base, .43), mix(base, paper, .14), base, mix(base, light, .40)];
  });
}

// A single software-rendered rest frame when there is no WebGL context.
export function drawRest(canvas: HTMLCanvasElement, mesh: Float32Array, inks: Color[], hourglass?: TitleMesh['hourglass']) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const fit = meshFit(mesh);
  const image = ctx.createImageData(size, size);
  const depth = new Float32Array(size * size).fill(-Infinity);
  const cs = Math.cos(-.29), sn = Math.sin(-.29), ca = Math.cos(.12), sa = Math.sin(.12);
  function transform(i: number) {
    const x = mesh[i], y = mesh[i + 1], z = mesh[i + 2];
    const grain = hourglass === undefined ? -1 : mesh[i + 3] - hourglass.sand;
    const height = grain >= 0 && grain < 3 ? y - .015 - grain * 4 * .039 : y;
    const rz = cs * z - sn * x;
    return [size / 2 + fit * (cs * x + sn * z), size / 2 - fit * (ca * height - sa * rz), sa * height + ca * rz];
  }
  for (let i = 0; i < mesh.length; i += 12) {
    const a = transform(i), b = transform(i + 4), c = transform(i + 8);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < .00001) continue;
    const nx = (uy * vz - uz * vy) * fit, ny = (uz * vx - ux * vz) * fit;
    const tone = Math.max(0, Math.min(4, 1.70 + 2.55 * Math.sign(det) *
      (-.45 * nx - .72 * ny + .65 * det) / Math.hypot(nx, ny, det)));
    const glass = mesh[i + 3] === hourglass?.glass;
    const coverage = Math.abs(det) / Math.hypot(nx, ny, det) < .35 ? 11 : 1;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
        const dx = x + .5 - a[0], dy = y + .5 - a[1];
        const s = (dx * vy - dy * vx) / det, t = (dy * ux - dx * uy) / det;
        if (s < 0 || t < 0 || s + t > 1) continue;
        if (glass && bayer[(y % 4) * 4 + x % 4] > coverage) continue;
        const z = a[2] + s * uz + t * vz, at = y * size + x;
        if (z < depth[at]) continue;
        depth[at] = z;
        const floor = Math.floor(tone);
        const level = floor + Number(tone - floor > (bayer[(y % 4) * 4 + x % 4] + .5) / 16);
        const color = inks[mesh[i + 3] * 5 + level];
        image.data[at * 4] = color[0]; image.data[at * 4 + 1] = color[1];
        image.data[at * 4 + 2] = color[2]; image.data[at * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return true;
}

export function createTitleRenderer(canvas: HTMLCanvasElement, { mesh, materials, hourglass }: TitleMesh) {
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  let ready = false;
  try {
    if (!program || !buffer || !vao || !vertex || !fragment) return;
    gl.shaderSource(vertex, `#version 300 es
      layout(location=0) in vec4 point;
      uniform vec4 orbit;
      ${hourglass ? 'uniform int grainStep;' : ''}
      out vec3 view;
      flat out int material;
      void main() {
        float z = orbit.x * point.z - orbit.y * point.x;
        float height = point.y;
        ${hourglass ? `int grain = int(point.w) - ${hourglass.sand};
        if (grain >= 0 && grain < 3) height -= .015 + float((grainStep + grain * 4) % 12) * .039;` : ''}
        view = vec3(orbit.x * point.x + orbit.y * point.z,
          orbit.z * height - orbit.w * z, orbit.w * height + orbit.z * z);
        material = int(point.w);
        gl_Position = vec4(view.xy, -view.z, 1.0);
        gl_Position.xyz *= ${(meshFit(mesh) * 2 / size).toFixed(8)};
      }`);
    gl.shaderSource(fragment, `#version 300 es
      precision highp float;
      in vec3 view;
      flat in int material;
      uniform vec3 inks[${materials.length * 5}];
      out vec4 pixel;
      const int bayer[16] = int[16](${bayer.join(',')});
      void main() {
        vec3 n = normalize(cross(dFdx(view), dFdy(view)));
        float tone = clamp(1.70 + 2.55 * dot(vec3(-.45, .72, .65), n), 0.0, 4.0);
        ivec2 at = ivec2(gl_FragCoord.xy);
        int pattern = bayer[((55 - at.y) % 4) * 4 + at.x % 4];
        ${hourglass ? `if (material == ${hourglass.glass} && pattern > (abs(n.z) < .35 ? 11 : 1)) discard;` : ''}
        float threshold = (float(pattern) + .5) / 16.0;
        int level = int(tone) + (fract(tone) > threshold ? 1 : 0);
        pixel = vec4(inks[material * 5 + level], 1.0);
      }`);
    gl.compileShader(vertex);
    gl.compileShader(fragment);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const orbit = gl.getUniformLocation(program, 'orbit');
    const color = gl.getUniformLocation(program, 'inks[0]');
    const grainStep = hourglass ? gl.getUniformLocation(program, 'grainStep') : null;
    if (!orbit || !color || gl.getError() !== gl.NO_ERROR) return;
    ready = true;
    let firstDraw = true;
    return {
      theme(inks: Color[]) { gl.uniform3fv(color, inks.flat().map(channel => channel / 255)); },
      draw(yaw: number, pitch: number, sand = 0) {
        gl.uniform4f(orbit, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
        if (grainStep) gl.uniform1i(grainStep, sand);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 4);
        if (firstDraw) {
          firstDraw = false;
          if (gl.getError() !== gl.NO_ERROR) throw new Error('Title model draw failed');
        }
      },
      destroy() {
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.useProgram(null);
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      },
    };
  } finally {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!ready) {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  }
}
