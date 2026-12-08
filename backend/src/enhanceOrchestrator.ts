import { getModelDescriptor, loadModelBuffer } from './modelManager';
import type {
  EnhanceConfig,
  EnhanceProgress,
  EnhanceResult,
  ImageAsset,
  WorkerOutboundMessage,
} from './types';

export interface RuntimeCapabilities {
  webgpu: boolean;
  webgl2: boolean;
  sharedArrayBuffer: boolean;
  cores: number;
  maxRecommendedInputEdge: number;
}

export function detectCapabilities(): RuntimeCapabilities {
  const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;

  let webgl2 = false;
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      webgl2 = Boolean(canvas.getContext('webgl2'));
    } catch {
      webgl2 = false;
    }
  }

  return {
    webgpu,
    webgl2,
    sharedArrayBuffer,
    cores,
    maxRecommendedInputEdge: webgpu ? 2560 : 1920,
  };
}

/**
 * Decode an uploaded File into a normalized ImageAsset (applying EXIF orientation).
 */
export async function decodeImageFile(file: File): Promise<ImageAsset> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const width = bitmap.width;
  const height = bitmap.height;
  bitmap.close();

  const url = URL.createObjectURL(file);
  return {
    blob: file,
    url,
    width,
    height,
    fileName: file.name,
    mimeType: file.type || 'image/png',
    sizeBytes: file.size,
  };
}

async function imageAssetToRgba(asset: ImageAsset): Promise<{
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}> {
  const bitmap = await createImageBitmap(asset.blob, { imageOrientation: 'from-image' });
  const width = bitmap.width;
  const height = bitmap.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not acquire 2D canvas context');
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const imageData = ctx.getImageData(0, 0, width, height);
  return { rgba: imageData.data, width, height };
}

async function rgbaToImageAsset(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  originalFileName: string,
  scale: number,
): Promise<ImageAsset> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for output encoding');
  }
  const imageData = new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer), width, height);
  ctx.putImageData(imageData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode enhanced image to PNG'));
    }, 'image/png');
  });

  const baseName = originalFileName.replace(/\.[^/.]+$/, '');
  const fileName = `${baseName}_enhanced_${scale}x.png`;
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    width,
    height,
    fileName,
    mimeType: 'image/png',
    sizeBytes: blob.size,
  };
}

let sharedWorker: Worker | null = null;

function getWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./ai.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return sharedWorker;
}

/**
 * Main entry point to run local on-device photo enhancement (0..100%).
 * Designed so React Native can replace only this function with an ncnn Native Module call.
 */
export async function enhancePhoto(
  asset: ImageAsset,
  config: EnhanceConfig,
  onProgress: (progress: EnhanceProgress) => void,
  signal?: AbortSignal,
): Promise<EnhanceResult> {
  const modelMeta = getModelDescriptor(config.modelId);
  const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  onProgress({
    phase: 'loading-model',
    percent: 1,
    currentTile: 0,
    totalTiles: 1,
    tileSize: config.tileSize ?? modelMeta.defaultTileSize,
    backend: 'wasm',
    elapsedMs: 0,
    etaMs: null,
    message: `Loading ${modelMeta.name}...`,
  });

  const modelBuffer = await loadModelBuffer(
    config.modelId,
    (dl) => {
      onProgress({
        phase: 'loading-model',
        percent: Math.max(1, Math.round(dl.percent * 0.06)),
        currentTile: 0,
        totalTiles: 1,
        tileSize: config.tileSize ?? modelMeta.defaultTileSize,
        backend: 'wasm',
        elapsedMs: 0,
        etaMs: null,
        message: `Downloading ${modelMeta.name} (${dl.percent}%)...`,
      });
    },
    signal,
  );

  if (signal?.aborted) {
    throw new DOMException('Enhancement cancelled', 'AbortError');
  }

  const { rgba, width, height } = await imageAssetToRgba(asset);
  const worker = getWorker();

  return new Promise<EnhanceResult>((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      worker.postMessage({ type: 'cancel', jobId });
      cleanup();
      reject(new DOMException('Enhancement cancelled', 'AbortError'));
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      reject(new Error(err.message || 'AI worker crashed'));
    };

    const onMessage = async (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (msg.jobId !== jobId) return;

      if (msg.type === 'progress') {
        onProgress(msg.progress);
        return;
      }

      if (msg.type === 'error') {
        cleanup();
        if (msg.cancelled) {
          reject(new DOMException('Enhancement cancelled', 'AbortError'));
        } else {
          reject(new Error(msg.error));
        }
        return;
      }

      if (msg.type === 'complete') {
        cleanup();
        try {
          const outAsset = await rgbaToImageAsset(
            msg.rgba,
            msg.width,
            msg.height,
            asset.fileName,
            config.scale,
          );
          resolve({
            asset: outAsset,
            backend: msg.backend,
            durationMs: msg.durationMs,
            usedFallbackEnhancer: msg.usedFallbackEnhancer,
            tileSizeUsed: msg.tileSizeUsed,
          });
        } catch (encErr) {
          reject(encErr);
        }
      }
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    signal?.addEventListener('abort', onAbort);

    const transfer: Transferable[] = [rgba.buffer];
    if (modelBuffer) {
      transfer.push(modelBuffer);
    }

    worker.postMessage(
      {
        type: 'enhance',
        jobId,
        rgba,
        width,
        height,
        config,
        modelBuffer,
        modelMeta,
      },
      transfer,
    );
  });
}
