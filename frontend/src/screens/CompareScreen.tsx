import { useRef } from 'react';
import { ArrowLeft, Download, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { EnhanceResult, ImageAsset } from '@framescale/photo-backend';
import { CompareSlider } from '../components/CompareSlider';
import { useArtCraftMotion } from '../hooks/useArtCraftMotion';

interface CompareScreenProps {
  original: ImageAsset;
  enhanced: ImageAsset;
  meta: Omit<EnhanceResult, 'asset'> | null;
  onDownloadEnhanced: () => void;
  onContinueToEditor: () => void;
  onReturnDashboard: () => void;
}

export function CompareScreen({
  original,
  enhanced,
  meta,
  onDownloadEnhanced,
  onContinueToEditor,
  onReturnDashboard,
}: CompareScreenProps) {
  const scopeRef = useRef<HTMLDivElement | null>(null);
  useArtCraftMotion(scopeRef, []);

  return (
    <div
      ref={scopeRef}
      className="flex h-[calc(100dvh-3rem)] flex-col overflow-hidden"
    >
      {/* Top Info Bar */}
      <div
        data-reveal
        data-reveal-immediate
        className="flex items-center justify-between gap-2 border-b bg-[var(--bg-raised)] px-3 py-2 sm:px-5 sm:py-2.5"
        style={{ borderColor: 'var(--line)' }}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="hud-label text-[10px] text-[var(--accent-bright)] sm:text-[11px]">
            03 / COMPLETE 100%
          </span>
          <span className="hud-label text-[var(--faint)]">·</span>
          <span className="font-mono-hud text-[10px] text-[var(--ink)] sm:text-[11px]">
            {original.width}×{original.height} → {enhanced.width}×{enhanced.height}
          </span>
          {meta && (
            <>
              <span className="hud-label hidden text-[var(--faint)] md:inline">·</span>
              <span
                className={`hud-label hidden md:inline ${
                  meta.usedFallbackEnhancer ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {meta.usedFallbackEnhancer
                  ? `FALLBACK (${meta.backend.toUpperCase()})`
                  : `AI ${meta.backend.toUpperCase()}`}{' '}
                · {(meta.durationMs / 1000).toFixed(2)}s
              </span>
            </>
          )}
        </div>

        <span className="hud-label hidden text-[var(--faint)] lg:inline">
          GESER KIRI / KANAN UNTUK BANDINGKAN
        </span>
      </div>

      {/* Main Before / After Viewport */}
      <div className="min-h-0 flex-1 p-2 sm:p-4">
        <CompareSlider
          beforeUrl={original.url}
          afterUrl={enhanced.url}
          beforeLabel={`BEFORE · ${original.width}×${original.height}`}
          afterLabel={`AFTER · ${enhanced.width}×${enhanced.height}`}
        />
      </div>

      {/* Bottom Decision Bar: Mobile (Full-width Primary + 2-col Secondary) / Desktop (1-row) */}
      <div
        data-reveal
        data-reveal-immediate
        data-reveal-delay="0.1"
        className="border-t bg-[var(--bg-raised)] p-3 sm:px-5 sm:py-3.5"
        style={{ borderColor: 'var(--line)' }}
      >
        {/* Mobile Layout */}
        <div className="flex flex-col gap-2 sm:hidden">
          <button
            type="button"
            onClick={onContinueToEditor}
            className="btn-primary-hud h-11 w-full"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>LANJUT KE PENGEDITAN</span>
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onReturnDashboard}
              className="btn-secondary-hud h-10 w-full px-3"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>DASHBOARD</span>
            </button>
            <button
              type="button"
              onClick={onDownloadEnhanced}
              className="btn-secondary-hud h-10 w-full px-3"
            >
              <Download className="h-3.5 w-3.5" />
              <span>DOWNLOAD</span>
            </button>
          </div>
        </div>

        {/* Desktop Layout */}
        <div className="hidden items-center justify-between gap-3 sm:flex">
          <button
            type="button"
            onClick={onReturnDashboard}
            className="btn-secondary-hud h-11"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>KEMBALI KE DASHBOARD</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onDownloadEnhanced}
              className="btn-secondary-hud h-11"
            >
              <Download className="h-4 w-4" />
              <span>DOWNLOAD HASIL</span>
            </button>

            <button
              type="button"
              onClick={onContinueToEditor}
              className="btn-primary-hud h-11"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>LANJUT KE PENGEDITAN</span>
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
