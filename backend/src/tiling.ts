/**
 * Tile Controller & pixel/tensor conversion utilities.
 * Mirrors the OOM-safe tiling design from crates/fs-engine/src/tiling.rs
 * so large mobile/desktop photos never exceed GPU texture or RAM limits.
 */

export interface TileSpec {
  index: number;
  /** Padded source region to feed into the neural network */
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
  /** Valid (non-overlapping) inner region relative to the padded tile */
  cropLeft: number;
  cropTop: number;
  cropW: number;
  cropH: number;
  /** Destination coordinates in the unscaled source space */
  dstX: number;
  dstY: number;
}

export const MIN_TILE_SIZE = 64;
export const DEFAULT_TILE_OVERLAP = 16;

/**
 * Step down tile size on GPU Out-of-Memory recovery.
 */
export function nextSmallerTileSize(current: number): number | null {
  if (current <= MIN_TILE_SIZE) return null;
  const halved = Math.max(MIN_TILE_SIZE, Math.floor(current / 2 / 16) * 16);
  return halved < current ? halved : MIN_TILE_SIZE;
}

/**
 * Partition an image (width x height) into overlapping tiles.
 * Each tile includes `overlap` pixels of context on interior edges so
 * convolution receptive fields don't produce visible seams when stitched.
 */
export function computeTiles(
  width: number,
  height: number,
  tileSize: number,
  overlap: number = DEFAULT_TILE_OVERLAP,
): TileSpec[] {
  const safeTile = Math.max(MIN_TILE_SIZE, tileSize);
  const safeOverlap = Math.min(overlap, Math.floor(safeTile / 4));
  const tiles: TileSpec[] = [];
  let index = 0;

  for (let dstY = 0; dstY < height; dstY += safeTile) {
    const cropH = Math.min(safeTile, height - dstY);
    const srcY = Math.max(0, dstY - safeOverlap);
    const srcBottom = Math.min(height, dstY + cropH + safeOverlap);
    const srcH = srcBottom - srcY;
    const cropTop = dstY - srcY;

    for (let dstX = 0; dstX < width; dstX += safeTile) {
      const cropW = Math.min(safeTile, width - dstX);
      const srcX = Math.max(0, dstX - safeOverlap);
      const srcRight = Math.min(width, dstX + cropW + safeOverlap);
      const srcW = srcRight - srcX;
      const cropLeft = dstX - srcX;

      tiles.push({
        index: index++,
        srcX,
        srcY,
        srcW,
        srcH,
        cropLeft,
        cropTop,
        cropW,
        cropH,
        dstX,
        dstY,
      });
    }
  }

  return tiles;
}

/**
 * Extract a padded tile's RGBA pixels from the source image buffer.
 */
export function extractTileRgba(
  src: Uint8ClampedArray,
  srcWidth: number,
  tile: TileSpec,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(tile.srcW * tile.srcH * 4);
  for (let y = 0; y < tile.srcH; y++) {
    const srcOffset = ((tile.srcY + y) * srcWidth + tile.srcX) * 4;
    const dstOffset = y * tile.srcW * 4;
    out.set(src.subarray(srcOffset, srcOffset + tile.srcW * 4), dstOffset);
  }
  return out;
}

/**
 * Convert RGBA (0..255) to NCHW planar RGB Float32Array [1, 3, H, W] normalized to 0..1.
 */
export function rgbaToNchwFloat32(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const planeSize = width * height;
  const out = new Float32Array(3 * planeSize);
  const inv255 = 1 / 255;

  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    out[i] = rgba[p] * inv255;
    out[planeSize + i] = rgba[p + 1] * inv255;
    out[2 * planeSize + i] = rgba[p + 2] * inv255;
  }

  return out;
}

/**
 * Convert NCHW planar RGB Float32Array (0..1) back to clamped RGBA Uint8ClampedArray (0..255).
 */
