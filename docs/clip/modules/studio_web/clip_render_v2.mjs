import { CLIP_FPS } from './clip_format.mjs';
import { CLIP_CAST } from './clip_cast.mjs';
import { clipUnlockHint, lockedClipCG } from './clip_assets.mjs';

const clamp = value => Math.max(0, Math.min(1, value));
const lerp = (a, b, t) => a + (b - a) * t;
const progress = (frame, count) => count === 1 ? 1 : clamp(frame / (count - 1));
const ease = (t, type) => ({
  linear: t, in: t ** 3, out: 1 - (1 - t) ** 3, inOut: t * t * (3 - 2 * t)
})[type];
// Dialogue accents follow art/ui/dialogue.html. The larger introductions
// use the gold, blue and wine lighting of the trailer.
const ROLES = {
  chen: { name: '晨', glow: '#ffcb71', dark: '#633815', light: '#fff4d1', mark: '#a9b844', liquid: '#b48b36' },
  ming: { name: '明', glow: '#8cbaff', dark: '#234166', light: '#e5f4ff', mark: '#7f97df', liquid: '#557bc0' },
  shi: { name: '詩', glow: '#f493ae', dark: '#70273e', light: '#ffe6eb', mark: '#c35366', liquid: '#aa4566' },
  tea: { name: '茶語', glow: '#cfb5ed', dark: '#674a79', light: '#f8efff', mark: '#c7b2ea', liquid: '#9367b1' }
};
const PEOPLE = [ROLES.chen, ROLES.ming, ROLES.shi];
const INK = '#3b2f2c', PLUM = '#6e4f74', PINK = '#a54167';
const MAIN_TITLE = '我和三個 AI 的試戀期，倒數 30 天？！';
const SUBTITLE = '夜後明月．晨前朝霞．慕詩客';
const GAME_ADDRESS = 'yazelin-chayu.larch.games';
const SOLO_LAYOUT = [[.625, .24, .35, .28], [.06, .59, .88, .25]];
const FULL_FRAME = [0, 0, 1, 1];
const soloProfile = layer => layer.variant === 'solo' && CLIP_CAST[layer.role];
let segmenter;
export function graphemes(text) {
  segmenter ??= new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), entry => entry.segment);
}
const FONT = '"Clip Iansui", Iansui, "Noto Sans CJK TC", sans-serif';
const SERIF = '"Clip Paper Serif", "Noto Serif CJK TC", "Noto Serif TC", serif';
const SCRIPT = '"Clip Paper Script", cursive';
const END_SMALL = '"Clip Paper Sans", "Noto Sans CJK TC", sans-serif';
const END_LATIN = '"Clip Paper Latin", Georgia, serif';
const S3_FACES = [
  ['Clip Paper Serif', new URL('./fonts/clip-s3/paper-serif-600.woff2', import.meta.url), { weight: '600' }],
  ['Clip Paper Serif', new URL('./fonts/clip-s3/paper-serif-700.woff2', import.meta.url), { weight: '700' }],
  ['Clip Paper Script', new URL('./fonts/clip-s3/paper-script.woff2', import.meta.url), {}],
  ['Clip Paper Sans', new URL('./fonts/clip-s3/paper-sans.woff2', import.meta.url), { weight: '600' }],
  ['Clip Paper Latin', new URL('./fonts/clip-s3/paper-latin.woff2', import.meta.url), { weight: '700' }]
];
const PAPER_ROLE = {
  chen: { heart: '#8fb312', ink: '#4a6106', job: 'Art' },
  ming: { heart: '#13367a', ink: '#13367a', job: 'Code' },
  shi: { heart: '#92122c', ink: '#92122c', job: 'Music' },
  tea: { heart: '#7a4f8f', ink: '#5c3b72', job: '' }
};
const fonts = new Map();
const textInspection = new WeakMap();
const settledText = new WeakMap();

function linearLight(byte) {
  const value = byte / 255;
  return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
}
const lightByByte = Float64Array.from({ length: 256 }, (_, i) => linearLight(i));
function luminance([r, g, b]) {
  return .2126 * linearLight(r) + .7152 * linearLight(g) + .0722 * linearLight(b);
}

function contrastColors(colors) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const sample = canvas.getContext('2d');
  return colors.map(color => {
    sample.clearRect(0, 0, 1, 1);
    sample.fillStyle = color;
    sample.fillRect(0, 0, 1, 1);
    return [...sample.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });
}

function inspectText(ctx, inspection, text, x, y, width, size, weight, colors) {
  if (!ctx.globalAlpha || !text.trim()) return;
  const m = ctx.measureText(text);
  const letterScale = Math.min(1, width / m.width);
  const left = x - m.actualBoundingBoxLeft * letterScale, right = x + m.actualBoundingBoxRight * letterScale;
  const top = y - m.actualBoundingBoxAscent, bottom = y + m.actualBoundingBoxDescent;
  const matrix = ctx.getTransform();
  const points = [[left, top], [left, bottom], [right, top], [right, bottom]]
    .map(([x, y]) => matrix.transformPoint({ x, y }));
  const xs = points.map(point => point.x), ys = points.map(point => point.y);
  inspection.push({ text, color: contrastColors(colors), opacity: ctx.globalAlpha,
    bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    fontSize: size * Math.hypot(matrix.a, matrix.b), weight });
}

function measureContrast(ctx, sample, portrait, scale) {
  const { width, height } = ctx.canvas;
  const [left, top, right, bottom] = sample.bounds;
  const margin = 4 * scale;
  const x = Math.max(0, Math.floor(left - margin)), y = Math.max(0, Math.floor(top - margin));
  const w = Math.min(width, Math.ceil(right + margin)) - x, h = Math.min(height, Math.ceil(bottom + margin)) - y;
  const safe = !portrait || (left >= 0 && right <= width * .85 && top >= height * (154 / 1920) && bottom <= height * .8);
  const phoneSize = sample.fontSize * 390 / width;
  const required = phoneSize >= (sample.weight >= 700 ? 14 : 18) ? 3 : 4.5;
  const result = { text: sample.text, safe, required, phoneSize, weight: sample.weight, opacity: sample.opacity };
  if (!sample.color.length || w <= 0 || h <= 0) return { ...result, contrast: null, inkContrast: null };
  const raw = ctx.getImageData(x, y, w, h).data;
  const luminances = new Float32Array(raw.length / 4);
  for (let i = 0, offset = 0; i < luminances.length; i++, offset += 4) {
    luminances[i] = .2126 * lightByByte[raw[offset]] + .7152 * lightByByte[raw[offset + 1]] +
      .0722 * lightByByte[raw[offset + 2]];
  }
  const sorted = luminances.slice().sort();
  const backgrounds = [.05, .95].map(p => {
    const value = sorted[Math.floor(p * (sorted.length - 1))];
    const i = luminances.indexOf(value) * 4;
    return { value, rgb: raw.subarray(i, i + 3) };
  });
  const score = opacity => Math.min(...sample.color.flatMap(ink => backgrounds.map(({ value, rgb }) => {
    const effective = luminance(ink.map((channel, i) => lerp(rgb[i], channel, opacity)));
    return (Math.max(effective, value) + .05) / (Math.min(effective, value) + .05);
  })));
  return { ...result, contrast: score(sample.opacity), inkContrast: score(1) };
}


function loadFace(family, url, options = {}) {
  const key = String(url);
  if (!fonts.has(key)) {
    fonts.set(key, new FontFace(family, 'url(' + JSON.stringify(key) + ')', options).load()
      .then(font => { document.fonts.add(font); return document.fonts.ready; })
      .catch(error => { fonts.delete(key); throw error; }));
  }
  return fonts.get(key);
}

function loadFont(url) {
  if (!url) {
    return document.fonts.load('32px Iansui').then(faces => {
      if (!faces.length) throw new Error('芫荽字型未載入，請指定 fontUrl。');
      return document.fonts.ready;
    });
  }
  return loadFace('Clip Iansui', url);
}

function round(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

function font(ctx, size, align = 'left', weight = 400, family = FONT, spacing = 0) {
  const italic = family.startsWith('italic ');
  ctx.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + (italic ? family.slice(7) : family);
  ctx.letterSpacing = size * spacing + 'px';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const char of graphemes(paragraph)) {
      if (line && ctx.measureText(line + char).width > maxWidth) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
    lines.push(line);
  }
  return lines;
}

function label(ctx, text, x, y, width, height, size, options = {}) {
  if (!text || width <= 0 || height <= 0) return;
  if (ctx.globalAlpha + 1e-6 < settledText.get(ctx)) return;
  const { align = 'left', weight = 400, color = '#fff', outline, outlineWidth = .14,
    layout = text, lineHeight = 1.22, family = FONT, spacing = 0, singleLine = false, accents = [], contrast = typeof color === 'string' ? [color] : [] } = options;
  let lines, step;
  for (let i = 0; i <= 20; i++) {
    font(ctx, size, align, weight, family, spacing);
    lines = singleLine ? [layout] : wrap(ctx, layout, width);
    step = size * lineHeight;
    if (step * lines.length <= height || i === 20) break;
    size *= .89;
  }
  let remaining = graphemes(text.replaceAll('\n', '')).length;
  ctx.fillStyle = color;
  for (const [index, line] of lines.entries()) {
    const chars = graphemes(line);
    const visible = chars.slice(0, remaining).join('');
    remaining = Math.max(0, remaining - chars.length);
    const lineY = y + (height - lines.length * step) / 2 + (index + .5) * step;
    let lineX = x + (align === 'center' ? width / 2 : align === 'right' ? width : 0);
    if (align === 'center' && visible !== line) lineX -= (ctx.measureText(line).width - ctx.measureText(visible).width) / 2;
    const inspection = textInspection.get(ctx);
    if (inspection) {
      if (visible) inspectText(ctx, inspection, visible, lineX, lineY, width, size, weight, contrast);
      continue;
    }
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * outlineWidth;
      ctx.strokeText(visible, lineX, lineY, width);
    }
    ctx.fillText(visible, lineX, lineY, width);
    for (const [part, paint] of accents) {
      const at = visible.indexOf(part);
      if (at < 0) continue;
      const offset = ctx.measureText(visible.slice(0, at)).width;
      const anchor = align === 'center' ? .5 : align === 'right' ? 1 : 0;
      const startX = lineX - ctx.measureText(visible).width * anchor;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = paint;
      ctx.shadowColor = paint;
      ctx.shadowBlur = size * .34;
      ctx.fillText(part, startX + offset, lineY);
      ctx.restore();
    }
  }
}

function imageCrop(image, crop, aspect) {
  const iw = image.width || image.videoWidth;
  const ih = image.height || image.videoHeight;
  let sx = (crop?.x ?? 0) * iw, sy = (crop?.y ?? 0) * ih;
  let sw = (crop?.w ?? 1) * iw, sh = (crop?.h ?? 1) * ih;
  if (aspect && sw / sh > aspect) {
    const next = sh * aspect;
    sx += (sw - next) / 2;
    sw = next;
  } else if (aspect) {
    const next = sw / aspect;
    sy += (sh - next) / 2;
    sh = next;
  }
  return { sx, sy, sw, sh };
}

function cover(ctx, image, x, y, w, h, crop, fit = 'cover') {
  const { sx, sy, sw, sh } = imageCrop(image, crop, fit === 'cover' ? w / h : null);
  if (fit === 'contain') {
    const scale = Math.min(w / sw, h / sh);
    const dw = sw * scale, dh = sh * scale;
    ctx.drawImage(image, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return;
  }
  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}

function motionAt(animation, frame) {
  if (!animation) return { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 };
  const t = ease(progress(frame, animation.frames), animation.ease);
  return { opacity: lerp(animation.opacity, 1, t), x: animation.x * (1 - t),
    y: animation.y * (1 - t), scale: lerp(animation.scale, 1, t), rotate: animation.rotate * (1 - t) };
}

function poseAt(keyframes, frame) {
  const next = keyframes.findIndex(key => key.at > frame);
  if (next === 0) return keyframes[0];
  if (next === -1) return keyframes[keyframes.length - 1];
  const a = keyframes[next - 1], b = keyframes[next];
  const t = ease((frame - a.at) / (b.at - a.at), b.ease);
  return {
    x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), scale: lerp(a.scale, b.scale, t),
    opacity: lerp(a.opacity, b.opacity, t), rotate: lerp(a.rotate, b.rotate, t)
  };
}

function numberAt(value, local) {
  const t = local < value.delay ? 0 : ease(progress(local - value.delay, value.frames), value.ease);
  return lerp(value.from, value.to, t);
}

