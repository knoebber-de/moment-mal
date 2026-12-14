// Generative poster in the manner of Swiss (International Typographic Style)
// graphic design: a strict column grid, flush-left grotesk type, hard scale
// contrast, a few geometric forms and reduced line work. The sheet is flat,
// or carries the site's background structure as posterised bands or, now
// and then, soft smoke. Every opening draws a new composition from a fresh
// seed; the result is a still image (no animation).
//
// The poster sits beneath the header and navigation, inside a frame half as
// wide as their distance to the screen edge. Content: DESIGN IST NICHT
// KUNST IST NICHT DESIGN, in words or with ≠, and at the foot of every sheet
// the two sentences that explain it. Colours and typefaces are the site's
// own; the ≠ is drawn, in the stroke weight of the face around it.

const NEQ = '≠';
// a poster speaks either in words or in signs
const CONTENT = {
  words: {
    lines: ['DESIGN', 'IST NICHT', 'KUNST', 'IST NICHT', 'DESIGN'],
    sentence: 'DESIGN IST NICHT KUNST IST NICHT DESIGN',
    loop: 'DESIGN IST NICHT KUNST IST NICHT ', // a ring closes it by itself
    column: ['DESIGN IST NICHT', 'KUNST IST NICHT DESIGN'],
    halftone: ['DESIGN IST', 'NICHT KUNST', 'IST NICHT DESIGN'],
    crop: ['DESIGN', 'KUNST', 'NICHT'],
  },
  neq: {
    lines: ['DESIGN', NEQ, 'KUNST', NEQ, 'DESIGN'],
    sentence: `DESIGN ${NEQ} KUNST ${NEQ} DESIGN`,
    loop: `DESIGN ${NEQ} KUNST ${NEQ} `,
    column: [`DESIGN ${NEQ} KUNST`, `${NEQ} DESIGN`],
    halftone: [`DESIGN ${NEQ}`, `KUNST ${NEQ}`, 'DESIGN'],
    crop: [NEQ, NEQ, 'DESIGN', 'KUNST'],
  },
};
// the empty pages (photo, graphic) wear a poster of their own: work in
// progress, without the explanation at the foot
export const WIP = {
  lines: ['WORK', 'IN', 'PROGRESS'],
  sentence: 'WORK IN PROGRESS',
  loop: 'WORK IN PROGRESS ',
  column: ['WORK IN', 'PROGRESS'],
  halftone: ['WORK', 'IN', 'PROGRESS'],
  crop: ['WIP', 'WIP', 'WORK', 'PROGRESS'],
  cells: [[...'WIP']],
  notes: false,
};
// the grid poster: one sign per cell, one word per row in landscape
const CELL_ROWS = [[...'DESIGN'], [NEQ, ...'KUNST', NEQ], [...'DESIGN']];
// the explanation, on every sheet: what the poster says, and why — each
// sheet states it one way or the other
const NOTES = [
  ['Gutes Design funktioniert.', 'Gute Kunst beschäftigt.'],
  ['Design muss funktionieren.', 'Kunst muss beschäftigen.'],
];

export const COLORS = { black: '#000000', cream: '#efeae0', orange: '#ff5a14' };
const { black, cream, orange } = COLORS;

const FONTS = {
  anton: (s) => `400 ${s}px Anton`,
  anybody: (s) => `900 ${s}px Anybody`,
  playfair: (s) => `italic 500 ${s}px "Playfair Display"`,
  inter: (s) => `700 ${s}px Inter`,
};

// bg: sheet · fg: type and frame · accent: forms · ink: header and
// navigation (always legible on the sheet) · bullet: the logo's ●
// (w: how often a palette is drawn)
const PALETTES = [
  { w: 3, bg: cream, fg: black, accent: orange, ink: black, bullet: orange },
  { w: 3, bg: black, fg: cream, accent: orange, ink: cream, bullet: orange },
  { w: 2, bg: orange, fg: black, accent: cream, ink: black, bullet: cream },
  { w: 2, bg: cream, fg: orange, accent: black, ink: black, bullet: orange },
  { w: 2, bg: black, fg: orange, accent: cream, ink: cream, bullet: orange },
  { w: 1, bg: cream, fg: black, accent: black, ink: black, bullet: orange },
  { w: 1, bg: orange, fg: cream, accent: black, ink: black, bullet: cream },
];

/* ------------------------------------------------------------------ */
/* guard against Nazi symbolism                                        */
/* ------------------------------------------------------------------ */

// Black, cream and a red-orange, bars, discs and a grid: the material of
// Swiss posters is also the material of Nazi iconography. Every sheet is
// kept clear of these readings:
// · NS flag / armband: a light disc on the orange sheet with black type in
//   or round it. On orange sheets with a cream accent the forms are never
//   discs. The ring (type run round a disc, read as a roundel) is never
//   set on an orange sheet, nor round a cream disc on a black one.
// · Ring with SS: letters set radially round a disc read as an emblem; a
//   phrase holding "SS" (WORK IN PROGRESS) is never run round a ring.
// · Schwarz-Weiß-Rot: three stacked strips black – cream – orange (either
//   way up) are never set, counting the sheet's margins above and below.
// · Celtic cross / crosshair: no hairline rule runs through the centre of
//   a form, so line work never crosses a disc like a cross in a circle.
// · Cross, swastika: filled cells never form a pattern that is symmetric
//   under a quarter turn (plus, saltire, hooked cross) in any square window.

// is the sheet orange with a cream accent: the NS flag's red, white, black
const flagColours = (pal) => pal.bg === orange && pal.accent === cream;
// may this composition be drawn on this sheet with this content?
function allowed(compose, pal, content) {
  if (compose === ring) return pal.bg !== orange && pal.accent !== cream && !/SS/i.test(content.loop);
  return true;
}

