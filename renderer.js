// renderer.js
// Deterministic canvas renderer. Used identically for preview and MP4 export.

export function renderFrame(scene, timeSeconds, canvas) {
  const width = scene.width || 1080;
  const height = scene.height || 1440;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { alpha: true });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const t = Math.max(0, timeSeconds);
  const sceneOpacity = sceneFadeOpacity(scene, t);

  ctx.fillStyle = scene.backgroundColor || '#000000';
  ctx.globalAlpha = sceneOpacity;
  ctx.fillRect(0, 0, width, height);

  drawBackground(ctx, scene, t, sceneOpacity);

  const layers = [...(scene.layers || [])].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  for (const layer of layers) {
    drawLayer(ctx, scene, layer, t, sceneOpacity);
  }

  ctx.globalAlpha = 1;
  return canvas;
}

function drawBackground(ctx, scene, timeSeconds, sceneOpacity) {
  const bg = scene.background || {};
  const width = scene.width;
  const height = scene.height;

  if (bg.gif && bg.gif.frames && bg.gif.frames.length > 0) {
    const frame = gifFrameAtTime(bg.gif, timeSeconds * (bg.speed ?? 1), bg.loop ?? true);
    const srcW = bg.gif.width;
    const srcH = bg.gif.height;
    const rect = fitRect(srcW, srcH, width, height, bg.fit || 'cover');

    ctx.save();
    ctx.globalAlpha = sceneOpacity;
    if (bg.fit === 'cover') {
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
    }
    ctx.drawImage(frame.canvas, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
    return;
  }

  if (bg.image) {
    const srcW = bg.image.naturalWidth || bg.image.width || width;
    const srcH = bg.image.naturalHeight || bg.image.height || height;
    const rect = fitRect(srcW, srcH, width, height, bg.fit || 'cover');
    ctx.save();
    ctx.globalAlpha = sceneOpacity;
    if (bg.fit === 'cover') {
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
    }
    ctx.drawImage(bg.image, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  }
}

function drawLayer(ctx, scene, layer, timeSeconds, sceneOpacity) {
  if (!layer) return;
  const opacity = effectiveOpacity(scene, layer, timeSeconds);
  if (opacity <= 0) return;

  const x = layer.x ?? scene.width / 2;
  const y = layer.y ?? scene.height / 2;
  const w = Math.max(1, layer.w ?? 100);
  const h = Math.max(1, layer.h ?? 100);
  const rotation = ((layer.rotation ?? 0) * Math.PI) / 180;

  ctx.save();
  ctx.globalAlpha = clamp(opacity * sceneOpacity, 0, 1);
  ctx.translate(x, y);
  ctx.rotate(rotation);

  if (layer.type === 'image') {
    const img = layer.image;
    if (img) {
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    }
  } else if (layer.type === 'text') {
    drawTextLayer(ctx, layer, w, h);
  }

  ctx.restore();
}

function drawTextLayer(ctx, layer, w, h) {
  const text = String(layer.text ?? '');
  const size = Math.max(1, layer.size ?? 72);
  const lineHeight = size * (layer.lineHeight ?? 1.15);
  const font = layer.font || 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const weight = layer.weight ?? '700';
  const italic = layer.italic ? 'italic ' : '';
  const align = layer.align || 'center';

  ctx.font = `${italic}${weight} ${size}px ${font}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;

  const padding = layer.box?.padding ?? 0;
  const innerW = Math.max(1, w - padding * 2);
  const lines = wrapText(ctx, text, innerW);
  const totalH = lines.length * lineHeight;

  // Optional background box.
  if (layer.box && layer.box.color && layer.box.color !== 'transparent') {
    const boxW = w;
    const boxH = Math.max(h, totalH + padding * 2);
    const r = layer.box.radius ?? 0;
    ctx.fillStyle = layer.box.color;
    roundRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, r);
    ctx.fill();
  }

  let x = -w / 2 + padding;
  if (align === 'center') x = 0;
  if (align === 'right') x = w / 2 - padding;

  let y = -totalH / 2;

  for (const line of lines) {
    if (layer.shadow && (layer.shadow.blur || layer.shadow.x || layer.shadow.y)) {
      ctx.save();
      ctx.shadowColor = layer.shadow.color || 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = layer.shadow.blur ?? 12;
      ctx.shadowOffsetX = layer.shadow.x ?? 0;
      ctx.shadowOffsetY = layer.shadow.y ?? 4;
      paintTextLine(ctx, line, x, y, layer);
      ctx.restore();
    } else {
      paintTextLine(ctx, line, x, y, layer);
    }
    y += lineHeight;
  }
}

function paintTextLine(ctx, line, x, y, layer) {
  if (layer.stroke && (layer.stroke.width ?? 0) > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = layer.stroke.width;
    ctx.strokeStyle = layer.stroke.color || '#000000';
    ctx.strokeText(line, x, y);
  }
  ctx.fillStyle = layer.color || '#ffffff';
  ctx.fillText(line, x, y);
}

function wrapText(ctx, text, maxWidth) {
  const paragraphs = String(text).split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    if (paragraph.trim() === '') {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || current === '') {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length ? lines : [''];
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitRect(srcW, srcH, dstW, dstH, fit) {
  if (fit === 'stretch') {
    return { x: 0, y: 0, w: dstW, h: dstH };
  }
  const srcAspect = srcW / srcH;
  const dstAspect = dstW / dstH;
  let w;
  let h;

  if (fit === 'contain') {
    if (srcAspect > dstAspect) {
      w = dstW;
      h = dstW / srcAspect;
    } else {
      h = dstH;
      w = dstH * srcAspect;
    }
  } else {
    // cover
    if (srcAspect > dstAspect) {
      h = dstH;
      w = dstH * srcAspect;
    } else {
      w = dstW;
      h = dstW / srcAspect;
    }
  }

  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h };
}

export function gifFrameAtTime(gif, timeSeconds, loop = true) {
  const frames = gif.frames || [];
  if (frames.length === 0) return null;
  const duration = gif.durationMs || frames.reduce((a, f) => a + f.delayMs, 0) || 100;
  let t = Math.max(0, timeSeconds * 1000);

  if (loop) {
    t = ((t % duration) + duration) % duration;
  } else {
    t = Math.min(t, duration);
  }

  let acc = 0;
  for (const frame of frames) {
    acc += frame.delayMs;
    if (t < acc) return frame;
  }
  return frames[frames.length - 1];
}

function effectiveOpacity(scene, layer, timeSeconds) {
  const base = clamp(layer.opacity ?? 1, 0, 1);
  const duration = Math.max(0.0001, scene.durationSeconds || 1);
  const t = Math.max(0, Math.min(timeSeconds, duration));
  const fade = layer.fade || {};
  const inSec = Math.max(0, fade.inSeconds ?? 0);
  const outSec = Math.max(0, fade.outSeconds ?? 0);
  const easing = fade.easing || 'smoothstep';

  let a = 1;
  let b = 1;

  if (inSec > 0 && t < inSec) a = ease(clamp(t / inSec, 0, 1), easing);
  const remaining = duration - t;
  if (outSec > 0 && remaining < outSec) b = ease(clamp(remaining / outSec, 0, 1), easing);

  return clamp(base * a * b, 0, 1);
}

function sceneFadeOpacity(scene, timeSeconds) {
  const fade = scene.sceneFade || {};
  const inSec = Math.max(0, fade.inSeconds ?? 0);
  const outSec = Math.max(0, fade.outSeconds ?? 0);
  const duration = Math.max(0.0001, scene.durationSeconds || 1);
  const t = Math.max(0, Math.min(timeSeconds, duration));
  const easing = fade.easing || 'smoothstep';

  let a = 1;
  let b = 1;
  if (inSec > 0 && t < inSec) a = ease(clamp(t / inSec, 0, 1), easing);
  const remaining = duration - t;
  if (outSec > 0 && remaining < outSec) b = ease(clamp(remaining / outSec, 0, 1), easing);
  return clamp(a * b, 0, 1);
}

function ease(x, easing) {
  if (easing === 'linear') return x;
  // smoothstep
  return x * x * (3 - 2 * x);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
