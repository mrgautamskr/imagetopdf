import { useEffect, useState } from 'react';
import { formatBytes } from '../utils/pdfGenerator';

const SpeakerOn = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5 6 9H2v6h4l5 4V5Z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.4 5.6a9 9 0 0 1 0 12" />
  </svg>
);

const SpeakerOff = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5 6 9H2v6h4l5 4V5Z" />
    <path d="m22 9-6 6" />
    <path d="m16 9 6 6" />
  </svg>
);

const DownloadIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5" />
    <path d="M12 15V3" />
  </svg>
);

const Logo = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="1" y="1" width="30" height="30" rx="8" fill="#0d1420" stroke="rgba(146,168,210,.3)" />
    <g style={{ mixBlendMode: 'screen' }}>
      <circle cx="13" cy="13" r="6.5" fill="#00d5ff" fillOpacity="0.9" />
      <circle cx="19" cy="13" r="6.5" fill="#ff3d8e" fillOpacity="0.9" />
      <circle cx="16" cy="18.5" r="6.5" fill="#ffc42e" fillOpacity="0.9" />
    </g>
  </svg>
);

export default function Header({ count, estBytes, busy, progress, muted, onToggleMute, onConvert, canConvert }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const status = busy ? 'PRINTING' : count ? 'READY' : 'STANDBY';
  const statusClass = busy ? 'st-busy' : count ? 'st-ready' : 'st-idle';

  return (
    <header className={`hdr ${scrolled ? 'scrolled' : ''}`}>
      <div className="hdr-inner">
        <div
          className="brand"
          role="link"
          tabIndex={0}
          aria-label="ImageToPDF — back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          onKeyDown={(e) => { if (e.key === 'Enter') window.scrollTo({ top: 0, behavior: 'smooth' }); }}
        >
          <Logo />
          <div>
            <div className="brand-name">
              Image<span>ToPDF</span>
            </div>
            <div className="brand-tag">LOCAL PRINT STUDIO</div>
          </div>
        </div>

        <div className="hdr-stats" aria-live="polite">
          <span className={`status-dot ${statusClass}`} />
          <span>{status}</span>
          <span className="stat-sep">·</span>
          <span><b>{count}</b> PAGES</span>
          <span className="stat-sep">·</span>
          <span>~{formatBytes(estBytes)}</span>
        </div>

        <div className="hdr-actions">
          <button
            type="button"
            className={`sfx ${muted ? 'off' : ''}`}
            onClick={onToggleMute}
            aria-pressed={!muted}
            title={muted ? 'Unmute interface sounds' : 'Mute all sounds'}
          >
            {muted ? <SpeakerOff /> : <SpeakerOn />}
            <span>{muted ? 'SFX OFF' : 'SFX ON'}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary hdr-convert"
            onClick={onConvert}
            disabled={!canConvert}
          >
            {busy ? (
              <>
                <span className="spinner" /> Printing…
              </>
            ) : (
              <>
                <DownloadIcon /> Convert to PDF
              </>
            )}
          </button>
        </div>
      </div>

      {busy && (
        <div className="hdr-progress" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
      )}
    </header>
  );
}