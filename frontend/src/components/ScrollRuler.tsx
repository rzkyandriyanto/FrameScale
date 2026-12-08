import { useEffect, useState } from 'react';

interface SectionMark {
  id: string;
  label: string;
}

const SECTIONS: SectionMark[] = [
  { id: 'hero', label: 'STUDIO' },
  { id: 'workspace', label: 'UPLOAD' },
  { id: 'pipeline', label: 'PIPELINE' },
  { id: 'principles', label: 'PRINCIPLES' },
];

/**
 * ArtCraft's signature right-edge architectural scroll ruler
 * with graduated ticks, electric-cobalt indicator, and live monospace %.
 */
export function ScrollRuler() {
  const [percent, setPercent] = useState(0);
  const [activeId, setActiveId] = useState('hero');

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, Math.round((window.scrollY / scrollable) * 100)));
      setPercent(pct);

      for (let i = SECTIONS.length - 1; i >= 0; i--) {
        const el = document.getElementById(SECTIONS[i].id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.45) {
          setActiveId(SECTIONS[i].id);
          break;
        }
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const formattedPct = String(percent).padStart(3, '0') + '%';

  return (
    <aside
      aria-hidden="true"
      className="pointer-events-none fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 select-none xl:flex xl:items-center xl:gap-3"
    >
      {/* Section Labels */}
      <div className="flex flex-col items-end gap-2">
        {SECTIONS.map((sec) => {
          const active = sec.id === activeId;
          return (
            <span
              key={sec.id}
              className={`transition-all duration-200 ${
                active
                  ? 'font-display text-xs font-bold tracking-tight text-[var(--ink-strong)]'
                  : 'hud-label text-[9px] text-[var(--faint)]'
              }`}
            >
              {sec.label}
            </span>
          );
        })}
        <span className="font-mono-hud mt-1 text-[11px] font-semibold text-[var(--accent-bright)]">
          {formattedPct}
        </span>
      </div>

      {/* Graduated Vertical Tick Ruler */}
      <div className="relative flex h-44 w-4 flex-col justify-between">
        {Array.from({ length: 21 }, (_, idx) => {
          const major = idx % 5 === 0;
          return (
            <span
              key={idx}
              className="ml-auto block h-px"
              style={{
                width: major ? '14px' : '7px',
                backgroundColor: major ? 'var(--line-strong)' : 'var(--line)',
              }}
            />
          );
        })}
        {/* Glowing Cobalt Indicator Line */}
        <span
          className="absolute right-0 h-[2px] w-5 transition-[top] duration-75"
          style={{
            top: `${percent}%`,
            backgroundColor: 'var(--accent)',
            boxShadow: '0 0 10px var(--accent)',
          }}
        />
      </div>
    </aside>
  );
}
