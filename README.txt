BATTLE ROYALE: CARS — Neon City Smash
======================================
A browser-based 3D battle royale combat racer built with Three.js.
Survive the shrinking neon city grid, destroy enemy vehicles, and
be the last car standing.

── FIRST TIME SETUP ────────────────────────────────────────────
Double-click  setup.command  in Finder.
It will download the Three.js library (~600 KB) and clean up any
dev files. You only need to do this once.

── HOW TO PLAY ─────────────────────────────────────────────────
Open  index.html  in a modern browser (Chrome or Firefox recommended).
Works from file:// — no web server needed.

Enter your callsign, pick a car color, and hit START GAME.

── CONTROLS ─────────────────────────────────────────────────────
  W / Arrow Up        Accelerate
  S / Arrow Down      Brake / Reverse
  Mouse               Steer (point where you want to go)
  A / D               Extra steering assist
  Left Click / Ctrl   Fire
  Space               Handbrake (tight turns)
  R                   Reset car position
  Esc                 Pause

── COMBAT & SURVIVAL ────────────────────────────────────────────
  • Your blue light trail damages enemy cars — use it as a weapon.
  • Enemy red trails are INSTANTLY FATAL — dodge them.
  • Bullets punch holes through light trails.
  • Destroy buildings for debris, points, and powerup drops.
  • Stay inside the shrinking safe zone — outside means damage.
  • Circles close in 3 phases. After Circle 3, no more respawns.

── POWERUPS ─────────────────────────────────────────────────────
  Green cross    +40 HP
  Yellow disc    Speed boost (5 seconds)
  Purple cone    Weapon upgrade (multi-shot)
  Cyan diamond   Shield (8 seconds)
  Cyan ring      Drop your own light trail (15 seconds)

── ENEMY VEHICLES ───────────────────────────────────────────────
  Sedan    Fast, agile all-rounder
  Van      Tall, sturdy, slower
  Tank     Heavy; treads, turret & barrel; very tough
  Truck    Cab + shipping container body
  Armored  Wide, heavy, hard to push
  Muscle   Wide low stance; big rear wheels; fastest pursuer

── SCORING ─────────────────────────────────────────────────────
  Enemy car destroyed      500 pts
  Bullet hit on enemy      100 pts
  Building destroyed       100 pts
  Powerup collected         50 pts
  Dome kill (NPC)          200 pts
  Victory bonus          5 000 pts

── TECHNICAL NOTES ─────────────────────────────────────────────
  Engine       : Three.js 0.160.0 (bundled locally after setup)
  Rendering    : WebGL via THREE.WebGLRenderer (ACES filmic)
  Audio        : Web Audio API + HTML5 <audio>
  Persistence  : High score saved in localStorage
  Tested on    : Chrome 124+, Firefox 125+  (macOS)

