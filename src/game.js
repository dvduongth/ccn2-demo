// src/game.js — Complete game state machine (hotseat, client-only)

'use strict';

class Game {
  constructor() {
    this.state     = GAME_STATE.TITLE;
    this.prevState = null;     // snapshot before pause

    // ── Setup choices ─────────────────────────────────────────────────────────
    this.numPlayers = 2;
    this.diceMode   = DICE_MODE.SINGLE;
    this.playerTypes = this._defaultPlayerTypes(2);

    // ── Match runtime ─────────────────────────────────────────────────────────
    this.players      = [];
    this.board        = null;
    this.curPlayerIdx = 0;
    this.curTurn      = 1;

    // ── Dice phase ────────────────────────────────────────────────────────────
    this.diceA       = 0;
    this.diceB       = 0;
    this.chosenDie   = 0;
    this.diceRolling = false;
    this._diceTimer  = 0;      // ms remaining for scramble animation
    this._diceAnim   = 0;      // scrambled display value

    // ── AI thinking ────────────────────────────────────────────────────────────
    this._aiThinkingTimer = 0; // ms remaining for AI thinking delay
    this._aiChosenDiceMode = null; // AI-selected dice mode during thinking

    // ── Move phase ────────────────────────────────────────────────────────────
    this.movableTokens  = [];   // [{ player, token, destTile, path }]
    this.selectedToken  = null;
    this.highlightTiles = [];
    this._animEntry     = null; // entry whose token is currently animating
    this._landedToken   = null; // token that just finished moving

    // ── Land resolution ───────────────────────────────────────────────────────
    this._effects     = [];
    this._effectTimer = 0;

    // ── End-turn delay ────────────────────────────────────────────────────────
    this._endTurnTimer = 0;

    // ── UI event log ─────────────────────────────────────────────────────────
    this.log = [];              // [{ text, color, ttl }]

    // ── Debug ─────────────────────────────────────────────────────────────────
    this.debugMode = false;
    this.fps       = 0;
    this._fpsTimer = 0;
    this._fpsCount = 0;
  }

  // ── Accessors ────────────────────────────────────────────────────────────────

  get curPlayer() { return this.players[this.curPlayerIdx]; }

  getRankings() {
    return this.players.slice().sort((a, b) => b.ladderPoint - a.ladderPoint);
  }

  // ── Frame update ─────────────────────────────────────────────────────────────

  update(dt, input) {
    this._tickFPS(dt);
    this._tickLog(dt);

    switch (this.state) {
      case GAME_STATE.TITLE:           this._titleUpdate(dt, input);          break;
      case GAME_STATE.SETUP:           this._setupUpdate(dt, input);          break;
      case GAME_STATE.WAIT_PLAYER:     this._waitPlayerUpdate(dt, input);     break;
      case GAME_STATE.AI_THINKING:     this._aiThinkingUpdate(dt, input);     break;
      case GAME_STATE.ROLL_DICE:       this._rollDiceUpdate(dt, input);       break;
      case GAME_STATE.MOVE:            this._moveUpdate(dt, input);           break;
      case GAME_STATE.LAND_RESOLUTION: this._landResolutionUpdate(dt, input); break;
      case GAME_STATE.END_TURN:        this._endTurnUpdate(dt, input);        break;
      case GAME_STATE.END_GAME:        this._endGameUpdate(dt, input);        break;
      case GAME_STATE.PAUSED:          this._pausedUpdate(dt, input);         break;
    }
  }

  // ── Internal helpers ─────────────────────────────────────────────────────────

  _go(newState) {
    this.prevState = this.state;
    this.state     = newState;
  }

  _log(text, color = '#ddd') {
    this.log.unshift({ text, color, ttl: 5 });
    if (this.log.length > 8) this.log.length = 8;
  }

  _tickLog(dt) {
    this.log.forEach(e => e.ttl -= dt);
    this.log = this.log.filter(e => e.ttl > 0);
  }

  _tickFPS(dt) {
    this._fpsCount++;
    this._fpsTimer += dt;
    if (this._fpsTimer >= 0.5) {
      this.fps       = Math.round(this._fpsCount / this._fpsTimer);
      this._fpsCount = 0;
      this._fpsTimer = 0;
    }
  }

  _pColor() { return this.curPlayer ? this.curPlayer.color : '#fff'; }

