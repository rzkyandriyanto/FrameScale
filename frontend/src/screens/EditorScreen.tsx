import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  Home,
  Redo2,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import {
  DEFAULT_EDITOR_RECIPE,
  detectFaceSkinMask,
  exportEditedImage,
  getLutPreset,
  LUT_PRESETS,
  WebGLEditorEngine,
  type EditorRecipe,
  type ExportFormat,
  type ImageAsset,
} from '@framescale/photo-backend';
import { useArtCraftMotion } from '../hooks/useArtCraftMotion';

interface EditorScreenProps {
  enhanced: ImageAsset;
  recipe: EditorRecipe;
  canUndo: boolean;
  canRedo: boolean;
  onUpdateRecipe: (patch: Partial<EditorRecipe>, recordHistory?: boolean) => void;
  onCommitSnapshot: (prev: EditorRecipe) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onBackToCompare: () => void;
  onReturnDashboard: () => void;
}

interface SliderSpec {
  key: keyof Omit<EditorRecipe, 'lutId' | 'lutIntensity'>;
  label: string;
  min: number;
  max: number;
}

const SLIDER_GROUPS: { title: string; items: SliderSpec[] }[] = [
  {
    title: 'TONE',
    items: [
      { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
      { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
      { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
      { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
    ],
  },
  {
    title: 'COLOR',
    items: [
      { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
      { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
      { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
      { key: 'tint', label: 'Tint', min: -100, max: 100 },
    ],
  },
  {
    title: 'PORTRAIT & FINISHING',
    items: [
      { key: 'skinSmooth', label: 'Skin Smooth', min: 0, max: 100 },
      { key: 'sharpness', label: 'Sharpness / Clarity', min: 0, max: 100 },
      { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
      { key: 'fade', label: 'Film Fade', min: 0, max: 100 },
      { key: 'grain', label: 'Analog Grain', min: 0, max: 100 },
    ],
  },
];

export function EditorScreen({
  enhanced,
  recipe,
  canUndo,
  canRedo,
  onUpdateRecipe,
  onCommitSnapshot,
  onUndo,
  onRedo,
  onReset,
  onBackToCompare,
  onReturnDashboard,
}: EditorScreenProps) {
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WebGLEditorEngine | null>(null);
  const dragStartRecipeRef = useRef<EditorRecipe | null>(null);
  const faceMaskRef = useRef<HTMLCanvasElement | null>(null);
  const latestRecipeRef = useRef<EditorRecipe>(recipe);
  latestRecipeRef.current = recipe;

  const [holdingOriginal, setHoldingOriginal] = useState(false);
  const [faceMaskStatus, setFaceMaskStatus] = useState<string>('DETECTING FACE...');
  const [mobileTab, setMobileTab] = useState<'presets' | 'tone' | 'color' | 'portrait' | 'export'>('tone');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png');
  const [exportQuality, setExportQuality] = useState(92);
  const [exporting, setExporting] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  useArtCraftMotion(scopeRef, []);

  // Initialize WebGL2 engine with a screen-friendly preview resolution (max 1440px)
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      try {
        const bitmap = await createImageBitmap(enhanced.blob, {
          imageOrientation: 'from-image',
        });
        if (cancelled) {
          bitmap.close();
          return;
        }

        const maxEdge = 1440;
        const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
        const pw = Math.max(1, Math.round(bitmap.width * scale));
        const ph = Math.max(1, Math.round(bitmap.height * scale));

        const previewCanvas = document.createElement('canvas');
        previewCanvas.width = pw;
        previewCanvas.height = ph;
        const ctx = previewCanvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, pw, ph);
        }
        bitmap.close();

        const engine = new WebGLEditorEngine(canvas);
        engine.setSource(previewCanvas);
        engineRef.current = engine;
        engine.render(latestRecipeRef.current);
        setWebglError(null);

        // Run MediaPipe 468-landmark face skin mask asynchronously (non-blocking)
        setFaceMaskStatus('DETECTING FACE...');
        faceMaskRef.current = null;
        detectFaceSkinMask(previewCanvas)
          .then((maskRes) => {
            if (cancelled || engineRef.current !== engine) return;
            if (maskRes) {
              faceMaskRef.current = maskRes.maskCanvas;
              engine.setFaceMask(maskRes.maskCanvas);
              engine.render(latestRecipeRef.current);
              setFaceMaskStatus(`MEDIAPIPE: ${maskRes.faceCount} FACE`);
            } else {
              setFaceMaskStatus('AUTO MASK');
            }
          })
          .catch(() => {
            if (!cancelled) setFaceMaskStatus('AUTO MASK');
          });
      } catch (err) {
        setWebglError(err instanceof Error ? err.message : 'WebGL2 initialization failed');
      }
    };

    init();

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enhanced.blob]);

  // Re-render real-time whenever recipe or hold-to-compare changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.render(holdingOriginal ? DEFAULT_EDITOR_RECIPE : recipe);
  }, [recipe, holdingOriginal]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await exportEditedImage(
        enhanced.blob,
        recipe,
        {
          format: exportFormat,
          quality: exportQuality / 100,
        },
        faceMaskRef.current,
      );
      const ext =
        exportFormat === 'image/png' ? 'png' : exportFormat === 'image/jpeg' ? 'jpg' : 'webp';
      const base = enhanced.fileName.replace(/\.[^/.]+$/, '');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}_edited.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      ref={scopeRef}
      className="flex h-[calc(100dvh-3rem)] flex-col overflow-hidden lg:grid lg:grid-cols-[1fr_360px]"
    >
      {/* TOP (Mobile 46%) / LEFT (Desktop): Live WebGL2 Canvas Viewport — Always Pinned! */}
      <div
        className="flex h-[46%] shrink-0 flex-col border-b lg:h-full lg:border-r lg:border-b-0"
        style={{ borderColor: 'var(--line)' }}
      >
        {/* Canvas Top Utility Toolbar (single compact row on mobile) */}
        <div
          className="flex items-center justify-between gap-1.5 border-b bg-[var(--bg-raised)] px-2.5 py-1.5 sm:px-4 sm:py-2"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onBackToCompare}
              className="btn-secondary-hud h-8 px-2.5 sm:px-3"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">COMPARE</span>
            </button>
            <button
              type="button"
              onClick={onReturnDashboard}
              title="Dashboard"
              className="btn-secondary-hud h-8 px-2.5 sm:px-3"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">DASHBOARD</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onPointerDown={() => setHoldingOriginal(true)}
              onPointerUp={() => setHoldingOriginal(false)}
              onPointerLeave={() => setHoldingOriginal(false)}
              className={`hud-label flex h-8 items-center gap-1.5 border px-2.5 transition-colors duration-150 cursor-pointer sm:px-3 ${
                holdingOriginal
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line-strong)] hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="text-[10px] sm:text-[11px]">ASLI</span>
            </button>

            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo"
              className="flex h-8 w-8 items-center justify-center border bg-[var(--bg)] text-[var(--ink)] transition-colors hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)] disabled:opacity-30 cursor-pointer"
              style={{ borderColor: 'var(--line-strong)' }}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo"
              className="flex h-8 w-8 items-center justify-center border bg-[var(--bg)] text-[var(--ink)] transition-colors hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)] disabled:opacity-30 cursor-pointer"
              style={{ borderColor: 'var(--line-strong)' }}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onReset}
              title="Reset all adjustments"
              className="flex h-8 items-center gap-1 border bg-[var(--bg)] px-2 text-[var(--ink)] transition-colors hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)] cursor-pointer sm:px-2.5"
              style={{ borderColor: 'var(--line-strong)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hud-label hidden sm:inline">RESET</span>
            </button>
          </div>
        </div>

        {/* WebGL2 Live Preview Surface */}
        <div className="canvas-grid-bg relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 sm:p-4">
          {webglError ? (
            <div className="border bg-[var(--bg-raised)] p-4 text-center">
              <p className="hud-label text-red-400">WEBGL2 ERROR</p>
              <p className="mt-2 text-xs text-[var(--muted)]">{webglError}</p>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              className="max-h-full max-w-full border object-contain shadow-2xl"
              style={{ borderColor: 'var(--line)' }}
            />
          )}

          {/* Resolution HUD Badge */}
          <div
            className="pointer-events-none absolute bottom-2 left-2 border px-2 py-0.5 backdrop-blur-sm sm:bottom-3 sm:left-3 sm:px-2.5 sm:py-1"
            style={{
              borderColor: 'var(--line-strong)',
              backgroundColor: 'color-mix(in srgb, var(--bg) 84%, transparent)',
            }}
          >
            <span className="hud-label text-[9px] text-[var(--muted)] sm:text-[11px]">
              {holdingOriginal ? 'PREVIEW: SEBELUM EDIT' : `WEBGL2 · ${enhanced.width}×${enhanced.height}`}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM (Mobile 54% scrollable) / RIGHT (Desktop): ArtCraft Inspector Panel */}
      <aside className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-raised)] lg:h-full">
        {/* Mobile Category Tab Bar (hidden on lg desktop) */}
        <div
          className="grid shrink-0 grid-cols-5 gap-px border-b bg-[var(--line)] lg:hidden"
          style={{ borderColor: 'var(--line)' }}
        >
          {(
            [
              { id: 'presets', label: 'LUT' },
              { id: 'tone', label: 'TONE' },
              { id: 'color', label: 'COLOR' },
              { id: 'portrait', label: 'SKIN' },
              { id: 'export', label: 'SAVE' },
            ] as const
          ).map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileTab(tab.id)}
                className={`hud-label py-2.5 text-[10px] transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)] font-semibold'
                    : 'bg-[var(--bg)] text-[var(--muted)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-4 lg:p-5">
          {/* 01 / 3D LUT Film Presets */}
          <div className={mobileTab === 'presets' ? 'block' : 'hidden lg:block'}>
            <div className="mb-3 flex items-center justify-between">
              <span className="hud-label text-[var(--accent-bright)]">01 / FILM PRESETS</span>
              <span className="hud-label text-[var(--faint)]">3D LUT</span>
            </div>

            {recipe.lutId && (() => {
              const activePreset = getLutPreset(recipe.lutId);
              return (
              <div className="mb-3 border bg-[var(--bg)] p-3" style={{ borderColor: 'var(--line)' }}>
                {activePreset && (
                  <div className="mb-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-bold text-[var(--ink-strong)]">
                        {activePreset.code} · {activePreset.name}
                      </span>
                      <span className="font-mono-hud text-xs font-semibold text-[var(--accent-bright)]">
                        {recipe.lutIntensity}%
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">{activePreset.mood}</p>
                  </div>
                )}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={recipe.lutIntensity}
                  onPointerDown={() => {
                    dragStartRecipeRef.current = recipe;
                  }}
                  onPointerUp={() => {
                    if (dragStartRecipeRef.current) {
                      onCommitSnapshot(dragStartRecipeRef.current);
                      dragStartRecipeRef.current = null;
                    }
                  }}
                  onChange={(e) => onUpdateRecipe({ lutIntensity: Number(e.target.value) })}
                  className="hud-slider"
                />
              </div>
              );
            })()}

            <div
              className="grid grid-cols-4 gap-px border"
              style={{ backgroundColor: 'var(--line)', borderColor: 'var(--line)' }}
            >
              <button
                type="button"
                onClick={() => onUpdateRecipe({ lutId: null }, true)}
                className={`flex flex-col items-center justify-center py-2.5 transition-colors duration-150 cursor-pointer ${
                  recipe.lutId === null
                    ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)]'
                    : 'bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <span className="font-mono-hud text-xs font-bold">—</span>
                <span className="hud-label mt-1 text-[9px]">NONE</span>
              </button>

              {LUT_PRESETS.map((preset) => {
                const active = recipe.lutId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={`${preset.name} — ${preset.mood}`}
                    onClick={() => onUpdateRecipe({ lutId: preset.id }, true)}
                    className={`flex flex-col items-center justify-center py-2.5 transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)]'
                        : 'bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--bg-raised)]'
                    }`}
                  >
                    <span
                      className="mb-1 h-1.5 w-5"
                      style={{ backgroundColor: preset.swatchHex }}
                    />
                    <span className="font-mono-hud text-xs font-bold">{preset.code}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 02 / Tone, Color & Finishing Sliders */}
          {SLIDER_GROUPS.map((group) => {
            const tabKey =
              group.title === 'TONE'
                ? 'tone'
                : group.title === 'COLOR'
                  ? 'color'
                  : 'portrait';
            return (
            <div
              key={group.title}
              className={`${mobileTab === tabKey ? 'block' : 'hidden lg:block'} lg:border-t lg:pt-5`}
              style={{ borderColor: 'var(--line)' }}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="hud-label text-[var(--accent-bright)]">
                  02 / {group.title}
                </span>
                <span
                  className={`hud-label ${
                    group.title === 'PORTRAIT & FINISHING' && faceMaskStatus.startsWith('MEDIAPIPE')
                      ? 'text-emerald-400'
                      : 'text-[var(--faint)]'
                  }`}
                >
                  {group.title === 'PORTRAIT & FINISHING' ? faceMaskStatus : '2× KLIK RESET'}
                </span>
              </div>

              <div className="space-y-4">
                {group.items.map((item) => {
                  const val = recipe[item.key];
                  return (
                    <div key={item.key}>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label
                          htmlFor={`slider-${item.key}`}
                          onDoubleClick={() => onUpdateRecipe({ [item.key]: 0 }, true)}
                          className="cursor-pointer text-xs font-medium text-[var(--ink)] select-none"
                        >
                          {item.label}
                        </label>
                        <span
                          className={`font-mono-hud text-xs ${
                            val !== 0 ? 'text-[var(--accent-bright)] font-semibold' : 'text-[var(--faint)]'
                          }`}
                        >
                          {val > 0 ? `+${val}` : val}
                        </span>
                      </div>
                      <input
                        id={`slider-${item.key}`}
                        type="range"
                        min={item.min}
                        max={item.max}
                        value={val}
                        onPointerDown={() => {
                          dragStartRecipeRef.current = recipe;
                        }}
                        onPointerUp={() => {
                          if (dragStartRecipeRef.current) {
                            onCommitSnapshot(dragStartRecipeRef.current);
                            dragStartRecipeRef.current = null;
                          }
                        }}
                        onDoubleClick={() => onUpdateRecipe({ [item.key]: 0 }, true)}
                        onChange={(e) =>
                          onUpdateRecipe({ [item.key]: Number(e.target.value) })
                        }
                        className="hud-slider"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            );
          })}
        </div>

        {/* Sticky Bottom Export Panel (shown on Export tab on mobile, always sticky on desktop) */}
        <div
          className={`${mobileTab === 'export' ? 'block' : 'hidden lg:block'} shrink-0 border-t bg-[var(--bg)] p-4`}
          style={{ borderColor: 'var(--line-strong)' }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-3 gap-px border bg-[var(--line)]">
              {(
                [
                  { id: 'image/png', label: 'PNG' },
                  { id: 'image/jpeg', label: 'JPG' },
                  { id: 'image/webp', label: 'WEBP' },
                ] as { id: ExportFormat; label: string }[]
              ).map((fmt) => {
                const active = exportFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={`hud-label py-2 transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)]'
                        : 'bg-[var(--bg-raised)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>

            {exportFormat !== 'image/png' && (
              <div className="flex items-center gap-2 border px-2.5 py-1.5" style={{ borderColor: 'var(--line)' }}>
                <span className="hud-label text-[var(--faint)]">Q</span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={exportQuality}
                  onChange={(e) =>
                    setExportQuality(Math.max(50, Math.min(100, Number(e.target.value) || 90)))
                  }
                  className="font-mono-hud w-10 bg-transparent text-right text-xs text-[var(--ink-strong)] outline-none"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="btn-primary-hud w-full"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? 'MENGEKSPOR FULL-RES...' : 'DOWNLOAD HASIL EDIT'}</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
