import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function copyMatchingFiles(srcDir, dstDir, pattern) {
  if (!fs.existsSync(srcDir)) {
    console.warn(`[copy-wasm] Source directory not found, skipping: ${srcDir}`);
    return;
  }
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir)) {
    if (pattern && !pattern.test(entry)) continue;
    const src = path.join(srcDir, entry);
    const dst = path.join(dstDir, entry);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
}

// 1. Copy ONNX Runtime Web WASM/JSEP runtime files
const ortSrc = path.join(rootDir, 'backend', 'node_modules', 'onnxruntime-web', 'dist');
const ortDst = path.join(rootDir, 'frontend', 'public', 'ort');
copyMatchingFiles(ortSrc, ortDst, /^ort-wasm-simd-threaded.*\.(wasm|mjs)$/);

// 2. Copy MediaPipe Tasks Vision WASM runtime files
const mpSrc = path.join(rootDir, 'backend', 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const mpDst = path.join(rootDir, 'frontend', 'public', 'mediapipe', 'wasm');
copyMatchingFiles(mpSrc, mpDst);

console.log('[copy-wasm] Runtime WASM assets synced to frontend/public/.');
