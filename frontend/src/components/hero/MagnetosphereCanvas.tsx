"use client";

import { useEffect, useRef } from "react";
import { afterIntro } from "@/lib/motion";

export interface MagnetoInputs {
  speed: number | null; // km/s
  density: number | null; // p/cm3
  kp: number | null;
  bz: number | null; // nT
  flareLetter: string | null; // current X-ray class letter
}

interface Props extends MagnetoInputs {
  className?: string;
  label?: string;
}

/* Illustrative, not to scale. Live values only steer the look:
   speed -> particle speed, density -> particle count, Kp -> aurora oval + field compression/agitation,
   M/X-class X-rays -> a quiet flash at the Sun's edge. */

type Palette = { text: string; muted: string; faint: string; solar: string; aurora: string; ink: string; line: string };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const g = (n: string) => cs.getPropertyValue(n).trim();
  return { text: g("--text"), muted: g("--muted"), faint: g("--faint"), solar: g("--solar"), aurora: g("--aurora"), ink: g("--ink"), line: g("--line") };
}

function withAlpha(color: string, a: number) {
  if (color.startsWith("#")) {
    const h = color.length === 4 ? color.replace(/#(.)(.)(.)/, "#$1$1$2$2$3$3") : color;
    const n = parseInt(h.slice(1, 7), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  return color;
}

interface Particle {
  x: number;
  y: number;
  sp: number; // per-particle speed jitter
  len: number;
  a: number;
}

export default function MagnetosphereCanvas({ speed, density, kp, bz, flareLetter, className, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // targets updated from props; the loop eases toward them so live updates never jump
  const target = useRef({ speed: 400, density: 5, kp: 2, bz: 0, flare: false });

  useEffect(() => {
    target.current = {
      speed: clamp(speed ?? 400, 250, 1000),
      density: clamp(density ?? 5, 0.5, 40),
      kp: clamp(kp ?? 2, 0, 9),
      bz: clamp(bz ?? 0, -50, 50),
      flare: flareLetter === "M" || flareLetter === "X",
    };
  }, [speed, density, kp, bz, flareLetter]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d", { alpha: true })!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pal = readPalette();
    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let running = false;
    let visible = true;
    let last = performance.now();
    let t = 0;
    let flashT = -10;
    let nextFlash = 2;
    const cur = { ...target.current };
    let particles: Particle[] = [];

    // geometry (recomputed on resize)
    let ex = 0, ey = 0, Re = 0, sunR = 0, sunCx = 0;

    const layout = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ex = W * 0.6;
      ey = H * 0.5;
      Re = clamp(Math.min(W, H) * 0.034, 9, 22);
      sunR = H * 0.72;
      sunCx = -sunR + clamp(W * 0.13, 44, 110);
    };

    const spawn = (anywhere: boolean): Particle => ({
      x: anywhere ? sunCx + sunR + Math.random() * (W - sunCx - sunR) : sunCx + sunR + Math.random() * 6,
      y: Math.random() * H,
      sp: 0.75 + Math.random() * 0.5,
      len: 8 + Math.random() * 16,
      a: 0.3 + Math.random() * 0.55,
    });

    const syncCount = () => {
      const want = Math.round(clamp(70 + cur.density * 14, 90, 420) * clamp(W / 560, 0.55, 1.2));
      while (particles.length < want) particles.push(spawn(true));
      if (particles.length > want) particles.length = want;
    };

    // Magnetopause standoff in Earth radii, from dynamic pressure (~ (n v^2)^-1/6), nudged by Kp
    const standoff = () => {
      const p = (cur.density * cur.speed * cur.speed) / (5 * 400 * 400);
      return clamp(10.5 * Math.pow(p, -1 / 6) - cur.kp * 0.18, 5.5, 12.5);
    };
    // Shue-style boundary: r(θ) = r0 (2 / (1 + cos θ))^α, θ measured from the Sun direction
    const boundary = (theta: number, r0: number, alpha: number) => r0 * Math.pow(2 / (1 + Math.cos(theta)), alpha);
    const scale = () => clamp((ex - (sunCx + sunR)) / 16, Re * 0.55, Re * 1.25); // px per Earth radius for the outer geometry

    const drawSun = () => {
      const flash = clamp(1 - (t - flashT) / 1.6, 0, 1);
      // soft body
      const g = ctx.createRadialGradient(sunCx, ey, sunR * 0.6, sunCx, ey, sunR * 1.12);
      g.addColorStop(0, withAlpha(pal.solar, 0.16 + flash * 0.12));
      g.addColorStop(0.85, withAlpha(pal.solar, 0.05 + flash * 0.08));
      g.addColorStop(1, withAlpha(pal.solar, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sunCx, ey, sunR * 1.12, 0, Math.PI * 2);
      ctx.fill();
      // limb and corona contour lines, 1px
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const rr = sunR + i * (5 + i * 1.6) + Math.sin(t * 0.6 + i) * 0.8;
        ctx.strokeStyle = withAlpha(pal.solar, (i === 0 ? 0.95 : 0.36 - i * 0.05) + flash * 0.25);
        ctx.beginPath();
        ctx.arc(sunCx, ey, rr, -1.2, 1.2);
        ctx.stroke();
      }
      if (flash > 0) {
        // flare light leaving the limb toward Earth: a single fast line
        const prog = clamp((t - flashT) / 0.9, 0, 1);
        const x0 = sunCx + sunR;
        const x1 = lerp(x0, ex - Re, prog);
        ctx.strokeStyle = withAlpha(pal.solar, 0.7 * flash);
        ctx.beginPath();
        ctx.moveTo(Math.max(x0, x1 - 120), ey);
        ctx.lineTo(x1, ey);
        ctx.stroke();
      }
    };

    const drawBoundaries = (s: number, r0: number) => {
      ctx.lineWidth = 1;
      // bow shock, dashed
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = withAlpha(pal.muted, 0.55);
      ctx.beginPath();
      for (let th = -2.5; th <= 2.5; th += 0.04) {
        const r = boundary(th, r0 * 1.32, 0.78) * s;
        const x = ex - r * Math.cos(th);
        const y = ey + r * Math.sin(th);
        if (th === -2.5) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      // magnetopause, solid
      ctx.strokeStyle = withAlpha(pal.text, 0.5);
      ctx.beginPath();
      for (let th = -2.45; th <= 2.45; th += 0.03) {
        const wob = Math.sin(t * 1.3 + th * 3) * (0.08 + cur.kp * 0.03);
        const r = (boundary(th, r0, 0.62) + wob) * s;
        const x = ex - r * Math.cos(th);
        const y = ey + r * Math.sin(th);
        if (th === -2.45) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    // closed dipole lines r = L sin²(λ) (λ from the magnetic axis), squeezed to fit inside the
    // magnetopause on the day side and stretched into the tail on the night side
    const drawField = (s: number, r0: number) => {
      const shells = [2, 3, 4.2, 5.6, 7.2, 9, 11.2, 13.8];
      const agit = 0.25 + cur.kp * 0.32;
      ctx.lineWidth = 1;
      shells.forEach((L, i) => {
        const alpha = 0.66 - i * 0.055;
        for (const side of [-1, 1]) {
          ctx.strokeStyle = withAlpha(pal.text, alpha);
          ctx.beginPath();
          for (let k = 0; k <= 90; k++) {
            const lam = 0.12 + (k / 90) * (Math.PI - 0.24);
            let r = L * Math.sin(lam) ** 2; // Earth radii
            const yR = r * Math.cos(lam);
            let xR = r * Math.sin(lam);
            if (side < 0) {
              // day side: keep 8% inside the magnetopause along this direction
              const th = Math.atan2(yR, xR);
              // smooth min: untouched well inside, hugging the boundary as r approaches it
              const lim = boundary(th, r0, 0.62) * 0.94;
              const soft = r / Math.pow(1 + Math.pow(r / lim, 5), 0.2);
              const k2 = r > 0 ? soft / r : 1;
              xR *= k2;
              r = soft;
            } else {
              xR *= 1 + (L / 13.8) ** 2 * (1.4 + cur.kp * 0.1);
            }
            const wob = Math.sin(t * (0.9 + i * 0.13) + k * 0.12 + i) * agit * (r / 12);
            const x = ex + side * xR * s;
            const y = ey - yR * s * 0.92 + wob;
            if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      });
      // open polar lines streaming into the tail
      for (const lat of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          ctx.strokeStyle = withAlpha(pal.text, 0.34 - j * 0.05);
          ctx.beginPath();
          const y0 = ey + lat * Re * 0.95;
          const spread = (1.6 + j * 0.95 + cur.kp * 0.05) * s;
          for (let k = 0; k <= 60; k++) {
            const u = k / 60;
            const x = ex + Re * 0.2 + u * (W - ex);
            const y = y0 + lat * spread * (1 - Math.exp(-u * 5)) + Math.sin(t * 1.1 + u * 9 + j) * agit * u * 2;
            if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
    };

    // Southward Bz: reconnection at the nose and energy flowing down toward the poles (qualitative)
    const drawCoupling = (s: number, r0: number) => {
      const k = clamp(-cur.bz / 12, 0, 1);
      if (k < 0.05) return;
      const nx = ex - r0 * s;
      ctx.strokeStyle = withAlpha(pal.aurora, 0.35 + 0.55 * k);
      ctx.lineWidth = 1;
      const m = 5 + 3 * k;
      ctx.beginPath();
      ctx.moveTo(nx - m, ey - m);
      ctx.lineTo(nx + m, ey + m);
      ctx.moveTo(nx + m, ey - m);
      ctx.lineTo(nx - m, ey + m);
      ctx.stroke();
      // energy paths from the nose over the poles, with packets moving along them
      for (const lat of [-1, 1]) {
        const x0 = nx, y0 = ey + lat * 8;
        const x1 = ex - r0 * s * 0.5, y1 = ey + lat * r0 * s * 0.75;
        const x2 = ex, y2 = ey + lat * Re * 0.85;
        ctx.globalAlpha = 0.25 + 0.6 * k;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x1, y1, x2, y2);
        ctx.stroke();
        for (let j = 0; j < 3; j++) {
          const u = (t * (0.35 + 0.4 * k) + j / 3) % 1;
          const bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * x1 + u * u * x2;
          const by = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * y1 + u * u * y2;
          ctx.fillStyle = pal.aurora;
          ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
    };

    const drawEarth = () => {
      // aurora ovals: width and glow follow Kp
      const k = cur.kp / 9;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const lat of [-1, 1]) {
        const ay = ey + lat * Re * 0.82;
        const rw = Re * (0.55 + k * 0.85);
        const g = ctx.createRadialGradient(ex, ay, 0, ex, ay, rw * 2.4);
        g.addColorStop(0, withAlpha(pal.aurora, 0.18 + k * 0.5));
        g.addColorStop(0.45, withAlpha(pal.aurora, 0.07 + k * 0.22));
        g.addColorStop(1, withAlpha(pal.aurora, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(ex, ay, rw * 2.4, rw * 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.lineWidth = 1;
      for (const lat of [-1, 1]) {
        ctx.strokeStyle = withAlpha(pal.aurora, 0.55 + k * 0.4);
        ctx.beginPath();
        ctx.ellipse(ex, ey + lat * Re * 0.82, Re * (0.5 + k * 0.75), Re * (0.16 + k * 0.12), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // planet: ink disc, lit day side, 1px limb
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(ex, ey, Re, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = withAlpha(pal.text, 0.16);
      ctx.beginPath();
      ctx.arc(ex, ey, Re, Math.PI / 2, (3 * Math.PI) / 2);
      ctx.fill();
      ctx.strokeStyle = pal.text;
      ctx.beginPath();
      ctx.arc(ex, ey, Re, 0, Math.PI * 2);
      ctx.stroke();
    };

    const stepParticles = (dt: number, s: number, r0: number) => {
      const base = (cur.speed / 400) * clamp(W * 0.2, 70, 150);
      ctx.lineWidth = 1;
      ctx.strokeStyle = pal.text;
      for (const p of particles) {
        let vx = base * p.sp;
        // relative polar position around Earth, θ from the Sun direction
        const dx = ex - p.x;
        const dy = p.y - ey;
        const r = Math.hypot(dx, dy) / s;
        const th = Math.atan2(dy, dx);
        const rb = boundary(th, r0 * 1.32, 0.78);
        if (r < rb) vx *= 0.62; // slower, hotter in the magnetosheath
        p.x += vx * dt;
        // slide along the magnetopause rather than through it
        const dx2 = ex - p.x;
        const dy2 = p.y - ey;
        const r2 = Math.hypot(dx2, dy2) / s;
        const th2 = Math.atan2(dy2, dx2);
        const rmp = boundary(th2, r0, 0.62) * 1.04;
        let deflect = 0;
        if (r2 < rmp && Math.abs(th2) < 2.4) {
          const nx = ex - Math.cos(th2) * rmp * s;
          const ny = ey + Math.sin(th2) * rmp * s;
          deflect = ny - p.y;
          p.x = nx;
          p.y = ny;
        } else if (r2 < rb) {
          p.y += Math.sin(t * 7 + p.len * 10) * 0.25;
        }
        if (p.x > W + 12) Object.assign(p, spawn(false));
        const len = p.len * (cur.speed / 400);
        ctx.globalAlpha = p.a * (r2 < rb ? 0.8 : 0.6);
        ctx.beginPath();
        ctx.moveTo(p.x - len, p.y - deflect * 0.6);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const drawLabels = (s: number, r0: number) => {
      ctx.font = `500 9.5px ${getComputedStyle(document.body).getPropertyValue("--font-data") || "monospace"}, ui-monospace, monospace`;
      ctx.textBaseline = "middle";
      ctx.fillStyle = withAlpha(pal.muted, 0.95);
      ctx.strokeStyle = withAlpha(pal.muted, 0.6);
      const tag = (txt: string, x: number, y: number, lx: number, ly: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(lx, ly);
        ctx.stroke();
        ctx.fillText(txt, lx + (lx >= x ? 4 : -4 - ctx.measureText(txt).width), ly);
      };
      const bsTh = -1.15;
      const bsR = boundary(bsTh, r0 * 1.32, 0.78) * s;
      tag("BOW SHOCK", ex - bsR * Math.cos(bsTh), ey + bsR * Math.sin(bsTh), ex - bsR * Math.cos(bsTh) + 18, ey + bsR * Math.sin(bsTh) - 26);
      const mpTh = 1.2;
      const mpR = boundary(mpTh, r0, 0.62) * s;
      tag("MAGNETOPAUSE", ex - mpR * Math.cos(mpTh), ey + mpR * Math.sin(mpTh), ex - mpR * Math.cos(mpTh) + 22, ey + mpR * Math.sin(mpTh) + 30);
      tag("EARTH", ex, ey + Re + 2, ex, ey + Re * 4.6);
      tag("AURORA", ex + Re * 0.5, ey - Re * 1.0, ex + Re * 2.2, ey - Re * 5.4);
      const sy = ey - H * 0.38;
      const sx = sunCx + Math.sqrt(Math.max(0, sunR * sunR - (sy - ey) ** 2));
      tag("SUN", sx, sy, sx + 22, sy);
      ctx.fillText("SOLAR WIND →", sunCx + sunR + 14, ey + H * 0.42);
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const tg = target.current;
      const e = 1 - Math.exp(-dt * 1.5);
      cur.speed = lerp(cur.speed, tg.speed, e);
      cur.density = lerp(cur.density, tg.density, e);
      cur.kp = lerp(cur.kp, tg.kp, e);
      cur.bz = lerp(cur.bz, tg.bz, e);
      cur.flare = tg.flare;
      if (cur.flare && t > nextFlash) {
        flashT = t;
        nextFlash = t + 6 + Math.random() * 4;
      }
      syncCount();
      const s = scale();
      const r0 = standoff();
      ctx.clearRect(0, 0, W, H);
      drawSun();
      drawBoundaries(s, r0);
      drawField(s, r0);
      stepParticles(dt, s, r0);
      drawCoupling(s, r0);
      drawEarth();
      drawLabels(s, r0);
    };

    const loop = (now: number) => {
      frame(now);
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || reduced) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };
    const staticFrame = () => {
      Object.assign(cur, target.current);
      syncCount();
      for (let i = 0; i < 40; i++) frame(last + 16 * (i + 1)); // settle particles around the boundary
    };
    // nothing to see under the intro cover: hold the loop until the reveal
    let revealed = false;
    const update = () => (revealed && visible && document.visibilityState === "visible" ? start() : stop());
    const offIntro = afterIntro(() => {
      revealed = true;
      update();
    });

    layout();
    Object.assign(cur, target.current);
    particles = [];
    syncCount();
    if (reduced) staticFrame();
    else update();

    const ro = new ResizeObserver(() => {
      layout();
      if (reduced || !running) staticFrame();
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    io.observe(canvas);
    const onVis = () => update();
    document.addEventListener("visibilitychange", onVis);
    const mo = new MutationObserver(() => {
      pal = readPalette();
      if (reduced || !running) staticFrame();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // reduced-motion: redraw the static frame when live values change
    const id = reduced ? window.setInterval(staticFrame, 60_000) : 0;

    return () => {
      offIntro();
      stop();
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      if (id) window.clearInterval(id);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} role="img" aria-label={label} />;
}