function applyMotion(ctx, x, y, w, h, angle, opacity, entry, exit, width, height) {
  ctx.globalAlpha *= opacity * entry.opacity * exit.opacity;
  ctx.translate(x + w / 2 + (entry.x + exit.x) * width, y + h / 2 + (entry.y + exit.y) * height);
  ctx.rotate((angle + entry.rotate + exit.rotate) * Math.PI / 180);
  ctx.scale(entry.scale * exit.scale, entry.scale * exit.scale);
  ctx.translate(-w / 2, -h / 2);
}

function soloNameplate(ctx, l, { w, h, u, height, local, text, portrait }, profile) {
  const role = ROLES[l.role];
  const glow = l.color || { chen: '#f2a739', ming: '#4c94fe', shi: '#a82b56' }[l.role];
  const name = l.text || profile.name;
  let size = Math.min(height * .24 * l.size, w * .42);
  font(ctx, size, 'center', 700);
  const metrics = ctx.measureText(name);
  const glyphHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  if (glyphHeight) size *= Math.min(height * .18 * l.size / glyphHeight, 1.15);
  const nameW = Math.min(w * .45, size * 1.04);
  const nx = nameW / 2, ny = h / 2;
  const span = l.end - l.start;
  const tempo = Math.min(1, (span - 1) / 21);
  const beat = (delay, duration) => span === 1 ? 1 : clamp((local / tempo - delay) / duration);
  const pop = beat(0, 10);
  const scale = 1 + 2.55 * (pop - 1) ** 3 + 1.55 * (pop - 1) ** 2;
  const bloom = ease(beat(2, 15), 'out');
  const radius = size * lerp(.35, .80, bloom);

  ctx.save();
  const aura = ctx.createRadialGradient(nx, ny, 0, nx, ny, radius);
  aura.addColorStop(0, glow);
  aura.addColorStop(1, 'transparent');
  ctx.globalAlpha *= bloom * .49;
  ctx.fillStyle = aura;
  ctx.fillRect(nx - radius, ny - radius, radius * 2, radius * 2);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha *= ease(pop, 'out');
  ctx.translate(nx, ny);
  ctx.scale(scale, scale);
  font(ctx, size, 'center', 700);
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * .035;
  ctx.strokeStyle = role.dark;
  ctx.strokeText(l.text ? text : name, 0, 0, nameW);
  ctx.shadowColor = glow;
  ctx.shadowBlur = size * lerp(.045, .13, bloom);
  ctx.fillStyle = role.light;
  ctx.fillText(l.text ? text : name, 0, 0, nameW);
  ctx.restore();

  const x = nameW + (portrait ? 22 : 18) * u;
  const available = w - x;
  if (available <= 0) return;
  const rowH = h * .125;
  const lines = [profile.job + '　·　' + profile.age, profile.intro];
  for (const [i, line] of lines.entries()) {
    const slide = ease(beat(5 + i * 5, 9), 'out');
    if (!slide) continue;
    const rowY = ny + (i - .35) * rowH * 1.23;
    ctx.save();
    ctx.globalAlpha *= slide;
    ctx.translate((1 - slide) * 35 * u, 0);
    if (i === 0) {
      const rule = ctx.createLinearGradient(x, 0, x + available, 0);
      rule.addColorStop(0, role.light);
      rule.addColorStop(.36, glow);
      rule.addColorStop(1, 'transparent');
      ctx.fillStyle = rule;
      ctx.fillRect(x, rowY - rowH * .95, available, 2 * u);
    }
    const rowSize = (portrait ? (i ? 40 : 48) : (i ? 32 : 38)) * u;
    font(ctx, rowSize, 'left', i ? 400 : 700);
    const fitted = Math.min(rowSize, rowSize * available / ctx.measureText(line).width);
    font(ctx, fitted, 'left', i ? 400 : 700);
    ctx.lineJoin = 'round';
    ctx.lineWidth = fitted * .12;
    ctx.strokeStyle = role.dark;
    ctx.strokeText(line, x, rowY);
    ctx.fillStyle = i ? '#fff9f8' : role.light;
    ctx.fillText(line, x, rowY);
    ctx.restore();
  }
}

function paintWordmark(ctx, text, x, y, size, deepPink, color) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * .125;
  ctx.strokeStyle = '#60213e';
  ctx.strokeText(text, x, y + size * .037);
  ctx.strokeStyle = '#fff0ef';
  ctx.lineWidth = size * .068;
  ctx.strokeText(text, x, y);
  const paint = ctx.createLinearGradient(0, y - size * .42, 0, y + size * .44);
  paint.addColorStop(0, '#fff4f3');
  paint.addColorStop(1, deepPink ? '#e783ad' : '#f2acce');
  ctx.fillStyle = color || paint;
  ctx.fillText(text, x, y);
}

export function prepareGameEndCard(fontUrl) {
  const sans = S3_FACES.find(([family]) => family === 'Clip Paper Sans');
  return Promise.all([loadFont(fontUrl), loadFace(...sans)]);
}

export function drawGameEndCard(ctx) {
  const { width: w, height: h } = ctx.canvas;
  const u = Math.min(w, h) / 1080;
  const portrait = h > w;
  ctx.save();
  const paper = ctx.createLinearGradient(0, 0, w, h);
  paper.addColorStop(0, '#fce8ec');
  paper.addColorStop(.52, '#fffaf4');
  paper.addColorStop(1, '#f0e5f1');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h * .43, 0, w / 2, h * .43, w * .58);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(1, '#ffffff00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // 直式拆成兩行（在「，」後面斷行），字放大；橫式維持一行（2026-12-04 作者：直式一行太小、貼邊）
  const comma = MAIN_TITLE.indexOf('，');
  const lines = portrait && comma > 0 ? [MAIN_TITLE.slice(0, comma + 1), MAIN_TITLE.slice(comma + 1)] : [MAIN_TITLE];
  const size = (portrait ? 92 : 94) * u;
  font(ctx, size, 'center', 700);
  const widest = Math.max(...lines.map(line => ctx.measureText(line).width));
  const fitted = size * Math.min(1, w * .84 / widest);
  font(ctx, fitted, 'center', 700);
  const lineGap = fitted * 1.3;
  const top = h / 2 - 91 * u - (lines.length - 1) * lineGap;
  lines.forEach((line, i) => paintWordmark(ctx, line, w / 2, top + i * lineGap, fitted, true));
  label(ctx, GAME_ADDRESS, w * .06, h / 2 - 12 * u, w * .88, 78 * u, (portrait ? 54 : 56) * u,
    { align: 'center', family: END_SMALL, weight: 600, color: '#55243e', singleLine: true });
  label(ctx, '在 Larch 免費玩', w * .06, h / 2 + 70 * u, w * .88, 53 * u, (portrait ? 38 : 34) * u,
    { align: 'center', family: END_SMALL, weight: 600, color: '#754961' });
  ctx.restore();
}

function officialEndCard(ctx, l, { w, h, u, text, portrait }) {
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#211228a6');
  shade.addColorStop(portrait ? .27 : .23, '#29182d00');
  shade.addColorStop(portrait ? .70 : .79, '#29182d00');
  shade.addColorStop(.91, '#2a172bd9');
  shade.addColorStop(1, '#211228ff');
  ctx.fillStyle = shade;
  ctx.fillRect(-w, -h, w * 3, h * 3);

  const copy = ['我和三個 AI 的', '試戀期，', '倒數 30 天？！'];
  const rows = portrait ? [.054, .120, .187] : [.056, .056, .138];
  const sizes = (portrait ? [88, 144, 99] : [87, 111, 92]).map((size, i) =>
    Math.min(size * u, h * (i === 1 ? .112 : .092)));
  const widths = copy.map((line, i) => {
    font(ctx, sizes[i], 'center', 700);
    return ctx.measureText(line).width;
  });
  const gap = .018 * w;
  const firstRowScale = portrait ? 1 : Math.min(1, (w * .76 - gap) / (widths[0] + widths[1]));
  let remaining = graphemes(text).length;
  for (const [i, line] of copy.entries()) {
    const chars = graphemes(line);
    const visible = chars.slice(0, remaining).join('');
    remaining = Math.max(0, remaining - chars.length);
    if (!visible) continue;
    const scale = !portrait && i < 2 ? firstRowScale : Math.min(1, w * .86 / widths[i]);
    const size = sizes[i] * scale;
    font(ctx, size, 'center', 700);
    const offset = portrait || i === 2 ? 0
      : i === 0 ? -(widths[1] * firstRowScale + gap) / 2 : (widths[0] * firstRowScale + gap) / 2;
    const x = (w + ctx.measureText(visible).width - ctx.measureText(line).width) / 2 + offset;
    const y = h * rows[i];
    paintWordmark(ctx, visible, x, y, size, i === 1, l.color);
  }

  if (text === MAIN_TITLE) {
    const range = Math.min(w * .38, u * (portrait ? 364 : 425));
    const centerY = h * rows[portrait ? 1 : 2];
    for (const [side, angle] of [[-1, -.24], [1, .24]]) {
      ctx.save();
      ctx.translate(w / 2 + side * range, centerY);
      ctx.rotate(angle);
      heart(ctx, 0, 0, Math.min(64 * u, h * .07), '#f690b5');
      heart(ctx, side * 37 * u, -38 * u, Math.min(26 * u, h * .03), '#ffcedd');
      ctx.restore();
    }
  }
  label(ctx, l.subtitle || SUBTITLE, w * .07, h * (portrait ? .223 : .171), w * .86, h * .056,
    45 * u, { align: 'center', weight: 700, color: '#fff0f6', outline: '#512239' });
  label(ctx, '免費玩到天空變粉紅', w * .04, h * (portrait ? .754 : .782), w * .92,
    h * (portrait ? .07 : .055), 53 * u,
    { align: 'center', weight: 700, color: '#fff1f6', outline: '#512239' });

  const button = l.cta || (l.link === 'larch' ? '現在到 Larch 遊玩' : '');
  if (button) {
    const bw = Math.min(w * .83, (portrait ? 565 : 511) * u);
    const bh = Math.min(h * .079, (portrait ? 99 : 77) * u);
    const x = (w - bw) / 2, y = h * (portrait ? .83 : .843);
    ctx.lineWidth = 2 * u;
    const fill = ctx.createLinearGradient(0, y, 0, y + bh);
    fill.addColorStop(0, '#ffe6ee');
    fill.addColorStop(1, '#f5a9c6');
    round(ctx, x, y, bw, bh, bh / 2, fill, '#fff2f7');
    label(ctx, button, x + bw * .06, y, bw * .88, bh, 49 * u,
      { align: 'center', weight: 700, color: '#63203f' });
  }
  if (l.link === 'larch') {
    label(ctx, 'yazelin-chayu.larch.games', w * .05, h * .919, w * .90, h * .061, 47 * u,
      { align: 'center', weight: 700, color: '#fbd6e5' });
  }
}

function wash(ctx, h, light, shade) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, shade);
  return gradient;
}

// Frosted HUD banners, rose-tinted dialogue, and warm studio paper.
function paper(ctx, x, y, w, h, radius, u, {
  light = '#fffefb', shade = '#f9ebf2', edge = '#e8cfdb'
} = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = '#301e3e45';
  ctx.shadowBlur = 25 * u;
  ctx.shadowOffsetY = 8 * u;
  round(ctx, 0, 0, w, h, radius, wash(ctx, h, light, shade));
  ctx.shadowColor = 'transparent';
  const inset = Math.min(u, w / 4, h / 4);
  ctx.lineWidth = 2 * inset;
  round(ctx, inset, inset, w - 2 * inset, h - 2 * inset, radius, null, edge);
  ctx.restore();
}

function diamond(ctx, x, y, r, paint) {
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * .18, y - r * .18, x + r, y);
  ctx.quadraticCurveTo(x + r * .18, y + r * .18, x, y + r);
  ctx.quadraticCurveTo(x - r * .18, y + r * .18, x - r, y);
  ctx.quadraticCurveTo(x - r * .18, y - r * .18, x, y - r);
  ctx.fill();
}

function cup(ctx, x, y, size, level, role) {
  if (level >= 100) {
    ctx.save();
    ctx.shadowColor = role.liquid + '66';
    ctx.shadowBlur = size * .25;
    heart(ctx, x, y + size * .43, size * .96, role.liquid);
    heart(ctx, x - size * .16, y + size * .24, size * .19, '#fff9');
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = '#f9f2f9';
  ctx.strokeStyle = role.dark;
  ctx.lineWidth = .029;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-.48, .13);
  ctx.quadraticCurveTo(-.44, .48, -.19, .61);
  ctx.quadraticCurveTo(0, .72, .19, .61);
  ctx.quadraticCurveTo(.44, .48, .48, .13);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (level > 0) {
    const surface = .66 - .53 * level / 100;
    ctx.fillStyle = role.liquid;
    ctx.beginPath();
    ctx.moveTo(-.5, surface);
    ctx.quadraticCurveTo(0, surface + .09, .5, surface);
    ctx.lineTo(.5, .72);
    ctx.lineTo(-.5, .72);
    ctx.fill();
  }
  ctx.restore();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, .13, .48, .073, 0, 0, 2 * Math.PI);
  ctx.moveTo(0, .67);
  ctx.lineTo(0, .90);
  ctx.moveTo(-.19, .91);
  ctx.quadraticCurveTo(0, .87, .19, .91);
  ctx.stroke();
  ctx.restore();
}

