// app.js
// Vanilla JS editor. No build step. Serves as a static app.

import { renderFrame } from './renderer.js';
import { loadGifFromFile, loadGifFromUrl } from './gif.js';
import { exportMp4 } from './mp4.js';

const $ = (id) => document.getElementById(id);

const previewCanvas = $('previewCanvas');
const statusEl = $('status');
const progressEl = $('progress');
const exportBtn = $('exportBtn');
const inspector = $('inspector');
const layerList = $('layerList');

const scene = {
  width: 1080,
  height: 1440,
  fps: 30,
  durationSeconds: 5,
  bitrate: 12_000_000,
  backgroundColor: '#000000',
  sceneFade: { inSeconds: 0, outSeconds: 0, easing: 'smoothstep' },
  background: {
    kind: 'gif',
    gif: null,
    image: null,
    src: null,
    fit: 'cover',
    loop: true,
    speed: 1,
  },
  layers: [],
};

let selectedId = null;
let previewTime = 0;
let playing = false;
let lastFrameT = 0;
let idCounter = 1;

// ---------- Rendering ----------
function renderPreview() {
  renderFrame(scene, previewTime, previewCanvas);
  updateTimeLabel();
  renderLayerList();
}

function updateTimeLabel() {
  $('timeSlider').max = String(scene.durationSeconds);
  $('timeSlider').value = String(Math.min(previewTime, scene.durationSeconds));
  $('timeLabel').textContent = `${previewTime.toFixed(2)}s / ${scene.durationSeconds.toFixed(2)}s`;
}

function setPreviewTime(t) {
  previewTime = clamp(t, 0, scene.durationSeconds);
  renderPreview();
}

function loop(now) {
  if (playing) {
    if (!lastFrameT) lastFrameT = now;
    const dt = (now - lastFrameT) / 1000;
    lastFrameT = now;
    previewTime = (previewTime + dt) % Math.max(0.0001, scene.durationSeconds);
    renderPreview();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- GIF loading ----------
async function setBackgroundGif(gif) {
  scene.background.gif = gif;
  scene.background.image = null;
  scene.background.src = null;
  $('gifInfo').textContent = `${gif.name} · ${gif.width}×${gif.height} · ${gif.frames.length} fotogramas · ${gif.durationSeconds.toFixed(2)}s`;
  setPreviewTime(0);
  setStatus(`GIF cargado: ${gif.name}`);
}

$('gifInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const gif = await loadGifFromFile(file);
    await setBackgroundGif(gif);
  } catch (err) {
    setStatus(`Error al cargar GIF: ${err.message}`, true);
  }
});

$('sampleGifBtn').addEventListener('click', async () => {
  try {
    const gif = await loadGifFromUrl('assets/2.gif', 'assets/2.gif');
    await setBackgroundGif(gif);
  } catch (err) {
    setStatus(`No se pudo cargar assets/2.gif: ${err.message}`, true);
  }
});

// ---------- Image overlay loading ----------
$('imageInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const url = URL.createObjectURL(file);
    const img = await loadImage(url);
    const maxSide = 500;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.round((img.naturalWidth || 200) * scale);
    const h = Math.round((img.naturalHeight || 200) * scale);
    addLayer({
      id: nextId('img'),
      type: 'image',
      name: file.name,
      image: img,
      src: url,
      x: scene.width / 2,
      y: scene.height / 2,
      w,
      h,
      rotation: 0,
      opacity: 1,
      fade: { inSeconds: 0, outSeconds: 0, easing: 'smoothstep' },
      z: scene.layers.length,
    });
  } catch (err) {
    setStatus(`Error al cargar imagen: ${err.message}`, true);
  } finally {
    e.target.value = '';
  }
});

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
    img.src = src;
  });
}

// ---------- Layers ----------
$('addTextBtn').addEventListener('click', () => {
  addLayer({
    id: nextId('text'),
    type: 'text',
    name: 'Texto',
    text: 'Tu texto aquí',
    x: scene.width / 2,
    y: scene.height / 2,
    w: 720,
    h: 240,
    rotation: 0,
    opacity: 1,
    fade: { inSeconds: 0, outSeconds: 0, easing: 'smoothstep' },
    font: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    size: 72,
    color: '#ffffff',
    weight: '700',
    italic: false,
    align: 'center',
    lineHeight: 1.15,
    stroke: { color: '#000000', width: 0 },
    shadow: { color: 'rgba(0,0,0,0.55)', blur: 12, x: 0, y: 4 },
    box: { color: 'transparent', padding: 0, radius: 0 },
    z: scene.layers.length,
  });
});

