import type { EditorRecipe } from './types';

/**
 * Computes a tasteful "HD Pop" Auto-Enhance recipe from sampled RGBA pixels.
 * Analyzes luminance dynamic range, mean brightness, and average saturation
 * without ever blowing out highlights or oversaturating skin tones.
 */
export function computeAutoEnhanceRecipe(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Partial<EditorRecipe> {
  const totalPixels = width * height;
  if (totalPixels === 0) return {};

  // Stride-sample up to ~16k pixels for sub-millisecond analysis
  const stride = Math.max(1, Math.floor(totalPixels / 16_384));
  const hist = new Uint32Array(256);
  let samples = 0;
  let lumaSum = 0;
  let satSum = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];

    const luma = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    hist[luma]++;
    lumaSum += luma;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    satSum += maxC > 0 ? (maxC - minC) / maxC : 0;
    samples++;
  }

  if (samples === 0) return {};

  // Find 5th and 95th percentile luminance
  const lowTarget = samples * 0.05;
  const highTarget = samples * 0.95;
  let acc = 0;
  let p05 = 0;
  let p95 = 255;

  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= lowTarget) {
      p05 = v;
      break;
    }
  }
  acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= highTarget) {
      p95 = v;
      break;
    }
  }

  const meanLuma = lumaSum / samples; // 0..255
  const meanSat = satSum / samples; // 0..1
  const dynamicRange = p95 - p05; // 0..255

  const clamp = (val: number, min: number, max: number) =>
    Math.round(Math.max(min, Math.min(max, val)));

  // Gentle exposure correction toward balanced midtones (~122)
  const exposure = clamp(((122 - meanLuma) / 128) * 32, -22, 26);

  // Boost contrast if image looks flat/washed out (narrow dynamic range)
  const contrast = dynamicRange < 175 ? clamp(((195 - dynamicRange) / 120) * 28, 6, 26) : 8;

  // Lift dark shadows slightly, recover bright highlights gently
  const shadows = p05 < 24 ? clamp(((28 - p05) / 28) * 24, 6, 24) : 8;
  const highlights = p95 > 235 ? clamp(-((p95 - 230) / 25) * 20, -20, -4) : -4;

  // Vibrance boost for dull photos, restrained for already saturated photos
  const vibrance = meanSat < 0.35 ? clamp(((0.42 - meanSat) / 0.35) * 26, 8, 24) : 6;

  return {
    exposure,
    contrast,
    shadows,
    highlights,
    vibrance,
    sharpness: 18,
  };
}
