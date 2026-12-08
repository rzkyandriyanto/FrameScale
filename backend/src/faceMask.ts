import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

// Standard MediaPipe 468-point Face Mesh ordered polygon contours
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
];

const LEFT_EYE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const RIGHT_EYE = [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382];
const LEFT_EYEBROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_EYEBROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const OUTER_LIPS = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];

const FEATURE_CUTOUTS = [LEFT_EYE, RIGHT_EYE, LEFT_EYEBROW, RIGHT_EYEBROW, OUTER_LIPS];

export interface FaceMaskResult {
  /** Feathered grayscale mask canvas (white = facial skin, black = eyes/lips/background) */
  maskCanvas: HTMLCanvasElement;
  faceCount: number;
  durationMs: number;
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/models/face_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'IMAGE',
          numFaces: 5,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
      } catch {
        // Fallback to CPU delegate if WebGL delegate is unavailable
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/models/face_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numFaces: 5,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
      }
    })();
  }
  return landmarkerPromise;
}

function tracePolygon(
  ctx: CanvasRenderingContext2D,
  landmarks: { x: number; y: number }[],
  indices: number[],
  width: number,
  height: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < indices.length; i++) {
    const pt = landmarks[indices[i]];
    if (!pt) continue;
    const x = pt.x * width;
    const y = pt.y * height;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Detect up to 5 faces with MediaPipe 468-point Face Landmarker and render a
 * soft-feathered facial skin mask canvas (excluding eyes, eyebrows, and lips).
 */
export async function detectFaceSkinMask(
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap,
): Promise<FaceMaskResult | null> {
  const start = performance.now();
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (srcW === 0 || srcH === 0) return null;

  const landmarker = await getFaceLandmarker();
  const result = landmarker.detect(source);
  const faces = result.faceLandmarks;

  if (!faces || faces.length === 0) {
    return null;
  }

  // Render mask at a compact resolution (max 512px) — WebGL linear filtering upscales it smoothly
  const scale = Math.min(1, 512 / Math.max(srcW, srcH));
  const mw = Math.max(32, Math.round(srcW * scale));
  const mh = Math.max(32, Math.round(srcH * scale));

  // Step 1: Draw crisp binary face-skin polygon with feature cutouts
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = mw;
  rawCanvas.height = mh;
  const rawCtx = rawCanvas.getContext('2d');
  if (!rawCtx) return null;

  rawCtx.fillStyle = '#000000';
  rawCtx.fillRect(0, 0, mw, mh);

  for (const landmarks of faces) {
    // Fill face oval in white
    rawCtx.fillStyle = '#ffffff';
    tracePolygon(rawCtx, landmarks, FACE_OVAL, mw, mh);
    rawCtx.fill();

    // Cut out eyes, eyebrows, and lips in black (+ subtle margin stroke for eyelashes/lip edges)
    rawCtx.fillStyle = '#000000';
    rawCtx.strokeStyle = '#000000';
    rawCtx.lineWidth = Math.max(2, Math.round(Math.min(mw, mh) * 0.012));
    rawCtx.lineJoin = 'round';
    for (const cutout of FEATURE_CUTOUTS) {
      tracePolygon(rawCtx, landmarks, cutout, mw, mh);
      rawCtx.fill();
      rawCtx.stroke();
    }
  }

  // Step 2: Feather mask edges smoothly so transitions at jawline/hairline are invisible
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = mw;
  maskCanvas.height = mh;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return null;

  const featherPx = Math.max(3, Math.round(Math.min(mw, mh) * 0.018));
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, mw, mh);
  maskCtx.filter = `blur(${featherPx}px)`;
  maskCtx.drawImage(rawCanvas, 0, 0);
  maskCtx.filter = 'none';

  return {
    maskCanvas,
    faceCount: faces.length,
    durationMs: Math.round(performance.now() - start),
  };
}
