import { STUDIO_PUZZLE_CGS } from './studio_puzzle_cgs.mjs';

export const CLIP_MEDIA = Object.freeze({
  'promo:chat-h06.v1': Object.freeze({
    title: '群聊錄影', file: 'chat-h06.v1', extension: 'mp4', kind: 'video',
    width: 1920, height: 1080, fps: 30, frames: 312, spoiler: 'public', share: true
  }),
  'promo:studio-walk.v1': {
    title: '工作室走路錄影', file: 'studio-walk.v1', extension: 'mp4', kind: 'video',
    width: 1920, height: 1080, fps: 30, frames: 64, spoiler: 'ch1_cg_045', share: true
  },
  'promo:phone-notice.v1': { title: '手機通知原圖', file: 'phone-notice.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_003', share: true },
  'promo:intro-chen.v1': { title: '晨的名牌原圖', file: 'intro-chen.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_042', share: true },
  'promo:intro-ming.v1': { title: '明的名牌原圖', file: 'intro-ming.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_043', share: true },
  'promo:intro-shi.v1': { title: '詩的名牌原圖', file: 'intro-shi.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_044', share: true },
  'promo:sword.v2': { title: '晨與茶語握劍', file: 'sword.v2', extension: 'webp', kind: 'image',
    spoiler: 'ch2_cg_025', share: true },
  'promo:ming-laptop.v5': { title: '明合上筆電', file: 'ming-laptop.v5', extension: 'webp', kind: 'image',
    spoiler: 'ch3_cg_023', share: true },
  'promo:shi-listening.v2': { title: '詩與茶語聽歌', file: 'shi-listening.v2', extension: 'webp', kind: 'image',
    spoiler: 'ch4_cg_015', share: true },
  'promo:studio-crew.v1': { title: '工作室四人', file: 'studio-crew.v1', extension: 'webp', kind: 'image',
    spoiler: 'ch1_cg_045', share: true },
  'promo:island-crew.v3': { title: '四人背影看島', file: 'island-crew.v3', extension: 'webp', kind: 'image',
    spoiler: 'ch5_cg_031', share: true },
  'promo:headphones.v2': { title: '茶語扶耳罩', file: 'headphones.v2', extension: 'webp', kind: 'image',
    spoiler: 'interlude1_cg_002', share: true },
  'promo:crew-window.v1': { title: '四人窗景', file: 'crew-window.v1', extension: 'jpg', kind: 'image',
    spoiler: 'partners_cg_019', share: true },
  'promo:chat-background.v1': { title: '群聊背景', file: 'chat-background.v1', extension: 'jpg', kind: 'image',
    spoiler: 'public', share: true },
  'promo:short-end-sky.v1': { title: '粉色片尾天空', file: 'short-end-sky.v1', extension: 'webp', kind: 'image',
    spoiler: 'public', share: true },
  'promo:short-logo.v1': { title: '直式片名字標', file: 'short-logo.v1', extension: 'webp', kind: 'image',
    spoiler: 'public', share: true },
  'promo:reference-audio.v1': { title: '宣傳片原音', file: 'reference-audio.v1', extension: 'm4a', kind: 'audio',
    spoiler: 'public', share: true },
  'promo:reference-audio-bed.v1': { title: '宣傳片殘響原段', file: 'reference-audio-bed.v1', extension: 'm4a', kind: 'audio',
    spoiler: 'public', share: true },
  'promo:night-desk.v1': { title: '夜裡的桌面', file: 'night-desk.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_004', share: true },
  'promo:device-table.v1': { title: '桌上的三個裝置', file: 'device-table.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_024', share: true },
  'promo:city-sword.v1': { title: '灰城握劍', file: 'city-sword.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_067', share: true },
  'promo:city-choices.v1': { title: '灰城四人', file: 'city-choices.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_066', share: true },
  'promo:paint-together.v1': { title: '一起握筆', file: 'paint-together.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch3_cg_017', share: true },
  'promo:window-island-one.v1': { title: '窗景・島一', file: 'window-island-one.v1', extension: 'jpg', kind: 'image',
    spoiler: 'interlude1_cg_001', share: true },
  'promo:window-island-two.v1': { title: '窗景・島二', file: 'window-island-two.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch3_cg_042', share: true },
  'promo:window-island-four.v1': { title: '窗景・島四', file: 'window-island-four.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch5_cg_031', share: true },
  'promo:piano.v1': { title: '遊戲琴鍵', file: 'piano.v1', extension: 'jpg', kind: 'image',
    spoiler: 'public', share: true },
  ...Object.fromEntries([0, 1, 2, 3].map(index => [
    'promo:piano-note-' + index + '.v1',
    { title: '遊戲琴鍵・亮鍵 ' + (index + 1), file: 'piano-note-' + index + '.v1',
      extension: 'jpg', kind: 'image', spoiler: 'public', share: true }
  ])),
  'promo:code-scroll.v1': { title: '程式碼捲動', file: 'code-scroll.v1', extension: 'webm', kind: 'video',
    spoiler: 'ch1_cg_043', width: 1920, height: 1080, fps: 30, frames: 136, share: true },
  'promo:photo-a.v1': { title: '拍立得・A 版', file: 'photo-a.v1', extension: 'webp', kind: 'image',
    spoiler: 'ch1_cg_024', share: true },
  'promo:photo-b.v1': { title: '拍立得・B 版', file: 'photo-b.v1', extension: 'jpg', kind: 'image',
    spoiler: 'ch1_cg_024', share: true },
  'promo:photos-background.v1': { title: '拍立得背景', file: 'photos-background.v1', extension: 'jpg', kind: 'image',
    spoiler: 'public', share: true },
  'promo:studio-south.v1': { title: '工作室南側', file: 'studio-south.v1', extension: 'webp', kind: 'image',
    spoiler: 'ch1_cg_045', share: true },
  'promo:wide-soundtrack.v1': { title: '橫式定版配樂', file: 'wide-soundtrack.v1', extension: 'm4a', kind: 'audio',
    spoiler: 'public', share: true },
  'promo:wide-end-sky.v1': { title: '橫式片尾天空', file: 'wide-end-sky.v1', extension: 'webp', kind: 'image',
    spoiler: 'public', share: true },
  'promo:wide-logo.v1': { title: '橫式片名字標', file: 'wide-logo.v1', extension: 'webp', kind: 'image',
    spoiler: 'public', share: true }
});

