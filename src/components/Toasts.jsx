const Ic = ({ children, size = 17 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const XIcon = () => <Ic size={13}><path d="M18 6 6 18M6 6l12 12" /></Ic>;
const CheckCircle = () => <Ic><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></Ic>;
const InfoCircle = () => <Ic><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></Ic>;
const WarnTri = () => <Ic><path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z" /><path d="M12 9v4M12 17h.01" /></Ic>;
const ErrCircle = () => <Ic><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" /></Ic>;

const ICONS = { success: CheckCircle, info: InfoCircle, warn: WarnTri, danger: ErrCircle };
const COLORS = { success: 'var(--green)', info: 'var(--blue)', warn: 'var(--yellow)', danger: 'var(--red)' };

export default function Toasts({ toasts, onDismiss, onAction }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICONS[t.type] || InfoCircle;
        return (
          <div key={t.id} className={`toast t-${t.type} ${t.leaving ? 'leaving' : ''}`}>
            <span className="toast-icon"><Icon /></span>
            <div className="toast-msg">{t.msg}</div>
            {t.action && (
              <button type="button" className="toast-action" onClick={() => onAction(t)}>
                {t.action.label}
              </button>
            )}
            <button type="button" className="toast-x ibtn" onClick={() => onDismiss(t.id)} aria-label="Dismiss notification">
              <XIcon />
            </button>
            <span className="toast-bar" style={{ background: COLORS[t.type], animationDuration: `${t.duration}ms` }} />
          </div>
        );
      })}
    </div>
  );
}