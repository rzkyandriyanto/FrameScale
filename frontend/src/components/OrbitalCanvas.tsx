import { useEffect, useRef } from 'react';

interface OrbitalCanvasProps {
  theme: 'dark' | 'light';
}

interface FloatingGlyph {
  arm: number;
  progress: number;
  speed: number;
  jitter: number;
  size: number;
  accent: string;
}

const ARMS = 6;
const TURNS = 1.05;
const TICKS_PER_ARM = 16;

/**
 * ArtCraft-inspired architectural 6-arm orbital spiral canvas.
 * Renders rotating drafting rings, dashed construction circle, glowing colored arc
 * highlights (cobalt, emerald, violet), and outward-spiraling micro-frames.
 */
export function OrbitalCanvas({ theme }: OrbitalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const accents = ['#2d81ff', '#10b981', '#8b5cf6'];

    const glyphs: FloatingGlyph[] = Array.from({ length: 24 }, (_, idx) => ({
      arm: idx % ARMS,
      progress: (idx / 24 + 0.08) % 1,
      speed: 0.00022 + (idx % 5) * 0.00004,
      jitter: ((idx * 37) % 100) / 100 - 0.5,
      size: 10 + (idx % 4) * 5,
      accent: accents[idx % accents.length],
    }));

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    };

    resize();
    window.addEventListener('resize', resize);

    const draw = (timeMs: number) => {
      const t = reducedMotion ? 0 : timeMs * 0.00018;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.48;
      const maxR = Math.min(width, height) * 0.62;

      const lineColor =
        theme === 'dark' ? 'rgba(255, 255, 255, 0.09)' : 'rgba(16, 16, 20, 0.10)';
      const tickColor =
        theme === 'dark' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(16, 16, 20, 0.24)';
      const cardFill =
        theme === 'dark' ? 'rgba(20, 20, 24, 0.78)' : 'rgba(250, 249, 247, 0.85)';

      // 1. Concentric drafting rings
      const ringRadii = [0.24, 0.4, 0.56, 0.74, 0.94];
      ringRadii.forEach((frac, idx) => {
        ctx.save();
        ctx.beginPath();
        if (idx === 2) {
          ctx.setLineDash([4, 6]);
        }
        ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      });

      // 2. Glowing colored orbital arc highlights
      const arcSpecs = [
        { r: maxR * 0.56, start: t * 1.4, len: 0.75, color: '#2d81ff' },
        { r: maxR * 0.74, start: -t * 1.1 + 2.1, len: 0.62, color: '#10b981' },
        { r: maxR * 0.4, start: t * 1.8 + 4.2, len: 0.55, color: '#8b5cf6' },
      ];
      arcSpecs.forEach((arc) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, arc.r, arc.start, arc.start + arc.len);
        ctx.strokeStyle = arc.color;
        ctx.globalAlpha = theme === 'dark' ? 0.65 : 0.5;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });

      // 3. Six-arm logarithmic/Archimedean spiral arms + radial tick marks
      for (let arm = 0; arm < ARMS; arm++) {
        const baseAngle = (arm / ARMS) * Math.PI * 2 + t * 0.55;
        ctx.beginPath();
        for (let step = 0; step <= 40; step++) {
          const frac = step / 40;
          const r = maxR * (0.08 + frac * 0.92);
          const angle = baseAngle + frac * TURNS * Math.PI;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Radial tick marks along arm
        for (let k = 1; k <= TICKS_PER_ARM; k++) {
          const frac = k / TICKS_PER_ARM;
          const r = maxR * (0.1 + frac * 0.88);
          const angle = baseAngle + frac * TURNS * Math.PI;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          const nx = -Math.sin(angle);
          const ny = Math.cos(angle);
          ctx.beginPath();
          ctx.moveTo(x - nx * 3, y - ny * 3);
          ctx.lineTo(x + nx * 3, y + ny * 3);
          ctx.strokeStyle = tickColor;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // 4. Outward-spiraling precision micro-cards (sharp 0px corners)
      glyphs.forEach((g) => {
        if (!reducedMotion) {
          g.progress = (g.progress + g.speed * 16) % 1;
        }
        const p = 0.08 + g.progress * 0.92;
        const baseAngle = (g.arm / ARMS) * Math.PI * 2 + t * 0.55;
        const angle = baseAngle + p * TURNS * Math.PI + g.jitter * 0.14;
        const r = maxR * p;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;

        // Fade in from center, fade out near edge
        const alpha = Math.sin(g.progress * Math.PI) * 0.85;
        const s = g.size * (0.65 + p * 0.85);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.fillStyle = cardFill;
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.strokeRect(-s / 2, -s / 2, s, s);

        // Corner accent pixel
        ctx.fillStyle = g.accent;
        ctx.fillRect(-s / 2, -s / 2, 3, 3);
        ctx.restore();
      });

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