// These files are emitted separately by clip_page/build.py.
export const clipMediaFilename = asset => asset.file + '.' + asset.extension;

const cgTitles = new Map(STUDIO_PUZZLE_CGS.map(([id, title]) => [id, title]));
const routeNames = { morning: '晨線', bright: '明線', poem: '詩線', partners: '夥伴結局', true_end: '真結局' };

export function lockedClipCG(ref) {
  const id = ref?.startsWith('locked:') && ref.slice(7);
  return cgTitles.has(id) ? id : null;
}

export function clipUnlockHint(id) {
  const part = id.split('_cg_')[0];
  const section = part.startsWith('ch') ? '第 ' + part.slice(2) + ' 章'
    : part.startsWith('interlude') ? '小插曲 ' + part.slice(9) : routeNames[part];
  const title = cgTitles.get(id);
  return title ? '看過' + section + '「' + title + '」後解鎖' : '看過' + section + '後解鎖';
}

function layerRefs(layer) {
  return [layer.src, ...(layer.panels ?? []).map(panel => panel.src)];
}

// The stored draft keeps its original IDs. Only the preview and exported
// timeline receive the placeholders, so reopening can use current progress.
export function projectClip(clip, canSeeCG) {
  const blocked = ref => {
    if (!ref) return null;
    const id = ref.startsWith('cg:') ? ref.slice(3) : CLIP_MEDIA[ref]?.spoiler;
    return cgTitles.has(id) && !canSeeCG(id) ? id : null;
  };
  const hiddenLayers = new Map();
  for (const layer of clip.layers) {
    const id = layerRefs(layer).map(blocked).find(Boolean);
    if (id) hiddenLayers.set(layer, id);
  }
  const hidden = [...hiddenLayers];
  let start = 0;
  const locks = clip.shots.map(shot => {
    const end = start + shot.frames;
    const id = lockedClipCG(shot.src) || blocked(shot.src) ||
      hidden.find(([layer]) => layer.start < end && (layer.anchor === 'shot'
        ? layer.start >= start : layer.end > start))?.[1] || null;
    start = end;
    return id;
  });
  if (!locks.some(Boolean)) return { clip, locks };
  const shots = clip.shots.map((shot, index) => locks[index]
    ? { frames: shot.frames, src: 'locked:' + locks[index], camera: null, transition: null }
    : shot);
  return { clip: { ...clip, shots, layers: clip.layers.filter(layer => !hiddenLayers.has(layer)) }, locks };
}

export function clipReferences(clip) {
  const references = clip.shots.map(shot => [shot.src, 'image']);
  for (const layer of clip.layers) {
    if (layer.src) references.push([layer.src, layer.type === 'video' ? 'video' : 'image']);
    for (const panel of layer.panels ?? []) references.push([panel.src, 'image']);
  }
  if (clip.music.src) references.push([clip.music.src, 'audio']);
  for (const track of clip.mix ?? []) references.push([track.src, 'audio']);
  return references;
}

export function mapClipReferences(clip, map) {
  const next = structuredClone(clip);
  for (const shot of next.shots) shot.src = map(shot.src);
  for (const layer of next.layers) {
    if (layer.src) layer.src = map(layer.src);
    for (const panel of layer.panels ?? []) panel.src = map(panel.src);
  }
  if (next.music.src) next.music.src = map(next.music.src);
  for (const track of next.mix ?? []) track.src = map(track.src);
  return next;
}

export function clipPublicRoot(location) {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    // The repo and the public site can both be served locally.
    return location.pathname.startsWith('/game/') ? '/clip/' : '/docs/clip/';
  }
  return 'https://yazelin.github.io/larch-chayu/clip/';
}
