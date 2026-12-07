/* ============================================================
   PPTX → PDF · reads the OpenXML package with JSZip and rebuilds
   each slide on a canvas: backgrounds, shapes, pictures, groups,
   tables and styled text — then binds pages with jsPDF.
   ============================================================ */

import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { parsePageRange, yieldFrame, abortError, RENDER_SIZES } from './pdfGenerator';

const NS = {
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
};
const EMU_PT = 12700;
const EMU_IN = 914400;

export const isPptxFile = (f) =>
  /\.pptx$/i.test(f.name) ||
  f.type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const parseXml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const all = (n, ns, l) => Array.from(n.getElementsByTagNameNS(NS[ns], l));
const one = (n, ns, l) => n.getElementsByTagNameNS(NS[ns], l)[0] || null;
const kids = (n, ns, l) => Array.from(n.childNodes).filter((c) => c.nodeType === 1 && c.namespaceURI === NS[ns] && c.localName === l);
const kid = (n, ns, l) => kids(n, ns, l)[0] || null;

function resolvePath(base, target) {
  if (!target) return '';
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/'); parts.pop();
  for (const seg of target.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') parts.pop(); else parts.push(seg);
  }
  return parts.join('/');
}
const relsPath = (p) => { const i = p.lastIndexOf('/'); return `${p.slice(0, i)}/_rels${p.slice(i)}`; };

async function readRels(zip, path) {
  const f = zip.file(path);
  if (!f) return {};
  const doc = parseXml(await f.async('string'));
  const map = {};
  for (const rel of Array.from(doc.getElementsByTagName('Relationship'))) {
    map[rel.getAttribute('Id')] = { target: rel.getAttribute('Target'), type: rel.getAttribute('Type') || '' };
  }
  return map;
}
const findByType = (rels, frag) => Object.values(rels).find((r) => r.type.includes(frag));

function hexRgb(hex) {
  let h = String(hex || '000000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lumCss(css) {
  const m = String(css).match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!m) return 1;
  return (0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3]) / 255;
}

