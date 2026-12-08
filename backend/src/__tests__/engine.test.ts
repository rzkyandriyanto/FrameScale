import { describe, expect, it, beforeEach } from 'vitest';
import {
  bicubicSharpenTile,
  blitTileRgba,
  computeTiles,
  downsampleHalfRgba,
  extractTileRgba,
  nchwFloat32ToRgba,
  nextSmallerTileSize,
  rgbaToNchwFloat32,
} from '../tiling';
import { buildLutTextureData, LUT_PRESETS, LUT_SIZE } from '../lutPresets';
import { computeAutoEnhanceRecipe } from '../autoEnhance';
import { DEFAULT_EDITOR_RECIPE, type ImageAsset } from '../types';
import { sessionStore } from '../store/sessionStore';

describe('tiling & pixel conversion', () => {
  it('covers the entire image without gaps or out-of-bounds reads', () => {
    const width = 500;
    const height = 370;
    const tiles = computeTiles(width, height, 192, 16);

    expect(tiles.length).toBeGreaterThan(1);

    // Every pixel in the output must be written exactly once by the valid crop
    const visited = new Uint8Array(width * height);
    for (const t of tiles) {
      expect(t.srcX).toBeGreaterThanOrEqual(0);
      expect(t.srcY).toBeGreaterThanOrEqual(0);
      expect(t.srcX + t.srcW).toBeLessThanOrEqual(width);
      expect(t.srcY + t.srcH).toBeLessThanOrEqual(height);

      for (let y = 0; y < t.cropH; y++) {
        for (let x = 0; x < t.cropW; x++) {
          visited[(t.dstY + y) * width + (t.dstX + x)]++;
        }
      }
    }

    for (let i = 0; i < visited.length; i++) {
      expect(visited[i]).toBe(1);
    }
  });

  it('round-trips RGBA -> NCHW Float32 -> RGBA losslessly', () => {
    const src = new Uint8ClampedArray([
      12, 34, 56, 255,
      200, 100, 50, 255,
      0, 255, 128, 255,
      255, 0, 1, 255,
    ]);
    const nchw = rgbaToNchwFloat32(src, 2, 2);
    expect(nchw.length).toBe(3 * 4);
    const back = nchwFloat32ToRgba(nchw, 2, 2);
    expect(Array.from(back)).toEqual(Array.from(src));
  });

  it('extracts, upscales, and blits tiles into a clean 2x image', () => {
    const w = 80;
    const h = 64;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      src[i * 4] = 80;
      src[i * 4 + 1] = 140;
      src[i * 4 + 2] = 200;
      src[i * 4 + 3] = 255;
    }

    const scale = 2;
    const tiles = computeTiles(w, h, 64, 8);
    const dst = new Uint8ClampedArray(w * scale * h * scale * 4);

    for (const tile of tiles) {
      const tileIn = extractTileRgba(src, w, tile);
      const tileOut = bicubicSharpenTile(tileIn, tile.srcW, tile.srcH, scale);
      blitTileRgba(dst, w * scale, tileOut, tile.srcW * scale, tile, scale);
    }

    // Uniform input should produce uniform output with no seams
    for (let i = 0; i < w * scale * h * scale; i++) {
      expect(dst[i * 4]).toBe(80);
      expect(dst[i * 4 + 1]).toBe(140);
      expect(dst[i * 4 + 2]).toBe(200);
      expect(dst[i * 4 + 3]).toBe(255);
    }
  });

  it('steps down tile size safely for OOM recovery', () => {
    expect(nextSmallerTileSize(256)).toBe(128);
    expect(nextSmallerTileSize(128)).toBe(64);
    expect(nextSmallerTileSize(64)).toBeNull();
  });

  it('downsamples 4x output cleanly to 2x', () => {
    const src = new Uint8ClampedArray(4 * 4 * 4).fill(120);
    const { rgba, width, height } = downsampleHalfRgba(src, 4, 4);
    expect(width).toBe(2);
    expect(height).toBe(2);
    expect(rgba[0]).toBe(120);
  });
});

describe('LUT presets & auto-enhance', () => {
  it('generates valid 289x17 3D LUT texture strips for all presets', () => {
    for (const preset of LUT_PRESETS) {
      const { data, width, height } = buildLutTextureData(preset);
      expect(width).toBe(LUT_SIZE * LUT_SIZE);
      expect(height).toBe(LUT_SIZE);
      expect(data.length).toBe(width * height * 4);
      expect(data[3]).toBe(255);
    }
  });

  it('computes positive exposure & contrast boost for dark flat images', () => {
    const dark = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < 64 * 64; i++) {
      dark[i * 4] = 45;
      dark[i * 4 + 1] = 48;
      dark[i * 4 + 2] = 50;
      dark[i * 4 + 3] = 255;
    }
    const recipe = computeAutoEnhanceRecipe(dark, 64, 64);
    expect(recipe.exposure).toBeGreaterThan(0);
    expect(recipe.contrast).toBeGreaterThan(0);
    expect(recipe.sharpness).toBeGreaterThan(0);
  });
});

describe('sessionStore workflow & undo/redo', () => {
  beforeEach(() => {
    sessionStore.getState().returnToDashboard();
  });

  it('transitions cleanly across dashboard -> processing -> compare -> editor -> dashboard', () => {
    const fakeAsset: ImageAsset = {
      blob: new Blob(['x'], { type: 'image/png' }),
      url: 'blob:test-orig',
      width: 800,
      height: 600,
      fileName: 'sample.png',
      mimeType: 'image/png',
      sizeBytes: 1024,
    };

    const store = sessionStore.getState();
    store.setOriginal(fakeAsset);
    expect(sessionStore.getState().original?.fileName).toBe('sample.png');

    store.startProcessing();
    expect(sessionStore.getState().stage).toBe('processing');

    store.completeProcessing({
      asset: { ...fakeAsset, url: 'blob:test-enh', width: 1600, height: 1200 },
      backend: 'webgpu',
      durationMs: 420,
      usedFallbackEnhancer: false,
      tileSizeUsed: 192,
    });
    expect(sessionStore.getState().stage).toBe('compare');
    expect(sessionStore.getState().enhanced?.width).toBe(1600);

    store.goToStage('editor');
    expect(sessionStore.getState().stage).toBe('editor');

    store.updateRecipe({ saturation: 35, contrast: 20 }, true);
    expect(sessionStore.getState().recipe.saturation).toBe(35);

    store.undoRecipe();
    expect(sessionStore.getState().recipe).toEqual(DEFAULT_EDITOR_RECIPE);

    store.redoRecipe();
    expect(sessionStore.getState().recipe.saturation).toBe(35);

    store.returnToDashboard();
    expect(sessionStore.getState().stage).toBe('dashboard');
    expect(sessionStore.getState().original).toBeNull();
    expect(sessionStore.getState().enhanced).toBeNull();
  });
});
