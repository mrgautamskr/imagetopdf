import { useEffect, useMemo, useRef, useState } from 'react';
import ToolShell from '../components/ToolShell.jsx';
import UploadArea from '../components/UploadArea.jsx';
import { DocCard } from '../components/DocList.jsx';
import ResultCard from '../components/ResultCard.jsx';
import { Group, SliderField, TextField, SelectField, StatRow, ConvertButton } from '../components/Controls.jsx';
import SFX from '../utils/sfx';
import { useFileIntake } from '../utils/useFileIntake';
import { TOOLS } from '../utils/tools.jsx';
import { readPptxMeta, pptxToPdf, isPptxFile } from '../utils/pptxToPdf';
import { uid, formatBytes, sanitizeFileName, parsePageRange, triggerDownload, RENDER_SIZES } from '../utils/pdfGenerator';

const TOOL = TOOLS['pptx-to-pdf'];

export default function PptxToPdf({ navigate, notify, handoff, onSuccess }) {
  const [doc, setDoc] = useState(null);
  const [settings, setSettings] = useState({
    fileName: 'presentation', resolution: 'hd', quality: 0.88, range: '', margin: 0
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
    try { parsePageRange(settings.range, doc.slides); return null; }
    catch (e) { return e.message; }
  }, [doc, settings.range]);

  const outCount = useMemo(() => {
    if (!doc) return 0;
    try { return parsePageRange(settings.range, doc.slides).length; } catch { return 0; }
  }, [doc, settings.range]);

  const canConvert = !!doc && !busy && !importing && !rangeError;

  const addFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    const pptx = files.find(isPptxFile);
    if (!pptx) { SFX.error(); notify('warn', 'This tool accepts a single .pptx presentation (not legacy .ppt).'); return; }
    if (files.length > 1) notify('info', 'One presentation at a time here — using the first .pptx.');

    SFX.drop();
    setImporting(true);
    try {
      const meta = await readPptxMeta(pptx);
      if (!mountedRef.current) return;
      setDoc({ id: uid(), name: pptx.name, size: pptx.size, file: pptx, slides: meta.slides, wIn: meta.wIn, hIn: meta.hIn });
      setSettings((s) => ({ ...s, fileName: sanitizeFileName(pptx.name), range: '' }));
      notify('success', `“${pptx.name}” loaded — ${meta.slides} slides ready to press.`);
    } catch (err) {
      SFX.error();
      notify('danger', `“${pptx.name}”: ${err?.message || 'could not be read as a presentation.'}`);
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
    const finalName = `${sanitizeFileName(settings.fileName)}.pdf`;
    try {
      const result = await pptxToPdf(doc.file, settings, {
        onProgress: (done, total, name) => { setProgress({ done, total, name }); if (done > 0) SFX.page(); },
        isCancelled: () => abortRef.current
      });
      setLastResult((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { ...result, name: finalName, unit: 'SLIDES' }; });
      triggerDownload(result.url, finalName);
      SFX.success();
      onSuccess(TOOL.id);
      notify('success', `Pressed ${result.pages} slides to PDF · ${formatBytes(result.size)}. Saved to your downloads.`);
    } catch (err) {
      if (err?.name === 'AbortError') { SFX.remove(); notify('info', 'Press job cancelled.'); }
      else { console.error(err); SFX.error(); notify('danger', err?.message || 'Could not press this deck. Try a lower resolution.'); }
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
        title={doc ? 'Drop another .pptx to replace this one' : 'Drop a PowerPoint to press it'}
        formats={[{ label: '.PPTX ONLY' }, { label: 'SMART RENDER' }, { label: 'SLIDE RANGES' }]}
        note="SLIDES ARE REBUILT FROM THE FILE ITSELF — RIGHT HERE IN YOUR BROWSER"
      />
      {doc ? (
        <div className="tray">
          <DocCard
            doc={doc} hex={TOOL.hex}
            metaLine={`${doc.slides} SLIDES · ${doc.wIn.toFixed(1)}×${doc.hIn.toFixed(1)} IN · ${formatBytes(doc.size)}`}
            onRemove={() => { setDoc(null); SFX.remove(); notify('info', 'Presentation removed.'); }}
          />
          <div className="panel-note block">
            <b>Smart render, honestly.</b> The studio opens the .pptx package and rebuilds each slide —
            backgrounds, pictures, shapes, tables and styled text with their real positions and colours.
            Animations, charts and embedded fonts are simplified, so give the output a quick look before
            sharing. Legacy binary .ppt files are not supported; re-save them as .pptx first.
          </div>
        </div>
      ) : (
        <div className="tray">
          <div className="empty">
            <h3>The press is idle</h3>
            <p>Drop a .pptx above — its slides are rebuilt and bound into one PDF.</p>
            <div className="empty-tips">
              <span><kbd>text</kbd> styles & colours kept</span>
              <span><kbd>pictures</kbd> placed exactly</span>
              <span><kbd>1-3,5</kbd> pick slides</span>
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
        { label: 'SLIDES IN', value: doc?.slides ?? 0 },
        { label: 'PAGES OUT', value: outCount },
        { label: 'QUALITY', value: `${Math.round(settings.quality * 100)}%` }
      ]} />
      <fieldset className="settings-body" disabled={busy}>
        <Group label="OUTPUT FILE" first>
          <TextField label={null} value={settings.fileName} onChange={(v) => setSettings((s) => ({ ...s, fileName: v }))} suffix=".pdf" placeholder="presentation" />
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
          <SliderField
            label="Paper margin" min={0} max={20} step={1}
            value={settings.margin} display={`${settings.margin} mm`}
            onChange={(v) => setSettings((s) => ({ ...s, margin: v }))}
          />
        </Group>
        <Group label="SLIDES">
          <TextField
            label="Slide range" value={settings.range}
            onChange={(v) => setSettings((s) => ({ ...s, range: v }))}
            placeholder={doc ? `All ${doc.slides} slides · or 1-3,5` : 'Load a .pptx first'}
          />
          {rangeError && <p className="panel-note warn mono">{rangeError}</p>}
        </Group>
      </fieldset>
      <div className="convert-zone">
        <ConvertButton
          busy={busy} progress={progress} canConvert={canConvert}
          onConvert={handleConvert} onCancel={() => { abortRef.current = true; }}
          label="Press to PDF" count={outCount} countLabel="slide"
        />
        {!doc && !busy && <p className="convert-hint mono">LOAD A .PPTX TO START THE PRESS.</p>}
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
        label: 'Press to PDF',
        info: <><b>{doc?.slides ?? 0}</b> SLIDES IN<br />{outCount} PAGES OUT</>
      }}
    />
  );
}