  _defaultPlayerTypes(n) {
    return Array.from({ length: n }, () => ({ type: 'human' }));
  }

  /** Ensure playerTypes array stays in sync when numPlayers changes. */
  syncPlayerTypes() {
    while (this.playerTypes.length < this.numPlayers) {
      this.playerTypes.push({ type: 'human' });
    }
    this.playerTypes.length = this.numPlayers;
  }

  /** Toggle player slot between human and AI. */
  togglePlayerType(idx) {
    if (idx < 0 || idx >= this.numPlayers) return;
    const cur = this.playerTypes[idx];
    if (cur.type === 'human') {
      this.playerTypes[idx] = { type: 'ai', level: 'MEDIUM' };
    } else {
      this.playerTypes[idx] = { type: 'human' };
    }
  }

  /** Cycle AI difficulty for a player slot. */
  cycleAIDifficulty(idx) {
    if (idx < 0 || idx >= this.numPlayers) return;
    const cur = this.playerTypes[idx];
    if (cur.type !== 'ai') return;
    const levels = ['EASY', 'MEDIUM', 'HARD'];
    const curIdx = levels.indexOf(cur.level);
    cur.level = levels[(curIdx + 1) % levels.length];
  }

  // ── TITLE ────────────────────────────────────────────────────────────────────

  _titleUpdate(dt, input) {
    const keys = input.drainKeys();
    for (const k of keys) {
      if (k === 'F1') this.debugMode = !this.debugMode;
    }
    // NOTE: do NOT drain clicks here — ui.js button handler consumes them
  }

  handleTitleStart() {
    playSound('button');
    this._go(GAME_STATE.SETUP);
  }

  // ── SETUP ────────────────────────────────────────────────────────────────────

  _setupUpdate(dt, input) { input.drainKeys(); }

  handleSetupStart(numPlayers, diceMode, playerTypes) {
    playSound('button');
    this.numPlayers = numPlayers;
    this.diceMode   = diceMode;
    this.playerTypes = playerTypes || Array(numPlayers).fill({ type: 'human' });
    this._initMatch();
    this._go(GAME_STATE.WAIT_PLAYER);
    this._log(`Game start! ${numPlayers} players · dice: ${diceMode}`, '#f4d03f');
    this._log(`${this.curPlayer.name}'s turn.`, this._pColor());
  }

  // ── MATCH INIT ───────────────────────────────────────────────────────────────

  _initMatch() {
    this.players = [];
    for (let i = 0; i < this.numPlayers; i++) {
      const playerInfo = this.playerTypes[i] || { type: 'human' };
      let name = CONFIG.PLAYER_NAMES[i];
      let options = {};

      if (playerInfo.type === 'ai') {
        // Generate AI name based on difficulty
        const colorNames = ['Green', 'Red', 'Blue', 'Yellow'];
        const difficulty = playerInfo.level || 'EASY';
        const emojis = { EASY: '🤖', MEDIUM: '🧠', HARD: '💀' };
        name = `${emojis[difficulty]} ${difficulty} Bot ${colorNames[i]}`;
        options = {
          isAI: true,
          aiLevel: difficulty,
          aiName: name
        };
      }

      this.players.push(new Player(i, name, options));
    }
    this.board        = new Board();
    this.curPlayerIdx = 0;
    this.curTurn      = 1;
    this.diceA        = 0;
    this.diceB        = 0;
    this.chosenDie    = 0;
    this.movableTokens  = [];
    this.selectedToken  = null;
    this.highlightTiles = [];
    this._animEntry     = null;
    this._landedToken   = null;
    this._effects       = [];
    this.log            = [];
  }

  // ── WAIT_PLAYER ──────────────────────────────────────────────────────────────

  _waitPlayerUpdate(dt, input) {
    const keys = input.drainKeys();
    for (const k of keys) {
      if (k === 'Space')  this.handleRollDice();
      if (k === 'Escape') this._togglePause();
      if (k === 'F1')     this.debugMode = !this.debugMode;
    }
    // Clicks consumed by UI buttons

    // ── AI Auto-roll ─────────────────────────────────────────────────────────────
    if (this.curPlayer.isAI) {
      this._go(GAME_STATE.AI_THINKING);
      this._aiThinkingTimer = BotController.getDelayMs(this.curPlayer.aiLevel);
      this._aiChosenDiceMode = BotController.decideDiceMode(this.curPlayer, this);
      this._log(`🤖 ${this.curPlayer.name} is thinking...`, '#888');
    }
  }

