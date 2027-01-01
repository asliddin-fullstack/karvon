import { decode, encode } from '../shared/adpcm';
import { api } from './api';
import { audio } from './sound';

type Send = (m: object | ArrayBufferView<ArrayBuffer>) => void;
interface Peer { pc: RTCPeerConnection; audio: HTMLAudioElement; polite: boolean; making: boolean; ignore: boolean; wait: RTCIceCandidateInit[] }
export type MicProblem = '' | 'asking' | 'denied' | 'missing' | 'busy';
const RATE = 16000, PATIENCE = 4000;
// Runs beside the page: cuts the microphone into tenths of a second at 16 kHz.
const CUTTER = `registerProcessor('cutter', class extends AudioWorkletProcessor { constructor() { super(); this.out = new Float32Array(${RATE / 10}); this.n = 0; this.sum = 0; this.k = 0; this.at = 0; }
  process(i) { const x = i[0][0]; if (x) for (const v of x) { this.sum += v; this.k++; this.at += ${RATE}; if (this.at >= sampleRate) { this.at -= sampleRate; this.out[this.n++] = this.sum / this.k; this.sum = this.k = 0; if (this.n === this.out.length) { this.port.postMessage(this.out.slice()); this.n = 0; } } } return true; } })`;

/** Voice call between the players of one room. Sound goes from phone to phone; where a network blocks that, it goes through the game server. */
export class Voice {
  private peers = new Map<string, Peer>(); private stream: MediaStream | null = null; private parts: AudioNode[] = []; private ice: RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];
  private since = new Map<string, number>(); private next = new Map<string, number>(); private step = 0; private loud = 0; private before: Uint8Array<ArrayBuffer> | null = null; private call = 0;
  on = false; mic = false; canSpeak = false; problem: MicProblem = ''; speaking = false; muted = new Set<string>(); relayed = 0;
  constructor(private me: string, private send: Send, private changed: () => void) {}

  /** Must be called from a tap: phones allow sound and the microphone only then. */
  async join() {
    audio(); const call = ++this.call, mic = this.askMic(), ice = api<{ iceServers: RTCIceServer[] }>('ice').then((r) => { this.ice = r.iceServers; }).catch(() => {});
    await Promise.race([ice, new Promise((r) => setTimeout(r, 2500))]); if (call !== this.call) return;
    this.on = true; this.tell(); await mic;
  }
  /** Asks for the microphone, and says why when it doesn't work. Can be tried again during the call. */
  async askMic() {
    audio(); const call = this.call; this.problem = 'asking'; this.changed();
    const wait = setTimeout(() => { if (this.problem === 'asking') { this.problem = 'denied'; this.changed(); } }, 15000); // some Telegram apps never answer
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotAllowedError');
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch((e) => { if (e?.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ audio: true }); throw e; });
      if (call !== this.call) return s.getTracks().forEach((t) => t.stop());
      this.stopMic(); this.stream = s; this.canSpeak = this.mic = true; this.problem = '';
      const track = s.getAudioTracks()[0]; track.onended = () => { if (this.stream !== s) return; this.stopMic(); this.problem = 'busy'; this.tell(); };
      for (const p of this.peers.values()) { const old = p.pc.getSenders().find((x) => x.track); if (old) void old.replaceTrack(track); else p.pc.addTrack(track, s); }
      await this.listen(s);
    } catch (e) {
      if (call !== this.call) return; const n = (e as Error)?.name;
      if (!this.stream) { this.canSpeak = this.mic = false; this.problem = n === 'NotFoundError' ? 'missing' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'denied'; }
      console.info('microphone', n);
    } finally { clearTimeout(wait); }
    if (this.on) this.tell(); else this.changed();
  }
  private stopMic() { this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); this.stream = null; this.parts.forEach((p) => p.disconnect()); this.parts = []; this.canSpeak = this.mic = this.speaking = false; this.before = null; }
  leave() {
    this.call++; const was = this.on; this.on = false; this.stopMic(); this.problem = ''; if (was) this.tell();
    for (const id of [...this.peers.keys()]) this.drop(id); this.since.clear(); this.next.clear();
  }
  setMic(on: boolean) { audio(); this.mic = on && this.canSpeak; this.stream?.getAudioTracks().forEach((t) => { t.enabled = this.mic; }); if (!this.mic) this.speaking = false; this.tell(); }
  mute(id: string, off: boolean) { if (off) this.muted.add(id); else this.muted.delete(id); const p = this.peers.get(id); if (p) p.audio.muted = off; this.changed(); }
  /** After the connection to the room was lost and came back. */
  resume() { if (this.on) { for (const id of [...this.peers.keys()]) this.drop(id); this.since.clear(); this.tell(); } }
  private tell() { this.send({ t: 'voice', on: this.on, mic: this.mic, speaking: this.speaking }); this.changed(); }

  private async listen(s: MediaStream) {
    const c = audio(), from = c.createMediaStreamSource(s), end = c.createGain(); end.gain.value = 0; end.connect(c.destination); this.parts = [from, end];
    try {
      const url = URL.createObjectURL(new Blob([CUTTER], { type: 'text/javascript' })); await c.audioWorklet.addModule(url).catch((e) => { if (e?.name !== 'NotSupportedError') throw e; }); URL.revokeObjectURL(url);
      if (this.stream !== s) return; const w = new AudioWorkletNode(c, 'cutter'); w.port.onmessage = (e) => { if (this.stream === s) this.heard(e.data); }; from.connect(w).connect(end); this.parts.push(w);
    } catch { // older phones
      if (this.stream !== s) return; const w = c.createScriptProcessor(4096, 1, 1), k = c.sampleRate / RATE; from.connect(w).connect(end); this.parts.push(w);
      w.onaudioprocess = (e) => { const x = e.inputBuffer.getChannelData(0), o = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < o.length; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)); let n = 0; for (let j = a; j < b; j++) n += x[j]; o[i] = n / (b - a); } if (this.stream === s) this.heard(o); };
    }
  }
  /** A tenth of a second from the microphone: is this person talking, and who needs it through the server? */
  private heard(x: Float32Array) {
    let sum = 0; for (const v of x) sum += v * v; const now = Date.now(); if (this.mic && Math.sqrt(sum / x.length) > 0.012) this.loud = now;
    const talking = this.mic && now - this.loud < 600, packed = encode(x, this.step); this.step = packed.step;
    if (talking !== this.speaking) { this.speaking = talking; this.tell(); if (talking && this.before) this.relay(this.before); }
    this.before = this.mic ? packed.data : null; if (talking) this.relay(packed.data);
  }
  private direct = (id: string) => this.peers.get(id)?.pc.connectionState === 'connected';
  private relay(data: Uint8Array<ArrayBuffer>) {
    const now = Date.now(), to = new TextEncoder().encode([...this.since].filter(([id, t]) => now - t > PATIENCE && !this.direct(id)).map(([id]) => id).join(',')); if (!this.on || !to.length || to.length > 120) return;
    const m = new Uint8Array(1 + to.length + data.length); m[0] = to.length; m.set(to, 1); m.set(data, 1 + to.length); this.send(m);
  }
  /** Sound that came through the server. */
  packet(b: ArrayBuffer) {
    const u = new Uint8Array(b), id = new TextDecoder().decode(u.subarray(1, 1 + u[0])); if (!this.on || this.muted.has(id) || this.direct(id)) return;
    const x = decode(u.subarray(1 + u[0])), c = audio(), f = c.createBuffer(1, x.length, RATE), s = c.createBufferSource(); f.copyToChannel(x, 0); s.buffer = f; s.connect(c.destination);
    let at = this.next.get(id) ?? 0; if (at < c.currentTime + 0.02) at = c.currentTime + 0.18; else if (at > c.currentTime + 0.8) return; // wait a little for late packets, drop a long queue
    s.start(at); this.next.set(id, at + f.duration); this.relayed++;
  }

  /** Keeps one connection to everybody else in the call. The lower id calls first. */
  sync(ids: string[]) {
    if (!this.on) return;
    for (const id of this.peers.keys()) if (!ids.includes(id)) this.drop(id);
    for (const id of this.since.keys()) if (!ids.includes(id)) this.since.delete(id);
    for (const id of ids) if (id !== this.me && !this.since.has(id)) this.since.set(id, Date.now());
    if (ids.includes(this.me)) for (const id of ids) if (id !== this.me && !this.peers.has(id) && this.me < id) this.peer(id);
  }
  private peer(id: string) {
    const pc = new RTCPeerConnection({ iceServers: this.ice }), el = new Audio(); el.autoplay = true; el.setAttribute('playsinline', ''); el.muted = this.muted.has(id); el.hidden = true; document.body.appendChild(el);
    const p: Peer = { pc, audio: el, polite: this.me > id, making: false, ignore: false, wait: [] }; this.peers.set(id, p);
    const start = () => { void el.play().catch(() => addEventListener('pointerup', start, { once: true })); }; // a phone may want one more tap first
    pc.ontrack = (e) => { el.srcObject = e.streams[0] ?? new MediaStream([e.track]); start(); };
    pc.onicecandidate = (e) => { if (e.candidate) this.send({ t: 'rtc', to: id, d: { ice: e.candidate.toJSON() } }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.me < id) pc.restartIce(); this.changed(); };
    pc.onnegotiationneeded = async () => { try { p.making = true; await pc.setLocalDescription(); this.send({ t: 'rtc', to: id, d: { sdp: pc.localDescription } }); } catch (e) { console.info('voice', e); } finally { p.making = false; } };
    const track = this.stream?.getAudioTracks()[0];
    if (track) pc.addTrack(track, this.stream!); else if (this.me < id) pc.addTransceiver('audio', { direction: 'recvonly' });
    return p;
  }
  async signal(from: string, d: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit }) {
    if (!this.on) return;
    const p = this.peers.get(from) ?? this.peer(from), { pc } = p;
    try {
      if (d.sdp) {
        p.ignore = !p.polite && d.sdp.type === 'offer' && (p.making || pc.signalingState !== 'stable');
        if (p.ignore) return;
        await pc.setRemoteDescription(d.sdp);
        for (const c of p.wait.splice(0)) await pc.addIceCandidate(c);
        if (d.sdp.type === 'offer') { await pc.setLocalDescription(); this.send({ t: 'rtc', to: from, d: { sdp: pc.localDescription } }); }
      } else if (d.ice) { if (pc.remoteDescription) await pc.addIceCandidate(d.ice); else p.wait.push(d.ice); }
    } catch (e) { if (!p.ignore) console.info('voice', e); }
  }
  private drop(id: string) { const p = this.peers.get(id); if (p) { p.pc.onconnectionstatechange = null; p.pc.close(); p.audio.srcObject = null; p.audio.remove(); this.peers.delete(id); } }
  /** For tests: the state of every connection. */
  states() { return [...this.peers].map(([id, p]) => [id, p.pc.connectionState]); }
}
