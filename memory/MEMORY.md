# CCN2 DEMO — Project Memory

## Project
Client-only HTML5 Canvas hotseat demo of CCN2 board game.
Working dir: `D:/PROJECT/CCN2/DEMO/`

## File Structure
- `index.html` + `style.css` — shell + styling (@font-face GameFont)
- `src/rules.js` — CONFIG (1136×640, BOARD_CX=370 CY=320 R=245), TILE_TYPE, GAME_STATE, DICE_MODE, TILE_DEFS
- `src/utils.js` — math, canvas helpers, sound manager (playSound)
- `src/entities.js` — Token (image+circle draw, animation), Player (KC/diamonds/gateOpen)
- `src/board.js` — Board class: 40 tiles on circle, canKickAt, buildPath, full rendering
- `src/input.js` — InputHandler (mouse/touch/keyboard → logical coords)
- `src/game.js` — Game state machine (TITLE/SETUP/WAIT_PLAYER/ROLL_DICE/CHOOSE_DIE/MOVE/LAND_RESOLUTION/END_TURN/END_GAME/PAUSED)
- `src/ui.js` — UI class: all screens + HUD. `GF` = 'GameFont, sans-serif' shorthand
- `src/main.js` — ASSETS global, preloadAssets(), canvas resize, rAF loop

## Key Defaults (not in GDD)
- LADDER_POINTS_PER_LANDING: 100 (6 landings = 600 KC win)
- TOKEN_MOVE_SPEED: 5 tiles/sec
- DICE_ROLL_DURATION: 700ms
- END_TURN_DELAY: 600ms

## Asset Paths (relative to DEMO/)
- Font: `../clientccn2/res/fonts/font_game_bold.ttf`
- Tokens: `../clientccn2/res/high/game/token/token_small_{color}.png`
- Sounds: `../clientccn2/res/audio/sound/sound_*.mp3`
- All assets have canvas fallbacks if missing

## Key Architecture
- Script load order MUST be: rules → utils → entities → board → input → game → ui → main
- ASSETS global defined in main.js (before game loop starts)
- HUD_X = 748 (board area: 0-748, HUD: 748-1136)
- Board circle tiles: R=245 from (370,320), 40 tiles equally spaced
- Wins: 600 KC (land on LADDER tile; gate opens automatically)
- Extra turns: DOUBLE mode doubles (same number) → extraTurn flag, max 1/turn

## Simplifications (documented in README)
- No Ladder Lane / Final Tile — win = 600 KC
- No skill cards, round events, diamond theft
- No server, no AI, hotseat only
