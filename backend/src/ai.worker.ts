/// <reference lib="webworker" />

import * as ort from 'onnxruntime-web';
import {
  bicubicSharpenTile,
  blitTileRgba,
  computeTiles,
  DEFAULT_TILE_OVERLAP,
  downsampleHalfRgba,
  extractTileRgba,
  nchwFloat32ToRgba,
  nhwcFloat32ToRgba,
  nextSmallerTileSize,
  resizeRgbaBilinear,
  rgbaToNchwFloat32,
} from './tiling';
import {
  computeTargetDimensions,
  type ExecutionBackend,
  type WorkerEnhanceRequest,
  type WorkerInboundMessage,
  type WorkerOutboundMessage,
} from './types';

// Serve ONNX Runtime WASM/WebGPU JSEP binaries directly from public/ort/
// so both Vite dev and Vercel production work 100% offline with zero 404s.
if (typeof self !== 'undefined' && self.location?.origin) {
  ort.env.wasm.wasmPaths = `${self.location.origin}/ort/`;
} else {
  ort.env.wasm.wasmPaths = '/ort/';
}

let cachedSession: {
  modelId: string;
  session: ort.InferenceSession;
  backend: ExecutionBackend;
} | null = null;

const cancelledJobs = new Set<string>();

function post(msg: WorkerOutboundMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, transfer);
  } else {
    self.postMessage(msg);
  }
}

async function getOrCreateSession(
  modelId: string,
  modelBuffer: ArrayBuffer,
  forceWasm = false,
): Promise<{ session: ort.InferenceSession; backend: ExecutionBackend }> {
  if (
    cachedSession &&
    cachedSession.modelId === modelId &&
    (!forceWasm || cachedSession.backend === 'wasm')
  ) {
    return { session: cachedSession.session, backend: cachedSession.backend };
  }

  // Prefer WebGPU when available, fall back seamlessly to WASM SIMD
  const hasWebGpu = !forceWasm && typeof navigator !== 'undefined' && 'gpu' in navigator;
  if (hasWebGpu) {
    try {
      const session = await ort.InferenceSession.create(modelBuffer, {
        executionProviders: ['webgpu'],
        graphOptimizationLevel: 'all',
      });
      cachedSession = { modelId, session, backend: 'webgpu' };
      return { session, backend: 'webgpu' };
    } catch {
      // Fall through to WASM
    }
  }

  ort.env.wasm.simd = true;
  ort.env.wasm.numThreads =
    typeof SharedArrayBuffer !== 'undefined'
      ? Math.min(4, navigator.hardwareConcurrency || 4)
      : 1;

  const session = await ort.InferenceSession.create(modelBuffer, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  cachedSession = { modelId, session, backend: 'wasm' };
  return { session, backend: 'wasm' };
}

function isOomError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    msg.includes('out of memory') ||
    msg.includes('oom') ||
    msg.includes('allocation') ||
    msg.includes('buffer') ||
    msg.includes('device lost')
  );
}