function colorOf(node, theme) {
  if (!node) return null;
  const srgb = one(node, 'a', 'srgbClr');
  const scheme = one(node, 'a', 'schemeClr');
  const sys = one(node, 'a', 'sysClr');
  let hex = null, src = null;
  if (srgb) { hex = srgb.getAttribute('val'); src = srgb; }
  else if (scheme) { hex = theme[scheme.getAttribute('val')] || null; src = scheme; }
  else if (sys) { hex = sys.getAttribute('lastClr'); src = sys; }
  if (!hex) return null;
  let rgb = hexRgb(hex), alpha = 1;
  const aEl = src && one(src, 'a', 'alpha');
  if (aEl) alpha = (parseInt(aEl.getAttribute('val')) || 100000) / 100000;
  const lm = src && one(src, 'a', 'lumMod');
  const lo = src && one(src, 'a', 'lumOff');
  if (lm || lo) {
    const m = lm ? (parseInt(lm.getAttribute('val')) || 100000) / 100000 : 1;
    const o = lo ? (parseInt(lo.getAttribute('val')) || 0) / 100000 : 0;
    rgb = rgb.map((c) => Math.round(Math.min(255, c * m + 255 * o)));
  }
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

async function readTheme(zip) {
  const f = zip.file('ppt/theme/theme1.xml');
  if (!f) return {};
  const doc = parseXml(await f.async('string'));
  const scheme = one(doc, 'a', 'clrScheme');
  const map = {};
  if (scheme) {
    for (const child of Array.from(scheme.children)) {
      const srgb = one(child, 'a', 'srgbClr');
      const sys = one(child, 'a', 'sysClr');
      map[child.localName] = srgb ? srgb.getAttribute('val') : sys ? (sys.getAttribute('lastClr') || '000000') : null;
    }
  }
  map.tx1 = map.dk1 || '000000'; map.bg1 = map.lt1 || 'FFFFFF';
  map.tx2 = map.dk2 || '000000'; map.bg2 = map.lt2 || 'FFFFFF';
  return map;
}

function readXfrm(holder) {
  const x = holder && one(holder, 'a', 'xfrm');
  if (!x) return null;
  const off = kid(x, 'a', 'off'), ext = kid(x, 'a', 'ext');
  if (!off || !ext) return null;
  return {
    x: +off.getAttribute('x') || 0, y: +off.getAttribute('y') || 0,
    w: +ext.getAttribute('cx') || 0, h: +ext.getAttribute('cy') || 0,
    rot: (+x.getAttribute('rot') || 0) / 60000,
    flipH: x.getAttribute('flipH') === '1', flipV: x.getAttribute('flipV') === '1'
  };
}

const phInfo = (sp) => {
  const ph = one(sp, 'p', 'ph');
  return ph ? { idx: ph.getAttribute('idx'), type: ph.getAttribute('type') || 'body' } : null;
};

function layoutPhMap(doc) {
  const m = {};
  for (const sp of all(doc, 'p', 'sp')) {
    const ph = phInfo(sp);
    const xf = readXfrm(kid(sp, 'p', 'spPr'));
    if (ph && xf) {
      if (ph.idx) m[`idx:${ph.idx}`] = xf;
      m[`type:${ph.type}`] = xf;
    }
  }
  return m;
}

function readRun(text, rPr, theme, fontScale) {
  const sz = rPr?.getAttribute('sz');
  const size = (sz ? parseInt(sz) / 100 : 0) * fontScale;
  const fill = rPr && kid(rPr, 'a', 'solidFill');
  const latin = rPr && one(rPr, 'a', 'latin');
  return {
    text,
    size: Number.isFinite(size) ? size : 0,
    b: rPr?.getAttribute('b') === '1',
    i: rPr?.getAttribute('i') === '1',
    color: fill ? colorOf(fill, theme) : null,
    face: latin?.getAttribute('typeface') || 'Arial'
  };
}

function readText(txBody, theme) {
  if (!txBody) return null;
  const bodyPr = kid(txBody, 'a', 'bodyPr');
  const anchor = bodyPr?.getAttribute('anchor') || 't';
  const na = bodyPr && one(bodyPr, 'a', 'normAutofit');
  const fontScale = na?.getAttribute('fontScale') ? parseInt(na.getAttribute('fontScale')) / 100000 : 1;
  const insets = {
    l: bodyPr?.getAttribute('lIns') != null ? +bodyPr.getAttribute('lIns') : 91440,
    r: bodyPr?.getAttribute('rIns') != null ? +bodyPr.getAttribute('rIns') : 91440,
    t: bodyPr?.getAttribute('tIns') != null ? +bodyPr.getAttribute('tIns') : 45720,
    b: bodyPr?.getAttribute('bIns') != null ? +bodyPr.getAttribute('bIns') : 45720
  };
  const paras = [];
  for (const p of kids(txBody, 'a', 'p')) {
    const pPr = kid(p, 'a', 'pPr');
    const algn = pPr?.getAttribute('algn') || 'l';
    let bullet = null;
    if (pPr) {
      const bc = one(pPr, 'a', 'buChar');
      if (bc) bullet = bc.getAttribute('char') || '•';
      if (one(pPr, 'a', 'buNone')) bullet = null;
    }
    const runs = [];
    for (const child of Array.from(p.childNodes)) {
      if (child.nodeType !== 1) continue;
      if (child.localName === 'r') {
        runs.push(readRun(kid(child, 'a', 't')?.textContent || '', kid(child, 'a', 'rPr'), theme, fontScale));
      } else if (child.localName === 'fld') {
        runs.push(readRun(one(child, 'a', 't')?.textContent || '', kid(child, 'a', 'rPr'), theme, fontScale));
      } else if (child.localName === 'br') {
        runs.push({ text: '\n', size: 0, b: false, i: false, color: null, face: 'Arial' });
      }
    }
    paras.push({ algn, bullet, runs });
  }
  return { anchor, insets, paras };
}

async function loadZipImage(zip, path) {
  const f = zip.file(path);
  if (!f) return null;
  if (/\.(emf|wmf)$/i.test(path)) return null;
  const blob = await f.async('blob');
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
  } catch { return null; }
  finally { URL.revokeObjectURL(url); }
}

function applyBox(ctx, box, scale) {
  ctx.translate((box.x + box.w / 2) * scale, (box.y + box.h / 2) * scale);
  if (box.rot) ctx.rotate((box.rot * Math.PI) / 180);
  if (box.flipH) ctx.scale(-1, 1);
  if (box.flipV) ctx.scale(1, -1);
}

