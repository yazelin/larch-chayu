export const editorStyles = `
.ce-editor-shell { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.ce-editor-versions { display: flex; gap: 4px; padding: 3px 8px; background: #fff5f7; }
.ce-editor-versions button[aria-pressed="true"] { color: #7a2049; background: #ffe0ec; border-color: #bd7496; }
.ce-editor-pane { flex: 1; min-height: 0; }
.ce-editor-shell [hidden] { display: none !important; }
.ce-v2 {
  --ce-ink: #252b3d;
  --muted: #555b6d;
  --line: #d8d9e4;
  --accent: #4d568f;
  --rail: 82px;
  --lane-height: 42px;
  --ruler-height: 24px;
  --stage-min: 0px;
  --preview-controls: 53px;
  display: grid;
  grid-template: auto minmax(0, 1fr) auto auto / minmax(0, 1fr);
  height: 100%;
  background: #fbfafc;
  color: var(--ce-ink);
  font: 13px/1.45 "Noto Sans CJK TC", system-ui, sans-serif;
}
.ce-v2 *, .ce-v2 *::before, .ce-v2 *::after { box-sizing: border-box; }
.ce-v2 h3, .ce-v2 p { margin: 0; }
.ce-v2 .ce-button,
.ce-v2 :is(input:not([type="range"], [type="checkbox"]), select, textarea) {
  appearance: auto;
  margin: 0;
  padding: 4px 8px;
  border: 1px solid #c8cada;
  border-radius: 6px;
  background: #fff;
  color: var(--ce-ink);
  font: inherit;
  min-width: 0;
  min-height: 28px;
  max-width: 100%;
  box-shadow: none;
}
.ce-v2 .ce-button { display: inline-block; text-decoration: none; cursor: pointer; }
.ce-v2 button:disabled { color: #6b7086; cursor: default; opacity: .65; }
.ce-v2 button:not(:disabled):hover { background: #ebe9f5; }
.ce-v2 button[aria-pressed="true"] { color: #363e72; border-color: #a4a8c7; background: #ddddee; }
.ce-v2 .ce-v2-primary { color: #fff; border-color: var(--accent); background: var(--accent); }
.ce-v2 .ce-v2-primary:not(:disabled):hover { background: #394379; }
.ce-v2 :focus-visible { outline: 2px solid #5364a7; outline-offset: 1px; }
.ce-v2 label { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); min-width: 0; }
.ce-v2 input[type="number"] { width: 74px; }
.ce-v2 :is(select, input[type="number"]) { padding-inline: 7px; }
#panel .ce-v2 select { appearance: auto; background-image: none; min-height: 28px; padding-inline: 7px; }
.ce-v2 input[type="checkbox"] { accent-color: var(--accent); }
.ce-v2-actions, .ce-v2-transport, .ce-v2-nav {
  display: flex; align-items: center; gap: 6px; min-width: 0;
}
.ce-v2-actions { padding: 8px 12px; border-bottom: 1px solid var(--line); background: #fbf8fb; }
.ce-v2-actions > :is(button, div) { flex: none; white-space: nowrap; }
.ce-v2-title { flex: 1; white-space: nowrap; }
.ce-v2 .ce-v2-title input { flex: 1; max-width: 240px; font-weight: 650; }
.ce-v2 .ce-v2-icon { width: 32px; min-height: 28px; padding: 0; text-align: center; font-family: system-ui, sans-serif; }
.ce-v2-actions .ce-v2-icon { font-size: 17px; }
.ce-v2-actions .ce-v2-primary { padding-inline: 12px; }
.ce-v2-menu-control > button::after { content: '⌄'; margin-left: .35em; }
.ce-v2-menu:popover-open {
  position: fixed; inset: auto; display: grid; gap: 5px; width: max-content; min-width: 150px;
  max-width: calc(100vw - 16px); max-height: calc(100dvh - 16px); overflow: auto;
  margin: 0; padding: 7px; border: 1px solid #bfc1d6; border-radius: 8px;
  background: #fbf9fc; color: var(--ce-ink); box-shadow: 0 5px 18px #34365633;
}
.ce-v2-menu button { text-align: left; }
.ce-v2-menu label { padding: 2px 4px; justify-content: space-between; }
.ce-v2-body { display: grid; grid-template-columns: 234px minmax(0, 1fr) 216px; min-height: 0; }
.ce-v2-body > section { min-width: 0; min-height: 0; }
.ce-v2-library {
  display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 7px;
  padding: 10px 0 0; background: #efedf5; border-right: 1px solid var(--line);
}
.ce-v2-library h3 { padding-inline: 11px; }
.ce-v2-library-tabs {
  display: flex; flex-wrap: wrap; gap: 3px; padding: 1px 10px 4px;
}
.ce-v2-library-tabs .ce-button, .ce-v2-nav .ce-button { flex: none; white-space: nowrap; border-color: transparent; background: transparent; }
.ce-v2-library-tabs .ce-button { flex: 1 0 auto; font-size: 12px; min-height: 25px; padding: 3px 6px; }
.ce-v2-assets {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 8px;
  align-content: start; min-height: 0; overflow: auto; padding: 1px 11px 10px;
  scrollbar-color: #a5a7bd transparent;
}
.ce-v2-assets > div { min-width: 0; }
.ce-v2-assets > :is(button, p) { grid-column: 1 / -1; text-align: left; }
.ce-v2-assets > div:not(.ce-v2-image-card) { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 4px; }
.ce-v2-image-card { position: relative; }
.ce-v2 .ce-v2-asset {
  display: block; width: 100%; border: 0; padding: 0 0 2px; text-align: left;
  background: transparent; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ce-v2-assets img { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border: 1px solid #bfc0ca; border-radius: 5px; margin-bottom: 4px; }
.ce-v2 .ce-v2-add-image {
  position: absolute; top: 4px; right: 4px; visibility: hidden;
  border-color: #9297b5; background: #fcfaff; color: #353f75; width: 27px; min-height: 26px;
}
.ce-v2-image-card:is(:hover, :focus-within) .ce-v2-add-image:not(:disabled) { visibility: visible; }
@media (hover: none), (pointer: coarse) {
  .ce-v2-image-card .ce-v2-add-image:not(:disabled) { visibility: visible; }
}
.ce-v2-preview { display: grid; grid-template-rows: minmax(0, 1fr) auto; padding: 10px 10px 9px; gap: 6px; background: #e6e7f0; }
.ce-v2-stage { display: grid; place-items: center; min-width: 0; min-height: 0; container-type: size; }
.ce-v2-stage[data-empty] {
  border: 1px dashed #b7b8cd; border-radius: 7px; background: #eeedf5; color: var(--muted);
  max-width: 590px; width: 100%; justify-self: center; text-align: center;
}
.ce-v2-stage[data-empty]::after { content: attr(data-empty); padding: 7px; }
.ce-v2-picture {
  position: relative; width: min(100cqw, 177.7778cqh); aspect-ratio: 16 / 9;
  border-radius: 6px; overflow: hidden; background: #252940; box-shadow: 0 3px 13px #39375738;
}
.ce-v2-picture.portrait { width: min(100cqw, 56.25cqh); aspect-ratio: 9 / 16; }
.ce-v2-stage canvas { display: block; width: 100%; height: 100%; }
.ce-v2-safe { position: absolute; inset: 5% 5%; border: 1px dashed #fff; box-shadow: 0 0 0 1px #2c2430; pointer-events: none; }
.ce-v2-picture.portrait .ce-v2-safe { inset: 8.0208% 15% 20% 0; }
.ce-v2-stage[data-empty] .ce-v2-picture { display: none; }
.ce-v2-transport { justify-content: center; white-space: nowrap; }
.ce-v2-transport output, .ce-v2-length, .ce-v2-tick { font: 11px/1.35 ui-monospace, monospace; color: #41496a; }
.ce-v2-transport output { margin-inline: 3px; }
.ce-v2-inspector { overflow: auto; padding: 10px 12px; border-left: 1px solid var(--line); background: #f2f1f7; }
.ce-v2-inspector h3 { margin-bottom: 7px; }
.ce-v2-inspector strong { display: block; padding: 6px 7px; margin-bottom: 8px; border: 1px solid #d0d1e7; border-radius: 6px; background: #e1e3f2; overflow-wrap: anywhere; }
.ce-v2-inspector label { display: grid; margin: 6px 0; gap: 3px; }
.ce-v2-inspector label:has(input[type="checkbox"]) { display: flex; flex-direction: row-reverse; justify-content: flex-end; }
.ce-v2-inspector label > :is(input:not([type="checkbox"]), select, textarea) { width: 100%; }
.ce-v2-inspector .ce-button { margin: 2px 4px 2px 0; }
.ce-v2-crop { position: relative; width: 100%; }
.ce-v2-crop img { display: block; width: 100%; }
.ce-v2-box { position: absolute; border: 2px solid #f6bdfc; touch-action: none; cursor: move; }
.ce-v2-box.active { border-color: #fff; z-index: 1; box-shadow: 0 0 2px 1px #7a2049; }
.ce-v2-box span { position: absolute; right: 0; bottom: 0; padding: 2px 4px; background: #7a2049; color: #fff; cursor: nwse-resize; }
.ce-v2-timeline { min-width: 0; min-height: 0; border-top: 1px solid var(--line); background: #f6f5fa; }
.ce-v2-timeline-head { display: flex; align-items: center; gap: 6px; padding: 4px 9px; border-bottom: 1px solid var(--line); white-space: nowrap; }
.ce-v2-timeline-head h3 { margin-right: auto; }
.ce-v2-timeline-head label { font-size: 11px; }
.ce-v2-timeline-head :is(button, select) { min-height: 24px !important; padding: 2px 5px !important; }
.ce-v2-timeline-head select { padding-inline-end: 22px !important; }
.ce-v2-scroll {
  height: var(--track-height, auto); min-width: 0; overflow: auto;
  overscroll-behavior: contain; scroll-padding-inline-start: var(--rail); scrollbar-color: #9da1b8 #ebebf4;
}
.ce-v2-scroll[data-more] { scroll-snap-type: y proximity; scroll-padding-top: var(--ruler-height); }
.ce-v2-scroll[data-more] .ce-v2-row:not([data-track="ruler"]) { scroll-snap-align: start; }
.ce-v2-track-indicator { display: none; margin-inline-start: auto; color: #3f477c; font-weight: 700; }
.ce-v2-scroll[data-more] .ce-v2-track-indicator { display: inline; }
.ce-v2-tracks { width: max(100%, calc(var(--ce-v2-length) + var(--rail) + 14px)); }
.ce-v2-row { display: grid; grid-template-columns: var(--rail) minmax(0, 1fr); --track-ink: #7587ba; }
.ce-v2-row[data-track="layer"] { --track-ink: #9876a7; }
.ce-v2-row[data-track="music"] { --track-ink: #618e83; }
.ce-v2-row[data-track="ruler"] { position: sticky; top: 0; z-index: 5; }
.ce-v2-rail {
  position: sticky; left: 0; z-index: 4; display: flex; align-items: center; gap: 5px;
  padding: 0 5px; border-right: 1px solid #d2d3e1; border-bottom: 1px solid #dddde8;
  background: #eeedf5; font-size: 11px; white-space: nowrap;
}
.ce-v2-row:not([data-track="ruler"]) .ce-v2-rail::before { content: ''; width: 4px; height: 13px; flex: none; border-radius: 3px; background: var(--track-ink); }
.ce-v2-lane {
  position: relative; height: var(--lane-height); min-width: 0; border-bottom: 1px solid #dddde8;
  background: repeating-linear-gradient(90deg, transparent 0 calc(var(--ce-v2-tick) - 1px), #62668920 calc(var(--ce-v2-tick) - 1px) var(--ce-v2-tick)), #f9f8fc;
}
.ce-v2-ruler { height: var(--ruler-height); background-color: #ededf5; }
.ce-v2-tick { position: absolute; top: 3px; padding-left: 4px; pointer-events: none; }
.ce-v2-ruler input[type="range"] {
  position: absolute; z-index: 2; top: 0; left: 0; height: 100%; min-height: 0; min-width: 1px; opacity: 0; padding: 0; margin: 0; cursor: ew-resize;
}
.ce-v2-ruler:focus-within { box-shadow: inset 0 0 0 2px var(--accent); }
.ce-v2-lane::after {
  content: ''; position: absolute; pointer-events: none; inset: 0 auto 0 var(--ce-v2-playhead, 0px);
  width: 1px; background: #5357aa; z-index: 3;
}
.ce-v2-ruler::before {
  content: ''; position: absolute; pointer-events: none; left: calc(var(--ce-v2-playhead, 0px) - 4px);
  bottom: 0; width: 9px; height: 9px; background: #5357aa; z-index: 3;
  clip-path: polygon(0 0, 100% 0, 100% 55%, 50% 100%, 0 55%);
}
.ce-v2-segment { position: absolute; top: 3px; height: calc(100% - 6px); display: flex; overflow: hidden; border-radius: 5px; }
.ce-v2-segment > button:first-child {
  display: flex; flex: 1; min-width: 0; min-height: 0; align-items: center; gap: 4px; padding: 0 5px;
  border: 1px solid #a7b5d5; border-radius: 5px; font-size: 12px; text-align: left; white-space: nowrap;
  color: #2c3d66; background: #dfe6f7; overflow: hidden;
}
.ce-v2-segment .ce-v2-segment-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ce-v2-segment .ce-v2-shot-thumb { width: 38px; height: min(100%, 25px); object-fit: cover; border-radius: 3px; flex: 0 1 auto; min-width: 0; }
.ce-v2-segment[data-kind="shot"] > button:first-child { border-radius: 5px 0 0 5px; }
.ce-v2-segment[data-kind="layer"] > button:first-child { border-color: #bba5c4; color: #543a65; background: #ede0f1; }
.ce-v2-segment:is([data-kind="music"], [data-kind="mix"]) > button:first-child {
  border-color: #9cbeb0; color: #285448;
  background: #deeee8;
}
.ce-v2-waveform { position: absolute; inset: 2px 2px 2px; width: calc(100% - 4px); height: calc(100% - 4px); pointer-events: none; }
.ce-v2-waveform + .ce-v2-segment-title {
  position: relative; background: #edf8f2ee; border-radius: 3px; padding-inline: 2px;
}
.ce-v2-segment[data-locked] > button:first-child { color: #614959; border-color: #c9abb7; background: linear-gradient(135deg, #fbefe6, #f1dae6); }
.ce-v2-segment > .ce-button:is([aria-pressed="true"], :focus-visible) { border-color: #505aa2; box-shadow: inset 0 0 0 1px #505aa2; }
.ce-v2 .ce-v2-trim {
  font-size: 0 !important; width: min(8px, 25%); min-height: 0; padding: 0; border-left: 0;
  border-radius: 0 5px 5px 0; border-color: #a7b5d5; background: #c8d3ec; cursor: ew-resize; touch-action: none;
}
.ce-v2 .ce-v2-status { margin: 0; padding: 3px 9px; color: #494d70; background: #fbf7fb; overflow-wrap: anywhere; }
.ce-v2-status:empty, .ce-v2-nav { display: none; }
.ce-v2 dialog { max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px); overflow: auto; }
body:has(.ming-editor-active) :is(#studio-unlock-status, #sf-toasts, .ming-toast) { visibility: hidden; }
.ce-v2 dialog:has(.ce-v2-template-grid) { width: min(660px, calc(100% - 24px)); }
.ce-v2-template-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.ce-v2-template-grid > .ce-button {
  display: grid; align-content: start; gap: 6px; padding: 8px;
  text-align: left; background: #fffafc; overflow-wrap: anywhere;
}
.ce-v2-template-thumb {
  display: grid; place-items: center; width: 100%; height: 105px; overflow: hidden;
  border-radius: 5px; background: #e8e7f2; color: #4c537e; text-align: center;
}
.ce-v2-template-thumb img { width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.ce-v2-template-thumb[data-aspect="portrait"] img { width: auto; aspect-ratio: 9 / 16; }
.ce-v2-template-thumb[data-locked] { background: linear-gradient(135deg, #fff2ea, #efdae7); padding: 6px; color: #634858; }
.ce-v2-template-count { color: var(--muted); font-size: 11px; }

@media (max-width: 945px) {
  .ce-v2-body { grid-template-columns: 188px minmax(0, 1fr) 174px; }
}
@media (min-width: 1051px) and (orientation: landscape) {
  .ming-editor-active .win[data-ming-window="editor"]:not(.zoomed):has(.ce-editor-pane:not([hidden]) > .ce-v2) {
    width: min(calc(100% - 76px), 1158px) !important;
  }
}
@media (max-width: 640px), (orientation: portrait), (max-height: 520px) and (max-width: 1050px) {
  .ce-v2 { --rail: 76px; grid-template-rows: auto auto minmax(0, 1fr) auto auto; }
  .ce-v2-nav { display: flex; padding: 4px 8px; border-bottom: 1px solid var(--line); background: #f7f6fb; }
  .ce-v2-nav .ce-button { flex: 1; font-weight: 600; }
  .ce-v2-nav .ce-button[aria-pressed="true"] { border-color: transparent; }
  .ce-v2-body { grid-template-columns: minmax(0, 1fr); }
  .ce-v2-body > section { display: none; border: 0; }
  .ce-v2[data-pane="preview"] .ce-v2-preview,
  .ce-v2[data-pane="library"] .ce-v2-library { display: grid; }
  .ce-v2-library { grid-template-rows: auto minmax(0, 1fr); }
  .ce-v2-library h3 { display: none; }
  .ce-v2-library-tabs .ce-button { flex-basis: calc((100% - 9px) / 4); }
  .ce-v2[data-pane="inspector"] .ce-v2-inspector { display: block; }
}
@media (max-width: 640px), (orientation: portrait) {
  .ming-editor-active:has(.ce-editor-pane:not([hidden]) > .ce-v2) .ming-dock { display: none; }
  .ming-editor-active:has(.ce-editor-pane:not([hidden]) > .ce-v2) .ming-window-layer { bottom: 0; }
  .ming-editor-active .win[data-ming-window="editor"]:has(.ce-editor-pane:not([hidden]) > .ce-v2) .wbar { height: 41px; flex-basis: 41px; }
  #panel .ming-clip-host .ce-v2 :is(button, input, select, textarea) { min-width: 0; min-height: 30px; padding-block: 3px; }
  #panel .ming-clip-host .ce-v2 :is(.ce-v2-tick, .ce-v2-length, .ce-v2-template-count, .ce-v2-rail) { font-size: 11px !important; }
  #panel .ming-clip-host .ce-v2 h3 { font-size: 13px !important; }
  #panel .ming-clip-host .ce-v2 :is(.ce-v2-ruler input, .ce-v2-segment > button) { min-height: 0; }
  .ce-v2 {
    --preview-controls: 43px; --phone-portrait: 1;
    grid-template-rows: auto auto minmax(calc(var(--stage-min) + var(--preview-controls)), 1fr) auto auto;
    overflow-y: auto;
  }
  .ce-v2-preview { padding: 5px 5px 4px; gap: 4px; }
  .ce-v2-preview:has(.ce-v2-stage:not([data-empty]) .ce-v2-picture:not(.portrait)) {
    container-type: size; grid-template-rows: auto auto; align-content: center;
  }
  .ce-v2-stage:not([data-empty]):has(.ce-v2-picture:not(.portrait)) {
    height: min(56.25cqw, calc(100cqh - 34px));
  }
  .ce-v2-scroll { overscroll-behavior-block: auto; }
  .ce-v2-actions { flex-wrap: wrap; gap: 5px; padding: 5px 9px; }
  .ce-v2-title { flex: 1 0 100%; }
  .ce-v2 .ce-v2-title input { max-width: none; }
  .ce-v2-actions .ce-v2-primary { margin-left: auto; }
  #panel .ming-clip-host .ce-v2 .ce-v2-timeline-head label { font-size: 0 !important; gap: 0; }
  .ce-v2-template-grid { grid-template-columns: 1fr; }
  .ce-v2-template-grid > .ce-button { grid-template: auto auto / 76px minmax(0, 1fr); align-items: center; }
  .ce-v2-template-thumb { grid-row: span 2; height: 54px; }
}
@media (max-width: 640px) and (max-height: 700px) and (orientation: portrait) {
  .ce-v2 { --track-limit: 4; }
}
@media (max-height: 520px) and (min-width: 641px) and (max-width: 1050px) and (orientation: landscape) {
  .ce-v2 { --timeline-side: 1; grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1.12fr); }
  .ce-v2-actions, .ce-v2-status { grid-column: 1 / -1; padding-block: 4px; }
  .ce-v2-nav { grid-area: 2 / 1; }
  .ce-v2-body { grid-area: 3 / 1; }
  .ce-v2-preview { padding: 6px 7px; }
  .ce-v2-picture { max-width: 324px; }
  .ce-v2-timeline { grid-area: 2 / 2 / 4; border-top: 0; border-left: 1px solid var(--line); display: grid; grid-template-rows: auto minmax(0, 1fr); }
}
`;
