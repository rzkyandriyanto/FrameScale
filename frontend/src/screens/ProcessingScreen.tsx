import { useRef } from 'react';
import { Cpu, X } from 'lucide-react';
import {
  computeTargetDimensions,
  type EnhanceProgress,
  type EnhanceScale,
  type ImageAsset,
} from '@framescale/photo-backend';
import { useArtCraftMotion } from '../hooks/useArtCraftMotion';

interface ProcessingScreenProps {
  original: ImageAsset | null;
  progress: EnhanceProgress | null;
  scale: EnhanceScale;
  onCancel: () => void;
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function ProcessingScreen({
  original,
  progress,
  scale,
  onCancel,
}: ProcessingScreenProps) {
  const scopeRef = useRef<HTMLDivElement | null>(null);
  useArtCraftMotion(scopeRef, []);

  const pct = progress?.percent ?? 0;
  const formattedPct = String(pct).padStart(3, '0') + '%';

  return (
    <div
      ref={scopeRef}
      className="flex min-h-[calc(100vh-3rem)] items-center justify-center px-6 py-12"
    >
      <div
        data-reveal
        data-reveal-immediate
        className="w-full max-w-2xl border bg-[var(--bg-raised)]"
        style={{ borderColor: 'var(--line-strong)' }}
      >
        {/* Top HUD Strip */}
        <div
          className="flex items-center justify-between border-b px-5 py-3"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="h-2 w-2 animate-pulse"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <span className="hud-label text-[var(--accent-bright)]">
              02 / ENHANCING PHOTO ×{scale}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-[var(--muted)]" />
            <span className="hud-label text-[var(--muted)]">
              {(progress?.backend ?? 'wasm').toUpperCase()}
            </span>
          </div>
        </div>

        {/* Main Progress Body */}
        <div className="p-8">
          {original && (
            <div className="mb-8 flex items-center gap-4 border bg-[var(--bg)] p-3" style={{ borderColor: 'var(--line)' }}>
              <img
                src={original.url}
                alt={original.fileName}
                className="h-14 w-14 border object-cover"
                style={{ borderColor: 'var(--line)' }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-bold text-[var(--ink-strong)]">
                  {original.fileName}
                </p>
                <p className="hud-label mt-1 text-[var(--muted)]">
                  {(() => {
                    const target = computeTargetDimensions(original.width, original.height, scale);
                    return `${original.width}×${original.height} → ${target.width}×${target.height} PX`;
                  })()}
                </p>
              </div>
            </div>
          )}

          {/* Giant Monospace Percentage Counter */}
          <div className="flex items-end justify-between">
            <div>
              <span className="hud-label text-[var(--faint)]">
                PHASE // {(progress?.phase ?? 'initializing').toUpperCase()}
              </span>
              <p className="mt-1.5 text-sm text-[var(--ink)]">
                {progress?.message ?? 'Menyiapkan pipeline GPU...'}
              </p>
            </div>
            <span className="font-mono-hud text-5xl font-bold tracking-tight text-[var(--ink-strong)] sm:text-6xl">
              {formattedPct}
            </span>
          </div>

          {/* Sharp 0px Electric Cobalt Progress Bar */}
          <div
            className="mt-6 h-2 w-full overflow-hidden border bg-[var(--bg)]"
            style={{ borderColor: 'var(--line-strong)' }}
          >
            <div
              className="h-full transition-[width] duration-150"
              style={{
                width: `${pct}%`,
                backgroundColor: 'var(--accent)',
                boxShadow: '0 0 18px var(--accent)',
              }}
            />
          </div>

          {/* Telemetry Readout Grid */}
          <div
            className="mt-6 grid grid-cols-3 gap-px border"
            style={{ backgroundColor: 'var(--line)', borderColor: 'var(--line)' }}
          >
            <div className="bg-[var(--bg)] p-3">
              <span className="hud-label text-[var(--faint)]">TILES</span>
              <p className="font-mono-hud mt-1 text-sm font-semibold text-[var(--ink-strong)]">
                {progress ? `${progress.currentTile} / ${progress.totalTiles}` : '—'}
              </p>
            </div>
            <div className="bg-[var(--bg)] p-3">
              <span className="hud-label text-[var(--faint)]">TILE SIZE</span>
              <p className="font-mono-hud mt-1 text-sm font-semibold text-[var(--ink-strong)]">
                {progress ? `${progress.tileSize}px` : '—'}
              </p>
            </div>
            <div className="bg-[var(--bg)] p-3">
              <span className="hud-label text-[var(--faint)]">ELAPSED / ETA</span>
              <p className="font-mono-hud mt-1 text-sm font-semibold text-[var(--ink-strong)]">
                {progress
                  ? `${formatMs(progress.elapsedMs)}${progress.etaMs ? ` · ~${formatMs(progress.etaMs)}` : ''}`
                  : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Action Strip */}
        <div
          className="flex items-center justify-end border-t px-5 py-3.5"
          style={{ borderColor: 'var(--line)' }}
        >
          <button type="button" onClick={onCancel} className="btn-secondary-hud h-9 px-4">
            <X className="h-3.5 w-3.5" />
            <span>BATALKAN</span>
          </button>
        </div>
      </div>
    </div>
  );
}
