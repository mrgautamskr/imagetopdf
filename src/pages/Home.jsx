import { TOOL_LIST, classifyFiles } from '../utils/tools.jsx';
import { useFileIntake } from '../utils/useFileIntake.js';
import SFX from '../utils/sfx.js';

const LockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);
const ArrowIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
  </svg>
);
const CloudIcon = () => (
  <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" /><path d="M12 12v9" /><path d="m16 16-4-4-4 4" />
  </svg>
);

export default function Home({ navigate, notify, sessionStats, onHandoff }) {
  const handleDrop = (files) => {
    const toolId = classifyFiles(files);
    if (!toolId) {
      SFX.error();
      notify('warn', 'Those files are not supported. Try images, PDF or PPTX.');
      return;
    }
    const tool = TOOL_LIST.find((t) => t.id === toolId);
    SFX.drop();
    notify('info', `Routing your files to ${tool.name}…`);
    onHandoff(files, tool.path);
  };

  const fileDrag = useFileIntake(handleDrop);

  return (
    <main className="home">
      <section className="home-hero">
        <div className="eyebrow mono">LOCAL DOCUMENT STUDIO · NOTHING LEAVES YOUR DEVICE</div>
        <h1 className="home-title">
          Five tools. <span className="grad-text">One press.</span>
        </h1>
        <p className="home-sub">
          Convert images to PDF, merge documents, render pages as pictures, and move
          between PDF and PowerPoint — every job runs entirely inside your browser.
          Drop a file anywhere and the studio routes it to the right tool.
        </p>
        <div className="home-badges">
          <span className="chip"><span className="chip-dot" style={{ background: 'var(--yellow)' }} />∞ UNLIMITED FILES</span>
          <span className="chip"><span className="chip-dot" style={{ background: 'var(--green)' }} />0 UPLOADS</span>
          <span className="chip"><span className="chip-dot" style={{ background: 'var(--cyan)' }} />INSTANT DOWNLOADS</span>
        </div>
      </section>

      <section className="tool-grid" aria-label="Choose a tool">
        {TOOL_LIST.map((t, i) => {
          const used = sessionStats[t.id] || 0;
          return (
            <button
              key={t.id}
              type="button"
              className="tool-card"
              style={{ '--tool': t.hex, '--tool-soft': `${t.hex}22`, '--i': i }}
              onClick={() => { SFX.tick(); navigate(t.path); }}
            >
              <span className="tc-top">
                <span className="tc-icon">{t.icon(24)}</span>
                {used > 0 && <span className="tc-used mono">×{used} THIS SESSION</span>}
              </span>
              <span className="tc-name">{t.name}</span>
              <span className="tc-desc">{t.desc}</span>
              <span className="tc-chips">
                {t.chips.map((c) => <span key={c} className="chip">{c}</span>)}
              </span>
              <span className="tc-foot">
                <span className="tc-open">Open tool</span>
                <ArrowIcon />
              </span>
            </button>
          );
        })}
      </section>

      <section className="workflow">
        <div className="wf-step"><b className="mono">01</b><span>Choose a tool — or just drop a file anywhere.</span></div>
        <span className="wf-arrow">→</span>
        <div className="wf-step"><b className="mono">02</b><span>Arrange pages and tune the live settings.</span></div>
        <span className="wf-arrow">→</span>
        <div className="wf-step"><b className="mono">03</b><span>Press convert. Your file downloads instantly.</span></div>
      </section>

      <section className="privacy-panel">
        <span className="pp-lock"><LockIcon /></span>
        <div>
          <h3>Private by construction</h3>
          <p>
            There is no server here. Your documents are decoded, rearranged and re-encoded
            by your own browser, then handed straight back to you. Close the tab and they are gone.
          </p>
        </div>
        <span className="tech-line mono">REACT · JSPDF · PDF-LIB · PDF.JS · PPTXGENJS · JSZIP</span>
      </section>

      {fileDrag && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-frame">
            <span className="drop-ic"><CloudIcon /></span>
            <h2>Release — we'll pick the right tool</h2>
            <p className="mono">IMAGES → PDF · PDF → MERGE · PPTX → PDF</p>
          </div>
        </div>
      )}
    </main>
  );
}