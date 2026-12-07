import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Background from './components/Background.jsx';
import Header from './components/Header.jsx';
import Toasts from './components/Toasts.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Home from './pages/Home.jsx';
import SFX from './utils/sfx';
import { TOOLS } from './utils/tools.jsx';
import { uid } from './utils/pdfGenerator';
import './App.css';

/* Tool engines are heavy (pdf.js, pdf-lib, pptxgenjs, jszip).
   They are loaded only when their tool opens, so a failure in one
   engine can never take down the home page or the whole app. */
const ImageToPdf = lazy(() => import('./pages/ImageToPdf.jsx'));
const MergePdf = lazy(() => import('./pages/MergePdf.jsx'));
const PdfToImages = lazy(() => import('./pages/PdfToImages.jsx'));
const PdfToPptx = lazy(() => import('./pages/PdfToPptx.jsx'));
const PptxToPdf = lazy(() => import('./pages/PptxToPdf.jsx'));

const PAGES = {
  '/image-to-pdf': ImageToPdf,
  '/merge-pdf': MergePdf,
  '/pdf-to-images': PdfToImages,
  '/pdf-to-pptx': PdfToPptx,
  '/pptx-to-pdf': PptxToPdf
};

const PAGE_TITLES = {
  '/': 'DocPress Studio — Local Document Tools',
  '/image-to-pdf': 'Image → PDF · DocPress Studio',
  '/merge-pdf': 'Merge PDF · DocPress Studio',
  '/pdf-to-images': 'PDF → Images · DocPress Studio',
  '/pdf-to-pptx': 'PDF → PPTX · DocPress Studio',
  '/pptx-to-pdf': 'PPTX → PDF · DocPress Studio'
};

