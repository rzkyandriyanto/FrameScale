/**
 * Procedural 3D LUT generator (17x17x17 cube packed as a 289x17 2D RGBA strip).
 * Works identically in WebGL2 GLSL and React Native Skia SkSL with zero external asset downloads.
 */

export const LUT_SIZE = 17;

export interface LutPreset {
  id: string;
  code: string;
  name: string;
  mood: string;
  swatchHex: string;
  transform: (r: number, g: number, b: number) => [number, number, number];
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const sCurve = (v: number, strength: number): number => {
  const c = v * v * (3 - 2 * v);
  return clamp01(v + (c - v) * strength);
};

const adjustSat = (
  r: number,
  g: number,
  b: number,
  sat: number,
): [number, number, number] => {
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [
    clamp01(luma + (r - luma) * sat),
    clamp01(luma + (g - luma) * sat),
    clamp01(luma + (b - luma) * sat),
  ];
};

export const LUT_PRESETS: readonly LutPreset[] = [
  {
    id: 'a4-analog',
    code: 'A4',
    name: 'Analog Warm',
    mood: 'Warm Kodak highlights, soft lifted shadows',
    swatchHex: '#d99b66',
    transform: (r, g, b) => [
      clamp01(sCurve(r, 0.22) * 1.04 + 0.02),
      clamp01(sCurve(g, 0.18) * 1.01 + 0.015),
      clamp01(sCurve(b, 0.15) * 0.92 + 0.035),
    ],
  },
  {
    id: 'a6-golden',
    code: 'A6',
    name: 'Golden Hour',
    mood: 'Sun-kissed amber glow & creamy highlights',
    swatchHex: '#f59e0b',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 1.12);
      return [
        clamp01(sCurve(sr, 0.2) * 1.08 + 0.03),
        clamp01(sCurve(sg, 0.18) * 1.02 + 0.015),
        clamp01(sCurve(sb, 0.15) * 0.84 + 0.02),
      ];
    },
  },
  {
    id: 'c1-vibrant',
    code: 'C1',
    name: 'Chromatic Pop',
    mood: 'Crisp Fuji-style vibrancy & clean whites',
    swatchHex: '#3b82f6',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 1.18);
      return [
        clamp01(sCurve(sr, 0.28) * 1.02),
        clamp01(sCurve(sg, 0.25) * 1.01),
        clamp01(sCurve(sb, 0.22) * 1.03),
      ];
    },
  },
  {
    id: 'c8-tokyo',
    code: 'C8',
    name: 'Tokyo Neon',
    mood: 'Electric cyan shadows & magenta night accents',
    swatchHex: '#ec4899',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 1.22);
      const luma = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb;
      return [
        clamp01(sCurve(sr, 0.34) * 1.04 + luma * 0.04),
        clamp01(sCurve(sg, 0.28) * 0.94 + (1 - luma) * 0.04),
        clamp01(sCurve(sb, 0.3) * 1.1 + (1 - luma) * 0.06),
      ];
    },
  },
  {
    id: 'e2-emerald',
    code: 'E2',
    name: 'Emerald Forest',
    mood: 'Deep organic greens & moody natural shadows',
    swatchHex: '#10b981',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 0.94);
      return [
        clamp01(sCurve(sr, 0.26) * 0.93 + 0.015),
        clamp01(sCurve(sg, 0.24) * 1.04 + 0.02),
        clamp01(sCurve(sb, 0.22) * 0.96 + 0.025),
      ];
    },
  },
  {
    id: 'f2-mellow',
    code: 'F2',
    name: 'Mellow Film',
    mood: 'Pastel retro wash with gentle lifted blacks',
    swatchHex: '#c4b5fd',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 0.85);
      return [
        clamp01(sr * 0.95 + 0.06),
        clamp01(sg * 0.94 + 0.055),
        clamp01(sb * 0.98 + 0.075),
      ];
    },
  },
  {
    id: 'g3-portrait',
    code: 'G3',
    name: 'Soft Portrait',
    mood: 'Flattering skin tones & gentle highlight roll-off',
    swatchHex: '#e8a598',
    transform: (r, g, b) => [
      clamp01(Math.pow(r, 0.94) * 1.03 + 0.015),
      clamp01(Math.pow(g, 0.96) * 1.0 + 0.01),
      clamp01(Math.pow(b, 0.98) * 0.96 + 0.02),
    ],
  },
  {
    id: 'hb2-cool',
    code: 'HB2',
    name: 'Hypebeast Cool',
    mood: 'Architectural slate blues & punchy contrast',
    swatchHex: '#60a5fa',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 0.88);
      return [
        clamp01(sCurve(sr, 0.32) * 0.95),
        clamp01(sCurve(sg, 0.3) * 0.99),
        clamp01(sCurve(sb, 0.28) * 1.07 + 0.02),
      ];
    },
  },
  {
    id: 'k3-portra',
    code: 'K3',
    name: 'Portra 400',
    mood: 'Timeless warm skin with subtle cool cyan shadows',
    swatchHex: '#eab308',
    transform: (r, g, b) => {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const [sr, sg, sb] = adjustSat(r, g, b, 1.06);
      return [
        clamp01(sCurve(sr, 0.16) * 1.03 + luma * 0.025 + 0.015),
        clamp01(sCurve(sg, 0.16) * 1.01 + 0.02),
        clamp01(sCurve(sb, 0.14) * 0.96 + (1 - luma) * 0.035),
      ];
    },
  },
  {
    id: 'm5-matte',
    code: 'M5',
    name: 'Moody Matte',
    mood: 'Desaturated earthy browns & vintage fade',
    swatchHex: '#8a7968',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 0.78);
      return [
        clamp01(sr * 0.94 + 0.055),
        clamp01(sg * 0.91 + 0.048),
        clamp01(sb * 0.85 + 0.05),
      ];
    },
  },
  {
    id: 'p5-polaroid',
    code: 'P5',
    name: 'Instant 600',
    mood: 'Cool magenta shadows & creamy instant film whites',
    swatchHex: '#a78bfa',
    transform: (r, g, b) => {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const [sr, sg, sb] = adjustSat(r, g, b, 0.92);
      return [
        clamp01(sCurve(sr, 0.2) * 0.99 + (1 - luma) * 0.05 + 0.02),
        clamp01(sCurve(sg, 0.2) * 0.96 + 0.035),
        clamp01(sCurve(sb, 0.18) * 1.02 + (1 - luma) * 0.06),
      ];
    },
  },
  {
    id: 's2-daylight',
    code: 'S2',
    name: 'Clean Daylight',
    mood: 'Bright airy editorial whites & crisp neutrals',
    swatchHex: '#e2e8f0',
    transform: (r, g, b) => {
      const [sr, sg, sb] = adjustSat(r, g, b, 1.04);
      return [
        clamp01(Math.pow(sr, 0.88) * 1.03),
        clamp01(Math.pow(sg, 0.88) * 1.03),
        clamp01(Math.pow(sb, 0.87) * 1.04),
      ];
    },
  },
  {
    id: 't1-cinematic',
    code: 'T1',
    name: 'Teal & Orange',
    mood: 'Cinema split-tone: teal shadows & warm skin highlights',
    swatchHex: '#14b8a6',
    transform: (r, g, b) => {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const shadow = 1 - luma;
      const [sr, sg, sb] = adjustSat(r, g, b, 1.12);
      return [
        clamp01(sCurve(sr, 0.3) + luma * 0.07 - shadow * 0.05),
        clamp01(sCurve(sg, 0.28) + shadow * 0.03),
        clamp01(sCurve(sb, 0.3) + shadow * 0.09 - luma * 0.06),
      ];
    },
  },
  {
    id: 'b1-mono',
    code: 'B1',
    name: 'Classic Mono',
    mood: 'High-contrast silver gelatin black & white',
    swatchHex: '#a1a1aa',
    transform: (r, g, b) => {
      const gray = sCurve(0.299 * r + 0.587 * g + 0.114 * b, 0.35);
      return [gray, gray, gray];
    },
  },
  {
    id: 'b5-noir',
    code: 'B5',
    name: 'Noir Fade',
    mood: 'Moody matte monochrome with soft lifted shadows',
    swatchHex: '#52525b',
    transform: (r, g, b) => {
      const gray = sCurve(0.25 * r + 0.62 * g + 0.13 * b, 0.28) * 0.88 + 0.075;
      return [clamp01(gray), clamp01(gray), clamp01(gray)];
    },
  },
];

