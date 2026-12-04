export const CLIP_LIMITS = Object.freeze({ slides: 40, captions: 20, seconds: 300, text: 40, title: 48, id: 128, songSeconds: 600 });
export const CLIP_CAMERAS = Object.freeze(['none', 'in', 'out', 'left', 'right']);
export const CLIP_TRANSITIONS = Object.freeze(['none', 'fade', 'slide']);
export const CLIP_POSITIONS = Object.freeze(['top', 'middle', 'bottom']);
export const CLIP_SLOTS = Object.freeze([1, 2, 3]);
export const DEFAULT_CLIP_TITLE = '未命名作品';

const controls = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/gu;
const clean = (value, max) => typeof value === 'string' ? [...value.replace(controls, char => char === '\u200d' || char === '\u200c' ? char : '').trim()].slice(0, max).join('') : '';
const idOf = value => typeof value === 'string' && /^[\w.:-]{1,128}$/.test(value) ? value : '';
const oneOf = (value, choices, fallback) => choices.includes(value) ? value : fallback;
const ticks = (value, fallback, min, max) => Number.isFinite(value)
  ? Math.min(max, Math.max(min, Math.round(value * 10))) : fallback;

export const CLIP_FPS = 30;

export function clipDuration(clip) {
  if (clip.v === 2) return clip.shots.reduce((sum, shot) => sum + shot.frames, 0) / CLIP_FPS;
  return Math.round(clip.slides.reduce((sum, slide) => sum + slide.dur, 0) * 10) / 10;
}

export function normalize(value, { mode = 'player' } = {}) {
  if (mode === 'author' && value?.v === 2) return normalizeAuthorClip(value);
  const source = value?.v === 1 ? value : {};
  const slides = [], captions = [];
  let remaining = CLIP_LIMITS.seconds * 10;
  for (const item of Array.isArray(source.slides) ? source.slides : []) {
    if (slides.length >= CLIP_LIMITS.slides || remaining < 10) break;
    const kind = oneOf(item?.src?.kind, ['work', 'cg', 'art'], '');
    const id = idOf(item?.src?.id);
    if (!kind || !id) continue;
    const dur = ticks(item.dur, 30, 10, remaining);   // 每張不設上限，只受整部片長限制（作者 2026-11-30）
    slides.push({ src: { kind, id }, dur: dur / 10, cam: oneOf(item.cam, CLIP_CAMERAS, 'none'),
      trans: oneOf(item.trans, CLIP_TRANSITIONS, 'none') });
    remaining -= dur;
  }

  const length = CLIP_LIMITS.seconds * 10 - remaining;
  for (const item of Array.isArray(source.captions) ? source.captions : []) {
    if (!length || captions.length >= CLIP_LIMITS.captions) break;
    if (typeof item?.text !== 'string') continue;
    const start = ticks(item.start, 0, 0, length - 1);
    const end = ticks(item.end, Math.min(length, start + 30), start + 1, length);
    captions.push({ text: clean(item.text, CLIP_LIMITS.text), start: start / 10, end: end / 10,
      pos: oneOf(item.pos, CLIP_POSITIONS, 'bottom') });
  }

  // 配樂：片中 start～end 秒（end 是 null＝放到片尾），從歌的第 from 秒放起，淡入淡出各自開關（作者 2026-11-30）。
  const raw = source.music || {};
  const startTicks = ticks(raw.start, 0, 0, Math.max(0, length - 1));
  const endTicks = Number.isFinite(raw.end) ? ticks(raw.end, length, startTicks + 1, length) : length;
  const timing = { start: startTicks / 10, end: endTicks >= length ? null : endTicks / 10,
    from: ticks(raw.from, 0, 0, CLIP_LIMITS.songSeconds * 10) / 10, fadeIn: raw.fadeIn === true, fadeOut: raw.fadeOut !== false };
  const workId = idOf(raw.id);
  let music = { kind: 'none', start: 0 };
  if (raw.kind === 'work' && workId) music = { kind: 'work', id: workId, ...timing };
  // 唱片架的劇情曲與詩內建的歌：id 照 studio_album_data.mjs，能不能用由編輯器與分享伺服器的清單決定。
  if (raw.kind === 'album' && /^[a-z0-9-]{1,40}$/.test(workId)) music = { kind: 'album', id: workId, ...timing };
  if (raw.kind === 'composer' && CLIP_SLOTS.includes(raw.slot)) {
    music = { kind: 'composer', slot: raw.slot, ...timing };
  }
  return { v: 1, title: clean(source.title, CLIP_LIMITS.title) || DEFAULT_CLIP_TITLE, slides, captions, music };
}

