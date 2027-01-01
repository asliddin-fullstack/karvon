// Rain and snow over the painted films. Every drop has its own depth: far ones are fine and slow, near ones long, soft and fast.
import { useEffect, useRef } from 'react';
interface Drop { x: number; y: number; z: number; v: number; s: number }
export function Weather({ kind }: { kind: 'rain' | 'snow' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, x = cv.getContext('2d'); if (!x || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const rain = kind === 'rain', k = Math.min(devicePixelRatio || 1, 1.5); let W = 0, H = 0, raf = 0, last = performance.now(), heavy = 0;
    const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * k; cv.height = H * k; }; size(); addEventListener('resize', size);
    const sprite = (w: number, h: number, f: (c: CanvasRenderingContext2D) => void) => { const e = document.createElement('canvas'); e.width = w; e.height = h; f(e.getContext('2d')!); return e; };
    // a streak: nothing at the top, brightest near the lower end, soft at both sides
    const streak = sprite(9, 128, (c) => { for (let i = 0; i < 9; i++) { const g = c.createLinearGradient(0, 0, 0, 128), a = (1 - Math.abs(i - 4) / 4.5) ** 2; g.addColorStop(0, 'rgba(205,222,245,0)'); g.addColorStop(0.8, `rgba(214,229,250,${0.75 * a})`); g.addColorStop(0.96, `rgba(240,247,255,${a})`); g.addColorStop(1, 'rgba(240,247,255,0)'); c.fillStyle = g; c.fillRect(i, 0, 1, 128); } });
    const flake = sprite(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ffffffb0'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
    const make = (): Drop => { const z = Math.random() ** 1.7; return { x: Math.random() * 1.3 - 0.15, y: Math.random(), z, v: rain ? 1.15 + z * 1.5 + Math.random() * 0.25 : 0.05 + z * 0.13 + Math.random() * 0.03, s: Math.random() * 7 }; }, n = Math.round((rain ? 190 : 120) * Math.min(1.5, Math.max(0.8, W / 420))), l = Array.from({ length: n }, make), splash: { x: number; y: number; t: number; z: number }[] = [];
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw); const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; if (dt > 0.03 && ++heavy > 40 && l.length > 70) { l.length = Math.round(l.length * 0.7); heavy = 0; } x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); const gust = 0.1 + 0.05 * Math.sin(now / 2300) + 0.03 * Math.sin(now / 730);
      for (const d of l) {
        d.y += d.v * dt; if (rain) {
          const wind = gust * (0.8 + d.z * 0.3), floor = 0.8 + d.z * 0.19; d.x -= d.v * dt * wind * (H / W); if (d.y > floor) { if (d.z > 0.12 && splash.length < 46) splash.push({ x: d.x * W, y: floor * H, t: 0, z: d.z }); Object.assign(d, make(), { y: -0.05 - Math.random() * 0.25 }); continue; }
          const len = 16 + d.z * 78, w = 0.7 + d.z * 1.9; x.globalAlpha = (0.1 + 0.34 * d.z) * (0.75 + 0.25 * Math.sin(d.s + now / 400)); const a = Math.atan(wind); x.setTransform(k * Math.cos(a), k * Math.sin(a), -k * Math.sin(a), k * Math.cos(a), d.x * W * k, d.y * H * k); x.drawImage(streak, -w / 2, -len, w, len);
        } else { d.x += (Math.sin(now / 1300 + d.s) * 0.02 - 0.035 - d.z * 0.03) * dt; if (d.y > 1.03 || d.x < -0.1) { Object.assign(d, make(), { y: d.y > 1.03 ? -0.04 : d.y, x: d.y > 1.03 ? Math.random() * 1.2 : 1.08 }); continue; } const r = 1.4 + d.z * 6; x.globalAlpha = d.z > 0.8 ? 0.34 : 0.3 + d.z * 0.5; x.drawImage(flake, d.x * W - r, d.y * H - r, r * 2, r * 2); }
      }
      x.setTransform(k, 0, 0, k, 0, 0); for (let i = splash.length; i--; ) { const s = splash[i]; s.t = Math.max(0, s.t + dt * 3.6); if (s.t >= 1) { splash.splice(i, 1); continue; } const r = (2 + 7 * s.z) * s.t; x.globalAlpha = (1 - s.t) * (0.16 + 0.3 * s.z); x.strokeStyle = '#dbe8ff'; x.lineWidth = 0.8; x.beginPath(); x.ellipse(s.x, s.y, r, r * 0.3, 0, 0, 7); x.stroke(); if (s.t < 0.5 && s.z > 0.4) { x.fillStyle = '#eaf2ff'; for (const q of [-1, 1]) x.fillRect(s.x + q * r * 0.8, s.y - 9 * s.z * Math.sin(s.t * 6.2), 1.1, 1.1); } }
      x.globalAlpha = 1;
    }; raf = requestAnimationFrame(draw); return () => { cancelAnimationFrame(raf); removeEventListener('resize', size); };
  }, [kind]);
  return <canvas ref={ref} className="drops" aria-hidden="true" />;
}
