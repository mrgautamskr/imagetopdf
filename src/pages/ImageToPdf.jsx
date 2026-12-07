import { useEffect, useMemo, useRef, useState } from 'react';
import ToolShell from '../components/ToolShell.jsx';
import UploadArea from '../components/UploadArea.jsx';
import ImagePreview from '../components/ImagePreview.jsx';
import PDFSettings from '../components/PDFSettings.jsx';
import Lightbox from '../components/Lightbox.jsx';
import SFX from '../utils/sfx';
import { useFileIntake } from '../utils/useFileIntake';
import { useTrash } from '../utils/useTrash';
import { TOOLS } from '../utils/tools.jsx';
import {
  generatePDF, isSupportedFile, uid, formatBytes, loadImage,
  sanitizeFileName, estimatePdfSize, triggerDownload, ACCEPT_ATTR
} from '../utils/pdfGenerator';

const TOOL = TOOLS['image-to-pdf'];

const DEFAULT_SETTINGS = {
  fileName: 'my-document', pageSize: 'a4', orientation: 'auto', margin: 10,
  fit: 'contain', quality: 0.85, resolution: 'balanced', background: '#ffffff',
  grayscale: false, pageNumbers: false
};

const IMAGE_CHIPS = [
  { label: 'JPG', hue: '--yellow' }, { label: 'PNG', hue: '--cyan' },
  { label: 'WEBP', hue: '--magenta' }, { label: 'GIF', hue: '--green' },
  { label: 'BMP', hue: '--blue' }, { label: 'AVIF', hue: '--violet' },
  { label: 'SVG', hue: '--orange' }, { label: '+ MORE' }
];

