import { ArrowUpRight, Moon, Plus, Sun } from 'lucide-react';
import type { AppStage } from '@framescale/photo-backend';

interface NavbarProps {
  stage: AppStage;
  hasEnhanced: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigate: (stage: AppStage) => void;
  onNewPhoto: () => void;
}

const STAGES: { id: AppStage; index: string; label: string }[] = [
  { id: 'dashboard', index: '01', label: 'DASHBOARD' },
  { id: 'processing', index: '02', label: 'ENHANCE' },
  { id: 'compare', index: '03', label: 'COMPARE' },
  { id: 'editor', index: '04', label: 'EDITOR' },
];

export function Navbar({
  stage,
  hasEnhanced,
  theme,
  onToggleTheme,
  onNavigate,
  onNewPhoto,
}: NavbarProps) {
  return (
    <header
      className="sticky top-0 z-50 h-12 w-full border-b backdrop-blur-sm"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg) 92%, transparent)',
        borderColor: 'var(--line)',
      }}
    >
      <div className="flex h-full w-full items-stretch justify-between">
        {/* Left: Brand + Stage Stepper */}
        <div className="flex h-full items-stretch">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 border-r px-4 transition-colors duration-150 hover:bg-[var(--bg-raised)] cursor-pointer"
            style={{ borderColor: 'var(--line)' }}
          >
            <span
              className="inline-block h-2.5 w-2.5"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <span className="font-display text-sm font-extrabold tracking-tight text-[var(--ink-strong)]">
              FRAMESCALE
            </span>
            <span className="hud-label hidden text-[var(--faint)] sm:inline">
              PHOTO
            </span>
          </button>

          <nav className="hidden h-full items-stretch md:flex" aria-label="Workflow stages">
            {STAGES.map((item) => {
              const isActive = stage === item.id;
              const isClickable =
                item.id === 'dashboard' ||
                (hasEnhanced && (item.id === 'compare' || item.id === 'editor'));

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!isClickable && !isActive}
                  onClick={() => isClickable && onNavigate(item.id)}
                  className="group flex h-full items-center border-r px-3.5 transition-colors duration-150 disabled:cursor-default"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <span
                    className={`hud-label px-2 py-1 transition-colors duration-150 ${
                      isActive
                        ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)]'
                        : isClickable
                          ? 'text-[var(--muted)] group-hover:bg-[var(--invert-bg)] group-hover:text-[var(--invert-fg)]'
                          : 'text-[var(--faint)] opacity-50'
                    }`}
                  >
                    {item.index} / {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Web Owner Link + Theme Toggle + New Photo CTA */}
        <div className="flex h-full items-stretch">
          <a
            href="https://rizky-portfolio2026.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            title="Visit Rizky's Portfolio"
            className="hidden items-center gap-1.5 border-l px-3.5 text-[var(--muted)] transition-colors duration-150 hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)] sm:flex"
            style={{ borderColor: 'var(--line)' }}
          >
            <span className="hud-label">WEB OWNER</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="flex h-full w-12 items-center justify-center border-l text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)] cursor-pointer"
            style={{ borderColor: 'var(--line)' }}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onNewPhoto}
            className="flex h-full items-center gap-2 bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] transition-opacity duration-150 hover:opacity-85 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hud-label font-semibold">NEW PHOTO</span>
          </button>
        </div>
      </div>
    </header>
  );
}
