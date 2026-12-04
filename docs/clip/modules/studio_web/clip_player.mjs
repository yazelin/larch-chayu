import { CLIP_FPS, clipDuration, normalize } from './clip_format.mjs';
import { createComposerEngine } from './composer_engine.mjs';
import { createClipRendererV2, drawGameEndCard, prepareGameEndCard } from './clip_render_v2.mjs';
import { lockedClipCG } from './clip_assets.mjs';

const clamp = (value, max) => Math.max(0, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const END_CARD_SECONDS = 2.5;

function endsWithLarchTitle(clip, frames) {
  if (clip.v !== 2) return false;
  const lastShot = clip.shots.at(-1);
  if (lockedClipCG(lastShot.src)) return false;
  const lastStart = frames - lastShot.frames;
  return clip.layers.some(layer => layer.type === 'title' && layer.link === 'larch' && layer.opacity > 0
    && layer.end > lastStart && (layer.anchor !== 'shot' || layer.start >= lastStart));
}

// Match successive waveform windows before overlapping them. Each window
// keeps its original sample rate, so extending a tail preserves pitch.
function stretchAudio(context, buffer, track) {
  const rate = buffer.sampleRate;
  const length = Math.round((track.end - track.start) / CLIP_FPS * rate);
  const start = Math.round(track.from / CLIP_FPS * rate);
  const result = context.createBuffer(buffer.numberOfChannels, length, rate);
  const input = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const output = input.map((_, i) => result.getChannelData(i));
  const hop = Math.round(rate * .02);
  const search = Math.round(rate * .007);
  let previous = start;
  for (let at = 0; at < length; at += hop) {
    const nominal = start + Math.round(at * track.rate);
    if (nominal >= buffer.length) break;
    let best = nominal, bestScore = -Infinity;
    if (at) {
      for (let candidate = Math.max(start, nominal - search); candidate <= nominal + search; candidate += 12) {
        let dot = 0, power = 0;
        for (let i = 0; i < hop; i += 12) {
          const sample = input[0][candidate + i] ?? 0;
          dot += (input[0][previous + hop + i] ?? 0) * sample;
          power += sample * sample;
        }
        const score = power ? dot / Math.sqrt(power) : 0;
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
    }
    for (const [channel, samples] of output.entries()) {
      const data = input[channel];
      for (let i = 0; i < hop && at + i < length; i++) {
        const sample = data[best + i] ?? 0;
        samples[at + i] = at ? lerp(data[previous + hop + i] ?? 0, sample, i / hop) : sample;
      }
    }
    previous = best;
  }
  return result;
}

/**
 * The resolver returns an image URL. Music is a URL or a composer song.
 * prepare() loads visual assets. renderAt(frame) draws without advancing the
 * transport, and output is a connectable AudioNode on audioContext.
 * Only the file recorder enables appendEndCard.
 * V2 is selected explicitly through mode: 'author'.
 */
export function createClipPlayer({ canvas, resolveImage, width, height, mode = 'player',
  resolveAsset = src => src, fontUrl,
  audioContext, monitor = true, appendEndCard = false } = {}) {
  function resize(defaultWidth, defaultHeight) {
    canvas.width = width ?? (height === undefined ? defaultWidth : Math.round(height * defaultWidth / defaultHeight));
    canvas.height = height ?? Math.round(canvas.width * defaultHeight / defaultWidth);
  }
  resize(960, 540);
  const ctx = canvas.getContext('2d');
  const blendSurface = document.createElement('canvas');
  blendSurface.width = canvas.width;
  blendSurface.height = canvas.height;
  const blendContext = blendSurface.getContext('2d');
  const events = new EventTarget();
  const pictures = new Map();
  const tracks = new Map();
  const mixNodes = [];
  const audioFetches = new Set();
  let clip = normalize(), slides = [], duration = 0, position = 0;
  let context = audioContext, output, engine, music, source, pending, frame, playing = false;
  let beginning = 0, generation = 0, destroyed = false, audioClock = false;
  let resolveTrack = resolveAsset, renderer, drawRequest = 0, totalFrames = 0, playOptions, startTimer;
  let contentFrames = 0, hasEndCard = false;

  function renderAt(frameNumber) {
    if (!Number.isSafeInteger(frameNumber)) throw new TypeError('畫格必須是整數');
    const index = clamp(frameNumber, Math.max(0, totalFrames - 1));
    const request = ++drawRequest;
    if (hasEndCard && index >= contentFrames) {
      return prepareGameEndCard(fontUrl).then(() => {
        if (request === drawRequest && !destroyed) drawGameEndCard(ctx);
      });
    }
    if (renderer) {
      return renderer.renderAt(index, () => request === drawRequest);
    }
    drawFrame(index / CLIP_FPS);
    return Promise.resolve();
  }

  function connectOutput() {
    context ??= new (window.AudioContext || window.webkitAudioContext)();
    if (!output) {
      output = context.createGain();
      if (monitor) output.connect(context.destination);
    }
    return output;
  }

  function imageFor(src) {
    const url = resolveImage(src);
    if (!url) return null;
    if (pictures.has(url)) return pictures.get(url);
    const image = new Image();
    const entry = { image, ready: false };
    entry.loaded = new Promise(resolve => {
      image.onload = () => {
        entry.ready = true;
        if (!destroyed && !playing && !renderer) drawFrame(position)?.catch(reportDrawError);
        resolve(true);
      };
      image.onerror = () => resolve(false);
      image.crossOrigin = 'anonymous';
      image.src = url;
    });
    pictures.set(url, entry);
    return entry;
  }

  function paintSlide(target, item, progress, offset = 0) {
    const { width: w, height: h } = canvas;
    const image = item.image?.ready && item.image.image;
    target.save();
    target.translate(offset, 0);
    target.beginPath();
    target.rect(0, 0, w, h);
    target.clip();
    target.fillStyle = '#232740';
    target.fillRect(0, 0, w, h);
    if (image) {
      const pan = item.cam === 'left' || item.cam === 'right';
      const zoom = { in: lerp(1, 1.18, progress), out: lerp(1.18, 1, progress) }[item.cam] ?? (pan ? 1.18 : 1);
      const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight) * zoom;
      const dw = image.naturalWidth * scale, dh = image.naturalHeight * scale;
      const x = pan ? lerp(0, w - dw, item.cam === 'right' ? progress : 1 - progress) : (w - dw) / 2;
      target.drawImage(image, x, (h - dh) / 2, dw, dh);
    }
    target.restore();
  }

  function paintCaptions(time) {
    const { width: w, height: h } = canvas;
    const margin = h * .063;
    const size = h * .052, lineHeight = size * 1.28;
    const padding = size * .48;
    const groups = { top: [], middle: [], bottom: [] };
    for (const caption of clip.captions) {
      if (caption.text && caption.start <= time && time < caption.end) groups[caption.pos].push(caption.text);
    }
    ctx.save();
    ctx.font = '600 ' + size + 'px "Noto Sans CJK TC", "PingFang TC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const [where, texts] of Object.entries(groups)) {
      if (!texts.length) continue;
      const text = texts.join('　');
      const lines = [];
      let line = '';
      for (const char of text) {
        if (line && ctx.measureText(line + char).width > w * .78) { lines.push(line); line = ''; }
        line += char;
      }
      if (line) lines.push(line);
      const slots = Math.max(1, Math.floor((h / 3 - margin - 2 * padding) / lineHeight));
      if (lines.length > slots) lines.splice(slots - 1, Infinity, lines[slots - 1].slice(0, -1) + '…');
      const boxWidth = Math.max(...lines.map(value => ctx.measureText(value).width)) + padding * 3;
      const boxHeight = lines.length * lineHeight + padding * 2;
      const x = (w - boxWidth) / 2;
      const y = { top: margin, middle: (h - boxHeight) / 2, bottom: h - margin - boxHeight }[where];
      ctx.shadowColor = '#11182d80';
      ctx.shadowBlur = padding * .6;
      ctx.fillStyle = '#fff3dc';
      ctx.fillRect(x, y, boxWidth, boxHeight);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#b69f7b';
      ctx.strokeRect(x + 2, y + 2, boxWidth - 4, boxHeight - 4);
      ctx.fillStyle = '#352d34';
      lines.forEach((value, index) => ctx.fillText(value, w / 2, y + padding + (index + .5) * lineHeight));
    }
    ctx.restore();
  }

  function drawFrame(seconds) {
    const frameNumber = Math.floor((Number(seconds) || 0) * CLIP_FPS + 1e-8);
    if (renderer || (hasEndCard && frameNumber >= contentFrames)) return renderAt(frameNumber);
    const time = clamp(Number(seconds) || 0, duration);
    const { width: w, height: h } = canvas;
    ctx.fillStyle = '#232740';
    ctx.fillRect(0, 0, w, h);
    if (!slides.length) return;
    const last = slides.length - 1;
    const index = slides.findIndex((item, i) => time < item.end || i === last);
    const slide = slides[index];
    const elapsed = Math.max(0, time - slide.start);
    const progress = clamp(elapsed / slide.dur, 1);
    const blend = clamp(elapsed / Math.min(.65, slide.dur / 2), 1);
    if (slide.trans === 'fade' && blend < 1) {
      if (index) paintSlide(ctx, slides[index - 1], 1);
      paintSlide(blendContext, slide, progress);
      ctx.save();
      ctx.globalAlpha = blend;
      ctx.drawImage(blendSurface, 0, 0);
      ctx.restore();
    } else if (slide.trans === 'slide' && blend < 1) {
      if (index) paintSlide(ctx, slides[index - 1], 1, -blend * w);
      paintSlide(ctx, slide, progress, (1 - blend) * w);
    } else paintSlide(ctx, slide, progress);
    paintCaptions(time);
  }

  function emit(type, detail) { events.dispatchEvent(new CustomEvent(type, { detail })); }
  function update(time) {
    position = clamp(time, duration);
    const drawing = playOptions?.holdLastFrame && position >= duration
      ? renderAt(totalFrames - 1) : drawFrame(position);
    emit('timeupdate', position);
    return drawing;
  }
  // 結束點之後靜音，編曲室配樂也使用同一個音量節點。
  function shapeVolume({ from, start, end, fadeIn, fadeOut, at, curve, volume = 1, gain = output.gain }) {
    const level = time => volume * clamp(Math.min(fadeIn ? (time - start) / fadeIn : 1,
      fadeOut ? Math.pow(Math.max(0, (end - time) / fadeOut), curve === 'quadratic' ? 2 : 1) : 1), 1);
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(level(from), at(from));
    if (fadeIn && from < start + fadeIn) gain.linearRampToValueAtTime(level(start + fadeIn), at(start + fadeIn));
    if (fadeOut) {
      const fall = Math.max(from, end - fadeOut);
      gain.setValueAtTime(level(fall), at(fall));
      if (curve === 'quadratic' && end > fall) {
        const samples = Float32Array.from({ length: 129 }, (_, i) => level(fall + (end - fall) * i / 128));
        gain.setValueCurveAtTime(samples, at(fall), end - fall);
        return;
      }
      gain.linearRampToValueAtTime(0, at(end));
    }
    gain.setValueAtTime(0, at(end));
  }
  function cancelAudio() {
    engine?.stop();
    output?.gain.cancelScheduledValues(0);
    if (source) {
      source.stop();
      source.disconnect();
      source = null;
    }
    for (const { node, gains } of mixNodes.splice(0)) {
      node.stop();
      node.disconnect();
      gains.forEach(gain => gain.disconnect());
    }
  }
  function pause() {
    generation++;
    const active = playing || pending;
    pending = false;
    cancelAnimationFrame(frame);
    clearTimeout(startTimer);
    cancelAudio();
    playing = false;
    playOptions = undefined;
    if (active) emit('playstate', false);
  }

  function clock() { return audioClock ? context.currentTime : performance.now() / 1000; }
  function advance() {
    if (!playing) return;
    const request = generation;
    const drawing = update(Math.max(position, clock() - beginning));
    function next() {
      if (request !== generation || !playing) return;
      if (position >= duration) {
        pause();
        emit('ended', position);
      } else frame = requestAnimationFrame(advance);
    }
    if (drawing) drawing.then(next, error => {
      if (request === generation) reportDrawError(error);
    });
    else next();
  }

  function reportDrawError(error) {
    if (destroyed) return;
    pause();
    emit('error', error.message);
  }

  function audioBuffer(url) {
    context ??= new (window.AudioContext || window.webkitAudioContext)();
    if (!tracks.has(url)) {
      const controller = new AbortController();
      audioFetches.add(controller);
      const loaded = fetch(url, { signal: controller.signal }).then(response => {
        if (!response.ok) throw new Error('音檔讀取失敗');
        return response.arrayBuffer();
      }).then(data => context.decodeAudioData(data)).catch(error => {
        tracks.delete(url);
        throw error;
      }).finally(() => audioFetches.delete(controller));
      tracks.set(url, loaded);
    }
    return tracks.get(url);
  }

  function exportTrackTiming({ start, end, fadeIn, fadeOut }, available) {
    const contentEnd = contentFrames / CLIP_FPS;
    if (!hasEndCard || end !== contentEnd) return { end, fadeIn, fadeOut };
    const tailEnd = Math.min(duration, start + available);
    const length = Math.max(0, tailEnd - start);
    // Continue into the card when the source has more music. When the source
    // ends at the cut, ramp down before its last sample.
    const fall = Math.min(length, Math.max(tailEnd - contentEnd, fadeOut, Math.min(.12, length / 2)));
    return { end: tailEnd, fadeIn: Math.min(fadeIn, length - fall), fadeOut: fall };
  }

  function scheduleTrack(track, buffer, at, isMain = false) {
    const start = track.start / CLIP_FPS;
    const { end, fadeIn, fadeOut } = exportTrackTiming({ start, end: track.end / CLIP_FPS,
      fadeIn: track.fadeInMs == null ? track.fadeIn / CLIP_FPS : track.fadeInMs / 1000,
      fadeOut: track.fadeOut / CLIP_FPS }, (buffer.duration - track.from / CLIP_FPS) / (track.rate ?? 1));
    const from = Math.max(position, start);
    if (from >= end) return;
    const changedRate = track.rate != null && track.rate !== 1;
    const offset = (changedRate ? 0 : track.from / CLIP_FPS) + from - start;
    if (!changedRate && offset >= buffer.duration) return;
    const node = context.createBufferSource();
    node.buffer = changedRate ? stretchAudio(context, buffer,
      end === track.end / CLIP_FPS ? track : { ...track, end: end * CLIP_FPS }) : buffer;
    const fader = context.createGain();
    node.connect(fader);
    shapeVolume({ from, start, end, at, fadeIn, fadeOut,
      curve: track.curve, volume: track.gain ?? 1, gain: fader.gain });
    const gains = [fader];
    if (isMain) {
      for (const overlay of clip.mix ?? []) {
        if (!overlay.duck || overlay.end / CLIP_FPS <= from || overlay.start / CLIP_FPS >= end) continue;
        const duck = context.createGain();
        const begin = overlay.start / CLIP_FPS, finish = overlay.end / CLIP_FPS;
        const edge = Math.min(.03, (finish - begin) / 2);
        const level = time => 1 - overlay.duck * clamp(Math.min((time - begin) / edge, (finish - time) / edge), 1);
        duck.gain.setValueAtTime(level(from), at(from));
        for (const time of [begin, begin + edge, finish - edge, finish]) {
          if (time > from && time < end) duck.gain.linearRampToValueAtTime(level(time), at(time));
        }
        gains.at(-1).connect(duck);
        gains.push(duck);
      }
    }
    gains.at(-1).connect(output);
    node.start(at(from), offset);
    node.stop(at(end));
    mixNodes.push({ node, gains });
  }

  async function play(options = {}) {
    if (destroyed || playing || pending || !duration) return;
    if (position >= duration) update(0)?.catch(reportDrawError);
    const request = ++generation;
    pending = true;
    emit('playstate', true);
    if (request !== generation) return;
    let buffer, prepared = false;
    const overlayTracks = clip.mix ?? [];
    let overlayBuffers = [];
    const hasMusic = music && clip.music.kind !== 'none';
    if (hasMusic || overlayTracks.length) {
      try {
        connectOutput();
        await context.resume();
        if (request !== generation) return;
        if (hasMusic && typeof music === 'string') buffer = await audioBuffer(music);
        else if (hasMusic) {
          engine ??= createComposerEngine(context, { destination: output });
          await engine.preparePiano();
        }
        overlayBuffers = await Promise.all(overlayTracks.map(async track => {
          const url = await resolveTrack(track.src);
          if (typeof url !== 'string' || !url) throw new Error('疊加配樂無法取得。');
          return audioBuffer(url);
        }));
        prepared = true;
      } catch {
        if (request === generation) emit('error', '配樂讀取失敗。');
      }
    }
    if (request !== generation) return;
    let ready;
    try {
      ready = await player.prepare();
      if (request === generation && renderer) await drawFrame(position);
    } catch (error) {
      if (request === generation) reportDrawError(error);
      return;
    }
    if (request !== generation) return;
    if (ready.some(value => !value)) emit('error', '有圖片無法讀取。');
    else if (clip.music.kind !== 'none' && !music) emit('error', '配樂已無法取得。');
    if (request !== generation) return;
    if (options.beforeStart) {
      await options.beforeStart();
      if (request !== generation) return;
    }
    playOptions = options;
    audioClock = prepared;
    const audioBase = clock() + (prepared ? (options.beforeStart ? .012 : .065) : 0);
    const videoDelay = options.videoDelay ?? 0;
    beginning = audioBase + videoDelay - position;
    const { start = 0, from = 0, end, fadeIn = false, fadeOut = true } = clip.music;
    const unit = renderer ? CLIP_FPS : 1;
    const musicStart = start / unit, musicEnd = end == null ? contentFrames / CLIP_FPS : end / unit;
    const offset = from / unit + Math.max(0, position - musicStart);
    const audioStart = audioBase + Math.max(0, musicStart - position);
    const at = time => audioBase + time - position;
    const span = Math.min(2, (musicEnd - musicStart) / 2);
    if (prepared && renderer && buffer) scheduleTrack(clip.music, buffer, at, true);
    else if (prepared && hasMusic && position < musicEnd) {
      const sourceLength = buffer?.duration ?? (hasEndCard ? music.bars.length * music.beats * 60 / music.bpm : 0);
      const timing = exportTrackTiming({ start: musicStart, end: musicEnd,
        fadeIn: renderer ? (clip.music.fadeInMs == null ? fadeIn / unit : clip.music.fadeInMs / 1000) : (fadeIn ? span : 0),
        fadeOut: renderer ? fadeOut / unit : (fadeOut ? span : 0) }, sourceLength - from / unit);
      if (position < timing.end && timing.end > musicStart) {
        shapeVolume({ from: Math.max(position, musicStart), start: musicStart, ...timing, at,
          curve: clip.music.curve, volume: clip.music.gain ?? 1 });
        if (buffer && offset < buffer.duration) {
          source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(output);
          source.start(audioStart, offset);
          source.stop(at(timing.end) + (renderer ? 0 : .02));
        } else if (typeof music !== 'string') {
          engine.play(music, { offset, at: audioStart });
        }
      }
    }
    if (prepared) overlayTracks.forEach((track, index) => scheduleTrack(track, overlayBuffers[index], at));
    pending = false;
    playing = true;
    if (videoDelay) {
      startTimer = setTimeout(() => {
        frame = requestAnimationFrame(() => {
          drawFrame(position)?.catch(reportDrawError);
          frame = requestAnimationFrame(advance);
        });
      }, videoDelay * 1000);
    } else frame = requestAnimationFrame(advance);
  }

  const player = {
    events,
    get time() { return position; },
    get duration() { return duration; },
    get playing() { return playing || pending; },
    get audioContext() { return context; },
    get output() { return connectOutput(); },
    get totalFrames() { return totalFrames; },
    setClip(value, audio, trackResolver = resolveAsset) {
      const next = normalize(value, { mode });
      pause();
      if (renderer) {
        renderer.dispose();
        renderer = undefined;
        resize(960, 540);
      }
      clip = next;
      resolveTrack = trackResolver;
      contentFrames = Math.round(clipDuration(clip) * CLIP_FPS);
      hasEndCard = appendEndCard && contentFrames > 0 && !endsWithLarchTitle(clip, contentFrames);
      totalFrames = contentFrames + (hasEndCard ? END_CARD_SECONDS * CLIP_FPS : 0);
      duration = totalFrames / CLIP_FPS;
      if (clip.v === 2) {
        resize(clip.width, clip.height);
        renderer = createClipRendererV2(canvas, clip, { resolveAsset, fontUrl });
        music = audio ?? (clip.music.src && resolveAsset(clip.music.src));
        slides = [];
      } else {
        music = audio;
        let start = 0;
        slides = clip.slides.map(slide => {
          const end = Math.round((start + slide.dur) * 10) / 10;
          const item = { ...slide, start, end, image: imageFor(slide.src) };
          start = end;
          return item;
        });
      }
      const request = generation;
      update(position)?.catch(error => {
        if (request === generation) reportDrawError(error);
      });
    },
    async prepare() {
      const visuals = renderer?.prepare() ?? Promise.all(slides.map(item => item.image?.loaded ?? false));
      if (!hasEndCard) return visuals;
      const [available] = await Promise.all([visuals, prepareGameEndCard(fontUrl)]);
      return available;
    },
    renderAt, drawFrame, play, pause, audioBuffer,
    inspectAt(at) {
      if (!renderer || !Number.isSafeInteger(at)) return Promise.resolve([]);
      const request = ++drawRequest;
      return renderer.inspectAt(clamp(at, totalFrames - 1), () => request === drawRequest && !destroyed);
    },
    stop() { player.pause(); return update(0); },
    seek(time) {
      const resume = player.playing;
      player.pause();
      const drawing = update(Number(time) || 0);
      if (resume && position < duration) void play().catch(reportDrawError);
      return drawing;
    },
    dispose() {
      player.pause();
      destroyed = true;
      renderer?.dispose();
      audioFetches.forEach(controller => controller.abort());
      engine?.dispose();
      output?.disconnect();
      if (context && !audioContext) context.close().catch(() => {});
    }
  };
  drawFrame(0);
  return player;
}
