import { useEffect, useMemo, useRef, useState } from 'react';
import ToolShell from '../components/ToolShell.jsx';
import UploadArea from '../components/UploadArea.jsx';
import { DocCard } from '../components/DocList.jsx';
import Lightbox from '../components/Lightbox.jsx';
import { Group, Seg, SliderField, TextField, SelectField, Swatches, StatRow, ConvertButton } from '../components/Controls.jsx';
import SFX from '../utils/sfx.js';
import { useFileIntake } from '../utils/useFileIntake.js';
import { TOOLS } from '../utils/tools.jsx';
import { readPdfMeta, pdfToImages, zipImages, isPdfFile } from '../utils/pdfTools.js';
import { uid, formatBytes, sanitizeFileName, parsePageRange, triggerDownload, IMAGE_SIZES } from '../utils/pdfGenerator.js';

const TOOL = TOOLS['pdf-to-images'];

export default function PdfToImages({ navigate, notify, handoff, onSuccess }) {
  const [doc, setDoc] = useState(null);
  const [settings, setSettings] = useState({
    prefix: 'page', format: 'png', quality: 0.9, size: 'sharp', range: '', background: '#ffffff'
  });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [importing, setImporting] = useState(false);
  const [shots, setShots] = useState([]);
  const [zipping, setZipping] = useState(null);
  const [lightboxIndex, setLightboxIndex] = useState(-1);

  const docRef = useRef(doc); docRef.current = doc;
  const shotsRef = useRef(shots); shotsRef.current = shots;
  const addFilesRef = useRef(null);
  const abortRef = useRef(false);
  const mountedRef = useRef(true);
  const lastFocus = useRef(null);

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

  const clearShots = () => {
    shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]);
  };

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
      clearShots();
      setDoc({ id: uid(), name: pdf.name, size: pdf.size, buffer, pages: meta.pages, thumb: meta.thumb });
      setSettings((s) => ({ ...s, prefix: sanitizeFileName(pdf.name), range: '' }));
      notify('success', `“${pdf.name}” loaded — ${meta.pages} pages ready to render.`);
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
      shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleConvert = async () => {
    if (!canConvert) return;
    abortRef.current = false;
    setBusy(true);
    setProgress({ done: 0, total: outCount, name: '' });
    SFX.start();
    clearShots();
    try {
      const files = await pdfToImages(doc.buffer, sanitizeFileName(settings.prefix), settings, {
        onProgress: (done, total, name) => { setProgress({ done, total, name }); if (done > 0) SFX.page(); },
        isCancelled: () => abortRef.current
      });
      if (!mountedRef.current) { files.forEach((f) => URL.revokeObjectURL(f.url)); return; }
      setShots(files);
      SFX.success();
      onSuccess(TOOL.id);
      if (files.length === 1) {
        triggerDownload(files[0].url, files[0].name);
        notify('success', `Rendered 1 image · ${formatBytes(files[0].size)}. Saved to your downloads.`);
      } else {
        notify('success', `Rendered ${files.length} images. Grab the ZIP or download pages individually below.`);
      }
    } catch (err) {
      if (err?.name === 'AbortError') { SFX.remove(); notify('info', 'Render cancelled.'); }
      else { console.error(err); SFX.error(); notify('danger', err?.message || 'Rendering failed. Try a smaller output size.'); }
    } finally {
      if (mountedRef.current) { setBusy(false); setProgress(null); }
    }
  };

  const downloadZip = async () => {
    if (!shots.length || zipping != null) return;
    SFX.start();
    setZipping(0);
    try {
      const blob = await zipImages(shots, (pct) => setZipping(Math.round(pct)));
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `${sanitizeFileName(settings.prefix)}-images.zip`);
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      SFX.success();
      notify('success', `ZIP packed — ${shots.length} images · ${formatBytes(blob.size)}.`);
    } catch (err) {
      console.error(err);
      SFX.error();
      notify('danger', 'Could not build the ZIP archive.');
    } finally {
      setZipping(null);
    }
  };

  const openShot = (i) => { lastFocus.current = document.activeElement; setLightboxIndex(i); SFX.tick(); };
  const closeShot = () => { setLightboxIndex(-1); lastFocus.current?.focus?.(); };

  useEffect(() => {
    if (lightboxIndex < 0) return undefined;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') closeShot();
      else if (e.key === 'ArrowLeft') setLightboxIndex((i) => (i - 1 + shots.length) % shots.length);
      else if (e.key === 'ArrowRight') setLightboxIndex((i) => (i + 1) % shots.length);
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [lightboxIndex, shots.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const workspace = (
    <>
      <UploadArea
        tool={TOOL} accept={TOOL.accept} onFiles={addFiles}
        compact={!!doc} fileDrag={fileDrag}
        importing={importing ? { done: 0, total: 1 } : null}
        title={doc ? 'Drop another PDF to replace this one' : 'Drop a PDF to render its pages'}
        formats={[{ label: 'PDF ONLY' }, { label: 'PNG / JPEG OUT' }, { label: 'ZIP EXPORT' }]}
        note="100% PRIVATE — RENDERING HAPPENS ON YOUR DEVICE"
      />

      {doc && (
        <div className="tray">
          <DocCard
            doc={doc} hex={TOOL.hex}
            metaLine={`${doc.pages} PAGES · ${formatBytes(doc.size)}`}
            onRemove={() => { setDoc(null); clearShots(); SFX.remove(); notify('info', 'Document removed.'); }}
          />
        </div>
      )}

      {shots.length > 0 && (
        <div className="tray">
          <div className="tray-head">
            <div className="tray-title">
              RENDERED IMAGES
              <span className="count-pill">{shots.length}</span>
              <span className="mono tray-size">{formatBytes(shots.reduce((s, x) => s + x.size, 0))}</span>
            </div>
            <div className="tray-tools">
              <button type="button" className="btn btn-primary zip-btn" onClick={downloadZip} disabled={zipping != null}>
                {zipping != null
                  ? <><span className="spinner" /> ZIPPING {zipping}%</>
                  : <>Download {shots.length > 1 ? `ZIP (${shots.length})` : 'image'}</>}
              </button>
            </div>
          </div>
          <div className="result-grid">
            {shots.map((s, i) => (
              <article key={s.id} className="shot-card" style={{ '--i': i % 12 }}>
                <div className="shot-thumb" role="button" tabIndex={0} aria-label={`Inspect ${s.name}`}
                  onClick={() => openShot(i)} onKeyDown={(e) => { if (e.key === 'Enter') openShot(i); }}>
                  <img src={s.url} alt={s.name} loading="lazy" />
                  <span className="page-chip">P{String(s.page).padStart(2, '0')}</span>
                </div>
                <div className="shot-info">
                  <div className="shot-name" title={s.name}>{s.name}</div>
                  <div className="shot-meta mono">{s.width}×{s.height} · {formatBytes(s.size)}</div>
                </div>
                <button type="button" className="btn shot-dl" onClick={() => { triggerDownload(s.url, s.name); SFX.tick(); }}>
                  Download
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {!doc && (
        <div className="tray">
          <div className="empty">
            <h3>No document on the light table</h3>
            <p>Drop a PDF above. Every page will be rendered here as a downloadable picture.</p>
            <div className="empty-tips">
              <span><kbd>1-3,5</kbd> render only some pages</span>
              <span><kbd>PNG</kbd> lossless</span>
              <span><kbd>ZIP</kbd> whole set at once</span>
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
        { label: 'IMAGES OUT', value: outCount },
        { label: 'FORMAT', value: settings.format.toUpperCase() }
      ]} />
      <fieldset className="settings-body" disabled={busy}>
        <Group label="OUTPUT NAMES" first>
          <TextField label="File prefix" value={settings.prefix} onChange={(v) => setSettings((s) => ({ ...s, prefix: v }))} placeholder="page" />
        </Group>
        <Group label="IMAGE">
          <Seg
            value={settings.format}
            onChange={(v) => setSettings((s) => ({ ...s, format: v }))}
            options={[{ value: 'png', label: 'PNG · LOSSLESS' }, { value: 'jpeg', label: 'JPEG · SMALL' }]}
          />
          {settings.format === 'jpeg' && (
            <SliderField
              label="JPEG quality" min={40} max={100} step={5}
              value={Math.round(settings.quality * 100)}
              display={`${Math.round(settings.quality * 100)}%`}
              onChange={(v) => setSettings((s) => ({ ...s, quality: v / 100 }))}
            />
          )}
          <SelectField
            label="Output size" value={settings.size}
            onChange={(v) => setSettings((s) => ({ ...s, size: v }))}
            options={Object.entries(IMAGE_SIZES).map(([k, r]) => [k, r.label])}
          />
          <Swatches label="Page background" value={settings.background} onChange={(v) => setSettings((s) => ({ ...s, background: v }))} />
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
          label="Render images" count={outCount} countLabel="image"
        />
        {!doc && !busy && <p className="convert-hint mono">LOAD A PDF TO START RENDERING.</p>}
      </div>
    </div>
  );

  const shotForLb = lightboxIndex >= 0 && shots[lightboxIndex]
    ? { ...shots[lightboxIndex], rotation: 0, type: settings.format === 'jpeg' ? 'image/jpeg' : 'image/png' }
    : null;

  return (
    <>
      <ToolShell
        tool={TOOL} navigate={navigate} fileDrag={fileDrag}
        workspace={workspace} side={side}
        action={{
          busy, progress, canConvert, onConvert: handleConvert,
          onCancel: () => { abortRef.current = true; },
          label: 'Render images',
          info: <><b>{doc?.pages ?? 0}</b> PAGES IN<br />{outCount} IMAGES OUT</>
        }}
      />
      {shotForLb && (
        <Lightbox
          mode="view"
          image={shotForLb} index={lightboxIndex} total={shots.length}
          onClose={closeShot}
          onNav={(dir) => setLightboxIndex((i) => (i + dir + shots.length) % shots.length)}
        />
      )}
    </>
  );
}