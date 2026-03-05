// src/rules.js — CONFIG object and all constant definitions
// Numeric values not explicitly stated in GDD are documented in README.md

'use strict';

const CONFIG = {
  // ── Canvas / rendering ────────────────────────────────────────────────────
  LOGICAL_W: 1136,
  LOGICAL_H: 640,

  // ── Board geometry (isometric diamond layout) ────────────────────────────
  BOARD_CX:    365,   // isometric board centre X (logical px)
  BOARD_CY:    320,   // isometric board centre Y
  BOARD_R:     280,   // approximate bounding radius for background sizing
  TILE_RADIUS:  22,   // visual tile half-size (isometric)
  TOKEN_RADIUS:  8,   // token circle radius (canvas fallback)

  // ── Layout ────────────────────────────────────────────────────────────────
  HUD_X: 748,         // HUD panel left edge

  // ── Board tiles ───────────────────────────────────────────────────────────
  TOTAL_TILES: 40,       // tiles on the circular track (1-40)
  // Safe zones at 1-based tile IDs matching player order (GDD §3.1)
  SAFE_ZONE_TILES:  [1, 11, 21, 31],
  // KC tiles (grant KC on landing) – 8 tiles, evenly distributed
  KC_TILES:         [5, 10, 15, 20, 25, 30, 35, 40],
  // Reward tiles (grant diamonds on landing) – 12 tiles
  REWARD_TILES:     [3, 7, 9, 13, 17, 19, 23, 27, 29, 33, 37, 39],
  // Remaining 16 tiles are EMPTY
  // Ladder destination tiles at board center (one per player)
  LADDER_DEST_TILES: [41, 42, 43, 44],  // Green, Red, Blue, Yellow
  // Which track tile each player enters the ladder from (their safe zone)
  LADDER_ENTRY_TILES: [1, 11, 21, 31],  // same as safe zones

  // ── Players ───────────────────────────────────────────────────────────────
  TOKENS_PER_PLAYER: 2,
  MIN_PLAYERS:       2,
  MAX_PLAYERS:       4,
  // Colour order: GREEN, RED, BLUE, YELLOW (GDD §9 ARR_COLOR)
  PLAYER_COLORS:     ['#2ecc71', '#e74c3c', '#3498db', '#f1c40f'],
  PLAYER_NAMES:      ['Green',   'Red',     'Blue',    'Yellow'],
  // 1-based safe-zone tile for each player index (GDD §6.1)
  PLAYER_SAFE_TILES: [1, 11, 21, 31],

  // ── Win condition ─────────────────────────────────────────────────────────
  LADDER_WIN: 600,    // KC threshold → gate opens → player wins (GDD §2.1)

  // ── Dice ─────────────────────────────────────────────────────────────────
  DICE_SIDES:         6,
  MAX_EXTRA_PER_TURN: 1,  // doubles grant exactly 1 extra turn (GDD §3.1)

  // ── Scoring defaults (not specified in GDD) ───────────────────────────────
  LADDER_POINTS_PER_LANDING: 100, // KC gained per LADDER tile landing [default]
  REWARD_DIAMOND_BASE:        10, // diamonds per REWARD tile landing [default]

  // ── Animation (not specified in GDD) ─────────────────────────────────────
  TOKEN_MOVE_SPEED:   5,    // tiles per second [default]
  DICE_ROLL_DURATION: 700,  // ms for dice scramble animation [default]
  END_TURN_DELAY:     600,  // ms pause before advancing to next turn [default]
};

// ── Tile type constants ───────────────────────────────────────────────────────
const TILE_TYPE = Object.freeze({
  SAFE_ZONE:   'SAFE_ZONE',
  KC:          'KC',          // grants KC on landing (was LADDER)
  REWARD:      'REWARD',
  EMPTY:       'EMPTY',
  LADDER_DEST: 'LADDER_DEST', // destination tile at board center (41-44)
});

// ── Game state constants ──────────────────────────────────────────────────────
const GAME_STATE = Object.freeze({
  TITLE:           'TITLE',
  SETUP:           'SETUP',
  WAIT_PLAYER:     'WAIT_PLAYER',
  AI_THINKING:     'AI_THINKING',
  ROLL_DICE:       'ROLL_DICE',
  MOVE:            'MOVE',
  LAND_RESOLUTION: 'LAND_RESOLUTION',
  END_TURN:        'END_TURN',
  END_GAME:        'END_GAME',
  PAUSED:          'PAUSED',
});

// ── Dice mode constants ───────────────────────────────────────────────────────
const DICE_MODE = Object.freeze({
  SINGLE: 'SINGLE',
  DOUBLE: 'DOUBLE',
});

// ── Tile colour palette ───────────────────────────────────────────────────────
const TILE_COLORS = Object.freeze({
  [TILE_TYPE.SAFE_ZONE]:   '#5dade2',
  [TILE_TYPE.KC]:          '#f4d03f',
  [TILE_TYPE.REWARD]:      '#58d68d',
  [TILE_TYPE.EMPTY]:       '#4a5568',
  [TILE_TYPE.LADDER_DEST]: '#e8a0ff',
});

