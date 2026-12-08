import type { EnhanceModelId, ModelDescriptor } from './types';

const MODEL_CACHE_NAME = 'framescale-onnx-models-v1';

export const MODEL_REGISTRY: Record<EnhanceModelId, ModelDescriptor> = {
  'realesr-general-x4v3': {
    id: 'realesr-general-x4v3',
    name: 'Real-ESRGAN General v3',
    tagline: 'Photo & portrait upscale + denoise (fast, ~5 MB)',
    nativeScale: 4,
    approxSizeBytes: 5_000_000,
    license: 'BSD-3-Clause',
    localUrl: '/models/realesr-general-x4v3.onnx',
    inputName: 'input',
    outputName: 'output',
    defaultTileSize: 192,
  },
  'realesr-anime-x4v3': {
    id: 'realesr-anime-x4v3',
    name: 'Real-ESRGAN Anime v3',
    tagline: 'Illustration, anime & crisp line art (~5 MB)',
    nativeScale: 4,
    approxSizeBytes: 5_000_000,
    license: 'BSD-3-Clause',
    localUrl: '/models/realesr-anime-x4v3.onnx',
    inputName: 'input',
    outputName: 'output',
    defaultTileSize: 192,
  },
};

export interface ModelDownloadProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export function getModelDescriptor(modelId: EnhanceModelId): ModelDescriptor {
  return MODEL_REGISTRY[modelId];
}

export function listModels(): ModelDescriptor[] {
  return Object.values(MODEL_REGISTRY);
}

/**
 * Check whether a model binary is already stored in browser Cache API.
 */
export async function isModelCached(modelId: EnhanceModelId): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const meta = MODEL_REGISTRY[modelId];
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const match = await cache.match(meta.localUrl);
    return Boolean(match);
  } catch {
    return false;
  }
}

/**
 * Load an ONNX model binary from browser Cache API or fetch it once from static hosting.
 * Returns `null` if the model file is not present yet so the worker can fall back
 * gracefully to high-quality local sharpening/upscaling during development.
 */
export async function loadModelBuffer(
  modelId: EnhanceModelId,
  onProgress?: (progress: ModelDownloadProgress) => void,
  signal?: AbortSignal,
): Promise<ArrayBuffer | null> {
  const meta = MODEL_REGISTRY[modelId];

  // 1. Try persistent Cache API first (offline-ready)
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(meta.localUrl);
      if (cached) {
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 1024) {
          onProgress?.({
            loadedBytes: buf.byteLength,
            totalBytes: buf.byteLength,
            percent: 100,
          });
          return buf;
        }
      }
    } catch {
      // Cache API unavailable (e.g. private mode); continue to network fetch
    }
  }

  // 2. Fetch from local static hosting (/models/*.onnx) or optional remote mirror
  const candidates = [meta.localUrl, ...(meta.remoteUrl ? [meta.remoteUrl] : [])];

  for (const url of candidates) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) continue;

      const contentType = response.headers.get('content-type') ?? '';
      // Vite SPA fallback returns text/html if file doesn't exist in public/models/
      if (contentType.includes('text/html')) continue;

      const totalHeader = Number(response.headers.get('content-length') ?? '0');
      const totalBytes = totalHeader > 0 ? totalHeader : meta.approxSizeBytes;

      let buffer: ArrayBuffer;
      if (response.body) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let loadedBytes = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            loadedBytes += value.byteLength;
            onProgress?.({
              loadedBytes,
              totalBytes: Math.max(totalBytes, loadedBytes),
              percent: Math.min(99, Math.round((loadedBytes / Math.max(totalBytes, loadedBytes)) * 100)),
            });
          }
        }

        const merged = new Uint8Array(loadedBytes);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        buffer = merged.buffer;
      } else {
        buffer = await response.arrayBuffer();
      }

      if (buffer.byteLength <= 1024) continue;

      onProgress?.({
        loadedBytes: buffer.byteLength,
        totalBytes: buffer.byteLength,
        percent: 100,
      });

      // Persist in Cache API for instant offline reuse
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(MODEL_CACHE_NAME);
          await cache.put(
            meta.localUrl,
            new Response(buffer.slice(0), {
              headers: { 'content-type': 'application/octet-stream' },
            }),
          );
        } catch {
          // Ignore quota errors
        }
      }

      return buffer;
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  return null;
}

export async function clearModelCache(modelId?: EnhanceModelId): Promise<void> {
  if (typeof caches === 'undefined') return;
  if (!modelId) {
    await caches.delete(MODEL_CACHE_NAME);
    return;
  }
  const cache = await caches.open(MODEL_CACHE_NAME);
  await cache.delete(MODEL_REGISTRY[modelId].localUrl);
}
