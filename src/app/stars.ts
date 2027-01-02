import { pic } from './art';

/** The stars of the menu: one cloud of points that flies together into a picture of each game. */
export interface Sky { show: (k: string, colour: number[]) => void; burst: () => void; touch: (x: number, y: number, on: boolean) => void; stop: () => void }
const N = 18000, AMBIENT = 900, TIME = 1500, maps = new Map<string, Promise<Float32Array<ArrayBuffer>>>();
// every star has its place in the line of all stars; the places are shuffled, so a slow phone can draw only the first half of them
const place = (() => { const a = Uint32Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i; i--) { const j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; })();

/** Reads a picture (light = many stars) and chooses a place for every star, from -0.5 to 0.5. */
async function read(k: string): Promise<Float32Array<ArrayBuffer>> {
  const im = new Image(); im.src = pic('stars/' + k)!; await im.decode();
  const w = im.width, h = im.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, w, h).data, sum = new Float32Array(w * h); let t = 0; for (let i = 0; i < w * h; i++) { const v = d[i * 4]; if (v > 14) t += v; sum[i] = t; }
  const pts: number[][] = []; for (let n = AMBIENT; n < N; n++) { const r = Math.random() * t; let a = 0, b = sum.length - 1; while (a < b) { const m = (a + b) >> 1; if (sum[m] < r) a = m + 1; else b = m; } pts.push([(a % w + Math.random()) / w - .5, (Math.floor(a / w) + Math.random()) / h - .5]); }
  for (let n = 0; n < AMBIENT; n++) pts.push([(Math.random() - .5) * 1.5, (Math.random() - .5) * 2.9]); // a few stay in the sky around
  pts.sort((a, b) => a[1] - b[1] + (a[0] - b[0]) * .3); const out = new Float32Array(N * 2); pts.forEach((p, i) => { out[place[i] * 2] = p[0]; out[place[i] * 2 + 1] = p[1]; }); return out;
}
export const starsOf = (k: string) => { let m = maps.get(k); if (!m) { m = read(k); m.catch(() => maps.delete(k)); maps.set(k, m); } return m; };

const VERT = `attribute vec2 a, b; attribute vec4 s; uniform float t, c, x, size, dpr; uniform vec2 mid, full; uniform vec3 m, c0, c1; varying vec4 v;
void main() {
  float d = clamp(t * 1.5 - s.x * .5, 0., 1.), e = d < .5 ? 4. * d * d * d : 1. - pow(-2. * d + 2., 3.) / 2., k = sin(e * 3.14159), g = k * (s.y - .25) * 2.6;
  vec2 p = mat2(cos(g), sin(g), -sin(g), cos(g)) * mix(a, b, e) * (1. + k * (s.z * .9 - .25)) * size;
  p = p * (1. + x * x * (1. + s.z * 9.)) + mid + vec2(sin(c * .9 + s.x * 40.), cos(c * .8 + s.y * 40.)) * (.5 + s.w * .8);
  vec2 f = p - m.xy; float l = length(f); p += f / max(l, 1.) * m.z * 46. * exp(-l * l / 5200.);
  float big = step(.975, s.w), tw = .62 + .38 * sin(c * (1. + s.y * 3.) + s.x * 60.);
  gl_Position = vec4(p.x / full.x * 2. - 1., 1. - p.y / full.y * 2., 0., 1.);
  gl_PointSize = (1.4 + s.y * .95 + big * 3.) * dpr * (1. + k * .5) * (1. + x * x * 3.);
  v = vec4(mix(mix(c0, c1, e), vec3(1.), .25 + s.z * .45), tw * (.72 + s.w * .28) * (1. - smoothstep(.8, 1., x)));
}`, FRAG = `precision mediump float; varying vec4 v; void main() { float k = smoothstep(1., .1, length(gl_PointCoord - .5) * 2.) * v.a; gl_FragColor = vec4(v.rgb * k, k * .6); }`;