  // ── AI_THINKING ──────────────────────────────────────────────────────────────

  _aiThinkingUpdate(dt, input) {
    input.drainKeys();
    this._aiThinkingTimer -= dt * 1000;

    if (this._aiThinkingTimer > 0) return;

    // Determine what phase we're resuming to
    const prevState = this.prevState;

    if (prevState === GAME_STATE.WAIT_PLAYER) {
      // Resuming from WAIT_PLAYER - auto roll dice
      this.diceMode = this._aiChosenDiceMode || DICE_MODE.SINGLE;
      this._go(GAME_STATE.ROLL_DICE);
      this._diceTimer  = CONFIG.DICE_ROLL_DURATION;
      this.diceRolling = true;
      this._diceAnim   = rollDie(CONFIG.DICE_SIDES);
      playSound(this.diceMode === DICE_MODE.DOUBLE ? 'roll_double' : 'roll_single');
      this._log(`🤖 ${this.curPlayer.name} rolls…`, this._pColor());
    } else if (prevState === GAME_STATE.MOVE) {
      // Resuming from MOVE - auto-select and execute best move
      const bestMove = BotController.decideMove(this.curPlayer, this);
      if (bestMove) {
        this._go(GAME_STATE.MOVE);  // transition back so _moveUpdate drives the animation
        this._executeMove(bestMove);
      } else {
        // No valid moves - skip turn
        this._beginEndTurn();
      }
    }
  }

  /** Toggle dice mode (SINGLE ↔ DOUBLE) – only allowed before rolling. */
  handleToggleDiceMode() {
    if (this.state !== GAME_STATE.WAIT_PLAYER) return;
    this.diceMode = (this.diceMode === DICE_MODE.SINGLE)
      ? DICE_MODE.DOUBLE
      : DICE_MODE.SINGLE;
    playSound('button');
    this._log(`Dice mode: ${this.diceMode}`, '#aaa');
  }

  handleRollDice() {
    if (this.state !== GAME_STATE.WAIT_PLAYER) return;
    this._go(GAME_STATE.ROLL_DICE);
    this._diceTimer  = CONFIG.DICE_ROLL_DURATION;
    this.diceRolling = true;
    this._diceAnim   = rollDie(CONFIG.DICE_SIDES);
    playSound(this.diceMode === DICE_MODE.DOUBLE ? 'roll_double' : 'roll_single');
    this._log(`${this.curPlayer.name} rolls…`, this._pColor());
  }

  // ── ROLL_DICE ────────────────────────────────────────────────────────────────

  _rollDiceUpdate(dt, input) {
    input.drainKeys();
    this._diceTimer -= dt * 1000;
    this._diceAnim   = rollDie(CONFIG.DICE_SIDES);  // visual scramble

    if (this._diceTimer > 0) return;

    // Finalise dice values
    this.diceRolling = false;
    this.diceA = rollDie(CONFIG.DICE_SIDES);
    this.diceB = (this.diceMode === DICE_MODE.DOUBLE) ? rollDie(CONFIG.DICE_SIDES) : 0;

    // Doubles grant 1 extra turn (GDD §3.1, maxExtraPerTurn: 1)
    if (this.diceMode === DICE_MODE.DOUBLE && this.diceA === this.diceB) {
      if (!this.curPlayer.extraTurnUsed) {
        this.curPlayer.extraTurn = true;
        this._log(
          `🎲 Doubles! ${this.diceA}–${this.diceB} · Extra turn granted!`,
          '#f4d03f'
        );
      } else {
        this._log(`Doubles (${this.diceA}–${this.diceB}), but extra turn already used.`, '#888');
      }
    }

    if (this.diceMode === DICE_MODE.SINGLE) {
      this.chosenDie = this.diceA;
      this._log(`Rolled ${this.diceA}.`, this._pColor());
      this._enterMove(this.diceA);
    } else {
      const total = this.diceA + this.diceB;
      this.chosenDie = total;
      this._log(`Rolled ${this.diceA} + ${this.diceB} = ${total} steps.`, this._pColor());
      this._enterMove(total);
    }
  }

