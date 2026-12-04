import { CLIP_FPS, CLIP_SLOTS, DEFAULT_CLIP_TITLE, normalize } from './clip_format.mjs';
import { createClipPlayer } from './clip_player.mjs';
import { bindEndCardPreference } from './clip_export_options.mjs';
import { serializeSong, deserializeSong } from './composer_model.mjs';
import { CLIP_MEDIA, clipReferences, clipUnlockHint, lockedClipCG, projectClip } from './clip_assets.mjs';

const FORMAT = { mode: 'author' };
const MAX_FRAMES = 300 * CLIP_FPS;
const MAX_SHOTS = 150;
const SLOT_LIMIT = 17100;
const PACKED_SLOT = 'clip-gzip:';
const PROJECT_TEMPLATES = [
  ['宣傳片・30 秒直式', new URL('./clip_templates/promo-short30.json', import.meta.url)],
  ['宣傳片・2 分鐘橫式', new URL('./clip_templates/promo-trailer.json', import.meta.url)]
];
const CARDS = [
  ['notification', '手機通知'], ['nameplate', '角色名牌'], ['pill', '伸手短句'], ['heartGlow', '愛心柔光'],
  ['particles', '光點'], ['text', '短句紙卡'], ['title', '大片名'],
  ['dialogue', '台詞紙卡'], ['progress', '進度卡'], ['proposal', '企劃書'],
  ['challenge', '創作者挑戰'], ['polaroid', '拍立得'], ['split', '三欄畫面'],
  ['choices', '遊戲選項'], ['affection', '遊戲好感愛心']
];
const ROLES = [['chen', '晨'], ['ming', '明'], ['shi', '詩'], ['tea', '茶語']];
const TITLE = '我和三個 AI 的試戀期，倒數 30 天？！';
const KEY = /^([\w-]+):([\w.:-]{1,128})$/;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const sum = shots => shots.reduce((total, shot) => total + shot.frames, 0);
const blank = () => ({ v: 2, title: DEFAULT_CLIP_TITLE, width: 1920, height: 1080,
  shots: [], layers: [], music: { kind: 'none' } });
const assetKey = ({ kind, id }) => kind + ':' + id;
const frameTime = frame => Math.floor(frame / 1800) + ':' + String(Math.floor(frame / 30) % 60).padStart(2, '0')
  + ':' + String(frame % 30).padStart(2, '0');

