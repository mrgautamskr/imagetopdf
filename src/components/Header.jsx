import { useEffect, useState } from 'react';
import { TOOL_LIST } from '../utils/tools.jsx';

const SpeakerOn = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.4 5.6a9 9 0 0 1 0 12" />
  </svg>
);
const SpeakerOff = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 5 6 9H2v6h4l5 4V5Z" /><path d="m22 9-6 6" /><path d="m16 9 6 6" />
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

export default function Header({ route, navigate, muted, onToggleMute }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const current = TOOL_LIST.find((t) => t.path === route);

  return (
    <header className={`hdr ${scrolled ? 'scrolled' : ''}`}>
      <div className="hdr-inner">
        <div
          className="brand"
          role="link"
          tabIndex={0}
          aria-label="DocPress Studio — home"
          onClick={() => navigate('/')}
          onKeyDown={(e) => { if (e.key === 'Enter') navigate('/'); }}
        >
          <Logo />
          <div>
            <div className="brand-name">Doc<span>Press</span></div>
            <div className="brand-tag">LOCAL DOCUMENT STUDIO</div>
          </div>
        </div>

        <nav className="hdr-nav" aria-label="Tools">
          <button
            type="button"
            className={`nav-link ${route === '/' ? 'on' : ''}`}
            style={{ '--tool': '#31d98c' }}
            onClick={() => navigate('/')}
          >
            HOME
          </button>
          {TOOL_LIST.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`nav-link ${route === t.path ? 'on' : ''}`}
              style={{ '--tool': t.hex }}
              onClick={() => navigate(t.path)}
              aria-current={route === t.path ? 'page' : undefined}
            >
              {t.short}
            </button>
          ))}
        </nav>

        <div className="hdr-actions">
          {current && <span className="hdr-tool-chip mono" style={{ color: current.hex }}>{current.short}</span>}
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
        </div>
      </div>
    </header>
  );
}