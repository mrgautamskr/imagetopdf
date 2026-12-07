import { useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import UploadArea from './components/UploadArea.jsx';
import ImagePreview from './components/ImagePreview.jsx';
import PDFSettings from './components/PDFSettings.jsx';
import {
  generatePDF, isSupportedFile, uid, formatBytes, loadImage,
  sanitizeFileName, estimatePdfSize
} from './utils/pdfGenerator.js';
import './App.css';

/* ============================================================
   SFX · a tiny WebAudio synth. Every sound is tied to a visible
   event (drop, rotate, reorder, print tick, success). One header
   control mutes everything. Starts on by default.
   ============================================================ */
const SFX = (() => {
  let ctx = null, master = null, enabled = true;
  let lastPage = 0, lastFlip = 0;

  const ensure = () => {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  const env = (g, t, a, d, peak) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  };

  const tone = (freq, { type = 'sine', dur = 0.15, attack = 0.005, vol = 1, delay = 0, slide } = {}) => {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    env(g, t, attack, dur, vol);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + attack + dur + 0.05);
  };

  const noise = ({ dur = 0.12, vol = 0.5, delay = 0, freq = 1200, q = 1, type = 'bandpass' } = {}) => {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay;
    const len = Math.max(1, (dur * c.sampleRate) | 0);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); env(g, t, 0.004, dur, vol);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  };

  return {
    setEnabled(v) {
      enabled = v;
      if (master) master.gain.value = v ? 0.16 : 0;
    },
    drop() { noise({ dur: 0.14, vol: 0.5, freq: 300, type: 'lowpass' }); tone(150, { dur: 0.16, vol: 0.5, slide: 70 }); },
    tick() { tone(1400, { type: 'square', dur: 0.03, vol: 0.1 }); },
    flip() {
      const n = performance.now(); if (n - lastFlip < 120) return; lastFlip = n;
      noise({ dur: 0.09, vol: 0.28, freq: 2200 });
    },
    rotate() { tone(520, { type: 'triangle', dur: 0.07, vol: 0.32 }); tone(760, { delay: 0.06, type: 'triangle', dur: 0.07, vol: 0.28 }); },
    remove() { noise({ dur: 0.16, vol: 0.32, freq: 900 }); tone(300, { type: 'sawtooth', dur: 0.16, vol: 0.16, slide: 110 }); },
    start() { tone(220, { type: 'sawtooth', dur: 0.3, vol: 0.18, slide: 440 }); noise({ dur: 0.35, vol: 0.16, freq: 600 }); },
    page() {
      const n = performance.now(); if (n - lastPage < 90) return; lastPage = n;
      noise({ dur: 0.05, vol: 0.32, freq: 1600, q: 2 }); tone(880, { type: 'square', dur: 0.03, vol: 0.07 });
    },
    success() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { delay: i * 0.09, type: 'triangle', dur: 0.3, vol: 0.38 })); },
    error() { tone(180, { type: 'sawtooth', dur: 0.25, vol: 0.28 }); tone(140, { delay: 0.12, type: 'sawtooth', dur: 0.3, vol: 0.28 }); },
    toggle() { tone(900, { dur: 0.05, vol: 0.22 }); }
  };
})();

const DEFAULT_SETTINGS = {
  fileName: 'my-document',
  pageSize: 'a4',
  orientation: 'auto',
  margin: 10,
  fit: 'contain',
  quality: 0.85,
  resolution: 'balanced',
  background: '#ffffff',
  grayscale: false,
  pageNumbers: false
};