function normalizePath(raw) {
  let h = String(raw || '').replace(/^#/, '').trim();
  if (!h.startsWith('/')) h = `/${h}`;
  h = h.replace(/\/+$/, '');
  return h === '' ? '/' : h;
}
const getRoute = () => normalizePath(window.location.hash);

function ToolLoading({ tool }) {
  return (
    <div className="tool-page" style={{ '--tool': tool?.hex || '#00d5ff', '--tool-soft': `${tool?.hex || '#00d5ff'}22` }}>
      <div className="tool-head">
        <div className="th-row">
          <span className="th-icon"><span className="spinner" /></span>
          <div>
            <h1 className="tool-title">Loading {tool?.name || 'tool'}…</h1>
            <p className="tool-desc">Fetching the conversion engine for this tool.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(getRoute);
  const [muted, setMuted] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [sessionStats, setSessionStats] = useState({});

  /* Refs are the source of truth for toasts, so batches never go stale. */
  const toastsRef = useRef([]);
  const toastTimers = useRef(new Map());
  const handoffRef = useRef(null);
  const mutedRef = useRef(false);
  const lastErrorRef = useRef({ msg: '', at: 0 });

  const clearTimer = useCallback((key) => {
    const t = toastTimers.current.get(key);
    if (t) { clearTimeout(t); toastTimers.current.delete(key); }
  }, []);

  const dismissToast = useCallback((id, expired = false) => {
    const t = toastsRef.current.find((x) => x.id === id);
    if (!t || t.leaving) return;            // guard: never expire twice
    if (expired) t.action?.onExpire?.();
    clearTimer(id);

    const marked = toastsRef.current.map((x) => (x.id === id ? { ...x, leaving: true } : x));
    toastsRef.current = marked;
    setToasts(marked);

    const leave = setTimeout(() => {
      const filtered = toastsRef.current.filter((x) => x.id !== id);
      toastsRef.current = filtered;
      setToasts(filtered);
      toastTimers.current.delete(`${id}:x`);
    }, 240);
    toastTimers.current.set(`${id}:x`, leave);
  }, [clearTimer]);

  const pushToast = useCallback((type, msg, opts = {}) => {
    const id = uid();
    const duration = opts.duration ?? (opts.action ? 8000 : 4200);
    const toast = { id, type, msg, action: opts.action, duration };

    /* Eviction side effects run OUTSIDE the state updater. */
    const overflow = Math.max(0, toastsRef.current.length + 1 - 4);
    toastsRef.current.slice(0, overflow).forEach((old) => {
      clearTimer(old.id);
      old.action?.onExpire?.();
    });

    const next = [...toastsRef.current.slice(overflow), toast];
    toastsRef.current = next;
    setToasts(next);

    const timer = setTimeout(() => dismissToast(id, true), duration);
    toastTimers.current.set(id, timer);
    return id;
  }, [clearTimer, dismissToast]);

  /* ----- stable services (no identity churn for child effects) ----- */
  const navigate = useCallback((path) => {
    const target = normalizePath(path);
    if (getRoute() === target) window.scrollTo({ top: 0, behavior: 'smooth' });
    else window.location.hash = target;
  }, []);

  const handoff = useMemo(() => ({
    put: (files, path) => { handoffRef.current = files; navigate(path); },
    take: () => { const f = handoffRef.current; handoffRef.current = null; return f; }
  }), [navigate]);

  const onSuccess = useCallback((toolId) => {
    setSessionStats((s) => ({ ...s, [toolId]: (s[toolId] || 0) + 1 }));
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    SFX.setEnabled(!next);
    if (!next) SFX.toggle();
  }, []);

  /* ----- routing ----- */
  useEffect(() => {
    const onHash = () => {
      // Undo toasts belong to the page that created them; drop them on exit.
      toastsRef.current.filter((t) => t.action).forEach((t) => dismissToast(t.id));
      setRoute(getRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [dismissToast]);

  useEffect(() => {
    document.title = PAGE_TITLES[route] || PAGE_TITLES['/'];
  }, [route]);

  /* Surface async engine failures instead of dying silently. */
  useEffect(() => {
    const onRejection = (e) => {
      const err = e.reason;
      if (!err || err.name === 'AbortError') return;
      const msg = String(err.message || err);
      const now = Date.now();
      if (lastErrorRef.current.msg === msg && now - lastErrorRef.current.at < 4000) return;
      lastErrorRef.current = { msg, at: now };
      console.error('[DocPress] unhandled rejection:', err);
      pushToast('danger', `Engine error: ${msg}`);
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, [pushToast]);

  useEffect(() => () => {
    toastTimers.current.forEach((t) => clearTimeout(t));
    toastTimers.current.clear();
  }, []);

  const pageProps = useMemo(() => ({
    navigate, notify: pushToast, dismissToast, handoff, onSuccess
  }), [navigate, pushToast, dismissToast, handoff, onSuccess]);

  const currentTool = Object.values(TOOLS).find((t) => t.path === route);
  const Page = PAGES[route];

  return (
    <div className="app" id="top">
      <Background />
      <Header route={route} navigate={navigate} muted={muted} onToggleMute={toggleMute} />

      <ErrorBoundary
        key={route}
        toolName={currentTool?.name || 'This tool'}
        onHome={() => navigate('/')}
        onError={(err) => pushToast('danger', `Tool error: ${err.message || err}`)}
      >
        <Suspense fallback={<ToolLoading tool={currentTool} />}>
          {Page
            ? <Page {...pageProps} />
            : <Home navigate={navigate} notify={pushToast} sessionStats={sessionStats} onHandoff={handoff.put} />}
        </Suspense>
      </ErrorBoundary>

      <footer className="footer">
        <span className="mono footer-brand">DOCPRESS · LOCAL DOCUMENT STUDIO · {new Date().getFullYear()}</span>
        <span className="privacy">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          Your files never leave this device — everything runs in your browser.
        </span>
        <span className="cmyk">
          <span className="cmyk-dot" style={{ background: 'var(--cyan)' }} />C
          <span className="cmyk-dot" style={{ background: 'var(--magenta)' }} />M
          <span className="cmyk-dot" style={{ background: 'var(--yellow)' }} />Y
          <span className="cmyk-dot" style={{ background: 'var(--ink-600)', border: '1px solid var(--muted)' }} />K
          <span style={{ marginLeft: 8 }}>{currentTool ? currentTool.short : 'FIVE TOOLS'}</span>
        </span>
      </footer>

      <Toasts
        toasts={toasts}
        onDismiss={(id) => dismissToast(id)}
        onAction={(t) => { t.action?.onClick?.(); dismissToast(t.id); }}
      />
    </div>
  );
}