/* ============================================================
   SFX · tiny WebAudio synth. Every sound is tied to a visible
   event. One header switch mutes everything. On by default.
   ============================================================ */

const SFX = (() => {
  let ctx = null, master = null, enabled = true;
  let lastPage = 0, lastFlip = 0;

  const ensure = () => {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  const env = (g, t, a, d, peak) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  };

  const tone = (freq, { type = 'sine', dur = 0.15, attack = 0.005, vol = 1, delay = 0, slide } = {}) => {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    env(g, t, attack, dur, vol);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + attack + dur + 0.05);
  };

  const noise = ({ dur = 0.12, vol = 0.5, delay = 0, freq = 1200, q = 1, type = 'bandpass' } = {}) => {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay;
    const len = Math.max(1, (dur * c.sampleRate) | 0);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); env(g, t, 0.004, dur, vol);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  };

  return {
    setEnabled(v) { enabled = v; if (master) master.gain.value = v ? 0.16 : 0; },
    drop() { noise({ dur: 0.14, vol: 0.5, freq: 300, type: 'lowpass' }); tone(150, { dur: 0.16, vol: 0.5, slide: 70 }); },
    tick() { tone(1400, { type: 'square', dur: 0.03, vol: 0.1 }); },
    flip() {
      const n = performance.now(); if (n - lastFlip < 120) return; lastFlip = n;
      noise({ dur: 0.09, vol: 0.28, freq: 2200 });
    },
    rotate() { tone(520, { type: 'triangle', dur: 0.07, vol: 0.32 }); tone(760, { delay: 0.06, type: 'triangle', dur: 0.07, vol: 0.28 }); },
    remove() { noise({ dur: 0.16, vol: 0.32, freq: 900 }); tone(300, { type: 'sawtooth', dur: 0.16, vol: 0.16, slide: 110 }); },
    start() { tone(220, { type: 'sawtooth', dur: 0.3, vol: 0.18, slide: 440 }); noise({ dur: 0.35, vol: 0.16, freq: 600 }); },
    page() {
      const n = performance.now(); if (n - lastPage < 90) return; lastPage = n;
      noise({ dur: 0.05, vol: 0.32, freq: 1600, q: 2 }); tone(880, { type: 'square', dur: 0.03, vol: 0.07 });
    },
    success() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { delay: i * 0.09, type: 'triangle', dur: 0.3, vol: 0.38 })); },
    error() { tone(180, { type: 'sawtooth', dur: 0.25, vol: 0.28 }); tone(140, { delay: 0.12, type: 'sawtooth', dur: 0.3, vol: 0.28 }); },
    toggle() { tone(900, { dur: 0.05, vol: 0.22 }); }
  };
})();

export default SFX;