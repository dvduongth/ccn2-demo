// src/board.js — Board data, path building, kick logic, and isometric rendering

'use strict';

class Board {
  constructor() {
    // Build live tile objects from static definitions
    this.tiles = TILE_DEFS.map(def => ({
      id:        def.id,
      type:      def.type,
      safeOwner: def.safeOwner,   // player idx (0-3) or -1
      diamonds:  def.type === TILE_TYPE.REWARD ? CONFIG.REWARD_DIAMOND_BASE : 0,
    }));

    // Pre-compute tile screen positions (avoids recalculating every frame)
    this._pos = {};
    const allTileIds = CONFIG.TOTAL_TILES + CONFIG.LADDER_DEST_TILES.length;
    for (let id = 1; id <= allTileIds; id++) {
      this._pos[id] = tileCenter(id);
    }
  }

  /** Return the tile object for a 1-based tile id (1-40 track, 41-44 ladder dest). */
  getTile(id) {
    return this.tiles.find(t => t.id === id);
  }

  /**
   * Build the ordered array of tile ids that a token steps through
   * when moving `steps` steps clockwise from `startTile`.
   * Does NOT include startTile itself.
   */
  buildPath(startTile, steps) {
    const path = [];
    for (let s = 1; s <= steps; s++) {
      path.push(advanceTile(startTile, s));
    }
    return path;
  }

  /** Kicking is blocked in safe-zone tiles. */
  canKickAt(tileId) {
    return this.getTile(tileId).type !== TILE_TYPE.SAFE_ZONE;
  }

  // ── Spatial queries ────────────────────────────────────────────────────────

  /** All tokens from all players on `tileId`. */
  static tokensOnTile(players, tileId) {
    const out = [];
    for (const p of players) {
      for (const t of p.tokens) {
        if (t.tileId === tileId) out.push({ player: p, token: t });
      }
    }
    return out;
  }

  /** Opponent tokens on `tileId` (excludes `activePlayerIdx`). */
  static opponentTokensOnTile(players, tileId, activePlayerIdx) {
    return Board.tokensOnTile(players, tileId)
      .filter(e => e.player.idx !== activePlayerIdx);
  }

  /**
   * Given a logical canvas point, return the 1-based tile id whose
   * centre is within hit radius, or -1 if none.
   */
  tileAtPoint(cx, cy) {
    // Check track tiles 1-40
    for (let id = 1; id <= CONFIG.TOTAL_TILES; id++) {
      const p = this._pos[id];
      if (hitCircle(cx, cy, p.x, p.y, CONFIG.TILE_RADIUS + 8)) return id;
    }
    // Check ladder destination tiles 41-44
    for (const id of CONFIG.LADDER_DEST_TILES) {
      const p = this._pos[id];
      if (p && hitCircle(cx, cy, p.x, p.y, CONFIG.TILE_RADIUS + 12)) return id;
    }
    return -1;
  }

  // ── Full board rendering (isometric diamond layout) ─────────────────────

  draw(ctx, highlightTiles = [], selectedTile = null) {
    this._drawBoardBG(ctx);
    this._drawConnectors(ctx);
    this._drawTiles(ctx, highlightTiles, selectedTile);
    this._drawLadderDestTiles(ctx, highlightTiles, selectedTile);
    this._drawTileLabels(ctx);
    this._drawCenter(ctx);
  }

  /** Draw the board background image (isometric stone platform). */
  _drawBoardBG(ctx) {
    const img = ASSETS.bg;
    if (!img) return;

    const cx = CONFIG.BOARD_CX;
    const cy = CONFIG.BOARD_CY;

    // Scale background to cover the isometric board area
    const aspect = img.width / img.height;
    const drawW  = 660;
    const drawH  = drawW / aspect;

    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    ctx.restore();
  }

