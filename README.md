# GIFcanvas

App web estática para montar **historias de Instagram** con **GIF de fondo animado** + **imágenes** + **textos** y exportar **MP4 H.264 mudo** a **1080×1440 px**.

Sin Node, sin backend, sin build step.

## Demo

**https://losojos-cl.github.io/gifcanvas/**

Publicado por la organización **losojos-cl** desde GitHub Pages (rama `main`, raíz del repo). La exportación MP4 requiere un navegador con WebCodecs H.264 (Chrome/Edge).

## Requisitos

- Navegador moderno con **WebCodecs** y soporte **H.264 en `VideoEncoder`** (Chrome/Edge recientes son lo más seguro).
- Servir la carpeta por HTTP (no `file://`), porque usa **ES modules** y `fetch`.
- **No necesita Python ni Node.** Incluye `serve.ps1` + `serve.cmd` para Windows 11; solo PowerShell.
- Conexión a internet para cargar `gifuct-js` desde jsDelivr, salvo que quieras vendorizarlo también. `mp4-muxer` ya está incluido en `vendor/`.
- Para cargar `assets/2.gif` automáticamente, servir desde la raíz `GIFcanvas`.

## Ejecutar en local

No necesitas Node ni Python. Usa cualquier servidor HTTP estático, o el incluido:

```powershell
# Doble clic en serve.cmd, o:
.\serve.cmd

# Equivalente PowerShell:
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1
# Puerto personalizado:
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8080
```

Abre `http://localhost:8000`.

## Estructura

```
index.html
style.css
app.js
renderer.js
gif.js
mp4.js
vendor/mp4-muxer.mjs
assets/2.gif
serve.ps1
serve.cmd
```

## Publicar en GitHub Pages

El sitio es estático y no tiene build step, así que basta con subir el contenido de la raíz a `main`:

1. Repositorio público con el código en `main`.
2. **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**.
3. La URL queda como `https://<usuario>.github.io/<repo>/`.

No se necesita workflow de Actions ni `404.html`: todo son rutas relativas.

## Funcionalidades implementadas

- **Fondo GIF animado** con decodificación de fotogramas, `delay`, `disposal`, bucle y velocidad.
- Encaje del fondo: `cover`, `contain`, `stretch`.
- Color de fondo.
- **Capas imagen** (PNG/JPG/WebP/GIF estático encima).
- **Capas texto**: fuente, tamaño, color, peso, cursiva, alineación, interlineado, contorno, sombra, caja.
- **Mover** arrastrando en el lienzo; numéricos `x/y`, ancho, alto, rotación, `z`, opacidad.
- Reordenar, duplicar, borrar capas.
- **Solo fades**: fade in/out de opacidad por capa + fade global; `linear` o `smoothstep`.
- Duración **manual**; FPS; bitrate.
- Preview determinista; zonas seguras de Instagram Story.
- **Exportar MP4**: render offline fotograma a fotograma a **1080×1440**, **H.264**, `yuv420p`, **sin audio**, `fastStart`, duración `totalFrames / fps`.
- No se sube nada a ningún servidor.

## Salida MP4

- Contenedor: **MP4**
- Vídeo: **H.264 / AVC**
- Píxeles: **yuv420p**
- Resolución: **1080×1440**
- FPS: configurable, **30 por defecto**
- Audio: **ninguno**
- `fastStart: in-memory` (`moov` al inicio)
- Calidad: bitrate alto configurable; **no es vídeo sin pérdida**, pero sí render a resolución completa.

## Notas honestas

- Un **PNG** es imagen fija; aquí la salida principal es **MP4**.
- Si el navegador no soporta **WebCodecs H.264**, la exportación MP4 falla con mensaje claro. No se degrada silenciosamente a PNG ni a WebM.
- Instagram recomienda **1080×1920 (9:16)** para historias sin bandas; esta app exporta el pedido **1080×1440 (3:4)**. Si Instagram aplica relleno, depende de Instagram.
- El GIF de fondo puede ser de menor resolución; no se inventa detalle. Se escala a 1080×1440 con suavizado.
- Los fades son solo opacidad; no hay keyframes de movimiento/escala/rotación.