const LAYOUT = {
  notification: [[.62, .09, .33, .23], [.07, .14, .86, .17]],
  dialogue: [[.09, .74, .82, .19], [.06, .73, .88, .17]],
  nameplate: [[.07, .11, .35, .21], [.07, .15, .63, .16]],
  progress: [[.23, .62, .54, .20], [.08, .61, .84, .15]],
  polaroid: [[.36, .14, .28, .70], [.13, .24, .74, .48]],
  split: [[.08, .09, .84, .82], [.08, .08, .84, .80]],
  choices: [[.23, .43, .54, .42], [.08, .49, .84, .35]],
  affection: [[.68, .06, .27, .26], [.34, .035, .60, .142]],
  text: [[.08, .25, .84, .50], [.07, .29, .86, .42]],
  title: [[.10, .60, .80, .38], [.05, .65, .90, .33]],
  image: [[0, 0, 1, 1], [0, 0, 1, 1]],
  particles: [[0, 0, 1, 1], [0, 0, 1, 1]],
  video: [[.10, .10, .80, .80], [.07, .24, .86, .50]],
  pill: [[.17, .70, .66, .12], [.09, .70, .67, .08]],
  heartGlow: [[.60, .45, .28, .45], [.57, .48, .31, .22]]
};

function trailerPaper(ctx, w, h, u, { radius, fill, edge, stroke }) {
  ctx.lineWidth = stroke * u;
  const p = ctx.lineWidth / 2;
  round(ctx, p, p, w - 2 * p, h - 2 * p, radius * u, fill, edge);
}

function trailerLine(ctx, text, x, y, maxWidth, size, color, options = {}) {
  const { weight = 400, family = FONT, align = 'left' } = options;
  font(ctx, size, align, weight, family);
  if (!text || maxWidth <= 0) return;
  const inspection = textInspection.get(ctx);
  if (inspection) inspectText(ctx, inspection, text, x, y, maxWidth, size, weight, [color]);
  else {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
  }
}

const SANS_TC = '"Noto Sans CJK TC", sans-serif';
const TRAILER_ROLE = {
  chen: { ink: '#a87a44', glow: '#ffad22' },
  ming: { ink: '#415997', glow: '#267dff' },
  shi: { ink: '#cb434b', glow: '#ff2e56' },
  tea: { ink: '#9873bd' },
};

// Glyph bounds for the horizontal character introduction, relative to its layer.
const TRAILER_NAME_ROWS = {
  chen: [[12, 24, 178, 165], [32, 235, 278, 45], [48, 309, 468, 32]],
  ming: [[10, 27, 143, 160], [20, 231, 274, 44], [17, 306, 488, 31]],
  shi: [[10, 16, 184, 176], [28, 234, 283, 48], [30, 306, 550, 37]],
};
const TRAILER_NAME_INK = {
  chen: ['#fffdfa', '#fff8ed', '#fff5df'],
  ming: ['#fcfdff', '#f7feff', '#f8fafa'],
  shi: ['#fefbfa', '#fff8f4', '#ffefe9'],
};
const TRAILER_NAME_COPY_ROWS = {
  chen: [[11, 23, 180, 167], [29, 233, 282, 47.8], [25, 305, 493, 38]],
  ming: [[8, 26, 147, 163], [12, 229, 283, 49], [10, 301, 596, 37]],
  shi: [[9, 15, 185, 179], [26, 233, 285, 50], [26, 306, 554, 38]],
};
const TRAILER_MING_COPY_INK = ['#fcfdff', '#f2ffff', '#effbff'];
const trailerNameCards = new WeakMap();

function nameRow(ctx, text, bounds, size, blur, glow, ink, unit, style = {}) {
  const { spacing = 0, passes = 4, stroke = 0 } = style;
  ctx.save();
  ctx.font = size + 'px ' + FONT;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  if (spacing) ctx.letterSpacing = spacing + 'px';
  const m = ctx.measureText(text);
  const [x, y, w, h] = bounds;
  ctx.translate(x * unit, y * unit);
  ctx.scale(w * unit / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
    h * unit / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
  ctx.shadowColor = glow;
  ctx.shadowBlur = blur * unit;
  ctx.fillStyle = glow;
  for (let i = 0; i < passes; i++) ctx.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = ink;
  if (stroke) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  }
  ctx.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  ctx.restore();
}

function drawTrailerNameCard(ctx, layer, copy, unit) {
  let card = trailerNameCards.get(layer);
  if (!card) {
    const rows = TRAILER_NAME_COPY_ROWS[layer.role];
    const pad = 100 * unit;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(Math.max(...rows.map(([x, , w]) => x + w)) * unit + pad * 2);
    canvas.height = Math.ceil(Math.max(...rows.map(([, y, , h]) => y + h)) * unit + pad * 2);
    const surface = canvas.getContext('2d');
    surface.translate(pad, pad);
    const sizes = [207, 52, 42], blur = [54, 33, 29];
    const ink = layer.role === 'ming' ? TRAILER_MING_COPY_INK : TRAILER_NAME_INK[layer.role];
    copy.forEach((text, i) => nameRow(surface, text, rows[i], sizes[i], blur[i],
      TRAILER_ROLE[layer.role].glow, ink[i], unit,
      { spacing: i ? 2 : 0, passes: 8, stroke: i ? 1.3 : 0 }));
    card = { canvas, pad };
    trailerNameCards.set(layer, card);
  }
  ctx.drawImage(card.canvas, -card.pad, -card.pad);
}

const trailerTemplates = {
  dialogue(ctx, l, { w, h, u, text, portrait }) {
    const role = PAPER_ROLE[l.role];
    const accent = l.color || role.heart;
    const pad = Math.min(76 * u, w * .11);
    const hasSpeaker = l.speaker && l.speaker !== '旁白';
    paper(ctx, 0, 0, w, h, 6 * u, u, { light: '#ffedf4eb', shade: '#ffeaf1eb', edge: '#c9a24a8c' });
    if (hasSpeaker) {
      const size = (portrait ? 44 : 54) * u;
      const tabH = (portrait ? 78 : 89) * u;
      const heartW = 34 * u, gap = 14 * u;
      const x = 22 * u, nameX = x + 26 * u;
      font(ctx, size, 'left', 600, SERIF);
      const nameW = Math.min(w * .52, ctx.measureText(l.speaker).width);
      font(ctx, 48 * u, 'left', 400, SCRIPT);
      const jobW = role.job ? ctx.measureText(role.job).width + 10 * u : 0;
      const markX = nameX + nameW + gap;
      const jobX = markX + heartW + gap;
      const tabW = (jobW ? jobX + jobW : markX + heartW) - x + 28 * u;
      ctx.save();
      ctx.shadowColor = '#eea6ca90';
      ctx.shadowBlur = 22 * u;
      ctx.shadowOffsetY = -6 * u;
      round(ctx, x, -tabH, tabW, tabH, [8 * u, 8 * u, 0, 0], '#ffeaf1');
      ctx.restore();
      ctx.fillStyle = accent;
      ctx.fillRect(x, -3 * u, tabW, 3 * u);
      label(ctx, l.speaker, nameX, -tabH - 3 * u, nameW + 1 * u, tabH, size,
        { weight: 600, family: SERIF, color: role.ink, singleLine: true });
      heart(ctx, markX + heartW / 2, -tabH * .54, heartW, accent);
      label(ctx, role.job, jobX, -tabH, jobW, tabH, 48 * u,
        { family: SCRIPT, color: '#8c2d57', singleLine: true });
    }
    ctx.lineWidth = u;
    round(ctx, 9 * u, 9 * u, w - 18 * u, h - 18 * u, 3 * u, null, '#c9a24a8c');
    label(ctx, text, pad, 25 * u, w - 2 * pad, h - 54 * u, 52 * u,
      { singleLine: true, layout: l.text, color: '#3e2f36', weight: 500, spacing: .06 });
    if (l.next) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w - 74 * u, h - 44 * u);
      ctx.lineTo(w - 48 * u, h - 44 * u);
      ctx.lineTo(w - 61 * u, h - 28 * u);
      ctx.fill();
    }
  },
  nameplate(ctx, l, { u }) {
    const profile = CLIP_CAST[l.role], glow = TRAILER_ROLE[l.role].glow;
    const copy = [profile.name, l.subtitle || profile.job + '　' + profile.age, l.text || profile.intro];
    if (l.subtitle || l.text) {
      drawTrailerNameCard(ctx, l, copy, u);
      return;
    }
    const sizes = [207, 54, 42], blur = [37, 22, 18];
    copy.forEach((text, i) => nameRow(ctx, text, TRAILER_NAME_ROWS[l.role][i],
      sizes[i], blur[i], glow, TRAILER_NAME_INK[l.role][i], u));
  },
  progress(ctx, l, { w, h, u, local }) {
    const project = l.mode === 'number';
    const value = numberAt(l.value, local);
    const [heading, body] = l.heading == null ? l.text.split('\n') : [l.heading, l.text];
    u = Math.min(u, w / (project ? 980 : 780), h / (project ? 350 : 330));
    paper(ctx, 0, 0, w, h, 14 * u, u, { light: '#fff5f8ef', shade: '#ffedf3ef', edge: '#c9a24a98' });
    paperGrain(ctx, 0, 0, w, h, 14 * u);
    label(ctx, heading, 50 * u, 43 * u, w - 100 * u, 55 * u, 42 * u,
      { color: '#3e2f36', family: SERIF, weight: 600, spacing: .06, singleLine: true });
    label(ctx, body, 50 * u, 97 * u, w - 100 * u, 63 * u, 48 * u,
      { color: project ? '#3e2f36' : '#902b58', family: SERIF, weight: 600, spacing: .06, singleLine: true });
    const y = (project ? 240 : 226) * u, height = 40 * u, bw = (project ? 560 : 500) * u;
    round(ctx, 50 * u, y, bw, height, height / 2, '#fffd', '#c9a24a');
    const fill = (bw - 8 * u) * clamp(value / l.max);
    if (fill > u) round(ctx, 54 * u, y + 4 * u, fill, height - 8 * u,
      Math.min(fill, height - 8 * u) / 2, '#9c2f62');
    trailerLine(ctx, Math.round(value) + l.suffix, (project ? 650 : 578) * u, y + (project ? -13 : 16) * u,
      (project ? 280 : 165) * u, (project ? 112 : 52) * u,
      project ? '#902b58' : '#3e2f36', { family: SERIF, weight: project ? 700 : 600 });
  },
  choices(ctx, l, { w, h, u, local }) {
    const step = h / l.options.length;
    for (const [i, option] of l.options.entries()) {
      const age = local - i * l.stagger;
      if (age < 0) continue;
      const t = ease(clamp((age + 1) / 6), 'out');
      const row = 102 * u, role = TRAILER_ROLE[['chen', 'ming', 'shi'][i]] || TRAILER_ROLE.tea;
      ctx.save();
      ctx.globalAlpha *= t;
      ctx.translate((1 - t) * 60 * u, i * step);
      trailerPaper(ctx, w, row, u, { radius: 51, fill: '#fef9fb', edge: '#f2ca76', stroke: 6 });
      round(ctx, 18 * u, 14 * u, 74 * u, 74 * u, 37 * u, role.ink);
      trailerLine(ctx, String(i + 1), 55 * u, 49 * u, 60 * u, 49 * u, '#fff8ef', { align: 'center' });
      trailerLine(ctx, option, 128 * u, 46 * u, w - 255 * u, 48 * u, '#47313b');
      heart(ctx, w - 60 * u, row / 2, 56 * u, '#f884ac');
      ctx.restore();
    }
  },
  affection(ctx, l, { w, h, u, local }) {
    trailerPaper(ctx, w, h, u, { radius: 39, fill: '#fff7f9d9', edge: '#e99abc', stroke: 4 });
    trailerLine(ctx, l.text, 24 * u, 29 * u, w * .32, 29 * u, '#9a5275');
    for (const [i, value] of l.values.entries()) {
      const role = PEOPLE[i], accent = TRAILER_ROLE[['chen', 'ming', 'shi'][i]].ink;
      const x = w * (.17 + .31 * i), y = 76 * u, size = 86 * u;
      const amount = numberAt(value, local);
      ctx.save();
      ctx.beginPath();
      heartPath(ctx, x, y, size);
      ctx.fillStyle = '#e9dce3';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = accent;
      const liquid = size * clamp(amount / 100);
      ctx.fillRect(x - size, y + size * .47 - liquid, size * 2, liquid);
      ctx.restore();
      if (amount < 100) {
        ctx.fillStyle = accent;
        ctx.fillRect(x - 1.5 * u, 110 * u, 3 * u, 13 * u);
      }
      trailerLine(ctx, role.name, x, 125 * u, 70 * u, 28 * u, accent, { align: 'center' });
    }
  },
  polaroid(ctx, l, { w, h, u, text, images }) {
    u = Math.min(u, w / 612, h / 501);
    ctx.save();
    ctx.shadowColor = '#f096b98c';
    ctx.shadowBlur = 46 * u;
    ctx.shadowOffsetY = 6 * u;
    round(ctx, 0, 0, w, h, 6 * u, '#fff');
    ctx.restore();
    cover(ctx, images.get(l.src), 26 * u, 26 * u, w - 52 * u, h - 116 * u, l.crop);
    label(ctx, text, 26 * u, h - 90 * u, w - 52 * u, 90 * u, 54 * u,
      { align: 'center', color: '#3e2f36', spacing: .10, weight: 500, singleLine: true });
  }
};

