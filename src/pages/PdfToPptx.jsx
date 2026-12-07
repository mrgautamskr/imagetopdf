import { useEffect, useMemo, useRef, useState } from 'react';
import ToolShell from '../components/ToolShell.jsx';
import UploadArea from '../components/UploadArea.jsx';
import { DocCard } from '../components/DocList.jsx';
import ResultCard from '../components/ResultCard.jsx';
import { Group, Seg, SliderField, TextField, SelectField, Swatches, StatRow, ConvertButton } from '../components/Controls.jsx';
import SFX from '../utils/sfx.js';
import { useFileIntake } from '../utils/useFileIntake.js';
import { TOOLS } from '../utils/tools.jsx';
import { readPdfMeta, pdfToPptx, isPdfFile } from '../utils/pdfTools.js';
import { uid, formatBytes, sanitizeFileName, parsePageRange, triggerDownload, RENDER_SIZES } from '../utils/pdfGenerator.js';

const TOOL = TOOLS['pdf-to-pptx'];

export default function PdfToPptx({ navigate, notify, handoff, onSuccess }) {
  const [doc, setDoc] = useState(null);
  const [settings, setSettings] = useState({
    fileName: 'presentation', slideSize: 'match', resolution: 'hd', quality: 0.85, range: '', background: '#ffffff'
  });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [importing, setImporting] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const resultRef = useRef(lastResult); resultRef.current = lastResult;
  const addFilesRef = useRef(null);
  const abortRef = useRef(false);
  const mountedRef = useRef(true);

  const rangeError = useMemo(() => {
    if (!doc) return null;
    try { parsePageRange(settings.range, doc.pages); return null; }
    catch (e) { return e.message; }
  }, [doc, settings.range]);

  const outCount = useMemo(() => {
    if (!doc) return 0;
    try { return parsePageRange(settings.range, doc.pages).length; } catch { return 0; }
  }, [doc, settings.range]);

  const canConvert = !!doc && !busy && !importing && !rangeError;

  const addFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const pdf = files.find(isPdfFile);
    if (!pdf) { SFX.error(); notify('warn', 'This tool accepts a single PDF file.'); return; }
    if (files.length > 1) notify('info', 'One document at a time here — using the first PDF.');

    SFX.drop();
    setImporting(true);
    try {
      const buffer = await pdf.arrayBuffer();
      const meta = await readPdfMeta(buffer);
      if (!mountedRef.current) return;
      setDoc({ id: uid(), name: pdf.name, size: pdf.size, buffer, pages: meta.pages, thumb: meta.thumb });
      setSettings((s) => ({ ...s, fileName: sanitizeFileName(pdf.name), range: '' }));
      notify('success', `“${pdf.name}” loaded — ${meta.pages} pages will become slides.`);
    } catch (err) {
      SFX.error();
      notify('danger', `“${pdf.name}”: ${err?.message || 'could not be read as a PDF.'}`);
    } finally {
      if (mountedRef.current) setImporting(false);
    }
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

  const handleConvert = async () => {
    if (!canConvert) return;
    abortRef.current = false;
    setBusy(true);
    setProgress({ done: 0, total: outCount, name: '' });
    SFX.start();
    const finalName = `${sanitizeFileName(settings.fileName)}.pptx`;
    try {
      const result = await pdfToPptx(doc.buffer, settings, {
        onProgress: (done, total, name) => { setProgress({ done, total, name }); if (done > 0) SFX.page(); },
        isCancelled: () => abortRef.current
      });
      setLastResult((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { ...result, name: finalName, unit: 'SLIDES' }; });
      triggerDownload(result.url, finalName);
      SFX.success();
      onSuccess(TOOL.id);
      notify('success', `Deck built — ${result.pages} slides · ${formatBytes(result.size)}. Saved to your downloads.`);
    } catch (err) {
      if (err?.name === 'AbortError') { SFX.remove(); notify('info', 'Deck build cancelled.'); }
      else { console.error(err); SFX.error(); notify('danger', err?.message || 'Could not build the .pptx. Try a lower resolution.'); }
    } finally {
      if (mountedRef.current) { setBusy(false); setProgress(null); }
    }
  };

  const workspace = (
    <>
      <UploadArea
        tool={TOOL} accept={TOOL.accept} onFiles={addFiles}
        compact={!!doc} fileDrag={fileDrag}
        importing={importing ? { done: 0, total: 1 } : null}
        title={doc ? 'Drop another PDF to replace this one' : 'Drop a PDF to build a deck'}
        formats={[{ label: 'PDF IN' }, { label: 'REAL .PPTX OUT' }, { label: '16:9 OR MATCH' }]}
        note="EACH PAGE BECOMES ONE FULL-SLIDE IMAGE — LOOKS EXACTLY LIKE THE PDF"
      />
      {doc ? (
        <div className="tray">
          <DocCard
            doc={doc} hex={TOOL.hex}
            metaLine={`${doc.pages} PAGES · ${formatBytes(doc.size)}`}
            onRemove={() => { setDoc(null); SFX.remove(); notify('info', 'Document removed.'); }}
          />
          <div className="panel-note block">
            <b>How this conversion works.</b> Every PDF page is rendered at your chosen resolution and
            placed as a full-slide picture inside a genuine PowerPoint file. The deck opens anywhere
            PowerPoint, Keynote or Google Slides does. Slide pictures keep the exact look of the PDF;
            their text is not editable.
          </div>
        </div>
      ) : (
        <div className="tray">
          <div className="empty">
            <h3>No pages on the slide bench</h3>
            <p>Drop a PDF above — each page becomes one slide in a downloadable .pptx deck.</p>
            <div className="empty-tips">
              <span><kbd>match</kbd> slides mirror page shape</span>
              <span><kbd>16:9</kbd> standard widescreen</span>
              <span><kbd>1-3,5</kbd> pick pages</span>
            </div>
          </div>
        </div>
      )}
    </>
  );

  const side = (
    <div className="panel">
      <div className="panel-head"><span className="panel-title">{TOOL.panelTitle}</span></div>
      <StatRow stats={[
        { label: 'PAGES IN', value: doc?.pages ?? 0 },
        { label: 'SLIDES OUT', value: outCount },
        { label: 'QUALITY', value: `${Math.round(settings.quality * 100)}%` }
      ]} />
      <fieldset className="settings-body" disabled={busy}>
        <Group label="OUTPUT FILE" first>
          <TextField label={null} value={settings.fileName} onChange={(v) => setSettings((s) => ({ ...s, fileName: v }))} suffix=".pptx" placeholder="presentation" />
        </Group>
        <Group label="SLIDES">
          <Seg
            value={settings.slideSize}
            onChange={(v) => setSettings((s) => ({ ...s, slideSize: v }))}
            options={[{ value: 'match', label: 'MATCH PAGE SHAPE' }, { value: 'wide', label: '16:9 WIDESCREEN' }]}
          />
          <Swatches label="Letterbox colour" value={settings.background} onChange={(v) => setSettings((s) => ({ ...s, background: v }))} />
        </Group>
        <Group label="RENDER">
          <SelectField
            label="Resolution" value={settings.resolution}
            onChange={(v) => setSettings((s) => ({ ...s, resolution: v }))}
            options={Object.entries(RENDER_SIZES).map(([k, r]) => [k, r.label])}
          />
          <SliderField
            label="JPEG quality" min={40} max={100} step={5}
            value={Math.round(settings.quality * 100)}
            display={`${Math.round(settings.quality * 100)}%`}
            onChange={(v) => setSettings((s) => ({ ...s, quality: v / 100 }))}
          />
        </Group>
        <Group label="PAGES">
          <TextField
            label="Page range" value={settings.range}
            onChange={(v) => setSettings((s) => ({ ...s, range: v }))}
            placeholder={doc ? `All ${doc.pages} pages · or 1-3,5` : 'Load a PDF first'}
          />
          {rangeError && <p className="panel-note warn mono">{rangeError}</p>}
        </Group>
      </fieldset>
      <div className="convert-zone">
        <ConvertButton
          busy={busy} progress={progress} canConvert={canConvert}
          onConvert={handleConvert} onCancel={() => { abortRef.current = true; }}
          label="Build PPTX" count={outCount} countLabel="slide"
        />
        {!doc && !busy && <p className="convert-hint mono">LOAD A PDF TO BUILD THE DECK.</p>}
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
        label: 'Build PPTX',
        info: <><b>{doc?.pages ?? 0}</b> PAGES IN<br />{outCount} SLIDES OUT</>
      }}
    />
  );
}