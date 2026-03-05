// src/utils.js — Pure utility helpers (no game state)

'use strict';

// ── ctx.roundRect polyfill (Chrome <99 / Firefox <112 / Safari <15.4) ────────
if (typeof CanvasRenderingContext2D !== 'undefined' &&
    !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const rad = Math.min(typeof r === 'number' ? r : r[0], w / 2, h / 2);
    this.moveTo(x + rad, y);
    this.lineTo(x + w - rad, y);
    this.arcTo(x + w, y, x + w, y + rad, rad);
    this.lineTo(x + w, y + h - rad);
    this.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    this.lineTo(x + rad, y + h);
    this.arcTo(x, y + h, x, y + h - rad, rad);
    this.lineTo(x, y + rad);
    this.arcTo(x, y, x + rad, y, rad);
    this.closePath();
    return this;
  };
}

// ── Math ──────────────────────────────────────────────────────────────────────

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }
function rollDie(sides = 6) { return Math.floor(Math.random() * sides) + 1; }

// ── Board geometry (isometric) ────────────────────────────────────────────────

/**
 * Pre-computed isometric tile positions (canvas coords).
 * Built once at load time from ISO_TILE_RAW + ISO_BOARD transform.
 */
const _isoPositions = {};

function buildIsoPositions() {
  const S  = ISO_BOARD.scale;
  const cx = ISO_BOARD.cx;
  const cy = ISO_BOARD.cy;
  const ox = ISO_BOARD.csdCx;
  const oy = ISO_BOARD.csdCy;

  for (let i = 0; i < ISO_TILE_RAW.length; i++) {
    const raw = ISO_TILE_RAW[i];
    // CSD Y is bottom-left origin; convert to canvas top-left: canvasY = 640 - csdY
    const canvasY = 640 - raw.y;
    _isoPositions[i + 1] = {
      x: (raw.x - ox) * S + cx,
      y: (canvasY - oy) * S + cy,
    };
  }
  // Tiles 41-44 are included in ISO_TILE_RAW (indices 40-43)
}

// Build on load
buildIsoPositions();

/**
 * Angle from current tile to next tile (for drawing direction indicators).
 * Returns angle in radians. Used by board connector rendering.
 */
function tileAngle(id) {
  const cur  = _isoPositions[id];
  const next = _isoPositions[id % CONFIG.TOTAL_TILES + 1];
  if (!cur || !next) return 0;
  return Math.atan2(next.y - cur.y, next.x - cur.x);
}

/** Canvas (x, y) position of the centre of tile `id` (isometric lookup). */
function tileCenter(id) {
  return _isoPositions[id] || { x: CONFIG.BOARD_CX, y: CONFIG.BOARD_CY };
}

/** Tile id that is `steps` clockwise from `startTile` (1-based, wraps). */
function advanceTile(startTile, steps) {
  return ((startTile - 1 + steps) % CONFIG.TOTAL_TILES) + 1;
}

// ── Colour helpers ────────────────────────────────────────────────────────────

function hexToRGB(hex) {
  const c = parseInt(hex.replace('#', ''), 16);
  return [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];
}

function rgba(hex, a) {
  try {
    const [r, g, b] = hexToRGB(hex);
    return `rgba(${r},${g},${b},${a})`;
  } catch (_) {
    return `rgba(128,128,128,${a})`;
  }
}

// ── Canvas primitive helpers ──────────────────────────────────────────────────

function drawCircle(ctx, x, y, r, fill, stroke, lw = 2) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill)   { ctx.fillStyle = fill;     ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawRoundRect(ctx, x, y, w, h, r, fill, stroke, lw = 1.5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  if (fill)   { ctx.fillStyle = fill;     ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawText(ctx, text, x, y, font, fill,
                  align = 'center', baseline = 'middle') {
  ctx.font         = font;
  ctx.fillStyle    = fill;
  ctx.textAlign    = align;
  ctx.textBaseline = baseline;
  ctx.fillText(text, x, y);
}

/** Standard red button. Returns nothing (register separately). */
function drawButton(ctx, label, x, y, w, h, hovered, disabled = false) {
  const bg = disabled ? '#444' : (hovered ? '#e67e22' : '#e74c3c');
  const bd = disabled ? '#333' : '#c0392b';
  drawRoundRect(ctx, x, y, w, h, 8, bg, bd, 2);
  drawText(ctx, label, x + w / 2, y + h / 2,
    `bold 15px GameFont, sans-serif`, disabled ? '#777' : '#fff');
}

// ── Hit testing ───────────────────────────────────────────────────────────────

function hitRect(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

function hitCircle(px, py, cx, cy, r) {
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

// ── Word-wrap text helper ─────────────────────────────────────────────────────

function drawWrappedText(ctx, text, x, y, maxW, color, font, lineH = 14) {
  ctx.font         = font;
  ctx.fillStyle    = color;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'top';
  const words = String(text).split(' ');
  let line = '', curY = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, curY);
      line = w; curY += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, curY);
}

// ── Sound manager (uses project audio assets) ─────────────────────────────────

const SOUND_PATHS = {
  roll_single: '../clientccn2/res/audio/sound/sound_roll_dice_solo.mp3',
  roll_double: '../clientccn2/res/audio/sound/sound_roll_dice_duo.mp3',
  step:        '../clientccn2/res/audio/sound/sound_horse_step.mp3',
  kick:        '../clientccn2/res/audio/sound/sound_horse_kick.mp3',
  win:         '../clientccn2/res/audio/sound/sound_winning.mp3',
  lose:        '../clientccn2/res/audio/sound/sound_losing.mp3',
  gate:        '../clientccn2/res/audio/sound/sound_gate.mp3',
  button:      '../clientccn2/res/audio/sound/sound_button.mp3',
  diamond:     '../clientccn2/res/audio/sound/sound_pick_diamond.mp3',
  accumulate:  '../clientccn2/res/audio/sound/sound_accumulate_diamond.mp3',
};

// Volume per category (0–1)
const SOUND_VOLUME = {
  step: 0.35, kick: 0.65, win: 0.8, lose: 0.6,
  gate: 0.7,  button: 0.4, diamond: 0.45, accumulate: 0.55,
  roll_single: 0.55, roll_double: 0.55,
};

function playSound(key) {
  const src = SOUND_PATHS[key];
  if (!src) return;
  try {
    const audio = new Audio(src);
    audio.volume = SOUND_VOLUME[key] ?? 0.5;
    audio.play().catch(() => {}); // silently ignore autoplay restrictions
  } catch (_) {}
}