  // ── MOVE ─────────────────────────────────────────────────────────────────────

  _enterMove(steps) {
    this.movableTokens  = [];
    this.highlightTiles = [];
    this.selectedToken  = null;

    const player = this.curPlayer;

    const mySafeZone = CONFIG.PLAYER_SAFE_TILES[player.idx];

    for (const token of player.tokens) {
      const ladderDestId = CONFIG.LADDER_DEST_TILES[player.idx];

      // ── Gate open + already on safe zone → ONLY ladder dest ─────────────
      if (player.gateOpen && token.tileId === mySafeZone) {
        this.movableTokens.push({
          player, token,
          destTile: ladderDestId,
          path:     [ladderDestId],
          isLadderMove: true,
        });
        continue; // no normal track move allowed
      }

      // Normal track movement
      let path     = this.board.buildPath(token.tileId, steps);
      let destTile = path[path.length - 1];

      // ── Gate open + path crosses own safe zone → go to ladder dest ──────
      if (player.gateOpen && token.tileId !== mySafeZone) {
        const safeIdx = path.indexOf(mySafeZone);
        if (safeIdx !== -1) {
          // Path up to tile before safe zone, then redirect to ladder dest
          path     = [...path.slice(0, safeIdx), ladderDestId];
          destTile = ladderDestId;
          this.movableTokens.push({
            player, token, destTile, path,
            isLadderMove: true,
          });
          continue; // forced ladder move, no normal option
        }
      }

      // Block move if own other token is already on destTile (unless safe zone)
      const siblingOnDest = player.tokens.some(
        t => t !== token && t.tileId === destTile
      );
      if (!siblingOnDest || CONFIG.SAFE_ZONE_TILES.includes(destTile)) {
        this.movableTokens.push({ player, token, destTile, path });
      }
    }

    this.highlightTiles = this.movableTokens.map(m => m.destTile);

    // De-duplicate highlight list (both tokens might land on the same tile)
    this.highlightTiles = [...new Set(this.highlightTiles)];

    if (this.movableTokens.length === 0) {
      this._log('No movable tokens. Skipping turn.', '#aaa');
      this._beginEndTurn();
      return;
    }

    this._go(GAME_STATE.MOVE);
    this._log(
      `${player.name}: click token or destination. (${steps} steps)`,
      this._pColor()
    );
  }

  _moveUpdate(dt, input) {
    const keys = input.drainKeys();
    for (const k of keys) {
      if (k === 'Escape') this._togglePause();
      if (k === 'F1')     this.debugMode = !this.debugMode;
    }

    // Split clicks: board area (x < HUD_X) for tile/token selection;
    // HUD area returned to queue for UI button handler
    const all   = input.drainClicks();
    const hud   = all.filter(c => c.x >= CONFIG.HUD_X);
    const board = all.filter(c => c.x <  CONFIG.HUD_X);
    input.returnClicks(hud);

    // ── AI Auto-move ────────────────────────────────────────────────────────────
    if (this.curPlayer.isAI && !this._animEntry && this.movableTokens.length > 0) {
      // Add thinking delay for move decision
      this._go(GAME_STATE.AI_THINKING);
      this._aiThinkingTimer = BotController.getDelayMs(this.curPlayer.aiLevel);
      this._log(`🤖 ${this.curPlayer.name} is deciding move…`, this._pColor());
      return;
    }

    if (!this._animEntry) {
      for (const c of board) this._handleMoveClick(c.x, c.y);
    }

    // Advance token animation
    if (this._animEntry) {
      const done = this._animEntry.token.updateAnim(dt);
      if (done) {
        this._landedToken = this._animEntry.token;
        this._animEntry   = null;
        this._beginLandResolution();
      }
    }
  }

