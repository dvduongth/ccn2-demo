#!/bin/bash
# Build a self-contained deploy folder for DEMO
# Copies all referenced assets so relative ../paths resolve correctly

set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DEPLOY="$ROOT/deploy"

echo "=== Building deploy folder ==="

# Clean previous build
rm -rf "$DEPLOY"
mkdir -p "$DEPLOY/DEMO"

# ── Copy DEMO source files ──────────────────────────────────────────────
cp "$SCRIPT_DIR/index.html" "$DEPLOY/DEMO/"
cp "$SCRIPT_DIR/style.css"  "$DEPLOY/DEMO/"
cp -r "$SCRIPT_DIR/src"     "$DEPLOY/DEMO/src"

# ── Copy fonts (referenced from style.css as ../clientccn2/res/fonts/) ──
FONT_SRC="$ROOT/clientccn2/res/fonts"
FONT_DST="$DEPLOY/clientccn2/res/fonts"
mkdir -p "$FONT_DST"
if [ -d "$FONT_SRC" ]; then
  cp "$FONT_SRC/font_game_bold.ttf" "$FONT_DST/" 2>/dev/null || echo "WARN: font_game_bold.ttf not found"
  cp "$FONT_SRC/font_game.ttf"      "$FONT_DST/" 2>/dev/null || echo "WARN: font_game.ttf not found"
else
  echo "WARN: Font directory not found: $FONT_SRC"
fi

# ── Copy audio (referenced from utils.js as ../clientccn2/res/audio/sound/) ──
AUDIO_SRC="$ROOT/clientccn2/res/audio/sound"
AUDIO_DST="$DEPLOY/clientccn2/res/audio/sound"
mkdir -p "$AUDIO_DST"
if [ -d "$AUDIO_SRC" ]; then
  for f in sound_roll_dice_solo.mp3 sound_roll_dice_duo.mp3 sound_horse_step.mp3 \
           sound_horse_kick.mp3 sound_winning.mp3 sound_losing.mp3 sound_gate.mp3 \
           sound_button.mp3 sound_pick_diamond.mp3 sound_accumulate_diamond.mp3; do
    cp "$AUDIO_SRC/$f" "$AUDIO_DST/" 2>/dev/null || echo "WARN: $f not found"
  done
else
  echo "WARN: Audio directory not found: $AUDIO_SRC"
fi

# ── Copy studio assets (referenced from main.js as ../studioccn2/cocosstudio/high/game/) ──
STUDIO_SRC="$ROOT/studioccn2/cocosstudio/high/game"
STUDIO_DST="$DEPLOY/studioccn2/cocosstudio/high/game"

copy_studio() {
  local subdir="$1"
  shift
  mkdir -p "$STUDIO_DST/$subdir"
  for f in "$@"; do
    if [ -f "$STUDIO_SRC/$subdir/$f" ]; then
      cp "$STUDIO_SRC/$subdir/$f" "$STUDIO_DST/$subdir/"
    else
      echo "WARN: $subdir/$f not found"
    fi
  done
}

copy_studio "token" token_flag_green.png token_flag_red.png token_flag_blue.png token_flag_yellow.png
copy_studio "char"  char_green.png char_red.png char_blue.png char_yellow.png
copy_studio "newboard" bg_ingame.png highlight.png gate_1.png
copy_studio "newboard/tile" tile_base_1.png
copy_studio "fx" focus.png kick.png
copy_studio "dice" switch_dice_1.png switch_dice_6.png
copy_studio "" btn_roll.png

echo ""
echo "=== Deploy folder ready: $DEPLOY ==="
echo "  Entry point: $DEPLOY/DEMO/index.html"
echo ""
echo "To deploy with Vercel:"
echo "  cd $DEPLOY && vercel --prod"
