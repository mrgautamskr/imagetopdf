const RegMark = ({ className }) => (
  <svg className={`regmark ${className}`} viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <circle cx="13" cy="13" r="7" />
    <circle cx="13" cy="13" r="2.5" />
    <path d="M13 0v9M13 17v9M0 13h9M17 13h9" />
  </svg>
);

export default function Background() {
  return (
    <div className="bg-stage" aria-hidden="true">
      <div className="aurora a-cyan" />
      <div className="aurora a-magenta" />
      <div className="aurora a-amber" />
      <div className="halftone" />
      <div className="grain" />
      <RegMark className="rm-tl" />
      <RegMark className="rm-tr" />
      <RegMark className="rm-bl" />
      <RegMark className="rm-br" />
    </div>
  );
}