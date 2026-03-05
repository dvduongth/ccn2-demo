// src/ai.js — AI opponent decision system for CCN2 Demo

'use strict';

/**
 * BotController handles all AI decision-making for the CCN2 demo game.
 * Provides three difficulty levels with different strategic behaviors.
 */
class BotController {
  /**
   * Decide dice mode (SINGLE or DOUBLE) for the AI player
   * @param {Player} player - The AI player
   * @param {Game} game - Current game instance
   * @returns {string} DICE_MODE.SINGLE or DICE_MODE.DOUBLE
   */
  static decideDiceMode(player, game) {
    const difficulty = player.aiLevel;

    switch (difficulty) {
      case 'EASY': {
        // Easy: Random mode (slight preference for SINGLE)
        return Math.random() < 0.4 ? DICE_MODE.DOUBLE : DICE_MODE.SINGLE;
      }

      case 'MEDIUM': {
        // Medium: Prefer SINGLE for stability, occasionally DOUBLE for extra turn
        if (player.extraTurnUsed) {
          return DICE_MODE.SINGLE;
        }
        // Avoid DOUBLE when tokens carry lots of KC (penalty = 50% loss)
        const maxKC_m = Math.max(...player.tokens.map(t => t.carriedKC));
        if (maxKC_m >= 200) return DICE_MODE.SINGLE;
        // 30% chance to use DOUBLE (for potential extra turn)
        return Math.random() < 0.3 ? DICE_MODE.DOUBLE : DICE_MODE.SINGLE;
      }

      case 'HARD': {
        // Hard: Strategic choice based on board state
        if (player.extraTurnUsed) {
          return DICE_MODE.SINGLE;
        }

        // Avoid DOUBLE when tokens carry significant KC (penalty = 50% loss per move)
        const maxKC_h = Math.max(...player.tokens.map(t => t.carriedKC));
        if (maxKC_h >= 150) return DICE_MODE.SINGLE;

        // If near KC tiles or opponent is close to winning, prefer DOUBLE
        const tiles = player.tokens.map(t => t.tileId);
        const nearKCTile = tiles.some(tileId => {
          const distToNextKC = this._distanceToNextKCTile(tileId);
          return distToNextKC <= 6; // Within 6 tiles of a KC tile
        });

        const someoneCloseToWin = game.players.some(p => {
          if (p === player) return false;
          return p.ladderPoint >= 500; // Close to winning
        });

        if (nearKCTile || someoneCloseToWin) {
          return Math.random() < 0.6 ? DICE_MODE.DOUBLE : DICE_MODE.SINGLE;
        }

        // Default to SINGLE for safety
        return DICE_MODE.SINGLE;
      }

      default:
        return DICE_MODE.SINGLE;
    }
  }

  /**
   * Decide which token to move and where
   * @param {Player} player - The AI player
   * @param {Game} game - Current game instance
   * @returns {Object|null} Move entry or null if no moves possible
   */
  static decideMove(player, game) {
    const difficulty = player.aiLevel;
    const moves = game.movableTokens || [];

    if (moves.length === 0) return null;

    // Evaluate all possible moves and score them
    const scoredMoves = moves.map(move => ({
      move,
      score: this._evaluateMove(player, move, game, difficulty)
    }));

    // Sort by score (highest first)
    scoredMoves.sort((a, b) => b.score - a.score);

    // Add randomness based on difficulty
    switch (difficulty) {
      case 'EASY': {
        // Easy: 60% randomness, pick from top 3 moves
        const topMoves = scoredMoves.slice(0, Math.min(3, scoredMoves.length));
        const randomIndex = Math.floor(Math.random() * topMoves.length);
        return topMoves[randomIndex].move;
      }

      case 'MEDIUM': {
        // Medium: 80% strategic, sometimes picks 2nd best
        if (Math.random() < 0.2 && scoredMoves.length > 1) {
          return scoredMoves[1].move;
        }
        return scoredMoves[0].move;
      }

      case 'HARD': {
        // Hard: Always pick best move
        return scoredMoves[0].move;
      }

      default:
        return scoredMoves[0].move;
    }
  }

