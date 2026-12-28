// © B34N5 2026. All rights reserved.
// Trait Builder v4.0 live NFT pixel and palette analyzer.
// Samples a user-looked-up image on an offscreen canvas. CORS blocks fall back without throwing.

const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');

function median(arr) {
  if (!arr.length) return null;
  const s = arr.slice().sort((a, b) => a - b);
  return s[s.length >> 1];
}

function regionColour(data, w, h, x0, y0, x1, y1, pred, bgRgb) {
  const rs = [], gs = [], bs = [];
  const xa = Math.max(0, x0 | 0), ya = Math.max(0, y0 | 0);
  const xb = Math.min(w, x1 | 0), yb = Math.min(h, y1 | 0);
  for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
    const i = (y * w + x) * 4;
    const a = data[i + 3];
    if (a < 24) continue;
    const p = [data[i], data[i + 1], data[i + 2], a];
    if (bgRgb && Math.hypot(p[0] - bgRgb[0], p[1] - bgRgb[1], p[2] - bgRgb[2]) < 34) continue;
    if (pred && !pred(p)) continue;
    rs.push(p[0]); gs.push(p[1]); bs.push(p[2]);
  }
  if (rs.length < 6) return null;
  return hex(median(rs), median(gs), median(bs));
}

function hexRgb(value) {
  if (!value || value[0] !== '#' || value.length < 7) return null;
  return [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];
}

function farFrom(hex, other, min = 36) {
  const a = hexRgb(hex), b = hexRgb(other);
  if (!a || !b) return true;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) >= min;
}

export function samplePaletteFromRGBA(data, w, h) {
  const px = (x, y) => {
    const i = (Math.max(0, Math.min(h - 1, y | 0)) * w + Math.max(0, Math.min(w - 1, x | 0))) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
  const corners = [px(1, 1), px(w - 2, 1), px(1, h - 2), px(w - 2, h - 2)];
  const bgRgb = corners.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
  const bg = hex(bgRgb[0], bgRgb[1], bgRgb[2]);
  const head = regionColour(data, w, h, w * 0.22, h * 0.08, w * 0.78, h * 0.42, null, bgRgb);
  const torso = regionColour(data, w, h, w * 0.24, h * 0.46, w * 0.76, h * 0.80, null, bgRgb);
  const headRgb = hexRgb(head);
  const torsoRgb = hexRgb(torso);
  const accent = regionColour(data, w, h, w * 0.28, h * 0.18, w * 0.72, h * 0.46, p => {
    const chroma = Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]);
    const L = (p[0] + p[1] + p[2]) / 3;
    if (!(chroma > 36 && L > 36 && L < 235)) return false;
    if (headRgb && Math.hypot(p[0] - headRgb[0], p[1] - headRgb[1], p[2] - headRgb[2]) < 42) return false;
    if (torsoRgb && Math.hypot(p[0] - torsoRgb[0], p[1] - torsoRgb[1], p[2] - torsoRgb[2]) < 42) return false;
    return true;
  }, bgRgb);
  const headCol = head || torso || '#c4a07a';
  const torsoCol = torso || head || '#4a5568';
  const accentCol = (accent && farFrom(accent, headCol) && farFrom(accent, torsoCol)) ? accent : (accent || '#7fe6ff');
  return {
    head: headCol,
    torso: torsoCol,
    accent: accentCol,
    bg,
    source: 'pixels'
  };
}

function drawToCanvas(img, maxSide = 128) {
  const iw = img.naturalWidth || img.width || 64;
  const ih = img.naturalHeight || img.height || 64;
  const scale = Math.min(1, maxSide / Math.max(iw, ih));
  const w = Math.max(16, Math.round(iw * scale));
  const h = Math.max(16, Math.round(ih * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas: c, ctx, w, h };
}

function loadImage(src, cors) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('image load failed'));
    im.src = src;
  });
}