  /** Draw track lines connecting adjacent tiles in isometric path. */
  _drawConnectors(ctx) {
    ctx.save();

    // Outer glow path
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth   = 8;
    ctx.lineJoin    = 'round';
    ctx.beginPath();
    for (let id = 1; id <= CONFIG.TOTAL_TILES; id++) {
      const p = this._pos[id];
      id === 1 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();

    // Inner track line
    ctx.strokeStyle = 'rgba(200,220,255,0.12)';
    ctx.lineWidth   = 2.5;
    ctx.beginPath();
    for (let id = 1; id <= CONFIG.TOTAL_TILES; id++) {
      const p = this._pos[id];
      id === 1 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  _drawTiles(ctx, highlightTiles, selectedTile) {
    const now     = Date.now();
    const TR      = CONFIG.TILE_RADIUS;
    const tileImg = ASSETS.tileBase;
    const hlImg   = ASSETS.highlight;

    for (const tile of this.tiles) {
      const pos  = this._pos[tile.id];
      const isHL = highlightTiles.includes(tile.id);
      const isSel = tile.id === selectedTile;

      // ── Base fill colour ──────────────────────────────────────────────────
      let fill   = TILE_COLORS[tile.type];
      let border = '#2c3e50';
      let lw     = 1.5;

      if (tile.type === TILE_TYPE.SAFE_ZONE && tile.safeOwner >= 0) {
        fill   = rgba(CONFIG.PLAYER_COLORS[tile.safeOwner], 0.85);
        border = CONFIG.PLAYER_COLORS[tile.safeOwner];
        lw     = 2;
      }

      if (isSel) {
        border = '#fff';
        lw     = 3;
      }

      // ── Draw tile: sprite or procedural fallback (NO rotation) ──────────
      if (tileImg) {
        // Draw isometric tile base sprite flat (no rotation)
        const sprW = TR * 2.8;
        const sprH = sprW * (tileImg.height / tileImg.width);
        ctx.save();
        ctx.drawImage(tileImg, pos.x - sprW / 2, pos.y - sprH / 2, sprW, sprH);
        ctx.restore();

        // Color tint overlay
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.roundRect(pos.x - TR, pos.y - TR * 0.7, TR * 2, TR * 1.4, 4);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.restore();

        // Border for selected/highlighted
        if (isSel || isHL) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(pos.x - TR, pos.y - TR * 0.7, TR * 2, TR * 1.4, 4);
          ctx.strokeStyle = isSel ? '#fff' : '#ffee00';
          ctx.lineWidth   = 3;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        // Procedural fallback: isometric diamond shape
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y - TR * 0.7);           // top
        ctx.lineTo(pos.x + TR, pos.y);                  // right
        ctx.lineTo(pos.x, pos.y + TR * 0.7);            // bottom
        ctx.lineTo(pos.x - TR, pos.y);                  // left
        ctx.closePath();
        ctx.fillStyle   = fill;
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth   = lw;
        ctx.stroke();
        ctx.restore();
      }

      // ── Highlight effect (movable tile indicator) ─────────────────────────
      if (isHL) {
        const pulse = 0.55 + 0.45 * Math.sin(now / 180);

        if (hlImg) {
          const hlSz = TR * 2.8 + pulse * 4;
          ctx.save();
          ctx.globalAlpha = 0.7 + 0.3 * pulse;
          ctx.drawImage(hlImg, pos.x - hlSz / 2, pos.y - hlSz / 2, hlSz, hlSz);
          ctx.restore();
        } else {
          ctx.save();
          ctx.shadowColor = '#ffee00';
          ctx.shadowBlur  = 10 + 6 * pulse;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, TR + 3, 0, Math.PI * 2);
          ctx.fillStyle = rgba('#ffee00', 0.15 + 0.12 * pulse);
          ctx.fill();
          ctx.restore();
        }
      }

      // ── Safe zone: coloured player initial ────────────────────────────────
      if (tile.type === TILE_TYPE.SAFE_ZONE && tile.safeOwner >= 0) {
        ctx.save();
        ctx.font         = 'bold 10px GameFont, sans-serif';
        ctx.fillStyle    = '#fff';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor  = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur   = 4;
        ctx.fillText(CONFIG.PLAYER_NAMES[tile.safeOwner][0], pos.x, pos.y);
        ctx.restore();
      }
    }
  }

  _drawTileLabels(ctx) {
    ctx.save();

    for (const tile of this.tiles) {
      const pos = this._pos[tile.id];

      // Tile number — offset above the tile
      drawText(ctx, String(tile.id), pos.x, pos.y - CONFIG.TILE_RADIUS - 6,
        '7px sans-serif', 'rgba(255,255,255,0.35)');

      // Type icon centred on tile
      let icon = '';
      if (tile.type === TILE_TYPE.KC)     icon = '🪜';
      if (tile.type === TILE_TYPE.REWARD) icon = '💎';
      if (icon) {
        ctx.font         = '11px sans-serif';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(icon, pos.x, pos.y);
      }
    }
    ctx.restore();
  }

  /** Draw ladder destination tiles (41-44) at the board center. */
  _drawLadderDestTiles(ctx, highlightTiles, selectedTile) {
    const now = Date.now();
    const TR  = CONFIG.TILE_RADIUS + 4;  // slightly larger than track tiles

    for (const tile of this.tiles) {
      if (tile.type !== TILE_TYPE.LADDER_DEST) continue;

      const pos       = this._pos[tile.id];
      if (!pos) continue;
      const playerIdx = tile.safeOwner;
      const color     = CONFIG.PLAYER_COLORS[playerIdx] || '#e8a0ff';
      const isHL      = highlightTiles.includes(tile.id);
      const isSel     = tile.id === selectedTile;

      // Glowing base
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur  = 12 + (isHL ? 8 : 0);

      // Diamond shape (isometric)
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - TR * 0.8);    // top
      ctx.lineTo(pos.x + TR, pos.y);            // right
      ctx.lineTo(pos.x, pos.y + TR * 0.8);     // bottom
      ctx.lineTo(pos.x - TR, pos.y);            // left
      ctx.closePath();

      ctx.fillStyle   = rgba(color, 0.7);
      ctx.fill();
      ctx.strokeStyle = isSel ? '#fff' : color;
      ctx.lineWidth   = isSel ? 3 : 2;
      ctx.stroke();
      ctx.restore();

      // Inner icon (gate/star)
      ctx.save();
      ctx.font         = '14px sans-serif';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⭐', pos.x, pos.y);
      ctx.restore();

      // Player initial label
      ctx.save();
      ctx.font         = 'bold 8px GameFont, sans-serif';
      ctx.fillStyle    = '#fff';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor  = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur   = 3;
      ctx.fillText(CONFIG.PLAYER_NAMES[playerIdx][0], pos.x, pos.y + TR * 0.8 + 8);
      ctx.restore();

      // Highlight pulse for movable destination
      if (isHL) {
        const pulse = 0.55 + 0.45 * Math.sin(now / 180);
        ctx.save();
        ctx.shadowColor = '#ffee00';
        ctx.shadowBlur  = 14 + 8 * pulse;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, TR + 4, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#ffee00', 0.15 + 0.15 * pulse);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  _drawCenter(ctx) {
    const cx = CONFIG.BOARD_CX;
    const cy = CONFIG.BOARD_CY;

    // Subtle watermark in the board center
    ctx.save();
    ctx.font         = 'bold 24px GameFont, sans-serif';
    ctx.fillStyle    = 'rgba(255,255,255,0.06)';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CCN2', cx, cy - 4);

    ctx.font      = '9px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillText('HOTSEAT', cx, cy + 12);
    ctx.restore();
  }
}
