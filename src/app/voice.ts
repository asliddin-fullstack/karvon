import { api } from './api';

type Send = (m: object) => void;
/** Voice call between the players of one room: sound goes straight from phone to phone. */
export class Voice {
  private peers = new Map<string, { pc: RTCPeerConnection; audio: HTMLAudioElement; polite: boolean; making: boolean; ignore: boolean; wait: RTCIceCandidateInit[] }>();
  private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private timer = 0; private ice: RTCIceServer[] = [];
  on = false; mic = false; canSpeak = false; private speaking = false; muted = new Set<string>();
  constructor(private me: string, private send: Send, private changed: () => void) {}

  async join() {
    this.ice = (await api<{ iceServers: RTCIceServer[] }>('ice')).iceServers;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.canSpeak = this.mic = true; this.listen();
    } catch { this.canSpeak = this.mic = false; }
    this.on = true; this.tell();
  }
  leave() {
    if (this.on) { this.on = this.mic = this.speaking = false; this.tell(); }
    clearInterval(this.timer); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; void this.ctx?.close(); this.ctx = null;
    for (const id of [...this.peers.keys()]) this.drop(id);
  }
  setMic(on: boolean) { this.mic = on && this.canSpeak; this.stream?.getAudioTracks().forEach((t) => { t.enabled = this.mic; }); if (!this.mic) this.speaking = false; this.tell(); }
  mute(id: string, off: boolean) { if (off) this.muted.add(id); else this.muted.delete(id); const p = this.peers.get(id); if (p) p.audio.muted = off; this.changed(); }
  /** After the connection to the room was lost and came back. */
  resume() { if (this.on) { for (const id of [...this.peers.keys()]) this.drop(id); this.tell(); } }
  private tell() { this.send({ t: 'voice', on: this.on, mic: this.mic, speaking: this.speaking }); this.changed(); }

  /** Measures loudness, so others see the speaker icon while this person talks. */
  private listen() {
    this.ctx = new AudioContext(); const a = this.ctx.createAnalyser(); a.fftSize = 512; this.ctx.createMediaStreamSource(this.stream!).connect(a);
    const buf = new Float32Array(a.fftSize); let last = 0;
    this.timer = window.setInterval(() => {
      a.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v;
      if (Math.sqrt(sum / buf.length) > 0.02) last = Date.now();
      const now = this.mic && Date.now() - last < 500;
      if (now !== this.speaking) { this.speaking = now; this.tell(); }
    }, 120);
  }
  /** Keeps one connection to everybody else in the call. The lower id calls first. */
  sync(ids: string[]) {
    if (!this.on) return;
    for (const id of this.peers.keys()) if (!ids.includes(id)) this.drop(id);
    if (ids.includes(this.me)) for (const id of ids) if (id !== this.me && !this.peers.has(id) && this.me < id) this.peer(id);
  }
  private peer(id: string) {
    const pc = new RTCPeerConnection({ iceServers: this.ice }), audio = new Audio(); audio.autoplay = true; audio.muted = this.muted.has(id);
    const p = { pc, audio, polite: this.me > id, making: false, ignore: false, wait: [] as RTCIceCandidateInit[] }; this.peers.set(id, p);
    pc.ontrack = (e) => { audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); void audio.play().catch(() => {}); };
    pc.onicecandidate = (e) => { if (e.candidate) this.send({ t: 'rtc', to: id, d: { ice: e.candidate.toJSON() } }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.me < id) pc.restartIce(); };
    pc.onnegotiationneeded = async () => { try { p.making = true; await pc.setLocalDescription(); this.send({ t: 'rtc', to: id, d: { sdp: pc.localDescription } }); } catch (e) { console.warn('voice', e); } finally { p.making = false; } };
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
    } catch (e) { if (!p.ignore) console.warn('voice', e); }
  }
  private drop(id: string) { const p = this.peers.get(id); if (p) { p.pc.close(); p.audio.srcObject = null; this.peers.delete(id); } }
  /** For tests: the state of every connection. */
  states() { return [...this.peers].map(([id, p]) => [id, p.pc.connectionState]); }
}