async function loadReadableImage(src) {
  if (!src) return null;
  if (src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/') || !/^https?:/i.test(src)) {
    try { return await loadImage(src, false); } catch { return null; }
  }
  try { return await loadImage(src, true); } catch { /* CORS image path blocked */ }
  try {
    const res = await fetch(src, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    try { return await loadImage(url, false); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
  } catch {
    return null;
  }
}

export async function analyzeNftImage(src) {
  const img = await loadReadableImage(src);
  if (!img) return { palette: null, canvas: null, image: null, blocked: true };
  try {
    const drawn = drawToCanvas(img, 160);
    const data = drawn.ctx.getImageData(0, 0, drawn.w, drawn.h).data;
    return { palette: samplePaletteFromRGBA(data, drawn.w, drawn.h), canvas: drawn.canvas, image: img, blocked: false };
  } catch {
    return { palette: null, canvas: null, image: img, blocked: true };
  }
}

const SAMPLE_LOOK = {
  'Street Hare': { bg: '#1a2744', head: '#8a5a32', torso: '#3d4c6b', accent: '#e8c27a', kind: 'hare' },
  'Cyber Cat': { bg: '#101828', head: '#8b93a3', torso: '#2a3348', accent: '#3ef0ff', kind: 'cat' },
  'Cozy Bear': { bg: '#2a1c28', head: '#a56b3c', torso: '#c9a27a', accent: '#d7b4ff', kind: 'bear' },
  'Frog King': { bg: '#123024', head: '#2f9a45', torso: '#1f6b38', accent: '#e0b040', kind: 'frog' },
  'Neon Dragon': { bg: '#102018', head: '#2f8f4a', torso: '#1d5c34', accent: '#7dffb0', kind: 'dragon' },
  'Mecha Bot': { bg: '#161820', head: '#8d97a6', torso: '#3a4250', accent: '#5ff8ff', kind: 'robot' },
  'Fox Mage': { bg: '#241428', head: '#d4782a', torso: '#5b3d8f', accent: '#f0c36a', kind: 'fox' },
  'Classic B34N5': { bg: '#1c1630', head: '#d2b48c', torso: '#c4a882', accent: '#3d7cff', kind: 'bean' }
};

export function proceduralSampleArt(name, spec) {
  const look = SAMPLE_LOOK[name] || {
    bg: '#1a1430',
    head: (spec && spec.colours && spec.colours.body) || '#c4a07a',
    torso: (spec && spec.features && spec.features.clothes && spec.features.clothes.colour) || '#4a5568',
    accent: (spec && spec.colours && spec.colours.accent) || '#7fe6ff',
    kind: (spec && spec.type) || 'bean'
  };
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = look.bg; g.fillRect(0, 0, 256, 256);
  g.fillStyle = look.torso;
  g.beginPath(); g.roundRect(62, 128, 132, 108, 36); g.fill();
  g.fillStyle = look.head;
  if (look.kind === 'hare') {
    g.beginPath(); g.ellipse(96, 46, 16, 46, -0.18, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(160, 46, 16, 46, 0.18, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f0c2b0';
    g.beginPath(); g.ellipse(96, 50, 7, 28, -0.18, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(160, 50, 7, 28, 0.18, 0, Math.PI * 2); g.fill();
    g.fillStyle = look.head;
  }
  if (look.kind === 'cat' || look.kind === 'fox') {
    g.beginPath(); g.moveTo(70, 78); g.lineTo(86, 18); g.lineTo(118, 74); g.fill();
    g.beginPath(); g.moveTo(186, 78); g.lineTo(170, 18); g.lineTo(138, 74); g.fill();
  }
  if (look.kind === 'bear') {
    g.beginPath(); g.arc(78, 62, 22, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(178, 62, 22, 0, Math.PI * 2); g.fill();
  }
  if (look.kind === 'frog') {
    g.beginPath(); g.ellipse(92, 58, 28, 24, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(164, 58, 28, 24, 0, 0, Math.PI * 2); g.fill();
  }
  g.beginPath(); g.ellipse(128, 96, look.kind === 'frog' ? 78 : 62, look.kind === 'frog' ? 52 : 58, 0, 0, Math.PI * 2); g.fill();
  if (look.kind === 'robot') {
    g.fillStyle = look.accent;
    g.fillRect(78, 84, 100, 22);
    g.fillStyle = '#0b1220';
    g.fillRect(86, 90, 84, 10);
  } else {
    g.fillStyle = '#f7f4ee';
    g.beginPath(); g.arc(104, 92, look.kind === 'frog' ? 16 : 11, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(152, 92, look.kind === 'frog' ? 16 : 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = look.accent;
    g.beginPath(); g.arc(106, 94, look.kind === 'frog' ? 8 : 6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(154, 94, look.kind === 'frog' ? 8 : 6, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#f4efe6';
  g.beginPath(); g.ellipse(128, 122, 22, 14, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = look.accent;
  g.lineWidth = 4;
  g.beginPath(); g.arc(128, 128, 16, 0.15, Math.PI - 0.15); g.stroke();
  return c;
}

export function luminanceMaps(source, size = 96) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, size, size);
  let data;
  try { data = ctx.getImageData(0, 0, size, size).data; }
  catch { return null; }
  const bump = document.createElement('canvas');
  bump.width = size; bump.height = size;
  const bctx = bump.getContext('2d');
  const out = bctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const L = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
    height[p] = L;
    const v = Math.round(L * 255);
    out.data[i] = out.data[i + 1] = out.data[i + 2] = v;
    out.data[i + 3] = 255;
  }
  bctx.putImageData(out, 0, 0);
  return { bump, height, size, art: c };
}

export function applyPaletteToSpec(spec, palette) {
  if (!spec || !palette) return spec;
  spec.artPalette = palette;
  spec.colours = spec.colours || {};
  if (palette.head) spec.colours.body = palette.head;
  if (palette.torso) {
    spec.colours.clothes = palette.torso;
    if (spec.features && spec.features.clothes) spec.features.clothes.colour = palette.torso;
  }
  if (palette.accent) {
    spec.colours.accent = palette.accent;
    spec.colours.visor = palette.accent;
    if (spec.features && spec.features.eyes) spec.features.eyes.colour = palette.accent;
  }
  if (palette.bg) spec.colours.aura = palette.bg;
  spec.matched = [...new Set([...(spec.matched || []), 'palette:pixels'])];
  return spec;
}
