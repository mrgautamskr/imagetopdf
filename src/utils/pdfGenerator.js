/* ============================================================
   Shared helpers + the Image → PDF engine (jsPDF, client-side)
   ============================================================ */

import { jsPDF } from 'jspdf';

export const ACCEPT_ATTR =
  'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,' +
  '.jpg,.jpeg,.jfif,.pjpeg,.png,.webp,.gif,.bmp,.avif,.svg,.ico';

const ACCEPTED_EXTENSIONS = ['jpg', 'jpeg', 'jfif', 'pjpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico'];

export const PAGE_SIZES = {
  fit: { label: 'Fit to image' },
  a4: { label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  letter: { label: 'Letter · 8.5 × 11 in', w: 215.9, h: 279.4 },
  legal: { label: 'Legal · 8.5 × 14 in', w: 215.9, h: 355.6 },
  a3: { label: 'A3 · 297 × 420 mm', w: 297, h: 420 },
  a5: { label: 'A5 · 148 × 210 mm', w: 148, h: 210 }
};

export const RESOLUTIONS = {
  original: { label: 'Original resolution', max: Infinity },
  high: { label: 'High · 3200 px', max: 3200 },
  balanced: { label: 'Balanced · 2400 px', max: 2400 },
  compact: { label: 'Compact · 1400 px', max: 1400 }
};

export const RENDER_SIZES = {
  sd: { label: 'Standard · 1280 px', px: 1280 },
  hd: { label: 'High · 1920 px', px: 1920 },
  uhd: { label: 'Ultra · 2560 px', px: 2560 }
};

export const IMAGE_SIZES = {
  web: { label: 'Web · 1280 px', px: 1280 },
  sharp: { label: 'Sharp · 1920 px', px: 1920 },
  print: { label: 'Print · 2560 px', px: 2560 },
  dpi150: { label: 'Original · 150 DPI' }
};

const MM_TO_PT = 72 / 25.4;

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
export const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

export function abortError() {
  const e = new Error('Job cancelled');
  e.name = 'AbortError';
  return e;
}

export function isSupportedFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (/^image\//.test(file.type)) return !/heic|heif|tiff/.test(file.type);
  return ACCEPTED_EXTENSIONS.includes(ext);
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / 1024 ** i;
  return `${v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

export function sanitizeFileName(name) {
  const clean = String(name || '')
    .replace(/\.(pdf|pptx|zip|png|jpe?g)$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim();
  return clean || 'document';
}

export function luminance(hex) {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return 1;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = url;
  });
}

export function triggerDownload(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* "1-3,5" → zero-based indices. Empty string = every page. */
export function parsePageRange(input, max) {
  const s = String(input || '').trim();
  if (!s) return Array.from({ length: max }, (_, i) => i);
  const out = [];
  for (const part of s.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const m = t.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      let a = +m[1], b = +m[2];
      if (a > b) [a, b] = [b, a];
      if (a < 1 || b > max) throw new Error(`Range “${t}” is outside 1–${max}.`);
      for (let i = a; i <= b; i++) out.push(i - 1);
    } else if (/^\d+$/.test(t)) {
      const n = +t;
      if (n < 1 || n > max) throw new Error(`Page “${t}” is outside 1–${max}.`);
      out.push(n - 1);
    } else {
      throw new Error(`Can't read “${t}”. Use pages like 1-3,5.`);
    }
  }
  if (!out.length) throw new Error('No pages selected.');
  return out;
}

async function decode(url) {
  if ('createImageBitmap' in window) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch { /* fall through to <img> */ }
  }
  return loadImage(url);
}

function prepareRaster(source, { rotation, grayscale, maxDim, background }) {
  const sw = source.width || source.naturalWidth || 1000;
  const sh = source.height || source.naturalHeight || 1000;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const swap = rotation % 180 !== 0;

  const canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (grayscale) ctx.filter = 'grayscale(1)';
  const filterApplied = !grayscale || ctx.filter === 'grayscale(1)';
  ctx.drawImage(source, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (grayscale && !filterApplied) {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(data, 0, 0);
  }
  return canvas;
}

function cropCanvas(source, sx, sy, sw, sh) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw));
  c.height = Math.max(1, Math.round(sh));
  c.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

