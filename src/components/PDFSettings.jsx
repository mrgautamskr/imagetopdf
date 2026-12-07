import { PAGE_SIZES, RESOLUTIONS, formatBytes, luminance } from '../utils/pdfGenerator';

/* ---------- icons ---------- */
const Ic = ({ children, size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const ResetIcon = (p) => <Ic {...p}><path d="M3 12a9 9 0 1 0 2.64-6.36" /><path d="M3 3v6h6" /></Ic>;
const PrinterIcon = (p) => <Ic {...p}><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></Ic>;
const XIcon = (p) => <Ic {...p}><path d="M18 6 6 18M6 6l12 12" /></Ic>;
const CheckIcon = (p) => <Ic {...p}><path d="M20 6 9 17l-5-5" /></Ic>;
const DownloadIcon = (p) => <Ic {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></Ic>;
const GhostIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
  </svg>
);

/* ---------- control atoms ---------- */
const Seg = ({ options, value, onChange, disabled }) => (
  <div className="seg" role="group">
    {options.map((o) => (
      <button
        key={o.value}
        type="button"
        className={value === o.value ? 'on' : ''}
        aria-pressed={value === o.value}
        disabled={disabled}
        onClick={() => onChange(o.value)}
      >
        {o.label}
      </button>
    ))}
  </div>
);

const SliderField = ({ label, min, max, step, value, onChange, display }) => {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="field">
      <div className="field-head">
        <span>{label}</span>
        <span className="field-val">{display}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        style={{ '--fill': `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
      />
    </div>
  );
};

const SwitchRow = ({ label, hint, checked, onChange }) => (
  <div className="switch-row">
    <div>
      <div>{label}</div>
      {hint && <small>{hint}</small>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <i />
    </button>
  </div>
);

const BG_PRESETS = [
  ['#ffffff', 'White'],
  ['#f4efe4', 'Cream'],
  ['#0d1420', 'Ink'],
  ['#000000', 'Black']
];

/* ---------- live paper preview ---------- */
function PaperPreview({ settings, firstImage, count }) {
  const margin = settings.margin;
  const rot = firstImage?.rotation || 0;
  const swap = rot % 180 !== 0;

  let iw = firstImage ? (swap ? firstImage.height : firstImage.width) : 3;
  let ih = firstImage ? (swap ? firstImage.width : firstImage.height) : 4;

  let pw, ph; // millimetres
  if (settings.pageSize === 'fit' && firstImage) {
    const px2mm = 25.4 / 96;
    pw = iw * px2mm + margin * 2;
    ph = ih * px2mm + margin * 2;
  } else {
    const size = settings.pageSize === 'fit' ? PAGE_SIZES.a4 : PAGE_SIZES[settings.pageSize];
    const landscape =
      settings.orientation === 'landscape' ||
      (settings.orientation === 'auto' && iw > ih);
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
            style={{
              aspectRatio: `${pw} / ${ph}`,
              width: `min(100%, calc(224px * ${ratio.toFixed(4)}))`,
              background: settings.background
            }}
          >
            <div
              className="content-box"
              style={{
                top: `${(margin / ph) * 100}%`,
                bottom: `${(margin / ph) * 100}%`,
                left: `${(margin / pw) * 100}%`,
                right: `${(margin / pw) * 100}%`
              }}
            >
              <img
                src={firstImage.url}
                alt="First page preview"
                style={{
                  width: `${(elemW / cw) * 100}%`,
                  height: `${(elemH / ch) * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                  objectFit: settings.fit === 'cover' ? 'cover' : 'contain',
                  filter: settings.grayscale ? 'grayscale(1)' : 'none'
                }}
              />
            </div>
            {settings.pageNumbers && (
              <span className="pnum" style={{ color: lightPage ? '#6e6e73' : '#e1e1e6' }}>
                1 / {count}
              </span>
            )}
          </div>
        ) : (
          <div className="ghost">
            <GhostIcon />
            ADD IMAGES TO PREVIEW
          </div>
        )}
      </div>
      <div className="preview-cap">
        <span>{Math.round(pw)} × {Math.round(ph)} MM</span>
        <span>{count} PAGE{count === 1 ? '' : 'S'} · LIVE PREVIEW</span>
      </div>
    </>
  );
}