function paintGeometry(ctx, spPr, box, scale, theme, isPh) {
  if (!spPr) return;
  const prst = one(spPr, 'a', 'prstGeom')?.getAttribute('prst') || 'rect';
  const sf = kid(spPr, 'a', 'solidFill');
  const gf = kid(spPr, 'a', 'gradFill');
  let fill = null;
  if (sf) fill = colorOf(sf, theme);
  else if (gf) { const gs = one(gf, 'a', 'gs'); fill = gs ? colorOf(gs, theme) : null; }
  const ln = kid(spPr, 'a', 'ln');
  let stroke = null, lw = 1;
  if (ln && !kid(ln, 'a', 'noFill')) {
    const lsf = kid(ln, 'a', 'solidFill');
    stroke = lsf ? colorOf(lsf, theme) : null;
    lw = Math.max(0.75, ((parseInt(ln.getAttribute('w')) || 12700) / EMU_PT) * scale);
  }
  if (isPh && !fill && !stroke) return;
  const w = box.w * scale, h = box.h * scale;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  applyBox(ctx, box, scale);
  ctx.beginPath();
  if (prst === 'ellipse') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (prst === 'triangle') { ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); }
  else if (prst === 'diamond') { ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(0, h / 2); ctx.lineTo(-w / 2, 0); ctx.closePath(); }
  else if (prst === 'roundRect' && ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.12);
  else if (prst === 'line') { ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, h / 2); }
  else ctx.rect(-w / 2, -h / 2, w, h);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

const fontFor = (r, pxPerPt, defSize) => {
  const face = (r.face || 'Arial').replace(/^\+/, '');
  return `${r.i ? 'italic ' : ''}${r.b ? '700' : '400'} ${Math.max(4, (r.size || defSize) * pxPerPt)}px "${face}", sans-serif`;
};

function drawTextBlock(ctx, text, box, scale, theme, defaultColor, defSize) {
  if (!text || !text.paras.length || box.w <= 0 || box.h <= 0) return;
  const pxPerPt = scale * EMU_PT;
  const W = box.w * scale, H = box.h * scale;
  const x = -W / 2 + text.insets.l * scale;
  const y = -H / 2 + text.insets.t * scale;
  const w = Math.max(4, W - (text.insets.l + text.insets.r) * scale);
  const h = Math.max(4, H - (text.insets.t + text.insets.b) * scale);

  const lines = [];
  for (const p of text.paras) {
    const runs = p.runs.length ? p.runs : [{ text: '', size: 0, b: false, i: false, color: null, face: 'Arial' }];
    const tokens = [];
    if (p.bullet) tokens.push({ t: `${p.bullet} `, r: runs[0] });
    for (const r of runs) for (const part of r.text.split(/(\s+)/)) if (part) tokens.push({ t: part, r });

    let line = [], lw = 0;
    for (const tok of tokens) {
      if (tok.t === '\n') { lines.push({ tokens: line, algn: p.algn }); line = []; lw = 0; continue; }
      ctx.font = fontFor(tok.r, pxPerPt, defSize);
      const tw = ctx.measureText(tok.t).width;
      if (lw + tw > w && line.length && !/^\s+$/.test(tok.t)) { lines.push({ tokens: line, algn: p.algn }); line = []; lw = 0; }
      if (/^\s+$/.test(tok.t) && !line.length) continue;
      line.push({ ...tok, w: tw });
      lw += tw;
    }
    lines.push({ tokens: line, algn: p.algn });
  }

  const lineH = (l) => Math.max(1, ...l.tokens.map((t) => (t.r.size || defSize) * pxPerPt)) * 1.22;
  const totalH = lines.reduce((s, l) => s + lineH(l), 0);
  let yy = y;
  if (text.anchor === 'ctr') yy = y + Math.max(0, (h - totalH) / 2);
  else if (text.anchor === 'b') yy = y + Math.max(0, h - totalH);

  ctx.save();
  applyBox(ctx, box, scale);
  ctx.beginPath(); ctx.rect(x - 2, y - 2, w + 4, h + 4); ctx.clip();
  ctx.textBaseline = 'top';
  for (const l of lines) {
    const tw = l.tokens.reduce((s, t) => s + t.w, 0);
    let xx = x;
    if (l.algn === 'ctr') xx = x + (w - tw) / 2;
    else if (l.algn === 'r') xx = x + w - tw;
    for (const t of l.tokens) {
      ctx.font = fontFor(t.r, pxPerPt, defSize);
      ctx.fillStyle = t.r.color || defaultColor;
      ctx.fillText(t.t, xx, yy);
      xx += t.w;
    }
    yy += lineH(l);
  }
  ctx.restore();
}

