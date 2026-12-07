import { useEffect, useMemo, useRef, useState } from 'react';
import ToolShell from '../components/ToolShell.jsx';
import UploadArea from '../components/UploadArea.jsx';
import DocList from '../components/DocList.jsx';
import ResultCard from '../components/ResultCard.jsx';
import { Group, TextField, SwitchRow, StatRow, ConvertButton } from '../components/Controls.jsx';
import SFX from '../utils/sfx';
import { useFileIntake } from '../utils/useFileIntake';
import { useTrash } from '../utils/useTrash';
import { TOOLS } from '../utils/tools.jsx';
import { readPdfMeta, mergePdfs, isPdfFile } from '../utils/pdfTools';
import { uid, formatBytes, sanitizeFileName, parsePageRange, triggerDownload } from '../utils/pdfGenerator';

const TOOL = TOOLS['merge-pdf'];

const EmptyDocs = () => (
  <div className="empty">
    <svg className="empty-illo" width="160" viewBox="0 0 160 96" fill="none" aria-hidden="true">
      <rect x="18" y="22" width="52" height="66" rx="5" transform="rotate(-9 44 55)" stroke="#ff3d8e" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 5" />
      <rect x="54" y="14" width="52" height="66" rx="5" stroke="#00d5ff" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 5" />
      <rect x="90" y="22" width="52" height="66" rx="5" transform="rotate(9 116 55)" stroke="#ffc42e" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 5" />
      <path d="M80 38v20M70 48h20" stroke="#8e99b0" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <h3>The bindery is empty</h3>
    <p>Drop two or more PDFs — reorder them, pick page ranges, and press merge.</p>
    <div className="empty-tips">
      <span><kbd>drag</kbd> reorder documents</span>
      <span><kbd>1-3,5</kbd> page ranges</span>
      <span><kbd>undo</kbd> after removals</span>
    </div>
  </div>
);

