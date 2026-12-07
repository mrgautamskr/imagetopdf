import { formatBytes } from '../utils/pdfGenerator';

const Ic = ({ children, size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const UpIcon = () => <Ic size={14}><path d="m18 15-6-6-6 6" /></Ic>;
const DownIcon = () => <Ic size={14}><path d="m6 9 6 6 6-6" /></Ic>;
const TrashIcon = () => <Ic size={14}><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6M14 11v6" /></Ic>;
const PdfGlyph = ({ hex, size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={hex} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6" /><path d="M9 13h6M9 17h4" />
  </svg>
);

/* Multi-document reorderable list (Merge PDF). */
export default function DocList({
  items, hex, onRemove, onMove,
  dragId, onDragStart, onDragEnter, onDragEnd,
  ranges, onRange, rangeErrors
}) {
  return (
    <div
      className="doc-list"
      onDragOver={(e) => { if (dragId) e.preventDefault(); }}
      onDrop={(e) => e.preventDefault()}
    >
      {items.map((it, i) => {
        const err = rangeErrors?.get(it.id);
        return (
          <article
            key={it.id}
            className={`doc-row ${dragId === it.id ? 'dragging' : ''}`}
            style={{ '--i': i % 10, '--tool': hex }}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-doc-id', it.id);
              e.dataTransfer.effectAllowed = 'move';
              onDragStart(it.id);
            }}
            onDragEnter={(e) => { e.preventDefault(); onDragEnter(it.id); }}
            onDragOver={(e) => { if (dragId) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
            onDrop={(e) => e.preventDefault()}
            onDragEnd={onDragEnd}
          >
            <span className="doc-idx mono">{String(i + 1).padStart(2, '0')}</span>
            <span className="doc-thumb">
              {it.thumb ? <img src={it.thumb} alt="" loading="lazy" /> : <PdfGlyph hex={hex} />}
            </span>
            <div className="doc-info">
              <div className="doc-name" title={it.name}>{it.name}</div>
              <div className="doc-meta mono">
                {it.pages} PAGE{it.pages > 1 ? 'S' : ''} · {formatBytes(it.size)}
              </div>
              {ranges && (
                <div className="range-wrap">
                  <input
                    className={`tinput range-input ${err ? 'bad' : ''}`}
                    value={it.range}
                    placeholder="All pages · or 1-3,5"
                    onChange={(e) => onRange(it.id, e.target.value)}
                    aria-label={`Page range for ${it.name}`}
                  />
                  {err && <div className="range-err mono">{err}</div>}
                </div>
              )}
            </div>
            <div className="doc-actions">
              <button type="button" className="ibtn" disabled={i === 0} onClick={() => onMove(it.id, -1)} title="Move earlier"><UpIcon /></button>
              <button type="button" className="ibtn" disabled={i === items.length - 1} onClick={() => onMove(it.id, 1)} title="Move later"><DownIcon /></button>
              <button type="button" className="ibtn danger" onClick={() => onRemove(it.id)} title="Remove (undo available)"><TrashIcon /></button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* Single-document card (PDF→Images, PDF→PPTX, PPTX→PDF). */
export function DocCard({ doc, hex, onRemove, metaLine, hint }) {
  return (
    <div className="doc-card" style={{ '--tool': hex }}>
      <span className="dc-thumb">
        {doc.thumb ? <img src={doc.thumb} alt="First page preview" /> : <PdfGlyph hex={hex} size={40} />}
      </span>
      <div className="dc-info">
        <div className="doc-name" title={doc.name}>{doc.name}</div>
        <div className="doc-meta mono">{metaLine}</div>
        <div className="dc-hint">{hint || 'Drop another file anywhere to replace this one.'}</div>
      </div>
      <button type="button" className="ibtn danger" onClick={onRemove} title="Remove document"><TrashIcon /></button>
    </div>
  );
}