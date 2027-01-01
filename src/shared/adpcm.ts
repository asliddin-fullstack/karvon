// IMA ADPCM: squeezes 16-bit sound to 4 bits a sample. Each packet stands alone: 2 bytes level, 1 byte step, 1 empty, then two samples a byte.
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
function next(level: number, step: number, code: number): [number, number] {
  const s = STEP[step]; let d = s >> 3; if (code & 4) d += s; if (code & 2) d += s >> 1; if (code & 1) d += s >> 2;
  return [clamp(level + (code & 8 ? -d : d), -32768, 32767), clamp(step + MOVE[code & 7], 0, 88)];
}
/** step carries over between packets so that loud speech starts cleanly. */
export function encode(x: Float32Array, step = 0): { data: Uint8Array<ArrayBuffer>; step: number } {
  const out = new Uint8Array(4 + Math.ceil(x.length / 2)), to = (v: number) => Math.round(clamp(v, -1, 1) * 32767); let level = to(x[0] ?? 0);
  new DataView(out.buffer).setInt16(0, level); out[2] = step;
  for (let i = 0; i < x.length; i++) {
    let d = to(x[i]) - level, code = 0, s = STEP[step]; if (d < 0) { code = 8; d = -d; }
    if (d >= s) { code |= 4; d -= s; } s >>= 1; if (d >= s) { code |= 2; d -= s; } s >>= 1; if (d >= s) code |= 1;
    [level, step] = next(level, step, code); out[4 + (i >> 1)] |= i & 1 ? code << 4 : code;
  }
  return { data: out, step };
}
export function decode(b: Uint8Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.max(0, b.length - 4) * 2); let level = new DataView(b.buffer, b.byteOffset, b.byteLength).getInt16(0), step = Math.min(88, b[2]);
  for (let i = 0; i < out.length; i++) { [level, step] = next(level, step, i & 1 ? b[4 + (i >> 1)] >> 4 : b[4 + (i >> 1)] & 15); out[i] = level / 32768; }
  return out;
}