function addLayer(layer) {
  scene.layers.push(layer);
  selectedId = layer.id;
  renderPreview();
  renderInspector();
}

function nextId(prefix) {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

function selectedLayer() {
  return scene.layers.find((l) => l.id === selectedId) || null;
}

function renderLayerList() {
  const sorted = [...scene.layers].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  layerList.innerHTML = '';
  if (sorted.length === 0) {
    layerList.innerHTML = '<p class="hint">No hay capas. Añade texto o imagen.</p>';
    return;
  }
  for (const layer of sorted) {
    const row = document.createElement('div');
    row.className = 'layer-row' + (layer.id === selectedId ? ' selected' : '');
    row.innerHTML = `
      <span class="layer-name">${layer.type === 'text' ? '📝' : '🖼️'} ${escapeHtml(layer.name || layer.type)}</span>
      <span class="mini-actions">
        <button data-action="up" title="Subir">↑</button>
        <button data-action="down" title="Bajar">↓</button>
        <button data-action="delete" title="Borrar">🗑</button>
      </span>
    `;
    row.querySelector('.layer-name').addEventListener('click', () => { selectedId = layer.id; renderPreview(); renderInspector(); });
    row.querySelector('[data-action="up"]').addEventListener('click', () => reorder(layer.id, 1));
    row.querySelector('[data-action="down"]').addEventListener('click', () => reorder(layer.id, -1));
    row.querySelector('[data-action="delete"]').addEventListener('click', () => removeLayer(layer.id));
    layerList.appendChild(row);
  }
}

function reorder(id, dir) {
  const layer = scene.layers.find((l) => l.id === id);
  if (!layer) return;
  const sorted = [...scene.layers].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  const idx = sorted.findIndex((l) => l.id === id);
  const swapIdx = idx + dir;
  if (swapIdx < 0 || swapIdx >= sorted.length) return;
  const a = sorted[idx];
  const b = sorted[swapIdx];
  const tmp = a.z ?? idx;
  a.z = b.z ?? swapIdx;
  b.z = tmp;
  renderPreview();
  renderInspector();
}

function removeLayer(id) {
  scene.layers = scene.layers.filter((l) => l.id !== id);
  if (selectedId === id) selectedId = null;
  renderPreview();
  renderInspector();
}

// ---------- Inspector ----------
function renderInspector() {
  const layer = selectedLayer();
  if (!layer) {
    inspector.innerHTML = '<p class="hint">Selecciona una capa en el lienzo o en la lista.</p>';
    return;
  }

  const common = `
    <div class="full"><strong>${layer.type === 'text' ? 'Texto' : 'Imagen'}</strong></div>
    <label>Nombre<input data-prop="name" type="text" value="${escapeAttr(layer.name || '')}" /></label>
    <label>Opacidad<input data-prop="opacity" type="number" min="0" max="1" step="0.01" value="${layer.opacity ?? 1}" /></label>
    <label>X<input data-prop="x" type="number" step="1" value="${Math.round(layer.x ?? 0)}" /></label>
    <label>Y<input data-prop="y" type="number" step="1" value="${Math.round(layer.y ?? 0)}" /></label>
    <label>Ancho<input data-prop="w" type="number" min="1" step="1" value="${Math.round(layer.w ?? 100)}" /></label>
    <label>Alto<input data-prop="h" type="number" min="1" step="1" value="${Math.round(layer.h ?? 100)}" /></label>
    <label>Rotación<input data-prop="rotation" type="number" step="1" value="${Math.round(layer.rotation ?? 0)}" /></label>
    <label>Z<input data-prop="z" type="number" step="1" value="${layer.z ?? 0}" /></label>
  `;

  const fade = `
    <fieldset class="full" style="border:1px solid var(--line);border-radius:8px;padding:10px;">
      <legend style="color:var(--muted);font-size:12px;">Fade (solo opacidad)</legend>
      <label>Fade in (s)<input data-prop="fade.inSeconds" type="number" min="0" step="0.1" value="${layer.fade?.inSeconds ?? 0}" /></label>
      <label>Fade out (s)<input data-prop="fade.outSeconds" type="number" min="0" step="0.1" value="${layer.fade?.outSeconds ?? 0}" /></label>
      <label>Curva
        <select data-prop="fade.easing">
          <option value="smoothstep" ${layer.fade?.easing === 'smoothstep' ? 'selected' : ''}>smoothstep</option>
          <option value="linear" ${layer.fade?.easing === 'linear' ? 'selected' : ''}>linear</option>
        </select>
      </label>
    </fieldset>
  `;

  let specific = '';
  if (layer.type === 'text') {
    specific = `
      <label class="full">Texto<textarea data-prop="text">${escapeHtml(layer.text ?? '')}</textarea></label>
      <label>Fuente<input data-prop="font" type="text" value="${escapeAttr(layer.font || 'system-ui')}" /></label>
      <label>Tamaño<input data-prop="size" type="number" min="1" step="1" value="${layer.size ?? 72}" /></label>
      <label>Color<input data-prop="color" type="color" value="${normalizeColor(layer.color || '#ffffff')}" /></label>
      <label>Peso
        <select data-prop="weight">
          ${['400','600','700','800','900'].map((w) => `<option value="${w}" ${String(layer.weight) === w ? 'selected' : ''}>${w}</option>`).join('')}
        </select>
      </label>
      <label>Alineación
        <select data-prop="align">
          <option value="left" ${layer.align === 'left' ? 'selected' : ''}>izquierda</option>
          <option value="center" ${(!layer.align || layer.align === 'center') ? 'selected' : ''}>centro</option>
          <option value="right" ${layer.align === 'right' ? 'selected' : ''}>derecha</option>
        </select>
      </label>
      <label>Interlineado<input data-prop="lineHeight" type="number" min="0.6" max="3" step="0.05" value="${layer.lineHeight ?? 1.15}" /></label>
      <label class="check"><input data-prop="italic" type="checkbox" ${layer.italic ? 'checked' : ''} /> Cursiva</label>
      <label>Contorno color<input data-prop="stroke.color" type="color" value="${normalizeColor(layer.stroke?.color || '#000000')}" /></label>
      <label>Contorno ancho<input data-prop="stroke.width" type="number" min="0" step="1" value="${layer.stroke?.width ?? 0}" /></label>
      <label>Sombra color<input data-prop="shadow.color" type="text" value="${escapeAttr(layer.shadow?.color || 'rgba(0,0,0,0.55)')}" /></label>
      <label>Sombra blur<input data-prop="shadow.blur" type="number" min="0" step="1" value="${layer.shadow?.blur ?? 12}" /></label>
      <label>Caja color<input data-prop="box.color" type="text" value="${escapeAttr(layer.box?.color || 'transparent')}" /></label>
      <label>Caja padding<input data-prop="box.padding" type="number" min="0" step="1" value="${layer.box?.padding ?? 0}" /></label>
      <label>Caja radio<input data-prop="box.radius" type="number" min="0" step="1" value="${layer.box?.radius ?? 0}" /></label>
    `;
  }

  inspector.innerHTML = `
    <div class="inspector-grid">
      ${common}
      ${specific}
      ${fade}
    </div>
    <div class="mini-actions">
      <button data-action="duplicate">Duplicar</button>
      <button data-action="delete">Borrar</button>
    </div>
  `;

  inspector.querySelectorAll('[data-prop]').forEach((el) => {
    const eventName = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(eventName, () => {
      const layer = selectedLayer();
      if (!layer) return;
      const value = readControlValue(el);
      setPath(layer, el.dataset.prop, value);
      renderPreview();
    });
  });

  inspector.querySelector('[data-action="duplicate"]').addEventListener('click', () => {
    const layer = selectedLayer();
    if (!layer) return;
    const copy = JSON.parse(JSON.stringify(stripImage(layer)));
    copy.id = nextId(layer.type === 'text' ? 'text' : 'img');
    copy.name = `${layer.name || layer.type} copia`;
    copy.z = scene.layers.length;
    if (layer.type === 'image') copy.image = layer.image;
    scene.layers.push(copy);
    selectedId = copy.id;
    renderPreview();
    renderInspector();
  });

  inspector.querySelector('[data-action="delete"]').addEventListener('click', () => removeLayer(selectedId));
}

function readControlValue(el) {
  if (el.type === 'checkbox') return el.checked;
  if (el.type === 'number') return el.value === '' ? 0 : Number(el.value);
  return el.value;
}

function stripImage(layer) {
  const { image, ...rest } = layer;
  return rest;
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!cur[key] || typeof cur[key] !== 'object') cur[key] = {};
    cur = cur[key];
  }
  cur[parts[parts.length - 1]] = value;
}

