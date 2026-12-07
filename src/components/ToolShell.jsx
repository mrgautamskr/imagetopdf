import { ConvertButton } from './Controls.jsx';

const BackIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5" /><path d="m12 19-7-7 7-7" />
  </svg>
);
const CloudIcon = () => (
  <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" /><path d="M12 12v9" /><path d="m16 16-4-4-4 4" />
  </svg>
);

export default function ToolShell({ tool, navigate, fileDrag, action, workspace, side }) {
  const pct = action?.progress?.total ? Math.round((action.progress.done / action.progress.total) * 100) : 0;

  return (
    <div className="tool-page" style={{ '--tool': tool.hex, '--tool-soft': `${tool.hex}22` }}>
      <div className="tool-head">
        <button type="button" className="back-link mono" onClick={() => navigate('/')}>
          <BackIcon /> ALL TOOLS
        </button>
        <div className="th-row">
          <span className="th-icon">{tool.icon(26)}</span>
          <div>
            <h1 className="tool-title">{tool.name}</h1>
            <p className="tool-desc">{tool.tag}</p>
          </div>
        </div>
      </div>

      <main className="shell tool-shell">
        <section className="workspace">{workspace}</section>
        <aside className="side">{side}</aside>
      </main>

      {action && (
        <div className="mbar">
          <div className="mbar-info">{action.info}</div>
          {action.busy ? (
            <button type="button" className="btn btn-primary" disabled>
              <span className="fill" style={{ width: `${pct}%` }} />
              <span className="cb-label"><span className="spinner" /> {action.progress.done}/{action.progress.total}</span>
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={action.onConvert} disabled={!action.canConvert}>
              {action.label}
            </button>
          )}
          {action.busy && (
            <button type="button" className="ibtn" onClick={action.onCancel} title="Cancel job">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          )}
        </div>
      )}

      {fileDrag && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-frame" style={{ borderColor: tool.hex, boxShadow: `0 0 60px ${tool.hex}44` }}>
            <span className="drop-ic" style={{ color: tool.hex }}><CloudIcon /></span>
            <h2>Release to add {tool.multi ? 'files' : 'your file'}</h2>
            <p className="mono">{tool.chips.join(' · ')}</p>
          </div>
        </div>
      )}
    </div>
  );
}