  _handleMoveClick(cx, cy) {
    // 1. Did the player click on a movable token?
    for (const entry of this.movableTokens) {
      const t   = entry.token;
      const off = t._offset;
      const tx  = t.anim.drawX + off.dx;
      const ty  = t.anim.drawY + off.dy;
      if (hitCircle(cx, cy, tx, ty, CONFIG.TOKEN_RADIUS + 12)) {
        this.selectedToken  = entry;
        this.highlightTiles = [entry.destTile];
        this._log(
          `Token ${String.fromCharCode(65 + t.id)} selected → tile ${entry.destTile}.`,
          '#ccc'
        );
        return;
      }
    }

    // 2. Did the player click on a highlighted destination tile?
    const tileId = this.board.tileAtPoint(cx, cy);
    if (tileId !== -1 && this.highlightTiles.includes(tileId)) {
      // Prefer the already-selected token if its destination matches
      if (this.selectedToken && this.selectedToken.destTile === tileId) {
        this._executeMove(this.selectedToken);
        return;
      }
      const matches = this.movableTokens.filter(m => m.destTile === tileId);
      if (matches.length === 1) {
        this._executeMove(matches[0]);
      } else if (matches.length > 1) {
        // Ambiguous: select first, prompt again
        this.selectedToken  = matches[0];
        this.highlightTiles = [matches[0].destTile];
        this._log('Multiple tokens can reach that tile. Click again to confirm.', '#ccc');
      }
    }
  }

  _executeMove(entry) {
    this.selectedToken  = null;
    this.highlightTiles = [];

    // ── DOUBLE dice penalty: moving token loses 50% carried KC ────────────
    if (this.diceMode === DICE_MODE.DOUBLE && entry.token.carriedKC > 0) {
      const lost = entry.token.loseHalfKC();
      const label = String.fromCharCode(65 + entry.token.id);
      this._log(
        `⚠️ DOUBLE penalty: ${this.curPlayer.name} token ${label} loses ${lost} KC (now ${entry.token.carriedKC})`,
        '#e67e22'
      );
    }

    this._animEntry     = entry;
    entry.token.startAnim(entry.path);
    playSound('step');
    const destLabel = entry.isLadderMove
      ? `ladder destination (${CONFIG.PLAYER_NAMES[this.curPlayer.idx]})`
      : `tile ${entry.destTile}`;
    this._log(
      `${this.curPlayer.name} moves token ${String.fromCharCode(65 + entry.token.id)
      } → ${destLabel}.`,
      this._pColor()
    );
  }

  // ── LAND_RESOLUTION ──────────────────────────────────────────────────────────

  _beginLandResolution() {
    this._go(GAME_STATE.LAND_RESOLUTION);
    this._effects     = [];
    this._effectTimer = 0;

    const token  = this._landedToken;
    if (!token) { this._beginEndTurn(); return; }

    const tile   = this.board.getTile(token.tileId);
    const player = this.curPlayer;

    // ── KC tile: award KC to the landing token ─────────────────────────────
    if (tile.type === TILE_TYPE.KC) {
      this._effects.push(() => {
        const pts = CONFIG.LADDER_POINTS_PER_LANDING;
        token.addKC(pts);
        player.checkGate();
        playSound('accumulate');
        const label = String.fromCharCode(65 + token.id);
        this._log(
          `🪜 ${player.name} token ${label} +${pts} KC! (total: ${player.ladderPoint}/${CONFIG.LADDER_WIN})`,
          '#f4d03f'
        );
        if (player.gateOpen) {
          playSound('gate');
          this._log(`🔓 ${player.name}'s gate is open! Move to safe zone to enter ladder.`, '#f4d03f');
        }
      });
    }

    // ── REWARD tile: award diamonds ──────────────────────────────────────────
    if (tile.type === TILE_TYPE.REWARD) {
      this._effects.push(() => {
        const d = tile.diamonds;
        player.addDiamonds(d);
        playSound('diamond');
        this._log(`💎 ${player.name} collected ${d} diamonds.`, '#58d68d');
      });
    }

    // ── LADDER_DEST tile: player wins! ────────────────────────────────────────
    if (tile.type === TILE_TYPE.LADDER_DEST && tile.safeOwner === player.idx) {
      this._effects.push(() => {
        playSound('win');
        this._log(
          `🏆 ${player.name} reached the ladder destination and wins!`,
          '#f4d03f'
        );
        this._go(GAME_STATE.END_GAME);
      });
    }

    // ── Kick opponents (only on track tiles, not ladder dest) ────────────────
    if (token.tileId <= CONFIG.TOTAL_TILES && this.board.canKickAt(token.tileId)) {
      const opps = Board.opponentTokensOnTile(this.players, token.tileId, player.idx);
      for (const { player: oppPlayer, token: oppToken } of opps) {
        const op = oppPlayer, ot = oppToken;
        this._effects.push(() => {
          const safeId = CONFIG.PLAYER_SAFE_TILES[op.idx];
          ot.tileId      = safeId;
          ot.anim.active = false;
          ot.snapToTile();
          playSound('kick');
          this._log(
            `💥 ${player.name} kicked ${op.name}'s token back to safe zone!`,
            '#e74c3c'
          );
        });
      }
    }

    this._effectTimer = 0.12;
    this._pumpEffect();
  }