const TRAILER_PROGRESS_LAYOUT = [
  [[60 / 1920, 360 / 1080, 780 / 1920, 330 / 1080], LAYOUT.progress[1]],
  [[870 / 1920, 236 / 1080, 980 / 1920, 350 / 1080], LAYOUT.progress[1]]
];
const TRAILER_DIALOGUE_LAYOUT = [[240 / 1920, 812 / 1080, 1440 / 1920, 196 / 1080], LAYOUT.dialogue[1]];
let grainTile;
function paperGrain(ctx, x, y, w, h, radius) {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 96;
    const texture = grainTile.getContext('2d');
    const pixels = texture.createImageData(96, 96);
    const random = seeded(421);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const light = random() > .48 ? 255 : 49;
      pixels.data.set([light, light, light, Math.round(9 * random())], i);
    }
    texture.putImageData(pixels, 0, 0);
  }
  round(ctx, x, y, w, h, radius, ctx.createPattern(grainTile, 'repeat'));
}

const S3_LAYOUT = {
  affection: [[1390 / 1920, 20 / 1080, 409 / 1920, 131 / 1080], LAYOUT.affection[1]],
  notification: [[.36, .09, .28, .18], [.008, .156, .833, .12]],
  nameplate: [[1236 / 1920, 200 / 1080, 640 / 1920, 548 / 1080],
    [60 / 1080, 1000 / 1920, 640 / 1080, 548 / 1920]],
  video: [[.0745, .0944, .8505, .7009], [.02685, .29167, .7963, .2375]],
  text: [[.15, .74, .70, .14], [.065, .67, .72, .09]],
  title: [FULL_FRAME, FULL_FRAME]
};
const PAPER_LIST = [[.18, .14, .64, .72], [.07, .26, .76, .48]];
const S3_INK = { chen: '#4a6106', ming: '#13367a', shi: '#92122c', tea: '#7a2049' };
const inGameOverlay = layer => layer.type === 'choices' || layer.type === 'affection';
const usesS3 = layer => layer.style === 's3' || layer.style === 'tagline';

function s3Paper(ctx, w, h, u, radius = 22, color = '#ffeeF3ed') {
  ctx.save();
  ctx.shadowColor = '#f096b98c';
  ctx.shadowBlur = 55 * u;
  ctx.lineWidth = 2 * u;
  round(ctx, 0, 0, w, h, Math.min(radius * u, h / 2), color, '#e9a7bb');
  ctx.restore();
}

function s3Frame(ctx, w, h, u) {
  const edge = 14 * u;
  ctx.save();
  ctx.shadowColor = '#f096b98c';
  ctx.shadowBlur = 70 * u;
  ctx.fillStyle = '#fff';
  ctx.fillRect(-edge, -edge, w + 2 * edge, h + 2 * edge);
  ctx.restore();
}

function nameplateIcon(ctx, role, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  ctx.fillStyle = ctx.strokeStyle = '#c9a24a';
  if (role === 'chen') {
    ctx.fill(new Path2D('M6 34 C8 18 18 8 34 6 C33 22 24 32 8 33 Z'));
    ctx.strokeStyle = '#8a6a20';
    ctx.lineWidth = 1.6;
    ctx.stroke(new Path2D('M8 32 L30 10'));
  } else if (role === 'ming') {
    ctx.lineWidth = 5;
    ctx.setLineDash([5, 3.6]);
    ctx.stroke(new Path2D('M31 20 A11 11 0 1 1 9 20 A11 11 0 1 1 31 20'));
    ctx.fill(new Path2D('M25 20 A5 5 0 1 1 15 20 A5 5 0 1 1 25 20'));
  } else {
    ctx.lineWidth = 3;
    ctx.stroke(new Path2D('M14 30 V8 L32 4 V26'));
    ctx.fill(new Path2D('M16 31 A6 4.5 0 1 1 4 31 A6 4.5 0 1 1 16 31 M34 27 A6 4.5 0 1 1 22 27 A6 4.5 0 1 1 34 27'));
  }
  ctx.restore();
}

function paperHearts(ctx, x, y, size, gap) {
  for (const [i, role] of ['chen', 'ming', 'shi'].entries()) {
    heart(ctx, x + (i - 1) * gap, y, size, PAPER_ROLE[role].heart);
  }
}