// Validate independently of property order. A canonical value survives
// normalization without dropped fields, rounding, or other edits.
export function validate(value, options) {
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(b);
    return Object.keys(a).length === keys.length && keys.every(key => Object.hasOwn(a, key) && same(a[key], b[key]));
  }
  try { return same(value, normalize(value, options)); }
  catch { return false; }
}

// 舊版（只有 start 的配樂）送來時補上新欄位的預設值，讓還沒重新整理的工作室也能分享。
export function upgradeClip(value) {
  if (value?.v !== 1) return value;
  const music = value.music;
  if (!music || typeof music !== 'object' || music.kind === 'none' || Object.hasOwn(music, 'end')) return value;
  return { ...value, music: { ...music, end: null, from: 0, fadeIn: false, fadeOut: true } };
}

export const serializeClip = (value, options) => JSON.stringify(normalize(value, options));
export const serializedLength = (value, options) => serializeClip(value, options).length;

export const CLIP_TEMPLATES = Object.freeze([
  'notification', 'dialogue', 'nameplate', 'progress', 'polaroid',
  'split', 'choices', 'affection', 'text', 'title', 'image', 'particles', 'video', 'pill', 'heartGlow', 'challenge', 'proposal'
]);
const EASINGS = ['linear', 'in', 'out', 'inOut'];
const ROLE_IDS = ['chen', 'ming', 'shi'];
const alpha = { min: 0, max: 1 };

function invalid(field) { throw new TypeError('V2 ' + field + ' 格式不正確'); }

function bounded(value, field, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) {
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))) invalid(field);
  return value;
}

const frames = (value, field, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  bounded(value, field, { min, max, integer: true });

function list(value, field, min = 0, max = Infinity) {
  if (!Array.isArray(value) || value.length < min || value.length > max) invalid(field);
  return value;
}

function string(value, field, allowEmpty = true) {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) invalid(field);
  return value;
}