  _pumpEffect() {
    if (this._effects.length === 0) {
      if (this.state === GAME_STATE.LAND_RESOLUTION) this._beginEndTurn();
      return;
    }
    const fn = this._effects.shift();
    fn();
    if (this.state === GAME_STATE.END_GAME) return;
    this._effectTimer = 0.18;
  }

  _landResolutionUpdate(dt, input) {
    input.drainKeys();
    this._effectTimer -= dt;
    if (this._effectTimer <= 0) this._pumpEffect();
  }

  // ── END_TURN ─────────────────────────────────────────────────────────────────

  _beginEndTurn() {
    this._go(GAME_STATE.END_TURN);
    this._endTurnTimer = CONFIG.END_TURN_DELAY / 1000;
  }

  _endTurnUpdate(dt, input) {
    input.drainKeys();
    this._endTurnTimer -= dt;
    if (this._endTurnTimer <= 0) this._advanceTurn();
  }

  _advanceTurn() {
    // Extra turn from doubles (maxExtraPerTurn: 1)
    if (this.curPlayer.extraTurn) {
      this.curPlayer.extraTurn     = false;
      this.curPlayer.extraTurnUsed = true;
      this.curTurn++;
      this._log(`${this.curPlayer.name} takes an extra turn!`, '#f4d03f');
      this._go(GAME_STATE.WAIT_PLAYER);
      return;
    }

    // Reset extra-turn tracking, pass to next player
    this.curPlayer.extraTurnUsed = false;
    this.diceA = 0; this.diceB = 0; this.chosenDie = 0;
    this._diceUsedA = false; this._diceUsedB = false;
    this.curPlayerIdx = (this.curPlayerIdx + 1) % this.numPlayers;
    this.curTurn++;
    this._go(GAME_STATE.WAIT_PLAYER);
    this._log(`${this.curPlayer.name}'s turn.`, this._pColor());
  }

  // ── END_GAME ─────────────────────────────────────────────────────────────────

  _endGameUpdate(dt, input) {
    const keys = input.drainKeys();
    for (const k of keys) {
      if (k === 'F1') this.debugMode = !this.debugMode;
    }
    // Clicks consumed by UI restart button
  }

  handleRestart() {
    playSound('button');
    // Full reset to title
    this.state     = GAME_STATE.TITLE;
    this.prevState = null;
    this.players      = [];
    this.board        = null;
    this.log          = [];
    this.numPlayers   = 2;
    this.playerTypes  = this._defaultPlayerTypes(2);
    this.diceMode     = DICE_MODE.SINGLE;
    this.diceA        = 0; this.diceB = 0; this.chosenDie = 0;
    this.diceRolling  = false;
    this.curPlayerIdx = 0;
    this.curTurn      = 1;
    this.movableTokens  = [];
    this.selectedToken  = null;
    this.highlightTiles = [];
    this._animEntry     = null;
    this._landedToken   = null;
    this._effects       = [];
  }

  // ── PAUSED ────────────────────────────────────────────────────────────────────

  _togglePause() {
    const ingame = [
      GAME_STATE.WAIT_PLAYER, GAME_STATE.ROLL_DICE,
      GAME_STATE.MOVE,
      GAME_STATE.LAND_RESOLUTION, GAME_STATE.END_TURN,
    ];
    if (this.state === GAME_STATE.PAUSED) {
      this.state = this.prevState || GAME_STATE.WAIT_PLAYER;
    } else if (ingame.includes(this.state)) {
      playSound('button');
      this._go(GAME_STATE.PAUSED);
    }
  }

  handlePauseToggle() { this._togglePause(); }

  _pausedUpdate(dt, input) {
    const keys = input.drainKeys();
    for (const k of keys) {
      if (k === 'Escape') this._togglePause();
      if (k === 'F1')     this.debugMode = !this.debugMode;
    }
    // Clicks consumed by UI
  }
}
