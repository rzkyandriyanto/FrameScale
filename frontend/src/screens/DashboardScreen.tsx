import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  Cpu,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  computeTargetDimensions,
  listModels,
  type EnhanceConfig,
  type EnhanceModelId,
  type EnhanceScale,
  type ImageAsset,
} from '@framescale/photo-backend';
import { OrbitalCanvas } from '../components/OrbitalCanvas';
import { ScrollRuler } from '../components/ScrollRuler';
import { useArtCraftMotion } from '../hooks/useArtCraftMotion';

interface DashboardScreenProps {
  theme: 'dark' | 'light';
  original: ImageAsset | null;
  config: EnhanceConfig;
  error: string | null;
  onSelectFile: (file: File) => void;
  onClearFile: () => void;
  onUpdateConfig: (patch: Partial<EnhanceConfig>) => void;
  onStartEnhance: () => void;
}

const WORDMARK = 'FRAMESCALE'.split('');

const PIPELINE_CARDS = [
  {
    idx: '01',
    accent: '#2d81ff',
    title: 'Ingest',
    suffix: 'Photo',
    desc: 'Drop JPG, PNG, atau WebP langsung dari perangkat. Orientasi EXIF kamera otomatis dikoreksi.',
    tags: ['EXIF AUTO', 'LOCAL RAM'],
  },
  {
    idx: '02',
    accent: '#10b981',
    title: 'Tile',
    suffix: 'Upscale',
    desc: 'Model Real-ESRGAN memproses foto per tile 192px dengan overlap 16px di WebGPU/WASM tanpa OOM.',
    tags: ['REAL-ESRGAN', '2X / 4X'],
  },
  {
    idx: '03',
    accent: '#8b5cf6',
    title: 'Split',
    suffix: 'Compare',
    desc: 'Geser kiri–kanan untuk inspeksi ketajaman Before vs After, lalu pilih langsung simpan atau edit.',
    tags: ['BEFORE/AFTER', 'ZOOM 150%'],
  },
  {
    idx: '04',
    accent: '#f59e0b',
    title: 'Grade',
    suffix: 'Shader',
    desc: 'Edit Exposure, Contrast, Saturation, Sharpness, dan 3D LUT ala VSCO real-time 60fps di WebGL2.',
    tags: ['WEBGL2', '3D LUT'],
  },
];