export default function MergePdf({ navigate, notify, dismissToast, handoff, onSuccess }) {
  const [items, setItems] = useState([]);
  const [fileName, setFileName] = useState('merged');
  const [pageNumbers, setPageNumbers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [importing, setImporting] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [dragId, setDragId] = useState(null);

  const itemsRef = useRef(items); itemsRef.current = items;
  const resultRef = useRef(lastResult); resultRef.current = lastResult;
  const addFilesRef = useRef(null);
  const abortRef = useRef(false);
  const mountedRef = useRef(true);

  const { remove } = useTrash(items, setItems, notify, dismissToast, 'Documents restored.');

  const rangeErrors = useMemo(() => {
    const map = new Map();
    for (const it of items) {
      try { parsePageRange(it.range, it.pages); }
      catch (e) { map.set(it.id, e.message); }
    }
    return map;
  }, [items]);

  const selectedPages = useMemo(() => items.reduce((s, it) => {
    try { return s + parsePageRange(it.range, it.pages).length; } catch { return s; }
  }, 0), [items]);

  const estBytes = useMemo(() => items.reduce((s, it) => {
    try {
      const n = parsePageRange(it.range, it.pages).length;
      return s + it.size * (n / Math.max(1, it.pages));
    } catch { return s; }
  }, 0), [items]);

  const canConvert = items.length > 0 && !busy && !importing && rangeErrors.size === 0;

  const addFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const pdfs = files.filter(isPdfFile);
    const rejected = files.length - pdfs.length;
    if (rejected > 0) notify('warn', `${rejected} file${rejected > 1 ? 's' : ''} skipped — this tool only accepts PDF.`);
    if (!pdfs.length) { SFX.error(); return; }

    SFX.drop();
    setImporting((p) => (p ? { done: p.done, total: p.total + pdfs.length } : { done: 0, total: pdfs.length }));

    let added = 0;
    for (const file of pdfs) {
      if (!mountedRef.current) break;
      try {
        const buffer = await file.arrayBuffer();
        const meta = await readPdfMeta(buffer);
        if (!mountedRef.current) break;
        setItems((prev) => [...prev, {
          id: uid(), name: file.name, size: file.size, buffer,
          pages: meta.pages, thumb: meta.thumb, range: ''
        }]);
        added++;
      } catch (err) {
        SFX.error();
        notify('danger', `“${file.name}”: ${err?.message || 'could not be read as a PDF.'}`);
      }
      setImporting((p) => {
        if (!p) return p;
        const done = p.done + 1;
        return done >= p.total ? null : { ...p, done };
      });
    }
    if (added) notify('success', `${added} document${added > 1 ? 's' : ''} added to the bindery.`);
  };
  addFilesRef.current = addFiles;

  const fileDrag = useFileIntake(addFiles);

  useEffect(() => {
    mountedRef.current = true;
    const pending = handoff.take();
    if (pending) addFilesRef.current?.(pending);
    return () => {
      mountedRef.current = false;
      if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const moveItem = (id, dir) => {
    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === id);
      const to = from + dir;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return arr;
    });
    SFX.flip();
  };

  const handleDragEnter = (overId) => {
    if (!dragId || dragId === overId) return;
    setItems((prev) => {
      const from = prev.findIndex((i) => i.id === dragId);
      const to = prev.findIndex((i) => i.id === overId);
      if (from < 0 || to < 0 || from === to) return prev;
      const arr = [...prev];
      const [m] = arr.splice(from, 1);
      arr.splice(to, 0, m);
      return arr;
    });
    SFX.flip();
  };

  const sortByName = (dir) => {
    setItems((prev) => [...prev].sort((a, b) => dir * a.name.localeCompare(b.name, undefined, { numeric: true })));
    SFX.flip();
  };
  const reverse = () => { setItems((prev) => [...prev].reverse()); SFX.flip(); };

  const handleConvert = async () => {
    if (!canConvert) return;
    abortRef.current = false;
    setBusy(true);
    setProgress({ done: 0, total: items.length, name: '' });
    SFX.start();
    const finalName = `${sanitizeFileName(fileName)}.pdf`;
    try {
      const result = await mergePdfs([...items], { pageNumbers }, {
        onProgress: (done, total, name) => { setProgress({ done, total, name }); if (done > 0) SFX.page(); },
        isCancelled: () => abortRef.current
      });
      setLastResult((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { ...result, name: finalName }; });
      triggerDownload(result.url, finalName);
      SFX.success();
      onSuccess(TOOL.id);
      notify('success', `Bound ${result.pages} pages from ${items.length} documents · ${formatBytes(result.size)}.`);
    } catch (err) {
      if (err?.name === 'AbortError') { SFX.remove(); notify('info', 'Merge cancelled. Your documents are untouched.'); }
      else { console.error(err); SFX.error(); notify('danger', err?.message || 'Merge failed. Check the files and try again.'); }
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const workspace = (
    <>
      <UploadArea
        tool={TOOL} accept={TOOL.accept} onFiles={addFiles}
        compact={items.length > 0} fileDrag={fileDrag} importing={importing}
        title={items.length ? 'Add more PDFs' : 'Drop PDFs to bind them'}
        formats={[{ label: 'PDF ONLY' }, { label: 'UNLIMITED FILES' }, { label: 'PAGE RANGES' }]}
        note="100% PRIVATE — DOCUMENTS NEVER LEAVE YOUR BROWSER"
      />
      {items.length === 0 ? <div className="tray"><EmptyDocs /></div> : (
        <div className="tray">
          <div className="tray-head">
            <div className="tray-title">
              BINDERY
              <span className="count-pill">{items.length}</span>
              <span className="mono tray-size">{selectedPages} PAGES SELECTED</span>
            </div>
            <div className="tray-tools">
              <button type="button" className="btn list-btn" onClick={() => sortByName(1)} title="Sort by name A→Z">A→Z</button>
              <button type="button" className="btn list-btn" onClick={() => sortByName(-1)} title="Sort by name Z→A">Z→A</button>
              <button type="button" className="btn list-btn" onClick={reverse} title="Reverse order">REVERSE</button>
              <button
                type="button" className="btn btn-danger list-btn"
                onClick={() => remove(items.map((i) => i.id), `Bindery cleared — ${items.length} documents removed.`)}
              >
                CLEAR
              </button>
            </div>
          </div>
          <DocList
            items={items} hex={TOOL.hex}
            onRemove={(id) => { const it = items.find((x) => x.id === id); remove([id], `“${it?.name || 'Document'}” removed.`); }}
            onMove={moveItem}
            dragId={dragId} onDragStart={setDragId} onDragEnter={handleDragEnter} onDragEnd={() => setDragId(null)}
            ranges onRange={(id, range) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, range } : i)))}
            rangeErrors={rangeErrors}
          />
        </div>
      )}
    </>
  );

  const side = (
    <div className="panel">
      <div className="panel-head"><span className="panel-title">{TOOL.panelTitle}</span></div>
      <StatRow stats={[
        { label: 'DOCUMENTS', value: items.length },
        { label: 'PAGES OUT', value: selectedPages },
        { label: 'EST. OUTPUT', value: `~${formatBytes(estBytes)}` }
      ]} />
      <fieldset className="settings-body" disabled={busy}>
        <Group label="OUTPUT FILE" first>
          <TextField label={null} value={fileName} onChange={setFileName} suffix=".pdf" placeholder="merged" />
        </Group>
        <Group label="FINISHING">
          <SwitchRow label="Page numbers" hint="Stamps “1 / N” at the foot of the merged PDF" checked={pageNumbers} onChange={setPageNumbers} />
        </Group>
        <Group label="PAGE RANGES">
          <p className="panel-note">
            Each document row accepts a range like <span className="mono">1-3,5</span>.
            Leave it empty to take every page. Order in the list = order in the PDF.
          </p>
          {rangeErrors.size > 0 && (
            <p className="panel-note warn mono">{rangeErrors.size} RANGE{rangeErrors.size > 1 ? 'S' : ''} NEED FIXING BEFORE MERGE.</p>
          )}
        </Group>
      </fieldset>
      <div className="convert-zone">
        <ConvertButton
          busy={busy} progress={progress} canConvert={canConvert}
          onConvert={handleConvert} onCancel={() => { abortRef.current = true; }}
          label="Merge PDFs" count={items.length} countLabel="doc"
        />
        {!items.length && !busy && <p className="convert-hint mono">ADD AT LEAST ONE PDF TO START BINDING.</p>}
        {!busy && <ResultCard result={lastResult} onDownload={() => { if (lastResult) { triggerDownload(lastResult.url, lastResult.name); SFX.tick(); } }} />}
      </div>
    </div>
  );

  return (
    <ToolShell
      tool={TOOL} navigate={navigate} fileDrag={fileDrag}
      workspace={workspace} side={side}
      action={{
        busy, progress, canConvert, onConvert: handleConvert,
        onCancel: () => { abortRef.current = true; },
        label: 'Merge PDFs',
        info: <><b>{items.length}</b> DOCS<br />{selectedPages} PAGES OUT</>
      }}
    />
  );
}