async function packSlot(value) {
  const raw = JSON.stringify(value);
  if (raw.length <= SLOT_LIMIT || typeof CompressionStream !== 'function') return raw;
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return PACKED_SLOT + btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

async function unpackSlot(raw) {
  if (typeof raw !== 'string' || !raw.startsWith(PACKED_SLOT)) return JSON.parse(raw);
  const bytes = Uint8Array.from(atob(raw.slice(PACKED_SLOT.length)), char => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action) {
  const node = element('button', text, 'ce-button');
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function iconButton(symbol, label, action) {
  const node = button(symbol, action);
  node.classList.add('ce-v2-icon');
  node.title = label;
  node.setAttribute('aria-label', label);
  return node;
}

function field(label, node) {
  const wrapper = element('label', label);
  node.setAttribute('aria-label', label);
  wrapper.append(node);
  return wrapper;
}

function number(label, value, min, max, onChange, step = 1) {
  const input = element('input');
  Object.assign(input, { type: 'number', value, min, max, step });
  input.addEventListener('change', () => {
    const n = input.valueAsNumber;
    input.value = Number.isFinite(n) ? clamp(step === 1 ? Math.round(n) : n, min, max) : value;
    if (Number(input.value) !== value) onChange(Number(input.value));
  });
  return field(label, input);
}

function options(label, choices, value, onChange) {
  const select = element('select');
  for (const [key, title] of choices) {
    const item = element('option', title);
    item.value = key;
    select.append(item);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return field(label, select);
}

function string(label, value, maxLength, onChange) {
  const input = element('input');
  Object.assign(input, { value, maxLength });
  input.addEventListener('change', () => onChange(input.value));
  return field(label, input);
}

function fitRanges(clip, map = x => x) {
  const total = sum(clip.shots);
  clip.layers = clip.layers.filter(layer => map(layer.start) < total && map(layer.end) > map(layer.start));
  for (const layer of clip.layers) {
    layer.start = map(layer.start);
    layer.end = Math.min(total, map(layer.end));
    if (layer.type === 'video') {
      layer.end = Math.min(layer.end, layer.start + layer.out - layer.in);
      layer.out = layer.in + layer.end - layer.start;
    }
    const length = layer.end - layer.start;
    layer.reveal = Math.min(layer.reveal ?? 0, length);
    if (layer.revealDelay != null) layer.revealDelay = Math.min(layer.revealDelay, length - 1);
    for (const type of ['enter', 'exit']) {
      if (layer[type]) layer[type].frames = Math.min(layer[type].frames, length);
    }
    if (layer.keyframes) {
      layer.keyframes = layer.keyframes.filter(key => key.at < length);
      if (!layer.keyframes.length) delete layer.keyframes;
    }
    if (layer.rows) layer.rows.forEach(row => { row.delay = Math.min(row.delay, length - 1); });
    if (layer.panels) layer.panels.forEach(panel => {
      panel.delay = Math.min(panel.delay, length - 1);
      if (panel.enter) panel.enter.frames = Math.min(panel.enter.frames, length - panel.delay);
    });
    if (layer.type === 'choices') {
      layer.stagger = Math.min(layer.stagger, length - 1);
      layer.selectAt = Math.min(layer.selectAt, length - 1);
    }
    for (const value of layer.values ?? (layer.type === 'progress' && layer.value ? [layer.value] : [])) {
      value.delay = Math.min(value.delay, length - 1);
      value.frames = Math.min(value.frames, length - value.delay);
    }
  }
  const fitTrack = music => {
    if (music.kind === 'none') return false;
    music.start = map(music.start);
    music.end = Math.min(total, map(music.end));
    const length = music.end - music.start;
    if (length <= 0) return false;
    music.fadeIn = Math.min(music.fadeIn, length);
    music.fadeOut = Math.min(music.fadeOut, length - music.fadeIn);
    if (music.fadeInMs != null) music.fadeInMs = Math.min(music.fadeInMs, Math.floor((length - music.fadeOut) * 1000 / CLIP_FPS));
    return true;
  };
  if (!fitTrack(clip.music)) {
    clip.music = { kind: 'none' };
    delete clip.composer;
  }
  if (clip.mix) clip.mix = clip.mix.filter(fitTrack);
}

function convertLegacy(value, composerSlots) {
  const draft = blank();
  draft.title = value.title;
  draft.shots = value.slides.map((slide, index) => {
    const frames = Math.round(slide.dur * CLIP_FPS);
    const full = { x: 0, y: 0, w: 1, h: 1 };
    const small = { x: .06, y: .06, w: .88, h: .88 };
    const left = { ...small, x: 0 }, right = { ...small, x: .12 };
    const cameras = { in: [full, small], out: [small, full], left: [right, left], right: [left, right] };
    const boxes = cameras[slide.cam];
    return { src: assetKey(slide.src), frames,
      camera: boxes ? { from: boxes[0], to: boxes[1], ease: 'linear' } : null,
      transition: index && slide.trans !== 'none' ? { type: 'lightDissolve', frames: Math.min(frames, 12), color: '#fff' } : null };
  });
  draft.layers = value.captions.map(caption => makeCaption(Math.round(caption.start * CLIP_FPS),
    Math.round(caption.end * CLIP_FPS), caption.text, caption.pos));
  const music = value.music;
  if (draft.shots.length && music.kind !== 'none') {
    const start = Math.round(music.start * CLIP_FPS);
    const end = music.end == null ? sum(draft.shots) : Math.round(music.end * CLIP_FPS);
    const fade = Math.min(60, Math.floor((end - start) / 2));
    draft.music = { kind: 'file', src: music.kind + ':' + (music.id ?? music.slot), start, end,
      from: Math.round(music.from * CLIP_FPS), fadeIn: music.fadeIn ? fade : 0, fadeOut: music.fadeOut ? fade : 0 };
    const song = composerSlots.find(item => item.slot === music.slot)?.song;
    if (song) draft.composer = serializeSong(song);
  }
  return draft;
}

function makeCaption(start, end, text = '', position = 'bottom') {
  const y = { top: .07, middle: .44, bottom: .8 }[position];
  return { type: 'text', start, end, text, rect: { x: .1, y, w: .8, h: .12 } };
}

export function mountClipEditorV2(host, { storage, collections, songs, albumTracks, composerSlots,
  remoteSource, keepWorks, shareClip, embedded, videoAssets = [], extraImages = [], extraAudio = [],
  canSeeCG = () => true, promoSource = () => '', onSound, openLegacy }) {
  collections = [...collections, ['宣傳素材', extraImages]];
  const assets = new Map(collections.flatMap(([, items]) => items.map(item => [assetKey(item.ref), item])));
  const videos = new Map(videoAssets.map(item => [item.key, item]));
  const tracks = new Map([
    ...songs.map(item => ['work:' + item.id, item]),
    ...extraAudio.map(item => [item.key, item]),
    ...albumTracks.map(item => ['album:' + item.id, item]),
    ...composerSlots.filter(item => item.song).map(item => ['composer:' + item.slot, item])
  ]);
  const visual = key => {
    const match = KEY.exec(key);
    const media = CLIP_MEDIA[key];
    return assets.get(key)?.url || videos.get(key)?.url || (media && media.kind !== 'audio' && promoSource(key)) ||
      (match?.[1] === 'work' && remoteSource('image', match[2])) || '';
  };
  const audio = key => {
    if (key.startsWith('composer:')) return draft.composer ? deserializeSong(draft.composer) : undefined;
    return tracks.get(key)?.url || (key.startsWith('work:') && remoteSource('song', key.slice(5))) || undefined;
  };

  let draft = blank(), baseline = JSON.stringify(draft), selection = null, frame = 0;
  let projection;
  let category = 0, slot = null, shareId, editingBox = 'from', disposed = false, busy = false;
  const past = [], future = [];
  const root = element('div', '', 'ce-v2');
  const actions = element('div', '', 'ce-v2-actions');
  const body = element('div', '', 'ce-v2-body');
  const library = element('section', '', 'ce-v2-library');
  const preview = element('section', '', 'ce-v2-preview');
  const inspector = element('section', '', 'ce-v2-inspector');
  const timeline = element('section', '', 'ce-v2-timeline');
  const status = element('p', '', 'ce-v2-status');
  status.setAttribute('role', 'status');
  const stage = element('div', '', 'ce-v2-stage');
  const canvas = element('canvas');
  const picture = element('div', '', 'ce-v2-picture');
  const safeBox = element('div', '', 'ce-v2-safe');
  const safeToggle = element('input');
  safeToggle.type = 'checkbox';
  safeToggle.addEventListener('change', () => { safeBox.hidden = !safeToggle.checked; });
  safeBox.hidden = true;
  picture.append(canvas, safeBox);
  const transport = element('div', '', 'ce-v2-transport');
  const ruler = element('input', '', 'ce-scrub');
  Object.assign(ruler, { type: 'range', min: 0, max: 0, step: 1, value: 0 });
  ruler.setAttribute('aria-label', '播放頭');
  ruler.addEventListener('input', () => { player.pause(); seek(ruler.valueAsNumber); });
  const position = element('output');
  const play = iconButton('▶', '播放', () => {
    if (player.playing) player.pause();
    else {
      if (frame >= sum(draft.shots) - 1) seek(0);
      void player.play().catch(error => { status.textContent = error.message; });
    }
  });
  play.classList.add('ce-v2-primary');
  const frameInput = element('input');
  Object.assign(frameInput, { type: 'number', min: 0, max: 0, step: 1, value: 0 });
  frameInput.addEventListener('change', () => {
    if (Number.isFinite(frameInput.valueAsNumber)) stepTo(Math.round(frameInput.valueAsNumber));
    else frameInput.value = frame;
  });
  const previous = iconButton('▏◀', '前一格', () => step(-1));
  const next = iconButton('▶▏', '後一格', () => step(1));
  const contrast = button('檢查對比', () => void inspectContrast());
  transport.append(previous, play, next, position, menu('顯示', field('跳到格號', frameInput),
    field('安全區', safeToggle), contrast));
  stage.append(picture);
  preview.append(stage, transport);
  body.append(library, preview, inspector);
  const nav = element('nav', '', 'ce-v2-nav');
  nav.setAttribute('aria-label', '剪輯面板');
  for (const [key, title] of [['library', '素材庫'], ['preview', '預覽'], ['inspector', '屬性']]) {
    const tab = button(title, () => showPane(key));
    tab.dataset.pane = key;
    nav.append(tab);
  }
  showPane('preview');
  const dialog = element('dialog', '', 'ce-dialog');
  const exportEndCard = element('input');
  exportEndCard.type = 'checkbox';
  bindEndCardPreference(exportEndCard);
  dialog.setAttribute('aria-label', '剪輯台');
  root.append(actions, nav, body, timeline, status, dialog);
  host.append(root);

  const player = createClipPlayer({ canvas, mode: 'author', width: 640, resolveAsset: visual,
    fontUrl: new URL('./fonts/iansui-studio.woff2', import.meta.url).href });
  player.events.addEventListener('timeupdate', ({ detail }) => trackPlayhead(Math.floor(detail * CLIP_FPS + 1e-5)));
  player.events.addEventListener('playstate', ({ detail }) => {
    play.textContent = detail ? 'Ⅱ' : '▶';
    play.title = detail ? '暫停' : '播放';
    play.setAttribute('aria-label', play.title);
    onSound?.(detail && draft.music.kind !== 'none');
  });
  player.events.addEventListener('error', ({ detail }) => { status.textContent = detail; });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (dialog.open || root.querySelector(':popover-open'))) {
      event.stopPropagation();
      return;
    }
    if (event.target.matches('input, select, textarea') || dialog.open) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });

  function showPane(key) {
    root.dataset.pane = key;
    for (const tab of nav.children) tab.setAttribute('aria-pressed', tab.dataset.pane === key);
  }

  function menu(label, ...items) {
    const popover = element('div', '', 'ce-v2-menu');
    popover.popover = 'auto';
    popover.append(...items);
    const toggle = element('button', label, 'ce-button');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', label);
    toggle.popoverTargetElement = popover;
    popover.addEventListener('toggle', ({ newState }) => {
      if (newState === 'open') {
        const rect = toggle.getBoundingClientRect();
        const width = popover.offsetWidth, height = popover.offsetHeight;
        popover.style.insetInlineStart = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px';
        popover.style.insetBlockStart = (rect.bottom + height + 12 <= window.innerHeight
          ? rect.bottom + 4 : Math.max(8, rect.top - height - 4)) + 'px';
      }
    });
    popover.addEventListener('click', event => {
      if (event.target.closest('button') && popover.matches(':popover-open')) popover.hidePopover();
    });
    const wrapper = element('div', '', 'ce-v2-menu-control');
    wrapper.append(toggle, popover);
    return wrapper;
  }

  async function inspectContrast() {
    player.pause();
    const index = frame;
    try {
      const result = await player.inspectAt(index);
      if (disposed || frame !== index) return;
      const list = element('ul', '', 'ce-v2-contrast');
      for (const row of result) {
        const score = row.contrast == null ? '無法量測' : row.contrast.toFixed(2) + ':1';
        const safety = row.safe ? '' : '，超出安全區';
        list.append(element('li', row.text + '　' + score + '（至少 ' + row.required + ':1' + safety + '）'));
      }
      showDialog('第 ' + index + ' 格文字對比', result.length ? list : element('p', '這一格沒有可量測的文字。'));
    } catch (error) { status.textContent = error.message; }
  }

  function trackPlayhead(next) {
    const total = sum(draft.shots);
    frame = clamp(next, 0, Math.max(total - 1, 0));
    ruler.value = frame;
    frameInput.value = frame;
    timeline.style.setProperty('--ce-v2-playhead', frame * scale + 'px');
    position.textContent = frameTime(frame) + ' / ' + frameTime(total);
    position.title = frame + ' 格（共 ' + total + ' 格）';
    ruler.setAttribute('aria-valuetext', frameTime(frame) + '，第 ' + frame + ' 格');
  }
  function seek(next) {
    trackPlayhead(next);
    if (draft.shots.length) void player.seek(frame / CLIP_FPS).catch(() => {});
  }
  function step(delta) {
    player.pause();
    seek(frame + delta);
  }
  function showDialog(title, ...nodes) {
    for (const popover of root.querySelectorAll(':popover-open')) popover.hidePopover();
    dialog.setAttribute('aria-label', title);
    dialog.replaceChildren(element('h3', title), ...nodes, button('關閉', () => dialog.close()));
    if (!dialog.open) dialog.showModal();
  }
  function confirm(title, action) {
    showDialog(title, button('確認', () => { dialog.close(); action(); }));
  }
  function openNewWork() {
    if (busy) return;
    const create = source => {
      const reset = () => {
        draft = source ? canonical(structuredClone(source)) : blank();
        baseline = source ? '' : JSON.stringify(draft);
        frame = 0;
        showPane('preview');
        timeline.querySelector('.ce-v2-scroll')?.scrollTo(0, 0);
        slot = null;
        shareId = undefined;
        selection = null;
        past.length = future.length = 0;
        dialog.close();
        status.textContent = '';
        render();
      };
      if (JSON.stringify(draft) === baseline) reset();
      else confirm('捨棄未存的修改？', reset);
    };
    player.pause();
    const cards = element('div', '', 'ce-v2-template-grid');
    function templateCard(title, description, aspect, action) {
      const pick = button('', action);
      pick.setAttribute('aria-label', title + '　' + description);
      const thumbnail = element('span', '＋', 'ce-v2-template-thumb');
      thumbnail.dataset.aspect = aspect;
      thumbnail.setAttribute('aria-hidden', 'true');
      const count = element('span', description, 'ce-v2-template-count');
      pick.append(thumbnail, element('strong', title), count);
      return { pick, thumbnail, count };
    }
    cards.append(templateCard('空白', '從空白時間軸開始', 'wide', () => create()).pick);
    PROJECT_TEMPLATES.forEach(([title, url], index) => {
      let source;
      const { pick, thumbnail, count } = templateCard(title, '載入中…', index ? 'wide' : 'portrait', () => create(source));
      cards.append(pick);
      pick.disabled = true;
      void fetch(url, { signal: AbortSignal.timeout(10000) }).then(async response => {
        if (!response.ok) throw new Error(String(response.status));
        source = normalize(await response.json(), FORMAT);
        const { locks } = projectClip(source, canSeeCG);
        const lock = locks[0];
        const src = lock ? '' : visual(source.shots[0].src);
        thumbnail.replaceChildren();
        if (src) {
          const image = element('img');
          Object.assign(image, { src, alt: '' });
          thumbnail.append(image);
        } else if (lock) {
          thumbnail.dataset.locked = '';
          thumbnail.append(element('span', clipUnlockHint(lock)));
        }
        count.textContent = '已解鎖 ' + locks.filter(id => !id).length + '／' + locks.length + ' 鏡';
        pick.setAttribute('aria-label', title + '　' + count.textContent);
        pick.disabled = false;
      }).catch(() => {
        count.textContent = '暫時無法載入';
        pick.setAttribute('aria-label', title + '　' + count.textContent);
      });
    });
    showDialog('新作品', cards);
  }
  function canonical(value) {
    if (!value.shots.length) return { ...blank(), title: value.title, width: value.width, height: value.height };
    const clip = normalize(value, FORMAT);
    if (clip.music.src?.startsWith('composer:') && value.composer) clip.composer = value.composer;
    return clip;
  }
  function change(edit, next = selection) {
    const copy = structuredClone(draft);
    edit(copy);
    try {
      const result = canonical(copy);
      if (JSON.stringify(result) === JSON.stringify(draft)) return;
      past.push({ draft, selection });
      if (past.length > 50) past.shift();
      future.length = 0;
      draft = result;
      selection = next;
      status.textContent = '';
      render();
    } catch (error) { status.textContent = error.message; }
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push({ draft, selection });
    ({ draft, selection } = from.pop());
    render();
  }
  function choose(kind, index) {
    selection = { kind, index };
    showPane('inspector');
    inspector.scrollTop = 0;
    renderInspector();
    renderTimeline();
  }
  function addShot(src) {
    const total = sum(draft.shots);
    if (draft.shots.length >= MAX_SHOTS || MAX_FRAMES - total < 2) {
      status.textContent = '時間軸已滿（150 鏡、5 分鐘）。';
      return;
    }
    const index = draft.shots.length;
    frame = total;
    change(clip => {
      clip.shots.push({ src, frames: Math.min(90, MAX_FRAMES - total) });
    }, { kind: 'shot', index });
  }
  function resizeShot(index, duration) {
    const { frames } = draft.shots[index];
    const start = sum(draft.shots.slice(0, index));
    if (frames === duration) return;
    change(clip => {
      const shot = clip.shots[index];
      if (!duration) clip.shots.splice(index, 1);
      else {
        shot.frames = duration;
        if (shot.transition) shot.transition.frames = Math.min(shot.transition.frames, duration);
        if (shot.sceneZoom) {
          shot.sceneZoom.start = Math.min(shot.sceneZoom.start, duration - 2);
          shot.sceneZoom.end = Math.min(shot.sceneZoom.end, duration - 1);
        }
      }
      const oldEnd = start + frames;
      fitRanges(clip, value => value <= start ? value : value >= oldEnd ? value + duration - frames : Math.min(start + duration, value));
    }, duration ? selection : null);
  }
  function moveShot(from, to) {
    if (from === to || to < 0 || to >= draft.shots.length) return;
    change(clip => {
      const [shot] = clip.shots.splice(from, 1);
      clip.shots.splice(to, 0, shot);
    }, { kind: 'shot', index: to });
  }
  async function openSlots(writing) {
    if (busy) return;
    busy = true;
    try {
      const slots = await Promise.all(CLIP_SLOTS.map(async index => {
        const raw = await storage.get('studioClip' + index);
        let value;
        try { value = await unpackSlot(raw); } catch {}
        return { index, raw, value };
      }));
      if (disposed) return;
      const rows = slots.map(({ index, raw, value }) => {
        const title = value?.title || (raw ? '無法讀取' : '空白');
        const row = button('第 ' + index + ' 格　' + title + (value?.v === 1 ? '（V1）' : ''), () => {
          if (writing) {
            if (raw) confirm('覆寫第 ' + index + ' 格？', () => { void save(index); });
            else { dialog.close(); void save(index); }
            return;
          }
          const load = () => {
            try {
              const source = value.v === 1 ? convertLegacy(normalize(value), composerSlots) : value;
              draft = canonical(source);
              baseline = value.v === 1 ? '' : JSON.stringify(draft);
              slot = value.v === 1 ? null : index;
              shareId = value.v === 2 && /^[A-Za-z0-9]{8,10}$/.test(value.share?.id ?? '') ? value.share.id : undefined;
              past.length = future.length = 0;
              selection = null;
              frame = 0;
              dialog.close();
              render();
              status.textContent = value.v === 1 ? '已建立 V2 副本，請另選一格存檔。' : '已讀取第 ' + index + ' 格。';
            } catch (error) { status.textContent = error.message; }
          };
          if (JSON.stringify(draft) !== baseline) confirm('捨棄未存的修改？', load);
          else load();
        });
        row.dataset.slot = index;
        row.disabled = !writing && ![1, 2].includes(value?.v);
        return row;
      });
      showDialog(writing ? '存到哪一格？' : '作品清單', ...rows);
    } catch (error) { status.textContent = '存檔清單無法讀取。' + error.message; }
    finally { busy = false; }
  }
  async function save(index) {
    if (busy) return;
    const snapshot = draft;
    const link = !slot || index === slot ? shareId : undefined;
    busy = true;
    try {
      const packed = await packSlot({ ...snapshot, ...(link ? { share: { id: link } } : {}) });
      if (packed.length > SLOT_LIMIT) {
        status.textContent = '清單超過單格容量（' + packed.length + '／' + SLOT_LIMIT + ' 字元）。';
        return;
      }
      await storage.set('studioClip' + index, packed);
      if (disposed) return;
      slot = index;
      saveButton.title = '存檔・第 ' + index + ' 格';
      shareId = link;
      baseline = JSON.stringify(snapshot);
      status.textContent = '已存到第 ' + index + ' 格。';
      if (keepWorks && !await keepWorks(index, snapshot).catch(() => false) && !disposed && draft === snapshot) {
        status.textContent += ' 素材保留未同步，可重新存檔。';
      }
    } catch (error) { status.textContent = '存檔失敗。' + error.message; }
    finally { busy = false; }
  }

  function copyField(label, value) {
    const input = element('textarea', '', 'ce-share-url');
    input.value = value;
    input.readOnly = true;
    input.rows = 3;
    input.spellcheck = false;
    input.setAttribute('aria-label', label);
    input.addEventListener('focus', () => input.select());
    const report = element('p');
    return [input, button('複製', async () => {
      try {
        await navigator.clipboard.writeText(value);
        report.textContent = '已複製。';
      } catch {
        input.focus();
        input.select();
        report.textContent = '已選取，請手動複製。';
      }
    }), report];
  }
  function openImport() {
    const input = element('textarea', '', 'ce-share-url');
    input.rows = 6;
    const result = element('p');
    showDialog('開啟剪輯清單', field('貼上 V2 剪輯清單', input), button('開啟', () => {
      try {
        const value = JSON.parse(input.value);
        if (value?.v !== 2 || !value.shots?.length || value.shots.length > MAX_SHOTS) throw new Error('請貼上 V2 剪輯清單。');
        const clip = canonical(value);
        if (sum(clip.shots) > MAX_FRAMES || ![1920, 1080].includes(clip.width) || clip.width + clip.height !== 3000) {
          throw new Error('剪輯清單超出畫布或片長限制。');
        }
        for (const [ref, kind] of clipReferences(clip)) {
          const available = kind === 'audio'
            ? tracks.has(ref) || ref.startsWith('composer:') && clip.composer || ref.startsWith('work:') && remoteSource('song', ref.slice(5))
            : kind === 'video' ? videos.has(ref) || (CLIP_MEDIA[ref]?.kind === 'video' && promoSource(ref))
              : lockedClipCG(ref) || visual(ref);
          if (!available) throw new Error('素材尚未解鎖或已無法取得：' + ref);
        }
        dialog.close();
        const load = () => {
          draft = clip;
          baseline = '';
          selection = null;
          frame = 0;
          slot = null;
          shareId = undefined;
          past.length = future.length = 0;
          render();
          status.textContent = '已開啟剪輯清單。';
        };
        if (JSON.stringify(draft) === baseline) load();
        else confirm('捨棄未存的修改？', load);
      } catch (error) { result.textContent = error.message; }
    }), result);
  }
  async function publish(updateId, endCard) {
    if (busy) return;
    player.pause();
    const snapshot = draft;
    const { composer, ...clip } = projectClip(snapshot, canSeeCG).clip;
    busy = true;
    showDialog('正在分享');
    try {
      await player.prepare();
      const result = await shareClip({ clip, composer, updateId });
      if (!/^[A-Za-z0-9]{8,10}$/.test(result.id) ||
          result.url !== 'https://yazelin.github.io/larch-chayu/clip/?id=' + result.id) {
        throw new Error('分享服務未傳回有效網址。');
      }
      if (disposed) return;
      shareId = result.id;
      if (slot) {
        try {
          const packed = await packSlot({ ...snapshot, share: { id: shareId } });
          if (packed.length <= SLOT_LIMIT) {
            await storage.set('studioClip' + slot, packed);
            baseline = JSON.stringify(snapshot);
          } else status.textContent = '連結已建立，請再存檔。';
        } catch { status.textContent = '連結已建立，請再存檔。'; }
      }
      const url = endCard == null ? result.url : result.url + '#endCard=' + Number(endCard);
      const nodes = copyField('分享網址', url);
      if (!embedded) {
        const link = element('a', '打開播放頁', 'ce-button');
        Object.assign(link, { href: url, target: '_blank', rel: 'noopener noreferrer' });
        nodes.push(link);
      }
      if (!disposed) showDialog('分享成功', ...nodes);
    } catch (error) {
      if (!disposed) showDialog('分享未完成', element('p', error.message));
    } finally { busy = false; }
  }
  function openShare(endCard) {
    if (shareId) showDialog('分享作品',
      button('更新原網址', () => void publish(shareId, endCard)), button('另開網址', () => void publish(undefined, endCard)));
    else showDialog('分享作品', element('p', '知道網址的人可以播放並下載影片。'),
      button('建立網址', () => void publish(undefined, endCard)));
  }
  function copyManifest() {
    showDialog('剪輯清單', ...copyField('剪輯清單', JSON.stringify(projection.clip, null, 2)));
  }
  function openExport() {
    const endCardLabel = element('label', '', 'ce-export-option');
    endCardLabel.append(exportEndCard, '片尾加上遊戲入口（2.5 秒）');
    showDialog('匯出影片', element('p', '從分享播放頁下載 WebM，或複製清單逐格輸出 MP4。'),
      endCardLabel,
      button('前往分享下載', () => openShare(exportEndCard.checked)), button('複製剪輯清單', copyManifest));
  }
  function addCard(type) {
    const index = draft.layers.length;
    const start = frame, end = Math.min(sum(draft.shots), start + 90);
    const entry = { frames: Math.min(8, end - start), y: .012 };
    const layer = { type, start, end, z: type === 'particles' ? -1 : 2 };
    if (['notification', 'nameplate', 'text', 'title'].includes(type)) layer.style = 's3';
    if (type === 'notification') Object.assign(layer, { text: '試用 30 天', label: '通知', heading: '試戀期', enter: entry });
    if (type === 'nameplate') layer.role = 'chen';
    if (type === 'pill') Object.assign(layer, { role: 'chen', text: '晨，伸出了手', enter: entry });
    if (type === 'text') Object.assign(layer, { text: '新短句', enter: entry });
    if (type === 'title') Object.assign(layer, { text: TITLE, link: 'larch' });
    if (type === 'particles') Object.assign(layer, { count: 12, glyph: 'heart', avoid: [] });
    const src = draft.shots.find((shot, i) => frame < sum(draft.shots.slice(0, i + 1)))?.src;
    if (type === 'polaroid') Object.assign(layer, { src, style: 'trailer', text: '照片說明', rotate: -5 });
    if (type === 'split') Object.assign(layer, { panels: Array.from({ length: 3 }, () => ({ src })), direction: 'columns' });
    if (type === 'dialogue') Object.assign(layer, { text: '新台詞', role: 'tea', speaker: '茶語', style: 'trailer', next: true });
    if (type === 'progress') Object.assign(layer, { text: '載入中', style: 'trailer',
      value: { from: 0, to: 100, frames: end - start } });
    if (type === 'proposal') Object.assign(layer, { heading: '企劃書', rows: [{ text: '遊戲構想' }, { text: '角色與世界' }, { text: '預計完成時間' }] });
    if (type === 'challenge') Object.assign(layer, { heading: '創作者挑戰', rows: [
      { text: '挑戰內容' }, { text: '主題' }, { text: '期限' }] });
    if (type === 'choices') Object.assign(layer, { style: 's3', options: ['第一個選項', '第二個選項', '第三個選項'] });
    if (type === 'affection') Object.assign(layer, { style: 's3', values: [4, 4, 4], increment: true });
    change(clip => clip.layers.push(layer), { kind: 'layer', index });
  }
  function addVideo(asset) {
    const end = Math.min(sum(draft.shots), frame + asset.frames);
    change(clip => {
      clip.layers.push({ type: 'video', src: asset.key, start: frame, end, in: 0, out: end - frame, style: 's3' });
    }, { kind: 'layer', index: draft.layers.length });
  }

  function renderLibrary() {
    const oldTabs = library.querySelector('.ce-v2-library-tabs');
    const tabs = element('div', '', 'ce-v2-library-tabs');
    tabs.setAttribute('aria-label', '素材分類');
    const sources = [...collections, ['配樂', []], ['影片', []], ['樣板', []]];
    sources.forEach(([label], index) => {
      const tab = button(label, () => { category = index; renderLibrary(); });
      tab.setAttribute('aria-pressed', index === category);
      tabs.append(tab);
    });
    const list = element('div', '', 'ce-v2-assets');
    if (category === collections.length) {
      for (const [key, track] of tracks) {
        const pick = button(track.title, () => setMusic(key));
        pick.disabled = !draft.shots.length;
        const group = element('div');
        group.append(pick);
        if (!key.startsWith('composer:')) {
          const overlay = button('疊加配樂', () => {
            change(clip => {
              clip.mix ??= [];
              clip.mix.push({ kind: 'file', src: key, start: frame, end: sum(clip.shots), from: 0, fadeIn: 0, fadeOut: 0 });
            }, { kind: 'mix', index: draft.mix?.length ?? 0 });
          });
          overlay.setAttribute('aria-label', '疊加 ' + track.title);
          overlay.disabled = !draft.shots.length || (draft.mix?.length ?? 0) >= 8;
          group.append(overlay);
        }
        list.append(group);
      }
    } else if (category === collections.length + 1) {
      for (const asset of videos.values()) {
        const pick = button(asset.title, () => addVideo(asset));
        pick.disabled = !draft.shots.length;
        list.append(pick);
      }
    } else if (category === collections.length + 2) {
      for (const [type, title] of CARDS) {
        const pick = button(title, () => addCard(type));
        pick.disabled = !draft.shots.length;
        list.append(pick);
      }
    } else {
      for (const item of sources[category][1]) {
        const key = assetKey(item.ref);
        const pick = button(item.title, () => addShot(key));
        const image = element('img');
        Object.assign(image, { src: item.url, loading: 'lazy', alt: '' });
        pick.prepend(image);
        pick.classList.add('ce-v2-asset');
        pick.title = item.title;
        const cell = element('div', '', 'ce-v2-image-card');
        const overlay = iconButton('＋', '疊加 ' + item.title, () => change(clip => {
          clip.layers.push({ type: 'image', src: key, start: frame,
            end: Math.min(frame + 90, sum(clip.shots)), fit: 'contain', z: 2 });
        }, { kind: 'layer', index: draft.layers.length }));
        overlay.disabled = !draft.shots.length;
        overlay.classList.add('ce-v2-add-image');
        cell.append(pick, overlay);
        list.append(cell);
      }
    }
    if (!list.childElementCount) list.append(element('p', '這裡還沒有素材。'));
    const restoreTabFocus = oldTabs?.contains(document.activeElement);
    const oldList = library.querySelector('.ce-v2-assets');
    const listScroll = Number(oldList?.dataset.category) === category ? oldList.scrollTop : 0;
    list.dataset.category = category;
    library.replaceChildren(element('h3', '素材庫'), tabs, list);
    list.scrollTop = listScroll;
    if (restoreTabFocus) tabs.children[category].focus();
  }
  function setMusic(key) {
    const item = tracks.get(key);
    change(clip => {
      clip.music = { kind: 'file', src: key, start: 0, end: sum(clip.shots), from: 0, fadeIn: 0, fadeOut: 0 };
      if (item.song) clip.composer = serializeSong(item.song);
      else delete clip.composer;
    }, { kind: 'music' });
  }

  function currentBox(image, camera, width, height) {
    const aspect = width / height / (image.naturalWidth / image.naturalHeight);
    if (camera) return camera;
    const w = Math.min(1, aspect), h = Math.min(1, 1 / aspect);
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  }
  function cameraPanel(shot, index) {
    const panel = element('div', '', 'ce-v2-camera');
    const photo = element('img');
    photo.alt = '';
    const surface = element('div', '', 'ce-v2-crop');
    const boxes = ['from', 'to'].map((key, i) => {
      const box = element('div', '', 'ce-v2-box');
      const handle = element('span', i ? '尾' : '首');
      box.append(handle);
      box.dataset.box = key;
      surface.append(box);
      return box;
    });
    surface.prepend(photo);
    const controls = element('div');
    const camera = shot.camera;
    const boxPicker = options('選擇框', [['from', '開頭框'], ['to', '結尾框']], editingBox, key => {
      editingBox = key;
      refresh();
    });
    const get = key => currentBox(photo, camera?.[key], draft.width, draft.height);
    function update(key, rect) {
      change(clip => {
        const cam = clip.shots[index].camera ?? { from: get('from'), to: get('to'), ease: 'linear' };
        cam[key] = rect;
        clip.shots[index].camera = cam;
      });
    }
    function paint(box, rect) {
      Object.assign(box.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%',
        width: rect.w * 100 + '%', height: rect.h * 100 + '%' });
      box.classList.toggle('active', editingBox === box.dataset.box);
    }
    function refresh() {
      controls.replaceChildren();
      if (!photo.naturalWidth) return;
      for (const box of boxes) paint(box, get(box.dataset.box));
      const box = get(editingBox);
      const aspect = box.w / box.h;
      controls.append(
        number('框左 %', box.x * 100, 0, (1 - box.w) * 100, x => update(editingBox, { ...box, x: x / 100 }), .01),
        number('框上 %', box.y * 100, 0, (1 - box.h) * 100, y => update(editingBox, { ...box, y: y / 100 }), .01),
        number('框寬 %', box.w * 100, .1, Math.min(1 - box.x, (1 - box.y) * aspect) * 100,
          w => update(editingBox, { ...box, w: w / 100, h: w / 100 / aspect }), .01));
    }
    for (const box of boxes) box.addEventListener('pointerdown', event => {
      if (!photo.naturalWidth || event.button !== 0) return;
      event.preventDefault();
      const key = box.dataset.box;
      editingBox = key;
      boxPicker.querySelector('select').value = key;
      refresh();
      const start = get(key), area = photo.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      const resize = event.target.matches('span');
      let next = start;
      box.setPointerCapture(event.pointerId);
      box.onpointermove = move => {
        const dx = (move.clientX - x) / area.width, dy = (move.clientY - y) / area.height;
        if (resize) {
          const scale = clamp(1 + dx / start.w, .15, Math.min((1 - start.x) / start.w, (1 - start.y) / start.h));
          next = { ...start, w: start.w * scale, h: start.h * scale };
        } else next = { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) };
        paint(box, next);
      };
      box.onpointerup = () => { box.onpointermove = null; update(key, next); };
      box.onpointercancel = () => { box.onpointermove = null; refresh(); };
    });
    photo.addEventListener('load', refresh);
    photo.src = visual(shot.src);
    panel.append(boxPicker, surface, controls,
      button('固定成目前框', () => {
        if (photo.naturalWidth) change(clip => {
          const box = get(editingBox);
          clip.shots[index].camera = { from: box, to: box, ease: 'linear' };
        });
      }),
      button('回到自動取景', () => change(clip => { clip.shots[index].camera = null; })),
      options('運鏡速度', [['linear', '等速'], ['in', '慢進'], ['out', '慢出'], ['inOut', '頭尾放慢']],
        camera?.ease ?? 'linear', ease => {
          if (photo.naturalWidth) change(clip => { clip.shots[index].camera = { ...camera, from: get('from'), to: get('to'), ease }; });
        }),
      number('運鏡曲線取用 %', (camera?.travel ?? 1) * 100, 10, 100, value => {
        if (photo.naturalWidth) change(clip => {
          clip.shots[index].camera = { from: get('from'), to: get('to'), ease: camera?.ease ?? 'linear', travel: value / 100 };
        });
      }));
    return panel;
  }

  function renderInspector() {
    const { kind, index } = selection ?? {};
    const total = sum(draft.shots);
    inspector.replaceChildren(element('h3', '片段屬性'));
    if (kind === 'shot' && draft.shots[index]) {
      const shot = draft.shots[index];
      const first = sum(draft.shots.slice(0, index));
      const lock = projection.locks[index];
      const title = lock ? clipUnlockHint(lock) : assets.get(shot.src)?.title || CLIP_MEDIA[shot.src]?.title || '素材已無法取得';
      inspector.append(element('strong', title),
        number('鏡長（格）', shot.frames, 2, MAX_FRAMES - total + shot.frames, value => resizeShot(index, value)));
      if (index > 0) {
        inspector.append(options('轉場', [['none', '直接切'], ['lightDissolve', '淡入淡出'], ['whiteFlash', '粉閃'],
          ['weights', '自訂混合曲線']],
          shot.transition?.type ?? 'none', type => change(clip => {
            clip.shots[index].transition = type === 'none' ? null : {
              type, frames: Math.min(shot.frames, type === 'whiteFlash' ? 9 : 10), color: '#ffe4ee', profile: 's3',
              ...(type === 'weights' ? { weights: [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0]] } : {})
            };
          })));
        if (shot.transition) inspector.append(number('轉場格數', shot.transition.frames, 1, shot.frames,
          value => change(clip => { clip.shots[index].transition.frames = value; })));
        if (shot.transition?.type === 'weights') {
          const values = element('textarea');
          values.rows = 5;
          values.value = shot.transition.weights.map(row => row.join(', ')).join('\n');
          inspector.append(field('逐格權重與色偏', values), element('p', '每行一格，依序為前鏡權重、後鏡權重、紅、綠、藍色偏。權重 0 到 1，色偏 −1 到 1。'),
            button('套用混合曲線', () => change(clip => {
              const weights = values.value.trim().split('\n').map(row => row.split(',').map(value => value.trim() === '' ? NaN : Number(value)));
              const transition = clip.shots[index].transition;
              transition.frames = weights.length;
              transition.weights = weights;
            })));
        }
      }
      inspector.append(options('滿版方式', [['crop', '取景框'], ['blur', '模糊延伸'], ['softWindow', '柔邊寬景'],
        ['pinkMat', '淡粉底圖'], ['softFocus', '柔焦底圖']], shot.fill ?? 'crop', value => change(clip => {
        clip.shots[index].fill = value;
      })));
      inspector.append(options('鏡頭圖片', [['', '選擇替換圖片'], ...[...assets].filter(([ref]) => ref !== shot.src)
        .map(([ref, item]) => [ref, item.title])], '', src => {
        if (src) change(clip => { clip.shots[index].src = src; });
      }));
      if (!lock && (!shot.fill || shot.fill === 'softFocus')) inspector.append(cameraPanel(shot, index));
      const zoom = shot.sceneZoom;
      const setZoom = sceneZoom => change(clip => { clip.shots[index].sceneZoom = sceneZoom; });
      if (!zoom) inspector.append(button('加畫面推近', () =>
        setZoom({ start: 0, end: shot.frames - 1, scale: 1.25, x: .5, y: .5 })));
      else inspector.append(
        number('推近起格（鏡內）', zoom.start, 0, zoom.end - 1, start => setZoom({ ...zoom, start })),
        number('推近終格（鏡內）', zoom.end, zoom.start + 1, shot.frames - 1, end => setZoom({ ...zoom, end })),
        number('推近倍率 %', zoom.scale * 100, 100, 400, scale => setZoom({ ...zoom, scale: scale / 100 }), .1),
        number('推近焦點左 %', zoom.x * 100, 0, 100, x => setZoom({ ...zoom, x: x / 100 }), .1),
        number('推近焦點上 %', zoom.y * 100, 0, 100, y => setZoom({ ...zoom, y: y / 100 }), .1),
        button('移除畫面推近', () => setZoom(null)));
      inspector.append(
        button('看開頭框', () => { editingBox = 'from'; stepTo(first); }),
        button('看結尾框', () => { editingBox = 'to'; stepTo(first + shot.frames - 1); }),
        button('移到前一鏡', () => moveShot(index, index - 1)), button('移到後一鏡', () => moveShot(index, index + 1)),
        button('移除鏡頭', () => resizeShot(index, 0)));
    } else if (kind === 'layer' && draft.layers[index]) {
      const layer = draft.layers[index];
      const set = (key, value) => change(clip => {
        clip.layers[index][key] = value;
        fitRanges(clip);
      });
      if (layer.type === 'video') {
        const asset = videos.get(layer.src);
        const length = layer.end - layer.start;
        const limit = asset?.frames ?? layer.out;
        const update = (start, sourceIn, sourceOut) => change(clip => {
          Object.assign(clip.layers[index], { start, end: start + sourceOut - sourceIn, in: sourceIn, out: sourceOut });
        });
        inspector.append(element('strong', asset?.title || '影片素材已無法取得'),
          number('片中入格', layer.start, 0, total - length, value => update(value, layer.in, layer.out)),
          number('影片入點', layer.in, Math.max(0, layer.out - (total - layer.start)), layer.out - 1,
            value => update(layer.start, value, layer.out)),
          number('影片出點', layer.out, layer.in + 1, Math.min(limit, layer.in + total - layer.start),
            value => update(layer.start, layer.in, value)),
          button('移除影片', () => change(clip => { clip.layers.splice(index, 1); }, null)));
        rectFields(inspector, layer, set, '位置', { x: .027, y: .292, w: .796, h: .238 });
        rectFields(inspector, layer, set, '來源', { x: 0, y: 0, w: 1, h: 1 }, 'crop');
        inspector.append(options('影片座標', [['screen', '固定在畫面'], ['shot', '跟隨取景框與轉場']],
          layer.anchor ?? 'screen', value => set('anchor', value)));
        return;
      }
      if (layer.style || layer.type !== 'text') {
        renderCard(layer, index, total, set);
        return;
      }
      inspector.append(string('字幕文字', layer.text, 120, value => set('text', value)),
        number('字幕入格', layer.start, 0, layer.end - 1, value => set('start', value)),
        number('字幕出格', layer.end, layer.start + 1, total, value => set('end', value)),
        options('字幕位置', [['top', '上方'], ['middle', '中央'], ['bottom', '下方']],
          layer.rect.y === .07 ? 'top' : layer.rect.y === .44 ? 'middle' : 'bottom',
          key => set('rect', makeCaption(0, 1, '', key).rect)),
        button('移除字幕', () => change(clip => { clip.layers.splice(index, 1); }, null)));
    } else if ((kind === 'music' && draft.music.kind !== 'none') || (kind === 'mix' && draft.mix?.[index])) {
      const track = kind === 'music' ? draft.music : draft.mix[index];
      const set = (key, value) => change(clip => {
        const item = kind === 'music' ? clip.music : clip.mix[index];
        item[key] = value;
        if (key === 'fadeIn') delete item.fadeInMs;
        fitRanges(clip);
      });
      inspector.append(element('strong', tracks.get(track.src)?.title || '配樂'),
        number('配樂入格', track.start, 0, track.end - 1, value => set('start', value)),
        number('配樂出格', track.end, track.start + 1, total, value => set('end', value)),
        number('原曲起格', track.from, 0, 18000, value => set('from', value)),
        number('淡入格數', track.fadeIn, 0, track.end - track.start - track.fadeOut, value => set('fadeIn', value)),
        number('淡入毫秒', track.fadeInMs ?? Math.round(track.fadeIn * 1000 / CLIP_FPS), 0,
          Math.floor((track.end - track.start - track.fadeOut) * 1000 / CLIP_FPS), value => set('fadeInMs', value)),
        number('淡出格數', track.fadeOut, 0, track.end - track.start - track.fadeIn, value => set('fadeOut', value)),
        options('淡出曲線', [['linear', '等速'], ['quadratic', '尾音慢收']], track.curve ?? 'linear', value => set('curve', value)),
        number('音量 %', (track.gain ?? 1) * 100, 0, 100, value => set('gain', value / 100), .1));
      if (!track.src.startsWith('composer:')) inspector.append(number('保音高速度 %', (track.rate ?? 1) * 100,
        50, 200, value => set('rate', value / 100), .1));
      if (kind === 'mix') inspector.append(number('壓低主配樂 %', (track.duck ?? 0) * 100, 0, 100,
        value => set('duck', value / 100), .1));
      inspector.append(button('移除配樂', () => change(clip => {
        if (kind === 'mix') clip.mix.splice(index, 1);
        else {
          clip.music = { kind: 'none' };
          delete clip.composer;
        }
      }, null)));
    } else inspector.append(element('p', '選取時間軸上的鏡頭、字幕或配樂。'));
  }
  function rectFields(parent, layer, set, label, fallback, key = 'rect') {
    const rect = layer[key] ?? fallback;
    const group = element('details');
    group.append(element('summary', label));
    const defs = [['x', '左'], ['y', '上'], ['w', '寬'], ['h', '高']];
    defs.forEach(([axis, name], i) => {
      const opposite = defs[(i + 2) % 4][0];
      group.append(number(label + name + ' %', rect[axis] * 100, i < 2 ? 0 : .1,
        (1 - rect[opposite]) * 100, value => {
          set(key, { ...rect, [axis]: value / 100 });
          const updated = inspector.querySelectorAll('details');
          updated.forEach(panel => { if (panel.textContent.startsWith(label)) panel.open = true; });
        }, .01));
    });
    group.append(button('使用樣板位置', () => set(key, null)));
    parent.append(group);
  }
  function renderCard(layer, index, total, set) {
    const title = CARDS.find(([type]) => layer.type === type)?.[1] ?? layer.type;
    inspector.append(element('strong', title),
      number('卡片入格', layer.start, 0, layer.end - 1, value => set('start', value)),
      number('卡片出格', layer.end, layer.start + 1, total, value => set('end', value)),
      number('圖層順序', layer.z, -20, 20, value => set('z', value)));
    if (['notification', 'nameplate', 'pill', 'text', 'title', 'dialogue', 'progress', 'polaroid'].includes(layer.type)) {
      inspector.append(string('卡片文字', layer.text, 120, value => set('text', value)));
    }
    if (['notification', 'nameplate', 'pill', 'text', 'title'].includes(layer.type)) {
      const stableText = element('input');
      stableText.type = 'checkbox';
      stableText.checked = layer.stableText === true;
      stableText.addEventListener('change', () => set('stableText', stableText.checked));
      inspector.append(field('字在淡入淡出時隱藏', stableText));
    }
    if (layer.type === 'text') {
      inspector.append(options('文字樣式', [['', '一般文字'], ['s3', '短句紙卡'], ['tagline', '玩法標語']],
        layer.style ?? '', value => set('style', value || undefined)));
    }
    if (layer.type === 'notification') {
      inspector.append(string('通知標題', layer.heading, 48, value => set('heading', value)),
        string('通知來源', layer.label, 48, value => set('label', value)));
    }
    if (['nameplate', 'pill', 'dialogue'].includes(layer.type)) {
      inspector.append(options('角色', ROLES.slice(0, layer.type === 'nameplate' ? 3 : 4), layer.role, value => {
        change(clip => {
          const card = clip.layers[index];
          if (card.type === 'pill' && ROLES.some(([, name]) => card.text === name + '，伸出了手')) {
            card.text = ROLES.find(([role]) => role === value)[1] + '，伸出了手';
          }
          card.role = value;
        });
      }));
    }
    const duration = layer.end - layer.start;
    const pickImage = (label, src, update) => inspector.append(options(label,
      [...assets].map(([id, asset]) => [id, asset.title]), src, update));
    const vary = (label, value, update, max) => {
      inspector.append(number(label + '起值', value.from, 0, max, from => update({ ...value, from })),
        number(label + '終值', value.to, 0, max, to => update({ ...value, to })),
        number(label + '變化起格', value.delay, 0, duration - 1, delay =>
          update({ ...value, delay, frames: Math.min(value.frames, duration - delay) })),
        number(label + '變化格數', value.frames, 1, duration - value.delay, frames => update({ ...value, frames })));
    };
    if (layer.type === 'dialogue') inspector.append(
      string('說話者', layer.speaker, 48, value => set('speaker', value)),
      number('逐字顯示格數（0 為整句）', layer.reveal, 0, duration, value => set('reveal', value)),
      number('逐字顯示延後格數', layer.revealDelay ?? 0, 0, duration - 1, value => set('revealDelay', value)));
    if (layer.type === 'progress') {
      if (layer.style === 'trailer') {
        inspector.append(string('進度卡標題', layer.heading ?? '', 60, value => set('heading', value)));
      }
      vary('進度', layer.value, value => set('value', value), layer.max);
      inspector.append(options('進度樣式', [['both', '百分比與進度條'], ['number', '大數字'], ['bar', '進度條']],
        layer.mode, value => set('mode', value)));
    }
    if (layer.type === 'proposal' || layer.type === 'challenge') {
      inspector.append(string('卡片標題', layer.heading, 60, value => set('heading', value)));
      layer.rows.forEach((row, i) => {
        const update = value => set('rows', layer.rows.map((item, at) => at === i ? { ...row, ...value } : item));
        inspector.append(string('第 ' + (i + 1) + ' 欄', row.text, 120, text => update({ text })),
          number('第 ' + (i + 1) + ' 欄延遲格數', row.delay, 0, duration - 1, delay => update({ delay })));
      });
      const add = button('新增欄', () => set('rows', [...layer.rows, { text: '', delay: 0 }]));
      add.disabled = layer.rows.length >= 8;
      const remove = button('移除最後一欄', () => set('rows', layer.rows.slice(0, -1)));
      remove.disabled = !layer.rows.length;
      inspector.append(add, remove);
    }
    if (layer.type === 'polaroid' || layer.type === 'image') {
      pickImage('圖片素材', layer.src, src => set('src', src));
      rectFields(inspector, layer, set, '來源', { x: 0, y: 0, w: 1, h: 1 }, 'crop');
      inspector.append(number('旋轉角度', layer.rotate, -180, 180, value => set('rotate', value)));
      if (layer.type === 'image') {
        inspector.append(options('相框', [['none', '無'], ['s3', '白框與柔光']], layer.style ?? 'none',
          value => set('style', value === 'none' ? null : value)));
      }
    }
    if (layer.type === 'split') {
      inspector.append(options('排列方向', [['columns', '橫排三欄'], ['rows', '直排三列'], ['auto', '依畫布']],
        layer.direction, value => set('direction', value)));
      layer.panels.forEach((panel, i) => {
        const update = value => set('panels', layer.panels.map((item, at) => at === i ? { ...panel, ...value } : item));
        pickImage('第 ' + (i + 1) + ' 格圖片', panel.src, src => update({ src }));
        inspector.append(number('第 ' + (i + 1) + ' 格延遲', panel.delay, 0, duration - 1, delay => update({ delay })));
        rectFields(inspector, panel, (_, crop) => update({ crop }), '第 ' + (i + 1) + ' 格取景',
          { x: 0, y: 0, w: 1, h: 1 }, 'crop');
      });
    }
    if (layer.type === 'choices') {
      layer.options.forEach((text, i) => inspector.append(string('選項 ' + (i + 1), text, 120, value => {
        if (value.trim()) set('options', layer.options.map((option, at) => i === at ? value : option));
      })));
      inspector.append(options('選中的項目', [['-1', '無'], ...layer.options.map((text, i) => [String(i), text])],
        String(layer.selected), value => set('selected', Number(value))),
      number('選項間隔格數', layer.stagger, 0, duration - 1, value => set('stagger', value)),
      number('選中時刻（鏡內格）', layer.selectAt, 0, duration - 1, value => set('selectAt', value)));
    }
    if (layer.type === 'affection') {
      layer.values.forEach((value, i) => vary(ROLES[i][1], value,
        next => set('values', layer.values.map((item, at) => i === at ? next : item)), 100));
    }
    if (['nameplate', 'title'].includes(layer.type)) {
      inspector.append(string('副標', layer.subtitle, 90, value => set('subtitle', value)));
    }
    if (layer.type === 'title') {
      const logos = [...assets].filter(([ref]) => /^promo:(short|wide)-logo\.v1$/.test(ref));
      inspector.append(string('按鈕文字', layer.cta, 48, value => set('cta', value)),
        options('字標素材', [['', '使用卡片文字'], ...logos.map(([ref, item]) => [ref, item.title])],
          layer.src ?? '', value => set('src', value)));
    }
    if (layer.type === 'particles') {
      inspector.append(options('光點樣式', [['', '一般光點'], ['s3', '紙卡柔光']],
        layer.style ?? '', value => set('style', value || undefined)));
      if (layer.style !== 's3') {
        inspector.append(options('光點種類', [['heart', '愛心'], ['star', '星點'], ['note', '音符']],
          layer.glyph, value => set('glyph', value)));
      }
      inspector.append(number('光點數', layer.count, 1, 50, value => set('count', value)));
      const avoid = layer.avoid ?? [];
      const add = button('加留空區域', () => set('avoid', [...avoid, { x: .3, y: .23, w: .4, h: .25 }]));
      add.disabled = avoid.length >= 12;
      inspector.append(add);
      avoid.forEach((box, i) => {
        rectFields(inspector, { rect: box }, (_, value) => set('avoid', value ? avoid.map((area, n) => n === i ? value : area)
          : avoid.filter((area, n) => n !== i)), '留空 ' + (i + 1), box);
      });
    }
    inspector.append(options('卡片座標', [['screen', '固定在畫面'], ['shot', '跟隨取景框']], layer.anchor ?? 'screen',
      value => set('anchor', value)));
    rectFields(inspector, layer, set, '位置', { x: .1, y: .6, w: .7, h: .16 });
    const length = layer.end - layer.start;
    for (const [key, label] of [['enter', '進場'], ['exit', '出場']]) {
      const motion = layer[key];
      const setMotion = value => set(key, value);
      inspector.append(number(label + '格數', motion?.frames ?? 0, 0, length, frames => {
        setMotion(frames ? { ...motion, frames, ease: motion?.ease ?? (key === 'enter' ? 'out' : 'linear') } : null);
      }));
      if (motion) inspector.append(
        number(label + '垂直位移 %', motion.y * 100, -100, 100, value => setMotion({ ...motion, y: value / 100 }), .01),
        number(label + '縮放 %', motion.scale * 100, 1, 400, value => setMotion({ ...motion, scale: value / 100 }), .01));
    }
    inspector.append(number('卡片大小 %', layer.size * 100, 10, 800, value => set('size', value / 100), .01),
      number('卡片透明度 %', layer.opacity * 100, 0, 100, value => set('opacity', value / 100), .01));
    inspector.append(button('移除卡片', () => change(clip => { clip.layers.splice(index, 1); }, null)));
  }

  function stepTo(next) {
    player.pause();
    seek(next);
    renderInspector();
  }

  const waveforms = new Map();
  function waveform(track, width) {
    const url = audio(track.src);
    if (typeof url !== 'string') return null;
    const view = element('canvas', '', 'ce-v2-waveform');
    view.setAttribute('aria-hidden', 'true');
    if (!waveforms.has(url)) {
      waveforms.set(url, Promise.resolve().then(() => player.audioBuffer(url)).then(buffer => {
        const step = Math.ceil(buffer.sampleRate / 100);
        const peaks = new Float32Array(Math.ceil(buffer.length / step));
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const samples = buffer.getChannelData(channel);
          for (let i = 0; i < peaks.length; i++) {
            const end = Math.min((i + 1) * step, samples.length);
            let peak = peaks[i];
            for (let sample = i * step; sample < end; sample++) peak = Math.max(peak, Math.abs(samples[sample]));
            peaks[i] = peak;
          }
        }
        return { peaks, hz: buffer.sampleRate / step };
      }).catch(() => {
        waveforms.delete(url);
        return null;
      }));
    }
    void waveforms.get(url).then(data => {
      if (!data || !view.isConnected) return;
      const { peaks, hz } = data;
      const bars = clamp(Math.floor(width / 3), 1, 1600);
      view.width = bars * 3;
      view.height = 32;
      const ctx = view.getContext('2d');
      ctx.fillStyle = '#548b78';
      const first = track.from / CLIP_FPS * hz;
      const span = (track.end - track.start) / CLIP_FPS * (track.rate ?? 1) * hz;
      for (let bar = 0; bar < bars; bar++) {
        const start = Math.floor(first + bar * span / bars);
        const end = Math.min(peaks.length, Math.ceil(first + (bar + 1) * span / bars));
        let peak = 0;
        for (let i = start; i < end; i++) peak = Math.max(peak, peaks[i]);
        const height = Math.min(30, Math.round(peak * 30));
        if (height) ctx.fillRect(bar * 3, (32 - height) / 2, 2, height);
      }
      view.dataset.ready = '';
    });
    return view;
  }

  let timelineLayout;
  function sizeTimeline() {
    if (!timelineLayout || !root.clientHeight) return;
    const { heading, container, lines } = timelineLayout;
    const styles = getComputedStyle(root);
    const height = node => node.offsetHeight;
    const side = styles.getPropertyValue('--timeline-side').trim() === '1';
    const phone = styles.getPropertyValue('--phone-portrait').trim() === '1';
    const stageMin = phone
      ? Math.min(innerHeight * .3, (root.clientWidth - 10) * (draft.width < draft.height ? 16 / 9 : 9 / 16))
      : Math.max(150, root.clientHeight * .34);
    const minimum = Math.ceil(stageMin);
    if (phone) root.style.setProperty('--stage-min', minimum + 'px');
    const reserved = side ? 0 : height(nav) + minimum + parseFloat(styles.getPropertyValue('--preview-controls'));
    // The ruler and a non-overlay scrollbar sit outside the lane budget.
    const rulerHeight = height(lines.firstElementChild);
    const scrollbar = container.offsetHeight - container.clientHeight;
    const available = root.clientHeight - height(actions) - height(status) - reserved
      - height(heading) - rulerHeight - scrollbar - timeline.clientTop;
    const count = lines.childElementCount - 1;
    const limit = Number(styles.getPropertyValue('--track-limit')) || count;
    const wanted = Math.min(count, limit);
    const laneHeight = clamp(Math.floor(available / wanted), 30, phone ? 49 : 42);
    const visible = clamp(Math.floor(available / laneHeight), 1, wanted);
    container.style.setProperty('--lane-height', laneHeight + 'px');
    container.style.setProperty('--track-height', rulerHeight + visible * laneHeight + scrollbar + 'px');
    container.toggleAttribute('data-more', visible < count);
    if (visible < count) {
      container.tabIndex = 0;
      container.setAttribute('aria-label', '時間軸軌道，可上下捲動');
    } else {
      container.removeAttribute('tabindex');
      container.setAttribute('aria-label', '時間軸軌道');
    }
  }

  const timelineSize = new ResizeObserver(sizeTimeline);
  for (const node of [root, actions, nav, status]) timelineSize.observe(node);
  let scale = 1.3;
  function renderTimeline() {
    const total = sum(draft.shots);
    const oldScroll = timeline.querySelector('.ce-v2-scroll');
    const scrollLeft = oldScroll?.scrollLeft ?? 0, scrollTop = oldScroll?.scrollTop ?? 0;
    const container = element('div', '', 'ce-v2-scroll');
    container.setAttribute('role', 'region');
    const lines = element('div', '', 'ce-v2-tracks');
    lines.style.setProperty('--ce-v2-length', Math.max(total * scale, 320) + 'px');
    lines.style.setProperty('--ce-v2-tick', CLIP_FPS * scale + 'px');
    function lane(label, kind) {
      const row = element('div', '', 'ce-v2-row');
      row.dataset.track = kind;
      const rail = element('span', label, 'ce-v2-rail');
      rail.title = label;
      const track = element('div', '', 'ce-v2-lane');
      row.append(rail, track);
      lines.append(row);
      return track;
    }
    const head = lane(scale >= 8 ? '格' : '秒', 'ruler');
    head.classList.add('ce-v2-ruler');
    const scrollHint = element('span', '↕', 'ce-v2-track-indicator');
    scrollHint.title = '上下捲動查看所有軌道';
    scrollHint.setAttribute('aria-hidden', 'true');
    head.previousElementSibling.append(scrollHint);
    const interval = scale >= 8 ? 5 : scale < 1 ? 90 : 2 * CLIP_FPS;
    for (let at = 0; at <= Math.max(total, interval * 4); at += interval) {
      const tick = element('span', String(scale >= 8 ? at : at / CLIP_FPS).padStart(2, '0'), 'ce-v2-tick');
      tick.style.left = at * scale + 'px';
      tick.setAttribute('aria-hidden', 'true');
      head.append(tick);
    }
    ruler.style.width = Math.max(1, total * scale) + 'px';
    head.append(ruler);
    const shots = lane('鏡頭', 'shot'), layers = lane('字幕・卡片', 'layer');
    const item = (lane, kind, index, from, end, label, src = '', track) => {
      const wrap = element('div', '', 'ce-v2-segment');
      wrap.dataset.kind = kind;
      wrap.dataset.index = index;
      wrap.style.left = from * scale + 'px';
      wrap.style.width = Math.max(1, (end - from) * scale) + 'px';
      const pick = button('', () => {
        choose(kind, index);
        seek(from);
      });
      if (src) {
        const thumb = element('img', '', 'ce-v2-shot-thumb');
        Object.assign(thumb, { src, loading: 'lazy', alt: '', draggable: false });
        pick.append(thumb);
      }
      const wave = track && waveform(track, (end - from) * scale);
      if (wave) pick.append(wave);
      pick.append(element('span', label, 'ce-v2-segment-title'));
      pick.title = label;
      pick.setAttribute('aria-pressed', selection?.kind === kind && selection.index === index);
      wrap.append(pick);
      lane.append(wrap);
      return wrap;
    };
    let start = 0;
    draft.shots.forEach((shot, index) => {
      const lock = projection.locks[index];
      const title = lock ? clipUnlockHint(lock) : assets.get(shot.src)?.title || CLIP_MEDIA[shot.src]?.title || shot.src;
      const wrap = item(shots, 'shot', index, start, start + shot.frames, (index + 1) + ' ' + title,
        lock ? '' : visual(shot.src));
      if (lock) wrap.dataset.locked = 'true';
      wrap.draggable = true;
      wrap.addEventListener('dragstart', event => event.dataTransfer.setData('application/x-clip-shot', String(index)));
      wrap.addEventListener('dragover', event => {
        if (event.dataTransfer.types.includes('application/x-clip-shot')) event.preventDefault();
      });
      wrap.addEventListener('drop', event => {
        const raw = event.dataTransfer.getData('application/x-clip-shot');
        if (!/^\d+$/.test(raw) || Number(raw) >= draft.shots.length) return;
        event.preventDefault();
        moveShot(Number(raw), index);
      });
      const trim = button('調整鏡長', () => {});
      trim.classList.add('ce-v2-trim');
      trim.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const x = event.clientX;
        let length = shot.frames;
        wrap.draggable = false;
        trim.setPointerCapture(event.pointerId);
        trim.onpointermove = move => {
          length = clamp(shot.frames + Math.round((move.clientX - x) / scale), 2, MAX_FRAMES - total + shot.frames);
          wrap.style.width = length * scale + 'px';
        };
        trim.onpointerup = () => { trim.onpointermove = null; wrap.draggable = true; resizeShot(index, length); };
        trim.onpointercancel = () => { trim.onpointermove = null; wrap.draggable = true; wrap.style.width = shot.frames * scale + 'px'; };
      });
      wrap.append(trim);
      start += shot.frames;
    });
    const visibleLayers = new Set(projection.clip.layers);
    const layerLanes = [{ track: layers, ranges: [] }];
    const ordered = draft.layers.map((layer, index) => ({ layer, index }));
    ordered.sort((a, b) => Number(a.layer.type === 'particles') - Number(b.layer.type === 'particles')
      || a.layer.start - b.layer.start);
    for (const { layer, index } of ordered) {
      let destination = layerLanes.find(({ ranges }) => ranges.every(other => layer.start >= other.end || layer.end <= other.start));
      if (!destination) {
        destination = { track: lane('疊加卡片', 'layer'), ranges: [] };
        layerLanes.push(destination);
      }
      destination.ranges.push(layer);
      const role = layer.type === 'nameplate' && ROLES.find(([key]) => key === layer.role)?.[1];
      const template = CARDS.find(([type]) => type === layer.type)?.[1]
        || { image: '疊加圖片', video: '影片' }[layer.type] || '字幕';
      const label = visibleLayers.has(layer)
        ? layer.text || layer.heading || (role && role + '・角色名牌')
          || assets.get(layer.src)?.title || videos.get(layer.src)?.title || template
        : '鎖定圖層';
      const wrap = item(destination.track, 'layer', index, layer.start, layer.end, label);
      if (!visibleLayers.has(layer)) wrap.dataset.locked = '';
    }
    const music = lane('配樂', 'music');
    if (draft.music.kind !== 'none') {
      const track = draft.music;
      item(music, 'music', 0, track.start, track.end, tracks.get(track.src)?.title || track.src, '', track);
    }
    for (const [index, track] of (draft.mix ?? []).entries()) {
      item(lane('疊加配樂', 'music'), 'mix', index, track.start, track.end, tracks.get(track.src)?.title ?? track.src, '', track);
    }
    container.append(lines);
    const addCaption = button('新增字幕', () => {
      const index = draft.layers.length;
      change(clip => clip.layers.push(makeCaption(frame, Math.min(total, frame + 90))), { kind: 'layer', index });
    });
    addCaption.disabled = !total;
    const heading = element('div', '', 'ce-v2-timeline-head');
    const length = element('span', '片長 ' + frameTime(total), 'ce-v2-length');
    length.title = total + ' 格';
    heading.append(element('h3', '時間軸'), length, addCaption,
      options('時間軸縮放', [['0.6', '全覽'], ['1.3', '秒'], ['10', '畫格']], String(scale), value => {
        scale = Number(value);
        timeline.style.setProperty('--ce-v2-playhead', frame * scale + 'px');
        renderTimeline();
      }));
    if (timelineLayout) timelineSize.unobserve(timelineLayout.heading);
    timeline.replaceChildren(heading, container);
    timelineLayout = { heading, container, lines };
    timelineSize.observe(heading);
    sizeTimeline();
    container.scrollLeft = scrollLeft;
    container.scrollTop = scrollTop;
  }
  const title = string('作品名稱', draft.title, 48, value => {
    change(clip => { clip.title = value.trim() || DEFAULT_CLIP_TITLE; });
    titleInput.value = draft.title;
  });
  title.classList.add('ce-v2-title');
  const titleInput = title.querySelector('input');
  const canvasFormat = options('畫布', [['1920', '橫式 16:9'], ['1080', '直式 9:16']], String(draft.width), value => {
    works.querySelector('.ce-v2-menu').hidePopover();
    change(clip => {
      clip.width = Number(value);
      clip.height = clip.width === 1920 ? 1080 : 1920;
    });
  });
  const share = button('分享', () => openShare());
  const manifest = button('複製剪輯清單', copyManifest);
  const works = menu('作品', button('新作品', openNewWork), button('作品清單', () => void openSlots(false)),
    button('開啟剪輯清單', openImport), canvasFormat, share, manifest,
    ...(openLegacy ? [button('舊版作品', openLegacy)] : []));
  const undo = iconButton('↶', '復原', () => restore(past, future));
  const redo = iconButton('↷', '重做', () => restore(future, past));
  const exportVideo = button('匯出影片', openExport);
  exportVideo.classList.add('ce-v2-primary');
  const saveButton = button('存檔', () => void openSlots(true));
  actions.append(title, works, undo, redo, saveButton, exportVideo);

  function render() {
    const oldFrame = frame, inspectorScroll = inspector.scrollTop;
    const empty = !draft.shots.length;
    projection = projectClip(draft, canSeeCG);
    titleInput.value = draft.title;
    canvasFormat.querySelector('select').value = String(draft.width);
    saveButton.title = slot ? '存檔・第 ' + slot + ' 格' : '存檔';
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    share.disabled = manifest.disabled = exportVideo.disabled = empty;
    if (empty) {
      player.setClip({ v: 1 });
      canvas.hidden = true;
      stage.dataset.empty = '從素材庫加入第一個鏡頭';
    } else {
      canvas.hidden = false;
      delete stage.dataset.empty;
      player.setClip(projection.clip, draft.music.kind !== 'none' ? (audio(draft.music.src) ?? false) : undefined, audio);
    }
    picture.classList.toggle('portrait', draft.width < draft.height);
    play.disabled = previous.disabled = next.disabled = ruler.disabled = frameInput.disabled = safeToggle.disabled = contrast.disabled = empty;
    frameInput.max = ruler.max = Math.max(0, sum(draft.shots) - 1);
    seek(oldFrame);
    renderLibrary();
    renderInspector();
    inspector.scrollTop = inspectorScroll;
    renderTimeline();
  }
  render();
  return {
    stop: () => player.pause(),
    dispose() {
      disposed = true;
      timelineSize.disconnect();
      waveforms.clear();
      if (dialog.open) dialog.close();
      player.dispose();
      root.remove();
    }
  };
}