// three neighbouring strips reading black – cream – orange, in either order
export function flagStripes(colours) {
  for (let i = 0; i + 2 < colours.length; i++) {
    const [a, b, c] = colours.slice(i, i + 3);
    if (b === cream && ((a === black && c === orange) || (a === orange && c === black))) return true;
  }
  return false;
}

// filled cells (a set of "col,row" keys) that show a pattern with a quarter
// turn symmetry, of at least three cells, inside some square window of
// three cells or more
export function quarterSymmetric(filled, cx, cy) {
  const has = (c, r) => filled.has(`${c},${r}`);
  for (let n = 3; n <= Math.min(cx, cy); n++) {
    for (let r0 = 0; r0 + n <= cy; r0++) {
      for (let c0 = 0; c0 + n <= cx; c0++) {
        let count = 0;
        let symmetric = true;
        for (let r = 0; r < n && symmetric; r++) {
          for (let c = 0; c < n; c++) {
            const v = has(c0 + c, r0 + r);
            if (v) count++;
            // rotated a quarter turn: (c, r) → (n-1-r, c)
            if (v !== has(c0 + n - 1 - r, r0 + c)) {
              symmetric = false;
              break;
            }
          }
        }
        // lone cells are no symbol, and a solid block is just a field
        if (symmetric && count >= 3 && count < n * n) return true;
      }
    }
  }
  return false;
}


/* ------------------------------------------------------------------ */
/* randomness and structure                                            */
/* ------------------------------------------------------------------ */

// small, fast seeded PRNG so a poster can be redrawn identically on resize
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbm(x, y, octaves = 5) {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < octaves; i++) {
    v += a * noise2(x, y);
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 3.1;
    a *= 0.5;
  }
  return v;
}

const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The site's background structure as a flat field: domain-warped smoke,
// normalised to 0…1. `scale` is the number of noise features across the sheet.
function noiseField(w, h, rand, scale, octaves) {
  const ox = rand() * 100;
  const oy = rand() * 100;
  const s = scale / Math.max(w, h);
  const n = new Float32Array(w * h);
  let lo = 1;
  let hi = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x * s + ox;
      const py = y * s + oy;
      const qx = fbm(px, py, octaves);
      const qy = fbm(px + 5.2, py + 1.3, octaves);
      const v = fbm(px + 1.6 * qx, py + 1.6 * qy, octaves);
      n[y * w + x] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  const span = hi - lo || 1;
  for (let i = 0; i < n.length; i++) n[i] = (n[i] - lo) / span;
  return n;
}

