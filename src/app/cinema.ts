// The film set of Mafia and Bunker: painted people on flat planes in a real 3D room, seen through a camera that flies. One shader, about a hundred planes.
import type { Place } from '../shared/party/core';
import { COLORS, pic } from './art';
import { fx, type Effect } from './sound';
type V3 = number[];
type RGB = [number, number, number];
export interface Actor { id: string; c: number; name: string; on: boolean }
export interface Ballot { a: string; b: string }
export interface Hooks { say: (big: string, small?: string) => void; flash: (colour: string, ms: number) => void; lost: () => void; /** The narrator says a line. */ tell?: (k: string) => void }
interface Tex { t: WebGLTexture; w: number; h: number }
interface Body { id: string; c: number; name: string; i: number; a: number; on: boolean; hat: boolean; light: V3; want: V3; /** Somewhere else than on the own seat: angle, distance. */ at: [number, number] | null }
/** A vote on the table: it slides from the voter to the person it is for. */
interface Chip { to: string; c: number; a: number; r: number; f: [number, number]; s: number; hit: boolean; spin: number }
const WEATHER: Record<Place, Effect> = { city: 'rain', train: 'rails', ship: 'waves', bukhara: 'crickets' }, FLY = 560, hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), out = (t: number) => 1 - (1 - t) ** 3, lin = (t: number) => t;
const near = (f: number, t: number) => { let d = (t - f) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return f + d; };
const at = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, -Math.cos(a) * r], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const FIRE: RGB = [1.5, 0.66, 0.26], BLOOD: RGB = [0.95, 0.17, 0.1], TORCH: RGB = [1.05, 1.02, 0.86], CURE: RGB = [0.5, 1, 0.66], NONE: RGB = [0, 0, 0];
const VS = `#version 300 es
in vec3 p;in vec2 u;uniform mat4 m;out vec2 v;out vec3 w;void main(){v=u;w=p;gl_Position=m*vec4(p,1.);}`;
const FS = `#version 300 es
precision highp float;in vec2 v;in vec3 w;out vec4 o;uniform sampler2D t;uniform int k,n;uniform float lod,al,gain,lamp,night,hot;uniform vec2 mb;uniform vec3 tint,own;
vec4 tap(vec2 q){return texture(t,clamp(q,.002,.998),lod);}
void main(){
 if(k==2){float d=length(v-.5)*2.;o=vec4(tint*pow(max(0.,1.-d),2.2)*al,0.);return;}
 if(k==3){o=vec4(tint*al,al);return;}
 if(k==4){o=vec4(texture(t,v,lod).rgb*tint,1.);return;}
 if(k==5){float a=pow(max(0.,1.-abs(v.x*2.-1.)),1.6)*smoothstep(0.,.75,v.y)*smoothstep(1.,.93,v.y);o=vec4(tint*a*al,0.);return;}
 vec4 c=vec4(0.);
 if(n==0&&lod<.3)c=tap(v);
 else{float s=exp2(lod)*.0016,g=0.;for(int i=-n;i<=n;i++){vec2 q=n>0?v+mb*float(i)/float(n):v;c+=tap(q)*.5+(tap(q+vec2(0.,s))+tap(q-vec2(0.,s)))*.25;g+=1.;}c/=g;}
 float d=length(vec3(w.x,w.y-.9,w.z)),l=lamp*1.9/(1.+d*d*.42);
 vec3 warm=vec3(1.18,.96,.7)*l,cold=vec3(.5,.72,1.3)*(.52+.35*clamp(w.y,0.,1.5))*night,amb=vec3(.16,.13,.13)*(1.-min(night,1.)*.5);
 vec3 f=(warm+cold+amb)*gain+own;if(k==1)f=(vec3(.62,.55,.5)*(.35+.65*lamp)*(1.-min(night,1.)*.5)+vec3(.24,.35,.62)*night)*gain+own;
 vec3 r=c.rgb*f;r=mix(r,vec3(dot(r,vec3(.35,.5,.15)))*vec3(1.35,.2,.16),hot);
 o=vec4(r,c.a)*al;}`;
export class Stop extends Error {}
/** All films run this much faster than they were drawn. */
const PACE = 0.76;
const RW = 5.2, pics = (...n: string[]) => n.map((x) => pic('cine/' + x)!);
/** What a film needs; fetched while people are still in the lobby. */
export const reel = (k: 'mafia' | 'bunker', cast: number[], place: Place = 'city') => [...(k === 'mafia' ? pics(...(place === 'city' ? ['room'] : ['room-' + place, 'view-' + place]), 'table', 'chair', 'hat', 'glass', 'ash', 'gun') : pics('bwall', 'btable', 'bdoor')), ...cast.map((c) => pic(`cine/${k === 'mafia' ? 'p' : 'b'}${c}`)!)];

