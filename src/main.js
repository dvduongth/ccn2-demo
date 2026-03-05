// src/main.js — Entry point: canvas setup, background asset loading, game loop

'use strict';

// ── Global asset registry ─────────────────────────────────────────────────────
const ASSETS = {
  tokens:    [null, null, null, null],  // Token flag per player: 0=Green,1=Red,2=Blue,3=Yellow
  chars:     [null, null, null, null],  // Character avatar per player
  bg:        null,                      // Board background image
  btnRoll:   null,                      // Roll dice button sprite
  highlight: null,                      // Tile highlight (green corners)
  focus:     null,                      // Token focus effect (orange diamond)
  gate:      null,                      // Gate structure image
  kick:      null,                      // Kick effect image
  dice:      [null, null],              // 3D dice images (single, double)
  tileBase:  null,                      // Base tile sprite (isometric)
};

// ── Asset paths (relative to index.html in DEMO/) ─────────────────────────────
const STUDIO = '../studioccn2/cocosstudio/high/game';

const TOKEN_PATHS = [
  `${STUDIO}/token/token_flag_green.png`,
  `${STUDIO}/token/token_flag_red.png`,
  `${STUDIO}/token/token_flag_blue.png`,
  `${STUDIO}/token/token_flag_yellow.png`,
];

const CHAR_PATHS = [
  `${STUDIO}/char/char_green.png`,
  `${STUDIO}/char/char_red.png`,
  `${STUDIO}/char/char_blue.png`,
  `${STUDIO}/char/char_yellow.png`,
];

const MISC_ASSETS = [
  { key: 'bg',        path: `${STUDIO}/newboard/bg_ingame.png` },
  { key: 'btnRoll',   path: `${STUDIO}/btn_roll.png` },
  { key: 'highlight', path: `${STUDIO}/newboard/highlight.png` },
  { key: 'focus',     path: `${STUDIO}/fx/focus.png` },
  { key: 'gate',      path: `${STUDIO}/newboard/gate_1.png` },
  { key: 'kick',      path: `${STUDIO}/fx/kick.png` },
  { key: 'tileBase',  path: `${STUDIO}/newboard/tile/tile_base_1.png` },
];

const DICE_PATHS = [
  `${STUDIO}/dice/switch_dice_1.png`,   // Single dice image
  `${STUDIO}/dice/switch_dice_6.png`,   // Double dice image
];

// ── Helper: load a single image (returns immediately, sets target on load) ────
function _loadImg(src, onDone) {
  var img = new Image();
  img.onload  = function () { onDone(img); };
  img.onerror = function () { /* not found — fallback stays active */ };
  img.src = src;
}

// ── Bootstrap ────────────────────────────────────────────────────────────────
(function () {
  const W = CONFIG.LOGICAL_W;   // 1136
  const H = CONFIG.LOGICAL_H;   // 640

  const canvas = document.getElementById('game-canvas');
  const ctx    = canvas.getContext('2d');

  canvas.width  = W;
  canvas.height = H;

  // Scale canvas to fill window while preserving aspect ratio
  function resize() {
    const sx = window.innerWidth  / W;
    const sy = window.innerHeight / H;
    const s  = Math.min(sx, sy);
    canvas.style.width  = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
  }
  resize();
  window.addEventListener('resize', resize);

  // ── Core objects — created immediately, no blocking ───────────────────────
  const game  = new Game();
  const input = new InputHandler(canvas, W, H);
  const ui    = new UI(canvas, ctx, game, input);

  // ── Load all assets in the background (fallback rendering until ready) ────
  TOKEN_PATHS.forEach(function (path, i) {
    _loadImg(path, function (img) { ASSETS.tokens[i] = img; });
  });

  CHAR_PATHS.forEach(function (path, i) {
    _loadImg(path, function (img) { ASSETS.chars[i] = img; });
  });

  DICE_PATHS.forEach(function (path, i) {
    _loadImg(path, function (img) { ASSETS.dice[i] = img; });
  });

  MISC_ASSETS.forEach(function (entry) {
    _loadImg(entry.path, function (img) { ASSETS[entry.key] = img; });
  });

  // ── requestAnimationFrame game loop ──────────────────────────────────────
  var lastTime = null;

  function loop(ts) {
    if (lastTime === null) lastTime = ts;
    // Cap dt at 100 ms to prevent spiral of death when tab is backgrounded
    var dt = Math.min((ts - lastTime) / 1000, 0.1);
    lastTime = ts;

    game.update(dt, input);

    ctx.clearRect(0, 0, W, H);
    ui.drawAndHandle();

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