// mode: 'smoke' soft clouds · 'bands' hard-edged posterised bands. Colour
// `color`, opacity up to `strength`. `nf` is the shared noise field (so a
// form's relief lines up with the sheet's structure), `levels` the number
// of bands.
function fieldCanvas(mode, color, strength, nf, levels) {
  const { n, w, h } = nf;
  const [r, g, b] = hexRgb(color);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let a = 0;
      if (mode === 'smoke') {
        a = smooth(0.3, 0.92, n[i]);
        a *= a * 0.5 + 0.5;
      } else {
        a = Math.floor(n[i] * levels) % 2 === 0 ? 1 : 0;
      }
      const j = i * 4;
      img.data[j] = r;
      img.data[j + 1] = g;
      img.data[j + 2] = b;
      img.data[j + 3] = Math.round(255 * strength * a);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* ------------------------------------------------------------------ */
/* grid and drawing tools                                              */
/* ------------------------------------------------------------------ */

function tools(ctx, W, H, rand, reserve, pal, style, content) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const range = (a, b) => a + rand() * (b - a);
  const chance = (p) => rand() < p;

  // the grid every element snaps to; top/bottom keep clear of header/nav
  const portrait = H > W;
  const m = Math.round(Math.min(W, H) * range(0.035, 0.07));
  const cols = portrait ? pick([3, 4, 6]) : pick([4, 6, 8, 12]);
  const gut = Math.round(m * range(0.35, 0.6));
  const colW = (W - 2 * m - (cols - 1) * gut) / cols;
  const colX = (i) => m + i * (colW + gut);
  const span = (n) => n * colW + (n - 1) * gut;

  // The explanation: a fixed block of information text at the foot of the
  // grid, below a hairline rule, the two sentences side by side on wide
  // sheets and one above the other on narrow ones. The grid above ends
  // where this block begins, so nothing is ever set over it.
  const noteSize = Math.max(11, Math.min(17, Math.min(W, H) * 0.0165));
  const noteLead = noteSize * 1.3;
  const wrap = (str, width) => {
    ctx.font = FONTS.inter(noteSize);
    const out = [];
    let cur = '';
    for (const word of str.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && ctx.measureText(next).width > width) {
        out.push(cur);
        cur = word;
      } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  const sideBySide = W - 2 * m >= 560;
  const half = Math.max(1, Math.floor(cols / 2));
  const noteCols = sideBySide
    ? [{ x: m, w: span(half) }, { x: colX(half), w: span(cols - half) }]
    : [{ x: m, w: W - 2 * m }, { x: m, w: W - 2 * m }];
  const withNote = content.notes !== false;
  const note = withNote ? pick(NOTES) : [];
  const noteLines = note.map((str, i) => wrap(str, noteCols[i].w));
  const noteH = !withNote ? 0 : sideBySide
    ? Math.max(...noteLines.map((l) => l.length)) * noteLead
    : (noteLines[0].length + noteLines[1].length + 0.4) * noteLead;
  const noteGap = withNote ? Math.max(gut, noteLead * 1.2) : 0;
  const noteTop = H - Math.max(m, reserve.bottom) - noteH;

  const y0 = Math.max(m, reserve.top);
  const y1 = noteTop - noteGap;
  const innerH = y1 - y0;
  const rows = portrait ? pick([8, 12]) : pick([6, 8]);
  const rowH = innerH / rows;
  const rowY = (i) => y0 + i * rowH;
  const hair = Math.max(1, Math.round(Math.min(W, H) / 900));

  // The ≠ is drawn, not set: none of the faces has one. Its bars and
  // stroke follow the weight of the face it stands in.
  const NEQ_STROKE = { anton: 0.15, anybody: 0.17, inter: 0.13, playfair: 0.07 };
  const neqAdvance = (cap) => cap * 1.05;
  const neq = (x, base, cap, font, color) => {
    const th = cap * NEQ_STROKE[font];
    const w = cap * 0.9;
    const x0 = x + (neqAdvance(cap) - w) / 2;
    const mid = base - cap * 0.5;
    const off = cap * 0.12 + th / 2;
    ctx.fillStyle = color;
    ctx.fillRect(x0, mid - off - th / 2, w, th);
    ctx.fillRect(x0, mid + off - th / 2, w, th);
    ctx.strokeStyle = color;
    ctx.lineWidth = th;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(x0 + w * 0.3, base - cap * 0.02);
    ctx.lineTo(x0 + w * 0.7, base - cap * 0.98);
    ctx.stroke();
  };
  const plain = (text, font, size) => {
    ctx.font = FONTS[font](size);
    const mm = ctx.measureText(text);
    return { width: mm.width, left: mm.actualBoundingBoxLeft, ascent: mm.actualBoundingBoxAscent };
  };
  const metrics = (text, font, size) => {
    if (!text.includes(NEQ)) return plain(text, font, size);
    const cap = plain('H', font, size).ascent;
    const parts = text.split(NEQ);
    const width = parts.reduce((s, p) => s + (p ? plain(p, font, size).width : 0), 0) + (parts.length - 1) * neqAdvance(cap);
    return { width, left: parts[0] ? plain(parts[0], font, size).left : 0, ascent: cap };
  };
  // size at which `text` is `width` wide / the capitals are `height` tall
  const fitWidth = (text, font, width) => (100 * width) / metrics(text, font, 100).width;
  const fitCap = (font, height) => (100 * height) / metrics('H', font, 100).ascent;
  const capOf = (font, size) => metrics('H', font, size).ascent;

  // a display face for the big words: grotesk, as Swiss posters are. The
  // serif only comes in as a single accent word, mostly in lower case.
  const face = (forced) => {
    const font = forced || pick(['inter', 'inter', 'anton', 'anybody']);
    const lower = font === 'playfair' && chance(0.7);
    return { font, fmt: (s) => (lower ? s.toLowerCase() : s) };
  };

  const text = (str, font, size, x, y, color) => {
    // flush-left on the ink, not on the side bearing
    let cx = x + metrics(str, font, size).left;
    const cap = plain('H', font, size).ascent;
    str.split(NEQ).forEach((part, i) => {
      if (i) {
        neq(cx, y, cap, font, color);
        cx += neqAdvance(cap);
      }
      if (!part) return;
      ctx.font = FONTS[font](size);
      ctx.fillStyle = color;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(part, cx, y);
      cx += ctx.measureText(part).width;
    });
  };

  // structure fields: the noise is computed once per poster (a soft one for
  // smoke, a finer one for lines and bands), every tint is made from it
  const noises = {};
  const noiseFor = (mode) => {
    const kind = mode === 'smoke' ? 'smooth' : 'hard';
    if (!noises[kind]) {
      const big = Math.max(W, H);
      const k = kind === 'smooth' ? Math.ceil(big / 300) : Math.max(3, Math.ceil(big / 520));
      const w = Math.max(4, Math.ceil(W / k));
      const h = Math.max(4, Math.ceil(H / k));
      const scale = kind === 'smooth' ? range(1.6, 2.8) : range(2.2, 3.7);
      noises[kind] = { k, w, h, n: noiseField(w, h, rand, scale, kind === 'smooth' ? 5 : 4) };
    }
    return noises[kind];
  };
  const levels = { bands: 5 + Math.floor(rand() * 5), smoke: 0 };
  const cache = new Map();
  const field = (mode, tint, strength) => {
    const key = `${mode}|${tint}|${strength}`;
    if (!cache.has(key)) cache.set(key, fieldCanvas(mode, tint, strength, noiseFor(mode), levels[mode]));
    return cache.get(key);
  };
  const paint = (cnv) => {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cnv, 0, 0, W, H);
    ctx.restore();
  };
  // the sheet's own structure, over the whole ground
  const background = () => {
    if (style.mode === 'none') return;
    paint(field(style.mode, style.tint, style.sheet));
    if (style.extra) paint(field('smoke', style.tint, style.extraStrength));
  };
  // the same structure pressed into whatever path is current
  const texturePath = () => {
    if (style.mode === 'none') return;
    ctx.save();
    ctx.clip();
    paint(field(style.mode, style.formTint, style.form));
    if (style.extra) paint(field('smoke', style.formTint, style.extraStrength));
    ctx.restore();
  };

  // geometric forms: the disc and its Bauhaus relatives
  // (no light disc on the orange sheet: see the guard above)
  const kindOf = () =>
    flagColours(pal) ? pick(['square', 'half', 'quarter']) : pick(['disc', 'disc', 'disc', 'square', 'half', 'quarter']);
  const shape = (f, color, textured = false) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (f.kind === 'square') ctx.rect(f.x - f.r, f.y - f.r, 2 * f.r, 2 * f.r);
    else if (f.kind === 'half') {
      ctx.arc(f.x, f.y, f.r, f.rot, f.rot + Math.PI);
      ctx.closePath();
    } else if (f.kind === 'quarter') {
      ctx.moveTo(f.x, f.y);
      ctx.arc(f.x, f.y, f.r * 1.5, f.rot, f.rot + Math.PI / 2);
      ctx.closePath();
    } else ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
    if (textured) texturePath();
  };
  const makeForm = (x, y, r) => ({ kind: kindOf(), x, y, r, rot: pick([0, 1, 2, 3]) * (Math.PI / 2) });
  const disc = (x, y, r, color, textured = false) => shape({ kind: 'disc', x, y, r }, color, textured);

  const rule = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const ring = (x, y, r, color, width = hair) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  };
  const line = (xa, ya, xb, yb, color, width = hair) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(xa, ya);
    ctx.lineTo(xb, yb);
    ctx.stroke();
  };
  const faint = pal.ink === black ? 'rgba(0,0,0,0.25)' : 'rgba(239,234,224,0.25)';

  const drawNote = (color) => {
    if (!withNote) return;
    rule(m, noteTop - noteGap * 0.55, W - 2 * m, hair, color);
    ctx.font = FONTS.inter(noteSize);
    ctx.fillStyle = color;
    ctx.textBaseline = 'alphabetic';
    let y = noteTop + noteSize * 0.85;
    noteLines.forEach((lines, i) => {
      if (sideBySide) y = noteTop + noteSize * 0.85;
      lines.forEach((l) => {
        ctx.fillText(l, noteCols[i].x, y);
        y += noteLead;
      });
      y += noteLead * 0.4;
    });
  };

  return {
    content,
    pick, range, chance, portrait, m, y0, y1, innerH, cols, gut, colW, colX, span, rows, rowH, rowY, hair, faint,
    metrics, fitWidth, fitCap, capOf, face, text, neq, neqAdvance, background, drawNote, texturePath, makeForm, shape, disc, rule, ring, line,
    W, H, ctx, style, note,
  };
}