async function runEnhanceJob(req: WorkerEnhanceRequest): Promise<void> {
  const startTime = performance.now();
  const { jobId, rgba, width, height, config, modelBuffer, modelMeta } = req;

  const emitProgress = (
    phase: WorkerOutboundMessage extends never ? never : 'initializing' | 'tiling' | 'upscaling' | 'assembling' | 'done',
    percent: number,
    currentTile: number,
    totalTiles: number,
    tileSize: number,
    backend: ExecutionBackend,
    message: string,
  ) => {
    const elapsedMs = Math.round(performance.now() - startTime);
    const etaMs =
      currentTile > 0 && currentTile < totalTiles
        ? Math.round((elapsedMs / currentTile) * (totalTiles - currentTile))
        : null;

    post({
      type: 'progress',
      jobId,
      progress: {
        phase,
        percent: Math.max(0, Math.min(100, Math.round(percent))),
        currentTile,
        totalTiles,
        tileSize,
        backend,
        elapsedMs,
        etaMs,
        message,
      },
    });
  };

  let session: ort.InferenceSession | null = null;
  let backend: ExecutionBackend = 'canvas-fallback';
  let usedFallbackEnhancer = true;

  if (modelBuffer && modelBuffer.byteLength > 1024) {
    emitProgress('initializing', 5, 0, 1, config.tileSize ?? modelMeta.defaultTileSize, 'wasm', 'Initializing ONNX runtime...');
    try {
      const created = await getOrCreateSession(config.modelId, modelBuffer);
      session = created.session;
      backend = created.backend;
      usedFallbackEnhancer = false;
    } catch (sessionErr) {
      console.warn('[FrameScale AI] ONNX session init failed, using local fallback:', sessionErr);
      session = null;
      backend = 'canvas-fallback';
      usedFallbackEnhancer = true;
    }
  }

  if (cancelledJobs.has(jobId)) {
    cancelledJobs.delete(jobId);
    post({ type: 'error', jobId, error: 'Cancelled by user', cancelled: true });
    return;
  }

  const targetDims = computeTargetDimensions(width, height, config.scale);
  const nativeScale = usedFallbackEnhancer
    ? Math.min(4, config.scale)
    : modelMeta.nativeScale;
  let tileSize = config.tileSize && config.tileSize > 0 ? config.tileSize : modelMeta.defaultTileSize;

  // Retry loop with automatic tile size halving on OOM
  while (true) {
    const tiles = computeTiles(width, height, tileSize, DEFAULT_TILE_OVERLAP);
    const outW = width * nativeScale;
    const outH = height * nativeScale;
    const outRgba = new Uint8ClampedArray(outW * outH * 4);

    emitProgress(
      'tiling',
      8,
      0,
      tiles.length,
      tileSize,
      backend,
      usedFallbackEnhancer
        ? `Processing ${tiles.length} tiles (local fallback — add .onnx model for full AI)...`
        : `Running ${modelMeta.name} on ${backend.toUpperCase()} (${tiles.length} tiles)...`,
    );

    let oomTriggered = false;

    for (let i = 0; i < tiles.length; i++) {
      if (cancelledJobs.has(jobId)) {
        cancelledJobs.delete(jobId);
        post({ type: 'error', jobId, error: 'Cancelled by user', cancelled: true });
        return;
      }

      const tile = tiles[i];
      const tileInput = extractTileRgba(rgba, width, tile);

      try {
        let upscaledTile: Uint8ClampedArray;

        if (session) {
          const nchw = rgbaToNchwFloat32(tileInput, tile.srcW, tile.srcH);
          const inputName = session.inputNames[0] ?? modelMeta.inputName;
          const outputName = session.outputNames[0] ?? modelMeta.outputName;
          const tensor = new ort.Tensor('float32', nchw, [1, 3, tile.srcH, tile.srcW]);
          const results = await session.run({ [inputName]: tensor });
          const outTensor = results[outputName] ?? results[Object.keys(results)[0]];
          const outData = (await outTensor.getData()) as Float32Array;
          const dims = outTensor.dims;
          const isNhwc = dims.length === 4 && dims[3] === 3 && dims[1] !== 3;
          upscaledTile = isNhwc
            ? nhwcFloat32ToRgba(outData, tile.srcW * nativeScale, tile.srcH * nativeScale)
            : nchwFloat32ToRgba(outData, tile.srcW * nativeScale, tile.srcH * nativeScale);
          tensor.dispose();
          outTensor.dispose();
        } else {
          upscaledTile = bicubicSharpenTile(tileInput, tile.srcW, tile.srcH, nativeScale);
        }

        blitTileRgba(outRgba, outW, upscaledTile, tile.srcW * nativeScale, tile, nativeScale);
      } catch (err) {
        // If WebGPU kernel fails (e.g. unsupported op or layout), seamlessly retry on WASM SIMD
        if (session && backend === 'webgpu' && modelBuffer) {
          console.warn('[FrameScale AI] WebGPU kernel error, switching to WASM SIMD:', err);
          const wasmSession = await getOrCreateSession(config.modelId, modelBuffer, true);
          session = wasmSession.session;
          backend = wasmSession.backend;
          oomTriggered = true;
          emitProgress(
            'tiling',
            8,
            0,
            tiles.length,
            tileSize,
            backend,
            'WebGPU kernel incompatible with model — retrying on WASM SIMD...',
          );
          break;
        }
        if (session && isOomError(err)) {
          const smaller = nextSmallerTileSize(tileSize);
          if (smaller !== null) {
            tileSize = smaller;
            oomTriggered = true;
            emitProgress(
              'tiling',
              8,
              0,
              tiles.length,
              tileSize,
              backend,
              `GPU memory tight — retrying with ${tileSize}px tiles...`,
            );
            break;
          }
        }
        throw err;
      }

      const pct = 10 + ((i + 1) / tiles.length) * 85;
      emitProgress(
        'upscaling',
        pct,
        i + 1,
        tiles.length,
        tileSize,
        backend,
        `Tile ${i + 1} / ${tiles.length}`,
      );
    }

    if (oomTriggered) continue;

    emitProgress('assembling', 97, tiles.length, tiles.length, tileSize, backend, 'Assembling final image...');

    // Scale output cleanly to target dimensions (handles x2 downsample, x6/x8, and 8K safe cap)
    let finalRgba: Uint8ClampedArray<ArrayBuffer> = outRgba;
    let finalW = outW;
    let finalH = outH;
    if (finalW === targetDims.width * 2 && finalH === targetDims.height * 2) {
      const halved = downsampleHalfRgba(outRgba, outW, outH);
      finalRgba = halved.rgba;
      finalW = halved.width;
      finalH = halved.height;
    } else if (finalW !== targetDims.width || finalH !== targetDims.height) {
      finalRgba = resizeRgbaBilinear(outRgba, outW, outH, targetDims.width, targetDims.height);
      finalW = targetDims.width;
      finalH = targetDims.height;
    }

    const durationMs = Math.round(performance.now() - startTime);
    emitProgress('done', 100, tiles.length, tiles.length, tileSize, backend, 'Enhancement complete');

    post(
      {
        type: 'complete',
        jobId,
        rgba: finalRgba,
        width: finalW,
        height: finalH,
        backend,
        durationMs,
        usedFallbackEnhancer,
        tileSizeUsed: tileSize,
      },
      [finalRgba.buffer],
    );
    return;
  }
}

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelledJobs.add(msg.jobId);
    return;
  }

  runEnhanceJob(msg).catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    post({ type: 'error', jobId: msg.jobId, error: message });
  });
};