export function DashboardScreen({
  theme,
  original,
  config,
  error,
  onSelectFile,
  onClearFile,
  onUpdateConfig,
  onStartEnhance,
}: DashboardScreenProps) {
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const models = listModels();

  useArtCraftMotion(scopeRef, []);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.type.startsWith('image/')) {
      onSelectFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const scrollToWorkspace = () => {
    document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div ref={scopeRef} className="relative w-full">
      <ScrollRuler />

      {/* ================================================================= */}
      {/* HERO SECTION (ArtCraft Orbital Spiral + Per-Letter Wordmark)      */}
      {/* ================================================================= */}
      <section
        id="hero"
        className="relative flex min-h-[calc(100vh-3rem)] flex-col justify-between overflow-hidden border-b"
        style={{ borderColor: 'var(--line)' }}
      >
        <OrbitalCanvas theme={theme} />

        {/* Soft radial vignette for legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, color-mix(in srgb, var(--bg) 55%, transparent) 0%, color-mix(in srgb, var(--bg) 92%, transparent) 78%)',
          }}
        />

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <div
            data-reveal
            data-reveal-immediate
            className="mb-6 inline-flex items-center gap-2.5 border px-3.5 py-1.5 backdrop-blur-sm"
            style={{
              borderColor: 'var(--line-strong)',
              backgroundColor: 'color-mix(in srgb, var(--bg) 80%, transparent)',
            }}
          >
            <span
              className="h-1.5 w-1.5"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <span className="hud-label text-[var(--muted)]">
              ON-DEVICE AI PHOTO STUDIO · ZERO API KEY
            </span>
          </div>

          {/* Giant Stretched Wordmark with Radial Masked Backdrop Blur Scrim */}
          <div className="relative mb-6 w-full max-w-5xl py-2">
            <div
              aria-hidden="true"
              className="hero-wordmark-scrim pointer-events-none absolute -inset-x-10 -inset-y-6"
            />
            <h1
              className="font-display relative select-none whitespace-nowrap text-[clamp(2.25rem,7.6vw,6.2rem)] font-black leading-none tracking-[-0.04em] text-[var(--ink-strong)]"
              style={{ fontStretch: '106%' }}
            >
              {WORDMARK.map((ch, idx) => (
                <span key={idx} className="wm-letter inline-block will-change-transform">
                  {ch}
                </span>
              ))}
            </h1>
          </div>

          {/* Mixed Archivo + Instrument Serif Headline */}
          <p
            data-reveal
            data-reveal-immediate
            data-reveal-delay="0.25"
            className="font-display max-w-2xl text-2xl font-bold tracking-tight text-[var(--ink-strong)] sm:text-4xl"
          >
            The local AI studio for{' '}
            <span className="font-editorial font-normal text-[var(--accent-bright)]">
              sharp photos &amp; film grading.
            </span>
          </p>

          <p
            data-reveal
            data-reveal-immediate
            data-reveal-delay="0.35"
            className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--muted)] sm:text-base"
          >
            Upscale foto hingga ×4 langsung di GPU browser, bandingkan hasilnya dengan
            slider Before/After presisi, lalu lanjutkan ke editor warna ala VSCO secara
            real-time—100% lokal tanpa upload ke cloud.
          </p>

          {/* Dual ArtCraft High-Contrast Buttons (equal width on mobile & desktop) */}
          <div
            data-reveal
            data-reveal-immediate
            data-reveal-delay="0.45"
            className="mt-9 flex w-full max-w-[260px] flex-col items-stretch justify-center gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:items-center"
          >
            <button
              type="button"
              onClick={() => {
                scrollToWorkspace();
                setTimeout(() => fileInputRef.current?.click(), 220);
              }}
              className="btn-primary-hud w-full sm:w-auto sm:min-w-[224px]"
            >
              <Upload className="h-4 w-4" />
              <span>PILIH FOTO SEKARANG</span>
            </button>
            <button
              type="button"
              onClick={scrollToWorkspace}
              className="btn-secondary-hud w-full sm:w-auto sm:min-w-[224px]"
            >
              <span>BUKA WORKSPACE</span>
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Architectural Metadata Strip */}
        <div
          className="relative z-10 border-t px-6 py-3"
          style={{
            borderColor: 'var(--line)',
            backgroundColor: 'color-mix(in srgb, var(--bg) 88%, transparent)',
          }}
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span className="hud-label text-[var(--faint)]">
              WEBGPU · WASM SIMD · WEBGL2 SHADER · 3D LUT
            </span>
            <span className="hud-label text-[var(--faint)]">
              100% PRIVACY · NO SUBSCRIPTION REQUIRED
            </span>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 01 / STUDIO WORKSPACE (Dropzone + Enhance Controls)               */}
      {/* ================================================================= */}
      <section id="workspace" data-choreo className="mx-auto max-w-6xl px-6 py-20">
        {/* Section Header Line-Draw Choreography */}
        <div className="mb-10">
          <div
            data-draw-rule
            className="h-px w-full"
            style={{ backgroundColor: 'var(--line-strong)' }}
          />
          <div className="mt-3 flex items-center justify-between">
            <span data-draw-eyebrow className="hud-label text-[var(--accent-bright)]">
              01 / ENHANCE WORKSPACE
            </span>
            <div className="flex items-center gap-1.5">
              <span data-draw-tick className="corner-tick border-t border-l" style={{ borderColor: 'var(--line-strong)' }} />
              <span data-draw-tick className="corner-tick border-t border-r" style={{ borderColor: 'var(--accent)' }} />
            </div>
          </div>
        </div>

        {error && (
          <div
            className="mb-6 border px-4 py-3 text-xs font-mono-hud text-red-400"
            style={{ borderColor: 'rgba(248, 113, 113, 0.45)', backgroundColor: 'rgba(248, 113, 113, 0.08)' }}
          >
            ERROR // {error}
          </div>
        )}

        {/* Hairline 2-Column Architectural Frame */}
        <div
          className="grid gap-px border lg:grid-cols-12"
          style={{ backgroundColor: 'var(--line)', borderColor: 'var(--line)' }}
        >
          {/* Left: Dropzone & Preview (7 cols) */}
          <div className="bg-[var(--bg)] p-6 lg:col-span-7">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`canvas-grid-bg relative flex min-h-[360px] flex-col items-center justify-center border border-dashed p-6 text-center transition-colors duration-150 cursor-pointer ${
                isDragging ? 'border-[var(--accent)]' : ''
              }`}
              style={{
                borderColor: isDragging ? 'var(--accent)' : 'var(--line-strong)',
              }}
            >
              {original ? (
                <div className="flex w-full flex-col items-center gap-4">
                  <button
                    type="button"
                    aria-label="Hapus foto dan ganti foto lain"
                    title="Hapus foto"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (fileInputRef.current) fileInputRef.current.value = '';
                      onClearFile();
                    }}
                    className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center border border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink)] transition-colors duration-150 hover:border-red-600 hover:bg-red-600 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <img
                    src={original.url}
                    alt={original.fileName}
                    className="max-h-72 max-w-full border object-contain"
                    style={{ borderColor: 'var(--line)' }}
                  />
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <span className="hud-label border px-2.5 py-1 text-[var(--ink)]">
                      {original.fileName}
                    </span>
                    <span className="hud-label border px-2.5 py-1 text-[var(--accent-bright)]">
                      {original.width} × {original.height} PX
                    </span>
                    <span className="hud-label border px-2.5 py-1 text-[var(--muted)]">
                      {(original.sizeBytes / 1024).toFixed(0)} KB
                    </span>
                  </div>
                  <span className="hud-label text-[var(--faint)]">
                    KLIK ATAU DROP FOTO LAIN UNTUK MENGGANTI
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  <div
                    className="flex h-14 w-14 items-center justify-center border bg-[var(--bg-raised)]"
                    style={{ borderColor: 'var(--line-strong)' }}
                  >
                    <ImageIcon className="h-6 w-6 text-[var(--accent-bright)]" />
                  </div>
                  <div>
                    <p className="font-display text-lg font-bold text-[var(--ink-strong)]">
                      Drop foto Anda di sini
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Mendukung JPG, PNG, WebP · Diproses 100% lokal di perangkat Anda
                    </p>
                  </div>
                  <span className="btn-secondary-hud h-9 px-4">PILIH FILE</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Inspector Controls (5 cols) */}
          <div className="flex flex-col justify-between bg-[var(--bg-raised)] p-6 lg:col-span-5">
            <div className="space-y-6">
              <div>
                <span className="hud-label text-[var(--muted)]">MODEL AI</span>
                <div className="mt-2.5 grid gap-2">
                  {models.map((m) => {
                    const active = config.modelId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateConfig({ modelId: m.id as EnhanceModelId })}
                        className={`flex flex-col items-start border p-3 text-left transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)]'
                            : 'bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                        }`}
                        style={{
                          borderColor: active ? 'var(--invert-bg)' : 'var(--line)',
                        }}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="font-display text-sm font-bold">{m.name}</span>
                          <span className="hud-label opacity-70">{m.license}</span>
                        </div>
                        <span className="mt-1 text-xs opacity-75">{m.tagline}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scale Selector (x2, x4, x6, x8 with safe 8K GPU cap) */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="hud-label text-[var(--muted)]">FAKTOR UPSCALE</span>
                  {original && computeTargetDimensions(original.width, original.height, config.scale).capped && (
                    <span className="hud-label text-amber-400">SAFE CAP 8192PX</span>
                  )}
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-px border bg-[var(--line)] sm:grid-cols-4">
                  {([2, 4, 6, 8] as EnhanceScale[]).map((s) => {
                    const active = config.scale === s;
                    const target = original
                      ? computeTargetDimensions(original.width, original.height, s)
                      : null;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => onUpdateConfig({ scale: s })}
                        className={`flex flex-col items-center justify-center px-2 py-3 transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'bg-[var(--invert-bg)] text-[var(--invert-fg)]'
                            : 'bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--bg-raised)]'
                        }`}
                      >
                        <span className="font-display text-lg font-extrabold">×{s}</span>
                        <span className="font-mono-hud mt-1 text-[10px] tracking-normal opacity-75">
                          {target
                            ? `${target.width}×${target.height}`
                            : s === 2
                              ? 'HD'
                              : s === 4
                                ? '4K'
                                : s === 6
                                  ? '6X PRO'
                                  : '8K MAX'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Primary Action CTA */}
            <div className="mt-6 border-t pt-5" style={{ borderColor: 'var(--line)' }}>
              <button
                type="button"
                disabled={!original}
                onClick={onStartEnhance}
                className="btn-primary-hud w-full"
              >
                <Sparkles className="h-4 w-4" />
                <span>{original ? `MULAI ENHANCE ×${config.scale}` : 'PILIH FOTO TERLEBIH DAHULU'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 02 / THE PIPELINE (4-Column ArtCraft Hairline Grid)               */}
      {/* ================================================================= */}
      <section id="pipeline" data-choreo className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-10">
          <div
            data-draw-rule
            className="h-px w-full"
            style={{ backgroundColor: 'var(--line-strong)' }}
          />
          <div className="mt-3 flex items-center justify-between">
            <span data-draw-eyebrow className="hud-label text-[var(--accent-bright)]">
              02 / WORKFLOW PIPELINE
            </span>
            <span className="hud-label text-[var(--faint)]">FOUR STAGES · ONE CRAFT</span>
          </div>
        </div>

        <div className="mb-10 max-w-2xl" data-reveal>
          <h2 className="font-display text-3xl font-extrabold text-[var(--ink-strong)] sm:text-5xl">
            Four stages.{' '}
            <span className="text-[var(--accent-bright)]">One craft.</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            Dari upload foto hingga upscale AI, perbandingan Before/After interaktif, dan
            color grading non-destructive—semua terhubung mulus dalam satu ruang kerja.
          </p>
        </div>

        <div
          data-reveal-group
          className="grid gap-px border sm:grid-cols-2 lg:grid-cols-4"
          style={{ backgroundColor: 'var(--line)', borderColor: 'var(--line)' }}
        >
          {PIPELINE_CARDS.map((card) => (
            <div
              key={card.idx}
              className="flex flex-col justify-between bg-[var(--bg)] p-5 transition-colors duration-150 hover:bg-[var(--bg-raised)]"
            >
              <div>
                <div className="mb-5 flex items-center justify-between">
                  <span
                    className="font-mono-hud inline-flex h-6 w-6 items-center justify-center text-[11px] font-bold text-white"
                    style={{ backgroundColor: card.accent }}
                  >
                    {card.idx}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--faint)]" />
                </div>
                <h3 className="font-display text-xl font-extrabold text-[var(--ink-strong)]">
                  {card.title}
                  <span style={{ color: card.accent }}>{card.suffix}</span>
                </h3>
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                  {card.desc}
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-1.5">
                {card.tags.map((tag) => (
                  <span
                    key={tag}
                    className="hud-label border px-2 py-1 text-[10px] text-[var(--faint)]"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 03 / PRINCIPLES (3-Column ArtCraft Hairline Band)                 */}
      {/* ================================================================= */}
      <section id="principles" data-choreo className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-10">
          <div
            data-draw-rule
            className="h-px w-full"
            style={{ backgroundColor: 'var(--line-strong)' }}
          />
          <div className="mt-3 flex items-center justify-between">
            <span data-draw-eyebrow className="hud-label text-[var(--accent-bright)]">
              03 / PRINCIPLES
            </span>
          </div>
        </div>

        <h2
          data-reveal
          className="font-display mb-10 text-3xl font-extrabold text-[var(--ink-strong)] sm:text-4xl"
        >
          Built <span className="text-[var(--accent-bright)]">the local way.</span>
        </h2>

        <div
          data-reveal-group
          className="grid gap-px border md:grid-cols-3"
          style={{ backgroundColor: 'var(--line)', borderColor: 'var(--line)' }}
        >
          {[
            {
              idx: '01',
              icon: ShieldCheck,
              title: '100% On-Device Privacy',
              body: 'Foto Anda tidak pernah meninggalkan browser. Tidak ada API key, tidak ada server GPU, dan bisa langsung di-deploy statis di Vercel.',
            },
            {
              idx: '02',
              icon: Layers,
              title: 'OOM-Safe Tiled Inference',
              body: 'Mengadaptasi arsitektur tiling FrameScale: foto besar dipotong dengan overlap 16px dan otomatis mengecilkan tile jika memori GPU ketat.',
            },
            {
              idx: '03',
              icon: SlidersHorizontal,
              title: 'Mobile-Ready Contract',
              body: 'Backend engine dipisah di paket independen—kontrak shader WebGL2 & orchestrator siap dipindahkan ke React Native (ncnn + Skia).',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.idx} className="bg-[var(--bg)] p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div
                    className="flex h-10 w-10 items-center justify-center border"
                    style={{ borderColor: 'var(--accent)' }}
                  >
                    <Icon className="h-4 w-4 text-[var(--accent-bright)]" />
                  </div>
                  <span className="hud-label text-[var(--faint)]">{item.idx}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--ink-strong)]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Architectural Footer */}
      <footer
        className="mt-10 border-t px-6 py-8"
        style={{ borderColor: 'var(--line)' }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-[var(--accent-bright)]" />
            <span className="font-display text-sm font-extrabold text-[var(--ink-strong)]">
              FRAMESCALE PHOTO
            </span>
          </div>
          <span className="hud-label text-[var(--faint)]">
            ON-DEVICE WEBGPU · WEBGL2 · READY FOR REACT NATIVE
          </span>
        </div>
      </footer>
    </div>
  );
}
