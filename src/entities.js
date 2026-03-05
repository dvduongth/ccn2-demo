// src/entities.js — Token and Player data / render classes

'use strict';

// ── Token ─────────────────────────────────────────────────────────────────────

class Token {
  /**
   * @param {number} id         0 or 1 within the player
   * @param {number} playerIdx  0-based player index
   */
  constructor(id, playerIdx) {
    this.id        = id;
    this.playerIdx = playerIdx;

    // Logical position: 1-based tile id
    this.tileId = CONFIG.PLAYER_SAFE_TILES[playerIdx];

    // KC carried by this token (new mechanic: tokens carry KC individually)
    this.carriedKC = 0;

    // Animation state
    this.anim = {
      active:  false,
      path:    [],        // ordered tile-id array for current move
      stepIdx: 0,
      t:       0,         // 0..1 interpolation within current step
      fromX: 0, fromY: 0,
      toX:   0, toY:   0,
      drawX: 0, drawY: 0,
    };
  }

  /** Add KC to this token. */
  addKC(pts) { this.carriedKC += pts; }

  /** Lose half carried KC (rounded down). Returns the amount lost. */
  loseHalfKC() {
    const lost = Math.floor(this.carriedKC / 2);
    this.carriedKC -= lost;
    return lost;
  }

  /**
   * Pixel offset so multiple tokens on the same tile don't fully overlap.
   * Slot index = playerIdx*2 + tokenId → one of 8 unique offsets.
   */
  get _offset() {
    const OFFSETS = [
      { dx: -7, dy: -5 }, { dx:  7, dy: -5 },  // P0 T0,T1
      { dx: -7, dy:  5 }, { dx:  7, dy:  5 },  // P1 T0,T1
      { dx: -5, dy:  0 }, { dx:  5, dy:  0 },  // P2 T0,T1
      { dx:  0, dy: -7 }, { dx:  0, dy:  7 },  // P3 T0,T1
    ];
    return OFFSETS[this.playerIdx * 2 + this.id] || { dx: 0, dy: 0 };
  }

  /** Snap draw position to current tile immediately (no animation). */
  snapToTile() {
    const p = tileCenter(this.tileId);
    this.anim.drawX = p.x;
    this.anim.drawY = p.y;
  }

  /** Begin animating through an ordered list of tile ids. */
  startAnim(path) {
    if (!path || path.length === 0) { this.snapToTile(); return; }
    this.anim.active  = true;
    this.anim.path    = path;
    this.anim.stepIdx = 0;
    this.anim.t       = 0;
    this._setStep(0);
  }

  _setStep(idx) {
    const from = idx === 0 ? this.tileId : this.anim.path[idx - 1];
    const to   = this.anim.path[idx];
    const fp   = tileCenter(from);
    const tp   = tileCenter(to);
    this.anim.fromX = fp.x; this.anim.fromY = fp.y;
    this.anim.toX   = tp.x; this.anim.toY   = tp.y;
    this.anim.drawX = fp.x; this.anim.drawY = fp.y;
    this.anim.t     = 0;
  }

  /**
   * Advance animation by `dt` seconds.
   * Returns true when the full move animation has completed.
   */
  updateAnim(dt) {
    if (!this.anim.active) return true;

    const stepDuration = 1 / CONFIG.TOKEN_MOVE_SPEED;
    this.anim.t += dt / stepDuration;

    if (this.anim.t >= 1) {
      this.anim.drawX = this.anim.toX;
      this.anim.drawY = this.anim.toY;
      this.anim.stepIdx++;

      if (this.anim.stepIdx >= this.anim.path.length) {
        // Animation complete — commit logical tile id
        this.tileId      = this.anim.path[this.anim.path.length - 1];
        this.anim.active = false;
        this.snapToTile();
        return true;
      }
      this._setStep(this.anim.stepIdx);
    } else {
      this.anim.drawX = lerp(this.anim.fromX, this.anim.toX, this.anim.t);
      this.anim.drawY = lerp(this.anim.fromY, this.anim.toY, this.anim.t);
    }
    return false;
  }