async function drawPic(ctx, pic, box, st) {
  const blip = one(pic, 'a', 'blip');
  const rid = blip?.getAttributeNS(NS.r, 'embed');
  const rel = rid && st.rels[rid];
  if (!rel) return;
  const img = await loadZipImage(st.zip, resolvePath(st.base, rel.target));
  if (!img) return;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  const sr = one(pic, 'a', 'srcRect');
  if (sr) {
    const l = (+sr.getAttribute('l') || 0) / 100000, t = (+sr.getAttribute('t') || 0) / 100000;
    const r = (+sr.getAttribute('r') || 0) / 100000, b = (+sr.getAttribute('b') || 0) / 100000;
    sx = sw * l; sy = sh * t; sw *= Math.max(0.01, 1 - l - r); sh *= Math.max(0.01, 1 - t - b);
  }
  const w = box.w * st.scale, h = box.h * st.scale;
  ctx.save();
  applyBox(ctx, box, st.scale);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function renderTable(ctx, tbl, box, st) {
  const cols = all(tbl, 'a', 'gridCol').map((c) => +c.getAttribute('w') || 0);
  const rows = kids(tbl, 'a', 'tr');
  const totalW = cols.reduce((a, b) => a + b, 0) || 1;
  const rowHs = rows.map((r) => +r.getAttribute('h') || 0);
  const totalH = rowHs.reduce((a, b) => a + b, 0) || 1;
  let y = box.y;
  rows.forEach((tr, ri) => {
    const h = (box.h * rowHs[ri]) / totalH;
    let x = box.x;
    kids(tr, 'a', 'tc').forEach((tc, ci) => {
      const w = (box.w * (cols[ci] || 1)) / totalW;
      const tcPr = kid(tc, 'a', 'tcPr');
      const sf = tcPr && kid(tcPr, 'a', 'solidFill');
      ctx.fillStyle = sf ? colorOf(sf, st.theme) : 'rgba(128,128,128,0.06)';
      ctx.fillRect(x * st.scale, y * st.scale, w * st.scale, h * st.scale);
      ctx.strokeStyle = 'rgba(128,128,128,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * st.scale, y * st.scale, w * st.scale, h * st.scale);
      const tx = kid(tc, 'a', 'txBody');
      if (tx) drawTextBlock(ctx, readText(tx, st.theme), { x, y, w, h, rot: 0 }, st.scale, st.theme, st.defaultColor, 14);
      x += w;
    });
    y += h;
  });
}

const ID = (v) => v;
function mapperFor(grp) {
  const x = one(kid(grp, 'p', 'grpSpPr'), 'a', 'xfrm');
  if (!x) return ID;
  const off = kid(x, 'a', 'off'), ext = kid(x, 'a', 'ext'), cho = kid(x, 'a', 'chOff'), che = kid(x, 'a', 'chExt');
  if (!off || !ext || !cho || !che) return ID;
  const ox = +off.getAttribute('x'), oy = +off.getAttribute('y');
  const ex = +ext.getAttribute('cx'), ey = +ext.getAttribute('cy');
  const cx0 = +cho.getAttribute('x'), cy0 = +cho.getAttribute('y');
  const cw = +che.getAttribute('cx') || 1, ch = +che.getAttribute('cy') || 1;
  const sx = ex / cw, sy = ey / ch;
  return (b) => ({ ...b, x: ox + (b.x - cx0) * sx, y: oy + (b.y - cy0) * sy, w: b.w * sx, h: b.h * sy });
}

function defaultBox(type, st) {
  if (type === 'title' || type === 'ctrTitle') return { x: st.cx * 0.05, y: st.cy * 0.06, w: st.cx * 0.9, h: st.cy * 0.16, rot: 0 };
  return { x: st.cx * 0.05, y: st.cy * 0.26, w: st.cx * 0.9, h: st.cy * 0.66, rot: 0 };
}

async function walk(node, st, map) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType !== 1) continue;
    const ln = child.localName;
    if (ln === 'sp' || ln === 'cxnSp') {
      const spPr = kid(child, 'p', 'spPr');
      const ph = phInfo(child);
      let box = readXfrm(spPr);
      if (!box && ph) box = st.phMap[`idx:${ph.idx}`] || st.phMap[`type:${ph.type}`] || defaultBox(ph.type, st);
      if (!box) box = defaultBox('body', st);
      box = map(box);
      paintGeometry(st.ctx, spPr, box, st.scale, st.theme, !!ph);
      const tx = kid(child, 'p', 'txBody');
      if (tx) {
        const defSize = ph && (ph.type === 'title' || ph.type === 'ctrTitle') ? 32 : 18;
        drawTextBlock(st.ctx, readText(tx, st.theme), box, st.scale, st.theme, st.defaultColor, defSize);
      }
    } else if (ln === 'pic') {
      const box = map(readXfrm(kid(child, 'p', 'spPr')) || defaultBox('body', st));
      await drawPic(st.ctx, child, box, st);
    } else if (ln === 'grpSp') {
      const m = mapperFor(child);
      await walk(child, st, (b) => map(m(b)));
    } else if (ln === 'graphicFrame') {
      const xf = kid(child, 'p', 'xfrm');
      const off = xf && kid(xf, 'a', 'off'), ext = xf && kid(xf, 'a', 'ext');
      const box = map(off && ext
        ? { x: +off.getAttribute('x') || 0, y: +off.getAttribute('y') || 0, w: +ext.getAttribute('cx') || 0, h: +ext.getAttribute('cy') || 0, rot: 0 }
        : defaultBox('body', st));
      const tbl = one(child, 'a', 'tbl');
      if (tbl) renderTable(st.ctx, tbl, box, st);
      else {
        const text = all(child, 'a', 't').map((t) => t.textContent).join(' ');
        if (text.trim()) {
          drawTextBlock(st.ctx, {
            anchor: 't', insets: { l: 45720, r: 45720, t: 45720, b: 45720 },
            paras: [{ algn: 'l', bullet: null, runs: [{ text, size: 14, b: false, i: false, color: null, face: 'Arial' }] }]
          }, box, st.scale, st.theme, st.defaultColor, 14);
        }
      }
    }
  }
}