/* ---------- shared icons ---------- */
const Ic = ({ children, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const XIcon = (p) => <Ic {...p}><path d="M18 6 6 18M6 6l12 12" /></Ic>;
const CheckCircle = (p) => <Ic {...p}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></Ic>;
const InfoCircle = (p) => <Ic {...p}><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></Ic>;
const WarnTri = (p) => <Ic {...p}><path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z" /><path d="M12 9v4M12 17h.01" /></Ic>;
const ErrCircle = (p) => <Ic {...p}><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" /></Ic>;
const RotateCW = (p) => <Ic {...p}><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></Ic>;
const RotateCCW = (p) => <Ic {...p}><path d="M3 12a9 9 0 1 0 2.64-6.36" /><path d="M3 3v6h6" /></Ic>;
const ArrowL = (p) => <Ic {...p}><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></Ic>;
const ArrowR = (p) => <Ic {...p}><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></Ic>;
const ChevL = (p) => <Ic {...p}><path d="m15 18-6-6 6-6" /></Ic>;
const ChevR = (p) => <Ic {...p}><path d="m9 18 6-6-6-6" /></Ic>;
const TrashIcon = (p) => <Ic {...p}><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6M14 11v6" /></Ic>;
const LockIcon = (p) => <Ic {...p}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></Ic>;
const CloudIcon = (p) => <Ic {...p}><path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" /><path d="M12 12v9" /><path d="m16 16-4-4-4 4" /></Ic>;
const PrinterIcon = (p) => <Ic {...p}><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></Ic>;

/* ---------- decorative background ---------- */
const RegMark = ({ className }) => (
  <svg className={`regmark ${className}`} viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <circle cx="13" cy="13" r="7" />
    <circle cx="13" cy="13" r="2.5" />
    <path d="M13 0v9M13 17v9M0 13h9M17 13h9" />
  </svg>
);

const Background = () => (
  <div className="bg-stage" aria-hidden="true">
    <div className="aurora a-cyan" />
    <div className="aurora a-magenta" />
    <div className="aurora a-amber" />
    <div className="halftone" />
    <div className="grain" />
    <RegMark className="rm-tl" />
    <RegMark className="rm-tr" />
    <RegMark className="rm-bl" />
    <RegMark className="rm-br" />
  </div>
);

/* ---------- toasts ---------- */
const TOAST_ICONS = { success: CheckCircle, info: InfoCircle, warn: WarnTri, danger: ErrCircle };
const TOAST_COLORS = { success: 'var(--green)', info: 'var(--blue)', warn: 'var(--yellow)', danger: 'var(--red)' };

function Toasts({ toasts, onDismiss, onAction }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = TOAST_ICONS[t.type] || InfoCircle;
        return (
          <div key={t.id} className={`toast t-${t.type} ${t.leaving ? 'leaving' : ''}`}>
            <span className="toast-icon"><Icon size={17} /></span>
            <div className="toast-msg">{t.msg}</div>
            {t.action && (
              <button type="button" className="toast-action" onClick={() => onAction(t)}>
                {t.action.label}
              </button>
            )}
            <button type="button" className="toast-x ibtn" onClick={() => onDismiss(t.id)} aria-label="Dismiss notification">
              <XIcon size={13} />
            </button>
            <span className="toast-bar" style={{ background: TOAST_COLORS[t.type], animationDuration: `${t.duration}ms` }} />
          </div>
        );
      })}
    </div>
  );
}

