/* ============================================================
   PDF engines: meta + thumbnails (pdf.js), Merge (pdf-lib),
   PDF → Images (pdf.js + jszip), PDF → PPTX (pdf.js + pptxgenjs).
   pptxgenjs is imported lazily, only when a deck is actually built.
   ============================================================ */

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import {
  uid, parsePageRange, yieldFrame, abortError, IMAGE_SIZES, RENDER_SIZES
} from './pdfGenerator';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export const isPdfFile = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

/* Always hand pdf.js a COPY — it transfers the buffer to its worker. */
async function loadPdfJs(buffer) {
  try {
    return await pdfjs.getDocument({
      data: new Uint8Array(buffer.slice(0)),
      isEvalSupported: false,
      useSystemFonts: true,
      cMapUrl: 'https://unpkg.com/pdfjs-dist@4.2.67/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: 'https://unpkg.com/pdfjs-dist@4.2.67/standard_fonts/'
    }).promise;
  } catch (err) {
    if (err?.name === 'PasswordException') throw new Error('Password-protected PDFs are not supported.');
    if (err?.name === 'InvalidPDFException') throw new Error('This file is not a valid PDF.');
    throw err;
  }
}

async function renderPageToCanvas(pdf, pageNumber, targetWidth, background = '#ffffff') {
  const page = await pdf.getPage(pageNumber);
  const v1 = page.getViewport({ scale: 1 });
  let scale = targetWidth / v1.width;
  scale = Math.min(scale, 8192 / Math.max(v1.width, v1.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return { canvas, width: canvas.width, height: canvas.height, ptW: v1.width, ptH: v1.height };
}

/* ---------- meta + first-page thumbnail ---------- */
export async function readPdfMeta(buffer) {
  const pdf = await loadPdfJs(buffer);
  try {
    const { canvas, ptW, ptH } = await renderPageToCanvas(pdf, 1, 240);
    const thumb = canvas.toDataURL('image/jpeg', 0.72);
    canvas.width = canvas.height = 0;
    return { pages: pdf.numPages, thumb, ptW, ptH };
  } finally {
    await pdf.destroy();
  }
}

/* ---------- Merge PDFs ---------- */
export async function mergePdfs(items, settings, { onProgress, isCancelled } = {}) {
  if (!items.length) throw new Error('Add at least one PDF.');
  const out = await PDFDocument.create();
  out.setProducer('DocPress Studio');
  out.setCreator('DocPress Studio');

  for (let i = 0; i < items.length; i++) {
    if (isCancelled?.()) throw abortError();
    const it = items[i];
    onProgress?.(i, items.length, it.name);
    let src;
    try {
      src = await PDFDocument.load(it.buffer.slice(0), { ignoreEncryption: true });
    } catch {
      throw new Error(`“${it.name}” could not be read. It may be encrypted or damaged.`);
    }
    const indices = parsePageRange(it.range, src.getPageCount());
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
    onProgress?.(i + 1, items.length, it.name);
    await yieldFrame();
  }

  const pages = out.getPages();
  if (settings.pageNumbers) {
    const font = await out.embedFont(StandardFonts.Helvetica);
    pages.forEach((p, i) => {
      const { width } = p.getSize();
      const text = `${i + 1} / ${pages.length}`;
      const tw = font.widthOfTextAtSize(text, 9);
      p.drawText({ text, x: (width - tw) / 2, y: 12, size: 9, font, color: rgb(0.45, 0.45, 0.48) });
    });
  }

  if (isCancelled?.()) throw abortError();
  onProgress?.(items.length, items.length, 'Binding document…');
  const bytes = await out.save();
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return { blob, url: URL.createObjectURL(blob), size: blob.size, pages: pages.length };
}

/* ---------- PDF → Images ---------- */
export async function pdfToImages(buffer, baseName, settings, { onProgress, isCancelled } = {}) {
  const pdf = await loadPdfJs(buffer);
  try {
    const indices = parsePageRange(settings.range, pdf.numPages);
    const files = [];
    for (let k = 0; k < indices.length; k++) {
      if (isCancelled?.()) throw abortError();
      const pageNum = indices[k] + 1;
      onProgress?.(k, indices.length, `Page ${pageNum}`);

      const page = await pdf.getPage(pageNum);
      const v1 = page.getViewport({ scale: 1 });
      const target = settings.size === 'dpi150' ? v1.width * (150 / 72) : (IMAGE_SIZES[settings.size]?.px || 1920);
      let scale = target / v1.width;
      scale = Math.min(scale, 8192 / Math.max(v1.width, v1.height));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = settings.background || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;

      const mime = settings.format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const blob = await new Promise((res) => canvas.toBlob(res, mime, settings.quality));
      canvas.width = canvas.height = 0;
      if (!blob) throw new Error('Could not encode the rendered page.');

      const ext = settings.format === 'jpeg' ? 'jpg' : 'png';
      const name = `${baseName}-page-${String(pageNum).padStart(3, '0')}.${ext}`;
      files.push({
        id: uid(), page: pageNum, name, blob,
        url: URL.createObjectURL(blob),
        width: viewport.width | 0, height: viewport.height | 0, size: blob.size
      });
      onProgress?.(k + 1, indices.length, name);
      await yieldFrame();
    }
    return files;
  } finally {
    await pdf.destroy();
  }
}

export async function zipImages(files, onPercent) {
  const zip = new JSZip();
  files.forEach((f) => zip.file(f.name, f.blob));
  return zip.generateAsync({ type: 'blob', compression: 'STORE' }, (meta) => onPercent?.(meta.percent));
}

/* ---------- PDF → PPTX ---------- */
export async function pdfToPptx(buffer, settings, { onProgress, isCancelled } = {}) {
  const pdf = await loadPdfJs(buffer);
  try {
    const indices = parsePageRange(settings.range, pdf.numPages);
    const first = await pdf.getPage(indices[0] + 1);
    const fv = first.getViewport({ scale: 1 });

    let wIn = 13.333, hIn = (wIn * fv.height) / fv.width;
    if (settings.slideSize === 'wide') { wIn = 13.333; hIn = 7.5; }
    hIn = Math.min(56, Math.max(1, hIn));

    /* Loaded on demand; handles both ESM and CJS interop shapes. */
    const mod = await import('pptxgenjs');
    const PptxGen = mod.default || mod;
    const pres = new PptxGen();

    pres.defineLayout({ name: 'DOCPRESS', width: wIn, height: hIn });
    pres.layout = 'DOCPRESS';
    pres.author = 'DocPress Studio';
    pres.title = settings.fileName || 'Converted presentation';

    const bg = (settings.background || '#ffffff').replace('#', '');
    const target = RENDER_SIZES[settings.resolution]?.px || 1920;

    for (let k = 0; k < indices.length; k++) {
      if (isCancelled?.()) throw abortError();
      const pageNum = indices[k] + 1;
      onProgress?.(k, indices.length, `Page ${pageNum}`);
      const { canvas, width, height } = await renderPageToCanvas(pdf, pageNum, target, settings.background);
      const data = canvas.toDataURL('image/jpeg', settings.quality);
      canvas.width = canvas.height = 0;

      const slide = pres.addSlide();
      slide.background = { color: bg };
      const ia = width / height, la = wIn / hIn;
      let w, h;
      if (ia > la) { w = wIn; h = wIn / ia; } else { h = hIn; w = hIn * ia; }
      slide.addImage({ data, x: (wIn - w) / 2, y: (hIn - h) / 2, w, h });
      onProgress?.(k + 1, indices.length, `Slide ${k + 1}`);
      await yieldFrame();
    }

    if (isCancelled?.()) throw abortError();
    onProgress?.(indices.length, indices.length, 'Packaging .pptx…');

    let blob;
    try {
      blob = await pres.write({ outputType: 'blob', compression: true });
    } catch {
      blob = await pres.write('blob');
    }
    if (!(blob instanceof Blob)) blob = new Blob([blob], { type: PPTX_MIME });

    return { blob, url: URL.createObjectURL(blob), size: blob.size, pages: indices.length };
  } finally {
    await pdf.destroy();
  }
}