function normalizeColor(c) {
  if (!c) return '#000000';
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return c;
  return '#000000';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function escapeAttr(s) { return escapeHtml(s); }

// ---------- Canvas interaction ----------
let drag = null;

previewCanvas.addEventListener('pointerdown', (e) => {
  const p = canvasPoint(e);
  const hit = hitTest(p.x, p.y);
  if (hit) {
    selectedId = hit.id;
    drag = { id: hit.id, startX: p.x, startY: p.y, origX: hit.x, origY: hit.y };
    previewCanvas.setPointerCapture(e.pointerId);
    renderPreview();
    renderInspector();
  } else {
    selectedId = null;
    renderPreview();
    renderInspector();
  }
});

window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const layer = scene.layers.find((l) => l.id === drag.id);
  if (!layer) return;
  const p = canvasPoint(e);
  layer.x = drag.origX + (p.x - drag.startX);
  layer.y = drag.origY + (p.y - drag.startY);
  renderPreview();
  renderInspector();
});

window.addEventListener('pointerup', () => { drag = null; });

function canvasPoint(e) {
  const rect = previewCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * scene.width,
    y: (e.clientY - rect.top) / rect.height * scene.height,
  };
}

function hitTest(x, y) {
  const sorted = [...scene.layers].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  for (let i = sorted.length - 1; i >= 0; i--) {
    const l = sorted[i];
    const left = (l.x ?? 0) - (l.w ?? 0) / 2;
    const top = (l.y ?? 0) - (l.h ?? 0) / 2;
    if (x >= left && x <= left + (l.w ?? 0) && y >= top && y <= top + (l.h ?? 0)) return l;
  }
  return null;
}