export function nchwFloat32ToRgba(
  nchw: Float32Array,
  width: number,
  height: number,
): Uint8ClampedArray {
  const planeSize = width * height;
  const out = new Uint8ClampedArray(planeSize * 4);

  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const r = nchw[i];
    const g = nchw[planeSize + i];
    const b = nchw[2 * planeSize + i];
    out[p] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
    out[p + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
    out[p + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
    out[p + 3] = 255;
  }

  return out;
}

/**
 * Convert NHWC interleaved RGB Float32Array (0..1) back to clamped RGBA Uint8ClampedArray (0..255).
 */
export function nhwcFloat32ToRgba(
  nhwc: Float32Array,
  width: number,
  height: number,
): Uint8ClampedArray {
  const pixelCount = width * height;
  const out = new Uint8ClampedArray(pixelCount * 4);

  for (let i = 0; i < pixelCount; i++) {
    const s = i * 3;
    const p = i * 4;
    const r = nhwc[s];
    const g = nhwc[s + 1];
    const b = nhwc[s + 2];
    out[p] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
    out[p + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
    out[p + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
    out[p + 3] = 255;
  }

  return out;
}

/**
 * Copy the valid (seam-free) inner crop of an upscaled tile into the final output RGBA image.
 */
export function blitTileRgba(
  dst: Uint8ClampedArray,
  dstFullWidth: number,
  tileRgba: Uint8ClampedArray,
  tileScaledWidth: number,
  tile: TileSpec,
  scale: number,
): void {
  const cropLeft = tile.cropLeft * scale;
  const cropTop = tile.cropTop * scale;
  const cropW = tile.cropW * scale;
  const cropH = tile.cropH * scale;
  const dstX = tile.dstX * scale;
  const dstY = tile.dstY * scale;

  for (let y = 0; y < cropH; y++) {
    const srcOffset = ((cropTop + y) * tileScaledWidth + cropLeft) * 4;
    const dstOffset = ((dstY + y) * dstFullWidth + dstX) * 4;
    dst.set(tileRgba.subarray(srcOffset, srcOffset + cropW * 4), dstOffset);
  }
}

/**
 * Crisp 2x2 area downsample (used when a native x4 model produces a x2 output).
 */
export function downsampleHalfRgba(
  src: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
): { rgba: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const width = Math.floor(srcWidth / 2);
  const height = Math.floor(srcHeight / 2);
  const out = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const sy = y * 2;
    for (let x = 0; x < width; x++) {
      const sx = x * 2;
      const i00 = (sy * srcWidth + sx) * 4;
      const i10 = i00 + 4;
      const i01 = ((sy + 1) * srcWidth + sx) * 4;
      const i11 = i01 + 4;
      const o = (y * width + x) * 4;

      out[o] = (src[i00] + src[i10] + src[i01] + src[i11] + 2) >> 2;
      out[o + 1] = (src[i00 + 1] + src[i10 + 1] + src[i01 + 1] + src[i11 + 1] + 2) >> 2;
      out[o + 2] = (src[i00 + 2] + src[i10 + 2] + src[i01 + 2] + src[i11 + 2] + 2) >> 2;
      out[o + 3] = (src[i00 + 3] + src[i10 + 3] + src[i01 + 3] + src[i11 + 3] + 2) >> 2;
    }
  }

  return { rgba: out, width, height };
}

/**
 * Smooth bilinear resize for arbitrary target dimensions (used for x6/x8 scaling and safe 8K capping).
 */
export function resizeRgbaBilinear(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8ClampedArray<ArrayBuffer> {
  if (srcW === dstW && srcH === dstH) {
    return new Uint8ClampedArray(src);
  }
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    const fy = (y + 0.5) * scaleY - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(fy)));
    const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
    const wy = Math.max(0, Math.min(1, fy - y0));
    const invWy = 1 - wy;
    const row0 = y0 * srcW;
    const row1 = y1 * srcW;

    for (let x = 0; x < dstW; x++) {
      const fx = (x + 0.5) * scaleX - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(fx)));
      const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
      const wx = Math.max(0, Math.min(1, fx - x0));
      const invWx = 1 - wx;

      const i00 = (row0 + x0) * 4;
      const i10 = (row0 + x1) * 4;
      const i01 = (row1 + x0) * 4;
      const i11 = (row1 + x1) * 4;
      const o = (y * dstW + x) * 4;

      const w00 = invWx * invWy;
      const w10 = wx * invWy;
      const w01 = invWx * wy;
      const w11 = wx * wy;

      out[o] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
      out[o + 1] = Math.round(
        src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11,
      );
      out[o + 2] = Math.round(
        src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11,
      );
      out[o + 3] = Math.round(
        src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11,
      );
    }
  }

  return out;
}