// ── Build canonical tile definitions (1-based IDs) ────────────────────────────
function buildTileDefinitions() {
  const defs = [];
  // Track tiles 1-40
  for (let id = 1; id <= CONFIG.TOTAL_TILES; id++) {
    let type = TILE_TYPE.EMPTY;
    if      (CONFIG.SAFE_ZONE_TILES.includes(id)) type = TILE_TYPE.SAFE_ZONE;
    else if (CONFIG.KC_TILES.includes(id))        type = TILE_TYPE.KC;
    else if (CONFIG.REWARD_TILES.includes(id))    type = TILE_TYPE.REWARD;

    const safeOwner = type === TILE_TYPE.SAFE_ZONE
      ? CONFIG.PLAYER_SAFE_TILES.indexOf(id)
      : -1;

    defs.push({ id, type, safeOwner });
  }
  // Ladder destination tiles 41-44 (at board center)
  for (let i = 0; i < CONFIG.LADDER_DEST_TILES.length; i++) {
    defs.push({
      id:        CONFIG.LADDER_DEST_TILES[i],
      type:      TILE_TYPE.LADDER_DEST,
      safeOwner: i,  // player index who owns this destination
    });
  }
  return defs;
}

const TILE_DEFS = buildTileDefinitions();

// ── Isometric tile positions (extracted from map.csd) ───────────────────────
// Raw CSD positions: { csdX, csdY (bottom-left origin) } for tiles 1-40
// These are transformed to canvas coordinates by buildIsoPositions() in utils.js
const ISO_TILE_RAW = [
  /*  1 */ { x: 465.46, y:  89.05 },
  /*  2 */ { x: 525.20, y: 124.56 },
  /*  3 */ { x: 582.76, y: 162.54 },
  /*  4 */ { x: 639.28, y: 201.10 },
  /*  5 */ { x: 696.24, y: 232.00 },
  /*  6 */ { x: 754.15, y: 199.13 },
  /*  7 */ { x: 813.33, y: 161.12 },
  /*  8 */ { x: 871.69, y: 122.91 },
  /*  9 */ { x: 931.84, y:  88.00 },
  /* 10 */ { x:1003.35, y: 114.49 },
  /* 11 */ { x:1041.38, y: 162.53 },
  /* 12 */ { x: 984.86, y: 199.04 },
  /* 13 */ { x: 926.51, y: 235.91 },
  /* 14 */ { x: 868.71, y: 272.87 },
  /* 15 */ { x: 811.26, y: 310.86 },
  /* 16 */ { x: 869.77, y: 347.51 },
  /* 17 */ { x: 927.73, y: 383.86 },
  /* 18 */ { x: 984.89, y: 420.77 },
  /* 19 */ { x:1039.33, y: 458.34 },
  /* 20 */ { x:1003.38, y: 507.40 },
  /* 21 */ { x: 935.00, y: 533.28 },
  /* 22 */ { x: 872.97, y: 498.93 },
  /* 23 */ { x: 814.97, y: 463.02 },
  /* 24 */ { x: 757.10, y: 426.19 },
  /* 25 */ { x: 696.82, y: 390.11 },
  /* 26 */ { x: 635.85, y: 426.70 },
  /* 27 */ { x: 576.67, y: 464.25 },
  /* 28 */ { x: 516.54, y: 499.36 },
  /* 29 */ { x: 457.89, y: 533.91 },
  /* 30 */ { x: 385.91, y: 506.93 },
  /* 31 */ { x: 344.81, y: 463.02 },
  /* 32 */ { x: 399.78, y: 423.91 },
  /* 33 */ { x: 457.46, y: 386.52 },
  /* 34 */ { x: 515.27, y: 348.85 },
  /* 35 */ { x: 571.98, y: 310.63 },
  /* 36 */ { x: 516.87, y: 272.00 },
  /* 37 */ { x: 459.90, y: 232.90 },
  /* 38 */ { x: 401.34, y: 195.97 },
  /* 39 */ { x: 347.26, y: 159.00 },
  /* 40 */ { x: 386.50, y: 112.35 },
  // Ladder destination tiles at board center (from map.csd)
  /* 41 (Green)  */ { x: 614.81, y: 274.34 },
  /* 42 (Red)    */ { x: 777.25, y: 275.58 },
  /* 43 (Blue)   */ { x: 783.92, y: 380.39 },
  /* 44 (Yellow) */ { x: 601.68, y: 386.11 },
];

// Isometric transform parameters
const ISO_BOARD = Object.freeze({
  scale:  0.85,   // Scale CSD coords to fit DEMO board area
  cx:     365,    // DEMO board center X
  cy:     320,    // DEMO board center Y
  csdCx:  693,    // CSD board center X
  csdCy:  330,    // CSD board center Y (in canvas top-left coords)
});