// a caption in the small, bold grotesk, one line per entry
function caption(t, x, y, color, lines = t.content.lines) {
  const size = Math.max(10, Math.min(t.W, t.H) * 0.016);
  const lead = size * 1.25;
  // never run off the sheet: shift left when the widest line would overflow
  const widest = Math.max(...lines.map((l) => t.metrics(l, 'inter', size).width));
  const left = Math.max(t.m, Math.min(x, t.W - t.m - widest));
  lines.forEach((l, i) => t.text(l, 'inter', size, left, y + i * lead, color));
}

// Reduced line work, one or two motifs per poster: faint column lines,
// a few hairline rules, an orbit drawn round a form.
function linework(t, pal, form) {
  const motifs = ['columns', 'rules', 'columns', 'rules'];
  if (form && form.kind === 'disc') motifs.push('orbit', 'orbit');
  const chosen = new Set([t.pick(motifs)]);
  if (t.chance(0.45)) chosen.add(t.pick(motifs));

  if (chosen.has('columns')) {
    for (let i = 1; i < t.cols; i++) {
      const x = t.colX(i) - t.gut / 2;
      t.line(x, t.y0, x, t.y1, t.faint);
    }
  }
  if (chosen.has('rules')) {
    const n = Math.floor(t.range(2, 5));
    for (let i = 0; i < n; i++) {
      const y = t.rowY(Math.floor(t.range(1, t.rows)));
      // never through a form's centre: no cross in a circle (see the guard)
      if (form && Math.abs(y - form.y) < form.r * 0.35) continue;
      t.line(t.m, y, t.W - t.m, y, t.faint);
    }
  }
  if (chosen.has('orbit') && form && form.kind === 'disc') {
    // an ellipse round the form: the site's orbit, flattened onto paper
    const { ctx } = t;
    const squash = t.range(0.25, 0.5);
    ctx.save();
    ctx.translate(form.x, form.y);
    ctx.rotate(t.range(-0.55, -0.12));
    ctx.scale(1, squash);
    t.ring(0, 0, form.r * t.range(1.25, 1.65), pal.fg, (t.hair * 1.5) / squash);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* compositions                                                        */
/* ------------------------------------------------------------------ */

// 1 — the four words stacked, each set as wide as its column span
function stack(t, pal) {
  const faces = [t.face(), t.face()];
  const lines0 = t.content.lines;
  const italicWord = t.chance(0.25) ? Math.floor(t.range(0, lines0.length)) : -1;
  const serif = t.face('playfair');
  const alignRight = t.chance(0.12);
  const lines = lines0.map((word, i) => {
    const f = i === italicWord ? serif : faces[i % 2];
    const w = f.fmt(word);
    const spanCols = w.length <= 1 ? t.pick([1, 2]) : w.length <= 3 ? t.pick([Math.ceil(t.cols / 2), t.cols]) : t.cols;
    const size = t.fitWidth(w, f.font, t.span(spanCols));
    return { w, font: f.font, size, cap: t.capOf(f.font, size), offset: t.pick([0, 0, 0, Math.floor(t.cols / 2)]) };
  });
  // a band of 1.5 rows stays free for rule and caption, opposite the type
  const gap = t.rowH * t.range(0.1, 0.25);
  const band = t.rowH * 1.5;
  // (only the type shrinks; the gaps between the lines stay as they are)
  const gaps = gap * (lines.length - 1);
  const caps = lines.reduce((s, l) => s + l.cap, 0);
  const k = Math.min(1, (t.innerH - band - gaps) / caps);
  lines.forEach((l) => {
    l.size *= k;
    l.cap *= k;
  });
  const total = caps * k + gaps;

  const form = t.makeForm(
    t.colX(Math.floor(t.range(1, t.cols))),
    t.rowY(Math.floor(t.range(1, t.rows))),
    Math.min(t.W, t.innerH) * t.range(0.16, 0.4),
  );
  t.shape(form, pal.accent, t.chance(0.7));
  linework(t, pal, form);

  const atBottom = t.chance(0.5);
  let y = atBottom ? t.y1 - total : t.y0;
  lines.forEach((l) => {
    y += l.cap;
    const width = t.metrics(l.w, l.font, l.size).width;
    const fits = t.span(l.offset) + t.gut + width < t.W - 2 * t.m;
    const x = alignRight ? t.W - t.m - width : l.offset && fits ? t.colX(l.offset) : t.m;
    t.text(l.w, l.font, l.size, x, y, pal.fg);
    y += gap;
  });
  // caption always on the outer side of the rule, never towards the type
  const ruleY = atBottom ? t.y0 + band * 0.7 : t.y1 - band * 0.55;
  const capY = atBottom ? ruleY - band * 0.25 : ruleY + band * 0.35;
  t.rule(t.m, ruleY, t.W - 2 * t.m, t.hair, pal.fg);
  caption(t, t.colX(alignRight ? 0 : t.cols - Math.min(2, t.cols)), capY, pal.fg, [t.content.sentence]);
}

// 2 — the phrase turned 90° in two tall lines, a small repeat beside it
function column(t, pal) {
  const { ctx } = t;
  const f = t.face();
  const len = t.innerH;
  const lines = t.content.column.map(f.fmt);
  // both lines share one size: the smaller fit, so both stay inside
  const size = Math.min(...lines.map((l) => t.fitWidth(l, f.font, len)));
  const cap = t.capOf(f.font, size);
  const small = t.fitWidth(f.fmt(t.content.sentence), f.font, len * t.pick([0.5, 0.38, 0.62]));
  const smallCap = t.capOf(f.font, small);
  const lead = cap * 0.16;
  const totalW = cap * 2 + lead + t.gut * 2 + smallCap;
  const left = t.chance(0.5);
  let x = left ? t.m : t.W - t.m - totalW;

  // the accent form sits in the free part of the sheet
  const freeX0 = left ? x + totalW + t.gut * 2 : t.m;
  const freeX1 = left ? t.W - t.m : x - t.gut * 2;
  let form = null;
  if (freeX1 - freeX0 > t.colW * 1.5) {
    form = t.makeForm(
      freeX0 + (freeX1 - freeX0) * t.range(0.35, 0.65),
      t.rowY(Math.floor(t.range(2, t.rows - 2))),
      Math.min(freeX1 - freeX0, t.innerH) * t.range(0.25, 0.4),
    );
    t.shape(form, pal.accent, t.chance(0.7));
    caption(t, left ? freeX1 - t.colW : freeX0, t.y0 + t.rowH * 0.3, pal.fg);
  }
  linework(t, pal, form);

  const turned = (str, sz, c, color) => {
    ctx.save();
    // read bottom to top, flush with the lower edge of the grid
    ctx.translate(x + c, t.y1);
    ctx.rotate(-Math.PI / 2);
    t.text(str, f.font, sz, 0, 0, color);
    ctx.restore();
  };
  turned(lines[0], size, cap, pal.fg);
  x += cap + lead;
  turned(lines[1], size, cap, pal.fg);
  x += cap + t.gut * 2;
  turned(f.fmt(t.content.sentence), small, smallCap, pal.accent);
}

// 3 — DESIGN ≠ KUNST ≠ DESIGN, one sign per cell of a strict grid: in
// landscape one word per row, flush left; in portrait three to a row
function cells(t, pal) {
  const { ctx } = t;
  const ROWS = t.content.cells || CELL_ROWS;
  const flat = ROWS.flat();
  const items = t.portrait
    ? flat.map((c, i) => ({ c, col: i % 3, row: Math.floor(i / 3) }))
    : ROWS.flatMap((r, row) => r.map((c, col) => ({ c, col, row })));
  const chars = items.map((it) => it.c);
  const [cx, cy] = t.portrait ? [3, Math.ceil(flat.length / 3)] : [Math.max(...ROWS.map((r) => r.length)), ROWS.length];
  const cw = (t.W - 2 * t.m - (cx - 1) * t.gut) / cx;
  const ch = (t.innerH - (cy - 1) * t.gut) / cy;
  const font = t.pick(['anton', 'anybody', 'inter']);
  const n = chars.length;
  // the two ≠ are always set off in the accent; a few letters join them
  const signs = [...chars.keys()].filter((i) => chars[i] === NEQ);
  // filled cells never make a cross or hooked cross (see the guard): draw
  // the extra letters again until they don't, else keep only the ≠
  const pattern = (set) => new Set([...set].map((i) => `${items[i].col},${items[i].row}`));
  let inverted;
  for (let tries = 0; tries < 12; tries++) {
    inverted = new Set(signs);
    for (let i = Math.floor(t.range(0, 4)); i > 0; i--) inverted.add(Math.floor(t.range(0, n)));
    if (!quarterSymmetric(pattern(inverted), cx, cy)) break;
    inverted = new Set(signs);
  }
  const textured = t.chance(0.5);
  const italic = t.chance(0.15) ? Math.floor(t.range(0, n)) : -1;
  const lowerItalic = t.chance(0.7);
  linework(t, pal, null);
  items.forEach(({ c, col, row }, i) => {
    const gx = t.m + col * (cw + t.gut);
    const gy = t.y0 + row * (ch + t.gut);
    const inv = inverted.has(i);
    if (inv) {
      t.rule(gx, gy, cw, ch, pal.accent);
      if (textured) {
        ctx.beginPath();
        ctx.rect(gx, gy, cw, ch);
        t.texturePath();
      }
    } else {
      // reduced line work: each open cell gets a hairline frame
      ctx.strokeStyle = t.faint;
      ctx.lineWidth = t.hair;
      ctx.strokeRect(gx + 0.5, gy + 0.5, cw - 1, ch - 1);
    }
    const f = i === italic && c !== NEQ ? 'playfair' : font;
    const glyph = i === italic && lowerItalic ? c.toLowerCase() : c;
    let size = t.fitCap(f, ch * 0.9);
    const mw = t.metrics(glyph, f, size).width;
    if (mw > cw * 0.92) size *= (cw * 0.92) / mw;
    t.text(glyph, f, size, gx, gy + ch, inv ? pal.bg : pal.fg);
  });
}

// 4 — the phrase run round a flat circle: the orbit, pressed into paper
function ring(t, pal) {
  const { ctx } = t;
  const f = t.face();
  const str = f.fmt(t.content.loop);
  // one pass of the phrase fills the circumference: the type size follows
  // the radius, so shrink the radius until ring + type fit the grid
  const capPerR = t.capOf(f.font, t.fitWidth(str, f.font, 2 * Math.PI * 100)) / 100;
  const maxR = Math.min(t.W - 2 * t.m, t.innerH) / 2 / (1 + capPerR * 1.05);
  const R = maxR * t.range(0.75, 1);
  const size = t.fitWidth(str, f.font, 2 * Math.PI * R);
  const cap = t.capOf(f.font, size);
  const reach = R + cap * 1.05;
  const cx = t.portrait
    ? t.W / 2
    : Math.min(Math.max(t.colX(Math.floor(t.cols * t.range(0.3, 0.7))), t.m + reach), t.W - t.m - reach);
  const cy = t.portrait ? t.y0 + Math.max(reach, t.innerH * 0.42) : t.y0 + t.innerH / 2;
  t.disc(cx, cy, R - cap * 0.3, pal.accent, t.chance(0.7));
  linework(t, pal, { kind: 'disc', x: cx, y: cy, r: reach * 0.9 });

  const total = t.metrics(str, f.font, size).width;
  let a = -Math.PI / 2 + t.range(-0.6, 0.6);
  for (const c of str) {
    const w = c === NEQ ? t.neqAdvance(cap) : t.metrics(c, f.font, size).width;
    const ang = a + (w / total) * Math.PI;
    ctx.save();
    ctx.translate(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    ctx.rotate(ang + Math.PI / 2);
    if (c === NEQ) t.neq(-w / 2, 0, cap, f.font, pal.fg);
    else {
      ctx.font = FONTS[f.font](size);
      ctx.fillStyle = pal.fg;
      ctx.fillText(c, -w / 2, 0);
    }
    ctx.restore();
    a += (w / total) * Math.PI * 2;
  }
  // small dot in the centre, as on the site
  t.disc(cx, cy, Math.max(4, R * 0.04), pal.bg);
  // rule and caption flush-left in the free corner
  const right = cx + reach;
  const capX = !t.portrait && right + t.gut < t.W - t.colW * 1.5 ? right + t.gut * 2 : t.m;
  const capY = t.y1 - t.rowH * (t.portrait ? 1.2 : 1);
  t.rule(capX, capY - t.rowH * 0.5, t.colW * (t.portrait ? 1.5 : 1), t.hair * 2, pal.fg);
  caption(t, capX, capY, pal.fg);
}

// 5 — one word blown up past the side edges, the rest tiny
function crop(t, pal) {
  const f = t.face();
  const word = f.fmt(t.pick(t.content.crop));
  let size = t.fitCap(f.font, t.innerH * t.range(0.72, 0.92));
  const mw = t.metrics(word, f.font, size).width;
  if (word.length > 4 && mw < t.W * 1.05) size *= (t.W * 1.15) / mw;
  size = Math.min(size, t.fitCap(f.font, t.innerH)); // never under header or nav
  const cap = t.capOf(f.font, size);
  linework(t, pal, null);
  const x = t.m - (t.chance(0.5) ? t.metrics(word, f.font, size).width * t.range(0, 0.12) : 0);
  const atBottom = t.chance(0.5);
  const base = atBottom ? t.y1 : t.y0 + cap;
  t.text(word, f.font, size, x, base, pal.fg);
  // a disc in accent, the one round form against the big sign
  const dotR = Math.min(t.W, t.H) * t.range(0.03, 0.07);
  t.disc(t.colX(t.cols - 1) + t.colW - dotR, atBottom ? t.y0 + dotR : t.y1 - dotR, dotR, pal.accent);
  // the whole sentence, small, in accent: legible on sheet and letters alike
  const capY = atBottom ? t.y0 + t.rowH * 0.2 : t.y1 - t.rowH * 1.6;
  caption(t, t.colX(Math.floor(t.cols / 2)), capY, pal.accent);
}

// 6 — the words as colour fields: one strip per word, each filled with
// accent, ink or the background's structure, the word cut into it
function strips(t, pal) {
  const f = t.face();
  const words = t.content.lines.map(f.fmt);
  const gap = Math.max(t.hair * 2, t.gut * 0.5);
  const weights = words.map(() => t.range(0.6, 1.7));
  const sum = weights.reduce((a, b) => a + b, 0);
  const avail = t.innerH - gap * (words.length - 1);
  // the strips' fills, never two alike in a row, and never black – cream –
  // orange as a stack, the margins above and below counted (see the guard)
  const colourOf = { accent: pal.accent, ink: pal.fg, field: pal.bg };
  let fills;
  for (let tries = 0; tries < 40; tries++) {
    fills = [];
    let prev = null;
    words.forEach(() => {
      let fill;
      do fill = t.pick(['accent', 'ink', 'field', 'field']);
      while (fill === prev);
      fills.push((prev = fill));
    });
    if (!flagStripes([pal.bg, ...fills.map((f) => colourOf[f]), pal.bg])) break;
    // fallback: no accent strip at all, only ink and field taking turns
    fills = words.map((_, i) => (i % 2 ? 'field' : 'ink'));
  }
  let y = t.y0;
  words.forEach((w, i) => {
    const h = (weights[i] / sum) * avail;
    const fill = fills[i];
    const x = t.m;
    const width = t.W - 2 * t.m;
    const { ctx } = t;
    if (fill === 'field') {
      ctx.beginPath();
      ctx.rect(x, y, width, h);
      ctx.fillStyle = pal.bg;
      ctx.fill();
      t.texturePath();
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = t.hair;
      ctx.strokeRect(x + 0.5, y + 0.5, width - 1, h - 1);
    } else {
      t.rule(x, y, width, h, fill === 'accent' ? pal.accent : pal.fg);
    }
    const color = fill === 'ink' ? pal.bg : pal.fg === pal.accent ? pal.bg : fill === 'accent' ? pal.bg : pal.fg;
    let size = Math.min(t.fitWidth(w, f.font, width * 0.94), t.fitCap(f.font, h * 0.78));
    size = Math.max(size, 8);
    const cap = t.capOf(f.font, size);
    const base = y + (h + cap) / 2;
    const px = t.chance(0.25) ? x + width - t.metrics(w, f.font, size).width - t.gut : x + t.gut;
    t.text(w, f.font, size, px, base, color);
    y += h + gap;
  });
}

// 7 — a halftone field: dots whose size follows the background's
// structure, the phrase set big across it
function halftone(t, pal) {
  const { ctx } = t;
  const f = t.face();
  const cell = Math.max(9, Math.round(t.colW / t.pick([2, 3, 4, 5])));
  const freq = t.range(1.6, 3.4) / Math.max(t.W, t.H);
  const ox = t.range(0, 100);
  const oy = t.range(0, 100);
  // the dotted area: the whole sheet, or a slab of it
  const slab = t.pick(['all', 'left', 'right', 'top', 'bottom']);
  const area = {
    x: slab === 'right' ? t.W * t.range(0.35, 0.55) : t.m,
    y: slab === 'bottom' ? t.y0 + t.innerH * t.range(0.35, 0.55) : t.y0,
    w: 0,
    h: 0,
  };
  area.w = (slab === 'left' ? t.W * t.range(0.45, 0.65) : t.W - t.m) - area.x;
  area.h = (slab === 'top' ? t.innerH * t.range(0.45, 0.65) : t.y1 - area.y) - 0;
  ctx.fillStyle = pal.accent === pal.bg ? pal.fg : pal.accent;
  for (let y = area.y + cell / 2; y < area.y + area.h; y += cell) {
    for (let x = area.x + cell / 2; x < area.x + area.w; x += cell) {
      const v = Math.min(1, Math.max(0, (fbm(x * freq + ox, y * freq + oy) - 0.25) / 0.5));
      const r = (cell / 2) * 0.96 * v * v;
      if (r < 0.6) continue;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // the phrase, big, in two or three lines on the grid
  const lines = t.content.halftone.map(f.fmt);
  const sizes = lines.map((l) => t.fitWidth(l, f.font, t.span(Math.max(2, Math.ceil(t.cols * t.range(0.5, 1))))));
  const size = Math.min(...sizes, t.fitCap(f.font, (t.innerH * 0.8) / lines.length));
  const cap = t.capOf(f.font, size);
  const lead = cap * 1.16;
  const atBottom = slab === 'top' ? true : slab === 'bottom' ? false : t.chance(0.5);
  let y = atBottom ? t.y1 - lead * (lines.length - 1) : t.y0 + cap;
  lines.forEach((l) => {
    t.text(l, f.font, size, t.m, y, pal.fg);
    y += lead;
  });
  caption(t, t.colX(t.cols - 1), atBottom ? t.y0 + t.rowH * 0.3 : t.y1 - t.rowH * 0.9, pal.fg, [t.content.sentence]);
}

// 8 — the words in a falling (or rising) scale, flush-left or stepped
function descend(t, pal) {
  const f = t.face();
  const ratio = t.pick([0.72, 0.62, 0.52]);
  const rising = t.chance(0.35);
  const stepped = t.chance(0.4);
  const order = rising ? [...t.content.lines].reverse() : t.content.lines;
  const words = order.map(f.fmt);
  // cap heights as a geometric series; the largest word defines the scale
  // (the lowest row stays free for the caption)
  const room = t.innerH - t.rowH * 1.2;
  let base = room * 0.45;
  const capsFor = (b) => words.map((_, i) => b * ratio ** i);
  const gapK = 0.2;
  const total = (b) => capsFor(b).reduce((s, c) => s + c * (1 + gapK), 0);
  base *= (room * 0.95) / total(base);
  const sizes = capsFor(base).map((c) => t.fitCap(f.font, c));
  // never wider than the sheet
  const widths = words.map((w, i) => t.metrics(w, f.font, sizes[i]).width);
  const k = Math.min(1, ...widths.map((w, i) => (t.W - 2 * t.m - (stepped ? t.colX(i) - t.m : 0)) / w));
  const form = t.makeForm(
    t.colX(Math.floor(t.range(1, t.cols))),
    t.rowY(Math.floor(t.range(1, t.rows))),
    Math.min(t.W, t.innerH) * t.range(0.15, 0.32),
  );
  t.shape(form, pal.accent, t.chance(0.6));
  linework(t, pal, form);
  let y = t.y0;
  words.forEach((w, i) => {
    const size = sizes[i] * k;
    const cap = t.capOf(f.font, size);
    y += cap;
    t.text(w, f.font, size, stepped ? t.colX(Math.min(i, t.cols - 1)) : t.m, y, pal.fg);
    y += cap * gapK + (sizes[i] - sizes[i] * k) * 0.5;
  });
  caption(t, t.colX(t.cols - 1), t.y1 - t.rowH * 0.25, pal.fg, [t.content.sentence]);
}

const COMPOSITIONS = [stack, column, cells, ring, crop, strips, halftone, descend];

/* ------------------------------------------------------------------ */
/* drawing and overlay                                                 */
/* ------------------------------------------------------------------ */

function weighted(list, rand) {
  const total = list.reduce((s, p) => s + p.w, 0);
  let r = rand() * total;
  for (const p of list) {
    r -= p.w;
    if (r <= 0) return p;
  }
  return list[0];
}

// `frame`: width of the border round the sheet; `reserve`: space to keep
// clear at the top and bottom of the sheet for header and navigation.
// `opts` (for the work-in-progress pages): `content`, a fixed `palette` and
// a fixed structure `mode`
export function drawPoster(canvas, seed, W, H, dpr, frame = 0, reserve = { top: 0, bottom: 0 }, opts = {}) {
  const started = performance.now();
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);
  const pal = opts.palette || weighted(PALETTES, rand);
  let compose = COMPOSITIONS[Math.floor(rand() * COMPOSITIONS.length)];

  // how the background's structure appears on this sheet
  const darkSheet = pal.bg === black;
  // graphic first: flat bands, a plain sheet, now and then soft smoke
  const mode = opts.mode || ['bands', 'bands', 'none', 'none', 'smoke'][Math.floor(rand() * 5)];
  const content = opts.content || CONTENT[rand() < 0.5 ? 'neq' : 'words'];
  // a composition that could read as Nazi symbolism here is drawn again
  // from the ones that can't (see the guard)
  if (!allowed(compose, pal, content)) {
    const ok = COMPOSITIONS.filter((c) => allowed(c, pal, content));
    compose = ok[Math.floor(rand() * ok.length)];
  }
  const tint = darkSheet ? cream : black;
  const strength = {
    smoke: darkSheet ? 0.12 : 0.17,
    bands: darkSheet ? 0.05 : 0.07,
    none: 0,
  }[mode];
  const style = {
    mode,
    tint,
    sheet: strength,
    // pressed into a form: the sheet's colour, so it reads as relief
    formTint: pal.bg,
    form: mode === 'bands' ? 0.15 : 0.2,
    // bands sometimes sit on a veil of smoke
    extra: mode === 'bands' && rand() < 0.35,
    extraStrength: darkSheet ? 0.08 : 0.11,
  };

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = pal.fg; // the frame
  ctx.fillRect(0, 0, W, H);

  const iw = W - 2 * frame;
  const ih = H - 2 * frame;
  ctx.translate(frame, frame);
  ctx.beginPath();
  ctx.rect(0, 0, iw, ih);
  ctx.clip();
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, iw, ih);

  const t = tools(ctx, iw, ih, rand, reserve, pal, style, content);
  t.background();
  compose(t, pal);
  t.drawNote(pal.ink);
  return {
    palette: pal,
    composition: compose.name,
    structure: mode,
    content: content.sentence,
    note: t.note.join(' '),
    ms: Math.round(performance.now() - started),
  };
}

// Where a full-viewport sheet sits: the frame is half the distance from
// header/nav to the screen edge; whatever sits in the corners (navigation,
// legal links, the asterisk) keeps the sheet's grid clear above and below it.
export function sheetLayout() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const header = document.querySelector('.site-header').getBoundingClientRect();
  const chrome = ['.site-nav', '.legal', '.festive'].map((q) => document.querySelector(q).getBoundingClientRect());
  const frame = Math.round(header.left / 2);
  const gap = header.left * 0.6;
  const top = Math.max(header.bottom, ...chrome.filter((r) => r.top < H / 2).map((r) => r.bottom)) - frame + gap;
  const lows = chrome.filter((r) => r.top > H / 2).map((r) => r.top);
  const bottom = lows.length ? H - Math.min(...lows) - frame + gap : 0;
  return { W, H, frame, reserve: { top, bottom } };
}

// The overlay: a full-viewport button holding the poster, beneath header
// and navigation. Clicking it, or pressing Escape, returns to the orbit.
export function createPoster({ onOpen, onClose }) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'poster';
  el.hidden = true;
  el.setAttribute('aria-label', 'Poster „Design ist nicht Kunst ist nicht Design“ – schließen');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  el.append(canvas);
  document.body.append(el);

  const root = document.documentElement;
  let seed = 0;
  let info = null;
  let frame = 0;

  const draw = () => {
    const r = sheetLayout();
    frame = r.frame;
    info = drawPoster(canvas, seed, r.W, r.H, Math.min(window.devicePixelRatio, 2), frame, r.reserve);
    // header and navigation take the poster's ink so they stay legible
    root.style.setProperty('--ink', info.palette.ink);
    root.style.setProperty('--bullet', info.palette.bullet);
  };
  const open = (forcedSeed) => {
    seed = forcedSeed ?? (Math.random() * 2 ** 32) >>> 0;
    el.hidden = false;
    draw();
    el.focus();
    onOpen();
  };
  const close = () => {
    if (el.hidden) return;
    el.hidden = true;
    root.style.removeProperty('--ink');
    root.style.removeProperty('--bullet');
    onClose();
  };
  el.addEventListener('click', close);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  window.addEventListener('resize', () => {
    if (!el.hidden) draw();
  });

  return {
    open,
    close,
    get isOpen() {
      return !el.hidden;
    },
    get seed() {
      return seed;
    },
    get info() {
      return info && { ...info, frame };
    },
  };
}
