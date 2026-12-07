import { useEffect, useRef } from 'react';
import { formatBytes } from '../utils/pdfGenerator';

const Ic = ({ children, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const XIcon = () => <Ic><path d="M18 6 6 18M6 6l12 12" /></Ic>;
const RotateCW = () => <Ic><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></Ic>;
const RotateCCW = () => <Ic><path d="M3 12a9 9 0 1 0 2.64-6.36" /><path d="M3 3v6h6" /></Ic>;
const ArrowL = () => <Ic><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></Ic>;
const ArrowR = () => <Ic><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></Ic>;
const ChevL = () => <Ic size={18}><path d="m15 18-6-6 6-6" /></Ic>;
const ChevR = () => <Ic size={18}><path d="m9 18 6-6-6-6" /></Ic>;
const TrashIcon = () => <Ic size={14}><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6M14 11v6" /></Ic>;

export default function Lightbox({
  image, index, total, onClose, onNav,
  onRotate, onMove, onRemove, onRename, mode = 'edit'
}) {
  const closeRef = useRef(null);
  useEffect(() => { closeRef.current?.focus(); }, []);

  const rotation = image.rotation || 0;
  const swap = rotation % 180 !== 0;
  const effW = swap ? image.height : image.width;
  const effH = swap ? image.width : image.height;
  const added = image.addedAt ? new Date(image.addedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
  const edit = mode === 'edit';

  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={`Inspect ${image.name}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lb-panel">
        <button ref={closeRef} type="button" className="ibtn lb-close" onClick={onClose} aria-label="Close inspector"><XIcon /></button>

        <div className="lb-stage-wrap">
          <button type="button" className="lb-nav" onClick={() => onNav(-1)} aria-label="Previous" disabled={total < 2}><ChevL /></button>
          <div className="lb-stage">
            <img src={image.url} alt={image.name} style={{ transform: `rotate(${rotation}deg)` }} />
          </div>
          <button type="button" className="lb-nav" onClick={() => onNav(1)} aria-label="Next" disabled={total < 2}><ChevR /></button>
        </div>

        <aside className="lb-meta">
          <div className="lb-page">{edit ? 'PAGE' : 'IMAGE'} {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</div>

          {edit ? (
            <div className="field">
              <div className="field-head"><span>Page name</span></div>
              <input className="tinput" value={image.name} onChange={(e) => onRename(image.id, e.target.value)} aria-label="Rename page" />
            </div>
          ) : (
            <div className="lb-filename" title={image.name}>{image.name}</div>
          )}

          <dl className="meta-list">
            {image.type && <div className="meta-row"><dt>FORMAT</dt><dd>{String(image.type).replace('image/', '').toUpperCase()}</dd></div>}
            <div className="meta-row"><dt>SOURCE</dt><dd>{image.width} × {image.height} px</dd></div>
            {edit && <div className="meta-row"><dt>ON PAGE</dt><dd>{effW} × {effH} px{rotation ? ` · ${rotation}°` : ''}</dd></div>}
            <div className="meta-row"><dt>FILE SIZE</dt><dd>{formatBytes(image.size)}</dd></div>
            {added && <div className="meta-row"><dt>ADDED</dt><dd>{added}</dd></div>}
          </dl>

          {edit && (
            <>
              <div className="lb-controls">
                <button type="button" className="btn" onClick={() => onRotate(-1)} title="Rotate counter-clockwise"><RotateCCW /></button>
                <button type="button" className="btn" onClick={() => onRotate(1)} title="Rotate clockwise"><RotateCW /></button>
                <button type="button" className="btn" onClick={() => onMove(-1)} disabled={index === 0} title="Move one page earlier"><ArrowL /></button>
                <button type="button" className="btn" onClick={() => onMove(1)} disabled={index === total - 1} title="Move one page later"><ArrowR /></button>
              </div>
              <button type="button" className="btn btn-danger" onClick={onRemove}><TrashIcon /> Remove this page</button>
            </>
          )}

          <div className="lb-keys">
            <kbd>←</kbd><kbd>→</kbd> navigate
            {edit && <> · <kbd>R</kbd> rotate · <kbd>Del</kbd> remove</>}
            {' '}· <kbd>Esc</kbd> close
          </div>
        </aside>
      </div>
    </div>
  );
}