export class Cinema {
  private gl: WebGL2RenderingContext; private U: Record<string, WebGLUniformLocation | null> = {}; private T: Record<string, Tex> = {}; private asked = new Map<string, Promise<void>>();
  private cam: Record<string, number> = { a: Math.PI, r: 1.2, y: 1.35, la: 0, lr: 4.6, ly: 1.25, hh: 0.9, hw: 0.7, roll: 0 };
  private V: Record<string, number> = { lamp: 0, night: 0, dim: 0, red: 0, door: 0, shake: 0, bolt: 0 };
  private tw: { f: Record<string, number>; g: Record<string, number>; s: number; ms: number; e: (t: number) => number } | null = null; private anims: { k: string; f: number; to: number; s: number; ms: number }[] = [];
  private run = 0; private raf = 0; private body: Body[] = []; private R = 1.62; private focus = ''; private chips = new Map<string, Chip>();
  private M = new Float32Array(16); private eye: V3 = [0, 0, 0]; private right: V3 = [1, 0, 0]; private up: V3 = [0, 1, 0]; private yaw = 0; private spin = 0; private pt = 0; private asp = 1; private q = 0; private slow = 0; private skip = false; private side = 1; private still = 0; private asleep = false; private gone = false; private nextBolt = 0;
  private drag = 0; private dragTo = 0; private quiet = matchMedia('(prefers-reduced-motion: reduce)').matches; private seen: ResizeObserver; private q5 = new Float32Array(20); ready: Promise<void>;
  constructor(private cv: HTMLCanvasElement, private kind: 'mafia' | 'bunker', private hook: Hooks, private place: Place = 'city') {
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('webgl2'); this.gl = gl;
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'shader'); return x; };
    const P = gl.createProgram()!; gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(P, 0, 'p'); gl.bindAttribLocation(P, 1, 'u'); gl.linkProgram(P); gl.useProgram(P);
    for (const n of ['m', 't', 'k', 'n', 'lod', 'al', 'gain', 'lamp', 'night', 'hot', 'mb', 'tint', 'own']) this.U[n] = gl.getUniformLocation(P, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, 80, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    cv.addEventListener('webglcontextlost', this.lost); this.q = Math.min(devicePixelRatio || 1, 2); this.seen = new ResizeObserver(() => { if (!this.gone && this.T.room) this.draw(performance.now()); }); this.seen.observe(cv);
    this.T.lamp = this.tex(shade(kind)); const set = kind === 'mafia' ? [place === 'city' ? 'room' : 'room-' + place, ...(place === 'city' ? [] : ['view-' + place]), 'table', 'chair', 'hat', 'glass', 'ash', 'gun'] : ['bwall', 'btable', 'bdoor'];
    this.ready = Promise.all(set.map((n) => this.load(n, { bwall: 'room', btable: 'table', bdoor: 'door', ['room-' + place]: 'room', ['view-' + place]: 'view' }[n] ?? n))).then(() => { if (!this.gone) this.raf = requestAnimationFrame(this.frame); });
  }
  private lost = (e: Event) => { e.preventDefault(); this.hook.lost(); };
  dispose() { this.gone = true; this.run++; cancelAnimationFrame(this.raf); this.seen.disconnect(); this.cv.removeEventListener('webglcontextlost', this.lost); for (const x of Object.values(this.T)) this.gl.deleteTexture(x.t); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  /** Nothing is drawn while another picture covers the set. */
  sleep(on: boolean) { this.asleep = on; }
  private tex(src: HTMLImageElement | HTMLCanvasElement): Tex { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); return { t, w: src.width, h: src.height }; }
  private load(file: string, as: string) { let p = this.asked.get(as); if (!p) { const i = new Image(); i.src = pic('cine/' + file)!; p = i.decode().then(() => { if (!this.gone) { this.T[as] = this.tex(i); if (as === 'view') { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); } if (/^p\d/.test(as)) this.face(i, Number(as.slice(1))); } }).catch(() => { this.asked.delete(as); }); this.asked.set(as, p); } return p; }
  /** Who is at the table. More people sit at a bigger table. */
  cast(l: Actor[]) {
    const n = l.length, span = (Math.min(246, (n - 1) * 31) * Math.PI) / 180; this.R = 1.62 + Math.max(0, n - 9) * 0.085;
    this.body = l.map((x, i) => { const old = this.body.find((b) => b.id === x.id); void this.load((this.kind === 'mafia' ? 'p' : 'b') + x.c, 'p' + x.c); return { id: x.id, c: x.c, name: x.name, i, a: -span / 2 + (span * i) / Math.max(1, n - 1), on: old ? old.on || x.on : x.on, hat: old?.hat ?? !x.on, light: old?.light ?? [0, 0, 0], want: old?.want ?? [0, 0, 0], at: null }; });
  }
  /** Somebody's chair is empty from now on. */
  leave(id: string) { const b = this.get(id); if (b) { b.on = false; b.hat = this.kind === 'mafia'; b.at = null; } }
  /** Back on the own chair, for the replay of an old vote. */
  sit(id: string) { const b = this.get(id); if (b) { b.on = true; b.hat = false; b.at = null; } }
  private get(id: string) { return this.body.find((b) => b.id === id); }
  light(id: string, c: RGB) { const b = this.get(id); if (b) b.want = c; }
  dark() { for (const b of this.body) b.want = NONE; }
  // ---- time ----
  private wait(ms: number, id: number) { return this.hold(ms * PACE, id); }
  private hold(ms: number, id: number) { return new Promise<void>((ok, no) => setTimeout(() => (id === this.run ? ok() : no(new Stop())), ms)); }
  private shot(to: Record<string, number>, ms: number, id: number, e = io) { const f = { ...this.cam }, g = { ...to }; for (const k of ['a', 'la']) if (k in g) g[k] = near(f[k], g[k]); this.tw = { f, g, s: performance.now(), ms: this.quiet ? 1 : ms * PACE, e }; return this.wait(ms, id); }
  private cut(to: Record<string, number>) { this.tw = null; Object.assign(this.cam, { roll: 0 }, to); this.spin = 0; this.yaw = NaN; }
  private anim(k: string, to: number, ms: number) { this.anims = this.anims.filter((x) => x.k !== k); this.anims.push({ k, f: this.V[k], to, s: performance.now(), ms: ms * 0.85 }); }
  private each(ms: number, id: number, f: (t: number) => void) { const s = performance.now(); return new Promise<void>((ok, no) => { const go = () => { if (id !== this.run || this.gone) return no(new Stop()); const t = clamp((performance.now() - s) / (ms * PACE)); f(t); if (t < 1) requestAnimationFrame(go); else ok(); }; go(); }); }
  /** Plays a scene; the scene that was on stops. True when it was played to its end. */
  async play(f: (id: number) => Promise<unknown>): Promise<boolean> { const id = ++this.run; this.hook.say(''); for (const b of this.body) b.at = null; this.tw = null; this.anim('red', 0, 250); this.V.shake = 0; await this.ready; if (id !== this.run || this.gone) return false; try { await f(id); return true; } catch (e) { if (e instanceof Stop) return false; throw e; } }
  // ---- places for the camera ----
  private get Y() { return this.kind === 'mafia' ? 0.47 : 0.5; }
  private wide() { const tall = this.asp < 0.8, k = this.R / 1.62; return { a: Math.PI, r: (tall ? 4.35 : this.asp < 1.3 ? 4 : 3.75) * k, y: (tall ? 2.55 : 2) * k, la: 0, lr: 0, ly: tall ? 0.1 : 0.2, hh: 1.05 * k, hw: (tall ? 1.42 : this.asp < 1.3 ? 1.62 : 2.05) * k, roll: 0 }; }
  private close(b: Body, side = 1, low = false) { const h = this.kind === 'mafia' ? 0.5 : 0.56; return { a: b.a + side * 0.42, r: 0.52 + (this.R - 1.62), y: low ? 0.24 : 0.56, la: b.a, lr: this.R, ly: this.Y, hh: h, hw: 0.37, roll: side * -0.025 }; }
  private day(ms = 600) { this.anim('night', 0, ms); this.anim('lamp', 1, ms); this.anim('dim', 0, ms); this.dark(); }
  // ---- scenes ----
  /** The film begins: the city in the window, then the lamp goes on over the table. */
  open = async (id: number) => {
    this.focus = ''; this.dark(); Object.assign(this.V, { lamp: 0, night: 0, dim: 0, red: 0, door: 0 }); this.anims = []; this.cut({ a: Math.PI, r: 1.2, y: 1.35, la: 0, lr: 4.6, ly: this.kind === 'mafia' ? 1.25 : 1, hh: 0.95, hw: 0.75 }); fx('open'); fx(this.kind === 'bunker' ? 'wind' : WEATHER[this.place]); if (this.place === 'train') fx('whistle'); if (this.place === 'ship') fx('horn');
    this.anim('lamp', 0.14, 1400); await this.shot({ r: 3.2 * (this.R / 1.62), y: 1.5, ly: 0.9 }, 2900, id); fx('lamp'); this.anim('lamp', 1, 450); await this.shot(this.wide(), 2200, id);
  };
  /** Looking round the table, without end. */
  rest = async (id: number) => { this.focus = ''; this.day(); let s = 1; await this.shot(this.wide(), 1300, id); for (;;) { const w = this.wide(); await this.shot({ ...w, a: w.a + s * 0.34, y: w.y * 0.82 }, 9000, id, (t) => t * t * (3 - 2 * t)); s = -s; } };
  /** Somebody is speaking: the camera flies to them and stays, and now and then looks from another side. */
  speak = async (id: number, who: string, me = false) => {
    const b = this.get(who); if (!b) return this.rest(id); this.day(); this.anim('dim', 1, 700); this.side = -this.side; this.focus = who; fx('whoosh'); const c = this.close(b, this.side); await this.shot(c, 1050, id); fx('thud'); let s = this.side; await this.shot({ ...c, a: b.a + s * 0.2, r: c.r + 0.16, hh: c.hh * 0.87, hw: 0.33 }, 4200, id, lin);
    if (me) return this.rest(id); // the speaker wants to see the faces of the others
    for (let i = 0; ; i++) { s = -s; if (i % 3 === 1) { this.cut({ a: b.a + Math.PI + s * 0.5, r: 1.5, y: 0.95, la: b.a, lr: this.R, ly: this.Y - 0.05, hh: 0.85, hw: 0.7 }); await this.shot({ a: b.a + Math.PI - s * 0.3 }, 6500, id, lin); } else { const k = this.close(b, s, i % 3 === 2); this.cut(k); await this.shot({ ...k, a: b.a + s * 0.12, r: k.r + 0.14, hh: k.hh * 0.88, hw: 0.33 }, 6500, id, lin); } }
  };
  /** Somebody throws in a remark. */
  line = async (id: number, who: string, text: string) => { const b = this.get(who); if (!b) return; this.anim('dim', 1, 400); this.side = -this.side; this.focus = who; fx('whoosh'); const c = this.close(b, this.side, true); await this.shot(c, 700, id); this.hook.say(b.name, text); await this.shot({ ...c, a: b.a + this.side * 0.15, hh: c.hh * 0.88 }, Math.min(5200, 2200 + text.length * 45), id, lin); this.hook.say(''); };
  /** A finger points: from one face to the other. */
  accuse = async (id: number, from: string, to: string, text: string) => {
    const A = this.get(from), B = this.get(to); if (!A || !B) return; const s = Math.sign(B.a - A.a) || 1; this.anim('dim', 1, 300); this.focus = from; await this.shot(this.close(A, -s), 500, id, out); this.hook.say(A.name, text); await this.wait(900, id); fx('whoosh'); await this.shot({ ...this.close(B, s), y: 0.3 }, 620, id); this.focus = to; fx('hit'); this.V.red = 0.8; this.anim('red', 0.2, 800); await this.shot({ ...this.close(B, s * 0.3), y: 0.26, hh: 0.43, hw: 0.32, roll: 0 }, 2100, id, lin); this.hook.say(''); this.anim('red', 0, 400);
  };
  // ---- the vote ----
  /** A vote is put down, moved or taken away. to = the voter: it stays closed in front of them. Nothing interrupts the picture. */
  put(from: string, to: string) {
    const A = this.get(from), old = this.chips.get(from); if (!A || old?.to === to) return; const now = performance.now(), at0: [number, number] = old ? this.where(old, now) : [A.a, this.R - 0.3]; this.chips.delete(from);
    this.chips.set(from, { to, c: A.c, a: 0, r: 0, f: at0, s: now, hit: false, spin: (hash(A.i + this.chips.size) - 0.5) * 1.2 }); this.lay(); if (to !== from) fx('whoosh');
  }
  /** The table is clean again. */
  sweep() { this.chips.clear(); }
  private where(k: Chip, now: number): [number, number] { const t = out(clamp((now - k.s) / FLY)); return [mix(near(k.a, k.f[0]), k.a, t), mix(k.f[1], k.r, t)]; }
  /** Chips lie in rows of three in front of a person. */
  private lay() { const n = new Map<string, number>(), now = performance.now(); for (const [id, k] of this.chips) { const b = this.get(k.to); if (!b) continue; const own = k.to === id, i = own ? 0 : n.get(k.to) ?? 0, r = this.R - (own ? 0.34 : 0.62) - Math.floor(i / 3) * 0.235, a = b.a + (own ? 0 : [0, -1, 1][i % 3] * 0.235 / r); if (!own) n.set(k.to, i + 1); if (Math.abs(a - k.a) + Math.abs(r - k.r) > 0.001) { if (k.r) { k.f = this.where(k, now); k.s = Math.max(k.s, now - FLY * 0.4); } k.a = a; k.r = r; } } }
  /** A heavy chip with the voter's own face. */
  private face(i: HTMLImageElement, c: number) {
    const e = document.createElement('canvas'), x = e.getContext('2d')!, maf = this.kind === 'mafia', w = i.width * (maf ? 0.6 : 0.62); e.width = e.height = 192; x.translate(96, 96); const g = x.createRadialGradient(-30, -40, 10, 0, 0, 96); g.addColorStop(0, '#fff3'); g.addColorStop(1, '#0005');
    x.fillStyle = COLORS[c]; x.beginPath(); x.arc(0, 0, 94, 0, 7); x.fill(); x.fillStyle = '#efe3c6'; for (let k = 0; k < 8; k++) { x.save(); x.rotate((k * Math.PI) / 4); x.fillRect(-11, -94, 22, 22); x.restore(); } x.fillStyle = g; x.beginPath(); x.arc(0, 0, 94, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, 69, 0, 7); x.fillStyle = '#2a1b12'; x.fill(); x.clip(); x.drawImage(i, (i.width - w) / 2, 0, w, w, -69, -69, 138, 138); x.restore(); x.lineWidth = 4; x.strokeStyle = '#1b0f08'; x.beginPath(); x.arc(0, 0, 70, 0, 7); x.stroke(); x.strokeStyle = '#e6c67e'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 73, 0, 7); x.stroke();
    this.T['chip' + c] = this.tex(e);
  }
  /** Everybody votes at the same time: one calm picture of the whole table, a little from above. */
  poll = async (id: number) => { this.focus = ''; this.day(); const w = this.wide(), p = { ...w, r: w.r * 0.84, y: w.y * 1.28, ly: 0.05, hh: w.hh * 0.97, hw: w.hw * 0.95 }; let s = 1; await this.shot(p, 1100, id); for (;;) { await this.shot({ ...p, a: p.a + s * 0.2 }, 8000, id, (t) => t * t * (3 - 2 * t)); s = -s; } };
  /** The lamp looks at whoever has most votes. */
  lead(l: string[]) { for (const b of this.body) b.want = l.includes(b.id) ? [0.55, 0.1, 0.06] : NONE; }
  /** The one who was chosen, with all those votes in front of them. */
  doom = async (id: number, who: string) => {
    const b = this.get(who); if (!b) return this.poll(id); this.anim('dim', 1.15, 500); this.focus = who; this.light(who, [0.5, 0.1, 0.06]); fx('whoosh'); const maf = this.kind === 'mafia', k = this.R - 1.62; await this.shot({ a: b.a + 0.3, r: 0.1 + k, y: 0.82, la: b.a, lr: this.R - 0.1, ly: maf ? 0.3 : 0.24, hh: 0.74, hw: 0.46, roll: 0 }, 900, id); fx('hit'); this.V.red = 0.85; this.anim('red', 0.12, 900); this.V.shake = 0.03; this.anim('shake', 0, 350); for (let i = 1; i < 4; i++) setTimeout(() => { if (id === this.run) fx('heart'); }, i * 800);
    await this.shot({ a: b.a - 0.06, r: 0.42 + k, y: 0.6, ly: maf ? 0.4 : 0.36, hh: 0.56, hw: 0.4 }, 9000, id, lin);
  };
  /** All votes once more, one after another in a single flowing shot, and then the face of the chosen one. from: how much of the time has gone already. */
  count = async (id: number, l: Ballot[], lead: number, per: number, from = 0) => {
    this.anim('night', 0, 300); this.anim('lamp', 1, 400); this.anim('dim', 0, 300); this.dark(); this.focus = ''; const t0 = performance.now() - from, left = (t: number) => t0 + t - performance.now(), w = this.wide(), sum = new Map<string, number>(); for (const k of [...this.chips.keys()]) if (!l.some((x) => x.a === k)) this.chips.delete(k); for (const x of l) if (this.chips.get(x.a)?.to !== x.a) this.chips.delete(x.a);
    const all = lead + l.length * per, q = { ...w, r: w.r * 0.78, y: w.y * 1.3, ly: 0.04, hh: w.hh * 0.93, hw: w.hw * 0.9 }; if (from < lead) { fx('night'); this.cut({ ...q, a: w.a + 0.42, r: q.r * 1.15 }); } void this.shot({ ...q, a: w.a - 0.3 }, Math.max(200, left(all)) / PACE, id, (t) => t * t * (3 - 2 * t)).catch(() => {});
    for (let i = 0; i < l.length; i++) { const d = left(lead + i * per); if (d > 0) await this.hold(d, id); this.put(l[i].a, l[i].b); const n = (sum.get(l[i].b) ?? 0) + 1; sum.set(l[i].b, n); const top = Math.max(...sum.values()); this.lead([...sum].filter((x) => x[1] === top).map((x) => x[0])); }
    const d = left(all); if (d > 0) await this.hold(d, id); const top = Math.max(0, ...sum.values()), best = [...sum].filter((x) => x[1] === top); if (best.length === 1) { void this.doom(id, best[0][0]).catch(() => {}); await this.wait(3600, id); } else await this.shot(w, 1500, id);
  };
  /** Alone in the light: everything else is black. */
  words = async (id: number, who: string) => { const b = this.get(who); if (!b) return; this.dark(); this.focus = who; this.anim('night', 0, 300); this.anim('lamp', 0.16, 700); this.anim('dim', 1.9, 700); this.light(who, [0.95, 0.86, 0.7]); fx('lamp'); const c = this.close(b, 0.5); this.cut({ ...c, r: -1, hh: 1, hw: 0.8, y: 0.7 }); const beat = setInterval(() => { if (id === this.run) fx('heart'); else clearInterval(beat); }, 1500); await this.shot({ ...c, r: 0.1, hh: 0.66, hw: 0.5, y: 0.5 }, 2600, id); await this.shot({ ...c, a: b.a - 0.15, r: 0.75, hh: 0.47, hw: 0.35, roll: 0 }, 10500, id, lin); };
  /** The end of somebody: the police for the mafia, a dying lamp for the innocent. Then only a chair and a hat. */
  fall = async (id: number, who: string, kind: 'bad' | 'good' | 'secret', after: () => void) => {
    const b = this.get(who); if (!b) return after(); this.dark(); this.focus = who; this.anim('night', 0, 300); this.anim('lamp', 0.7, 500); this.anim('dim', 1.6, 500); const c = this.close(b, 0.8); this.cut({ ...c, r: -0.7, hh: 0.62, hw: 0.46 }); for (let i = 0; i < 4; i++) setTimeout(() => { if (id === this.run) fx('heart'); }, 100 + i * 680);
    await this.shot({ a: b.a, r: 0.86 + this.R - 1.62, y: 0.45, hh: 0.44, hw: 0.33, roll: 0 }, 2800, id); // the camera comes closer while the lens opens, so the room seems to stretch
    if (kind === 'bad') { fx('siren'); this.anim('lamp', 0.12, 200); for (let i = 0; i < 9; i++) { b.light = b.want = i % 2 ? [0.15, 0.3, 1.9] : [1.9, 0.14, 0.1]; await this.wait(210, id); } b.want = NONE; } else { for (const [l, ms] of [[0.15, 90], [0.7, 120], [0.1, 160], [0.55, 90]]) { this.V.lamp = l; await this.wait(ms, id); } if (kind === 'good') fx('glass'); }
    this.anim('lamp', 0, 60); fx('off'); b.light = [0, 0, 0]; await this.wait(700, id); this.leave(who); after(); this.focus = ''; this.anim('dim', 0, 500); this.anim('lamp', 0.8, 900); this.cut({ a: b.a + 0.6, r: 0.2, y: 0.66, la: b.a, lr: this.R - 0.3, ly: 0.14, hh: 0.5, hw: 0.4 }); await this.shot({ a: b.a + 0.25, r: 0.42, hh: 0.42, hw: 0.34 }, 3800, id, lin);
  };
  // ---- the night ----
  /** The lamp goes out and the camera rises into the moonlight. */
  private dusk = async (id: number) => { this.focus = ''; this.dark(); this.sweep(); await this.shot({ ...this.wide(), y: 1.3 }, 900, id); fx('off'); fx('night'); this.anim('dim', 0, 300); this.anim('lamp', 0, 160); this.anim('night', 1, 1500); this.nextBolt = performance.now() + 5000; const k = this.R / 1.62; await this.shot({ a: Math.PI + 1.1, r: 1.9 * k, y: 3.1 * k, la: 0, lr: 0, ly: 0.1, hh: 1.55 * k, hw: 1.5 * k, roll: 0.2 }, 2700, id); fx(WEATHER[this.place]); };
  /** The town sleeps: the window, the empty glasses, the faces in the dark, and voices that say what happens. */
  sleepTown = async (id: number, t1: [string, string], lines: [string, string][]) => {
    this.hook.say(t1[0], t1[1]); await this.dusk(id); const k = this.R / 1.62;
    for (let i = 0; ; i++) {
      const live = this.body.filter((b) => b.on), b = live[(i * 3) % Math.max(1, live.length)]; this.hook.say('', lines[i % lines.length][0]); if (i < lines.length) this.hook.tell?.(lines[i][1]); if (i % 3 === 0) fx('clock'); if (i % 3 === 1) fx(WEATHER[this.place]); if (i % 3 === 2) fx('steps');
      if (i % 3 === 0) { this.cut({ a: 2.8, r: 2.1, y: 0.85, la: 0, lr: 4.9, ly: 0.95, hh: 1.5, hw: 1.15 }); await this.shot({ a: 3.5, r: 0.6, hh: 1.25, hw: 0.95 }, 5400, id, lin); } else if (i % 3 === 1 && b) { const c = this.close(b, 1); this.cut({ ...c, a: b.a - 0.7, r: 0.2, y: 0.5 }); await this.shot({ ...c, a: b.a + 0.5, r: 0.3 }, 5400, id, lin); } else { this.cut({ a: 2.2, r: 1.2, y: 2.9 * k, la: 0, lr: 0, ly: 0, hh: 1.45 * k, hw: 1.3 * k, roll: -0.3 }); await this.shot({ a: 3.1, y: 2.3 * k, roll: 0.1 }, 5400, id, lin); }
    }
  };
  /** The mafia wake: a match, and the faces of their own people in its light. Nobody else sees this. */
  wakeGang = async (id: number, gang: string[], t1: [string, string], mine: string) => {
    this.hook.say(t1[0], t1[1]); await this.dusk(id); this.hook.say('', mine); for (const g of gang) { const b = this.get(g); if (!b?.on) continue; this.cut({ ...this.close(b, (this.side = -this.side), true), hh: 0.6 }); fx('match'); this.light(g, FIRE); await this.shot({ ...this.close(b, this.side * 0.5, true), hh: 0.47 }, 1900, id, lin); }
    this.hook.say(''); await this.prowl(id);
  };
  /** The detective or the doctor: a small lamp on their own face, then round the sleeping table. */
  wakeOne = async (id: number, me: string, c: RGB, t1: [string, string]) => { this.hook.say(t1[0], t1[1]); await this.dusk(id); this.hook.say(''); const b = this.get(me); if (b) { this.cut({ ...this.close(b, 0.9, true), hh: 0.6 }); fx('lamp'); this.light(me, c); await this.shot({ ...this.close(b, 0.4, true), hh: 0.48 }, 1900, id, lin); this.light(me, [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3]); } await this.prowl(id); };
  /** From the middle of the table along the sleeping faces. */
  private prowl = async (id: number) => { this.focus = ''; let s = 1; const e = (this.body.at(-1)?.a ?? 1) * 0.92; this.cut({ a: Math.PI - e, r: 0.95, y: 0.62, la: -e, lr: this.R, ly: this.Y - 0.03, hh: 0.66, hw: 0.56 }); for (;;) { await this.shot({ a: Math.PI + s * e, la: s * e }, 9500 + this.body.length * 500, id, (t) => t * t * (3 - 2 * t)); s = -s; } };
  /** Back to the night without its beginning, for somebody who comes late or has just chosen. */
  again = async (id: number) => { this.anim('lamp', 0, 200); this.anim('night', 1, 400); await this.prowl(id); };
  /** The chosen one sleeps and knows nothing. */
  aim = async (id: number, who: string, c: RGB, lit: string[]) => { const b = this.get(who); if (!b) return; this.V.lamp = 0; this.anim('night', 1, 300); for (const x of this.body) if (!lit.includes(x.id) && x.id !== who) x.want = NONE; this.focus = ''; fx('whoosh'); await this.shot({ ...this.close(b, (this.side = -this.side) * 0.8, true), hh: 0.56, hw: 0.42 }, 700, id, out); fx('thud'); this.light(who, c); await this.shot({ ...this.close(b, this.side * 0.2, true), r: 0.75 + this.R - 1.62, hh: 0.47, hw: 0.35 }, 9000, id, lin); await this.wait(60000, id); };
  /** What the detective finds. */
  reveal = async (id: number, who: string, yes: boolean, text: string) => { const b = this.get(who); if (!b) return; this.V.lamp = 0; this.anim('night', 0.7, 300); this.light(who, TORCH); this.cut({ ...this.close(b, 0.6, true), hh: 0.55 }); fx('heart'); await this.shot({ ...this.close(b, 0.15, true), hh: 0.45, hw: 0.34 }, 1300, id); fx(yes ? 'wrong' : 'good'); this.light(who, yes ? BLOOD : CURE); if (yes) { this.V.shake = 0.03; this.anim('shake', 0, 500); } this.hook.say(b.name, text); await this.shot({ hh: 0.41 }, 6000, id, lin); };
  /** The morning light comes in. */
  dawn = async (id: number) => { this.focus = ''; this.dark(); this.anim('night', 0.55, 900); this.anim('lamp', 0.3, 900); this.anim('dim', 0, 300); const w = this.wide(); this.cut({ ...w, a: Math.PI + 0.5, y: 1.3 }); await this.shot({ ...w, a: Math.PI - 0.3 }, 14000, id, lin); };
  // ---- the end credits ----
  /** One face after another, each in its own light. */
  tour = async (id: number, l: { id: string; bad: boolean }[], per: number, each: (i: number) => void) => { this.V.lamp = 0.12; this.anims = []; this.anim('night', 0.25, 400); this.anim('dim', 1.7, 300); for (let i = 0; i < l.length; i++) { const b = this.get(l[i].id); each(i); if (!b) { await this.wait(per, id); continue; } b.on = true; b.hat = false; this.dark(); this.light(b.id, l[i].bad ? [1.35, 0.3, 0.2] : [1.05, 0.92, 0.7]); this.focus = b.id; const c = this.close(b, i % 2 ? 0.7 : -0.7, i % 3 === 1); this.cut({ ...c, hh: 0.56, hw: 0.41 }); fx('thud'); await this.shot({ ...c, a: b.a, hh: 0.47, hw: 0.35, roll: 0 }, per, id, lin); } this.focus = ''; each(l.length); };
  // ---- the shelter ----
  /** Out into the storm; the door rolls shut behind them. */
  exile = async (id: number, who: string) => {
    const b = this.get(who); if (!b) return; this.dark(); this.focus = who; this.anim('dim', 0.9, 400); this.anim('lamp', 0.7, 400); this.V.door = 0; fx('wind'); const c = this.close(b, 0.5); this.cut({ ...c, hh: 0.66 }); await this.shot({ ...c, hh: 0.5, a: b.a + 0.1 }, 1700, id, lin);
    const r0 = this.R + 0.15; b.at = [b.a, r0]; fx('steps'); this.cut({ a: Math.PI, r: 2.1, y: 0.75, la: 0, lr: 4.6, ly: 0.45, hh: 1.5, hw: 1.2 }); this.anim('dim', 0, 500); void this.shot({ r: 0.9, hh: 1.35, hw: 1.05 }, 4200, id); await this.each(2700, id, (t) => { b.at = [mix(b.a, 0, io(t)), mix(r0, RW - 0.25, t * t)]; }); fx('gears'); this.anim('door', 1, 2100); await this.each(1300, id, (t) => { b.light = b.want = [-0.5 * t, -0.5 * t, -0.4 * t]; }); this.leave(who); b.light = [0, 0, 0]; b.want = NONE; await this.wait(800, id);
    fx('slam'); this.V.shake = 0.07; this.anim('shake', 0, 700); this.anim('lamp', 0.12, 80); await this.wait(900, id); this.anim('lamp', 0.9, 900); this.focus = ''; await this.shot({ r: 1.4, hh: 1.3 }, 1500, id, lin);
  };
  reopen() { if (this.V.door > 0) this.anim('door', 0, 1800); }
  /** The last time the door closes; everybody inside turns away from the storm. */
  shut = async (id: number, lived: boolean, after: () => void) => { this.dark(); this.focus = ''; this.V.door = 0; this.V.night = 0; this.V.lamp = 0.8; this.cut({ a: Math.PI, r: 3.4, y: 1.3, la: 0, lr: 3.6, ly: 0.7, hh: 1.9, hw: 1.2 }); fx('wind'); await this.shot({ r: 2, hh: 1.6, hw: 1.15 }, 2300, id, lin); fx('gears'); this.anim('door', 1, 2100); await this.shot({ r: 1.5 }, 2150, id, lin); fx('slam'); this.V.shake = 0.08; this.anim('shake', 0, 800); this.anim('lamp', 0.05, 60); await this.wait(1100, id); this.anim('lamp', lived ? 1.1 : 0.22, 1200); if (!lived) this.anim('night', 0.5, 1200); after(); for (;;) { await this.shot(this.wide(), 5000, id); await this.shot({ a: Math.PI + 0.3 }, 7000, id, lin); } };
  // ---- touch ----
  turn(dx: number) { this.dragTo = clamp(this.dragTo - dx * 0.006, -1.3, 1.3); this.still = performance.now(); }
  /** Who is at this place of the picture. */
  who(x: number, y: number): string { const r = this.cv.getBoundingClientRect(), M = this.M; let best = '', bd = 90; for (const b of this.body) { const p = at(b.a, this.R, this.Y), w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; if (w < 0.2) continue; const d = Math.hypot((((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w + 1) / 2) * r.width + r.left - x, ((1 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w) / 2) * r.height + r.top - y); if (d < bd) { bd = d; best = b.id; } } return best; }
  // ---- drawing ----
  private frame = (now: number) => {
    if (this.gone) return; this.raf = requestAnimationFrame(this.frame); if (this.asleep) return; const busy = this.tw || this.anims.length || [...this.chips.values()].some((k) => now - k.s < FLY + 60); this.skip = !this.skip; if (!busy && this.skip) return; // a quiet picture needs only every second frame
    const dt = now - this.pt; if (busy && dt < 200) { this.slow = this.slow * 0.96 + (dt > 24 ? 1 : 0) * 0.04; if (this.slow > 0.6 && this.q > 0.7) { this.q = Math.max(0.7, this.q * 0.8); this.slow = 0; } } // a slow phone gets a smaller picture, not a slower one
    this.draw(now);
  };
  private far(p: V3) { return Math.hypot(p[0] - this.eye[0], p[1] - this.eye[1], p[2] - this.eye[2]); }
  private quad(a: V3, b: V3, c: V3, d: V3, u = [0, 1, 1, 0]) { const q = this.q5, gl = this.gl; q.set(a, 0); q[3] = u[0]; q[4] = u[1]; q.set(b, 5); q[8] = u[2]; q[9] = u[1]; q.set(c, 10); q[13] = u[0]; q[14] = u[3]; q.set(d, 15); q[18] = u[2]; q[19] = u[3]; gl.bufferSubData(gl.ARRAY_BUFFER, 0, q); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  private set(t: Tex | null, k: number, lod = 0, al = 1, gain = 1, hot = 0, own: V3 = NONE) { const gl = this.gl, U = this.U, b = clamp(this.spin * 0.011, -0.06, 0.06); if (t) gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(U.k, k); gl.uniform1i(U.n, Math.abs(b) > 0.0025 ? 3 : 0); gl.uniform1f(U.lod, lod); gl.uniform1f(U.al, al); gl.uniform1f(U.gain, gain); gl.uniform1f(U.hot, hot); gl.uniform2f(U.mb, b, 0); gl.uniform3f(U.own, own[0], own[1], own[2]); }
  private stand(p: V3, w: number, h: number, t: Tex | undefined, lod: number, al: number, gain: number, hot = 0, own: V3 = NONE) { if (!t || al <= 0) return; const e = this.eye, f = norm([e[0] - p[0], 0, e[2] - p[2]]), sx = (f[2] * w) / 2, sz = (-f[0] * w) / 2; this.set(t, 0, lod, al, gain, hot, own); this.quad([p[0] - sx, p[1], p[2] - sz], [p[0] + sx, p[1], p[2] + sz], [p[0] - sx, p[1] + h, p[2] - sz], [p[0] + sx, p[1] + h, p[2] + sz]); }
  private glow(p: V3, s: number, c: V3, al: number) { const r = this.right, u = this.up, h = s / 2, k = (i: number, j: number): V3 => [p[0] + (r[0] * i + u[0] * j) * h, p[1] + (r[1] * i + u[1] * j) * h, p[2] + (r[2] * i + u[2] * j) * h]; this.set(null, 2, 0, al); this.gl.uniform3f(this.U.tint, c[0], c[1], c[2]); this.quad(k(-1, -1), k(1, -1), k(-1, 1), k(1, 1)); }
  private draw(now: number) {
    const gl = this.gl, { cam, V, T, U, R } = this, maf = this.kind === 'mafia', dt = Math.min(0.05, (now - this.pt) / 1000) || 0.016; this.pt = now; const cw = this.cv.clientWidth, ch = this.cv.clientHeight; if (!cw || !ch || !T.room) return; const W = Math.round(cw * this.q), H = Math.round(ch * this.q); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } gl.viewport(0, 0, W, H); const asp = (this.asp = W / H);
    if (this.tw) { const w = this.tw, t = clamp((now - w.s) / w.ms), e = w.e(t), er = w.e(clamp(t * 1.25)); for (const k in w.g) cam[k] = mix(w.f[k], w.g[k], k === 'r' && w.f.r > 2 ? er : e); if (t >= 1) this.tw = null; }
    for (const x of this.anims) V[x.k] = mix(x.f, x.to, clamp((now - x.s) / x.ms)); this.anims = this.anims.filter((x) => now - x.s < x.ms); if (now - this.still > 2600) this.dragTo *= 0.95; this.drag = mix(this.drag, this.dragTo, 0.2);
    for (const b of this.body) for (let i = 0; i < 3; i++) b.light[i] === b.want[i] || (b.light = b.light.map((x, j) => mix(x, b.want[j], 0.12)));
    if (V.night > 0.8 && now > this.nextBolt && !this.quiet && (this.place === 'city' || this.place === 'ship')) { if (this.nextBolt) { V.bolt = 1; this.anim('bolt', 0, 520); fx('thunder'); } this.nextBolt = now + 9000 + Math.random() * 9000; }
    const s = now / 1000, hand = this.quiet ? 0 : 1, jar = V.shake * hand, rnd = () => (Math.random() - 0.5) * jar; const eye = (this.eye = at(cam.a + this.drag + 0.006 * Math.sin(s * 0.7) * hand, Math.min(cam.r, RW - 0.3), cam.y + 0.008 * Math.sin(s * 1.1) * hand + rnd()));
    const look = at(cam.la + (cam.lr > 0.5 ? this.drag : 0) + 0.004 * Math.sin(s * 0.9 + 1) * hand, cam.lr, cam.ly - (asp < 0.8 ? 0.1 * Math.min(1, cam.hh) : 0.02) + 0.006 * Math.sin(s * 0.8) * hand + rnd()), d = norm([look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]]); let r = norm(cross(d, [0, 1, 0])), u = cross(r, d); const ro = cam.roll + (0.004 * Math.sin(s * 0.5) + (this.place === 'ship' ? 0.026 * Math.sin(s * 0.62) : this.place === 'train' ? 0.0035 * Math.sin(s * 5.3) * Math.sin(s * 1.3) : 0)) * hand, co = Math.cos(ro), si = Math.sin(ro); [r, u] = [r.map((x, i) => x * co + u[i] * si), u.map((x, i) => x * co - r[i] * si)]; this.right = r; this.up = u;
    const dist = Math.max(0.5, this.far(look)), hh = Math.max(cam.hh, cam.hw / asp), f = Math.max(dist / hh, 0.62), n = 0.05, z = 30, yaw = Math.atan2(d[0], -d[2]); let dy = Number.isNaN(this.yaw) ? 0 : yaw - this.yaw; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; this.yaw = yaw; this.spin = mix(this.spin, Math.abs(dy) < 1 ? dy / dt : 0, 0.5);
    const A = f / asp, B = f, C = (z + n) / (n - z), D = (2 * z * n) / (n - z); this.M.set([A * r[0], B * u[0], -C * d[0], d[0], A * r[1], B * u[1], -C * d[1], d[1], A * r[2], B * u[2], -C * d[2], d[2], -A * dot(r, eye), -B * dot(u, eye), C * dot(d, eye) + D, -dot(d, eye)]);
    gl.uniformMatrix4fv(U.m, false, this.M); gl.clearColor(0.012, 0.008, 0.008, 1); gl.clear(gl.COLOR_BUFFER_BIT); const flick = V.lamp * (1 + 0.035 * Math.sin(s * 13) * Math.sin(s * 3.7) + 0.02 * Math.sin(s * 31)), bolt = V.bolt * (Math.sin(now / 38) > -0.2 ? 1 : 0.3); gl.uniform1f(U.lamp, flick); gl.uniform1f(U.night, V.night + bolt * 1.9);
    const soft = (p: V3) => clamp(Math.abs(this.far(p) - dist) * (dist < 1.9 ? 2.1 : 0.55) - 0.15, 0, 4.2), fire = 1 + 0.12 * Math.sin(s * 17) * Math.sin(s * 5.3);
    this.outside(s, dist, bolt, d);
    // the room: four copies of the painted wall, every other one mirrored, bent around the table
    const ST = 10; this.set(T.room, 1, clamp((RW - dist) * 0.62, 0, 3.4)); for (let c = 0; c < 4; c++) for (let j = 0; j < ST; j++) { const a0 = ((c - 0.5 + j / ST) * Math.PI) / 2, a1 = ((c - 0.5 + (j + 1) / ST) * Math.PI) / 2; let u0 = j / ST, u1 = (j + 1) / ST; if (c % 2) { u0 = 1 - u0; u1 = 1 - u1; } this.quad(at(a0, RW, -1.5), at(a1, RW, -1.5), at(a0, RW, 3.1), at(a1, RW, 3.1), [u0, 1, u1, 0]); }
    this.set(null, 3, 0, 1); gl.uniform3f(U.tint, 0.012, 0.008, 0.008); for (let j = 0; j < 12; j++) { const a0 = (j / 12) * 2 * Math.PI, a1 = ((j + 1) / 12) * 2 * Math.PI; this.quad(at(a0, RW, 3.08), at(a1, RW, 3.08), at(a0, RW, 7), at(a1, RW, 7)); } // dark above the wall
    if (V.night > 0.3) { for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) this.glow(at(a, RW - 0.3, 1.2), 3.6, [0.35, 0.5, 0.95], (this.place === 'city' ? 0.3 : 0.14) * V.night + bolt * 0.9);  }
    if (maf && this.place === 'city') this.rain(s, 46, RW - 0.12, 0.355, 0.25, 2.35, d, 0.55 + 0.45 * V.night + bolt);
    if (!maf && T.door) for (let c = 0; c < 4; c++) { const op = c ? 1 : V.door, a = (c * Math.PI) / 2 + (1 - op) * 0.62, o = at(a, RW - 0.06, 1), sd = [Math.cos(a), 0, Math.sin(a)], an = (1 - op) * 2.2, ca = Math.cos(an) * 1.47, sa = Math.sin(an) * 1.47, k = (i: number, j: number): V3 => { const x = i * ca - j * sa, y = i * sa + j * ca; return [o[0] + sd[0] * x, o[1] + y, o[2] + sd[2] * x]; }; if (op > 0.02 || !c) { this.set(T.door, 1, clamp((RW - dist) * 0.5, 0, 3), 1, 0.9); this.quad(k(-1, -1), k(1, -1), k(-1, 1), k(1, 1)); } }
    const out3 = Math.hypot(eye[0], eye[2]), front = (p: V3) => out3 > R && this.far(p) < out3 - 0.4, dim = clamp(V.dim);
    const draws: { p: V3; f: () => void }[] = [], back: { p: V3; f: () => void }[] = [], run = (l: typeof draws) => l.map((x) => ({ x, d: this.far(x.p) })).sort((a, b) => b.d - a.d).forEach((x) => x.x.f());
    if (maf) for (const b of this.body) { const p = at(b.a, R + 0.2, -0.5), e = { p, f: () => this.stand(p, 1.2, 1.27, T.chair, soft(p), clamp((this.far(p) - 0.4) * 3), 0.62 * (1 - 0.45 * dim), 0, [b.light[0] * 0.25, b.light[1] * 0.25, b.light[2] * 0.25]) }; (front(p) ? draws : back).push(e); }
    for (const b of this.body) {
      const t = T['p' + b.c], me = this.focus === b.id; if (b.on && t) {
        const p = b.at ? at(b.at[0], b.at[1], -0.88) : maf ? at(b.a, R - 0.13, 0) : at(b.a, R + 0.18, -0.88), hi = maf ? (0.86 * t.h) / 450 : (1.75 * t.h) / 485, w = (hi * t.w) / t.h, br = me ? 1.08 : 1 - 0.52 * dim - 0.4 * Math.max(0, V.dim - 1), bob = this.quiet ? 0 : 0.006 * Math.sin(s * 1.5 + b.i * 2), L = b.light[0] + b.light[1] + b.light[2] ? b.light.map((x) => x * (x > 0.5 ? fire : 1)) : NONE;
        (maf || front(p) ? draws : back).push({ p, f: () => this.stand(p, w * (1 - bob * 0.4), hi * (1 + bob), t, me ? 0 : soft(p), clamp((this.far(p) - 0.34) * 4), Math.max(0.05, br), me ? V.red * 0.35 : 0, L) });
      } else if (b.hat) { const g = at(b.a, R - 0.42, 0); draws.push({ p: g, f: () => this.stand(g, 0.42, 0.24, T.hat, soft(g), 1, 1.5) }); }
    }
    run(back); // the table: side and top
    this.set(null, 3, 0, 1); gl.uniform3f(U.tint, 0.045 * V.lamp + 0.012, 0.02 * V.lamp + 0.008, 0.012 * V.lamp + 0.01); const RT = R + 0.06; for (let j = 0; j < 32; j++) { const a0 = (j / 32) * 2 * Math.PI, a1 = ((j + 1) / 32) * 2 * Math.PI; this.quad(at(a0, RT, -0.16), at(a1, RT, -0.16), at(a0, RT, -0.005), at(a1, RT, -0.005)); }
    if (T.table) { this.set(T.table, 0, clamp(Math.abs(dist - 1.2) * 0.3 + (dist < 1.9 ? 0.7 : 0), 0, 2.2), 1, 1.25); this.quad([-RT, 0, RT], [RT, 0, RT], [-RT, 0, -RT], [RT, 0, -RT]); }
    if (maf) for (const [nm, a, r0, w, h] of [['glass', 0.25, 0.6, 0.13, 0.155], ['glass', -1.25, 0.63, 0.13, 0.155], ['ash', -0.5, 0.58, 0.25, 0.245], ['gun', 1.35, 0.58, 0.36, 0.19], ['glass', 1.75, 0.62, 0.13, 0.155]] as const) { const p = at(a, r0 * R, 0), free = [...this.chips.values()].reduce((m, c) => { const q = at(c.a, c.r, 0); return Math.min(m, clamp((Math.hypot(p[0] - q[0], p[2] - q[2]) - 0.3) * 6)); }, 1); if (!free) continue; draws.push({ p, f: () => this.stand(p, w, h, T[nm], soft(p), free * clamp((this.far(p) - 0.3) * 4), 1.1) }); }
    const lp: V3 = [0, 1.28, 0]; if (this.far(lp) > 0.7) draws.push({ p: lp, f: () => { const a = clamp((this.far(lp) - 0.9) * 2); this.stand([0, 1.24, 0], 0.62, 1.86, T.lamp, soft(lp) * 0.5, a, 0.55 + 0.3 * V.lamp); this.glow([0, 1.27, 0], 2.7, [1, 0.62, 0.26], 0.34 * flick * a); this.glow([0, 1.27, 0], 0.42, [1, 0.86, 0.6], 0.95 * flick * a); } });
    if (!this.quiet) for (let i = 0; i < 4; i++) { const t = (s * 0.05 + i / 4) % 1, p = at(i * 1.3 + s * 0.03, 0.9 + 0.08 * i, 0.15 + t * 1.5); draws.push({ p, f: () => this.glow(p, 0.9 + t, [0.5, 0.42, 0.36], 0.1 * Math.sin(t * Math.PI) * (0.25 + V.lamp) * clamp(this.far(p) - 0.5)) }); }
    for (const k of this.chips.values()) {
      const t = T['chip' + k.c]; if (!t) continue; const e = clamp((now - k.s) / FLY), [a, r0] = this.where(k, now), y = 0.016 + 0.16 * Math.sin(Math.PI * e) * (1 - e), p = at(a, r0, y); if (e > 0.72 && !k.hit) { k.hit = true; if (k.to !== [...this.chips].find((x) => x[1] === k)?.[0]) { fx('chip'); V.shake = Math.max(V.shake, 0.012); this.anim('shake', 0, 200); } }
      draws.push({ p, f: () => { const o = at(a + k.spin * 0.25 + (1 - out(e)) * 5, 1, 0), sd = [-o[2], 0, o[0]], q = (h: number, x: number): [V3, V3, V3, V3] => { const g = (i: number, j: number): V3 => [p[0] + (sd[0] * i + o[0] * j) * x, h, p[2] + (sd[2] * i + o[2] * j) * x]; return [g(-1, -1), g(1, -1), g(-1, 1), g(1, 1)]; }; this.set(t, 0, 1, 1, 0.05); this.quad(...q(0.004, 0.118)); this.quad(...q(Math.max(0.006, y - 0.011), 0.112)); this.set(t, 0, 0, 1, 1.05, 0, [0.2, 0.17, 0.14]); this.quad(...q(y, 0.11)); } });
    }
    run(draws); this.hook.flash('red', V.red); this.onFrame?.(this.cv);
  }
  /** Called after every picture, while it can still be copied; used to record the film. */
  onFrame: ((cv: HTMLCanvasElement) => void) | null = null;
  /** What moves behind the windows: the snow outside a night train, the sea round a ship, the sky over Bukhara. */
  private outside(s: number, dist: number, bolt: number, d: V3) {
    const t = this.T.view, pl = this.place; if (!t || pl === 'city') return; const gl = this.gl, V = this.V, go = this.quiet ? 0 : s, ship = pl === 'ship', u = pl === 'train' ? go * 0.055 : ship ? go * 0.006 : 0, lift = ship && !this.quiet ? 0.1 * Math.sin(s * 0.62 + 1.2) : 0, lo = ship ? -1.35 : -1.1, hi = ship ? 3.75 : 3, R = RW + 0.35, l = 0.95 + bolt * 1.6 - 0.12 * V.night, N = 10;
    this.set(t, 4, clamp((RW - dist) * 0.4, 0, 2.6)); gl.uniform3f(this.U.tint, l, l, l * 1.04); const look = Math.atan2(d[0], -d[2]);
    for (let j = 0; j < 4 * N; j++) { const a0 = (j / N - 0.5) * (Math.PI / 2), a1 = ((j + 1) / N - 0.5) * (Math.PI / 2); this.quad(at(a0, R, lo + lift), at(a1, R, lo + lift), at(a0, R, hi + lift), at(a1, R, hi + lift), [j / N + u, 1, (j + 1) / N + u, 0]); }
    if (ship) this.rain(s, 70, RW + 0.2, 1.05, -0.9, 3.4, d, 0.5 + 0.5 * V.night + bolt, true);
    if (pl === 'train' && !this.quiet) {
      for (let i = 0; i < 36; i++) { const v = 0.5 + hash(i) * 0.9, f = s * v * 0.55 + hash(i + 50), k = Math.floor(f), a = look + 1.3 - (f - k) * 2.6, y = 0.1 + hash(i * 3 + k) * 2.3 - (f - k) * 0.5; this.glow(at(a, RW + 0.1 + hash(i + 9) * 0.2, y), 0.05 + 0.05 * hash(i + 4), [0.75, 0.85, 1], 0.5); }
      const f = s / 2.7, a = look + 1.7 - (f - Math.floor(f)) * 3.4, lamp = Math.floor(f) % 3 === 0; this.set(null, 3, 0, 0.85); gl.uniform3f(this.U.tint, 0.01, 0.012, 0.018); this.quad(at(a, RW + 0.08, -1), at(a + 0.022, RW + 0.08, -1), at(a, RW + 0.08, 3), at(a + 0.022, RW + 0.08, 3)); if (lamp) this.glow(at(a, RW + 0.06, 1.7), 1.6, [1, 0.75, 0.4], 0.9);
    }
  }
  /** Rain: every drop has its own speed, length and place; the near ones are longer and brighter. In a window it is repeated in all four walls. */
  private rain(s: number, n: number, r: number, wide: number, lo: number, hi: number, d: V3, al: number, around = false) {
    if (this.quiet) return; const gl = this.gl, look = Math.atan2(d[0], -d[2]), m = this.q < 1 ? n >> 1 : n; this.set(null, 5); gl.uniform3f(this.U.tint, 0.62, 0.74, 0.95);
    for (const c of around ? [look] : [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      if (!around && Math.cos(c - look) < 0.1) continue;
      for (let i = 0; i < m; i++) { const z = hash(i + 0.3), v = (2.6 + 2.6 * z) / (hi - lo), f = s * v + hash(i * 1.7), k = Math.floor(f), len = 0.1 + 0.42 * z * z, a = (around ? Math.round(c * 8) / 8 : c) + (hash(i * 7.3 + k * 1.91) * 2 - 1) * wide, y = hi - (f - k) * (hi - lo), top = Math.min(hi, y + len), bot = Math.max(lo, y), sl = 0.012 * (top - bot), w = 0.0009 + 0.0016 * z; if (top - bot < 0.03) continue; gl.uniform1f(this.U.al, al * (0.07 + 0.3 * z * z) * (0.6 + 0.4 * Math.sin(s * 0.7 + i))); this.quad(at(a, r, bot), at(a + w, r, bot), at(a + sl, r, top), at(a + sl + w, r, top)); }
      if (!around) for (let i = 0; i < 12; i++) { const f = s * (0.03 + 0.05 * hash(i + 20)) + hash(i + 31), k = Math.floor(f), t = f - k, e = t + 0.05 * Math.sin(t * 40 + i), a = c + (hash(i * 5.1 + k) * 2 - 1) * wide * 0.95, y = hi - 0.05 - e * (hi - lo - 0.1); gl.uniform1f(this.U.al, al * 0.34); const y1 = Math.min(hi, y + 0.13 + 0.16 * hash(i)); if (y1 > y) this.quad(at(a, r, y), at(a + 0.0034, r, y), at(a + 0.0006 * Math.sin(y * 9), r, y1), at(a + 0.0034 + 0.0006 * Math.sin(y * 9), r, y1)); } // drops that crawl down the glass
    }
  }
}
/** The lamp over the table, drawn here: a cord and an enamel shade. */
function shade(k: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 768; const x = c.getContext('2d')!; x.fillStyle = '#15100d'; x.fillRect(125, 0, 6, 660); const g = x.createLinearGradient(20, 0, 236, 0), [a, b] = k === 'mafia' ? ['#0d1f18', '#2f6a50'] : ['#17140f', '#6d6250']; g.addColorStop(0, a); g.addColorStop(0.32, b); g.addColorStop(0.55, a); g.addColorStop(1, '#070a08'); x.fillStyle = g; x.beginPath(); x.moveTo(112, 640); x.quadraticCurveTo(108, 664, 84, 676); x.quadraticCurveTo(28, 694, 14, 752); x.lineTo(242, 752); x.quadraticCurveTo(228, 694, 172, 676); x.quadraticCurveTo(148, 664, 144, 640); x.fill();
  x.fillStyle = '#b98d45'; x.fillRect(108, 628, 40, 14); x.fillStyle = '#e8b866'; x.fillRect(12, 748, 232, 7); const h = x.createLinearGradient(0, 752, 0, 768); h.addColorStop(0, '#fff3d0'); h.addColorStop(1, '#fff3d000'); x.fillStyle = h; x.beginPath(); x.ellipse(128, 755, 92, 11, 0, 0, 7); x.fill(); return c;
}
