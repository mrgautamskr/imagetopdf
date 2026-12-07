import { formatBytes } from '../utils/pdfGenerator';

export default function ResultCard({ result, onDownload, label = 'Download again' }) {
  if (!result) return null;
  return (
    <div className="result-card">
      <span className="ok">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <div className="result-info">
        <div className="result-name" title={result.name}>{result.name}</div>
        <div className="result-meta mono">
          {result.pages != null && `${result.pages} ${result.unit || 'PAGES'} · `}
          {formatBytes(result.size)} · SAVED
        </div>
      </div>
      <button type="button" className="btn" onClick={onDownload} title={label}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" />
        </svg>
        Again
      </button>
    </div>
  );
}