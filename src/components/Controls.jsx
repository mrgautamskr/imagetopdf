/* Shared control atoms + the universal Convert button. */

export const Group = ({ label, children, first }) => (
  <div className="group" style={first ? { borderTop: 0, paddingTop: 0 } : undefined}>
    <div className="group-label">{label}</div>
    {children}
  </div>
);

export const Field = ({ label, value, children }) => (
  <div className="field">
    {label && (
      <div className="field-head">
        <span>{label}</span>
        {value != null && <span className="field-val">{value}</span>}
      </div>
    )}
    {children}
  </div>
);

export const Seg = ({ options, value, onChange, disabled }) => (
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

export const SliderField = ({ label, min, max, step, value, onChange, display }) => {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <Field label={label} value={display}>
      <input
        type="range" min={min} max={max} step={step} value={value}
        style={{ '--fill': `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
      />
    </Field>
  );
};

export const SwitchRow = ({ label, hint, checked, onChange }) => (
  <div className="switch-row">
    <div>
      <div>{label}</div>
      {hint && <small>{hint}</small>}
    </div>
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <i />
    </button>
  </div>
);

export const TextField = ({ label, value, onChange, suffix, placeholder, maxLength = 80 }) => (
  <Field label={label}>
    <div className="fname-wrap">
      <input
        className="tinput"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </div>
  </Field>
);

export const SelectField = ({ label, value, onChange, options }) => (
  <Field label={label}>
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </Field>
);

const BG_PRESETS = [['#ffffff', 'White'], ['#f4efe4', 'Cream'], ['#0d1420', 'Ink'], ['#000000', 'Black']];

export const Swatches = ({ label = 'Background', value, onChange }) => {
  const custom = !BG_PRESETS.some(([hex]) => hex === value);
  return (
    <Field label={label}>
      <div className="swatches">
        {BG_PRESETS.map(([hex, name]) => (
          <button
            key={hex} type="button"
            className={`swatch ${value === hex ? 'on' : ''}`}
            style={{ background: hex }}
            title={name} aria-label={`${name} background`}
            onClick={() => onChange(hex)}
          />
        ))}
        <label className={`swatch swatch-custom ${custom ? 'on' : ''}`} title="Custom colour" style={custom ? { background: value } : undefined}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Custom background colour" />
        </label>
      </div>
    </Field>
  );
};

export const StatRow = ({ stats }) => (
  <div className="stats-row">
    {stats.map((s, i) => (
      <div key={s.label} className={`stat ${i === stats.length - 1 ? 'accent' : ''}`}>
        <b title={String(s.value)}>{s.value}</b>
        <span>{s.label}</span>
      </div>
    ))}
  </div>
);

const XIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export function ConvertButton({ busy, progress, canConvert, onConvert, onCancel, label, count, countLabel = 'page' }) {
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  if (busy) {
    return (
      <>
        <button type="button" className="btn btn-primary convert-btn" disabled>
          <span className="fill" style={{ width: `${pct}%` }} />
          <span className="cb-label"><span className="spinner" /> WORKING {progress.done} / {progress.total}</span>
        </button>
        <div className="print-status mono">▸ {progress.name || 'Preparing…'}</div>
        <button type="button" className="btn btn-ghost" onClick={onCancel}><XIcon /> Cancel job</button>
      </>
    );
  }
  return (
    <button type="button" className="btn btn-primary convert-btn" onClick={onConvert} disabled={!canConvert}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" />
      </svg>
      {label}
      {count > 0 && <span className="cb-count">{count} {countLabel}{count > 1 ? 's' : ''}</span>}
    </button>
  );
}