async function getDoc(zip, path, cache) {
  if (!cache.docs.has(path)) {
    const f = zip.file(path);
    cache.docs.set(path, f ? parseXml(await f.async('string')) : null);
  }
  return cache.docs.get(path);
}
async function getRels(zip, path, cache) {
  const rp = relsPath(path);
  if (!cache.rels.has(rp)) cache.rels.set(rp, await readRels(zip, rp));
  return cache.rels.get(rp);
}

async function renderSlideCanvas(zip, slidePath, cx, cy, scale, theme, cache) {
  const slideDoc = await getDoc(zip, slidePath, cache);
  if (!slideDoc) throw new Error(`Slide package part missing: ${slidePath}`);
  const rels = await getRels(zip, slidePath, cache);

  let layoutPath = null, layoutDoc = null, layoutRels = null, masterPath = null, masterDoc = null, masterRels = null;
  const lRef = findByType(rels, 'slideLayout');
  if (lRef) {
    layoutPath = resolvePath(slidePath, lRef.target);
    layoutDoc = await getDoc(zip, layoutPath, cache);
    layoutRels = await getRels(zip, layoutPath, cache);
    if (layoutDoc && !cache.ph.has(layoutPath)) cache.ph.set(layoutPath, layoutPhMap(layoutDoc));
    const mRef = findByType(layoutRels, 'slideMaster');
    if (mRef) {
      masterPath = resolvePath(layoutPath, mRef.target);
      masterDoc = await getDoc(zip, masterPath, cache);
      masterRels = await getRels(zip, masterPath, cache);
    }
  }

  let bg = { color: '#ffffff', img: null };
  for (const [d, rl, base] of [[slideDoc, rels, slidePath], [layoutDoc, layoutRels, layoutPath], [masterDoc, masterRels, masterPath]]) {
    if (!d) continue;
    const b = one(d, 'p', 'bg');
    if (!b) continue;
    const sf = one(b, 'a', 'solidFill'), gf = one(b, 'a', 'gradFill'), bf = one(b, 'a', 'blipFill');
    if (sf) bg = { color: colorOf(sf, theme) || '#ffffff' };
    else if (gf) { const gs = one(gf, 'a', 'gs'); bg = { color: (gs && colorOf(gs, theme)) || '#ffffff' }; }
    else if (bf) {
      const rid = one(bf, 'a', 'blip')?.getAttributeNS(NS.r, 'embed');
      const rel = rl && rl[rid];
      if (rel) bg = { color: '#ffffff', img: await loadZipImage(zip, resolvePath(base, rel.target)) };
    }
    break;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cx * scale));
  canvas.height = Math.max(1, Math.round(cy * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (bg.img) ctx.drawImage(bg.img, 0, 0, canvas.width, canvas.height);

  const st = {
    zip, rels, base: slidePath, theme, scale, ctx, cx, cy,
    phMap: (layoutPath && cache.ph.get(layoutPath)) || {},
    defaultColor: lumCss(bg.color) > 0.5 ? '#141414' : '#f4f4f4'
  };
  const tree = one(slideDoc, 'p', 'spTree');
  if (tree) await walk(tree, st, ID);
  return canvas;
}

async function openDeck(file) {
  let zip;
  try { zip = await JSZip.loadAsync(file); }
  catch { throw new Error('This file is not a readable .pptx package.'); }
  const presFile = zip.file('ppt/presentation.xml');
  if (!presFile) throw new Error('Missing presentation.xml — this is not a PowerPoint file.');
  const presDoc = parseXml(await presFile.async('string'));
  const sz = one(presDoc, 'p', 'sldSz');
  const cx = +sz?.getAttribute('cx') || 12192000;
  const cy = +sz?.getAttribute('cy') || 6858000;
  const presRels = await readRels(zip, 'ppt/_rels/presentation.xml.rels');
  let order = all(presDoc, 'p', 'sldId')
    .map((s) => s.getAttributeNS(NS.r, 'id'))
    .map((id) => presRels[id]?.target)
    .filter(Boolean)
    .map((t) => resolvePath('ppt/presentation.xml', t));
  if (!order.length) {
    order = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a, b) => (+a.match(/\d+/)[0]) - (+b.match(/\d+/)[0]));
  }
  if (!order.length) throw new Error('No slides were found in this presentation.');
  return { zip, cx, cy, order };
}