  /**
   * Draw the token at its current animated position.
   * Uses a sprite image if ASSETS.tokens[playerIdx] is loaded;
   * otherwise falls back to a coloured circle.
   */
  draw(ctx, highlight = false, selected = false) {
    const { dx, dy } = this._offset;
    const x = this.anim.drawX + dx;
    const y = this.anim.drawY + dy;

    // ── Focus / highlight effect (from studio assets) ───────────────────────
    if ((highlight || selected) && ASSETS.focus) {
      const pulse  = Math.abs(Math.sin(Date.now() / 250));
      const focSz  = 34 + pulse * 5;
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.4 * pulse;
      ctx.drawImage(ASSETS.focus, x - focSz / 2, y - focSz / 2, focSz, focSz);
      ctx.restore();
    }

    // ── Image rendering (token flag sprites) ────────────────────────────────
    const img = (typeof ASSETS !== 'undefined') && ASSETS.tokens
                ? ASSETS.tokens[this.playerIdx]
                : null;

    if (img) {
      const pulse  = highlight ? Math.abs(Math.sin(Date.now() / 280)) * 2 : 0;
      const sz     = selected ? 32 : (highlight ? 30 + pulse : 24);
      ctx.save();
      if (highlight || selected) {
        ctx.shadowColor = selected ? '#fff' : '#ffee00';
        ctx.shadowBlur  = 16;
      }
      ctx.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
      ctx.restore();

      // Token letter label (A / B) above the flag
      ctx.save();
      ctx.font         = 'bold 9px GameFont, sans-serif';
      ctx.fillStyle    = '#fff';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor  = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur   = 4;
      ctx.fillText(String.fromCharCode(65 + this.id), x, y - sz / 2 - 2);
      ctx.restore();

      // KC value below the flag
      if (this.carriedKC > 0) {
        ctx.save();
        ctx.font         = 'bold 8px GameFont, sans-serif';
        ctx.fillStyle    = '#f4d03f';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor  = 'rgba(0,0,0,0.95)';
        ctx.shadowBlur   = 3;
        ctx.fillText(this.carriedKC, x, y + sz / 2 + 6);
        ctx.restore();
      }
      return;
    }

    // ── Fallback: coloured circle ────────────────────────────────────────────
    const color  = CONFIG.PLAYER_COLORS[this.playerIdx];
    const border = selected ? '#fff' : (highlight ? '#ffee00' : '#111');
    const lw     = selected || highlight ? 3 : 1.5;
    const pulse  = highlight ? Math.abs(Math.sin(Date.now() / 300)) * 3 : 0;
    const r      = CONFIG.TOKEN_RADIUS + pulse;

    ctx.save();
    ctx.shadowColor   = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur    = 7;
    ctx.shadowOffsetY = 2;
    drawCircle(ctx, x, y, r, color, border, lw);
    ctx.restore();

    drawText(ctx, String.fromCharCode(65 + this.id), x, y,
             'bold 8px sans-serif', '#fff');

    // KC value below the circle
    if (this.carriedKC > 0) {
      ctx.save();
      ctx.font         = 'bold 8px sans-serif';
      ctx.fillStyle    = '#f4d03f';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor  = 'rgba(0,0,0,0.95)';
      ctx.shadowBlur   = 3;
      ctx.fillText(this.carriedKC, x, y + r + 8);
      ctx.restore();
    }
  }
}

// ── Player ────────────────────────────────────────────────────────────────────

class Player {
  /**
   * @param {number} idx   0-based index
   * @param {string} name  Display name
   * @param {Object} options - Optional parameters
   * @param {boolean} options.isAI - Whether this player is an AI
   * @param {string} options.aiLevel - AI difficulty level ('EASY', 'MEDIUM', 'HARD')
   * @param {string} options.aiName - Display name for AI player
   */
  constructor(idx, name, options = {}) {
    this.idx          = idx;
    this.name         = name;
    this.color        = CONFIG.PLAYER_COLORS[idx];
    this.diamonds     = 0;
    this.gateOpen     = false;  // true once KC >= 600

    // Extra-turn state (GDD §3.1 – doubles grant exactly 1 extra turn)
    this.extraTurn     = false;
    this.extraTurnUsed = false;

    // AI properties
    this.isAI    = options.isAI || false;
    this.aiLevel = options.aiLevel || null;
    this.aiName  = options.aiName || null;

    this.tokens = [
      new Token(0, idx),
      new Token(1, idx),
    ];
    this.tokens.forEach(t => t.snapToTile());
  }

  /** Total KC = sum of all token carried KC (computed, not stored). */
  get ladderPoint() {
    return this.tokens.reduce((sum, t) => sum + t.carriedKC, 0);
  }

  hasWon() {
    return this.ladderPoint >= CONFIG.LADDER_WIN;
  }

  /** Recheck gate status after any token KC change. */
  checkGate() {
    if (!this.gateOpen && this.ladderPoint >= CONFIG.LADDER_WIN) {
      this.gateOpen = true;
    }
  }

  addDiamonds(n) {
    this.diamonds += n;
  }
}
