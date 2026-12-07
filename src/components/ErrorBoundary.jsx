import { Component } from 'react';

/* Catches render errors and lazy-chunk load failures inside a tool,
   shows the real message on screen, and keeps the rest of the studio alive. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[DocPress] tool crashed:', error, info);
    this.setState({ info });
    this.props.onError?.(error);
  }

  retry = () => this.setState({ error: null, info: null });

  render() {
    if (!this.state.error) return this.props.children;

    const err = this.state.error;
    const message = String(err?.message || err);
    const isChunk = /dynamically imported module|Importing a module script|Failed to fetch/i.test(message);

    return (
      <main className="dp-crash">
        <style>{`
          .dp-crash{position:relative;z-index:1;max-width:820px;margin:0 auto;
            padding:calc(var(--hdr-h) + 48px) 22px 60px;animation:fadeUp .4s both}
          .dp-crash-card{background:linear-gradient(180deg,var(--ink-850),var(--ink-900));
            border:1px solid rgba(255,84,104,.35);border-left:3px solid var(--red);
            border-radius:16px;padding:24px;box-shadow:0 20px 50px rgba(2,6,16,.6)}
          .dp-crash-eyebrow{font-family:var(--font-mono);font-size:10px;letter-spacing:.2em;
            color:var(--red);margin-bottom:10px}
          .dp-crash h1{font-size:26px;font-weight:900;letter-spacing:-.02em;margin:0}
          .dp-crash p{color:var(--muted);font-size:13.5px;margin-top:10px;line-height:1.6}
          .dp-crash-msg{margin-top:14px;padding:12px 14px;border-radius:10px;
            background:var(--ink-950);border:1px solid var(--line-strong);
            font-family:var(--font-mono);font-size:12px;color:var(--red);
            overflow-wrap:anywhere;white-space:pre-wrap}
          .dp-crash details{margin-top:12px}
          .dp-crash summary{cursor:pointer;font-family:var(--font-mono);font-size:10.5px;
            letter-spacing:.1em;color:var(--faint)}
          .dp-crash pre{margin:10px 0 0;padding:12px;border-radius:10px;background:var(--ink-950);
            border:1px solid var(--line);font-family:var(--font-mono);font-size:10.5px;
            color:var(--muted);max-height:240px;overflow:auto;white-space:pre-wrap}
          .dp-crash-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}
        `}</style>

        <div className="dp-crash-card">
          <div className="dp-crash-eyebrow">TOOL HALTED · THE REST OF THE STUDIO IS FINE</div>
          <h1>{this.props.toolName} hit an error</h1>
          <p>
            {isChunk
              ? 'A tool module could not be loaded. This usually means the dev server was restarted or a dependency is not installed yet — run npm install, restart npm run dev, then retry.'
              : 'The conversion engine threw while opening this tool. The exact message is below; your files were not uploaded anywhere.'}
          </p>

          <div className="dp-crash-msg">{message}</div>

          {(err?.stack || this.state.info?.componentStack) && (
            <details>
              <summary>TECHNICAL DETAILS</summary>
              <pre>{`${err?.stack || ''}${this.state.info?.componentStack || ''}`}</pre>
            </details>
          )}

          <div className="dp-crash-actions">
            <button type="button" className="btn btn-primary" onClick={this.retry}>Retry this tool</button>
            <button type="button" className="btn" onClick={this.props.onHome}>Back to all tools</button>
            <button type="button" className="btn btn-ghost" onClick={() => window.location.reload()}>Reload app</button>
          </div>
        </div>
      </main>
    );
  }
}