// ---------- Controls ----------
$('playBtn').addEventListener('click', () => {
  playing = !playing;
  lastFrameT = 0;
  $('playBtn').textContent = playing ? '⏸ Pausa' : '▶ Reproducir';
});

$('timeSlider').addEventListener('input', (e) => {
  playing = false;
  $('playBtn').textContent = '▶ Reproducir';
  setPreviewTime(Number(e.target.value));
});

$('duration').addEventListener('input', (e) => {
  scene.durationSeconds = Math.max(0.1, Number(e.target.value) || 0.1);
  if (previewTime > scene.durationSeconds) setPreviewTime(scene.durationSeconds);
  else renderPreview();
});

$('fps').addEventListener('input', (e) => {
  scene.fps = clamp(Number(e.target.value) || 30, 1, 60);
  renderPreview();
});

$('bitrate').addEventListener('input', (e) => {
  scene.bitrate = Math.max(1, Number(e.target.value) || 12) * 1_000_000;
});

$('bgFit').addEventListener('change', (e) => { scene.background.fit = e.target.value; renderPreview(); });
$('bgLoop').addEventListener('change', (e) => { scene.background.loop = e.target.checked; renderPreview(); });
$('bgSpeed').addEventListener('input', (e) => { scene.background.speed = Math.max(0.05, Number(e.target.value) || 1); renderPreview(); });
$('bgColor').addEventListener('input', (e) => { scene.backgroundColor = e.target.value; renderPreview(); });

$('sceneFadeIn').addEventListener('input', (e) => { scene.sceneFade.inSeconds = Math.max(0, Number(e.target.value) || 0); renderPreview(); });
$('sceneFadeOut').addEventListener('input', (e) => { scene.sceneFade.outSeconds = Math.max(0, Number(e.target.value) || 0); renderPreview(); });
$('sceneFadeEasing').addEventListener('change', (e) => { scene.sceneFade.easing = e.target.value; renderPreview(); });

$('safeZones').addEventListener('change', (e) => { $('safeOverlay').classList.toggle('visible', e.target.checked); });

// ---------- Export ----------
exportBtn.addEventListener('click', async () => {
  exportBtn.disabled = true;
  progressEl.hidden = false;
  progressEl.value = 0;
  setStatus('Renderizando y codificando MP4...');
  try {
    const blob = await exportMp4(scene, {
      onProgress: (p, done, total) => {
        progressEl.value = p;
        setStatus(`Codificando MP4... ${done}/${total} fotogramas (${Math.round(p * 100)}%)`);
      },
    });
    downloadBlob(blob, `gifcanvas-${scene.width}x${scene.height}.mp4`);
    setStatus(`MP4 listo: ${scene.width}×${scene.height}, ${scene.fps} fps, mudo, H.264, ${formatBytes(blob.size)}.`);
  } catch (err) {
    setStatus(`Error al exportar MP4: ${err.message}`, true);
  } finally {
    exportBtn.disabled = false;
    progressEl.hidden = true;
  }
});

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.style.color = isError ? 'var(--danger)' : 'var(--muted)';
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

// ---------- Init ----------
$('safeOverlay').classList.toggle('visible', $('safeZones').checked);
renderPreview();
renderInspector();

// Try sample GIF automatically when served locally.
loadGifFromUrl('assets/2.gif', 'assets/2.gif')
  .then((gif) => setBackgroundGif(gif))
  .catch(() => setStatus('Listo. Carga un GIF o usa el botón de muestra.'));