const s3Templates = {
  particles(ctx, layer, { w, h, u, local }) {
    const random = seeded(layer.seed);
    const mix = layer.count >= 40 ? [5, 7, 26, 12] : layer.count >= 30 ? [4, 6, 20, 8] : [2, 3, 7, 1];
    const total = mix.reduce((sum, count) => sum + count, 0);
    const counts = mix.map(count => Math.round(count * layer.count / total));
    counts[2] += layer.count - counts.reduce((sum, count) => sum + count, 0);
    const drift = [5.5, 0, 60, 30];
    for (const [kind, count] of counts.entries()) {
      for (let i = 0; i < count; i++) {
        const phase = random() * 2 * Math.PI;
        const x = random() * w + 15 * u * Math.sin(phase + local * .05);
        const travel = drift[kind] * (.67 + random() * .66) * local * u / CLIP_FPS;
        const y = (random() * (h + 60 * u) + travel) % (h + 120 * u) - 60 * u;
        const opacity = .55 + random() * .4;
        const variant = random();
        if (layer.avoid?.some(box => x >= box.x * w && x <= (box.x + box.w) * w &&
             y >= box.y * h && y <= (box.y + box.h) * h)) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha *= opacity;
        if (kind === 1) {
          ctx.globalAlpha *= .55 + .45 * Math.sin(phase + local * .12);
          ctx.shadowBlur = 6 * u;
          ctx.shadowColor = '#ffaac8';
          diamond(ctx, 0, 0, (6.6 + variant * 8.8) * u, '#fff');
        } else if (kind === 3) {
          ctx.rotate((variant * 40 - 20 + Math.sin(phase) * local) * Math.PI / 180);
          ctx.shadowBlur = 6 * u;
          ctx.shadowColor = '#ffbed6';
          heart(ctx, 0, 0, (28 + variant * 16) * u, '#f4a6be');
        } else {
          const radius = (kind === 0 ? [60, 90, 120, 140][Math.floor(variant * 4)] : 2 + variant * 5) * u;
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
          glow.addColorStop(0, kind === 0 ? '#ffcee0cc' : '#fff9f6e0');
          glow.addColorStop(.45, '#ffbed666');
          glow.addColorStop(kind === 0 ? .7 : 1, '#ffbed600');
          ctx.fillStyle = glow;
          ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
        }
        ctx.restore();
      }
    }
  },
  choices(ctx, layer, { w, h, u, local, portrait }) {
    const step = h / layer.options.length;
    for (const [i, option] of layer.options.entries()) {
      const age = portrait ? local : Math.round(local * 29 / 23);
      const t = ease(clamp((age - i * layer.stagger + Number(portrait)) / 8), 'out');
      const pickAge = local - layer.selectAt;
      const afterPick = layer.selected < 0 ? 1 : portrait
        ? layer.selected === i ? 1 : 1 - ease(clamp((pickAge - 9) / 12), 'inOut')
        : (1 - ease(clamp((pickAge - (layer.selected === i ? 25 : 13)) / 8), 'out'));
      if (!t || !afterPick) continue;
      const selected = layer.selected === i && local >= layer.selectAt;
      ctx.save();
      const role = PEOPLE[i % PEOPLE.length];
      ctx.globalAlpha *= t * afterPick;
      const highlight = selected ? ease(clamp((pickAge + 1) / 11), 'out') : 0;
      ctx.translate(0, i * step + (1 - t) * (portrait ? 23 : 29) * u - 2 * u * highlight);
      if (portrait) s3Paper(ctx, w, step * .80, u, 19, selected ? '#ffdeeb' : '#fff6fa');
      else {
        ctx.shadowColor = '#30222055';
        ctx.shadowBlur = 17 * u;
        ctx.shadowOffsetY = 10 * u;
        ctx.lineWidth = u;
        round(ctx, 0, 0, w, step * .85, 11 * u, wash(ctx, step * .85, '#fffaf0', '#eee2c7'), '#c8bda8');
        ctx.shadowBlur = ctx.shadowOffsetY = 0;
        ctx.save();
        ctx.globalAlpha *= highlight;
        round(ctx, 0, 0, w, step * .85, 11 * u, '#f5d4a940', '#b98948');
        ctx.restore();
        paperGrain(ctx, 0, 0, w, step * .85, 11 * u);
      }
      const dot = step * (selected ? .21 : .16);
      if (portrait) {
        round(ctx, w * .035, step * .40 - dot / 2, dot, dot, dot / 2, selected ? role.liquid : role.glow);
      } else {
        const color = ['#8fb312', '#7f97df', '#c35366'][i % PEOPLE.length];
        ctx.save();
        ctx.beginPath();
        ctx.filter = 'blur(' + 4 * u + 'px)';
        ctx.ellipse(w * .066, step * .40, dot * .61, step * .231, .04, 0, Math.PI * 2);
        ctx.fillStyle = color + 'a6';
        ctx.fill();
        ctx.restore();
      }
      label(ctx, option, w * .105, 0, w * .84, step * (portrait ? .80 : .85), (portrait ? 52 : 41) * u,
        { weight: portrait ? 700 : 400, spacing: portrait ? 0 : .055, color: '#3e2f36' });
      ctx.restore();
    }
  },
  affection(ctx, layer, { w, h, u, local, portrait }) {
    if (!portrait) {
      const unit = w / 409;
      const radius = Math.min(55 * unit, h / 2);
      ctx.save();
      ctx.shadowColor = '#30222055';
      ctx.shadowBlur = 10 * unit;
      ctx.shadowOffsetY = 4 * unit;
      round(ctx, 0, 0, w, h, radius, wash(ctx, h, '#f9f2ffed', '#eae2f6ec'));
      ctx.restore();
      paperGrain(ctx, 0, 0, w, h, radius);
      for (const [i, value] of layer.values.entries()) {
        const role = PEOPLE[i], paperRole = PAPER_ROLE[['chen', 'ming', 'shi'][i]];
        const score = Math.round(numberAt(value, local));
        const mid = (74 + 80 * i) * unit, size = Math.min(57 * unit, h * .45), y = h * .38;
        ctx.save();
        ctx.beginPath();
        heartPath(ctx, mid, y, size);
        ctx.fillStyle = '#eddeda';
        ctx.fill();
        ctx.lineWidth = unit;
        ctx.strokeStyle = '#cdbbb5';
        ctx.stroke();
        ctx.clip();
        ctx.fillStyle = paperRole.heart + 'ae';
        const fill = size * clamp(score / 12);
        ctx.fillRect(mid - size, y + size * .44 - fill, size * 2, fill);
        ctx.restore();
        label(ctx, role.name, mid - 38 * unit, h * .63, 76 * unit, h * .23, 26 * unit,
          { color: '#3e2f36', align: 'center' });
        if (layer.increment && score > value.from && local < value.delay + 48) {
          const t = clamp((local - value.delay) / 45);
          const arrival = ease(clamp(t / .15), 'out');
          const departure = ease(clamp((t - .15) / .85), 'out');
          const dy = (12 * arrival + 48 * departure) * unit;
          ctx.save();
          ctx.globalAlpha *= arrival * (1 - ease(clamp((t - .70) / .30), 'out'));
          const flyY = h * .78 + dy;
          round(ctx, mid - 31 * unit, flyY - 2 * unit, 62 * unit, h * .29 + 4 * unit, 20 * unit, '#fff7f5ec');
          label(ctx, '+' + (score - value.from), mid - 38 * unit, flyY, 76 * unit, h * .29,
            30 * unit * lerp(lerp(.6, 1.1, arrival), 1, departure),
            { color: paperRole.ink, outline: '#fff7f5', align: 'center', weight: 700 });
          ctx.restore();
        }
      }
      ctx.lineWidth = unit;
      ctx.fillStyle = '#cdbbd8';
      ctx.fillRect(285 * unit, h * .30, unit, h * .42);
      round(ctx, 321 * unit, h * .22, 37 * unit, h * .58, 5 * unit,
        wash(ctx, h * .80, '#bad5ef', '#f6c9ec'), '#796a95');
      round(ctx, 335 * unit, h * .24, 9 * unit, 2 * unit, unit, '#796a95');
      ctx.lineWidth = Math.min(u, w / 4, h / 4);
      const stroke = ctx.lineWidth / 2;
      round(ctx, stroke, stroke, w - 2 * stroke, h - 2 * stroke, radius, null, '#c9a24a');
      return;
    }
    s3Paper(ctx, w, h, u, 16, '#fff2f7');
    for (const [i, value] of layer.values.entries()) {
      const x = w * (.17 + .33 * i), color = PEOPLE[i].dark;
      const score = Math.round(numberAt(value, local));
      heart(ctx, x, h * .38, Math.min(w * .18, h * .43), PEOPLE[i].glow);
      label(ctx, String(score), x - w * .10, h * .58, w * .20, h * .35, 42 * u,
        { align: 'center', color, weight: 700 });
      if (layer.increment && score > value.from && local <= value.delay + 40) {
        label(ctx, '+' + (score - value.from), x, 0, w * .17, h * .3, 34 * u, { color, weight: 700 });
      }
    }
  },
  notification(ctx, l, { w, h, u, text, portrait }) {
    s3Paper(ctx, w, h, u);
    const opts = { color: '#7a2049', weight: 700, family: SERIF };
    const icon = Math.min(.36 * h, .135 * w);
    round(ctx, w * .04, .12 * h, icon, icon, icon * .25, '#d987a9');
    diamond(ctx, .04 * w + icon / 2, .12 * h + icon / 2, icon * .24, '#fff9fa');
    label(ctx, l.label, .17 * w, .07 * h, .60 * w, .21 * h, 44 * u, opts);
    label(ctx, '現在', (portrait ? .73 : .79) * w, .07 * h, (portrait ? .125 : .16) * w, .21 * h, 38 * u,
      { color: '#3e2f36', align: 'right', weight: 600, family: SERIF });
    label(ctx, l.heading, .17 * w, .27 * h, .77 * w, .30 * h, 70 * u, opts);
    label(ctx, text, .17 * w, .58 * h, .78 * w, .34 * h, 53 * u, { color: '#3e2f36', weight: 600, family: SERIF });
  },
  nameplate(ctx, l, { w, h, u, local, portrait }) {
    const cast = CLIP_CAST[l.role];
    const ink = S3_INK[l.role];
    const role = PAPER_ROLE[l.role];
    const show = (start, duration, draw) => {
      ctx.save();
      ctx.globalAlpha *= ease(clamp((local - start + 1) / duration), 'out');
      draw();
      ctx.restore();
    };
    show(0, portrait ? 7 : 8, () => {
      s3Paper(ctx, w, h, u, 22, portrait ? '#ffeef4dd' : '#ffeef4eb');
      if (!portrait) paperGrain(ctx, 0, 0, w, h, 22 * u);
      ctx.lineWidth = 1.5 * u;
      round(ctx, 10 * u, 10 * u, w - 20 * u, h - 20 * u, 16 * u, null, '#deb0ae');
      ctx.beginPath();
      ctx.ellipse(w * .264, h * .272, w * .226, h * .264, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#c98f86bf';
      ctx.stroke();
    });
    show(portrait ? 2 : 8, portrait ? 7 : 12, () => {
      const grad = ctx.createLinearGradient(0, h * .07, 0, h * .53);
      grad.addColorStop(0, '#a34470');
      grad.addColorStop(.46, role.heart);
      grad.addColorStop(1, ink);
      label(ctx, cast.name, w * .091, h * .028, w * .44, h * .48, 196 * u,
        { color: grad, weight: 600, family: SERIF, contrast: ['#a34470', ink] });
      heart(ctx, w * .426, h * .075, 46 * u, role.heart);
      ctx.save();
      ctx.translate(w * .453, h * .35);
      ctx.rotate(-8 * Math.PI / 180);
      label(ctx, PAPER_ROLE[l.role].job, 0, -70 * u, w * .51, 140 * u, 112 * u,
        { color: '#a33d69', family: SCRIPT, lineHeight: 1, singleLine: true });
      ctx.restore();
    });
    show(portrait ? 3 : 16, portrait ? 7 : 12, () => {
      const rule = ctx.createLinearGradient(w * .097, 0, w * .84, 0);
      rule.addColorStop(0, role.heart);
      rule.addColorStop(.70, role.heart);
      rule.addColorStop(1, '#fff0');
      ctx.fillStyle = rule;
      ctx.fillRect(w * .097, h * .515, w * .74, 2 * u);
      diamond(ctx, w * .10, h * .515, 7 * u, role.heart);
      const subtitle = l.subtitle || cast.job + '　' + cast.age;
      const age = subtitle.match(/^(.+)　(\d+ 歲)$/);
      const subOpts = { color: '#3e2f36', weight: 600, family: SERIF, lineHeight: 1.15 };
      if (age) {
        font(ctx, 58 * u, 'left', 600, SERIF, .16);
        const jobW = ctx.measureText(age[1]).width + 10 * u;
        label(ctx, age[1], w * .097, h * .553, jobW, h * .16, 58 * u, { ...subOpts, spacing: .16 });
        label(ctx, age[2], w * .097 + jobW, h * .571, w * .32, h * .15, 40 * u,
          { ...subOpts, family: END_SMALL, spacing: .08 });
      } else {
        label(ctx, subtitle, w * .097, h * .553, w * .81, h * .16, 54 * u, subOpts);
      }
      if (portrait) diamond(ctx, w * .125, h * .785, 9 * u, '#c9a24a');
      else nameplateIcon(ctx, l.role, w * .097, h * .737, 40 * u);
      label(ctx, l.text ? l.text.replaceAll('｜', '\n') : cast.intro, w * .178, h * .708, w * .805, h * .259, 48 * u,
        { ...subOpts, spacing: .06, lineHeight: 1.28 });
    });
  },
  image(ctx, l, { w, h, u, images }) {
    s3Frame(ctx, w, h, u);
    cover(ctx, images.get(l.src), 0, 0, w, h, l.crop, l.fit);
  },
  video(ctx, l, { w, h, u, videos }) {
    s3Frame(ctx, w, h, u);
    cover(ctx, videos.get(l), 0, 0, w, h, l.crop);
  },
  text(ctx, l, { w, h, u, text, portrait }) {
    if (l.style === 'tagline') {
      u = Math.min(u, w / 652, h / 140);
      font(ctx, 80 * u, 'center', 700, SERIF, .16);
      const pillW = Math.min(w, Math.max(652 * u, ctx.measureText(l.text).width + 96 * u));
      const mid = w / 2, pillY = h / 2 - 46 * u, pillH = 116 * u;
      ctx.save();
      ctx.shadowColor = '#ffecf2bf';
      ctx.shadowBlur = 30 * u;
      round(ctx, mid - pillW / 2, pillY, pillW, pillH, 60 * u, '#fff5f8db');
      ctx.restore();
      ctx.fillStyle = '#c9a24a';
      ctx.fillRect(mid - 158 * u, pillY - 16 * u, 90 * u, u);
      ctx.fillRect(mid + 68 * u, pillY - 16 * u, 90 * u, u);
      paperHearts(ctx, mid, pillY - 16 * u, 20 * u, 38 * u);
      label(ctx, text, mid - pillW / 2, pillY, pillW, pillH, 80 * u,
        { color: l.color ?? '#9c2f62', align: 'center', weight: 700, layout: l.text, family: SERIF,
          spacing: .16, singleLine: true, accents: [['AI', '#7a2049']] });
      return;
    }
    s3Paper(ctx, w, h, u, h / (2 * u));
    label(ctx, text, w * .05, h * .06, w * .9, h * .88, (portrait ? 52 : 74) * u, {
      color: l.color ?? '#9c2f62', align: 'center', weight: 700, layout: l.text, family: SERIF,
      spacing: .06, lineHeight: 1.12
    });
  },
  title(ctx, l, { w, h, u, text, local, portrait, images }) {
    const safeW = portrait ? .85 * w : .87 * w;
    const x = portrait ? 0 : (w - safeW) / 2;
    const draw = (first, frames, callback) => {
      ctx.save();
      const amount = ease(clamp((local - first) / frames), 'out');
      ctx.globalAlpha *= amount;
      ctx.translate(0, (1 - amount) * 10 * u);
      callback();
      ctx.restore();
    };
    const color = '#7a2049';
    if (l.src) {
      const logo = images.get(l.src);
      const [lx, ly, lw, lh] = portrait ? [0, 256, 1005, 497] : [210, 30, 1509, 642];
      const [designW, designH] = portrait ? [1080, 1920] : [1920, 1080];
      const scaled = (left, top, width, height) => [left * w / designW, top * h / designH,
        width * w / designW, height * h / designH];
      const titleText = (value, bounds, size, opts = {}) =>
        label(ctx, value, ...scaled(...bounds), size * u, { color, align: 'center', weight: 700, family: SERIF, ...opts });
      const tag = portrait ? '30 天的試戀期結束前，\n我想把他們三個都留下來。'
        : '30 天的試戀期結束前，我想把他們三個都留下來。';
      const logoAmount = ease(clamp((local - 1.5) / 15), 'out');
      if (logoAmount && logo && (!l.stableText || logoAmount === 1)) {
        ctx.save();
        ctx.globalAlpha *= logoAmount;
        const scale = lerp(1.05, 1, logoAmount);
        const cx = portrait ? 459 : 960, cy = ly + lh / 2;
        ctx.drawImage(logo, ...scaled(cx + (lx - cx) * scale, cy + (ly - cy) * scale, lw * scale, lh * scale));
        ctx.restore();
      }
      draw(21, 12, () => titleText(l.subtitle || '《勇者今天也下不了手》',
        portrait ? [190, 777, 538, 92] : [665, 698, 590, 81], portrait ? 36 : 40,
        { color: '#3e2f36', weight: 600, spacing: .12 }));
      draw(29, 12, () => {
        const [tx, ty, tw, th] = scaled(...(portrait ? [157, 858, 604, 142] : [371, 757, 1178, 107]));
        ctx.save();
        ctx.translate(tx, ty);
        s3Paper(ctx, tw, th, u, 60, '#fff5f8db');
        label(ctx, tag, 0, 0, tw, th, (portrait ? 44 : 46) * u, {
          family: SERIF, weight: 700, align: 'center', spacing: .06, color: '#9c2f62',
          accents: [['他們三個', '#7a2049']]
        });
        ctx.restore();
      });
      draw(38, 12, () => {
        const [free, button, url] = portrait
          ? [[110, 1019, 204, 90], [340, 1020, 468, 84], [151, 1130, 616, 59]]
          : [[318, 870, 193, 85], [537, 873, 450, 76], [1012, 884, 590, 56]];
        const panel = (bounds, radius, fill) => round(ctx, ...scaled(...bounds), radius * u, fill);
        panel(free, 14, '#fff5f8cc');
        ctx.save();
        ctx.shadowColor = '#f4a0c099';
        ctx.shadowBlur = 22 * u;
        panel(button, 40, '#8e2a55');
        ctx.restore();
        ctx.lineWidth = 2 * u;
        round(ctx, ...scaled(...button), 40 * u, null, '#e7c3bbe6');
        titleText('免費玩到\n天空變粉紅', portrait ? [120, 1019, 184, 90] : [328, 870, 173, 85],
          portrait ? 34 : 32, { align: 'right', weight: 600, spacing: .08, lineHeight: 1.2 });
        const cta = l.cta || '現在到 Larch 遊玩';
        const ctaSize = (portrait ? 42 : 40) * u;
        const [bx, by, bw, bh] = scaled(...button);
        if (cta === '現在到 Larch 遊玩') {
          const pieces = [
            ['現在到 ', ctaSize, SERIF, .12],
            ['Larch', ctaSize + 4 * u, 'italic ' + END_LATIN, .12],
            [' 遊玩', ctaSize, SERIF, .12]
          ];
          const widths = pieces.map(([value, size, family, spacing]) => {
            font(ctx, size, 'left', 700, family, spacing);
            return ctx.measureText(value).width;
          });
          let left = bx + (bw - widths.reduce((sum, width) => sum + width, 0)) / 2;
          for (const [i, [value, size, family, spacing]] of pieces.entries()) {
            label(ctx, value, left, by, widths[i] + u, bh, size,
              { family, spacing, weight: 700, color: '#fff', singleLine: true });
            left += widths[i];
          }
        } else {
          titleText(cta, button, portrait ? 42 : 40, { color: '#fff', spacing: .12 });
        }
        if (l.link === 'larch') {
          panel(url, 30, '#fff5f8cc');
          titleText('yazelin-chayu.larch.games', url, portrait ? 44 : 42,
            { color: '#3e2f36', family: END_SMALL, weight: 600, singleLine: true });
        }
      });
      draw(44, 10, () => {
        const smallY = portrait ? 1205 : 985;
        const mid = portrait ? 459 : 960;
        for (const [i, value] of ['七章主線', '五段小插曲', '四種結局'].entries()) {
          const center = mid + (i - 1) * 270, badgeW = i === 1 ? 184 : 150;
          round(ctx, ...scaled(center - badgeW / 2, smallY, badgeW, 48), 12 * u, '#fff5f8cc');
          titleText(value, [center - badgeW / 2, smallY, badgeW, 48], 30,
            { color: '#3e2f36', family: END_SMALL, weight: 600, spacing: .12 });
          if (i < 2) paperHearts(ctx, (mid - 135 + i * 270) * w / designW, (smallY + 24) * h / designH, 18 * u, 24 * u);
        }
      });
      return;
    }
    draw(2, 15, () => {
      const grad = ctx.createLinearGradient(0, h * .25, 0, h * .53);
      grad.addColorStop(0, '#9a3160');
      grad.addColorStop(1, color);
      label(ctx, text || MAIN_TITLE, x, h * .20, safeW, h * .32, 146 * u,
        { family: SERIF, color: grad, contrast: ['#9a3160', color], align: 'center', weight: 700, outline: '#fff2f6', outlineWidth: .027 });
    });
    draw(21, 12, () => label(ctx, l.subtitle || SUBTITLE, x, h * .49, safeW, h * .06, 52 * u, { family: SERIF, color, align: 'center', weight: 600 }));
    draw(29, 12, () => {
      ctx.save();
      ctx.translate(x + safeW * .06, h * .568);
      s3Templates.text(ctx, { text: '30 天的試戀期結束前，我想把他們三個都留下來。' },
        { w: safeW * .88, h: h * .085, u, text: '30 天的試戀期結束前，我想把他們三個都留下來。' });
      ctx.restore();
    });
    draw(38, 12, () => label(ctx, l.cta || '免費開始遊玩', x, h * .67, safeW, h * .052, 51 * u, { family: SERIF, color, align: 'center', weight: 700 }));
    draw(44, 10, () => label(ctx, l.link === 'larch' ? 'yazelin-chayu.larch.games' : '', x, h * .72, safeW, h * .04, 38 * u,
      { family: SERIF, color, align: 'center', weight: 600 }));
  }
};

function drawPaperList(ctx, layer, { w, h, u, local }) {
  s3Paper(ctx, w, h, u);
  label(ctx, layer.heading, w * .08, h * .04, w * .84, h * .19, 73 * u,
    { color: '#7a2049', weight: 700, align: 'center' });
  const step = h * .69 / Math.max(1, layer.rows.length);
  for (const [i, row] of layer.rows.entries()) {
    const amount = ease(clamp((local - row.delay + 1) / 8), 'out');
    if (!amount) continue;
    const y = h * .26 + step * i;
    ctx.save();
    ctx.globalAlpha *= amount;
    round(ctx, w * .08, y, w * .84, step * .81, 12 * u, '#fff8f9');
    label(ctx, row.text, w * .105, y, w * .79, step * .81, 49 * u, { color: '#3e2f36', weight: 600 });
    ctx.restore();
  }
}

const templates = {
  challenge: drawPaperList,
  proposal: drawPaperList,
  notification(ctx, l, { w, h, u, text, portrait }) {
    paper(ctx, 0, 0, w, h, 35 * u, { light: '#fffafe', shade: '#f6edf7', edge: '#fff' });
    const icon = Math.min(w * .14, h * .38), x = w * .056, y = h * .14, start = x + icon + w * .035;
    round(ctx, x, y, icon, icon, icon * .27, wash(ctx, y + icon, '#e890b1', '#b74878'));
    diamond(ctx, x + icon / 2, y + icon / 2, icon * .27, '#fff9fa');
    label(ctx, l.label, start, h * .11, w - start - x, h * .23, (portrait ? 42 : 32) * u,
      { color: PINK, weight: 700 });
    label(ctx, l.heading, start, h * .34, w - start - x, h * .29, (portrait ? 60 : 49) * u,
      { weight: 700, color: '#281e30' });
    label(ctx, text, start, h * .66, w - start - x, h * .24, (portrait ? 47 : 38) * u,
      { color: '#4a3f55', layout: l.text });
  },
  dialogue(ctx, l, { w, h, u, text, local, portrait }) {
    const role = ROLES[l.role], accent = l.color || role.mark;
    const hasSpeaker = l.speaker && l.speaker !== '旁白';
    if (!hasSpeaker && !l.text && !l.next) return;
    const pad = Math.min(w * .055, 44 * u), speakerH = hasSpeaker ? h * .32 : 0;
    const tail = l.next ? Math.min(w * .07, 70 * u) : 0;
    const bodyWidth = w - 2 * pad - tail;
    const bodySize = (portrait ? 62 : 50) * u;
    font(ctx, bodySize);
    const lineHeight = 1.28;
    const lines = wrap(ctx, l.text, bodyWidth).length;
    const bodyY = h * .15 + speakerH;
    const bodyHeight = h - bodyY - h * .13;
    // Allow a longer line to grow upward while keeping the card's bottom anchored.
    const extra = Math.min(h * .8, Math.max(0, lines * lineHeight * bodySize - bodyHeight));
    paper(ctx, 0, -extra, w, h + extra, 25 * u, { light: '#fffdfb', shade: '#faedf5' });
    if (hasSpeaker) {
      const mid = h * .15 + speakerH / 2 - extra;
      const dot = Math.min(10 * u, pad * .30, speakerH * .15);
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 12 * u;
      round(ctx, pad, mid - dot, 2 * dot, 2 * dot, dot, accent);
      ctx.restore();
      const nameX = pad + 3.1 * dot;
      font(ctx, (portrait ? 44 : 37) * u, 'left', 700);
      const nameW = Math.min(w * .69, ctx.measureText(l.speaker).width + 4 * u);
      label(ctx, l.speaker, nameX, mid - speakerH / 2, nameW, speakerH, (portrait ? 44 : 37) * u,
        { weight: 700, color: role.dark });
      const line = ctx.createLinearGradient(nameX + nameW, 0, nameX + nameW + w * .11, 0);
      line.addColorStop(0, accent);
      line.addColorStop(1, '#fff0');
      ctx.fillStyle = line;
      ctx.fillRect(nameX + nameW + 7 * u, mid, w * .11, 2 * u);
    }
    label(ctx, text, pad, bodyY - extra, bodyWidth, bodyHeight + extra, bodySize,
      { color: INK, layout: l.text, lineHeight });
    if (l.next) label(ctx, '▼', w - pad - tail, h * .64 + Math.sin(local * Math.PI / 33) * 3 * u,
      tail, h * .26, (portrait ? 32 : 24) * u, { color: PINK, align: 'right' });
  },
  nameplate(ctx, l, layout) {
    const profile = soloProfile(l);
    if (profile) return soloNameplate(ctx, l, layout, profile);
    const { w, h, u, text, portrait } = layout;
    const role = ROLES[l.role], accent = l.color || role.glow;
    const name = l.text || role.name;
    const nameSize = (portrait ? 176 : 148) * u;
    font(ctx, nameSize, 'left', 700);
    const nameW = Math.min(w, ctx.measureText(name).width + 12 * u);
    ctx.save();
    const centerX = Math.min(nameW / 2, nameSize * .52), centerY = h / 2;
    const radius = Math.min(h * .70, nameSize * .86);
    const aura = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    aura.addColorStop(0, accent);
    aura.addColorStop(1, 'transparent');
    ctx.globalAlpha *= .46;
    ctx.fillStyle = aura;
    ctx.fillRect(centerX - radius, centerY - radius, 2 * radius, 2 * radius);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 32 * u;
    label(ctx, l.text ? text : name, 0, 0, nameW, h, nameSize,
      { color: role.light, weight: 700, outline: role.dark, outlineWidth: .034, layout: name });
    ctx.shadowColor = 'transparent';
    label(ctx, l.text ? text : name, 0, 0, nameW, h, nameSize,
      { color: l.color || role.light, weight: 700, outline: role.dark, outlineWidth: .034, layout: name });
    ctx.restore();
    if (!l.subtitle) return;
    const x = nameW + 16 * u;
    if (x >= w) {
      label(ctx, l.subtitle, 0, h * .83, w, h * .30, 36 * u,
        { color: role.light, outline: role.dark, outlineWidth: .09 });
      return;
    }
    const subSize = (portrait ? 46 : 39) * u;
    font(ctx, subSize);
    const ribbon = Math.min(w - x, ctx.measureText(l.subtitle).width + 56 * u);
    paper(ctx, x, h * .38, ribbon, h * .32, h * .16, u,
      { light: '#fffdf6', shade: role.light, edge: '#fff9' });
    label(ctx, l.subtitle, x + ribbon * .08, h * .38, ribbon * .84, h * .32, subSize,
      { color: role.dark, align: 'center' });
  },
  progress(ctx, l, { w, h, u, text, local, portrait }) {
    const value = numberAt(l.value, local), p = clamp(value / l.max);
    const accent = l.color || '#557bc0';
    paper(ctx, 0, 0, w, h, 29 * u, { light: '#fffdfd', shade: '#eff2fc', edge: '#e1e4f6' });
    label(ctx, text, w * .061, h * .1, w * (l.mode === 'bar' ? .87 : .56), h * .43, (portrait ? 54 : 47) * u,
      { color: INK, layout: l.text });
    if (l.mode !== 'number') {
      const barH = h * .135;
      round(ctx, w * .06, h * .68, w * .88, barH, barH / 2, '#dce1f1');
      if (p > 0) round(ctx, w * .06, h * .68, w * .88 * p, barH, barH / 2, accent);
    }
    if (l.mode !== 'bar') label(ctx, Math.round(value) + l.suffix,
      w * .58, h * .07, w * .36, h * (l.mode === 'number' ? .80 : .49), (portrait ? 83 : 76) * u,
      { align: 'right', color: accent, weight: 700 });
  },
  polaroid(ctx, l, { w, h, u, text, images, portrait }) {
    paper(ctx, 0, 0, w, h, 9 * u, { light: '#fffdf8', shade: '#fff1ec', edge: '#fff' });
    cover(ctx, images.get(l.src), w * .047, h * .043, w * .906, h * .78, l.crop);
    label(ctx, text, w * .06, h * .836, w * .88, h * .13, (portrait ? 53 : 43) * u,
      { align: 'center', color: PLUM, layout: l.text });
  },
  split(ctx, l, { w, h, u, local, images, width, height, portrait }) {
    const rows = l.direction === 'rows' || (l.direction === 'auto' && portrait);
    const trailer = l.style === 'trailer';
    const gap = Math.min((trailer ? 5 : 12) * u, w / 10, h / 10), pw = rows ? w : (w - gap * 2) / 3, ph = rows ? (h - gap * 2) / 3 : h;
    l.panels.forEach((panel, i) => {
      if (local < panel.delay) return;
      const x = rows ? 0 : i * (pw + gap), y = rows ? i * (ph + gap) : 0;
      const role = PEOPLE[i], inset = Math.min((trailer ? 2 : 6) * u, pw * .08, ph * .08);
      ctx.save();
      applyMotion(ctx, x, y, pw, ph, 0, 1, motionAt(panel.enter, local - panel.delay), motionAt(null), width, height);
      if (trailer) round(ctx, 0, 0, pw, ph, 0, l.color || role.glow);
      else paper(ctx, 0, 0, pw, ph, 16 * u, { light: '#fffdf6', shade: role.light, edge: l.color || role.glow });
      ctx.save();
      round(ctx, inset, inset, pw - inset * 2, ph - inset * 2, trailer ? 0 : 10 * u);
      ctx.clip();
      cover(ctx, images.get(panel.src), inset, inset, pw - inset * 2, ph - inset * 2, panel.crop);
      ctx.restore();
      if (panel.label) {
        const tag = Math.min(pw * .76, (portrait ? 360 : 275) * u), tagH = Math.min(ph * .20, 73 * u);
        round(ctx, (pw - tag) / 2, ph - tagH - ph * .05, tag, tagH, tagH / 2, role.light);
        label(ctx, panel.label, (pw - tag) / 2 + tag * .06, ph - tagH - ph * .05, tag * .88, tagH,
          (portrait ? 47 : 42) * u, { align: 'center', color: role.dark, weight: 700 });
      }
      ctx.restore();
    });
  },
  choices(ctx, l, { w, h, u, local, portrait }) {
    const step = h / l.options.length;
    l.options.forEach((option, i) => {
      const age = local - i * l.stagger;
      if (age < 0) return;
      const row = step * .85, role = PEOPLE[i] || ROLES.tea;
      const selected = i === l.selected && local >= l.selectAt;
      ctx.save();
      const t = l.stagger ? ease(clamp((age + 1) / l.stagger), 'out') : 1;
      ctx.globalAlpha *= t;
      ctx.translate((1 - t) * .05 * w, i * step);
      paper(ctx, 0, 0, w, row, row / 2, u, {
        light: '#fffdf9', shade: selected ? '#f9dce9' : '#f8f0e9',
        edge: l.color || (selected ? '#cc86a4' : '#ecd9da')
      });
      const dot = Math.min(w * .038, row * .33);
      round(ctx, w * .043, row / 2 - dot, dot * 2, dot * 2, dot, role.liquid);
      label(ctx, String(i + 1), w * .043, row / 2 - dot, dot * 2, dot * 2, dot * 1.17, { align: 'center' });
      label(ctx, option, w * .143, 0, w * .74, row, (portrait ? 61 : 50) * u,
        { color: selected ? '#662840' : INK });
      heart(ctx, w * .941, row / 2, Math.min(row * .37, w * .049), selected ? '#b94877' : '#e2a5bd');
      ctx.restore();
    });
  },
  affection(ctx, l, { w, h, u, text, local, portrait }) {
    paper(ctx, 0, 0, w, h, 27 * u);
    const top = l.text ? .25 : .10, center = w / 2;
    label(ctx, text, w * .09, h * .035, w * .82, h * .22, (portrait ? 47 : 39) * u,
      { layout: l.text, color: PLUM, align: 'center' });
    l.values.forEach((value, i) => {
      const role = PEOPLE[i], number = numberAt(value, local), mid = center + w * .30 * (i - 1);
      const size = Math.min(w * .23, h * .55);
      cup(ctx, mid, h * top, size, number, role);
      label(ctx, role.name, mid - w * .14, h * .70, w * .28, h * .13, (portrait ? 42 : 35) * u,
        { align: 'center', color: role.dark, weight: 700 });
      label(ctx, Math.round(number) + '%', mid - w * .14, h * .83, w * .28, h * .12, (portrait ? 32 : 27) * u,
        { align: 'center', color: PLUM });
    });
  },
  text(ctx, l, { w, h, u, text, portrait }) {
    const headH = l.subtitle ? .62 : .88;
    ctx.shadowColor = '#3b253caa';
    ctx.shadowBlur = 30 * u;
    label(ctx, text, 0, h * .06, w, h * headH, (portrait ? 116 : 124) * u, {
      align: 'center', weight: 700, color: l.color || '#fff9ed', outline: '#422b46', outlineWidth: .052, layout: l.text
    });
    if (l.subtitle) {
      label(ctx, l.subtitle, 0, h * .58, w, h * .21, (portrait ? 57 : 53) * u,
        { align: 'center', color: '#fff0e8', outline: '#422b46', outlineWidth: .08 });
    }
  },
  title(ctx, l, layout) {
    if (l.text === MAIN_TITLE) return officialEndCard(ctx, l, layout);
    const { w, h, u, text, portrait } = layout;
    const link = l.link === 'larch' ? 'yazelin-chayu.larch.games' : '';
    // A low, feathered wash leaves the main visual visible above the wordmark.
    ctx.save();
    ctx.translate(w / 2, h * .55);
    ctx.scale(1, h / w * .89);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, w * .76);
    halo.addColorStop(0, '#211629ea');
    halo.addColorStop(.54, '#25172dc9');
    halo.addColorStop(1, '#25172d00');
    ctx.fillStyle = halo;
    ctx.fillRect(-w, -w, w * 2, w * 2);
    ctx.restore();
    const paint = { align: 'center', weight: 700, outline: '#491e40', outlineWidth: .06 };
    label(ctx, text, w * .04, 0, w * .92, h * .55, (portrait ? 96 : 106) * u,
      { ...paint, color: l.color || '#fff1dc', layout: l.text });
    if (l.subtitle) {
      const mid = h * .62;
      for (const x of [.10, .90]) diamond(ctx, w * x, mid, Math.min(11 * u, w * .014), '#f6bbce');
      const accents = l.subtitle === SUBTITLE ? [['明', '#b7caff'], ['晨', '#e1e8a6'], ['詩', '#f9a4b9']] : [];
      label(ctx, l.subtitle, w * .14, h * .54, w * .72, h * .16, (portrait ? 49 : 43) * u,
        { color: '#fff2f1', align: 'center', outline: '#491e40', outlineWidth: .065, accents });
    }
    if (l.cta) {
      const pillW = Math.min(w * .78, (portrait ? 485 : 480) * u);
      const pillH = h * (link ? .145 : .19), x = (w - pillW) / 2, y = h * .72;
      paper(ctx, x, y, pillW, pillH, pillH / 2, u, { light: '#fff9f4', shade: '#f7dbe9', edge: '#fff1f7' });
      label(ctx, l.cta, x + pillW * .08, y, pillW * .84, pillH, (portrait ? 53 : 44) * u,
        { align: 'center', color: '#6d2b4c', weight: 700 });
    }
    label(ctx, link, w * .04, h * (l.cta ? .875 : .77), w * .92, h * .115, (portrait ? 42 : 35) * u,
      { align: 'center', color: '#fff5eb', outline: '#491e40', outlineWidth: .08 });
  },
  image(ctx, l, { w, h, images }) { cover(ctx, images.get(l.src), 0, 0, w, h, l.crop, l.fit); },
  video(ctx, l, { w, h, u, videos }) {
    if (!l.border) {
      cover(ctx, videos.get(l), 0, 0, w, h, l.crop);
      return;
    }
    const inset = Math.min(7 * u, w * .07, h * .07);
    paper(ctx, 0, 0, w, h, 21 * u, { light: '#fffdf8', shade: '#faeff5', edge: l.border });
    round(ctx, inset, inset, w - inset * 2, h - inset * 2, 15 * u);
    ctx.clip();
    cover(ctx, videos.get(l), inset, inset, w - inset * 2, h - inset * 2, l.crop);
  },
  pill(ctx, l, { w, h, u, text, portrait }) {
    if (portrait) {
      s3Paper(ctx, w, h, u, h / (2 * u), '#fff5f8ed');
      heart(ctx, .14 * w, .49 * h, .28 * h, '#c56391');
      label(ctx, text, .24 * w, .07 * h, .70 * w, .86 * h, 54 * u,
        { color: { chen: '#5f7a08', ming: '#2d4c87', shi: '#912c58', tea: '#9c2f62' }[l.role], weight: 700, family: SERIF });
      return;
    }
    const role = PAPER_ROLE[l.role];
    const compact = l.text === ROLES[l.role].name;
    const size = Math.min((compact ? 56 : 50) * u, h * .64);
    const caption = compact ? role.job : '';
    font(ctx, size, 'left', compact ? 600 : 500, SERIF, compact ? 0 : .08);
    const textW = ctx.measureText(l.text).width;
    const jobSize = size * 44 / 56;
    font(ctx, jobSize, 'left', 400, SCRIPT);
    const jobW = caption ? ctx.measureText(caption).width + 20 * u : 0;
    const heartW = Math.min(30 * u, h * .34);
    const gap = Math.min(16 * u, w * .07);
    const padding = Math.min(30 * u, w * .10);
    const available = Math.max(1, w - padding * 2 - gap - heartW - jobW);
    const bodyW = Math.min(textW + 3 * u, available);
    const pillW = Math.min(w, padding * 2 + heartW + gap + bodyW + jobW);
    const left = (w - pillW) / 2;
    const x = left + padding + heartW + gap;
    ctx.save();
    ctx.translate(left, 0);
    s3Paper(ctx, pillW, h, u, h / (2 * u), '#ffeef3f2');
    paperGrain(ctx, 0, 0, pillW, h, h / 2);
    ctx.restore();
    heart(ctx, left + padding + heartW / 2, h * .49, heartW, role.heart);
    label(ctx, text, x, 0, bodyW, h, size, { color: compact ? role.ink : '#3e2f36',
      weight: compact ? 600 : 500, family: SERIF, spacing: compact ? 0 : .08, singleLine: true });
    label(ctx, caption, x + bodyW + 12 * u, 0, Math.max(0, jobW - 12 * u), h, jobSize,
      { color: '#8c2d57', family: SCRIPT, singleLine: true });
  },
  heartGlow(ctx, l, { w, h, u }) {
    ctx.save();
    ctx.filter = 'blur(' + 9 * u + 'px)';
    ctx.shadowBlur = 30 * u;
    ctx.shadowColor = '#ffb3d5';
    heart(ctx, w / 2, h / 2, Math.min(w, h), l.color || '#ffbed880');
    ctx.restore();
  },
  particles(ctx, l, { w, h, u, local }) {
    const random = seeded(l.seed);
    for (let i = 0; i < l.count; i++) {
      const cycle = (random() + local / (45 + random() * 110)) % 1;
      const x = ((random() + cycle * .12) % 1) * w, y = (1 - cycle) * h;
      const size = (10 + random() * 29) * u;
      if (l.avoid?.some(box => x + size >= box.x * w && x - size <= (box.x + box.w) * w &&
          y + size >= box.y * h && y - size <= (box.y + box.h) * h)) continue;
      ctx.save();
      ctx.globalAlpha *= Math.sin(Math.PI * cycle) * .85;
      const paint = l.color || ({ heart: '#ffb4d3', star: '#fff0ba', note: '#f6dfbd' })[l.glyph];
      ctx.shadowColor = l.color || (l.glyph === 'heart' ? '#d95c8d' : '#f3a95a');
      ctx.shadowBlur = 13 * u;
      if (l.glyph === 'heart') heart(ctx, x, y, size, paint);
      else if (l.glyph === 'star') diamond(ctx, x, y, size * .59, paint);
      else label(ctx, '♪', x - size, y - size, 2 * size, 2 * size, size, { align: 'center', color: paint });
      ctx.restore();
    }
  }
};

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function heart(ctx, x, y, size, fill) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  heartPath(ctx, x, y, size);
  ctx.fill();
  ctx.restore();
}