/**
 * Catmull-Rom bicubic upscale + subtle unsharp mask on a single tile.
 * Used as a deterministic fallback when an .onnx model binary is not yet placed in public/models/.
 */
export function bicubicSharpenTile(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  scale: number,
): Uint8ClampedArray {
  const dstW = srcW * scale;
  const dstH = srcH * scale;
  const upscaled = new Uint8ClampedArray(dstW * dstH * 4);

  const cubicWeight = (t: number): number => {
    const a = -0.5;
    const x = Math.abs(t);
    if (x <= 1) return (a + 2) * x * x * x - (a + 3) * x * x + 1;
    if (x < 2) return a * x * x * x - 5 * a * x * x + 8 * a * x - 4 * a;
    return 0;
  };

  for (let y = 0; y < dstH; y++) {
    const fy = (y + 0.5) / scale - 0.5;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const wy0 = cubicWeight(ty + 1);
    const wy1 = cubicWeight(ty);
    const wy2 = cubicWeight(ty - 1);
    const wy3 = cubicWeight(ty - 2);
    const ys = [
      Math.max(0, Math.min(srcH - 1, iy - 1)),
      Math.max(0, Math.min(srcH - 1, iy)),
      Math.max(0, Math.min(srcH - 1, iy + 1)),
      Math.max(0, Math.min(srcH - 1, iy + 2)),
    ];
    const wys = [wy0, wy1, wy2, wy3];

    for (let x = 0; x < dstW; x++) {
      const fx = (x + 0.5) / scale - 0.5;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const wxs = [
        cubicWeight(tx + 1),
        cubicWeight(tx),
        cubicWeight(tx - 1),
        cubicWeight(tx - 2),
      ];
      const xs = [
        Math.max(0, Math.min(srcW - 1, ix - 1)),
        Math.max(0, Math.min(srcW - 1, ix)),
        Math.max(0, Math.min(srcW - 1, ix + 1)),
        Math.max(0, Math.min(srcW - 1, ix + 2)),
      ];

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let j = 0; j < 4; j++) {
        const wy = wys[j];
        const row = ys[j] * srcW;
        for (let i = 0; i < 4; i++) {
          const w = wy * wxs[i];
          const p = (row + xs[i]) * 4;
          r += src[p] * w;
          g += src[p + 1] * w;
          b += src[p + 2] * w;
          a += src[p + 3] * w;
        }
      }

      const o = (y * dstW + x) * 4;
      upscaled[o] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
      upscaled[o + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
      upscaled[o + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
      upscaled[o + 3] = a < 0 ? 0 : a > 255 ? 255 : Math.round(a);
    }
  }

  // Subtle 3x3 unsharp mask for crisp edges in fallback mode
  const sharpened = new Uint8ClampedArray(upscaled.length);
  const amount = 0.35;
  for (let y = 0; y < dstH; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < dstH - 1 ? y + 1 : dstH - 1;
    for (let x = 0; x < dstW; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < dstW - 1 ? x + 1 : dstW - 1;
      const c = (y * dstW + x) * 4;
      const l = (y * dstW + xm) * 4;
      const r = (y * dstW + xp) * 4;
      const t = (ym * dstW + x) * 4;
      const b = (yp * dstW + x) * 4;

      for (let ch = 0; ch < 3; ch++) {
        const blur = (upscaled[l + ch] + upscaled[r + ch] + upscaled[t + ch] + upscaled[b + ch]) * 0.25;
        const val = upscaled[c + ch] + (upscaled[c + ch] - blur) * amount;
        sharpened[c + ch] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
      sharpened[c + 3] = upscaled[c + 3];
    }
  }

  return sharpened;
}
