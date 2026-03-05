// src/ui.js — All screen rendering and UI button handling

'use strict';

// Font shorthand for the imported game font
const GF = 'GameFont, sans-serif';

class UI {
  constructor(canvas, ctx, game, input) {
    this._canvas  = canvas;
    this._ctx     = ctx;
    this._game    = game;
    this._input   = input;
    this._buttons = [];   // [{ id, x, y, w, h, action, disabled }]
  }

  // ── Main per-frame entry ──────────────────────────────────────────────────

  drawAndHandle() {
    const g   = this._game;
    const ctx = this._ctx;
    this._buttons = [];

    this._drawBG(ctx);

    switch (g.state) {
      case GAME_STATE.TITLE:    this._drawTitle(ctx, g);   break;
      case GAME_STATE.SETUP:    this._drawSetup(ctx, g);   break;
      case GAME_STATE.END_GAME: this._drawEndGame(ctx, g); break;
      default:
        if (g.board) {
          this._drawBoard(ctx, g);
          this._drawHUD(ctx, g);
        }
        if (g.state === GAME_STATE.PAUSED) this._drawPause(ctx, g);
        break;
    }

    if (g.debugMode) this._drawDebug(ctx, g);

    // Handle clicks against registered buttons
    const clicks = this._input.drainClicks();
    for (const click of clicks) {
      for (const btn of this._buttons) {
        if (!btn.disabled && hitRect(click.x, click.y, btn.x, btn.y, btn.w, btn.h)) {
          btn.action();
          break;
        }
      }
    }

    // Update cursor
    const hovering = this._buttons.some(
      b => !b.disabled && this._input.hoverRect(b.x, b.y, b.w, b.h)
    );
    this._canvas.style.cursor = hovering ? 'pointer' : 'default';
  }

  // ── Background ────────────────────────────────────────────────────────────

  _drawBG(ctx) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0a1628');
    g.addColorStop(1, '#111f38');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ── TITLE SCREEN ──────────────────────────────────────────────────────────

  _drawTitle(ctx, g) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    const cx = W / 2, cy = H / 2;

    // Decorative glow
    const grd = ctx.createRadialGradient(cx, cy - 40, 10, cx, cy - 40, 280);
    grd.addColorStop(0, 'rgba(231,76,60,0.15)');
    grd.addColorStop(1, 'transparent');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // Character avatars as decoration behind title
    const charSz = 64;
    const charY  = cy - 46;
    const colors = CONFIG.PLAYER_COLORS;
    for (let i = 0; i < 4; i++) {
      const cImg = ASSETS.chars[i];
      if (cImg) {
        const cxOff = cx - 200 + i * 130;
        ctx.save();
        ctx.globalAlpha = 0.2;
        ctx.drawImage(cImg, cxOff - charSz / 2, charY - charSz / 2, charSz, charSz);
        ctx.restore();
      }
    }

    // Title
    ctx.save();
    ctx.shadowColor = '#e74c3c';
    ctx.shadowBlur  = 50;
    drawText(ctx, 'CCN2', cx, cy - 88, `bold 96px ${GF}`, '#fff');
    ctx.restore();

    drawText(ctx, 'HOTSEAT DEMO', cx, cy - 10, `bold 22px ${GF}`, '#e74c3c');
    drawText(ctx, 'Board game of ladders, kicks & luck  ·  2–4 players',
      cx, cy + 26, `14px ${GF}`, '#778899');

    // Start button
    const bx = cx - 90, by = cy + 66, bw = 180, bh = 48;
    const hov = this._input.hoverRect(bx, by, bw, bh);
    drawButton(ctx, 'START', bx, by, bw, bh, hov);
    this._reg('title-start', bx, by, bw, bh, () => g.handleTitleStart());

