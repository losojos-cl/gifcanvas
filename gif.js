// gif.js
// GIF loading + frame composition. Uses gifuct-js from jsDelivr ESM.
// The resulting frames are fully composited canvases (transparency/disposal respected).

import { parseGIF, decompressFrames } from 'https://cdn.jsdelivr.net/npm/gifuct-js@2.1.2/+esm';

export async function loadGifFromFile(file) {
  const buffer = await file.arrayBuffer();
  return parseGifArrayBuffer(buffer, file.name);
}

export async function loadGifFromUrl(url, name) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo cargar el GIF: ${url}`);
  const buffer = await res.arrayBuffer();
  return parseGifArrayBuffer(buffer, name || url);
}

export async function parseGifArrayBuffer(arrayBuffer, name = 'gif') {
  const gif = parseGIF(arrayBuffer);
  const rawFrames = decompressFrames(gif, true);
  const width = gif.lsd?.width || rawFrames[0]?.dims?.width || 1;
  const height = gif.lsd?.height || rawFrames[0]?.dims?.height || 1;

  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: true });
  ctx.clearRect(0, 0, width, height);

  const frames = [];
  let previousDisposal = 0;
  let previousRect = null;
  let restoreSnapshot = null;

  for (const raw of rawFrames) {
    // Apply previous frame disposal before drawing current frame.
    if (previousDisposal === 2 && previousRect) {
      ctx.clearRect(previousRect.x, previousRect.y, previousRect.w, previousRect.h);
    } else if (previousDisposal === 3 && restoreSnapshot) {
      ctx.putImageData(restoreSnapshot, 0, 0);
    }

    const disposalType = raw.disposalType ?? 0;
    const rect = {
      x: raw.dims?.left ?? 0,
      y: raw.dims?.top ?? 0,
      w: raw.dims?.width ?? width,
      h: raw.dims?.height ?? height,
    };

    // Snapshot before drawing if current frame requests restore-to-previous.
    const snapshotBefore = disposalType === 3 ? ctx.getImageData(0, 0, width, height) : null;

    drawPatch(ctx, raw, rect);

    const full = ctx.getImageData(0, 0, width, height);
    const frameCanvas = makeCanvas(width, height);
    const frameCtx = frameCanvas.getContext('2d', { alpha: true });
    frameCtx.putImageData(full, 0, 0);

    frames.push({
      canvas: frameCanvas,
      delayMs: normalizeDelay(raw.delay),
      disposalType,
      rect,
    });

    previousDisposal = disposalType;
    previousRect = rect;
    restoreSnapshot = snapshotBefore;
  }

  if (frames.length === 0) {
    // Fallback single transparent frame.
    const blank = makeCanvas(width, height);
    frames.push({ canvas: blank, delayMs: 100, disposalType: 0, rect: { x: 0, y: 0, w: width, h: height } });
  }

  const durationMs = frames.reduce((sum, f) => sum + f.delayMs, 0) || 100;

  return {
    name,
    width,
    height,
    frames,
    durationMs,
    durationSeconds: durationMs / 1000,
  };
}

function drawPatch(ctx, raw, rect) {
  if (!raw.patch) return;
  const patchCanvas = makeCanvas(rect.w, rect.h);
  const patchCtx = patchCanvas.getContext('2d', { alpha: true });
  const imageData = new ImageData(new Uint8ClampedArray(raw.patch), rect.w, rect.h);
  patchCtx.putImageData(imageData, 0, 0);

  // drawImage composites alpha; putImageData would overwrite transparent pixels.
  ctx.drawImage(patchCanvas, rect.x, rect.y);
}

function normalizeDelay(delay) {
  // gifuct-js delay is in milliseconds; some GIFs use 0 -> use 100ms.
  const ms = Number(delay);
  if (!Number.isFinite(ms) || ms <= 0) return 100;
  return Math.max(20, ms);
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}