  /**
   * Evaluate a single move and return a score
   * Higher scores = better moves
   * @param {Player} player - The AI player
   * @param {Object} move - Move entry {token, destTile, path, isLadderMove}
   * @param {Game} game - Current game instance
   * @param {string} difficulty - AI difficulty level
   * @returns {number} Score for this move
   */
  static _evaluateMove(player, move, game, difficulty) {
    let score = 0;
    const { token, destTile, isLadderMove } = move;

    // Base score for making a move
    score += 10;

    // ── Ladder Destination ─────────────────────────────────────────────────────
    if (isLadderMove) {
      // Moving to ladder destination is the best move if gate is open
      score += 1000;
      return score; // No other factors matter if you can win
    }

    // ── KC Tile Priority ───────────────────────────────────────────────────────
    if (CONFIG.KC_TILES.includes(destTile)) {
      score += 150;

      // Extra points if this grants enough KC to open the gate
      // In DOUBLE mode, account for the 50% penalty before landing
      const effectiveKC = game.diceMode === DICE_MODE.DOUBLE
        ? player.ladderPoint - Math.floor(token.carriedKC / 2)
        : player.ladderPoint;
      if (effectiveKC < CONFIG.LADDER_WIN &&
          effectiveKC + CONFIG.LADDER_POINTS_PER_LANDING >= CONFIG.LADDER_WIN) {
        score += 200; // Critical for opening gate
      }
    }

    // ── Reward Tile Priority ───────────────────────────────────────────────────
    const tile = game.board.getTile(destTile);
    if (tile.type === TILE_TYPE.REWARD) {
      score += 50;
      score += tile.diamonds * 2; // More diamonds = better
    }

    // ── Safe Zone Management ───────────────────────────────────────────────────
    if (CONFIG.SAFE_ZONE_TILES.includes(token.tileId) && !player.gateOpen) {
      // Don't leave safe zone if gate isn't open (unless forced)
      score -= 100;
    }

    if (CONFIG.SAFE_ZONE_TILES.includes(destTile) && !player.gateOpen) {
      // Good to stay in or return to safe zone
      score += 60;
    }

    // ── Opponent Avoidance (Medium/Hard only) ──────────────────────────────────
    if (difficulty !== 'EASY') {
      const opponentsOnTile = Board.opponentTokensOnTile(game.players, destTile, player.idx);
      if (opponentsOnTile.length > 0 && !CONFIG.SAFE_ZONE_TILES.includes(destTile)) {
        // Moving to a tile with opponents (non-safe zone) = risk of getting kicked
        score -= 80;

        // If moving from a safe zone, penalty is even higher
        if (CONFIG.SAFE_ZONE_TILES.includes(token.tileId)) {
          score -= 120;
        }
      }
    }

    // ── Distance-based Strategy (Hard only) ────────────────────────────────────
    if (difficulty === 'HARD') {
      // Prefer moves that progress toward KC tiles
      const currentDist = this._distanceToNextKCTile(token.tileId);
      const newDist = this._distanceToNextKCTile(destTile);

      if (newDist < currentDist) {
        score += 40; // Getting closer to KC
      } else if (newDist > currentDist + 3) {
        score -= 30; // Moving away from KC
      }

      // Prefer staying on or moving toward ladder entry tiles
      const ladderEntryDist = Math.min(...CONFIG.PLAYER_SAFE_TILES.map(entry => {
        return this._distanceOnTrack(token.tileId, entry);
      }));

      const newLadderEntryDist = Math.min(...CONFIG.PLAYER_SAFE_TILES.map(entry => {
        return this._distanceOnTrack(destTile, entry);
      }));

      if (newLadderEntryDist < ladderEntryDist) {
        score += 30;
      }
    }

    // ── DOUBLE penalty awareness ──────────────────────────────────────────────
    if (game.diceMode === DICE_MODE.DOUBLE && token.carriedKC > 0) {
      // Penalize moving tokens with high KC (they'll lose 50%)
      const potentialLoss = Math.floor(token.carriedKC / 2);
      if (difficulty === 'HARD') {
        score -= potentialLoss * 0.5; // Strong penalty
      } else if (difficulty === 'MEDIUM') {
        score -= potentialLoss * 0.3; // Moderate penalty
      }
    }

    // ── Randomness (Easy/Medium only) ─────────────────────────────────────────
    if (difficulty === 'EASY') {
      score += Math.random() * 20 - 10; // ±10 random
    } else if (difficulty === 'MEDIUM') {
      score += Math.random() * 8 - 4; // ±4 random
    }

    return score;
  }

  /**
   * Get thinking delay in milliseconds based on AI level
   * @param {string} level - AI difficulty level ('EASY', 'MEDIUM', 'HARD')
   * @returns {number} Delay in milliseconds
   */
  static getDelayMs(level) {
    switch (level) {
      case 'EASY':
        return 500 + Math.random() * 300; // 500-800ms

      case 'MEDIUM':
        return 800 + Math.random() * 400; // 800-1200ms

      case 'HARD':
        return 1200 + Math.random() * 300; // 1200-1500ms

      default:
        return 800;
    }
  }

  /**
   * Calculate distance to the next KC tile from current position
   * @param {number} currentTile - Current tile ID
   * @returns {number} Distance to next KC tile
   */
  static _distanceToNextKCTile(currentTile) {
    const kcTiles = CONFIG.KC_TILES;
    const current = currentTile;

    // Find the next KC tile clockwise
    for (let i = 0; i < kcTiles.length; i++) {
      const kcTile = kcTiles[i];
      if (kcTile > current) {
        return kcTile - current;
      }
    }

    // If no KC tile ahead in the list, wrap around to first KC tile
    return (CONFIG.TOTAL_TILES - current) + kcTiles[0];
  }

  /**
   * Calculate distance on track from tile A to tile B (clockwise)
   * @param {number} fromTile - Starting tile ID
   * @param {number} toTile - Target tile ID
   * @returns {number} Distance in tiles
   */
  static _distanceOnTrack(fromTile, toTile) {
    if (toTile > fromTile) {
      return toTile - fromTile;
    } else {
      return (CONFIG.TOTAL_TILES - fromTile) + toTile;
    }
  }
}