    // Keyboard hints
    drawText(ctx, 'Space = Roll  ·  Esc = Pause  ·  F1 = Debug',
      cx, H - 22, `11px ${GF}`, '#334');
  }

  // ── SETUP SCREEN ──────────────────────────────────────────────────────────

  _drawSetup(ctx, g) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    const cx = W / 2, cy = H / 2;

    drawText(ctx, 'MATCH SETUP', cx, 72, `bold 34px ${GF}`, '#fff');

    // ── Player count ─────────────────────────────────────────────────────────
    drawText(ctx, 'Number of Players', cx, 138, `14px ${GF}`, '#778899');

    for (let n = 2; n <= 4; n++) {
      const bx  = cx - 150 + (n - 2) * 110, by = 154, bw = 90, bh = 40;
      const sel = g.numPlayers === n;
      const hov = this._input.hoverRect(bx, by, bw, bh);
      drawRoundRect(ctx, bx, by, bw, bh, 8,
        sel ? '#e74c3c' : (hov ? '#2c3e50' : '#1e2d3d'),
        sel ? '#c0392b' : '#3a4a5a', 2);
      drawText(ctx, String(n), bx + bw / 2, by + bh / 2, `bold 20px ${GF}`, '#fff');
      const cap = n;
      this._reg(`np-${n}`, bx, by, bw, bh, () => { g.numPlayers = cap; g.syncPlayerTypes(); });
    }

    // ── Dice mode ─────────────────────────────────────────────────────────────
    drawText(ctx, 'Default Dice Mode', cx, 226, `14px ${GF}`, '#778899');

    const modes = [DICE_MODE.SINGLE, DICE_MODE.DOUBLE];
    const modeLabel = [
      ['SINGLE', '1d6 · Simple'],
      ['DOUBLE', '2d6 · Total steps · Doubles = Extra Turn'],
    ];
    modes.forEach((m, i) => {
      const bx  = cx - 120 + i * 130, by = 242, bw = 120, bh = 40;
      const sel = g.diceMode === m;
      const hov = this._input.hoverRect(bx, by, bw, bh);
      drawRoundRect(ctx, bx, by, bw, bh, 8,
        sel ? '#e74c3c' : (hov ? '#2c3e50' : '#1e2d3d'),
        sel ? '#c0392b' : '#3a4a5a', 2);
      drawText(ctx, modeLabel[i][0], bx + bw / 2, by + bh / 2 - 5,
        `bold 13px ${GF}`, '#fff');
      drawText(ctx, modeLabel[i][1], bx + bw / 2, by + bh / 2 + 10,
        `9px ${GF}`, sel ? '#ffccc9' : '#667');
      const cap = m;
      this._reg(`dm-${m}`, bx, by, bw, bh, () => { g.diceMode = cap; });
    });

    // ── Player Types (avatar + Human/AI toggle + difficulty) ─────────────────
    this._drawPlayerTypeSelectors(ctx, g, cx, 304);

    // ── KC Goal reminder ──────────────────────────────────────────────────────
    drawText(ctx, `Goal: Reach ${CONFIG.LADDER_WIN} KC then enter ladder destination!`,
      cx, 530, `12px ${GF}`, '#445');

    // ── Start button ──────────────────────────────────────────────────────────
    const bx = cx - 100, by = 548, bw = 200, bh = 48;
    const hov = this._input.hoverRect(bx, by, bw, bh);
    drawButton(ctx, 'START MATCH', bx, by, bw, bh, hov);
    this._reg('setup-start', bx, by, bw, bh,
      () => g.handleSetupStart(g.numPlayers, g.diceMode, g.playerTypes));

    // Back button
    const rbx = cx - 50, rby = 602, rbw = 100, rbh = 28;
    const rhov = this._input.hoverRect(rbx, rby, rbw, rbh);
    drawRoundRect(ctx, rbx, rby, rbw, rbh, 6,
      rhov ? '#2c3e50' : '#1e2d3d', '#3a4a5a', 1.5);
    drawText(ctx, '← Back', rbx + rbw / 2, rby + rbh / 2, `12px ${GF}`, '#aaa');
    this._reg('setup-back', rbx, rby, rbw, rbh, () => g.handleRestart());
  }

  // ── Player Type Selectors (Setup Screen) ─────────────────────────────────

  _drawPlayerTypeSelectors(ctx, g, cx, startY) {
    const n = g.numPlayers;
    const colW = 120;           // width per player column
    const totalW = n * colW;
    const baseX = cx - totalW / 2;

    for (let i = 0; i < n; i++) {
      const px = baseX + i * colW + colW / 2; // column center X
      const pt = g.playerTypes[i] || { type: 'human' };
      const pc = CONFIG.PLAYER_COLORS[i];
      let y = startY;

      // ── Character avatar ──────────────────────────────────────────────────
      const charImg = ASSETS.chars[i];
      if (charImg) {
        const avSz = 48;
        ctx.save();
        ctx.shadowColor = pc;
        ctx.shadowBlur = 8;
        ctx.drawImage(charImg, px - avSz / 2, y, avSz, avSz);
        ctx.restore();
      } else {
        drawCircle(ctx, px, y + 24, 18, pc, '#fff', 2);
      }
      y += 56;

      // ── Player name ───────────────────────────────────────────────────────
      const displayName = pt.type === 'ai'
        ? `${CONFIG.PLAYER_NAMES[i]} AI`
        : CONFIG.PLAYER_NAMES[i];
      drawText(ctx, displayName, px, y, `bold 12px ${GF}`, pc);
      y += 18;

      // ── Human / AI toggle button ──────────────────────────────────────────
      const tbw = 100, tbh = 28;
      const tbx = px - tbw / 2, tby = y;
      const isAI = pt.type === 'ai';
      const tHov = this._input.hoverRect(tbx, tby, tbw, tbh);

      drawRoundRect(ctx, tbx, tby, tbw, tbh, 6,
        isAI ? '#2c4a2c' : (tHov ? '#2c3e50' : '#1e2d3d'),
        isAI ? '#2ecc71' : '#3a4a5a', 1.5);
      const typeLabel = isAI ? '🤖 AI' : '👤 Human';
      drawText(ctx, typeLabel, px, tby + tbh / 2, `bold 11px ${GF}`, '#fff');

      const capI = i;
      this._reg(`pt-${i}`, tbx, tby, tbw, tbh, () => {
        g.togglePlayerType(capI);
        playSound('button');
      });
      y += 36;

      // ── AI Difficulty selector (only shown for AI players) ────────────────
      if (isAI) {
        const level = pt.level || 'MEDIUM';
        const diffColors = { EASY: '#3498db', MEDIUM: '#f39c12', HARD: '#e74c3c' };
        const diffLabels = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };

        const dbw = 90, dbh = 24;
        const dbx = px - dbw / 2, dby = y;
        const dHov = this._input.hoverRect(dbx, dby, dbw, dbh);
        const dCol = diffColors[level];

        drawRoundRect(ctx, dbx, dby, dbw, dbh, 5,
          dHov ? rgba(dCol, 0.3) : rgba(dCol, 0.15),
          dCol, 1.5);
        drawText(ctx, diffLabels[level], px, dby + dbh / 2,
          `bold 10px ${GF}`, dCol);

        this._reg(`diff-${i}`, dbx, dby, dbw, dbh, () => {
          g.cycleAIDifficulty(capI);
          playSound('button');
        });
        y += 30;

        // Hint text
        drawText(ctx, '(click to cycle)', px, y, `9px ${GF}`, '#445');
      }
    }
  }

  // ── IN-GAME: BOARD + HUD ─────────────────────────────────────────────────

  _drawBoard(ctx, g) {
    const hl  = g.state === GAME_STATE.MOVE ? g.highlightTiles : [];
    const sel = g.selectedToken ? g.selectedToken.destTile : null;
    g.board.draw(ctx, hl, sel);

    // Tokens
    for (const player of g.players) {
      for (const token of player.tokens) {
        const isMovable  = g.state === GAME_STATE.MOVE &&
                           g.movableTokens.some(m => m.token === token);
        const isSelected = !!(g.selectedToken && g.selectedToken.token === token);
        token.draw(ctx, isMovable, isSelected);
      }
    }

  }

  // ── HUD ───────────────────────────────────────────────────────────────────

  _drawHUD(ctx, g) {
    const hx = CONFIG.HUD_X + 6;
    const hy = 8;
    const hw = CONFIG.LOGICAL_W - hx - 8;
    const hh = CONFIG.LOGICAL_H - 16;

    // Panel background
    drawRoundRect(ctx, hx, hy, hw, hh, 14,
      'rgba(8,16,30,0.90)', 'rgba(255,255,255,0.07)', 1);

    let y = hy + 14;

    // ── 1. State banner ───────────────────────────────────────────────────────
    const stateStr = this._stateLabel(g);
    drawRoundRect(ctx, hx + 8, y, hw - 16, 28, 7,
      rgba(g.curPlayer.color, 0.22), g.curPlayer.color, 1.5);
    drawText(ctx, stateStr, hx + hw / 2, y + 14, `bold 12px ${GF}`, '#fff');
    y += 36;

    // ── 2. Current player indicator (with character avatar) ───────────────────
    const curCharImg = ASSETS.chars[g.curPlayerIdx];
    if (curCharImg) {
      const avSz = 30;
      ctx.save();
      ctx.shadowColor = g.curPlayer.color;
      ctx.shadowBlur  = 6;
      ctx.drawImage(curCharImg, hx + 6, y - 4, avSz, avSz);
      ctx.restore();
      drawText(ctx, `${g.curPlayer.name}'s Turn`, hx + 42, y + 10,
        `bold 15px ${GF}`, '#fff', 'left');
    } else {
      drawCircle(ctx, hx + 22, y + 10, 12, g.curPlayer.color, '#fff', 2);
      drawText(ctx, `${g.curPlayer.name}'s Turn`, hx + 40, y + 10,
        `bold 15px ${GF}`, '#fff', 'left');
    }
    // Gate open indicator
    if (g.curPlayer.gateOpen) {
      const gateImg = ASSETS.gate;
      if (gateImg) {
        ctx.drawImage(gateImg, hx + hw - 30, y - 2, 24, 24);
      } else {
        drawText(ctx, '🔓', hx + hw - 20, y + 10, '18px sans-serif', '#fff');
      }
    }
    y += 28;

    // Extra turn indicator
    if (g.curPlayer.extraTurn) {
      const etx = hx + 8, etw = hw - 16;
      drawRoundRect(ctx, etx, y, etw, 20, 5, rgba('#f1c40f', 0.2), '#f1c40f', 1);
      drawText(ctx, '★ Extra Turn queued!', etx + etw / 2, y + 10,
        `bold 11px ${GF}`, '#f4d03f');
      y += 26;
    }

    // ── 3. DICE SECTION ───────────────────────────────────────────────────────
    y += 4;
    this._drawSeparator(ctx, hx, hw, y); y += 12;
    drawText(ctx, 'DICE', hx + hw / 2, y, `bold 11px ${GF}`, '#556677');
    y += 16;

    // Switch dice mode button (only available in WAIT_PLAYER)
    const inWait  = g.state === GAME_STATE.WAIT_PLAYER;
    const modeStr = g.diceMode === DICE_MODE.SINGLE
      ? '⚂ SINGLE (1d6)'
      : '⚄⚄ DOUBLE (2d6)';
    const btnBg   = g.diceMode === DICE_MODE.DOUBLE ? '#2c4a2c' : '#1e2d40';
    const btnBd   = g.diceMode === DICE_MODE.DOUBLE ? '#2ecc71' : '#3498db';
    const modeBx  = hx + 8, modeBy = y, modeBw = hw - 16, modeBh = 26;
    const modeHov = this._input.hoverRect(modeBx, modeBy, modeBw, modeBh);
    drawRoundRect(ctx, modeBx, modeBy, modeBw, modeBh, 6,
      (inWait && modeHov) ? '#2c3e50' : btnBg, btnBd, 1.5);
    drawText(ctx, modeStr, modeBx + modeBw / 2, modeBy + modeBh / 2,
      `bold 11px ${GF}`, inWait ? '#fff' : '#667');
    if (inWait) {
      this._reg('toggle-dice', modeBx, modeBy, modeBw, modeBh,
        () => g.handleToggleDiceMode());
    }
    y += 32;

    // Dice faces (with sprite images or Unicode fallback)
    if (g.diceRolling) {
      // Scramble animation — use dice sprite if available
      const diceRollImg = ASSETS.dice[0];
      if (diceRollImg) {
        const shake = Math.sin(Date.now() / 40) * 4;
        const dSz = 48;
        ctx.save();
        ctx.translate(hx + hw / 2 + shake, y + 20);
        ctx.rotate(Math.sin(Date.now() / 80) * 0.3);
        ctx.drawImage(diceRollImg, -dSz / 2, -dSz / 2, dSz, dSz);
        ctx.restore();
      } else {
        drawText(ctx, this._dieFace(g._diceAnim), hx + hw / 2, y + 20,
          '38px sans-serif', '#fff');
      }
      y += 50;
    } else if (g.diceA > 0) {
      if (g.diceMode === DICE_MODE.SINGLE) {
        ctx.save();
        ctx.shadowColor = '#f4d03f';
        ctx.shadowBlur  = 12;
        this._drawDieValue(ctx, g.diceA, hx + hw / 2, y + 20, 44, true);
        ctx.restore();
        y += 52;
      } else {
        // Two dice side-by-side
        const dy = y + 22;
        [g.diceA, g.diceB].forEach((val, i) => {
          const dx = hx + 34 + i * (hw / 2 - 14);
          ctx.save();
          ctx.shadowColor = '#f4d03f'; ctx.shadowBlur = 8;
          this._drawDieValue(ctx, val, dx, dy, 40, true);
          ctx.restore();
        });
        // Total label
        const total = g.diceA + g.diceB;
        drawText(ctx, `${g.diceA} + ${g.diceB} = ${total}`, hx + hw / 2, y + 50,
          `bold 12px ${GF}`, '#f4d03f');
        y += 58;
      }
    } else {
      drawText(ctx, '—', hx + hw / 2, y + 18, `20px ${GF}`, '#334');
      y += 44;
    }

    // Roll Dice button (with btn_roll sprite or text fallback)
    if (inWait) {
      const rbx = hx + 8, rby = y, rbw = hw - 16, rbh = 38;
      const rhov = this._input.hoverRect(rbx, rby, rbw, rbh);
      const rollImg = ASSETS.btnRoll;

      if (rollImg) {
        // Sprite-based roll button
        const btnSz = 42;
        const btnCx = hx + hw / 2;
        const scale = rhov ? 1.12 : 1.0;
        ctx.save();
        ctx.translate(btnCx, rby + rbh / 2);
        ctx.scale(scale, scale);
        ctx.shadowColor = '#e74c3c';
        ctx.shadowBlur  = rhov ? 18 : 8;
        ctx.drawImage(rollImg, -btnSz / 2, -btnSz / 2, btnSz, btnSz);
        ctx.restore();
        drawText(ctx, 'Roll [Space]', btnCx + btnSz / 2 + 8, rby + rbh / 2,
          `bold 12px ${GF}`, rhov ? '#fff' : '#aab', 'left');
      } else {
        drawButton(ctx, 'Roll Dice  [Space]', rbx, rby, rbw, rbh, rhov);
      }
      this._reg('roll-btn', rbx, rby, rbw, rbh, () => g.handleRollDice());
      y += 46;
    }

    // Pause button
    const pauseStates = [
      GAME_STATE.WAIT_PLAYER, GAME_STATE.MOVE,
      GAME_STATE.ROLL_DICE,
    ];
    if (pauseStates.includes(g.state)) {
      const pbx = hx + 8, pby = y, pbw = hw - 16, pbh = 26;
      const phov = this._input.hoverRect(pbx, pby, pbw, pbh);
      drawRoundRect(ctx, pbx, pby, pbw, pbh, 6,
        phov ? '#2c3e50' : '#1a2535', '#3a4a5a', 1);
      drawText(ctx, 'Pause  [Esc]', pbx + pbw / 2, pby + pbh / 2,
        `12px ${GF}`, '#667');
      this._reg('pause-btn', pbx, pby, pbw, pbh, () => g.handlePauseToggle());
      y += 34;
    }

    // ── 4. LADDER POINTS TABLE ────────────────────────────────────────────────
    y += 4;
    this._drawSeparator(ctx, hx, hw, y); y += 12;
    drawText(ctx, 'LADDER POINTS', hx + hw / 2, y, `bold 11px ${GF}`, '#556677');
    y += 18;

    const sorted = g.players.slice().sort((a, b) => b.ladderPoint - a.ladderPoint);
    for (const p of sorted) {
      const isCur   = p.idx === g.curPlayerIdx;
      const frac    = Math.min(p.ladderPoint / CONFIG.LADDER_WIN, 1);
      const charImg = ASSETS.chars[p.idx];
      const rowX    = hx + 10;

      // Row highlight for current player
      if (isCur) {
        drawRoundRect(ctx, rowX - 2, y - 2, hw - 16, 30, 4,
          rgba(p.color, 0.1), p.color, 1);
      }

      // Mini character avatar or colour dot
      if (charImg) {
        ctx.drawImage(charImg, rowX, y - 2, 22, 22);
      } else {
        drawCircle(ctx, rowX + 8, y + 10, 6, p.color, null);
      }

      // Gate open badge
      if (p.gateOpen) {
        const gImg = ASSETS.gate;
        if (gImg) {
          ctx.drawImage(gImg, rowX + 22, y, 16, 16);
        } else {
          drawText(ctx, '🔓', rowX + 24, y + 10, '10px sans-serif', '#fff');
        }
      }

      // Name
      const nameX = charImg ? rowX + 24 : rowX + 26;
      drawText(ctx, p.name, nameX + (p.gateOpen ? 16 : 0), y + 10, `12px ${GF}`, '#ccc', 'left');

      // KC value (right-aligned)
      drawText(ctx, `${p.ladderPoint} KC`, hx + hw - 14, y + 10,
        `bold 11px ${GF}`, isCur ? p.color : '#667', 'right');

      // Per-token KC breakdown
      const tkA = p.tokens[0].carriedKC, tkB = p.tokens[1].carriedKC;
      drawText(ctx, `A:${tkA}  B:${tkB}`, hx + hw - 14, y + 22,
        `9px ${GF}`, '#556', 'right');

      // Progress bar
      const barW = Math.round((hw - 28) * frac);
      const barY = y + 30;
      drawRoundRect(ctx, rowX, barY, hw - 28, 5, 2, '#1a2535', null);
      if (barW > 0) drawRoundRect(ctx, rowX, barY, barW, 5, 2, p.color, null);

      y += 42;
    }

    // ── 5. MESSAGE LOG ────────────────────────────────────────────────────────
    y += 4;
    this._drawSeparator(ctx, hx, hw, y); y += 10;
    drawText(ctx, 'LOG', hx + hw / 2, y, `10px ${GF}`, '#334');
    y += 14;

    const shown = g.log.slice(0, 6);
    for (const entry of shown) {
      const alpha = clamp(entry.ttl / 2, 0.15, 1);
      ctx.globalAlpha = alpha;
      drawWrappedText(ctx, entry.text, hx + 10, y, hw - 18,
        entry.color, `10px ${GF}`, 13);
      y += 26;
      ctx.globalAlpha = 1;
    }

    // ── Bottom: Tile legend ───────────────────────────────────────────────────
    const legendY = hy + hh - 34;
    drawText(ctx, '🪜 +100 KC    💎 +Diamonds    🔒 Safe Zone',
      hx + hw / 2, legendY, `9px ${GF}`, '#33445566');
    drawText(ctx, `Turn ${g.curTurn}  ·  Goal: ${CONFIG.LADDER_WIN} KC`,
      hx + hw / 2, legendY + 16, `9px ${GF}`, '#334');
  }

  // ── PAUSE OVERLAY ─────────────────────────────────────────────────────────

  _drawPause(ctx, g) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, W, H);

    const pw = 320, ph = 220;
    const px = (W - pw) / 2, py = (H - ph) / 2;
    drawRoundRect(ctx, px, py, pw, ph, 18, '#0a1628', '#e74c3c', 2);

    drawText(ctx, 'PAUSED', W / 2, py + 52, `bold 30px ${GF}`, '#fff');

    // Resume
    const rx = W / 2 - 100, ry = py + 96, rw = 200, rh = 42;
    const rhov = this._input.hoverRect(rx, ry, rw, rh);
    drawButton(ctx, 'Resume  [Esc]', rx, ry, rw, rh, rhov);
    this._reg('resume', rx, ry, rw, rh, () => g.handlePauseToggle());

    // Quit to title
    const qx = W / 2 - 100, qy = py + 150, qw = 200, qh = 36;
    const qhov = this._input.hoverRect(qx, qy, qw, qh);
    drawRoundRect(ctx, qx, qy, qw, qh, 8,
      qhov ? '#6d1111' : '#3d0a0a', '#c0392b', 1.5);
    drawText(ctx, 'Quit to Title', qx + qw / 2, qy + qh / 2,
      `13px ${GF}`, '#fff');
    this._reg('quit', qx, qy, qw, qh, () => g.handleRestart());
  }

  // ── END GAME SCREEN ───────────────────────────────────────────────────────

  _drawEndGame(ctx, g) {
    const W = CONFIG.LOGICAL_W, H = CONFIG.LOGICAL_H;
    const cx = W / 2;

    const ranks  = g.getRankings();
    const winner = ranks[0];

    // Glow backdrop
    const grd = ctx.createRadialGradient(cx, 100, 0, cx, 100, 350);
    grd.addColorStop(0, rgba(winner.color, 0.18));
    grd.addColorStop(1, 'transparent');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // Winner banner with character avatar
    const winCharImg = ASSETS.chars[winner.idx];
    if (winCharImg) {
      const avSz = 80;
      ctx.save();
      ctx.shadowColor = winner.color;
      ctx.shadowBlur  = 30;
      ctx.drawImage(winCharImg, cx - avSz / 2, 20, avSz, avSz);
      ctx.restore();
    }

    const bannerY = winCharImg ? 114 : 72;
    ctx.save();
    ctx.shadowColor = winner.color;
    ctx.shadowBlur  = 60;
    drawText(ctx, 'WINNER!', cx, bannerY, `bold 44px ${GF}`, '#f4d03f');
    ctx.restore();
    drawText(ctx, winner.name, cx, bannerY + 46, `bold 30px ${GF}`, winner.color);
    drawText(ctx, `${winner.ladderPoint} KC — Gate Opened!`,
      cx, bannerY + 76, `15px ${GF}`, rgba(winner.color, 0.8));

    // Rankings panel
    const tw = 460, th = ranks.length * 58 + 44;
    const topY = winCharImg ? bannerY + 96 : 178;
    const tx = cx - tw / 2, ty = topY;
    drawRoundRect(ctx, tx, ty, tw, th, 14,
      'rgba(8,16,30,0.92)', 'rgba(255,255,255,0.08)', 1);
    drawText(ctx, 'Final Rankings', cx, ty + 22, `bold 14px ${GF}`, '#778899');

    ranks.forEach((p, i) => {
      const rowY = ty + 40 + i * 58;
      const medal = ['🥇', '🥈', '🥉', '4th'][i] || '';
      const rankCharImg = ASSETS.chars[p.idx];

      // Row bg for winner
      if (i === 0) {
        drawRoundRect(ctx, tx + 8, rowY, tw - 16, 52, 8,
          rgba(p.color, 0.1), p.color, 1);
      }

      drawText(ctx, medal, tx + 30, rowY + 20, '22px sans-serif', '#fff');

      // Character avatar or colour circle
      if (rankCharImg) {
        ctx.drawImage(rankCharImg, tx + 48, rowY + 2, 36, 36);
      } else {
        drawCircle(ctx, tx + 64, rowY + 20, 12, p.color, '#fff', 2);
      }

      drawText(ctx, p.name, tx + 90, rowY + 20, `bold 16px ${GF}`, '#fff', 'left');
      drawText(ctx, `${p.ladderPoint} KC`, tx + tw - 20, rowY + 14,
        `bold 15px ${GF}`, p.color, 'right');
      drawText(ctx, `${p.diamonds} 💎`, tx + tw - 20, rowY + 32,
        `11px ${GF}`, '#667', 'right');

      // Progress bar
      const barW = Math.round((tw - 110) * Math.min(p.ladderPoint / CONFIG.LADDER_WIN, 1));
      drawRoundRect(ctx, tx + 90, rowY + 38, tw - 110, 6, 3, '#1a2535', null);
      if (barW > 0) drawRoundRect(ctx, tx + 90, rowY + 38, barW, 6, 3, p.color, null);
    });

    drawText(ctx, `Total turns played: ${g.curTurn}`,
      cx, ty + th + 12, `12px ${GF}`, '#445');

    // Restart button
    const bx = cx - 100, by = ty + th + 30, bw = 200, bh = 48;
    const hov = this._input.hoverRect(bx, by, bw, bh);
    drawButton(ctx, 'Play Again', bx, by, bw, bh, hov);
    this._reg('restart', bx, by, bw, bh, () => g.handleRestart());
  }

  // ── DEBUG OVERLAY ─────────────────────────────────────────────────────────

  _drawDebug(ctx, g) {
    const lines = [
      `FPS: ${g.fps}`,
      `State: ${g.state}`,
      `Turn: ${g.curTurn}`,
      `Player[${g.curPlayerIdx}]: ${g.curPlayer ? g.curPlayer.name : '-'}`,
      `DiceMode: ${g.diceMode}`,
      `DiceA:${g.diceA} B:${g.diceB} Chosen:${g.chosenDie}`,
    ];
    if (g.players.length) {
      for (const p of g.players) {
        for (const t of p.tokens) {
          lines.push(`${p.name}.T${t.id} → tile${t.tileId}  tKC:${t.carriedKC}  totalKC:${p.ladderPoint}  gate:${p.gateOpen}`);
        }
      }
    }

    const pad = 8, lh = 15, w = 310;
    const h   = lines.length * lh + pad * 2;
    drawRoundRect(ctx, 2, 2, w, h, 5, 'rgba(0,0,0,0.80)', '#00ff00', 1);
    ctx.font         = '10px monospace';
    ctx.fillStyle    = '#00ff00';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => ctx.fillText(l, pad + 2, pad + i * lh));
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  _reg(id, x, y, w, h, action, disabled = false) {
    this._buttons.push({ id, x, y, w, h, action, disabled });
  }

  /**
   * Draw a die value at (cx,cy) using dice sprite image or Unicode fallback.
   * @param {number} sz   display size
   * @param {boolean} glow  apply golden glow
   */
  _drawDieValue(ctx, value, cx, cy, sz, glow) {
    const diceImg = ASSETS.dice[0]; // 3D dice sprite
    if (diceImg) {
      ctx.save();
      if (glow) { ctx.shadowColor = '#f4d03f'; ctx.shadowBlur = 14; }
      ctx.drawImage(diceImg, cx - sz / 2, cy - sz / 2, sz, sz);
      ctx.restore();
      // Overlay the number
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur  = 4;
      drawText(ctx, String(value), cx, cy + 1, `bold ${Math.round(sz * 0.45)}px ${GF}`, '#fff');
      ctx.restore();
    } else {
      drawText(ctx, this._dieFace(value), cx, cy,
        `${sz}px sans-serif`, glow ? '#f4d03f' : '#fff');
    }
  }

  _dieFace(n) {
    const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    return faces[clamp(n, 1, 6) - 1] ?? '?';
  }

  _stateLabel(g) {
    const isAI = g.curPlayer && g.curPlayer.isAI;

    switch (g.state) {
      case GAME_STATE.WAIT_PLAYER:
        return isAI ? '🤖 AI Turn — Roll the Dice' : '🎯 Your Turn — Roll the Dice';
      case GAME_STATE.AI_THINKING:
        return `🤖 AI Thinking…`;
      case GAME_STATE.ROLL_DICE:
        return isAI ? '🤖 Rolling…' : '🎲 Rolling…';
      case GAME_STATE.MOVE:
        return isAI ? '🤖 AI is deciding move…' : '🚀 Select Token to Move';
      case GAME_STATE.LAND_RESOLUTION: return '⚡ Resolving…';
      case GAME_STATE.END_TURN:        return '⏳ End of Turn…';
      default: return g.state;
    }
  }

  _drawSeparator(ctx, hx, hw, y) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.moveTo(hx + 12, y);
    ctx.lineTo(hx + hw - 12, y);
    ctx.stroke();
    ctx.restore();
  }
}