export function getLutPreset(id: string | null): LutPreset | null {
  if (!id) return null;
  return LUT_PRESETS.find((p) => p.id === id) ?? null;
}

/**
 * Bake a LutPreset into a 2D strip (width = LUT_SIZE * LUT_SIZE, height = LUT_SIZE)
 * of RGBA Uint8Array pixels suitable for WebGL2 / Skia 2D texture upload.
 */
export function buildLutTextureData(preset: LutPreset | null): {
  data: Uint8Array;
  width: number;
  height: number;
} {
  const width = LUT_SIZE * LUT_SIZE;
  const height = LUT_SIZE;
  const data = new Uint8Array(width * height * 4);
  const denom = LUT_SIZE - 1;

  for (let bIdx = 0; bIdx < LUT_SIZE; bIdx++) {
    const b = bIdx / denom;
    for (let gIdx = 0; gIdx < LUT_SIZE; gIdx++) {
      const g = gIdx / denom;
      for (let rIdx = 0; rIdx < LUT_SIZE; rIdx++) {
        const r = rIdx / denom;
        const [or, og, ob] = preset ? preset.transform(r, g, b) : [r, g, b];
        const x = bIdx * LUT_SIZE + rIdx;
        const y = gIdx;
        const offset = (y * width + x) * 4;
        data[offset] = Math.round(clamp01(or) * 255);
        data[offset + 1] = Math.round(clamp01(og) * 255);
        data[offset + 2] = Math.round(clamp01(ob) * 255);
        data[offset + 3] = 255;
      }
    }
  }

  return { data, width, height };
}
