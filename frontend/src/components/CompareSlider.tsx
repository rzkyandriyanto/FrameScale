import { useCallback, useRef, useState } from 'react';
import { MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react';

interface CompareSliderProps {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
}

/**
 * Interactive Before / After comparison viewport with pointer-captured drag,
 * keyboard arrow support, and FIT / 100% inspection toggle.
 */
export function CompareSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'BEFORE · ORIGINAL',
  afterLabel = 'AFTER · ENHANCED',
}: CompareSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const next = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setPosition(Math.max(0, Math.min(100, next)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') setPosition((p) => Math.max(0, p - 2));
    if (e.key === 'ArrowRight') setPosition((p) => Math.min(100, p + 2));
  };

  return (
    <div className="relative flex h-full w-full flex-col">
      {/* Main Interactive Comparison Viewport */}
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Before and after comparison slider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="canvas-grid-bg relative flex flex-1 select-none items-center justify-center overflow-hidden border cursor-ew-resize outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
        style={{ borderColor: 'var(--line)' }}
      >
        {/* Base Layer: AFTER (Enhanced) */}
        <img
          src={afterUrl}
          alt="Enhanced photo"
          draggable={false}
          className={`pointer-events-none h-full w-full object-contain transition-transform duration-200 ${
            zoomed ? 'scale-150' : 'scale-100'
          }`}
        />

        {/* Clipped Layer: BEFORE (Original) */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt="Original photo"
            draggable={false}
            className={`h-full w-full object-contain transition-transform duration-200 ${
              zoomed ? 'scale-150' : 'scale-100'
            }`}
          />
        </div>

        {/* Vertical Split Hairline + Square Architectural Handle */}
        <div
          className="pointer-events-none absolute inset-y-0 z-10 w-[2px]"
          style={{
            left: `${position}%`,
            transform: 'translateX(-50%)',
            backgroundColor: 'var(--accent)',
            boxShadow: '0 0 14px rgba(45, 129, 255, 0.7)',
          }}
        >
          <div
            className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center border bg-[var(--invert-bg)] text-[var(--invert-fg)] shadow-lg"
            style={{ borderColor: 'var(--accent)' }}
          >
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>

        {/* Top-Left BEFORE Tag */}
        <div
          className="pointer-events-none absolute left-2 top-2 z-20 border px-2 py-1 backdrop-blur-sm sm:left-3 sm:top-3 sm:px-2.5 sm:py-1.5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg) 85%, transparent)',
            borderColor: 'var(--line-strong)',
          }}
        >
          <span className="hud-label text-[9px] text-[var(--ink)] sm:text-[11px]">{beforeLabel}</span>
        </div>

        {/* Top-Right AFTER Tag */}
        <div
          className="pointer-events-none absolute right-2 top-2 z-20 border px-2 py-1 backdrop-blur-sm sm:right-3 sm:top-3 sm:px-2.5 sm:py-1.5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg) 85%, transparent)',
            borderColor: 'var(--accent)',
          }}
        >
          <span className="hud-label text-[9px] text-[var(--accent-bright)] sm:text-[11px]">{afterLabel}</span>
        </div>

        {/* Bottom-Right Zoom Toggle + Position Readout */}
        <div className="absolute bottom-2 right-2 z-20 flex items-center gap-px border bg-[var(--line)] sm:bottom-3 sm:right-3">
          <div className="bg-[var(--bg)] px-2 py-1 sm:px-2.5 sm:py-1.5">
            <span className="hud-label text-[9px] text-[var(--muted)] sm:text-[11px]">
              SPLIT {String(Math.round(position)).padStart(2, '0')}%
            </span>
          </div>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setZoomed((z) => !z)}
            className="flex items-center gap-1 bg-[var(--bg)] px-2 py-1 text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)] cursor-pointer sm:gap-1.5 sm:px-2.5 sm:py-1.5"
          >
            {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
            <span className="hud-label text-[9px] sm:text-[11px]">{zoomed ? '150%' : 'FIT'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