/* ---------- lightbox / detail drawer ---------- */
function Lightbox({ image, index, total, onClose, onNav, onRotate, onMove, onRemove, onRename }) {
  const closeRef = useRef(null);
  useEffect(() => { closeRef.current?.focus(); }, []);

  const swap = image.rotation % 180 !== 0;
  const effW = swap ? image.height : image.width;
  const effH = swap ? image.width : image.height;
  const added = new Date(image.addedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={`Inspect ${image.name}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lb-panel">
        <button ref={closeRef} type="button" className="ibtn lb-close" onClick={onClose} aria-label="Close inspector">
          <XIcon />
        </button>

        <div className="lb-stage-wrap">
          <button type="button" className="lb-nav" onClick={() => onNav(-1)} aria-label="Previous page" disabled={total < 2}>
            <ChevL size={18} />
          </button>
          <div className="lb-stage">
            <img
              src={image.url}
              alt={image.name}
              style={{ transform: `rotate(${image.rotation}deg)` }}
            />
          </div>
          <button type="button" className="lb-nav" onClick={() => onNav(1)} aria-label="Next page" disabled={total < 2}>
            <ChevR size={18} />
          </button>
        </div>

        <aside className="lb-meta">
          <div className="lb-page">PAGE {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</div>

          <div className="field">
            <div className="field-head"><span>Page name</span></div>
            <input
              className="tinput"
              value={image.name}
              onChange={(e) => onRename(image.id, e.target.value)}
              aria-label="Rename page"
            />
          </div>

          <dl className="meta-list">
            <div className="meta-row"><dt>FORMAT</dt><dd>{(image.type || 'image').replace('image/', '').toUpperCase()}</dd></div>
            <div className="meta-row"><dt>SOURCE</dt><dd>{image.width} × {image.height} px</dd></div>
            <div className="meta-row"><dt>ON PAGE</dt><dd>{effW} × {effH} px{image.rotation ? ` · ${image.rotation}°` : ''}</dd></div>
            <div className="meta-row"><dt>FILE SIZE</dt><dd>{formatBytes(image.size)}</dd></div>
            <div className="meta-row"><dt>ADDED</dt><dd>{added}</dd></div>
          </dl>

          <div className="lb-controls">
            <button type="button" className="btn" onClick={() => onRotate(-1)} title="Rotate counter-clockwise"><RotateCCW /></button>
            <button type="button" className="btn" onClick={() => onRotate(1)} title="Rotate clockwise"><RotateCW /></button>
            <button type="button" className="btn" onClick={() => onMove(-1)} disabled={index === 0} title="Move one page earlier"><ArrowL /></button>
            <button type="button" className="btn" onClick={() => onMove(1)} disabled={index === total - 1} title="Move one page later"><ArrowR /></button>
          </div>

          <button type="button" className="btn btn-danger" onClick={onRemove}>
            <TrashIcon size={14} /> Remove this page
          </button>

          <div className="lb-keys">
            <kbd>←</kbd><kbd>→</kbd> navigate · <kbd>R</kbd> rotate · <kbd>Del</kbd> remove · <kbd>Esc</kbd> close
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ---------- mobile action bar ---------- */
function MobileBar({ count, estBytes, busy, progress, canConvert, onConvert, onCancel }) {
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  return (
    <div className="mbar">
      <div className="mbar-info"><b>{count}</b> PAGES<br />~{formatBytes(estBytes)}</div>
      {busy ? (
        <>
          <button type="button" className="btn btn-primary" disabled>
            <span className="fill" style={{ width: `${pct}%` }} />
            <span className="cb-label"><span className="spinner" /> {progress.done}/{progress.total}</span>
          </button>
          <button type="button" className="ibtn" onClick={onCancel} title="Cancel print job"><XIcon /></button>
        </>
      ) : (
        <button type="button" className="btn btn-primary" onClick={onConvert} disabled={!canConvert}>
          <PrinterIcon size={15} /> Convert to PDF
        </button>
      )}
    </div>
  );
}

/* ============================================================
   App
   ============================================================ */
export default function App() {
  const [images, setImages] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [sort, setSort] = useState('manual');
  const [thumbSize, setThumbSize] = useState(170);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [importing, setImporting] = useState(null);
  const [lastPdf, setLastPdf] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [lightboxId, setLightboxId] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [fileDrag, setFileDrag] = useState(false);

  /* ----- refs mirroring state, for listeners & cleanup ----- */
  const imagesRef = useRef(images); imagesRef.current = images;
  const toastsRef = useRef(toasts); toastsRef.current = toasts;
  const lastPdfRef = useRef(lastPdf); lastPdfRef.current = lastPdf;
  const addFilesRef = useRef(null);
  const abortRef = useRef(false);
  const stashRef = useRef(null);
  const undoToastId = useRef(null);
  const toastTimers = useRef(new Map());
  const lastFocus = useRef(null);

  const totalBytes = useMemo(() => images.reduce((s, im) => s + im.size, 0), [images]);
  const estBytes = useMemo(() => estimatePdfSize(images, settings), [images, settings]);
  const canConvert = images.length > 0 && !busy && !importing;

  /* ----- toasts ----- */
  const clearTimer = (key) => {
    const t = toastTimers.current.get(key);
    if (t) { clearTimeout(t); toastTimers.current.delete(key); }
  };

  const dismissToast = (id, expired = false) => {
    const t = toastsRef.current.find((x) => x.id === id);
    if (!t) return;
    if (expired) t.action?.onExpire?.();
    clearTimer(id);
    setToasts((prev) => prev.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    const leave = setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
      toastTimers.current.delete(`${id}:x`);
    }, 240);
    toastTimers.current.set(`${id}:x`, leave);
  };

  const pushToast = (type, msg, opts = {}) => {
    const id = uid();
    const duration = opts.duration ?? (opts.action ? 8000 : 4200);
    setToasts((prev) => {
      const next = [...prev, { id, type, msg, action: opts.action, duration }];
      while (next.length > 4) {
        const old = next.shift();
        clearTimer(old.id);
        old.action?.onExpire?.();
      }
      return next;
    });
    const timer = setTimeout(() => dismissToast(id, true), duration);
    toastTimers.current.set(id, timer);
    return id;
  };

  /* ----- undo-safe removal ----- */
  const purgeSpecific = (stash) => {
    if (stashRef.current === stash) stashRef.current = null;
    stash.items.forEach(({ item }) => URL.revokeObjectURL(item.url));
  };

  const purgeStash = () => {
    const s = stashRef.current;
    if (s) purgeSpecific(s);
  };

  const restoreStash = (stash) => {
    if (stashRef.current !== stash) return;
    stashRef.current = null;
    undoToastId.current = null;
    setImages((prev) => {
      const arr = [...prev];
      stash.items.forEach(({ item, index }) => arr.splice(Math.min(index, arr.length), 0, item));
      return arr;
    });
    SFX.drop();
    pushToast('success', 'Pages restored to the tray.');
  };

  const removeWithUndo = (ids, label) => {
    const idSet = new Set(ids);
    const removed = [];
    imagesRef.current.forEach((item, index) => {
      if (idSet.has(item.id)) removed.push({ item, index });
    });
    if (!removed.length) return;

    if (undoToastId.current) { dismissToast(undoToastId.current); undoToastId.current = null; }
    purgeStash();

    const stash = { items: removed };
    stashRef.current = stash;

    setImages((prev) => prev.filter((im) => !idSet.has(im.id)));
    setSelected((prev) => {
      const n = new Set(prev);
      ids.forEach((id) => n.delete(id));
      return n;
    });
    SFX.remove();
    undoToastId.current = pushToast('info', label, {
      action: {
        label: 'Undo',
        onClick: () => restoreStash(stash),
        onExpire: () => purgeSpecific(stash)
      }
    });
  };

  /* ----- importing files ----- */
  const addFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;

    const supported = files.filter(isSupportedFile);
    const rejected = files.length - supported.length;
    if (rejected > 0) {
      pushToast('warn', `${rejected} file${rejected > 1 ? 's' : ''} skipped — unsupported format (HEIC/TIFF can't be decoded in-browser).`);
    }
    if (!supported.length) { SFX.error(); return; }

    SFX.drop();
    setImporting((p) => (p ? { done: p.done, total: p.total + supported.length } : { done: 0, total: supported.length }));

    let added = 0, failed = 0;
    for (const file of supported) {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImage(url);
        const item = {
          id: uid(),
          url,
          name: file.name || 'pasted-image.png',
          size: file.size,
          type: file.type,
          width: img.naturalWidth || 1000,
          height: img.naturalHeight || 1000,
          rotation: 0,
          addedAt: Date.now()
        };
        setImages((prev) => [...prev, item]);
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

    if (added) {
      setSort('manual');
      pushToast('success', `${added} page${added > 1 ? 's' : ''} added to the tray.`);
    }
    if (failed) {
      SFX.error();
      pushToast('danger', `${failed} image${failed > 1 ? 's' : ''} couldn't be decoded.`);
    }
  };
  addFilesRef.current = addFiles;

  /* ----- global listeners: paste, file drag overlay, cleanup ----- */
  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files || [])];
      if (files.length) { e.preventDefault(); addFilesRef.current?.(files); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const enter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setFileDrag(true); };
    const over = (e) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setFileDrag(false); };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0; setFileDrag(false);
      if (e.dataTransfer.files?.length) addFilesRef.current?.(e.dataTransfer.files);
    };
    const end = () => { depth = 0; setFileDrag(false); };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('dragend', end);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('dragend', end);
    };
  }, []);

  useEffect(() => () => {
    imagesRef.current.forEach((im) => URL.revokeObjectURL(im.url));
    purgeStash();
    if (lastPdfRef.current) URL.revokeObjectURL(lastPdfRef.current.url);
    toastTimers.current.forEach((t) => clearTimeout(t));
    toastTimers.current.clear();
  }, []);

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
    const comparators = {
      'name-asc': (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      'name-desc': (a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }),
      'size-asc': (a, b) => a.size - b.size,
      'size-desc': (a, b) => b.size - a.size,
      newest: (a, b) => b.addedAt - a.addedAt
    };
    setImages((prev) => [...prev].sort(comparators[mode]));
    SFX.flip();
  };

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
    SFX.tick();
  };

  const handleSelectAll = (ids, all) => {
    setSelected((prev) => {
      const n = new Set(prev);
      ids.forEach((id) => (all ? n.delete(id) : n.add(id)));
      return n;
    });
    SFX.tick();
  };

  const bulkRotate = () => {
    setImages((prev) => prev.map((im) => (selected.has(im.id) ? { ...im, rotation: (im.rotation + 90) % 360 } : im)));
    SFX.rotate();
  };

  const bulkRemove = () => {
    const ids = images.filter((im) => selected.has(im.id)).map((im) => im.id);
    removeWithUndo(ids, `${ids.length} page${ids.length > 1 ? 's' : ''} removed.`);
  };

  const clearTray = () => {
    removeWithUndo(images.map((im) => im.id), `Tray cleared — ${images.length} page${images.length > 1 ? 's' : ''} removed.`);
    setLightboxId(null);
  };

  /* ----- lightbox ----- */
  const lbIndex = lightboxId ? images.findIndex((im) => im.id === lightboxId) : -1;
  const lbImage = lbIndex >= 0 ? images[lbIndex] : null;

  const openLightbox = (id) => {
    lastFocus.current = document.activeElement;
    setLightboxId(id);
    SFX.tick();
  };
  const closeLightbox = () => {
    setLightboxId(null);
    lastFocus.current?.focus?.();
  };
  const navLightbox = (dir) => {
    if (!images.length || lbIndex < 0) return;
    const next = (lbIndex + dir + images.length) % images.length;
    setLightboxId(images[next].id);
    SFX.flip();
  };
  const removeFromLightbox = () => {
    if (!lbImage) return;
    const rest = images.filter((im) => im.id !== lbImage.id);
    const nextId = rest[Math.min(lbIndex, rest.length - 1)]?.id ?? null;
    removeWithUndo([lbImage.id], `“${lbImage.name}” removed.`);
    setLightboxId(nextId);
    if (!nextId) lastFocus.current?.focus?.();
  };

  useEffect(() => {
    if (lightboxId && !images.some((im) => im.id === lightboxId)) setLightboxId(null);
  }, [lightboxId, images]);

  useEffect(() => {
    if (!lightboxId) return;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') {
        if (e.key === 'Escape') closeLightbox();
        return;
      }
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
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxId, images]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ----- settings ----- */
  const updateSettings = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    SFX.toggle();
    pushToast('info', 'Print settings reset to defaults.');
  };

  /* ----- sound toggle ----- */
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    SFX.setEnabled(!next);
    if (!next) SFX.toggle();
  };

  /* ----- the print job ----- */
  const triggerDownload = (url, name) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleConvert = async () => {
    if (!canConvert) return;
    abortRef.current = false;
    setBusy(true);
    setProgress({ done: 0, total: images.length, name: '' });
    SFX.start();

    const snapshotImages = [...images];
    const snapshotSettings = { ...settings };
    const finalName = `${sanitizeFileName(settings.fileName)}.pdf`;

    try {
      const result = await generatePDF(snapshotImages, snapshotSettings, {
        onProgress: (done, total, name) => {
          setProgress({ done, total, name });
          if (done > 0) SFX.page();
        },
        isCancelled: () => abortRef.current
      });
      setLastPdf((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url: result.url, size: result.size, pages: result.pages, name: finalName };
      });
      triggerDownload(result.url, finalName);
      SFX.success();
      pushToast('success', `PDF printed — ${result.pages} pages · ${formatBytes(result.size)}. Saved to your downloads.`);
    } catch (err) {
      if (err?.name === 'AbortError') {
        SFX.remove();
        pushToast('info', 'Print job cancelled. Your pages are untouched.');
      } else {
        console.error(err);
        SFX.error();
        pushToast('danger', 'Could not build the PDF. Try a lower resolution or fewer very large images.');
      }
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const downloadAgain = () => {
    if (!lastPdf) return;
    triggerDownload(lastPdf.url, lastPdf.name);
    SFX.tick();
  };

  /* ----- render ----- */
  return (
    <div className="app" id="top">
      <Background />

      <Header
        count={images.length}
        estBytes={estBytes}
        busy={busy}
        progress={progress}
        muted={muted}
        onToggleMute={toggleMute}
        onConvert={handleConvert}
        canConvert={canConvert}
      />

      <main className="shell">
        <section className="workspace">
          <div className="intro">
            <h1>
              Turn images into <span className="grad-text">one beautiful PDF.</span>
            </h1>
            <p className="intro-sub">
              Drop in unlimited JPG, PNG, WEBP, GIF, BMP and more. Arrange the pages,
              tune the print settings, and download a single polished document —
              all without anything leaving your device.
            </p>
            <div className="steps">
              <span><b>01</b> ADD</span><span className="step-arrow">→</span>
              <span><b>02</b> ARRANGE</span><span className="step-arrow">→</span>
              <span><b>03</b> PRINT</span>
            </div>
            <div className="badges">
              <span className="chip"><span className="chip-dot" style={{ background: 'var(--yellow)' }} />∞ UNLIMITED IMAGES</span>
              <span className="chip"><span className="chip-dot" style={{ background: 'var(--green)' }} />100% PRIVATE</span>
              <span className="chip"><span className="chip-dot" style={{ background: 'var(--cyan)' }} />INSTANT DOWNLOAD</span>
            </div>
          </div>

          <UploadArea
            onFiles={addFiles}
            compact={images.length > 0}
            fileDrag={fileDrag}
            importing={importing}
          />

          <ImagePreview
            images={images}
            selected={selected}
            onToggleSelect={toggleSelect}
            onSelectAll={handleSelectAll}
            sort={sort}
            onSort={handleSort}
            thumbSize={thumbSize}
            onThumbSize={setThumbSize}
            onOpen={openLightbox}
            onRotate={rotateImage}
            onRemove={(id) => {
              const im = images.find((x) => x.id === id);
              removeWithUndo([id], `“${im?.name || 'Page'}” removed.`);
            }}
            onMove={moveImage}
            dragId={dragId}
            onDragStart={setDragId}
            onDragEnter={handleDragEnter}
            onDragEnd={() => setDragId(null)}
            onBulkRotate={bulkRotate}
            onBulkRemove={bulkRemove}
            onClearSelection={() => setSelected(new Set())}
            onClearTray={clearTray}
          />
        </section>

        <aside className="side">
          <PDFSettings
            settings={settings}
            onChange={updateSettings}
            onReset={resetSettings}
            firstImage={images[0] || null}
            count={images.length}
            totalBytes={totalBytes}
            estimate={estBytes}
            busy={busy}
            progress={progress}
            canConvert={canConvert}
            onConvert={handleConvert}
            onCancel={() => { abortRef.current = true; }}
            lastPdf={lastPdf}
            onDownloadAgain={downloadAgain}
          />
        </aside>
      </main>

      <footer className="footer">
        <span className="mono footer-brand">IMAGE→PDF · PRINT STUDIO · {new Date().getFullYear()}</span>
        <span className="privacy">
          <span style={{ color: 'var(--green)', display: 'inline-flex' }}><LockIcon size={13} /></span>
          Your images never leave this device — everything runs in your browser.
        </span>
        <span className="cmyk">
          <span className="cmyk-dot" style={{ background: 'var(--cyan)' }} />C
          <span className="cmyk-dot" style={{ background: 'var(--magenta)' }} />M
          <span className="cmyk-dot" style={{ background: 'var(--yellow)' }} />Y
          <span className="cmyk-dot" style={{ background: 'var(--ink-600)', border: '1px solid var(--muted)' }} />K
          <span style={{ marginLeft: 8 }}>REACT · VITE · JSPDF</span>
        </span>
      </footer>

      <MobileBar
        count={images.length}
        estBytes={estBytes}
        busy={busy}
        progress={progress}
        canConvert={canConvert}
        onConvert={handleConvert}
        onCancel={() => { abortRef.current = true; }}
      />

      {fileDrag && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-frame">
            <span className="drop-ic"><CloudIcon size={52} /></span>
            <h2>Release to add pages</h2>
            <p className="mono">JPG · PNG · WEBP · GIF · BMP · AVIF · SVG</p>
          </div>
        </div>
      )}

      {lbImage && (
        <Lightbox
          image={lbImage}
          index={lbIndex}
          total={images.length}
          onClose={closeLightbox}
          onNav={navLightbox}
          onRotate={(dir) => rotateImage(lbImage.id, dir)}
          onMove={(dir) => moveImage(lbImage.id, dir)}
          onRemove={removeFromLightbox}
          onRename={(id, name) => setImages((prev) => prev.map((im) => (im.id === id ? { ...im, name } : im)))}
        />
      )}

      <Toasts
        toasts={toasts}
        onDismiss={(id) => dismissToast(id)}
        onAction={(t) => { t.action?.onClick?.(); dismissToast(t.id); }}
      />
    </div>
  );
}