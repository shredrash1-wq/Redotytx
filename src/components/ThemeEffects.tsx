import { useEffect, useRef } from 'react';
import type { StoreThemeId } from '../types';

interface ThemeEffectsProps {
  theme: StoreThemeId;
}

export function getThemeTokens(theme: StoreThemeId) {
  switch (theme) {
    case 'winter':
      return {
        pageBg: 'bg-slate-950 text-slate-100',
        surface: 'bg-slate-900/90 border-sky-400/20',
        mutedText: 'text-slate-400',
        accentBtn: 'bg-sky-400 text-slate-950 hover:bg-sky-300',
        accentText: 'text-sky-400',
        heroBorder: 'border-sky-400/25',
      };
    case 'christmas':
      return {
        pageBg: 'bg-[#091410] text-stone-100',
        surface: 'bg-[#10211a]/90 border-emerald-500/25',
        mutedText: 'text-stone-400',
        accentBtn: 'bg-rose-600 text-white hover:bg-rose-500',
        accentText: 'text-rose-400',
        heroBorder: 'border-rose-500/30',
      };
    case 'summer':
      return {
        pageBg: 'bg-[#16110a] text-amber-50',
        surface: 'bg-[#221a10]/90 border-amber-400/25',
        mutedText: 'text-amber-200/70',
        accentBtn: 'bg-amber-400 text-zinc-950 hover:bg-amber-300',
        accentText: 'text-amber-400',
        heroBorder: 'border-amber-400/30',
      };
    case 'gta6':
      return {
        pageBg: 'bg-[#12071a] text-zinc-100',
        surface: 'bg-[#1c0c29]/90 border-fuchsia-500/30',
        mutedText: 'text-fuchsia-200/75',
        accentBtn: 'bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 text-white hover:opacity-90',
        accentText: 'text-orange-400',
        heroBorder: 'border-fuchsia-400/35',
      };
    case 'cyber':
      return {
        pageBg: 'bg-[#070a14] text-slate-100',
        surface: 'bg-[#0e1428]/90 border-indigo-400/25',
        mutedText: 'text-slate-400',
        accentBtn: 'bg-indigo-500 text-white hover:bg-indigo-400',
        accentText: 'text-indigo-400',
        heroBorder: 'border-indigo-400/30',
      };
    default:
      return {
        pageBg: 'bg-zinc-950 text-zinc-100',
        surface: 'bg-zinc-900 border-zinc-800',
        mutedText: 'text-zinc-400',
        accentBtn: 'bg-white text-zinc-950 hover:bg-zinc-200',
        accentText: 'text-amber-400',
        heroBorder: 'border-zinc-800',
      };
  }
}

export function ThemeEffects({ theme }: ThemeEffectsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (theme === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particleCount = theme === 'winter' || theme === 'christmas' ? 85 : 42;
    const particles = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: theme === 'winter' || theme === 'christmas' ? 1.5 + Math.random() * 2.8 : 1.5 + Math.random() * 2.2,
      speedY:
        theme === 'summer' || theme === 'gta6'
          ? -(0.3 + Math.random() * 0.65)
          : 0.7 + Math.random() * 1.4,
      speedX: (Math.random() - 0.5) * 0.6,
      alpha: 0.35 + Math.random() * 0.55,
      phase: i * 0.7,
    }));

    let rafId = 0;
    let frame = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      frame += 0.02;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReduced) {
          p.y += p.speedY;
          p.x += p.speedX + Math.sin(frame + p.phase) * 0.25;

          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          } else if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x > width + 10) p.x = -10;
          if (p.x < -10) p.x = width + 10;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.globalAlpha = p.alpha;

        if (theme === 'winter') {
          ctx.fillStyle = '#e0f2fe';
        } else if (theme === 'christmas') {
          ctx.fillStyle = i % 9 === 0 ? '#fda4af' : i % 11 === 0 ? '#fde047' : '#ffffff';
        } else if (theme === 'summer') {
          ctx.fillStyle = '#fcd34d';
        } else if (theme === 'gta6') {
          ctx.fillStyle = i % 2 === 0 ? '#fb7185' : '#c084fc';
        } else {
          ctx.fillStyle = '#818cf8';
        }
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [theme]);

  if (theme === 'none') return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="fixed inset-0 pointer-events-none z-40"
        aria-hidden="true"
      />

      {theme === 'winter' && (
        <div
          className="fixed inset-x-0 top-0 h-44 bg-gradient-to-b from-sky-400/10 to-transparent pointer-events-none z-30"
          aria-hidden="true"
        />
      )}

      {theme === 'christmas' && (
        <div
          className="fixed inset-x-0 top-0 pointer-events-none z-40 flex justify-between px-4 overflow-hidden"
          aria-hidden="true"
        >
          {Array.from({ length: 18 }).map((_, idx) => (
            <span
              key={idx}
              className={`w-2 h-2 rounded-b-full animate-twinkle ${
                idx % 3 === 0
                  ? 'bg-rose-500'
                  : idx % 3 === 1
                    ? 'bg-emerald-400'
                    : 'bg-amber-300'
              }`}
              style={{ animationDelay: `${(idx % 5) * 0.35}s` }}
            />
          ))}
        </div>
      )}

      {theme === 'summer' && (
        <div
          className="fixed -top-24 right-0 w-[520px] h-[520px] rounded-full bg-amber-400/15 blur-[130px] pointer-events-none z-0"
          aria-hidden="true"
        />
      )}

      {theme === 'gta6' && (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
          <div className="absolute inset-x-0 top-0 h-[460px] bg-gradient-to-b from-orange-500/20 via-fuchsia-600/15 to-transparent animate-gta-gradient" />
          <svg
            viewBox="0 0 240 240"
            className="hidden md:block absolute bottom-0 right-4 w-56 h-56 text-fuchsia-500/15 fill-current"
          >
            <path d="M126 240h-14c2-56 12-104 34-144-16-8-38-10-58-2 12-16 32-24 54-20-10-16-28-26-48-28 20-10 46-4 62 12 10-20 30-34 52-36-14 14-22 32-22 50 18-10 40-10 56 2-20 2-40 12-52 28 16 4 30 14 38 28-16-6-36-6-52 4-20 38-28 84-30 130z" />
          </svg>
        </div>
      )}

      {theme === 'cyber' && (
        <div
          className="fixed inset-x-0 top-0 h-80 bg-gradient-to-b from-indigo-500/15 via-cyan-500/5 to-transparent pointer-events-none z-0"
          aria-hidden="true"
        />
      )}
    </>
  );
}