export default function ImageToPdf({ navigate, notify, dismissToast, handoff, onSuccess }) {
  const [images, setImages] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [sort, setSort] = useState('manual');
  const [thumbSize, setThumbSize] = useState(170);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [importing, setImporting] = useState(null);
  const [lastPdf, setLastPdf] = useState(null);
  const [lightboxId, setLightboxId] = useState(null);
  const [dragId, setDragId] = useState(null);

  const imagesRef = useRef(images); imagesRef.current = images;
  const lastPdfRef = useRef(lastPdf); lastPdfRef.current = lastPdf;
  const addFilesRef = useRef(null);
  const abortRef = useRef(false);
  const mountedRef = useRef(true);
  const lastFocus = useRef(null);

  const { remove } = useTrash(images, setImages, notify, dismissToast, 'Pages restored to the tray.');

  const totalBytes = useMemo(() => images.reduce((s, im) => s + im.size, 0), [images]);
  const estBytes = useMemo(() => estimatePdfSize(images, settings), [images, settings]);
  const canConvert = images.length > 0 && !busy && !importing;

  /* ----- importing ----- */
  const addFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const supported = files.filter(isSupportedFile);
    const rejected = files.length - supported.length;
    if (rejected > 0) notify('warn', `${rejected} file${rejected > 1 ? 's' : ''} skipped — unsupported format (HEIC/TIFF can't decode in-browser).`);
    if (!supported.length) { SFX.error(); return; }

    SFX.drop();
    setImporting((p) => (p ? { done: p.done, total: p.total + supported.length } : { done: 0, total: supported.length }));

    let added = 0, failed = 0;
    for (const file of supported) {
      if (!mountedRef.current) break;
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImage(url);
        if (!mountedRef.current) { URL.revokeObjectURL(url); break; }
        setImages((prev) => [...prev, {
          id: uid(), url, name: file.name || 'pasted-image.png', size: file.size, type: file.type,
          width: img.naturalWidth || 1000, height: img.naturalHeight || 1000,
          rotation: 0, addedAt: Date.now()
        }]);
        added++;
      } catch {
        failed++;
        URL.revokeObjectURL(url);
      }
      setImporting((p) => {
        if (!p) return p;
        const done = p.done + 1;
        return done >= p.total ? null : { ...p, done };
      });
    }
    if (added) { setSort('manual'); notify('success', `${added} page${added > 1 ? 's' : ''} added to the tray.`); }
    if (failed) { SFX.error(); notify('danger', `${failed} image${failed > 1 ? 's' : ''} couldn't be decoded.`); }
  };
  addFilesRef.current = addFiles;

  const fileDrag = useFileIntake(addFiles);

  useEffect(() => {
    mountedRef.current = true;
    const pending = handoff.take();
    if (pending) addFilesRef.current?.(pending);
    return () => {
      mountedRef.current = false;
      imagesRef.current.forEach((im) => URL.revokeObjectURL(im.url));
      if (lastPdfRef.current) URL.revokeObjectURL(lastPdfRef.current.url);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ----- tray operations ----- */
  const rotateImage = (id, dir = 1) => {
    setImages((prev) => prev.map((im) => (im.id === id ? { ...im, rotation: (im.rotation + dir * 90 + 360) % 360 } : im)));
    SFX.rotate();
  };

  const moveImage = (id, dir) => {
    setImages((prev) => {
      const from = prev.findIndex((i) => i.id === id);
      const to = from + dir;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return arr;
    });
    setSort('manual');
    SFX.flip();
  };

  const handleDragEnter = (overId) => {
    if (!dragId || dragId === overId) return;
    setImages((prev) => {
      const from = prev.findIndex((i) => i.id === dragId);
      const to = prev.findIndex((i) => i.id === overId);
      if (from < 0 || to < 0 || from === to) return prev;
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return arr;
    });
    setSort('manual');
    SFX.flip();
  };

  const handleSort = (mode) => {
    setSort(mode);
    if (mode === 'manual') return;
    const cmp = {
      'name-asc': (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      'name-desc': (a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }),
      'size-asc': (a, b) => a.size - b.size,
      'size-desc': (a, b) => b.size - a.size,
      newest: (a, b) => b.addedAt - a.addedAt
    };
    setImages((prev) => [...prev].sort(cmp[mode]));
    SFX.flip();
  };

  const toggleSelect = (id) => {
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    SFX.tick();
  };
  const handleSelectAll = (ids, all) => {
    setSelected((prev) => { const n = new Set(prev); ids.forEach((id) => (all ? n.delete(id) : n.add(id))); return n; });
    SFX.tick();
  };
  const bulkRotate = () => {
    setImages((prev) => prev.map((im) => (selected.has(im.id) ? { ...im, rotation: (im.rotation + 90) % 360 } : im)));
    SFX.rotate();
  };
  const bulkRemove = () => {
    const ids = images.filter((im) => selected.has(im.id)).map((im) => im.id);
    remove(ids, `${ids.length} page${ids.length > 1 ? 's' : ''} removed.`);
    setSelected(new Set());
  };
  const clearTray = () => {
    remove(images.map((im) => im.id), `Tray cleared — ${images.length} page${images.length > 1 ? 's' : ''} removed.`);
    setLightboxId(null);
  };

  /* ----- lightbox ----- */
  const lbIndex = lightboxId ? images.findIndex((im) => im.id === lightboxId) : -1;
  const lbImage = lbIndex >= 0 ? images[lbIndex] : null;

  const openLightbox = (id) => { lastFocus.current = document.activeElement; setLightboxId(id); SFX.tick(); };
  const closeLightbox = () => { setLightboxId(null); lastFocus.current?.focus?.(); };
  const navLightbox = (dir) => {
    if (!images.length || lbIndex < 0) return;
    setLightboxId(images[(lbIndex + dir + images.length) % images.length].id);
    SFX.flip();
  };
  const removeFromLightbox = () => {
    if (!lbImage) return;
    const rest = images.filter((im) => im.id !== lbImage.id);
    const nextId = rest[Math.min(lbIndex, rest.length - 1)]?.id ?? null;
    remove([lbImage.id], `“${lbImage.name}” removed.`);
    setLightboxId(nextId);
    if (!nextId) lastFocus.current?.focus?.();
  };

  useEffect(() => {
    if (lightboxId && !images.some((im) => im.id === lightboxId)) setLightboxId(null);
  }, [lightboxId, images]);

  useEffect(() => {
    if (!lightboxId) return undefined;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') closeLightbox(); return; }
      switch (e.key) {
        case 'Escape': closeLightbox(); break;
        case 'ArrowLeft': navLightbox(-1); break;
        case 'ArrowRight': navLightbox(1); break;
        case 'r': case 'R': rotateImage(lightboxId, e.shiftKey ? -1 : 1); break;
        case 'Delete': case 'Backspace': removeFromLightbox(); break;
        default: break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [lightboxId, images]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ----- convert ----- */
  const handleConvert = async () => {
    if (!canConvert) return;
    abortRef.current = false;
    setBusy(true);
    setProgress({ done: 0, total: images.length, name: '' });
    SFX.start();
    const snapImages = [...images];
    const snapSettings = { ...settings };
    const finalName = `${sanitizeFileName(settings.fileName)}.pdf`;
    try {
      const result = await generatePDF(snapImages, snapSettings, {
        onProgress: (done, total, name) => { setProgress({ done, total, name }); if (done > 0) SFX.page(); },
        isCancelled: () => abortRef.current
      });
      setLastPdf((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { ...result, name: finalName }; });
      triggerDownload(result.url, finalName);
      SFX.success();
      onSuccess(TOOL.id);
      notify('success', `PDF printed — ${result.pages} pages · ${formatBytes(result.size)}. Saved to your downloads.`);
    } catch (err) {
      if (err?.name === 'AbortError') { SFX.remove(); notify('info', 'Print job cancelled. Your pages are untouched.'); }
      else { console.error(err); SFX.error(); notify('danger', 'Could not build the PDF. Try a lower resolution or fewer very large images.'); }
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const workspace = (
    <>
      <UploadArea
        tool={TOOL} accept={ACCEPT_ATTR} onFiles={addFiles}
        compact={images.length > 0} fileDrag={fileDrag} importing={importing}
        title={images.length ? 'Drop more images, or click to browse' : 'Drop your images here'}
        formats={IMAGE_CHIPS}
        note="100% PRIVATE — FILES NEVER LEAVE YOUR BROWSER · ANIMATED GIFS USE FRAME 1"
      />
      <ImagePreview
        images={images} selected={selected}
        onToggleSelect={toggleSelect} onSelectAll={handleSelectAll}
        sort={sort} onSort={handleSort}
        thumbSize={thumbSize} onThumbSize={setThumbSize}
        onOpen={openLightbox} onRotate={rotateImage}
        onRemove={(id) => { const im = images.find((x) => x.id === id); remove([id], `“${im?.name || 'Page'}” removed.`); }}
        onMove={moveImage}
        dragId={dragId} onDragStart={setDragId} onDragEnter={handleDragEnter} onDragEnd={() => setDragId(null)}
        onBulkRotate={bulkRotate} onBulkRemove={bulkRemove}
        onClearSelection={() => setSelected(new Set())} onClearTray={clearTray}
      />
    </>
  );

  const side = (
    <PDFSettings
      settings={settings}
      onChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
      onReset={() => { setSettings(DEFAULT_SETTINGS); SFX.toggle(); notify('info', 'Print settings reset to defaults.'); }}
      firstImage={images[0] || null}
      count={images.length} totalBytes={totalBytes} estimate={estBytes}
      busy={busy} progress={progress} canConvert={canConvert}
      onConvert={handleConvert} onCancel={() => { abortRef.current = true; }}
      lastPdf={lastPdf}
      onDownloadAgain={() => { if (lastPdf) { triggerDownload(lastPdf.url, lastPdf.name); SFX.tick(); } }}
    />
  );

  return (
    <>
      <ToolShell
        tool={TOOL} navigate={navigate} fileDrag={fileDrag}
        workspace={workspace} side={side}
        action={{
          busy, progress, canConvert, onConvert: handleConvert,
          onCancel: () => { abortRef.current = true; },
          label: 'Convert to PDF',
          info: <><b>{images.length}</b> PAGES<br />~{formatBytes(estBytes)}</>
        }}
      />
      {lbImage && (
        <Lightbox
          image={lbImage} index={lbIndex} total={images.length}
          onClose={closeLightbox} onNav={navLightbox}
          onRotate={(dir) => rotateImage(lbImage.id, dir)}
          onMove={(dir) => moveImage(lbImage.id, dir)}
          onRemove={removeFromLightbox}
          onRename={(id, name) => setImages((prev) => prev.map((im) => (im.id === id ? { ...im, name } : im)))}
        />
      )}
    </>
  );
}