/** Draws the stars on a canvas; `area` is the element in which the picture stands. Null when the phone can't do it. */
export function sky(cv: HTMLCanvasElement, area: HTMLElement, lost: () => void): Sky | null {
  const gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false }); if (!gl) return null;
  const P = gl.createProgram()!; for (const [ty, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const x = gl.createShader(ty)!; gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(P, x); }
  gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return null; gl.useProgram(P);
  const buffer = (name: string, n: number) => { const b = gl.createBuffer(), l = gl.getAttribLocation(P, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); return b; };
  const A = buffer('a', 2), B = buffer('b', 2), S = buffer('s', 4), put = (b: WebGLBuffer | null, d: Float32Array<ArrayBuffer>) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }, U = Object.fromEntries(['t', 'c', 'x', 'size', 'dpr', 'mid', 'full', 'm', 'c0', 'c1'].map((n) => [n, gl.getUniformLocation(P, n)]));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, seed = Float32Array.from({ length: N * 4 }, Math.random), start = Float32Array.from({ length: N * 2 }, (_, i) => (Math.random() - .5) * (i % 2 ? 2.4 : 1.1));
  let from = start, to = start, c0 = [.6, .7, 1], c1 = c0, t0 = 0, out = 0, pull = 0, count = N, slow = 0, frames = 0, last = 0, raf = 0, want = '', dead = false; const m = [0, 0, 0];
  put(S, seed); put(A, from); put(B, to); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let box = { w: 0, h: 0, x: 0, y: 0, s: 0, d: 1 }; const measure = () => { const r = cv.getBoundingClientRect(), a = area.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); box = { w: r.width, h: r.height, x: a.left - r.left + a.width / 2, y: a.top - r.top + a.height / 2, s: Math.min(a.width * .96, a.height), d }; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); gl.viewport(0, 0, cv.width, cv.height); };
  const ro = new ResizeObserver(measure); ro.observe(cv); ro.observe(area); measure();
  /** Where every star is now, so that a quick swipe turns the flight without a jump. */
  const here = (t: number) => { const r = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const q = i * 4, d = Math.min(1, Math.max(0, t * 1.5 - seed[q] * .5)), e = d < .5 ? 4 * d * d * d : 1 - (-2 * d + 2) ** 3 / 2, k = Math.sin(e * Math.PI), g = k * (seed[q + 1] - .25) * 2.6, z = 1 + k * (seed[q + 2] * .9 - .25), x = (from[i * 2] + (to[i * 2] - from[i * 2]) * e) * z, y = (from[i * 2 + 1] + (to[i * 2 + 1] - from[i * 2 + 1]) * e) * z; r[i * 2] = Math.cos(g) * x - Math.sin(g) * y; r[i * 2 + 1] = Math.sin(g) * x + Math.cos(g) * y; } return r; };
  const at = () => (still ? 1 : Math.min(1, (performance.now() - t0) / TIME));
  const draw = (now: number) => {
    raf = requestAnimationFrame(draw); if (document.hidden) return; const t = at(), gap = now - last; if (t === 1 && !pull && !out && m[2] < .01 && gap < 30) return; // calm stars need only half of the frames
    if (t < 1 && gap < 200 && frames++ < 400) { slow = slow * .9 + gap * .1; if (slow > 42 && frames > 20 && count > N / 3) { count = Math.round(count * .65); frames = 0; slow = 0; } } last = now;
    m[2] += (pull - m[2]) * .12; gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(U.t, t); gl.uniform1f(U.c, still ? 1 : now / 1000 % 3600); gl.uniform1f(U.x, out ? Math.min(1, (now - out) / 800) : 0); gl.uniform1f(U.size, box.s); gl.uniform1f(U.dpr, box.d * Math.sqrt(N / count)) /* fewer stars are bigger */; gl.uniform2f(U.mid, box.x, box.y); gl.uniform2f(U.full, box.w, box.h); gl.uniform3f(U.m, m[0], m[1], m[2]); gl.uniform3fv(U.c0, c0); gl.uniform3fv(U.c1, c1); gl.drawArrays(gl.POINTS, 0, count);
  };
  raf = requestAnimationFrame(draw); const gone = (e: Event) => { e.preventDefault(); if (!dead) lost(); }; cv.addEventListener('webglcontextlost', gone);
  const show = (k: string, colour: number[], tries = 3) => { want = k; void starsOf(k).then((p) => { if (want !== k || dead) return; const t = at(), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; from = t < 1 ? here(t) : to; c0 = c0.map((v, i) => v + (c1[i] - v) * e); c1 = colour; to = p; put(A, from); put(B, to); t0 = performance.now(); frames = 0; slow = 0; }).catch(() => { setTimeout(() => { if (want === k && !dead && tries) show(k, colour, tries - 1); }, 900); }); }; // a weak network: try again
  return {
    show: (k, colour) => show(k, colour),
    burst: () => { out = performance.now(); }, touch: (x, y, on) => { const r = cv.getBoundingClientRect(); m[0] = x - r.left; m[1] = y - r.top; pull = on && !still ? 1 : 0; },
    stop: () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('webglcontextlost', gone); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
