// mp4.js
// Deterministic offline MP4 H.264 silent export using WebCodecs + mp4-muxer.

import { Muxer, ArrayBufferTarget } from './vendor/mp4-muxer.mjs';
import { renderFrame } from './renderer.js';

export async function exportMp4(scene, { onProgress } = {}) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error('Este navegador no soporta WebCodecs. Usa una versión reciente de Chrome/Edge.');
  }

  const width = scene.width || 1080;
  const height = scene.height || 1440;
  const fps = scene.fps || 30;
  const durationSeconds = Math.max(1 / fps, scene.durationSeconds || 1);
  const totalFrames = Math.max(1, Math.round(durationSeconds * fps));
  const frameDurationMicros = 1_000_000 / fps;
  const keyframeIntervalFrames = Math.max(1, Math.round(fps * 2));
  const bitrate = scene.bitrate || 12_000_000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height },
    fastStart: 'in-memory',
    // no audio track => silent MP4
  });

  let encoderError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => { encoderError = err; },
  });

  const baseConfig = {
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
    hardwareAcceleration: 'no-preference',
    avc: { format: 'avc' },
  };

  // Prefer Baseline L4.0 for 1080x1440@30 silent stories; fall back if unsupported.
  const codecCandidates = ['avc1.420028', 'avc1.4d0028', 'avc1.640028', 'avc1.42001f'];
  let config = null;

  if (typeof VideoEncoder.isConfigSupported === 'function') {
    for (const codec of codecCandidates) {
      const candidate = { ...baseConfig, codec };
      try {
        const support = await VideoEncoder.isConfigSupported(candidate);
        if (support.supported) { config = candidate; break; }
      } catch {}
    }
    if (!config) {
      encoder.close();
      throw new Error('Este navegador no puede codificar H.264/MP4 con WebCodecs.');
    }
  } else {
    config = { ...baseConfig, codec: 'avc1.420028' };
  }

  encoder.configure(config);

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (encoderError) throw encoderError;

      const t = i / fps;
      renderFrame(scene, t, canvas);

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(i * frameDurationMicros),
        duration: Math.round(frameDurationMicros),
      });

      encoder.encode(frame, { keyFrame: i % keyframeIntervalFrames === 0 });
      frame.close();

      // Backpressure: avoid queuing too many frames.
      while (encoder.encodeQueueSize > 2) {
        await yieldToEventLoop();
        if (encoderError) throw encoderError;
      }

      if (onProgress) onProgress((i + 1) / totalFrames, i + 1, totalFrames);
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
    encoder.close();

    muxer.finalize();
    const buffer = target.buffer;
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (err) {
    try { encoder.close(); } catch {}
    throw err;
  }
}

function yieldToEventLoop() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
