import { useRef } from 'react';
import { ACCEPT_ATTR } from '../utils/pdfGenerator';

const PlusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const LockIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const Illustration = () => (
  <svg className="illo" viewBox="0 0 232 128" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="illo-arrow" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#00d5ff" />
        <stop offset="1" stopColor="#ff3d8e" />
      </linearGradient>
    </defs>
    <g className="f1">
      <rect x="14" y="34" width="64" height="50" rx="6" transform="rotate(-8 46 59)" fill="#111a29" stroke="#00d5ff" strokeOpacity="0.65" strokeWidth="1.5" />
      <circle cx="34" cy="48" r="4" transform="rotate(-8 46 59)" fill="#00d5ff" fillOpacity="0.8" />
      <path d="M22 70l12-12 9 8 7-6 12 10" transform="rotate(-8 46 59)" stroke="#00d5ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.8" />
    </g>
    <g className="f2">
      <rect x="48" y="26" width="64" height="50" rx="6" fill="#111a29" stroke="#ff3d8e" strokeOpacity="0.7" strokeWidth="1.5" />
      <circle cx="66" cy="42" r="4.5" fill="#ff3d8e" fillOpacity="0.85" />
      <path d="M54 68l14-14 10 9 8-7 14 12" stroke="#ff3d8e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.85" />
    </g>
    <g className="f3">
      <rect x="82" y="34" width="64" height="50" rx="6" transform="rotate(7 114 59)" fill="#111a29" stroke="#ffc42e" strokeOpacity="0.7" strokeWidth="1.5" />
      <circle cx="100" cy="50" r="4" transform="rotate(7 114 59)" fill="#ffc42e" fillOpacity="0.85" />
      <path d="M88 76l13-13 9 8 8-7 13 11" transform="rotate(7 114 59)" stroke="#ffc42e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.85" />
    </g>
    <path d="M156 60h26m0 0-8-8m8 8-8 8" stroke="url(#illo-arrow)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <g className="f2">
      <path d="M192 26h22l12 12v60a4 4 0 0 1-4 4h-30a4 4 0 0 1-4-4V30a4 4 0 0 1 4-4Z" fill="#f4efe4" />
      <path d="M214 26v12h12Z" fill="#d8d2c2" />
      <path d="M196 52h22M196 60h22M196 68h14" stroke="#8e99b0" strokeWidth="2" strokeLinecap="round" />
      <circle cx="197" cy="88" r="2.6" fill="#00d5ff" />
      <circle cx="204" cy="88" r="2.6" fill="#ff3d8e" />
      <circle cx="211" cy="88" r="2.6" fill="#ffc42e" />
      <circle cx="218" cy="88" r="2.6" fill="#1a2236" />
    </g>
  </svg>
);

const FORMAT_CHIPS = [
  ['JPG', '--yellow'], ['PNG', '--cyan'], ['WEBP', '--magenta'], ['GIF', '--green'],
  ['BMP', '--blue'], ['AVIF', '--violet'], ['SVG', '--orange']
];

export default function UploadArea({ onFiles, compact, fileDrag, importing }) {
  const inputRef = useRef(null);

  const openPicker = () => inputRef.current?.click();

  return (
    <section
      className={`dropzone ${compact ? 'compact' : ''} ${fileDrag ? 'drag' : ''}`}
      role="button"
      tabIndex={0}
      aria-label="Add images — click to browse, or drop files anywhere on the page"
      onClick={openPicker}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } }}
    >
      <svg className="ants" aria-hidden="true">
        <defs>
          <linearGradient id="dzgrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#00d5ff" />
            <stop offset="0.5" stopColor="#b48bff" />
            <stop offset="1" stopColor="#ff3d8e" />
          </linearGradient>
        </defs>
        <rect
          style={{ x: '1.5px', y: '1.5px', width: 'calc(100% - 3px)', height: 'calc(100% - 3px)', rx: '16.5px' }}
          fill="none"
          stroke="url(#dzgrad)"
          strokeWidth="1.6"
          strokeDasharray="7 8"
        />
      </svg>

      <span className="crop tl" /><span className="crop tr" />
      <span className="crop bl" /><span className="crop br" />

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        multiple
        hidden
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }}
      />

      {compact ? (
        <>
          <span className="dz-plus"><PlusIcon /></span>
          <div>
            <div className="dz-title">Drop more images, or click to browse</div>
            <div className="dz-sub">Unlimited files · paste works too — <kbd>Ctrl</kbd> + <kbd>V</kbd></div>
          </div>
          {importing && (
            <span className="importing-chip mono">
              <span className="spinner" /> LOADING {importing.done}/{importing.total}
            </span>
          )}
        </>
      ) : (
        <>
          <Illustration />
          <h2 className="dz-title">Drop your images here</h2>
          <p className="dz-sub">
            or <span className="browse">browse files</span> · paste from clipboard with <kbd>Ctrl</kbd> + <kbd>V</kbd>
          </p>
          <div className="fmt-chips">
            {FORMAT_CHIPS.map(([label, hue]) => (
              <span key={label} className="chip" style={{ color: `var(${hue})` }}>{label}</span>
            ))}
            <span className="chip">+ MORE</span>
          </div>
          {importing ? (
            <div className="dz-note">
              <span className="importing-chip mono">
                <span className="spinner" /> LOADING {importing.done}/{importing.total}
              </span>
            </div>
          ) : (
            <div className="dz-note">
              <span style={{ color: 'var(--green)', display: 'inline-flex' }}><LockIcon /></span>
              100% PRIVATE — FILES NEVER LEAVE YOUR BROWSER · ANIMATED GIFS USE FRAME 1
            </div>
          )}
        </>
      )}
    </section>
  );
}