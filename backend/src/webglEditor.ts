import { buildLutTextureData, getLutPreset, LUT_SIZE } from './lutPresets';
import type { EditorRecipe, ExportOptions } from './types';

const VERTEX_SHADER_SRC = `#version 300 es
in vec2 a_position;
in vec2 a_texCoord;
out vec2 v_texCoord;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_image;
uniform sampler2D u_lut;
uniform sampler2D u_faceMask;
uniform vec2 u_texelSize;
uniform float u_lutSize;
uniform float u_lutEnabled;
uniform float u_lutIntensity;
uniform float u_hasFaceMask;

uniform float u_exposure;
uniform float u_contrast;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_warmth;
uniform float u_tint;
uniform float u_saturation;
uniform float u_vibrance;
uniform float u_skinSmooth;
uniform float u_sharpness;
uniform float u_vignette;
uniform float u_fade;
uniform float u_grain;

in vec2 v_texCoord;
out vec4 outColor;

float getLuma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 sampleLut(vec3 color) {
  vec3 c = clamp(color, 0.0, 1.0);
  float maxIdx = u_lutSize - 1.0;
  float blueSlice = c.b * maxIdx;
  float slice0 = floor(blueSlice);
  float slice1 = min(maxIdx, slice0 + 1.0);
  float fracB = blueSlice - slice0;

  float totalWidth = u_lutSize * u_lutSize;
  float uOffset = (c.r * maxIdx + 0.5);
  float v = (c.g * maxIdx + 0.5) / u_lutSize;

  float u0 = (slice0 * u_lutSize + uOffset) / totalWidth;
  float u1 = (slice1 * u_lutSize + uOffset) / totalWidth;

  vec3 col0 = texture(u_lut, vec2(u0, v)).rgb;
  vec3 col1 = texture(u_lut, vec2(u1, v)).rgb;
  return mix(col0, col1, fracB);
}

// Soft YCbCr skin-tone mask (works across light, medium, and deep skin tones)
float computeSkinMask(vec3 rgb) {
  float cb = -0.168736 * rgb.r - 0.331264 * rgb.g + 0.500000 * rgb.b + 0.5;
  float cr =  0.500000 * rgb.r - 0.418688 * rgb.g - 0.081312 * rgb.b + 0.5;
  float y  =  0.299000 * rgb.r + 0.587000 * rgb.g + 0.114000 * rgb.b;

  float cbMask = smoothstep(0.28, 0.33, cb) * (1.0 - smoothstep(0.48, 0.53, cb));
  float crMask = smoothstep(0.50, 0.54, cr) * (1.0 - smoothstep(0.66, 0.72, cr));
  float yMask  = smoothstep(0.10, 0.20, y);
  return clamp(cbMask * crMask * yMask, 0.0, 1.0);
}

// 5x5 edge-preserving bilateral filter (protects eyes, eyebrows, hair & lips)
vec3 bilateralSkinSmooth(vec2 uv, vec3 center, float strength) {
  float stepScale = 1.25 + strength * 1.75;
  float invTwoSigmaSpace = 1.0 / (2.0 * 4.5);
  float sigmaColor = 0.075 + strength * 0.055;
  float invTwoSigmaColor = 1.0 / (2.0 * sigmaColor * sigmaColor);

  vec3 sum = vec3(0.0);
  float weightSum = 0.0;

  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      vec2 offset = vec2(float(dx), float(dy)) * u_texelSize * stepScale;
      vec3 sampleCol = texture(u_image, uv + offset).rgb;
      float dist2 = float(dx * dx + dy * dy);
      vec3 diff = sampleCol - center;
      float colorDist2 = dot(diff, diff);
      float w = exp(-dist2 * invTwoSigmaSpace - colorDist2 * invTwoSigmaColor);
      sum += sampleCol * w;
      weightSum += w;
    }
  }

  return sum / max(weightSum, 0.0001);
}

void main() {
  vec4 tex = texture(u_image, v_texCoord);
  vec3 col = tex.rgb;

  // 0. Skin Smoothing (MediaPipe 468-landmark Face Mask + bilateral filter, with YCbCr fallback)
  if (u_skinSmooth > 0.001) {
    float skinMask = u_hasFaceMask > 0.5
      ? texture(u_faceMask, v_texCoord).r
      : computeSkinMask(col);
    if (skinMask > 0.01) {
      vec3 smoothed = bilateralSkinSmooth(v_texCoord, col, u_skinSmooth);
      col = mix(col, smoothed, skinMask * u_skinSmooth * 0.88);
    }
  }

  // 1. Sharpness / Clarity (5-tap unsharp mask)
  if (u_sharpness > 0.001) {
    vec3 blur = (
      texture(u_image, v_texCoord + vec2(u_texelSize.x, 0.0)).rgb +
      texture(u_image, v_texCoord - vec2(u_texelSize.x, 0.0)).rgb +
      texture(u_image, v_texCoord + vec2(0.0, u_texelSize.y)).rgb +
      texture(u_image, v_texCoord - vec2(0.0, u_texelSize.y)).rgb
    ) * 0.25;
    col = col + (col - blur) * (u_sharpness * 1.15);
  }

  // 2. Exposure (EV stops)
  col *= exp2(u_exposure * 1.5);

  // 3. Highlights & Shadows recovery
  float luma = getLuma(clamp(col, 0.0, 1.0));
  float shadowMask = pow(1.0 - luma, 2.0);
  float highlightMask = pow(luma, 2.0);
  col += shadowMask * (u_shadows * 0.42);
  col += highlightMask * (u_highlights * 0.42);

  // 4. Contrast around mid-gray
  float contrastFactor = 1.0 + u_contrast * 0.65;
  col = (col - 0.5) * contrastFactor + 0.5;

  // 5. White Balance (Warmth & Tint)
  col.r += u_warmth * 0.12;
  col.b -= u_warmth * 0.12;
  col.g -= u_tint * 0.08;
  col.r += u_tint * 0.04;
  col.b += u_tint * 0.04;

  // 6. Vibrance (protects already-saturated colors & skin tones)
  col = clamp(col, 0.0, 1.0);
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float curSat = maxC - minC;
  float vibAmount = u_vibrance * (1.0 - curSat) * 0.75;
  float luma2 = getLuma(col);
  col = mix(vec3(luma2), col, 1.0 + vibAmount);

  // 7. Saturation
  float luma3 = getLuma(col);
  col = mix(vec3(luma3), col, 1.0 + u_saturation);

  // 8. 3D Film LUT Preset
  if (u_lutEnabled > 0.5) {
    vec3 lutCol = sampleLut(col);
    col = mix(col, lutCol, u_lutIntensity);
  }

  // 9. Film Fade (lifted blacks)
  if (u_fade > 0.001) {
    float lift = u_fade * 0.18;
    col = col * (1.0 - lift) + lift;
  }

  // 10. Vignette
  if (u_vignette > 0.001) {
    vec2 centered = v_texCoord * 2.0 - 1.0;
    float dist = dot(centered, centered);
    float vig = 1.0 - smoothstep(0.35, 1.85, dist) * (u_vignette * 0.75);
    col *= vig;
  }

  // 11. Analog Film Grain
  if (u_grain > 0.001) {
    float noise = (hash12(v_texCoord * 1000.0) - 0.5) * (u_grain * 0.14);
    col += vec3(noise);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), tex.a);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

export class WebGLEditorEngine {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private imageTexture: WebGLTexture;
  private lutTexture: WebGLTexture;
  private faceMaskTexture: WebGLTexture;
  private hasFaceMask = false;
  private currentLutId: string | null | undefined = undefined;
  private texWidth = 1;
  private texHeight = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
      antialias: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser');
    }
    this.gl = gl;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const program = gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL2 program');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program) || 'Program link failed';
      gl.deleteProgram(program);
      throw new Error(info);
    }
    this.program = program;

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create VAO');
    this.vao = vao;
    gl.bindVertexArray(vao);

    // Full-screen quad (positions + UV)
    const quad = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'a_position');
    const uvLoc = gl.getAttribLocation(program, 'a_texCoord');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

    this.imageTexture = this.createLinearTexture();
    this.lutTexture = this.createLinearTexture();
    this.faceMaskTexture = this.createLinearTexture();
    this.uploadLut(null);
    this.setFaceMask(null);
  }

  private createLinearTexture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create WebGL2 texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  private uploadLut(lutId: string | null): void {
    if (this.currentLutId === lutId) return;
    this.currentLutId = lutId;
    const preset = getLutPreset(lutId);
    const { data, width, height } = buildLutTextureData(preset);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.lutTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }

  public setFaceMask(maskCanvas: HTMLCanvasElement | null): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.faceMaskTexture);
    if (maskCanvas) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas);
      this.hasFaceMask = true;
    } else {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255]),
      );
      this.hasFaceMask = false;
    }
  }

  public setSource(source: HTMLImageElement | ImageBitmap | HTMLCanvasElement): void {
    const gl = this.gl;
    this.texWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    this.texHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
    this.canvas.width = this.texWidth;
    this.canvas.height = this.texHeight;

    gl.bindTexture(gl.TEXTURE_2D, this.imageTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  public render(recipe: EditorRecipe): void {
    const gl = this.gl;
    this.uploadLut(recipe.lutId);

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.imageTexture);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_image'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTexture);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_lut'), 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.faceMaskTexture);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_faceMask'), 2);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_hasFaceMask'), this.hasFaceMask ? 1 : 0);

    gl.uniform2f(
      gl.getUniformLocation(this.program, 'u_texelSize'),
      1 / Math.max(1, this.texWidth),
      1 / Math.max(1, this.texHeight),
    );
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_lutSize'), LUT_SIZE);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_lutEnabled'), recipe.lutId ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_lutIntensity'), recipe.lutIntensity / 100);

    gl.uniform1f(gl.getUniformLocation(this.program, 'u_exposure'), recipe.exposure / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_contrast'), recipe.contrast / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_highlights'), recipe.highlights / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_shadows'), recipe.shadows / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_warmth'), recipe.warmth / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_tint'), recipe.tint / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_saturation'), recipe.saturation / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_vibrance'), recipe.vibrance / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_skinSmooth'), recipe.skinSmooth / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_sharpness'), recipe.sharpness / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_vignette'), recipe.vignette / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_fade'), recipe.fade / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_grain'), recipe.grain / 100);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  public dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.imageTexture);
    gl.deleteTexture(this.lutTexture);
    gl.deleteTexture(this.faceMaskTexture);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}

/**
 * Render the non-destructive EditorRecipe onto the full-resolution enhanced image
 * and export to PNG / JPEG / WebP.
 */
export async function exportEditedImage(
  sourceBlob: Blob,
  recipe: EditorRecipe,
  options: ExportOptions,
  faceMaskCanvas?: HTMLCanvasElement | null,
): Promise<Blob> {
  const bitmap = await createImageBitmap(sourceBlob, { imageOrientation: 'from-image' });
  const offscreen = document.createElement('canvas');
  const engine = new WebGLEditorEngine(offscreen);
  try {
    engine.setSource(bitmap);
    engine.setFaceMask(faceMaskCanvas ?? null);
    engine.render(recipe);
    return await new Promise<Blob>((resolve, reject) => {
      offscreen.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to export edited image'));
        },
        options.format,
        options.format === 'image/png' ? undefined : options.quality,
      );
    });
  } finally {
    engine.dispose();
    bitmap.close();
  }
}