export async function readPptxMeta(file) {
  const { cx, cy, order } = await openDeck(file);
  return { slides: order.length, wIn: cx / EMU_IN, hIn: cy / EMU_IN };
}

export async function pptxToPdf(file, settings, { onProgress, isCancelled } = {}) {
  const { zip, cx, cy, order } = await openDeck(file);
  const indices = parsePageRange(settings.range, order.length);
  const theme = await readTheme(zip);
  const target = RENDER_SIZES[settings.resolution]?.px || 1920;
  const scale = target / cx;
  const pw = cx / EMU_PT, ph = cy / EMU_PT;
  const orientation = pw > ph ? 'landscape' : 'portrait';
  const doc = new jsPDF({ orientation, unit: 'pt', format: [pw, ph], compress: true });
  const cache = { docs: new Map(), rels: new Map(), ph: new Map() };
  const margin = (settings.margin || 0) * (72 / 25.4);

  for (let k = 0; k < indices.length; k++) {
    if (isCancelled?.()) throw abortError();
    onProgress?.(k, indices.length, `Slide ${indices[k] + 1}`);
    const canvas = await renderSlideCanvas(zip, order[indices[k]], cx, cy, scale, theme, cache);
    if (k > 0) doc.addPage([pw, ph], orientation);
    if (margin > 0) { doc.setFillColor('#ffffff'); doc.rect(0, 0, pw, ph, 'F'); }
    const cw = pw - margin * 2, ch = ph - margin * 2;
    const ia = canvas.width / canvas.height;
    let dw, dh;
    if (ia > cw / ch) { dw = cw; dh = cw / ia; } else { dh = ch; dw = ch * ia; }
    doc.addImage(canvas.toDataURL('image/jpeg', settings.quality), 'JPEG', (pw - dw) / 2, (ph - dh) / 2, dw, dh, undefined, 'FAST');
    canvas.width = canvas.height = 0;
    onProgress?.(k + 1, indices.length, `Slide ${indices[k] + 1}`);
    await yieldFrame();
  }

  if (isCancelled?.()) throw abortError();
  onProgress?.(indices.length, indices.length, 'Binding document…');
  const blob = doc.output('blob');
  return { blob, url: URL.createObjectURL(blob), size: blob.size, pages: indices.length };
}