function heartPath(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.moveTo(0, .44);
  ctx.bezierCurveTo(-1.05, -.15, -.25, -.76, 0, -.28);
  ctx.bezierCurveTo(.25, -.76, 1.05, -.15, 0, .44);
  ctx.restore();
}

function mediaEvent(media, event, url, action) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      media.removeEventListener(event, ready);
      media.removeEventListener('error', fail);
    };
    const ready = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('素材無法讀取：' + url)); };
    const timeout = setTimeout(fail, 20000);
    media.addEventListener(event, ready);
    media.addEventListener('error', fail);
    try { action(); } catch (error) { cleanup(); reject(error); }
  });
}

export function createClipRendererV2(canvas, clip, { resolveAsset, fontUrl }) {
  const ctx = canvas.getContext('2d');
  const surface = document.createElement('canvas');
  surface.width = canvas.width;
  surface.height = canvas.height;
  const other = surface.getContext('2d');
  const featherSurface = document.createElement('canvas');
  featherSurface.width = canvas.width;
  featherSurface.height = canvas.height;
  const featherCanvas = featherSurface.getContext('2d');
  const images = new Map(), videos = new Map();
  const loads = [loadFont(fontUrl)];
  let total = 0, ready = false, disposed = false, videoQueue = Promise.resolve();
  const shots = clip.shots.map(shot => {
    const start = total;
    total += shot.frames;
    return { ...shot, start, end: total, layers: [], locked: lockedClipCG(shot.src) };
  });
  const layers = [...clip.layers].sort((a, b) => a.z - b.z);
  if (layers.some(layer => usesS3(layer) || (layer.style === 'trailer' && layer.type === 'dialogue') || layer.type === 'pill')) {
    loads.push(...S3_FACES.map(args => loadFace(...args)));
  }
  const screenLayers = layers.filter(layer => layer.anchor !== 'shot');
  for (const layer of layers) {
    if (layer.anchor === 'shot') shots.find(shot => layer.start < shot.end).layers.push(layer);
  }
  const activeAt = (layers, frame) => layers.filter(layer => layer.start <= frame && frame < layer.end);

  function addImage(src) {
    if (images.has(src)) return;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    images.set(src, null);
    const url = resolveAsset(src);
    loads.push(mediaEvent(image, 'load', url, () => { image.src = url; }).then(async () => {
      const bitmap = await createImageBitmap(image);
      if (disposed) bitmap.close();
      else images.set(src, bitmap);
    }));
  }

  shots.forEach(shot => { if (!shot.locked) addImage(shot.src); });
  for (const layer of layers) {
    if (layer.type === 'video') {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      videos.set(layer, video);
      const url = resolveAsset(layer.src);
      loads.push(mediaEvent(video, 'loadeddata', url, () => { video.src = url; }).then(() => {
        if (layer.out / CLIP_FPS > video.duration + .0005) throw new Error('影片出點超過素材長度：' + url);
      }));
    } else if (layer.src) addImage(layer.src);
    else layer.panels?.forEach(panel => addImage(panel.src));
  }
  const loaded = Promise.all(loads).then(() => { ready = true; return [true]; });
  // The caller can wait for prepare() even if assets fail while it is wiring up the transport.
  loaded.catch(() => {});

  function drawLocked(target, id) {
    const { width, height } = canvas;
    const unit = Math.min(width, height);
    const cardWidth = width * .86, cardHeight = unit * .28;
    const x = (width - cardWidth) / 2, y = (height - cardHeight) / 2;
    const background = target.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, '#fff3e9');
    background.addColorStop(1, '#f2e2ed');
    target.fillStyle = background;
    target.fillRect(0, 0, width, height);
    round(target, x, y, cardWidth, cardHeight, unit * .025, '#fffbf8', '#d8bcc9');
    diamond(target, width / 2, y + cardHeight * .31, unit * .012, '#ad728e');
    label(target, clipUnlockHint(id), x + cardWidth * .06, y + cardHeight * .46,
      cardWidth * .88, cardHeight * .51, unit * .052, { align: 'center', color: '#624254' });
  }

  function drawShot(target, shot, frame, active) {
    if (shot.locked) {
      drawLocked(target, shot.locked);
      return;
    }
    const { width, height } = canvas;
    const camera = shot.camera;
    let crop;
    if (camera) {
      const travel = camera.travel ?? 1;
      const t = ease(progress(frame - shot.start, shot.frames) * travel, camera.ease) / ease(travel, camera.ease);
      crop = Object.fromEntries(Object.keys(camera.from).map(key => [key, lerp(camera.from[key], camera.to[key], t)]));
    }
    target.clearRect(0, 0, width, height);
    target.fillStyle = '#232740';
    target.fillRect(0, 0, width, height);
    const image = images.get(shot.src);
    if (['blur', 'softWindow', 'pinkMat'].includes(shot.fill)) {
      target.save();
      target.filter = 'blur(' + width * .026 + 'px)';
      const pad = width * .09;
      cover(target, image, -pad, -pad, width + 2 * pad, height + 2 * pad, null);
      target.restore();
      target.fillStyle = shot.fill === 'pinkMat' ? '#fce0ea86' : '#fce0ea47';
      target.fillRect(0, 0, width, height);
      if (shot.fill === 'pinkMat') {
        drawLayers(target, frame, active, width, height);
        return;
      }
      if (shot.fill === 'softWindow') {
        const t = ease(progress(frame - shot.start, shot.frames) * .85, 'inOut') / ease(.85, 'inOut');
        const w = width * lerp(1.25, 1.30, t), h = w * image.height / image.width;
        const x = (width - w) / 2, y = height * .15625 - (h - height * .525) / 2;
        const feather = Math.min(h / 2, height / 32);
        featherCanvas.save();
        featherCanvas.clearRect(0, 0, width, height);
        featherCanvas.drawImage(image, x, y, w, h);
        const mask = featherCanvas.createLinearGradient(0, y, 0, y + h);
        mask.addColorStop(0, 'transparent');
        mask.addColorStop(feather / h, '#000');
        mask.addColorStop(1 - feather / h, '#000');
        mask.addColorStop(1, 'transparent');
        featherCanvas.globalCompositeOperation = 'destination-in';
        featherCanvas.fillStyle = mask;
        featherCanvas.fillRect(0, 0, width, height);
        featherCanvas.restore();
        target.drawImage(featherSurface, 0, 0);
        target.save();
        target.translate(x, y);
        target.scale(w / image.width, h / image.height);
        drawLayers(target, frame, active, image.width, image.height);
        target.restore();
        return;
      }
      const w = Math.min(width, height * image.width / image.height);
      const h = w * image.height / image.width, y = (height - h) * .29, x = (width - w) / 2;
      target.drawImage(image, x, y, w, h);
      target.save();
      target.translate(x, y);
      target.scale(w / image.width, h / image.height);
      drawLayers(target, frame, active, image.width, image.height);
      target.restore();
      return;
    }
    const { sx, sy, sw, sh } = imageCrop(image, crop, width / height);
    const scaleX = width / sw, scaleY = height / sh;
    target.save();
    if (shot.fill === 'softFocus') target.filter = 'blur(' + width * .009 + 'px)';
    target.transform(scaleX, 0, 0, scaleY, -sx * scaleX, -sy * scaleY);
    target.drawImage(image, sx, sy, sw, sh, sx, sy, sw, sh);
    if (shot.fill === 'softFocus') target.filter = 'none';
    drawLayers(target, frame, active, image.width, image.height);
    target.restore();
  }

  function paint(frame, shot, previous, attached, outgoing, screen) {
    const { width, height } = canvas;
    const transition = shot.transition;
    const local = frame - shot.start;
    drawShot(ctx, shot, frame, attached);
    if (shot.locked) return;
    if (previous && transition && local < transition.frames && transition.type === 'weights') {
      const [outgoingWeight, incomingWeight, red, green, blue] = transition.weights[Math.min(local, transition.weights.length - 1)];
      drawShot(other, previous, previous.end - 1, outgoing);
      const next = ctx.getImageData(0, 0, width, height);
      const last = other.getImageData(0, 0, width, height);
      for (let i = 0; i < next.data.length; i += 4) {
        next.data[i] = next.data[i] * incomingWeight + last.data[i] * outgoingWeight + red * 255;
        next.data[i + 1] = next.data[i + 1] * incomingWeight + last.data[i + 1] * outgoingWeight + green * 255;
        next.data[i + 2] = next.data[i + 2] * incomingWeight + last.data[i + 2] * outgoingWeight + blue * 255;
      }
      ctx.putImageData(next, 0, 0);
    } else if (previous && transition && local < transition.frames) {
      const t = progress(local, transition.frames);
      ctx.save();
      if (transition.type === 'lightDissolve') {
        drawShot(other, previous, previous.end - 1, outgoing);
        ctx.globalAlpha = transition.profile === 's3' ? 1 - ease((local + 1) / transition.frames, 'inOut') : 1 - t;
        ctx.drawImage(surface, 0, 0);
        ctx.globalAlpha = transition.profile === 's3' ? 0 : Math.sin(Math.PI * t) * .62;
      } else ctx.globalAlpha = transition.profile === 's3' ? .92 * (1 - ease(local / transition.frames, 'out'))
        : transition.frames === 1 ? 1 : 1 - t;
      ctx.fillStyle = transition.color;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    const zoom = shot.sceneZoom;
    if (!zoom || local <= zoom.start || zoom.scale === 1) {
      drawLayers(ctx, frame, screen, width, height);
      return;
    }
    drawLayers(ctx, frame, screen.filter(inGameOverlay), width, height);
    const scale = lerp(1, zoom.scale, ease(clamp((local - zoom.start) / (zoom.end - zoom.start)), 'inOut'));
    const x = zoom.x * width * (1 - scale), y = zoom.y * height * (1 - scale);
    ctx.drawImage(canvas, x, y, width * scale, height * scale);
    for (const sample of textInspection.get(ctx) ?? []) {
      sample.bounds = sample.bounds.map((value, i) => value * scale + (i % 2 ? y : x));
      sample.fontSize *= scale;
    }
    drawLayers(ctx, frame, screen.filter(layer => !inGameOverlay(layer)), width, height);
  }

  function drawLayers(ctx, frame, active, width, height) {
    const portrait = canvas.height > canvas.width;
    for (const layer of active) {
      const layouts = usesS3(layer) ? S3_LAYOUT[layer.type] : null;
      const defaults = layer.type === 'progress' && layer.style === 'trailer' ? TRAILER_PROGRESS_LAYOUT[layer.mode === 'number' ? 1 : 0]
        : layer.type === 'dialogue' && layer.style === 'trailer' ? TRAILER_DIALOGUE_LAYOUT
        : soloProfile(layer) ? SOLO_LAYOUT : LAYOUT[layer.type] ?? PAPER_LIST;
      const preset = layer.type === 'title' && layer.text === MAIN_TITLE ? FULL_FRAME : (layouts || defaults)[Number(portrait)];
      const layout = layer.rect ?? Object.fromEntries(['x', 'y', 'w', 'h'].map((key, i) => [key, preset[i]]));
      const x = layout.x * width, y = layout.y * height, w = layout.w * width, h = layout.h * height;
      const age = frame - layer.start;
      const initial = layer.keyframes ? poseAt(layer.keyframes, age) : motionAt(layer.enter, age);
      const final = motionAt(layer.exit, layer.end - 1 - frame);
      if (!initial.opacity || !final.opacity || !layer.opacity) continue;
      const chars = layer.reveal ? graphemes(layer.text) : null;
      const revealAge = age - (layer.revealDelay ?? 0);
      const visible = layer.revealDelay == null ? progress(age, layer.reveal) : clamp((revealAge + 1) / layer.reveal);
      const text = chars ? chars.slice(0, Math.floor(chars.length * visible + 1e-8)).join('') : layer.text;
      ctx.save();
      if (layer.stableText) settledText.set(ctx, ctx.globalAlpha * layer.opacity);
      applyMotion(ctx, x, y, w, h, layer.rotate, layer.opacity, initial, final, width, height);
      const render = (layer.style === 'trailer' && trailerTemplates[layer.type]) ||
        (usesS3(layer) && s3Templates[layer.type]) || templates[layer.type];
      render(ctx, layer, { w, h, u: Math.min(width, height) / 1080 * layer.size, width, height,
        local: age, text, images, videos, portrait });
      settledText.delete(ctx);
      ctx.restore();
    }
  }

  function renderAt(frame, current = () => true, inspection = null) {
    const index = shots.findIndex(shot => frame < shot.end);
    const shot = shots[index], previous = shots[index - 1];
    const screen = shot.locked ? [] : activeAt(screenLayers, frame);
    const attached = shot.locked ? [] : activeAt(shot.layers, frame);
    const outgoing = previous && !previous.locked && !shot.locked && ['lightDissolve', 'weights'].includes(shot.transition?.type) &&
      frame - shot.start < shot.transition.frames ? activeAt(previous.layers, previous.end - 1) : [];
    const moving = [...screen, ...attached].filter(layer => layer.type === 'video').map(layer => [layer, frame]);
    for (const layer of outgoing) {
      if (layer.type === 'video') moving.push([layer, previous.end - 1]);
    }
    const draw = () => {
      if (disposed || !current()) return;
      if (inspection) {
        textInspection.set(ctx, inspection);
        textInspection.set(other, inspection);
      }
      try { paint(frame, shot, previous, attached, outgoing, screen); }
      finally {
        if (inspection) {
          textInspection.delete(ctx);
          textInspection.delete(other);
        }
      }
    };
    if (ready && !moving.length) { draw(); return Promise.resolve(); }
    if (!moving.length) return loaded.then(draw);
    const result = videoQueue.then(async () => {
      await loaded;
      if (disposed || !current()) return;
      await Promise.all(moving.map(([layer, sample]) => {
        const video = videos.get(layer);
        const time = (layer.in + sample - layer.start + .5) / CLIP_FPS;
        if (!video.seeking && Math.abs(video.currentTime - time) < .00001) return;
        return mediaEvent(video, 'seeked', layer.src, () => { video.currentTime = time; });
      }));
      draw();
    });
    videoQueue = result.catch(() => {});
    return result;
  }

  async function inspectAt(frame, current) {
    const inspection = [];
    await renderAt(frame, current, inspection);
    const scale = canvas.width / clip.width;
    const values = inspection.map(sample => measureContrast(ctx, sample, clip.height > clip.width, scale));
    await renderAt(frame, current);
    return values;
  }

  return { prepare: () => loaded, renderAt, inspectAt, dispose() {
    disposed = true;
    for (const image of images.values()) image?.close();
    for (const video of videos.values()) {
      video.removeAttribute('src');
      video.load();
    }
  } };
}