export function estimatePdfSize(images, settings) {
  const max = RESOLUTIONS[settings.resolution]?.max ?? 2400;
  const q = settings.quality;
  let total = 0;
  for (const im of images) {
    let w = im.width || 1000, h = im.height || 1000;
    const s = Math.min(1, max / Math.max(w, h));
    w *= s; h *= s;
    let bytes = w * h * (0.045 + 0.24 * q * q);
    if (settings.grayscale) bytes *= 0.8;
    total += bytes;
  }
  return Math.round(total + images.length * 1400 + 1200);
}

export async function generatePDF(images, settings, { onProgress, isCancelled } = {}) {
  if (!images.length) throw new Error('No images to print');
  const total = images.length;
  const quality = Math.min(1, Math.max(0.4, settings.quality));
  const maxDim = RESOLUTIONS[settings.resolution]?.max ?? 2400;
  const bg = settings.background || '#ffffff';
  let doc = null;

  for (let i = 0; i < total; i++) {
    if (isCancelled?.()) throw abortError();
    const item = images[i];
    onProgress?.(i, total, item.name);

    const source = await decode(item.url);
    if (isCancelled?.()) { source.close?.(); throw abortError(); }

    const canvas = prepareRaster(source, {
      rotation: item.rotation || 0,
      grayscale: settings.grayscale,
      maxDim,
      background: bg
    });
    source.close?.();

    const iw = canvas.width, ih = canvas.height;
    let margin = settings.margin * MM_TO_PT;
    let pw, ph;

    if (settings.pageSize === 'fit') {
      pw = iw * 0.75 + margin * 2;
      ph = ih * 0.75 + margin * 2;
      const k = Math.min(1, 14000 / Math.max(pw, ph));
      if (k < 1) { pw *= k; ph *= k; margin *= k; }
    } else {
      const size = PAGE_SIZES[settings.pageSize] || PAGE_SIZES.a4;
      const W = size.w * MM_TO_PT, H = size.h * MM_TO_PT;
      const landscape =
        settings.orientation === 'landscape' ||
        (settings.orientation === 'auto' && iw > ih);
      pw = landscape ? H : W;
      ph = landscape ? W : H;
    }
    pw = Math.max(pw, 24);
    ph = Math.max(ph, 24);

    const cw = Math.max(10, pw - margin * 2);
    const ch = Math.max(10, ph - margin * 2);
    const imageAspect = iw / ih;
    let drawSource = canvas, dw, dh, dx, dy;

    if (settings.fit === 'cover') {
      dw = cw; dh = ch; dx = margin; dy = margin;
      const boxAspect = cw / ch;
      let sx = 0, sy = 0, sw = iw, sh = ih;
      if (imageAspect > boxAspect) { sw = ih * boxAspect; sx = (iw - sw) / 2; }
      else { sh = iw / boxAspect; sy = (ih - sh) / 2; }
      drawSource = cropCanvas(canvas, sx, sy, sw, sh);
    } else {
      if (imageAspect > cw / ch) { dw = cw; dh = cw / imageAspect; }
      else { dh = ch; dw = ch * imageAspect; }
      dx = (pw - dw) / 2;
      dy = (ph - dh) / 2;
    }

    const orientation = pw > ph ? 'landscape' : 'portrait';
    if (!doc) doc = new jsPDF({ orientation, unit: 'pt', format: [pw, ph], compress: true });
    else doc.addPage([pw, ph], orientation);

    doc.setFillColor(bg);
    doc.rect(0, 0, pw, ph, 'F');
    doc.addImage(drawSource.toDataURL('image/jpeg', quality), 'JPEG', dx, dy, dw, dh, undefined, 'FAST');

    if (settings.pageNumbers) {
      const tone = luminance(bg) > 0.55 ? 110 : 225;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(tone, tone, tone);
      doc.text(`${i + 1} / ${total}`, pw / 2, ph - Math.max(10, margin * 0.55), { align: 'center' });
    }

    canvas.width = canvas.height = 0;
    if (drawSource !== canvas) drawSource.width = drawSource.height = 0;
    await yieldFrame();
  }

  if (isCancelled?.()) throw abortError();
  onProgress?.(total, total, 'Binding document…');
  const blob = doc.output('blob');
  return { blob, url: URL.createObjectURL(blob), size: blob.size, pages: total };
}