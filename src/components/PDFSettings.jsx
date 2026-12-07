import { PAGE_SIZES, RESOLUTIONS, formatBytes, luminance } from '../utils/pdfGenerator';
import {
  Group, Field, Seg, SliderField, SwitchRow, TextField, SelectField, Swatches, StatRow, ConvertButton
} from './Controls.jsx';
import ResultCard from './ResultCard.jsx';

const ResetIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 2.64-6.36" /><path d="M3 3v6h6" />
  </svg>
);
const GhostIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
  </svg>
);

function PaperPreview({ settings, firstImage, count }) {
  const margin = settings.margin;
  const rot = firstImage?.rotation || 0;
  const swap = rot % 180 !== 0;
  const iw = firstImage ? (swap ? firstImage.height : firstImage.width) : 3;
  const ih = firstImage ? (swap ? firstImage.width : firstImage.height) : 4;

  let pw, ph;
  if (settings.pageSize === 'fit' && firstImage) {
    const px2mm = 25.4 / 96;
    pw = iw * px2mm + margin * 2;
    ph = ih * px2mm + margin * 2;
  } else {
    const size = settings.pageSize === 'fit' ? PAGE_SIZES.a4 : PAGE_SIZES[settings.pageSize];
    const landscape = settings.orientation === 'landscape' || (settings.orientation === 'auto' && iw > ih);
    pw = landscape ? size.h : size.w;
    ph = landscape ? size.w : size.h;
  }

  const cw = Math.max(1, pw - margin * 2);
  const ch = Math.max(1, ph - margin * 2);
  const ratio = pw / ph;
  const ia = iw / ih;
  let dw, dh;
  if (settings.fit === 'cover') { dw = cw; dh = ch; }
  else if (ia > cw / ch) { dw = cw; dh = cw / ia; }
  else { dh = ch; dw = ch * ia; }
  const elemW = swap ? dh : dw;
  const elemH = swap ? dw : dh;
  const lightPage = luminance(settings.background) > 0.55;

  return (
    <>
      <div className="preview-stage">
        {firstImage ? (
          <div
            className="paper"
            style={{ aspectRatio: `${pw} / ${ph}`, width: `min(100%, calc(224px * ${ratio.toFixed(4)}))`, background: settings.background }}
          >
            <div
              className="content-box"
              style={{
                top: `${(margin / ph) * 100}%`, bottom: `${(margin / ph) * 100}%`,
                left: `${(margin / pw) * 100}%`, right: `${(margin / pw) * 100}%`
              }}
            >
              <img
                src={firstImage.url} alt="First page preview"
                style={{
                  width: `${(elemW / cw) * 100}%`, height: `${(elemH / ch) * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  objectFit: settings.fit === 'cover' ? 'cover' : 'contain',
                  filter: settings.grayscale ? 'grayscale(1)' : 'none'
                }}
              />
            </div>
            {settings.pageNumbers && (
              <span className="pnum" style={{ color: lightPage ? '#6e6e73' : '#e1e1e6' }}>1 / {count}</span>
            )}
          </div>
        ) : (
          <div className="ghost"><GhostIcon />ADD IMAGES TO PREVIEW</div>
        )}
      </div>
      <div className="preview-cap">
        <span>{Math.round(pw)} × {Math.round(ph)} MM</span>
        <span>{count} PAGE{count === 1 ? '' : 'S'} · LIVE PREVIEW</span>
      </div>
    </>
  );
}

export default function PDFSettings({
  settings, onChange, onReset,
  firstImage, count, totalBytes, estimate,
  busy, progress, canConvert, onConvert, onCancel,
  lastPdf, onDownloadAgain
}) {
  return (
    <div className="panel">
      <div className="panel-head">
        <span className="panel-title">PRINT SETTINGS</span>
        <button type="button" className="ibtn" onClick={onReset} title="Reset all settings" disabled={busy}><ResetIcon /></button>
      </div>

      <PaperPreview settings={settings} firstImage={firstImage} count={count} />

      <StatRow stats={[
        { label: 'PAGES', value: count },
        { label: 'SOURCE', value: formatBytes(totalBytes) },
        { label: 'EST. OUTPUT', value: `~${formatBytes(estimate)}` }
      ]} />

      <fieldset className="settings-body" disabled={busy}>
        <Group label="OUTPUT FILE" first>
          <TextField label={null} value={settings.fileName} onChange={(v) => onChange({ fileName: v })} suffix=".pdf" placeholder="my-document" />
        </Group>

        <Group label="PAGE">
          <SelectField
            label="Page size" value={settings.pageSize}
            onChange={(v) => onChange({ pageSize: v })}
            options={Object.entries(PAGE_SIZES).map(([k, s]) => [k, s.label])}
          />
          <Field label="Orientation" value={settings.pageSize === 'fit' ? 'PER IMAGE' : null}>
            <Seg
              disabled={settings.pageSize === 'fit'}
              value={settings.orientation}
              onChange={(v) => onChange({ orientation: v })}
              options={[{ value: 'auto', label: 'AUTO' }, { value: 'portrait', label: 'PORTRAIT' }, { value: 'landscape', label: 'LANDSCAPE' }]}
            />
          </Field>
        </Group>

        <Group label="LAYOUT">
          <SliderField label="Margin" min={0} max={30} step={1} value={settings.margin} display={`${settings.margin} mm`} onChange={(v) => onChange({ margin: v })} />
          <Field label="Image fit">
            <Seg
              value={settings.fit}
              onChange={(v) => onChange({ fit: v })}
              options={[{ value: 'contain', label: 'FIT · WHOLE IMAGE' }, { value: 'cover', label: 'FILL · CROP' }]}
            />
          </Field>
        </Group>

        <Group label="IMAGE">
          <SelectField
            label="Resolution" value={settings.resolution}
            onChange={(v) => onChange({ resolution: v })}
            options={Object.entries(RESOLUTIONS).map(([k, r]) => [k, r.label])}
          />
          <SliderField
            label="JPEG quality" min={40} max={100} step={5}
            value={Math.round(settings.quality * 100)}
            display={`${Math.round(settings.quality * 100)}%`}
            onChange={(v) => onChange({ quality: v / 100 })}
          />
          <Swatches label="Page background" value={settings.background} onChange={(v) => onChange({ background: v })} />
          <SwitchRow label="Grayscale" hint="Classic black & white print" checked={settings.grayscale} onChange={(v) => onChange({ grayscale: v })} />
          <SwitchRow label="Page numbers" hint="Adds “1 / N” at the foot of each page" checked={settings.pageNumbers} onChange={(v) => onChange({ pageNumbers: v })} />
        </Group>
      </fieldset>

      <div className="convert-zone">
        <ConvertButton
          busy={busy} progress={progress} canConvert={canConvert}
          onConvert={onConvert} onCancel={onCancel}
          label="Convert to PDF" count={count}
        />
        {!count && !busy && <p className="convert-hint mono">ADD AT LEAST ONE IMAGE TO START PRINTING.</p>}
        {!busy && <ResultCard result={lastPdf} onDownload={onDownloadAgain} />}
      </div>
    </div>
  );
}