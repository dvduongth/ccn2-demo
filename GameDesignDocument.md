# Game Design Document — CCN2

> **Version**: 2.0 (Cross Ludo Edition — 600KC Gate Rule)
> **Engine**: Cocos2d-x (JavaScript client) + Server-Authoritative Backend
> **Genre**: Multiplayer Online Board Game (2–4 players)

---

## Table of Contents

1. [Game Overview](#1-game-overview)
2. [Board Design](#2-board-design)
3. [Core Rules & Turn Flow](#3-core-rules--turn-flow)
4. [Win / Lose Conditions](#4-win--lose-conditions)
5. [Dice System](#5-dice-system)
6. [Token Movement](#6-token-movement)
7. [Kicking](#7-kicking)
8. [Ladder Point System](#8-ladder-point-system)
9. [Diamond System](#9-diamond-system)
10. [Card System](#10-card-system)
11. [Passive Abilities](#11-passive-abilities)
12. [Round Events](#12-round-events)
13. [Consumable Boosters](#13-consumable-boosters)
14. [Economy & Rewards](#14-economy--rewards)
15. [UI Flow](#15-ui-flow)
16. [Hidden / Implicit Mechanics](#16-hidden--implicit-mechanics)
17. [Appendix — Constants & Enumerations](#17-appendix--constants--enumerations)

---

## 1. Game Overview

CCN2 is a competitive multiplayer board game inspired by Ludo with strategic resource mechanics. Players compete on a cross-shaped board with 40 main tiles.

**Goal**: Be the first player to:
1. Accumulate **600 KC** (Ladder Points)
2. Open your **Gate**
3. Enter your private **Ladder Lane**
4. Reach the **Final Tile** with an exact dice roll

**Architecture**:
- **Server-authoritative**: All game state validation is performed server-side. The client sends commands and renders server responses.
- **Action Queue**: All effects are queued through an `ActionQueue` system that processes actions sequentially by `TriggerPhase`.

---

## 2. Board Design

### 2.1 Layout Structure

- **Board shape**: Cross (Ludo-style)
- **40 Main Track Tiles** in a circular track
- **4 Safe Zones** (one per player color)
- **4 Entry Gates** (entry to Ladder Lane when gate is open)
- **4 Ladder Lanes** (6 tiles each, safe path to Final Tile)
- **4 Final Tiles** (winning tile for each color)

### 2.2 Starting Positions

| Color  | Starting / Safe Zone Tile |
|--------|--------------------------|
| GREEN  | Tile 1                   |
| RED    | Tile 11                  |
| BLUE   | Tile 21                  |
| YELLOW | Tile 31                  |

### 2.3 Tile Types

| Type | Description |
|------|-------------|
| `SAFE_ZONE` | No kicking allowed; starting position (tiles 1, 11, 21, 31) |
| `REWARD` | Contains diamonds; has a `level` and `baseDiamond` |
| `LADDER` | Grants Ladder Points on landing |
| `EMPTY` | No inherent effect |
| `ENTRY_GATE` | Entry to Ladder Lane (only if gate is open) |
| `LADDER_LANE` | Safe path to Final Tile (kick-safe) |
| `FINAL_TILE` | Landing here wins the game |

### 2.4 Tile Properties

Each tile has:
- `level`: Difficulty/value tier of the tile
- `baseDiamond`: Base diamond reward
- `diamond`: Current diamond count on the tile (dynamic)
- `diamondFell`: Accumulated dropped diamonds from kicked/affected tokens

---

## 3. Core Rules & Turn Flow

### 3.1 Turn Sequence

```
1. PLAYER_TAKE_TURN   — Server designates the active player; turn state is reset
2. ROLL_DICE          — Active player rolls 1 or 2 dice (single/double mode)
3. GET_PATHS_CAN_MOVE — Server returns all valid destination tiles for each token
4. MOVE_TOKEN         — Player selects a token and destination; server validates
5. LAND_RESOLUTION    — Tile landing effects, passive triggers, and kick checks fire
6. UPDATE_KC          — Ladder Points updated if applicable
7. CHECK_GATE         — Gate status checked
8. CHECK_WIN          — Win condition checked
9. END_TURN           — Server sends updated state; turn passes to next player
```

### 3.2 Round Definition

1 complete cycle through all players = 1 round.
`curRound = floor((curTurn - 1) / numPlayers) + 1`

### 3.3 Game States

| State | Description |
|-------|-------------|
| `WAIT_PLAYER` | Awaiting local player input |
| `ROLL_DICE` | Dice rolling phase |
| `MOVE` | Token selection & movement phase |
| `EFFECT` | A skill or passive effect is executing |
| `END_TURN` | Cleaning up; transitioning to next player |

---

## 4. Win / Lose Conditions

### 4.1 Win Condition

A player wins when their token reaches the **Final Tile** after fulfilling:
1. `ladderPoint >= 600` → Gate opens permanently
2. Enter Ladder Lane through Entry Gate
3. Reach Final Tile with **exact dice roll**

| Trigger | Effect |
|---------|--------|
| `ladderPoint >= 600` | Gate opens; player can enter Ladder Lane |
| Round Event: `FORCE_OPEN_GATE` | Gate force-opened — bypasses 600 KC requirement |

**Exact Step Rule**: If remaining steps to Final Tile < dice roll → token moves past the final tile (đi quá ô thang), does not win.

### 4.2 Lose Condition

No explicit elimination. Players who do not reach the Final Tile first **lose**. The game ends as soon as one player wins; all others are ranked by their Ladder Point total.

### 4.3 Game Timeout

- **60 minutes** maximum match duration.
- If time expires, the player with the highest Ladder Points wins.

---

## 5. Dice System

| Mode | Description |
|------|-------------|
| **Single Dice** | Roll 1d6 → move 1–6 steps |
| **Double Dice** | Roll 2d6 → player chooses which die to act on |

- **Double Dice Mode** is a player-level state, toggleable via skill effects.
- **Matching Roll (Doubles)**: Rolling the same number on both dice grants **1 Extra Turn** (max 1 extra turn per turn).
- **Re-roll**: Available via consumable booster `CB_RE_ROLL_DICE` (limited per turn and per match).

---

## 6. Token Movement

### 6.1 Token States

| State | Description |
|-------|-------------|
| `IN_HOME` | Token in starting area, not yet deployed |
| `ON_TRACK` | Token on the main 40-tile track |
| `IN_LADDER_LANE` | Token in the private Ladder Lane |
| `FINISHED` | Token reached the Final Tile |

### 6.2 Movement Rules

- Each player has **2 tokens**.
- Valid paths are computed server-side and sent via `GET_PATHS_CAN_MOVE`.
- Cannot enter Ladder Lane unless gate is open.
- No kicking in Safe Zone or Ladder Lane.
- Exact roll required to reach Final Tile in Ladder Lane.
- Multiple tokens allowed in Ladder Lane.

### 6.3 Move Types

| Type | Description |
|------|-------------|
| `MOVE` | Standard movement |
| `TELEPORT` | Skill-based instant movement |
| `KICKED` | Landing after kicking opponent |
| `BE_KICK` | Returning to safe zone after being kicked |
| `EXPORT` | Deploying token from start area onto board |

### 6.4 Status Effects on Tokens

| Effect | Description |
|--------|-------------|
| **Frozen** (`ActionFreeze`) | Token cannot move while frozen |
| **Jailed** (`ActionJail`) | Token is imprisoned; cannot move |
| **Jailbreak** (`ActionBreakJail`) | Frees a jailed token |

Jailed/frozen tokens are skipped during movement selection.

---

## 7. Kicking

- If a player's token lands on a tile **occupied by an opponent's token**, the opponent's token is **kicked** (sent back to that opponent's Safe Zone).
- Kicking **steals 1%** of the kicked token's diamonds (`percentCoinKick: 1`).
- Kick is **blocked** in Safe Zones and Ladder Lanes.

---

## 8. Ladder Point System

- Players gain KC (Ladder Points) from:
  - Landing on **LADDER** tiles
  - Passive abilities
  - Skill cards
  - Round events
- Tracked per-player as `player.ladderPoint`.
- Goal: Reach **600 points** to open the gate.
- Gate opens **permanently** once KC >= 600.

---

## 9. Diamond System

- Diamonds are carried by **tokens** and exist on **tiles**.
- Tokens collect diamonds by landing on Reward tiles.
- Diamonds can be:
  - **Gained** (`ActionGainDiamond`)
  - **Stolen** from opponents (`ActionStealDiamond`)
  - **Claimed** from tiles (`ActionClaimDiamond`)
  - **Dropped** onto tiles (`ActionDropDiamond`)
  - **Buffed/Debuffed** in value (`ActionBuffDiamond`)
  - **Moved** between tokens or tiles (`ActionMoveDiamond`)
- Diamonds contribute to end-of-match gold settlement.
- `diamondFell` on tiles: diamonds dropped by kicked/affected tokens, accumulating over turns.

---

## 10. Card System

### 10.1 Hand Management

| Mechanic | Detail |
|----------|--------|
| Starting hand | 3 cards |
| Maximum hand | 5 cards |
| Side deck max | 9 skill cards |
| Discard pile | Used cards go here |
| Recycling | Discarded cards can be returned to hand (limited per match) |

### 10.2 Card Tiers

`D` → `C` → `B` → `A` → `S` (ascending rarity and power)

### 10.3 Targeting System

Cards can be targeted at:
- **Players** (`CAST_ON_PLAYER`)
- **Tokens** (`CAST_ON_TOKEN`)
- **Tiles** (`CAST_ON_TILE`)

### 10.4 Card Use Failure Reasons

| Reason | Meaning |
|--------|---------|
| `CONDITION_INVALID` | Trigger conditions not met |
| `NOT_MY_TURN` | Not the player's turn |
| `INVALID_CARD` | Card has no valid effect |
| `INSUFFICIENT_TARGETS` | No valid targets exist |
| `USAGE_LIMIT_EXCEEDED` | Card usage limit reached |

### 10.5 Tile & Token Cast-On Effects

- Tiles can have **active effects placed on them** by skill cards (`actionsCastOn`), triggering when any token lands there.
- Tokens can also carry cast-on effects, resolving when interacted with.
- Effects include: raise tile value, freeze, jail.

---

## 11. Passive Abilities

Each character has a **Passive Ability** that triggers automatically based on game events.

| Passive | Description |
|---------|-------------|
| `KEEP_DIAMOND` | Retain 20–30% of diamonds when kicked |
| `BONUS_DIAMOND` | Gain extra diamonds on landing |
| `EMPTY_TILE_DIAMOND` | Gain diamonds from empty tiles |
| `START_DIAMOND` | Gain diamonds at turn start |
| `KICK_EXTRA_TURN` | Gain extra turn after kicking an opponent |
| `SHARE_DIAMOND` | Share diamonds with teammates |
| `PASS_LADDER_DIAMOND` | Bonus diamonds when passing a Ladder tile |

- Passives have **Levels (1–3)** and **Tiers (C/B/A/S)**.
- Upgradeable mid-match via `CB_UPGRADE_PASSIVE` booster.

---

## 12. Round Events

Special global events activated every N rounds, visible to all players via `RoundEventHud`.

| Event | Effect |
|-------|--------|
| `InitialDiamond` | Adds diamonds to tiles at round start |
| `RandomMaxUp` | Randomly increases max diamond values on tiles |
| `CardDiamondBonus` | Boosts diamond value of cards in hand |
| `ForceOpenGate` | Forces a player's gate open (bypasses 600 KC; does NOT auto-win) |
| `RoundEventCastOn` | Applies a cast-on effect to all players |
| `RunningLeadReward` | Rewards the leading player |

---

## 13. Consumable Boosters

Items equipped before a match that provide temporary benefits during play.

| Booster | Effect |
|---------|--------|
| `CB_RE_ROLL_DICE` | Re-roll dice (limited uses per match and per turn) |
| `CB_UPGRADE_PASSIVE` | Upgrade character's passive ability level mid-match |
| `CB_DRAW_DOUBLE_SKILL_CARD` | Draw 2 skill cards per turn |
| `CB_DRAW_SKILL_CARD_PER_TURN` | Draw 1 additional skill card per turn |

Each booster tracks: `limitOnMatch`, `numActiveOnMatch`, `numActiveOnTurn`.

---

## 14. Economy & Rewards

### 14.1 Gold (Primary External Currency)

- Starting gold: **2,000,000**
- Used as the **bet** per match (default: 5,000 gold)

| Result | Gold Change |
|--------|-------------|
| Winner | `bet × (numPlayers - 1) × (1 - 0.10)` (10% tax) |
| Each Loser | `-bet` |

### 14.2 Coin (Premium Currency)

- Starting coin: **10**
- Secondary premium currency for purchasing boosts or characters.

### 14.3 Experience (EXP)

| Result | EXP Gained |
|--------|-----------|
| Win | 400 EXP |
| Lose | 200 EXP |

### 14.4 Out-of-Match Progression

- **League / Ranked system**: Defined in `League.json`
- **Character system**: Characters have different passives (`Characters.json`)
- **Matchmaking**: Configured in `Matching.json`

---

## 15. UI Flow

### 15.1 Screen Sequence

```
Lobby / Main Menu
    └─> Matchmaking
            └─> SceneLoadingGame (loading assets)
                    └─> SceneGame (main gameplay)
                            └─> GuiEndGame (results screen)
                                    └─> Lobby / Main Menu
```

### 15.2 SceneGame — Main Gameplay HUD

| Element | Purpose |
|---------|---------|
| Board with 40 tiles | Visual game board |
| Token markers | Show token positions |
| Dice roll button | Initiates dice roll |
| Dice result display | Shows rolled values |
| Turn indicator | Shows whose turn it is |
| Round Event HUD | Shows upcoming/active round events |
| Match ID & bet display | Session information |
| Re-roll counter | Remaining consumable re-rolls |
| Skill card hand | Active cards |
| Card recycle UI | Shows discardable/recyclable cards |
| Token select UI | Token and destination selection |
| History panel | Recent action log |
| Emote / settings menu | Social & settings |
| Player profile slots | Shows all player info |
| Progress / ladder display | Ladder point progress |

### 15.3 GuiEndGame — Results Screen

1. Show win/lose background image
2. Play win/lose sound effect
3. Display player rank list with initial gold values
4. Animate diamond fly effect (reward animation)
5. Update and animate ladder point progress
6. Reveal final gold amounts after settlement
7. Show action buttons: **Play Again** / **Back to Lobby**

### 15.4 In-Game Popups

| Popup | Trigger |
|-------|---------|
| `PopupAlertPositive` | Positive game event notifications |
| `PopupAlertNegative` | Negative game event notifications |
| `PopupInfo` | General informational overlay |
| `ProfileIngame` | View player profile mid-match |
| `PopupPreviewHistory` | Detailed action history |
| `RoundEventPopupInfo` | Round event announcement |
| `PopupUpRankCard` | Card tier upgrade notification |
| `NodeCancelUseCard` | Cancel pending card use |
| `GUIGuiding` | Tutorial/guidance overlay |

---

## 16. Hidden / Implicit Mechanics

### 16.1 Action Queue Phase System

The game resolves all effects through a **phase-ordered action queue**.

| Phase | When |
|-------|------|
| `INSTANT` | Immediate on trigger |
| `PRE_ROLL` | Before dice roll |
| `POST_ROLL` | After dice roll |
| `PRE_MOVE` | Before token moves |
| `POST_MOVE` | After token moves |
| `PRE_KICK` | Before kick resolves |
| `POST_KICK` | After kick resolves |
| `PRE_AFFECT` | Before passives activate |
| `POST_AFFECT` | After passives activate |
| `END_GAME` | At game end |

### 16.2 Server Board Sync

The server periodically sends `SYNC_BOARD_DATA` to reconcile any client-side drift. Tiles, tokens, diamonds, and ladder points are all re-synced.

### 16.3 BFS-Based Nearest Token Calculation

`Board.getTokenNearest()` uses BFS to find the nearest opponent token, used internally for certain skill card targeting.

### 16.4 Auto-Play Mode

A player can enter `AUTO_PLAY` status. The server handles actions automatically for disconnected or idle players.

### 16.5 Pay-Off System

Each player has a `payOff: PayOffData` object that tracks payment/progression data (related to gold settlement or ladder progression).

### 16.6 Double Roll Fee

A coin fee for double roll exists (`Tile.claimCoinFeeDoubleRoll()`), costing coin/diamond to use double dice on certain tiles.

---

## 17. Appendix — Constants & Enumerations

### Game Constants (Board.json)

| Constant | Value |
|----------|-------|
| `tokensPerPlayer` | 2 |
| `pointOpenGate` | 600 |
| `timeStopGameByMinute` | 60 |
| `numCardInit` | 3 |
| `numCardMax` | 5 |
| `percentCoinKick` | 1 (1%) |
| `maxExtraPerTurn` | 1 |
| `percentTax` | 0.10 (10%) |
| `winExp` | 400 |
| `loseExp` | 200 |
| `playersPerTable` | 4 |
| `betDefault` | 5,000 |
| `sideDeckMax` | 9 |

### Player Colors

```
Color = { RED, GREEN, BLUE, YELLOW }
ARR_COLOR = [GREEN, RED, BLUE, YELLOW]
```

### Data Structures

**Board**:
- `mainTrack[40]` — circular main track
- `ladderLane[color][6]` — per-color ladder lane

**Player**:
- `ladderPoint` — accumulated Ladder Points
- `tokens[2]` — two tokens
- `diamonds` — current diamond count
- `gateOpened` — whether gate is open

### Server Validation

Server is authoritative for:
- Dice results
- Move validation
- KC calculation
- Win check

Client renders only confirmed states.

---

*Document merged from GDD v2.0 and codebase-extracted design document.*