function color(value, field) {
  if (typeof value !== 'string' || !/^#(?:[a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(value)) invalid(field);
  return value;
}

function choice(value, field, values) {
  if (!values.includes(value)) invalid(field);
  return value;
}

function rectangle(value, field, crop = false) {
  const x = bounded(value?.x, field + '.x', { min: crop ? 0 : -4, max: crop ? 1 : 4 });
  const y = bounded(value?.y, field + '.y', { min: crop ? 0 : -4, max: crop ? 1 : 4 });
  const w = bounded(value?.w, field + '.w', { min: .001, max: crop ? 1 : 4 });
  const h = bounded(value?.h, field + '.h', { min: .001, max: crop ? 1 : 4 });
  if (crop && (x + w > 1 + 1e-9 || y + h > 1 + 1e-9)) invalid(field);
  return { x, y, w, h };
}

function pose(value, field, defaultOpacity = 1) {
  return {
    opacity: bounded(value.opacity ?? defaultOpacity, field + '.opacity', alpha),
    x: bounded(value.x ?? 0, field + '.x', { min: -4, max: 4 }),
    y: bounded(value.y ?? 0, field + '.y', { min: -4, max: 4 }),
    scale: bounded(value.scale ?? 1, field + '.scale', { min: .001, max: 10 }),
    rotate: bounded(value.rotate ?? 0, field + '.rotate', { min: -3600, max: 3600 })
  };
}

function motion(value, field, duration) {
  if (value == null) return null;
  return {
    frames: frames(value?.frames, field + '.frames', 1, duration),
    ease: choice(value.ease ?? 'out', field + '.ease', EASINGS),
    ...pose(value, field, 0)
  };
}

function keyframes(value, field, duration) {
  let previous = -1;
  return list(value, field, 1, duration).map((item, i) => {
    const path = field + '[' + i + ']';
    const at = frames(item?.at, path + '.at', previous + 1, duration - 1);
    previous = at;
    return { at, ease: choice(item.ease ?? 'linear', path + '.ease', EASINGS), ...pose(item, path) };
  });
}

function tween(value, field, duration, min, max, fallback) {
  if (value === undefined || typeof value === 'number') {
    const number = bounded(value ?? fallback, field, { min, max });
    return { from: number, to: number, delay: 0, frames: 1, ease: 'linear' };
  }
  const delay = frames(value?.delay ?? 0, field + '.delay', 0, duration - 1);
  return {
    from: bounded(value?.from, field + '.from', { min, max }),
    to: bounded(value.to, field + '.to', { min, max }),
    delay, frames: frames(value.frames ?? duration - delay, field + '.frames', 1, duration - delay),
    ease: choice(value.ease ?? 'linear', field + '.ease', EASINGS)
  };
}

function normalizeLayer(layer, index, total) {
  const field = 'layers[' + index + ']';
  const type = choice(layer?.type, field + '.type', CLIP_TEMPLATES);
  const start = frames(layer.start ?? 0, field + '.start', 0, total - 1);
  const inFrame = type === 'video' ? frames(layer.in ?? 0, field + '.in', 0, Number.MAX_SAFE_INTEGER - total) : 0;
  const outFrame = type === 'video' && layer.out !== undefined ? frames(layer.out, field + '.out', inFrame + 1) : null;
  const end = frames(layer.end ?? (outFrame === null ? total : start + outFrame - inFrame), field + '.end', start + 1, total);
  const duration = end - start;
  const optionalText = key => string(layer[key] ?? '', field + '.' + key);
  const image = () => ({
    src: string(layer.src, field + '.src', false),
    crop: layer.crop == null ? null : rectangle(layer.crop, field + '.crop', true)
  });
  const common = {
    type, start, end, z: bounded(layer.z ?? 0, field + '.z', { min: -10000, max: 10000, integer: true }),
    rect: layer.rect == null ? null : rectangle(layer.rect, field + '.rect'),
    size: bounded(layer.size ?? 1, field + '.size', { min: .1, max: 8 }),
    opacity: bounded(layer.opacity ?? 1, field + '.opacity', alpha),
    rotate: bounded(layer.rotate ?? 0, field + '.rotate', { min: -3600, max: 3600 }),
    enter: motion(layer.enter, field + '.enter', duration), exit: motion(layer.exit, field + '.exit', duration),
    text: optionalText('text'),
    reveal: frames(layer.reveal ?? 0, field + '.reveal', 0, duration),
    color: layer.color == null ? null : color(layer.color, field + '.color')
  };
  if (type === 'dialogue' && layer.revealDelay != null) {
    common.revealDelay = frames(layer.revealDelay, field + '.revealDelay', 0, duration - 1);
  }
  if (layer.anchor !== undefined) {
    common.anchor = choice(layer.anchor, field + '.anchor', ['screen', 'shot']);
  }
  if (layer.keyframes != null) {
    common.keyframes = keyframes(layer.keyframes, field + '.keyframes', duration);
  }
  if (layer.stableText === true) common.stableText = true;
  if (layer.style != null) {
    const trailer = ['dialogue', 'nameplate', 'progress', 'choices', 'affection', 'polaroid', 'split'];
    const s3 = ['notification', 'nameplate', 'image', 'video', 'text', 'title', 'choices', 'affection', 'particles'];
    common.style = choice(layer.style, field + '.style', [
      ...(trailer.includes(type) ? ['trailer'] : []), ...(s3.includes(type) ? ['s3'] : []),
      ...(type === 'text' ? ['tagline'] : [])
    ]);
  }
  const role = () => choice(layer.role ?? 'tea', field + '.role', [...ROLE_IDS, 'tea']);
  switch (type) {
    case 'notification': return { ...common, heading: optionalText('heading'), label: optionalText('label') };
    case 'challenge':
    case 'proposal': return { ...common, heading: optionalText('heading'),
      rows: list(layer.rows ?? [], field + '.rows', 0, 8).map((row, i) => ({
        text: string(row?.text, field + '.rows[' + i + '].text'),
        delay: frames(row.delay ?? 0, field + '.rows[' + i + '].delay', 0, duration - 1)
      })) };
    case 'pill': return { ...common, role: role() };
    case 'heartGlow': return common;
    case 'dialogue': return { ...common, speaker: optionalText('speaker'), role: role(), next: layer.next === true };
    case 'nameplate': return { ...common, role: common.style
      ? choice(layer.role, field + '.role', ROLE_IDS) : role(), subtitle: optionalText('subtitle'),
      variant: choice(layer.variant ?? 'solo', field + '.variant', ['solo', 'list']) };
    case 'progress': return { ...common, value: tween(layer.value, field + '.value', duration, -1e9, 1e9, 0),
      ...(layer.heading == null ? {} : { heading: optionalText('heading') }),
      mode: choice(layer.mode ?? 'both', field + '.mode', ['bar', 'number', 'both']),
      suffix: string(layer.suffix ?? '%', field + '.suffix'),
      max: bounded(layer.max ?? 100, field + '.max', { min: .001, max: 1e9 }) };
    case 'polaroid': return { ...common, ...image() };
    case 'image': return { ...common, ...image(), fit: choice(layer.fit ?? 'cover', field + '.fit', ['cover', 'contain']) };
    case 'split': return { ...common, direction: choice(layer.direction ?? 'auto', field + '.direction', ['auto', 'rows', 'columns']),
      panels: list(layer.panels, field + '.panels', 3, 3).map((panel, i) => {
        const path = field + '.panels[' + i + ']';
        const delay = frames(panel?.delay ?? 0, path + '.delay', 0, duration - 1);
        return {
          src: string(panel?.src, path + '.src', false), label: string(panel.label ?? '', path + '.label'),
          crop: panel.crop == null ? null : rectangle(panel.crop, path + '.crop', true),
          delay, enter: motion(panel.enter, path + '.enter', duration - delay)
        };
      }) };
    case 'choices': {
      const options = list(layer.options, field + '.options', 1, 8).map(value => string(value, field + '.options', false));
      return { ...common, options, stagger: frames(layer.stagger ?? 0, field + '.stagger', 0, duration - 1),
        selected: bounded(layer.selected ?? -1, field + '.selected', { min: -1, max: options.length - 1, integer: true }),
        selectAt: frames(layer.selectAt ?? 0, field + '.selectAt', 0, duration - 1) };
    }
    case 'affection': return { ...common, values: ROLE_IDS.map((id, i) =>
      tween(layer.values?.[i], field + '.values.' + id, duration, 0, 100, 0)),
      ...(layer.increment === true ? { increment: true } : {}) };
    case 'text': return { ...common, subtitle: optionalText('subtitle') };
    case 'title': return { ...common, subtitle: optionalText('subtitle'), cta: optionalText('cta'),
      link: choice(layer.link ?? 'none', field + '.link', ['none', 'larch']),
      ...(layer.src ? { src: choice(layer.src, field + '.src', ['promo:short-logo.v1', 'promo:wide-logo.v1']) } : {}) };
    case 'particles': return { ...common,
      ...(layer.avoid ? { avoid: list(layer.avoid, field + '.avoid', 0, 12).map(box => rectangle(box, field + '.avoid', true)) } : {}),
      glyph: choice(layer.glyph ?? 'star', field + '.glyph', ['star', 'note', 'heart']),
      count: frames(layer.count ?? 18, field + '.count', 1, 500),
      seed: frames(layer.seed ?? 1, field + '.seed', 0, 0xffffffff) };
    case 'video': {
      if (outFrame !== null && outFrame - inFrame !== duration) invalid(field + '.end / out');
      return { ...common, ...image(), in: inFrame, out: inFrame + duration,
        border: layer.border == null ? null : color(layer.border, field + '.border') };
    }
  }
}

function normalizeAuthorClip(value) {
  const width = frames(value.width, 'width', 1, 16384), height = frames(value.height, 'height', 1, 16384);
  let total = 0;
  const shots = list(value.shots, 'shots', 1).map((shot, i) => {
    const field = 'shots[' + i + ']';
    const duration = frames(shot?.frames, field + '.frames', 2, Number.MAX_SAFE_INTEGER - total);
    total += duration;
    const transition = shot.transition;
    const camera = shot.camera;
    const zoom = shot.sceneZoom;
    const zoomStart = zoom == null ? 0 : frames(zoom.start, field + '.sceneZoom.start', 0, duration - 2);
    return {
      frames: duration, src: string(shot.src, field + '.src', false),
      camera: camera == null ? null : {
        from: rectangle(camera?.from, field + '.camera.from', true),
        to: rectangle(camera.to ?? camera.from, field + '.camera.to', true),
        ease: choice(camera.ease ?? 'linear', field + '.camera.ease', EASINGS),
        ...(camera.travel == null ? {} : { travel: bounded(camera.travel, field + '.camera.travel', { min: .1, max: 1 }) })
      },
      ...(zoom == null ? {} : { sceneZoom: {
        start: zoomStart,
        end: frames(zoom.end, field + '.sceneZoom.end', zoomStart + 1, duration - 1),
        scale: bounded(zoom.scale, field + '.sceneZoom.scale', { min: 1, max: 4 }),
        x: bounded(zoom.x, field + '.sceneZoom.x', { min: 0, max: 1 }),
        y: bounded(zoom.y, field + '.sceneZoom.y', { min: 0, max: 1 })
      } }),
      ...(['blur', 'softWindow', 'pinkMat', 'softFocus'].includes(shot.fill) ? { fill: shot.fill } : {}),
      transition: transition == null ? null : {
        type: choice(transition?.type, field + '.transition.type', ['whiteFlash', 'lightDissolve', 'weights']),
        frames: frames(transition.frames, field + '.transition.frames', 1, duration),
        color: color(transition.color ?? '#fff', field + '.transition.color'),
        ...(transition.profile == null ? {} : { profile: choice(transition.profile, field + '.transition.profile', ['s3']) }),
        ...(transition.type !== 'weights' ? {} : { weights: list(transition.weights, field + '.transition.weights', 1, 300)
          .map((row, i) => list(row, field + '.transition.weights[' + i + ']', 5, 5)
            .map((n, j) => bounded(n, field + '.transition.weights[' + i + '][' + j + ']',
              j < 2 ? { min: 0, max: 1 } : { min: -1, max: 1 }))) })
      }
    };
  });
  const music = normalizeTrack(value.music, 'music', total);
  const mix = list(value.mix ?? [], 'mix', 0, 8).map((track, i) => {
    const item = normalizeTrack(track, 'mix[' + i + ']', total);
    if (item.kind === 'none' || item.src.startsWith('composer:')) invalid('mix[' + i + '].src');
    return item;
  });
  return { v: 2, title: string(value.title ?? DEFAULT_CLIP_TITLE, 'title'), width, height, shots,
    layers: list(value.layers ?? [], 'layers').map((layer, i) => normalizeLayer(layer, i, total)), music,
    ...(mix.length ? { mix } : {}) };
}

function normalizeTrack(raw, field, total) {
  if (raw == null || raw.kind === 'none') return { kind: 'none' };
  const start = frames(raw.start ?? 0, field + '.start', 0, total - 1);
  const end = frames(raw.end ?? total, field + '.end', start + 1, total);
  const from = frames(raw.from ?? 0, field + '.from', 0, Number.MAX_SAFE_INTEGER - (end - start));
  const track = { kind: 'file', src: string(raw.src, field + '.src', false), start, end, from,
    fadeIn: frames(raw.fadeIn ?? 0, field + '.fadeIn', 0, end - start),
    fadeOut: frames(raw.fadeOut ?? 0, field + '.fadeOut', 0, end - start) };
  if (track.fadeIn + track.fadeOut > end - start) invalid(field + '.fadeIn / fadeOut');
  if (raw.fadeInMs != null) track.fadeInMs = frames(raw.fadeInMs, field + '.fadeInMs', 0,
    Math.floor((end - start - track.fadeOut) * 1000 / CLIP_FPS));
  if (raw.curve != null) track.curve = choice(raw.curve, field + '.curve', ['linear', 'quadratic']);
  if (raw.rate != null) track.rate = bounded(raw.rate, field + '.rate', { min: .5, max: 2 });
  if (raw.gain != null) track.gain = bounded(raw.gain, field + '.gain', alpha);
  if (raw.duck != null) track.duck = bounded(raw.duck, field + '.duck', alpha);
  return track;
}
