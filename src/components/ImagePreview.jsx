import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../utils/pdfGenerator';

/* ---------- tiny icon set ---------- */
const Ic = ({ children, size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const RotateIcon = (p) => <Ic {...p}><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></Ic>;
const TrashIcon = (p) => <Ic {...p}><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6M14 11v6" /></Ic>;
const EyeIcon = (p) => <Ic {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></Ic>;
const LeftIcon = (p) => <Ic {...p}><path d="m15 18-6-6 6-6" /></Ic>;
const RightIcon = (p) => <Ic {...p}><path d="m9 18 6-6-6-6" /></Ic>;
const XIcon = (p) => <Ic {...p}><path d="M18 6 6 18M6 6l12 12" /></Ic>;
const SearchIcon = (p) => <Ic {...p}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></Ic>;
const GridIcon = ({ size = 14 }) => <Ic size={size}><path d="M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z" /></Ic>;
const InfoIcon = (p) => <Ic {...p}><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></Ic>;

const FORMAT_HUES = {
  jpg: 'yellow', jpeg: 'yellow', jfif: 'yellow', pjpeg: 'yellow',
  png: 'cyan', webp: 'magenta', gif: 'green', bmp: 'blue',
  avif: 'violet', svg: 'orange', ico: 'blue'
};

function extOf(img) {
  const raw = (img.type?.split('/')[1] || img.name.split('.').pop() || 'img').toLowerCase();
  return raw.replace('svg+xml', 'svg').replace('x-icon', 'ico').replace('vnd.microsoft.icon', 'ico');
}

const EmptyTray = () => (
  <div className="empty">
    <svg className="empty-illo" width="160" viewBox="0 0 160 96" fill="none" aria-hidden="true">
      <rect x="18" y="22" width="52" height="66" rx="5" transform="rotate(-9 44 55)" stroke="#00d5ff" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 5" />
      <rect x="54" y="14" width="52" height="66" rx="5" stroke="#ff3d8e" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 5" />
      <rect x="90" y="22" width="52" height="66" rx="5" transform="rotate(9 116 55)" stroke="#ffc42e" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 5" />
      <path d="M80 38v20M70 48h20" stroke="#8e99b0" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <h3>The page tray is empty</h3>
    <p>Add images above — every image becomes one page, in the order you arrange here.</p>
    <div className="empty-tips">
      <span><kbd>drag</kbd> reorder pages</span>
      <span><kbd>click</kbd> inspect a page</span>
      <span><kbd>Ctrl</kbd>+<kbd>V</kbd> paste images</span>
    </div>
  </div>
);

export default function ImagePreview({
  images, selected, onToggleSelect, onSelectAll,
  sort, onSort, thumbSize, onThumbSize,
  onOpen, onRotate, onRemove, onMove,
  dragId, onDragStart, onDragEnter, onDragEnd,
  onBulkRotate, onBulkRemove, onClearSelection, onClearTray
}) {
  const [query, setQuery] = useState('');
  const selectAllRef = useRef(null);

  useEffect(() => {
    if (images.length < 8 && query) setQuery('');
  }, [images.length, query]);

  if (!images.length) return <div className="tray" id="tray"><EmptyTray /></div>;

  const q = query.trim().toLowerCase();
  const visible = q ? images.filter((im) => im.name.toLowerCase().includes(q)) : images;
  const indexOf = new Map(images.map((im, i) => [im.id, i]));
  const totalBytes = images.reduce((s, im) => s + im.size, 0);

  let selectedCount = 0;
  images.forEach((im) => { if (selected.has(im.id)) selectedCount++; });

  const visibleIds = visible.map((im) => im.id);
  const allSelected = visible.length > 0 && visibleIds.every((id) => selected.has(id));
  const someSelected = visibleIds.some((id) => selected.has(id));
  if (selectAllRef.current) {
    selectAllRef.current.indeterminate = someSelected && !allSelected;
  }

  const sizePct = ((thumbSize - 140) / (240 - 140)) * 100;

  return (
    <div className="tray" id="tray">
      <div className="tray-head">
        <input
          ref={selectAllRef}
          type="checkbox"
          className="cbx"
          checked={allSelected}
          onChange={() => onSelectAll(visibleIds, allSelected)}
          aria-label="Select all shown pages"
          title="Select all shown pages"
        />
        <div className="tray-title">
          PAGE TRAY
          <span className="count-pill">{images.length}</span>
          <span className="mono tray-size">{formatBytes(totalBytes)}</span>
        </div>

        <div className="tray-tools">
          {images.length >= 8 && (
            <div className="filter-box">
              <span className="filter-ic"><SearchIcon size={13} /></span>
              <input
                className="tinput"
                placeholder="Find page…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filter pages by name"
              />
            </div>
          )}
          <select className="select sort-select" value={sort} onChange={(e) => onSort(e.target.value)} aria-label="Sort pages">
            <option value="manual">Custom order</option>
            <option value="name-asc">Name A → Z</option>
            <option value="name-desc">Name Z → A</option>
            <option value="size-desc">Largest first</option>
            <option value="size-asc">Smallest first</option>
            <option value="newest">Newest first</option>
          </select>
          <div className="size-ctl" title="Thumbnail size">
            <GridIcon size={11} />
            <input
              type="range" min="140" max="240" step="10"
              value={thumbSize}
              style={{ '--fill': `${sizePct}%` }}
              onChange={(e) => onThumbSize(Number(e.target.value))}
              aria-label="Thumbnail size"
            />
            <GridIcon size={16} />
          </div>
          <button type="button" className="ibtn danger" onClick={onClearTray} title="Clear the whole tray (undo available)">
            <TrashIcon />
          </button>
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="bulkbar">
          <b>{selectedCount} selected</b>
          <button type="button" className="btn" onClick={onBulkRotate}><RotateIcon size={13} /> Rotate</button>
          <button type="button" className="btn btn-danger" onClick={onBulkRemove}><TrashIcon size={13} /> Remove</button>
          <button type="button" className="ibtn" onClick={onClearSelection} title="Clear selection"><XIcon /></button>
        </div>
      )}

      {q && (
        <div className="filter-note mono">
          <InfoIcon size={12} />
          SHOWING {visible.length} OF {images.length} — THE PDF STILL PRINTS ALL {images.length} PAGES · REORDER OFF WHILE FILTERING
        </div>
      )}

      {visible.length === 0 ? (
        <div className="no-match">
          No pages match “{query}”.
          <button type="button" className="btn btn-ghost" onClick={() => setQuery('')}>Clear filter</button>
        </div>
      ) : (
        <div
          className="grid"
          style={{ '--thumb': `${thumbSize}px` }}
          onDragOver={(e) => { if (dragId) e.preventDefault(); }}
          onDrop={(e) => e.preventDefault()}
        >
          {visible.map((img, vi) => {
            const index = indexOf.get(img.id);
            const ext = extOf(img);
            const hue = FORMAT_HUES[ext] || 'blue';
            const isSel = selected.has(img.id);
            return (
              <article
                key={img.id}
                className={`card ${isSel ? 'selected' : ''} ${dragId === img.id ? 'dragging' : ''}`}
                style={{ '--i': vi % 12 }}
                draggable={!q}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-page-id', img.id);
                  e.dataTransfer.effectAllowed = 'move';
                  onDragStart(img.id);
                }}
                onDragEnter={(e) => { e.preventDefault(); onDragEnter(img.id); }}
                onDragOver={(e) => { if (dragId) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
                onDrop={(e) => e.preventDefault()}
                onDragEnd={onDragEnd}
              >
                <div
                  className="thumb"
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${img.name}`}
                  onClick={() => onOpen(img.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') onOpen(img.id); }}
                >
                  <img
                    src={img.url}
                    alt={img.name}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    style={{ transform: `rotate(${img.rotation}deg)` }}
                  />
                  <span className="page-chip">{String(index + 1).padStart(2, '0')}</span>
                  <span className={`fmt fmt-${hue}`}>{ext.toUpperCase()}</span>
                  {img.rotation !== 0 && <span className="rot-chip mono">{img.rotation}°</span>}
                  <label className="pick" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="cbx"
                      checked={isSel}
                      onChange={() => onToggleSelect(img.id)}
                      aria-label={`Select ${img.name}`}
                    />
                  </label>
                </div>

                <div className="card-info">
                  <div className="card-name" title={img.name}>{img.name}</div>
                  <div className="card-meta">
                    <span>{img.width}×{img.height}</span>
                    <span>·</span>
                    <span>{formatBytes(img.size)}</span>
                  </div>
                </div>

                <div className="card-actions">
                  <button type="button" className="ibtn" disabled={index === 0} onClick={() => onMove(img.id, -1)} title="Move one page earlier"><LeftIcon size={14} /></button>
                  <button type="button" className="ibtn" disabled={index === images.length - 1} onClick={() => onMove(img.id, 1)} title="Move one page later"><RightIcon size={14} /></button>
                  <span className="spacer" />
                  <button type="button" className="ibtn" onClick={() => onRotate(img.id, 1)} title="Rotate 90°"><RotateIcon size={14} /></button>
                  <button type="button" className="ibtn" onClick={() => onOpen(img.id)} title="Inspect page"><EyeIcon size={14} /></button>
                  <button type="button" className="ibtn danger" onClick={() => onRemove(img.id)} title="Remove page (undo available)"><TrashIcon size={14} /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}