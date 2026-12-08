/**
 * Shared engine contracts for Web (ONNX Runtime Web + WebGL2)
 * designed for 1-to-1 portability to React Native (ncnn + Skia).
 */

export type AppStage = 'dashboard' | 'processing' | 'compare' | 'editor';

export type EnhanceModelId = 'realesr-general-x4v3' | 'realesr-anime-x4v3';

export type EnhanceScale = 2 | 4 | 6 | 8;

/** Safe GPU texture limit across WebGL2 / mobile browsers */
export const MAX_SAFE_OUTPUT_EDGE = 8192;

export function computeTargetDimensions(
  width: number,
  height: number,
  scale: EnhanceScale,
): { width: number; height: number; capped: boolean } {
  const rawW = width * scale;
  const rawH = height * scale;
  const maxEdge = Math.max(rawW, rawH);
  if (maxEdge <= MAX_SAFE_OUTPUT_EDGE) {
    return { width: rawW, height: rawH, capped: false };
  }
  const ratio = MAX_SAFE_OUTPUT_EDGE / maxEdge;
  return {
    width: Math.max(1, Math.round(rawW * ratio)),
    height: Math.max(1, Math.round(rawH * ratio)),
    capped: true,
  };
}

export type ExecutionBackend = 'webgpu' | 'wasm' | 'canvas-fallback';

export type ProcessingPhase =
  | 'initializing'
  | 'loading-model'
  | 'tiling'
  | 'upscaling'
  | 'face-enhance'
  | 'assembling'
  | 'done';

export interface ModelDescriptor {
  id: EnhanceModelId;
  name: string;
  tagline: string;
  nativeScale: 4;
  approxSizeBytes: number;
  license: string;
  /** Primary static path served from public/models/ (Vercel static asset) */
  localUrl: string;
  /** Optional fallback CDN/mirror URL if not bundled locally */
  remoteUrl?: string;
  inputName: string;
  outputName: string;
  /** Recommended tile size on mid-range GPUs */
  defaultTileSize: number;
}

export interface EnhanceConfig {
  modelId: EnhanceModelId;
  scale: EnhanceScale;
  /** Enable subtle local clarity & contrast polish after upscale */
  autoPolish: boolean;
  /** Reserved for on-device face restoration stage (YuNet + GFPGAN) */
  faceEnhance: boolean;
  /** Override tile size (0 = automatic based on hardware / OOM recovery) */
  tileSize?: number;
}

export interface EnhanceProgress {
  phase: ProcessingPhase;
  /** Overall completion percentage 0..100 */
  percent: number;
  currentTile: number;
  totalTiles: number;
  tileSize: number;
  backend: ExecutionBackend;
  elapsedMs: number;
  etaMs: number | null;
  message: string;
}

export interface ImageAsset {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface EnhanceResult {
  asset: ImageAsset;
  backend: ExecutionBackend;
  durationMs: number;
  usedFallbackEnhancer: boolean;
  tileSizeUsed: number;
}

/**
 * Non-destructive VSCO-style color grading recipe.
 * Every adjustment maps directly to both WebGL2 GLSL and React Native Skia SkSL.
 */
export interface EditorRecipe {
  /** -100 to +100 (maps to -1.5 to +1.5 EV stops) */
  exposure: number;
  /** -100 to +100 */
  contrast: number;
  /** -100 to +100 */
  highlights: number;
  /** -100 to +100 */
  shadows: number;
  /** -100 (cool) to +100 (warm) */
  warmth: number;
  /** -100 (green) to +100 (magenta) */
  tint: number;
  /** -100 to +100 */
  saturation: number;
  /** -100 to +100 */
  vibrance: number;
  /** 0 to 100 (YCbCr skin-masked edge-preserving bilateral smoothing) */
  skinSmooth: number;
  /** 0 to 100 (unsharp mask / clarity) */
  sharpness: number;
  /** 0 to 100 */
  vignette: number;
  /** 0 to 100 (lifted blacks film fade) */
  fade: number;
  /** 0 to 100 (analog film grain) */
  grain: number;
  /** Selected film LUT preset ID, or null for none */
  lutId: string | null;
  /** 0 to 100 */
  lutIntensity: number;
}

export const DEFAULT_EDITOR_RECIPE: Readonly<EditorRecipe> = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  warmth: 0,
  tint: 0,
  saturation: 0,
  vibrance: 0,
  skinSmooth: 0,
  sharpness: 0,
  vignette: 0,
  fade: 0,
  grain: 0,
  lutId: null,
  lutIntensity: 80,
};

export type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ExportOptions {
  format: ExportFormat;
  /** 0.1 to 1.0 (ignored for PNG) */
  quality: number;
  fileName?: string;
}

// ---------------------------------------------------------------------------
// AI Web Worker protocol
// ---------------------------------------------------------------------------

export interface WorkerEnhanceRequest {
  type: 'enhance';
  jobId: string;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  config: EnhanceConfig;
  modelBuffer: ArrayBuffer | null;
  modelMeta: ModelDescriptor;
}

export interface WorkerCancelRequest {
  type: 'cancel';
  jobId: string;
}

export type WorkerInboundMessage = WorkerEnhanceRequest | WorkerCancelRequest;

export interface WorkerProgressMessage {
  type: 'progress';
  jobId: string;
  progress: EnhanceProgress;
}

export interface WorkerCompleteMessage {
  type: 'complete';
  jobId: string;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  backend: ExecutionBackend;
  durationMs: number;
  usedFallbackEnhancer: boolean;
  tileSizeUsed: number;
}

export interface WorkerErrorMessage {
  type: 'error';
  jobId: string;
  error: string;
  cancelled?: boolean;
}

export type WorkerOutboundMessage =
  | WorkerProgressMessage
  | WorkerCompleteMessage
  | WorkerErrorMessage;
