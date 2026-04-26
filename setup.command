#!/bin/zsh
# ──────────────────────────────────────────────────────────────
# BATTLE ROYALE: CARS — one-time setup
# Double-click this file in Finder to run it.
# Downloads Three.js locally, cleans dev files, and switches
# index.html to use the local copy.
# ──────────────────────────────────────────────────────────────

cd "$(dirname "$0")"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   BATTLE ROYALE: CARS — Setup        ║"
echo "╚══════════════════════════════════════╝"
echo ""

# ── 1. Download Three.js ──────────────────────────────────────
if [[ -f "three.min.js" ]]; then
  echo "✓ three.min.js already present — skipping download."
else
  echo "⬇  Downloading Three.js 0.160.0..."
  curl -L --progress-bar \
    -o "three.min.js" \
    "https://unpkg.com/three@0.160.0/build/three.min.js"
  if [[ $? -eq 0 ]]; then
    echo "✓ three.min.js downloaded ($(du -sh three.min.js | cut -f1))."
  else
    echo "✗ Download failed — check internet connection and try again."
    exit 1
  fi
fi

# ── 2. Patch index.html to use local copy ────────────────────
if grep -q "unpkg.com/three" index.html; then
  sed -i '' 's|https://unpkg.com/three@0.160.0/build/three.min.js|./three.min.js|g' index.html
  echo "✓ index.html now uses local three.min.js."
else
  echo "✓ index.html already uses local three.min.js."
fi

# ── 3. Remove dev leftovers ───────────────────────────────────
for f in "temp_script.js"; do
  if [[ -f "$f" ]]; then
    rm "$f"
    echo "✓ Removed $f"
  fi
done
find . -name ".DS_Store" -delete 2>/dev/null
echo "✓ Cleaned .DS_Store files."

echo ""
echo "All done! Open index.html in your browser to play (offline-ready)."
echo ""
read -r -p "Press Enter to close..." _