/* ---------- the panel ---------- */
export default function PDFSettings({
  settings, onChange, onReset,
  firstImage, count, totalBytes, estimate,
  busy, progress, canConvert, onConvert, onCancel,
  lastPdf, onDownloadAgain
}) {
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const isCustomBg = !BG_PRESETS.some(([hex]) => hex === settings.background);

  return (
    <div className="panel">
      <div className="panel-head">
        <span className="panel-title">PRINT SETTINGS</span>
        <button type="button" className="ibtn" onClick={onReset} title="Reset all settings" disabled={busy}>
          <ResetIcon />
        </button>
      </div>

      <PaperPreview settings={settings} firstImage={firstImage} count={count} />

      <div className="stats-row">
        <div className="stat"><b>{count}</b><span>PAGES</span></div>
        <div className="stat"><b>{formatBytes(totalBytes)}</b><span>SOURCE</span></div>
        <div className="stat accent"><b>~{formatBytes(estimate)}</b><span>EST. OUTPUT</span></div>
      </div>

      <fieldset className="settings-body" disabled={busy}>
        <div className="group" style={{ borderTop: 0, paddingTop: 0 }}>
          <div className="group-label">OUTPUT FILE</div>
          <div className="field fname-wrap">
            <input
              className="tinput"
              value={settings.fileName}
              onChange={(e) => onChange({ fileName: e.target.value })}
              placeholder="my-document"
              aria-label="PDF file name"
              maxLength={80}
            />
            <span className="suffix">.pdf</span>
          </div>
        </div>

        <div className="group">
          <div className="group-label">PAGE</div>
          <div className="field">
            <div className="field-head"><span>Page size</span></div>
            <select
              className="select"
              value={settings.pageSize}
              onChange={(e) => onChange({ pageSize: e.target.value })}
              aria-label="Page size"
            >
              {Object.entries(PAGE_SIZES).map(([key, s]) => (
                <option key={key} value={key}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <div className="field-head">
              <span>Orientation</span>
              {settings.pageSize === 'fit' && <span className="field-val">PER IMAGE</span>}
            </div>
            <Seg
              disabled={settings.pageSize === 'fit'}
              value={settings.orientation}
              onChange={(v) => onChange({ orientation: v })}
              options={[
                { value: 'auto', label: 'AUTO' },
                { value: 'portrait', label: 'PORTRAIT' },
                { value: 'landscape', label: 'LANDSCAPE' }
              ]}
            />
          </div>
        </div>

        <div className="group">
          <div className="group-label">LAYOUT</div>
          <SliderField
            label="Margin" min={0} max={30} step={1}
            value={settings.margin}
            display={`${settings.margin} mm`}
            onChange={(v) => onChange({ margin: v })}
          />
          <div className="field">
            <div className="field-head"><span>Image fit</span></div>
            <Seg
              value={settings.fit}
              onChange={(v) => onChange({ fit: v })}
              options={[
                { value: 'contain', label: 'FIT · WHOLE IMAGE' },
                { value: 'cover', label: 'FILL · CROP' }
              ]}
            />
          </div>
        </div>

        <div className="group">
          <div className="group-label">IMAGE</div>
          <div className="field">
            <div className="field-head"><span>Resolution</span></div>
            <select
              className="select"
              value={settings.resolution}
              onChange={(e) => onChange({ resolution: e.target.value })}
              aria-label="Output resolution"
            >
              {Object.entries(RESOLUTIONS).map(([key, r]) => (
                <option key={key} value={key}>{r.label}</option>
              ))}
            </select>
          </div>
          <SliderField
            label="JPEG quality" min={40} max={100} step={5}
            value={Math.round(settings.quality * 100)}
            display={`${Math.round(settings.quality * 100)}%`}
            onChange={(v) => onChange({ quality: v / 100 })}
          />
          <div className="field">
            <div className="field-head"><span>Page background</span></div>
            <div className="swatches">
              {BG_PRESETS.map(([hex, name]) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${settings.background === hex ? 'on' : ''}`}
                  style={{ background: hex }}
                  title={name}
                  aria-label={`${name} background`}
                  onClick={() => onChange({ background: hex })}
                />
              ))}
              <label
                className={`swatch swatch-custom ${isCustomBg ? 'on' : ''}`}
                title="Custom colour"
                style={isCustomBg ? { background: settings.background } : undefined}
              >
                <input
                  type="color"
                  value={settings.background}
                  onChange={(e) => onChange({ background: e.target.value })}
                  aria-label="Custom background colour"
                />
              </label>
            </div>
          </div>
          <SwitchRow
            label="Grayscale"
            hint="Classic black & white print"
            checked={settings.grayscale}
            onChange={(v) => onChange({ grayscale: v })}
          />
          <SwitchRow
            label="Page numbers"
            hint="Adds “1 / N” at the foot of each page"
            checked={settings.pageNumbers}
            onChange={(v) => onChange({ pageNumbers: v })}
          />
        </div>
      </fieldset>

      <div className="convert-zone">
        {busy ? (
          <>
            <button type="button" className="btn btn-primary convert-btn" disabled>
              <span className="fill" style={{ width: `${pct}%` }} />
              <span className="cb-label"><span className="spinner" /> PRINTING {progress.done} / {progress.total}</span>
            </button>
            <div className="print-status mono">▸ {progress.name || 'Preparing…'}</div>
            <button type="button" className="btn btn-ghost" onClick={onCancel}>
              <XIcon size={14} /> Cancel job
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary convert-btn" onClick={onConvert} disabled={!canConvert}>
            <PrinterIcon size={18} />
            Convert to PDF
            {count > 0 && <span className="cb-count">{count} page{count > 1 ? 's' : ''}</span>}
          </button>
        )}

        {!count && !busy && (
          <p className="convert-hint mono">ADD AT LEAST ONE IMAGE TO START PRINTING.</p>
        )}

        {lastPdf && !busy && (
          <div className="result-card">
            <span className="ok"><CheckIcon size={15} /></span>
            <div className="result-info">
              <div className="result-name" title={lastPdf.name}>{lastPdf.name}</div>
              <div className="result-meta mono">{lastPdf.pages} PAGES · {formatBytes(lastPdf.size)} · SAVED</div>
            </div>
            <button type="button" className="btn" onClick={onDownloadAgain} title="Download the last PDF again">
              <DownloadIcon size={13} /> Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}