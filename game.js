  // ---------- Player setup (name + color from menu) ----------
  let playerName = 'PLAYER';
  let playerCarColorIndex = -1; // -1 = not chosen
  const PLAYER_CAR_COLORS = [0xcc2222, 0x2255cc, 0x228844];
  const PLAYER_CAR_COLOR_NAMES = ['Red Racer', 'Blue Thunder', 'Green Machine'];

  // Menu interactivity: enable Start button only when name + color chosen
  (function initMenuSetup() {
    const nameInput = document.getElementById('playerNameInput');
    const startBtn  = document.getElementById('startGameBtn');
    const swatches  = document.querySelectorAll('.color-swatch');

    function checkReady() {
      const ready = nameInput && nameInput.value.trim().length > 0 && playerCarColorIndex >= 0;
      if(startBtn) {
        startBtn.disabled = !ready;
        startBtn.style.opacity = ready ? '1' : '0.4';
        startBtn.style.cursor  = ready ? 'pointer' : 'not-allowed';
      }
    }

    if(nameInput) nameInput.addEventListener('input', () => {
      playerName = nameInput.value.trim() || 'PLAYER';
      checkReady();
    });

    swatches.forEach(s => s.addEventListener('click', () => {
      swatches.forEach(x => x.classList.remove('selected'));
      s.classList.add('selected');
      playerCarColorIndex = parseInt(s.dataset.color);
      checkReady();
    }));

    // Populate leaderboard on start screen
    const lbEl = document.getElementById('leaderboardDisplay');
    if (lbEl) lbEl.innerHTML = leaderboardHTML();
  })();

  // ---------- NPC name pool ----------
  const NPC_NAMES = [
    'VIPER', 'GHOST', 'BLAZE', 'NITRO', 'HAVOC',
    'TURBO', 'ROGUE', 'CRASH', 'REAPER', 'STORM',
    'HAWK',  'RAZOR', 'FROST', 'TOXIC', 'FLUX',
    'COBRA', 'DREAD', 'NOVA',  'AXIOM', 'WRAITH'
  ];
  const _usedNames = new Set();
  function pickNPCName() {
    const pool = NPC_NAMES.filter(n => !_usedNames.has(n));
    const chosen = pool.length > 0
      ? pool[Math.floor(Math.random() * pool.length)]
      : NPC_NAMES[Math.floor(Math.random() * NPC_NAMES.length)];
    _usedNames.add(chosen);
    return chosen;
  }

  // ---------- NPC floating health bars (DOM) ----------
  const npcBarsContainer = document.getElementById('npcBars');
  const npcBarEls = []; // one div per NPC slot

  function ensureNPCBarEl(i) {
    if (!npcBarEls[i]) {
      const wrap = document.createElement('div');
      wrap.className = 'npc-label';
      wrap.innerHTML = `<div class="npc-label-name"></div>
<div class="npc-label-bar-bg"><div class="npc-label-bar-fill" style="width:100%"></div></div>`;
      npcBarsContainer.appendChild(wrap);
      npcBarEls[i] = wrap;
    }
    return npcBarEls[i];
  }

  function updateNPCBars() {
    // Hide all first
    for (let i = 0; i < npcBarEls.length; i++) {
      if (npcBarEls[i]) npcBarEls[i].style.display = 'none';
    }
    if (gameState !== 'playing') return;

    const w = window.innerWidth, h = window.innerHeight;
    const _v = new THREE.Vector3();
    const _m = new THREE.Matrix4();
    cam.updateMatrixWorld();
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (!npc) continue;

      // Only show health bar after a bullet hit (hitTimer counts down)
      if (!(npc.hitTimer > 0)) { 
        if (npcBarEls[i]) npcBarEls[i].style.display = 'none';
        continue;
      }

      const el = ensureNPCBarEl(i);

      // Project NPC position (top of car ~1.5 units up)
      _v.set(npc.x, 1.8, npc.z);
      _v.applyMatrix4(_m);
      if (_v.z < -1 || _v.z > 1) { el.style.display = 'none'; continue; }

      const sx = ( _v.x * 0.5 + 0.5) * w;
      const sy = (-_v.y * 0.5 + 0.5) * h;

      // Cull if off-screen
      if (sx < -60 || sx > w + 60 || sy < -30 || sy > h + 30) { el.style.display = 'none'; continue; }

      el.style.display = 'block';
      el.style.left = sx + 'px';
      el.style.top  = (sy - 8) + 'px';

      const nameEl = el.querySelector('.npc-label-name');
      const fillEl = el.querySelector('.npc-label-bar-fill');
      if (nameEl) nameEl.textContent = npc.name || 'NPC';
      const pct = Math.max(0, Math.min(100, npc.hp));
      if (fillEl) {
        fillEl.style.width = pct + '%';
        fillEl.style.background = pct > 60 ? '#3edc6e' : pct > 30 ? '#e3b840' : '#e34837';
      }
    }
  }

  // ---------- UI helpers (note / log / debugOverlay) ----------
  const ui = document.getElementById('ui');
  const debugOverlay = ui;
  const noteEl = document.getElementById('note');
  let _noteTimer = null;
  function note(msg, dur = 2500) {
    if (!noteEl) return;
    noteEl.textContent = msg;
    clearTimeout(_noteTimer);
    _noteTimer = setTimeout(() => { noteEl.textContent = ''; }, dur);
  }
  function log(msg) {
    if (ui) ui.textContent = msg;
  }

  // ---------- Audio System ----------
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const sounds = {
    shoot: null, explosion: null, engine: null, hit: null, destroy: null, respawn: null, pulse: null
  };
  const SOUND_BASE_PATH = './Sound';
  const audioAssets = {
    idle: new Audio(`${SOUND_BASE_PATH}/idle.mp3`),
    pushForward: new Audio(`${SOUND_BASE_PATH}/pushForward.mp3`),
    revEngine: new Audio(`${SOUND_BASE_PATH}/revEngine.mp3`),
    revHold: new Audio(`${SOUND_BASE_PATH}/revHold.mp3`)
  };
  const oneShotAudioPaths = {
    circleClose: `${SOUND_BASE_PATH}/circleCloseCD.mp3`,
    startCountdown: `${SOUND_BASE_PATH}/startCD.mp3`
  };

  // Background music
  const bgMusic = new Audio(`${SOUND_BASE_PATH}/'87 Terror Sound Track.mp3`);
  bgMusic.loop = true;
  bgMusic.volume = 0.45;
  bgMusic.preload = 'auto';

  // Media player controls
  (function initMediaPlayer() {
    const btnPlay  = document.getElementById('mediaBtnPlay');
    const btnPause = document.getElementById('mediaBtnPause');
    const btnStop  = document.getElementById('mediaBtnStop');
    const volSlider = document.getElementById('mediaVolume');

    btnPlay.addEventListener('click', () => {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      bgMusic.play().catch(() => {});
    });
    btnPause.addEventListener('click', () => {
      if (!bgMusic.paused) bgMusic.pause();
    });
    btnStop.addEventListener('click', () => {
      bgMusic.pause();
      bgMusic.currentTime = 0;
    });
    volSlider.addEventListener('input', () => {
      bgMusic.volume = parseFloat(volSlider.value);
    });
  })();

  // ---------- Auto-start music with fade-in ----------
  function startMusicFadeIn() {
    audioCtx.resume().catch(() => {});
    bgMusic.volume = 0;
    bgMusic.play().then(() => {
      let vol = 0;
      const target = 0.45;
      const fadeInterval = setInterval(() => {
        vol = Math.min(target, vol + 0.015);
        bgMusic.volume = vol;
        const slider = document.getElementById('mediaVolume');
        if (slider) slider.value = vol.toFixed(3);
        if (vol >= target) clearInterval(fadeInterval);
      }, 80);
    }).catch(() => {});
  }
  // Try immediately; if blocked by browser, retry on first user gesture
  try { startMusicFadeIn(); } catch(e) {}
  const _musicOnInteract = () => {
    if (!bgMusic.paused) return;
    startMusicFadeIn();
    document.removeEventListener('click',   _musicOnInteract);
    document.removeEventListener('keydown', _musicOnInteract);
  };
  document.addEventListener('click',   _musicOnInteract);
  document.addEventListener('keydown', _musicOnInteract);
  
  function createSound(freq, duration, type='sine', volume=0.3) {
    return () => {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.value = freq;
      osc.type = type;
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    };
  }
  Object.values(audioAssets).forEach(audio => {
    audio.preload = 'auto';
    audio.loop = false;
  });
  audioAssets.idle.loop = true;
  audioAssets.revHold.loop = true;
  audioAssets.idle.volume = 0.28;
  audioAssets.pushForward.volume = 0.32;
  audioAssets.revEngine.volume = 0.3;
  audioAssets.revHold.volume = 0.26;
  let wasStoppedForPushAudio = true;
  let pushForwardArmed = true;
  let revEngineReleaseTimeoutId = null;
  let revHoldStartTimeoutId = null;
  let revHoldFadeIntervalId = null;
  let preFightDriveHeld = false;
  let preFightDrivePressStartedAt = 0;

  function safePlayAudio(audio, resetTime = false) {
    if(resetTime) {
      try { audio.currentTime = 0; } catch(e){}
    }
    const playPromise = audio.play();
    if(playPromise && typeof playPromise.catch === 'function') playPromise.catch(() => {});
  }
  function safePauseAudio(audio) {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch(e){}
  }
  function playAudioOneShot(path, volume = 0.4) {
    const audio = new Audio(path);
    audio.preload = 'auto';
    audio.volume = volume;
    safePlayAudio(audio);
  }
  function stopAllLoopingAudio() {
    if(revEngineReleaseTimeoutId != null) {
      clearTimeout(revEngineReleaseTimeoutId);
      revEngineReleaseTimeoutId = null;
    }
    if(revHoldStartTimeoutId != null) {
      clearTimeout(revHoldStartTimeoutId);
      revHoldStartTimeoutId = null;
    }
    if(revHoldFadeIntervalId != null) {
      clearInterval(revHoldFadeIntervalId);
      revHoldFadeIntervalId = null;
    }
    Object.values(audioAssets).forEach(safePauseAudio);
    audioAssets.revHold.volume = 0.26;
    preFightDriveHeld = false;
    preFightDrivePressStartedAt = 0;
  }
  function scheduleRevEngineRelease(delay = 180) {
    if(revEngineReleaseTimeoutId != null) return;
    revEngineReleaseTimeoutId = setTimeout(() => {
      safePauseAudio(audioAssets.revEngine);
      revEngineReleaseTimeoutId = null;
    }, delay);
  }
  function scheduleRevHoldStart() {
    if(revHoldStartTimeoutId != null || !preFightDriveHeld) return;
    revHoldStartTimeoutId = setTimeout(() => {
      revHoldStartTimeoutId = null;
      if(!preFightDriveHeld) return;
      if(revHoldFadeIntervalId != null) {
        clearInterval(revHoldFadeIntervalId);
        revHoldFadeIntervalId = null;
      }
      safePauseAudio(audioAssets.revEngine);
      audioAssets.revHold.volume = 0.26;
      safePlayAudio(audioAssets.revHold, true);
    }, 2000);
  }
  function fadeOutRevHold(duration = 260) {
    if(revHoldStartTimeoutId != null) {
      clearTimeout(revHoldStartTimeoutId);
      revHoldStartTimeoutId = null;
    }
    if(audioAssets.revHold.paused) return;
    if(revHoldFadeIntervalId != null) return;
    const startVolume = audioAssets.revHold.volume;
    const startedAt = performance.now();
    revHoldFadeIntervalId = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const progress = Math.min(1, elapsed / duration);
      audioAssets.revHold.volume = startVolume * (1 - progress);
      if(progress >= 1) {
        clearInterval(revHoldFadeIntervalId);
        revHoldFadeIntervalId = null;
        safePauseAudio(audioAssets.revHold);
        audioAssets.revHold.volume = 0.26;
      }
    }, 16);
  }
  function updateLoopingAudio() {
    const preFight = gameState === 'countdown' || gameState === 'waitingForCountdown';
    const anyPreFightDriveKey = preFight && (
      keys['KeyW'] || keys['ArrowUp'] ||
      keys['KeyA'] || keys['ArrowLeft'] ||
      keys['KeyS'] || keys['ArrowDown'] ||
      keys['KeyD'] || keys['ArrowRight']
    );

    if(preFight && !anyPreFightDriveKey) {
      if(audioAssets.idle.paused) safePlayAudio(audioAssets.idle);
    } else {
      safePauseAudio(audioAssets.idle);
    }

    if(preFight && anyPreFightDriveKey) {
      if(revEngineReleaseTimeoutId != null) {
        clearTimeout(revEngineReleaseTimeoutId);
        revEngineReleaseTimeoutId = null;
      }
      if(!preFightDriveHeld) {
        preFightDriveHeld = true;
        preFightDrivePressStartedAt = performance.now();
        scheduleRevHoldStart();
      }
      if(revHoldFadeIntervalId != null) {
        clearInterval(revHoldFadeIntervalId);
        revHoldFadeIntervalId = null;
        audioAssets.revHold.volume = 0.26;
        safePlayAudio(audioAssets.revHold);
      }
      if(audioAssets.revEngine.paused && audioAssets.revHold.paused) {
        safePlayAudio(audioAssets.revEngine);
      }
    } else {
      preFightDriveHeld = false;
      preFightDrivePressStartedAt = 0;
      scheduleRevEngineRelease();
      fadeOutRevHold();
    }

    if(gameState === 'menu' || gameState === 'paused' || gameState === 'resultSplash' || gameState === 'resultMenu') {
      stopAllLoopingAudio();
      if(!bgMusic.paused) safePauseAudio(bgMusic);
    }
  }
  
  function createExplosion() {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const noise = audioCtx.createBufferSource();
    const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.5, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    }
    noise.buffer = buffer;
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
    noise.start();
  }
  
  // Initialize sounds
  sounds.shoot = createSound(800, 0.1, 'square', 0.2);
  sounds.hit = createSound(300, 0.2, 'sawtooth', 0.3);
  sounds.destroy = createExplosion;
  sounds.respawn = createSound(440, 0.5, 'sine', 0.4);
  sounds.pulse = createSound(240, 0.14, 'sine', 0.08);
  sounds.countdown = createSound(880, 0.08, 'square', 0.1);
  sounds.playerHit = createSound(80, 0.22, 'square', 0.28);

  const soundCooldowns = new Map();
  function playSpacedSound(key, soundFn, minInterval){
    const now = performance.now() / 1000;
    const lastTime = soundCooldowns.get(key) || -Infinity;
    if(now - lastTime < minInterval) return;
    soundCooldowns.set(key, now);
    soundFn();
  }

  function playPulseSound(key, minInterval = 0.4) {
    playSpacedSound(key, sounds.pulse, minInterval);
  }

  let bulletImpactCount = 0;
  function playBulletImpactSound() {
    bulletImpactCount++;
    if (bulletImpactCount % 3 === 0) sounds.hit();
  }

  // ---------- World grid constants ----------
  const ROAD=6, BLOCK=22, STEP=BLOCK+ROAD, HALF=6;
  const LOT=BLOCK, LOT_HALF=LOT*0.5;

  // ---------- Minimap System ----------
  const minimapCanvas = document.getElementById('minimapCanvas');
  const minimapCtx = minimapCanvas.getContext('2d');
  const MINIMAP_SIZE = 150;
  const MINIMAP_SCALE = MINIMAP_SIZE / (STEP * (HALF * 2 + 2));
  
  function drawMinimap() {
    // Clear canvas
    minimapCtx.fillStyle = 'rgba(20, 30, 50, 0.9)';
    minimapCtx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

    const cx = MINIMAP_SIZE / 2;
    const cy = MINIMAP_SIZE / 2;

    // Clip to a circle so rotated content doesn't bleed outside
    minimapCtx.save();
    minimapCtx.beginPath();
    minimapCtx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
    minimapCtx.clip();

    // ── Rotate world so player always faces UP ───────────────────────
    // heading=0 → player faces +Z → canvas +Y, so rotate world by -(heading + PI/2)
    // actually: heading=0 means facing +Z. On the canvas +Z maps to +Y.
    // We want +Z (forward) to map to -Y (up on screen), so rotate by -(heading + PI/2).
    // But wait: carPos.z → canvas Y. Player facing +Z = down on canvas.
    // To flip forward to "up": rotate canvas by -(heading - PI) = PI - heading
    // Simpler: we want forward direction vector (sin(heading), cos(heading)) in world
    // to point toward canvas (0, -1). Rotation needed = -(heading + PI/2) + PI/2 = -heading... 
    // Actually let's just think: rotate world by (-heading - Math.PI/2) then player faces up.
    // Test: heading=0, player faces +Z (canvas +Y). We want +Y→screen top = -Y.
    // So world rotates by Math.PI (flip). That seems too much. 
    // Let me reason cleanly:
    // World Z → canvas Y. Player forward = (sin(h), cos(h)) in world X,Z.
    // On canvas that's (sin(h)*scale, cos(h)*scale). We want this to point to (0,-1).
    // Canvas rotation angle = angle of (0,-1) minus angle of (sin(h),cos(h))
    //   = -PI/2 - atan2(sin(h), cos(h)) = -PI/2 - h
    const worldRotation = -heading - Math.PI / 2;

    minimapCtx.translate(cx, cy);
    minimapCtx.rotate(worldRotation);

    // Helper: world pos → rotated canvas offset from center (already translated to cx,cy)
    const wx = (worldX) => (worldX - carPos.x) * MINIMAP_SCALE;
    const wy = (worldZ) => (worldZ - carPos.z) * MINIMAP_SCALE;

    // Draw grid
    minimapCtx.strokeStyle = '#333366';
    minimapCtx.lineWidth = 0.5;
    const worldHalfExtent = STEP * (HALF + 1);
    for(let i = -HALF; i <= HALF; i++) {
      const gp = i * STEP;
      // Vertical world lines (constant X)
      minimapCtx.beginPath();
      minimapCtx.moveTo(wx(gp), wy(-worldHalfExtent));
      minimapCtx.lineTo(wx(gp), wy( worldHalfExtent));
      minimapCtx.stroke();
      // Horizontal world lines (constant Z)
      minimapCtx.beginPath();
      minimapCtx.moveTo(wx(-worldHalfExtent), wy(gp));
      minimapCtx.lineTo(wx( worldHalfExtent), wy(gp));
      minimapCtx.stroke();
    }

    // Draw roads (dark fill strips)
    minimapCtx.fillStyle = '#111111';
    for(let i = -HALF; i <= HALF; i++) {
      const rp = i * STEP;
      const rw = ROAD * MINIMAP_SCALE;
      // Vertical road strip (world X = rp, extends along Z)
      minimapCtx.fillRect(wx(rp) - rw/2, wy(-worldHalfExtent), rw, worldHalfExtent * 2 * MINIMAP_SCALE);
      // Horizontal road strip (world Z = rp, extends along X)
      minimapCtx.fillRect(wx(-worldHalfExtent), wy(rp) - rw/2, worldHalfExtent * 2 * MINIMAP_SCALE, rw);
    }

    // Draw buildings
    for(const bp of buildingsParams) {
      if(!bp.alive) continue;
      const healthRatio = bp.health / bp.maxHealth;
      if(healthRatio > 0.75)      minimapCtx.fillStyle = '#4a9eff';
      else if(healthRatio > 0.5)  minimapCtx.fillStyle = '#ffaa4a';
      else if(healthRatio > 0.25) minimapCtx.fillStyle = '#ff6a4a';
      else                        minimapCtx.fillStyle = '#8B0000';
      const bw = bp.w * MINIMAP_SCALE;
      const bd = bp.d * MINIMAP_SCALE;
      minimapCtx.fillRect(wx(bp.bx) - bw/2, wy(bp.bz) - bd/2, bw, bd);
    }

    // Draw dome (white solid circle)
    minimapCtx.strokeStyle = '#ffffff';
    minimapCtx.lineWidth = 2;
    minimapCtx.setLineDash([]);
    minimapCtx.beginPath();
    minimapCtx.arc(wx(domeCenterX), wy(domeCenterZ), domeRadius * MINIMAP_SCALE, 0, Math.PI * 2);
    minimapCtx.stroke();

    // Draw next dome position when in warning phase
    if(domeState === 'waiting' && domePreviewPrepared) {
      minimapCtx.strokeStyle = '#ffff00';
      minimapCtx.lineWidth = 1.5;
      minimapCtx.setLineDash([4, 4]);
      minimapCtx.beginPath();
      minimapCtx.arc(wx(domeCenterTargetX), wy(domeCenterTargetZ), domeTargetRadius * MINIMAP_SCALE, 0, Math.PI * 2);
      minimapCtx.stroke();

      // Guidance line from player to next center
      minimapCtx.strokeStyle = '#ffff00';
      minimapCtx.lineWidth = 1;
      minimapCtx.beginPath();
      minimapCtx.moveTo(0, 0);
      minimapCtx.lineTo(wx(domeCenterTargetX), wy(domeCenterTargetZ));
      minimapCtx.stroke();

      minimapCtx.fillStyle = '#ffff00';
      minimapCtx.setLineDash([]);
      minimapCtx.beginPath();
      minimapCtx.arc(wx(domeCenterTargetX), wy(domeCenterTargetZ), 3, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    minimapCtx.setLineDash([]);

    // Draw NPCs (red dots)
    minimapCtx.fillStyle = '#ff4444';
    for(const npc of npcs) {
      minimapCtx.beginPath();
      minimapCtx.arc(wx(npc.x), wy(npc.z), 2, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // ── Player arrow — always at center, always pointing UP ──────────
    minimapCtx.restore(); // undo world rotation + translation

    minimapCtx.fillStyle = '#00aaff';
    minimapCtx.strokeStyle = '#ffffff';
    minimapCtx.lineWidth = 1;
    minimapCtx.beginPath();
    minimapCtx.moveTo(cx,      cy - 7); // Tip (up = forward)
    minimapCtx.lineTo(cx - 4,  cy + 4); // Left base
    minimapCtx.lineTo(cx,      cy + 2); // Center notch
    minimapCtx.lineTo(cx + 4,  cy + 4); // Right base
    minimapCtx.closePath();
    minimapCtx.fill();
    minimapCtx.stroke();
  }

  // ---------- Game State & Scoring ----------
  let gameState = 'menu'; // 'menu', 'playing', 'paused', 'gameOver', 'countdown', 'waitingForCountdown', 'resultSplash', 'resultMenu'
  let score = 0, enemiesDestroyed = 0, buildingsDestroyed = 0;
  let gameStartTime = 0, gameTime = 0;
  let highScore = parseInt(localStorage.getItem('tronCarsHighScore') || '0');
  let latestMatchResult = null;
  let resultTimeoutId = null;
  
  const scoreEl = document.getElementById('scoreValue');
  const enemiesEl = document.getElementById('enemiesValue');
  const buildingsEl = document.getElementById('buildingsValue');
  const timeEl = document.getElementById('timeValue');
  
  function updateScore(points, type) {
    score += points;
    if (type === 'enemy') enemiesDestroyed++;
    if (type === 'building') buildingsDestroyed++;
    updateScoreDisplay();
  }
  
  function updateScoreDisplay() {
    scoreEl.textContent = score.toLocaleString();
    enemiesEl.textContent = enemiesDestroyed;
    buildingsEl.textContent = buildingsDestroyed;
    const mins = Math.floor(gameTime / 60);
    const secs = Math.floor(gameTime % 60);
    timeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
  }
  
  function saveHighScore() {
    if (score > highScore) {
      highScore = score;
      localStorage.setItem('tronCarsHighScore', score.toString());
      return true;
    }
    return false;
  }

  // ---------- Cookie-based recent-scores leaderboard ----------
  const _SCORES_COOKIE = 'brCarScores';
  function getRecentScores() {
    try {
      const m = document.cookie.split(';').map(c => c.trim()).find(c => c.startsWith(_SCORES_COOKIE + '='));
      if (!m) return [];
      return JSON.parse(decodeURIComponent(m.slice(_SCORES_COOKIE.length + 1)));
    } catch(e) { return []; }
  }
  function addRecentScore(name, sc) {
    const arr = getRecentScores();
    arr.unshift({ name: (name || 'ANON').toUpperCase().slice(0, 18), score: Math.floor(sc) });
    const exp = new Date(); exp.setFullYear(exp.getFullYear() + 1);
    document.cookie = `${_SCORES_COOKIE}=${encodeURIComponent(JSON.stringify(arr.slice(0, 3)))};expires=${exp.toUTCString()};path=/;SameSite=Strict`;
  }
  function leaderboardHTML() {
    const arr = getRecentScores();
    if (!arr.length) return '';
    const ranks = ['★', '#2', '#3'];
    const rows = arr.map((s, i) =>
      `<div class="lb-row"><span class="lb-rank">${ranks[i] || '#' + (i+1)}</span><span class="lb-name">${s.name}</span><span class="lb-score">${s.score.toLocaleString()}</span></div>`
    ).join('');
    return `<div class="lb-wrap"><div class="lb-title">— RECENT SCORES —</div>${rows}</div>`;
  }

  function clearResultFlow() {
    if(resultTimeoutId != null) {
      clearTimeout(resultTimeoutId);
      resultTimeoutId = null;
    }
  }

  function showResultMenu(result) {
    latestMatchResult = result;
    gameState = 'resultMenu';
    stopAllLoopingAudio();
    const isVictory = result === 'victory';
    const isNewHigh = saveHighScore();
    addRecentScore(playerName, score);
    const content = document.getElementById('menuContent');
    content.innerHTML = `
      <h1>${isVictory ? 'VICTORY' : 'DEFEAT'}</h1>
      ${isNewHigh ? '<p style="color:#4aff4a;font-size:1.2em">★ NEW HIGH SCORE ★</p>' : ''}
      <div style="background:rgba(255,255,255,0.1);padding:20px;border-radius:8px;margin:20px 0">
        <p><strong>${isVictory ? 'Last Car Standing!' : 'Battle Lost'}</strong></p>
        <p>Final Score: ${score.toLocaleString()}</p>
        <p>Enemies Destroyed: ${enemiesDestroyed}</p>
        <p>Buildings Destroyed: ${buildingsDestroyed}</p>
        <p>Time Survived: ${Math.floor(gameTime / 60)}:${Math.floor(gameTime % 60).toString().padStart(2, '0')}</p>
      </div>
      ${leaderboardHTML()}
      <button type="button" class="menu-btn" id="playAgainBtn" onclick="startGame()">PLAY AGAIN</button>
      <button type="button" class="menu-btn" id="mainMenuBtn" onclick="backToMenu()">EXIT TO MENU</button>
    `;
    document.getElementById('gameMenu').style.display = 'flex';
    try{ renderer.domElement.style.pointerEvents = 'none'; }catch(e){}
  }

  function showMatchResult(result) {
    if(gameState === 'resultSplash' || gameState === 'resultMenu') return;
    clearResultFlow();
    latestMatchResult = result;
    gameState = 'resultSplash';
    stopAllLoopingAudio();
    safePauseAudio(bgMusic);
    domeState = 'inactive';
    domeTimerEl.style.display = 'none';
    document.getElementById('topWarning').style.display = 'none';
    const countdownEl = document.getElementById('countdown');
    countdownEl.style.display = 'block';
    countdownEl.textContent = result === 'victory' ? 'VICTORY!' : 'DEFEAT';
    countdownEl.style.color = result === 'victory' ? '#4aff4a' : '#ff4444';
    countdownEl.style.fontSize = '72px';
    countdownEl.style.animation = 'shake 0.4s ease-in-out';
    try{ renderer.domElement.style.pointerEvents = 'none'; }catch(e){}
    resultTimeoutId = setTimeout(() => {
      countdownEl.style.display = 'none';
      countdownEl.style.color = 'white';
      countdownEl.style.fontSize = '72px';
      countdownEl.style.animation = '';
      showResultMenu(result);
    }, 3000);
  }

  function resetCameraToCarImmediate() {
    const fwd = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const back = fwd.clone().multiplyScalar(-1);
    const camPos = carPos.clone().addScaledVector(back, CAM_DIST).add(new THREE.Vector3(0, CAM_HEIGHT, 0));
    cam.position.copy(camPos);
    const target = carPos.clone().addScaledVector(fwd, LOOK_AHEAD);
    cam.lookAt(target.x, carPos.y + 1.2, target.z);
    _camSnapped = true;
  }
  
  function startGame() {
  gameState = 'countdown';
    // Apply player name to HUD
    const nameHud = document.getElementById('playerNameHud');
    if (nameHud) nameHud.textContent = playerName;
    // Apply chosen car color to player car body
    if (playerCarColorIndex >= 0) {
      bodyMat.color.setHex(PLAYER_CAR_COLORS[playerCarColorIndex]);
      _carBodyBaseColor.setHex(PLAYER_CAR_COLORS[playerCarColorIndex]);
    }
    // Reset used NPC names for fresh game
    _usedNames.clear();
    clearResultFlow();
    latestMatchResult = null;
    document.getElementById('gameMenu').style.display = 'none';
    try{ renderer.domElement.style.pointerEvents = 'auto'; }catch(e){}
    gameStartTime = performance.now() / 1000;
    score = 0; enemiesDestroyed = 0; buildingsDestroyed = 0; gameTime = 0;
    
    // Reset dome system
    domeRadius = DOME_MAX_RADIUS;
    domeTargetRadius = DOME_MAX_RADIUS;
    domeTimer = 0;
    domePhase = 1; // Start with Circle 1
    domeShrinking = false;
    domeShrinkTimer = 0;
    domeState = 'waiting';
    currentDomeWaitTime = getWaitTimeForPhase(1);
    currentDomeShrinkDuration = getShrinkDurationForPhase(1);
    isFinalDomeCollapse = false;
    domePreviewPrepared = false;
    lastDomeCountdownBeep = 0;
    domeCenterX = 0;
    domeCenterZ = 0;
    
    domeCenterTargetX = 0;
    domeCenterTargetZ = 0;
    
    // Clean up any temporary dome variables
    delete window.domeStartRadius;
    delete window.domeStartCenterX;
    delete window.domeStartCenterZ;
    
    // Reset dome visual position and scale
    domeMesh.scale.set(1, 1, 1);
    domeWireMesh.scale.set(1, 1, 1);
    domePreviewMesh.scale.set(1, 1, 1);
    domeMesh.position.set(0, 0, 0);
    domeWireMesh.position.set(0, 0, 0);
    domePreviewMesh.position.set(0, 0, 0);
    domePreviewMesh.visible = false;
    
    // Show timer
    domeTimerEl.style.display = 'block';
    domeMesh.scale.set(1, 1, 1);
    domeWireMesh.scale.set(1, 1, 1);
    
    // Reset and show all game elements
    car.visible = true;
    npcMeshes.forEach(im => im.visible = true);
    treeGroup.visible = true;
    lightGroup.visible = true;
    signGroup.visible = true;
    benchGroup.visible = true;
    
    // Initial spawn at safe road position near center
    carPos.set(0, 0.1, 0);
    carVel.set(0, 0, 0);
    speed = 0;
    heading = 0;
    hp = 100;
    invuln = 0;
    lives = 3;
    weaponLevel = 1;
    speedBoost = 0;
    shieldTime = 0;
    trailTime = 0;
    bulletImpactCount = 0;
    wasStoppedForPushAudio = true;
    pushForwardArmed = true;
    
    respawnPoint.copy(carPos);
    updateScoreDisplay();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    // Prime bgMusic during this user-gesture so the browser allows it to play later
    bgMusic.play().catch(() => {});
    bgMusic.pause();
    bgMusic.currentTime = 0;
  try{ renderer.domElement.focus(); document.body.focus(); window.focus(); }catch(e){}
  // Snap camera immediately to the correct behind-the-car position
  _camSnapped = false;
  resetCameraToCarImmediate();
  renderFrame();
  };
  
  // Countdown system
  function startCountdown() {
    let count = 3;
    const countdownEl = document.getElementById('countdown');
    countdownEl.style.display = 'block';
    countdownEl.textContent = count;
    playAudioOneShot(oneShotAudioPaths.startCountdown, 0.55);
    
    const countdownInterval = setInterval(() => {
      count--;
      if(count > 0) {
        countdownEl.textContent = count;
        playAudioOneShot(oneShotAudioPaths.startCountdown, 0.55);
        countdownEl.style.animation = 'shake 0.3s ease-in-out';
        setTimeout(() => countdownEl.style.animation = '', 300);
      } else {
        countdownEl.textContent = 'FIGHT!';
        countdownEl.style.color = '#ff4444';
        countdownEl.style.fontSize = '84px';
        countdownEl.style.animation = 'shake 0.5s ease-in-out';
        
        setTimeout(() => {
          countdownEl.style.display = 'none';
          gameState = 'playing';
          gameStartTime = performance.now() / 1000;
          stopAllLoopingAudio();
          bgMusic.currentTime = 0;
          bgMusic.play().catch(() => {});
          renderer.domElement.style.pointerEvents = 'auto';
          updateHUD();
          updateScoreDisplay();
          // Reset countdown styles
          countdownEl.style.color = 'white';
          countdownEl.style.fontSize = '72px';
          countdownEl.style.animation = '';
        }, 1000);
        
        clearInterval(countdownInterval);
      }
    }, 1000);
  }

  let centerAlertTimeoutId = null;
  function showCenterAlert(text, color = '#ff4444', duration = 1800, fontSize = '84px') {
    const countdownEl = document.getElementById('countdown');
    if(centerAlertTimeoutId != null) {
      clearTimeout(centerAlertTimeoutId);
      centerAlertTimeoutId = null;
    }
    countdownEl.style.display = 'block';
    countdownEl.textContent = text;
    countdownEl.style.color = color;
    countdownEl.style.fontSize = fontSize;
    countdownEl.style.animation = 'shake 0.5s ease-in-out';
    centerAlertTimeoutId = setTimeout(() => {
      countdownEl.style.display = 'none';
      countdownEl.style.color = 'white';
      countdownEl.style.fontSize = '72px';
      countdownEl.style.animation = '';
      centerAlertTimeoutId = null;
    }, duration);
  }
  
  function showInstructions() {
    const content = document.getElementById('menuContent');
    content.innerHTML = `
      <h1>INSTRUCTIONS</h1>
      <div style="text-align:left;max-width:400px">
        <p><strong>🚗 DRIVING:</strong><br>
        W / S or Arrow Keys - Accelerate &amp; brake<br>
        <strong>Mouse</strong> - Steer (point where you want to go)<br>
        Space - Handbrake for tight turns</p>
        
        <p><strong>🔫 COMBAT:</strong><br>
        Left Mouse Button or Ctrl - Fire bullets<br>
        Hold for rapid fire</p>
        
        <p><strong>🛡️ SURVIVAL:</strong><br>
        • Your blue trail destroys enemies<br>
        • Enemy red trails are FATAL - avoid them!<br>
        • Bullets punch holes through trails<br>
        • Destroy buildings for points and debris</p>
        
        <p><strong>🎯 SCORING:</strong><br>
        Enemy Car: 500 points<br>
        Building: 100 points<br>
        Survival bonus over time</p>
      </div>
      <button type="button" class="menu-btn" id="backToMenuBtn" onclick="backToMenu()">BACK</button>
      <button type="button" class="menu-btn" id="playNowBtn" onclick="startGame()">PLAY NOW</button>
    `;
  }
  
  function backToMenu() {
    clearResultFlow();
    latestMatchResult = null;
    stopAllLoopingAudio();
    safePauseAudio(bgMusic);
    const content = document.getElementById('menuContent');
    content.innerHTML = `
      <h1>BATTLE ROYALE: CARS</h1>
      <p>Navigate the neon city grid in this high-speed combat racer!</p>
      <p><strong>WASD</strong> - Throttle/Brake • <strong>Mouse</strong> - Steer • <strong>Click/Ctrl</strong> - Fire<br>
         <strong>Space</strong> - Handbrake • <strong>R</strong> - Reset</p>
      ${leaderboardHTML()}
      <button type="button" class="menu-btn" id="startGameBtn2" onclick="startGame()">START GAME</button>
    `;
    // Make sure the menu is visible and canvas doesn't block UI
    document.getElementById('gameMenu').style.display = 'flex';
    try{ renderer.domElement.style.pointerEvents = 'none'; }catch(e){}
  }
  
  function gameOver() {
    showMatchResult('defeat');
  }

  // ---------- Renderer / Scene ----------
  const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
  let DPR=Math.min(window.devicePixelRatio || 1, 1.75); const applyDPR=()=>{ renderer.setPixelRatio(DPR); renderer.setSize(window.innerWidth, window.innerHeight); };
  applyDPR(); renderer.setClearColor(0x1e2233,1); renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.appendChild(renderer.domElement);
  window.renderer = renderer;
  // Ensure the WebGL canvas doesn't block the menu overlay. Keep it fixed and behind UI.
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.left = '0';
  renderer.domElement.style.top = '0';
  renderer.domElement.tabIndex = 0;
  document.body.tabIndex = 0;
  // Keep canvas behind UI; remove temporary diagnostic styles
  renderer.domElement.style.zIndex = '0';
  try{ renderer.domElement.style.outline = ''; renderer.domElement.style.backgroundColor = ''; }catch(e){}
  renderer.domElement.style.width = '100vw';
  renderer.domElement.style.height = '100vh';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.visibility = 'visible';
  renderer.domElement.style.opacity = '1';
  // While the menu is visible, allow clicks to pass through the canvas to the UI
  renderer.domElement.style.pointerEvents = 'none';
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1b2030);
  window.scene = scene;

  const makeLitMaterial = (color, overrides = {}) => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.08,
    ...overrides
  });
  const makeGlassMaterial = (color, overrides = {}) => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.18,
    metalness: 0.22,
    transparent: true,
    opacity: 0.9,
    ...overrides
  });
  function scaleTopVertices(geo, scaleX, scaleZ){
    const pos = geo.attributes.position;
    for(let i = 0; i < pos.count; i++){
      if(pos.getY(i) > 0){
        pos.setX(i, pos.getX(i) * scaleX);
        pos.setZ(i, pos.getZ(i) * scaleZ);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }
  function createTaperedBoxGeometry(w, h, d, scaleX = 0.9, scaleZ = 0.9){
    return scaleTopVertices(new THREE.BoxGeometry(w, h, d, 1, 1, 1), scaleX, scaleZ);
  }
  function createBeveledTowerGeometry(w, h, d){
    const geo = new THREE.BoxGeometry(w, h, d, 1, 4, 1);
    const pos = geo.attributes.position;
    for(let i = 0; i < pos.count; i++){
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + h * 0.5) / h, 0, 1);
      const inset = 1 - 0.14 * t;
      pos.setX(i, pos.getX(i) * inset);
      pos.setZ(i, pos.getZ(i) * (1 - 0.1 * t));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }



  // ---------- Camera ----------
  const cam = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 3000);
  let CAM_DIST=10.5, CAM_HEIGHT=4.4, LOOK_AHEAD=3.8;
  // Snap camera to its correct behind-the-car position immediately so it
  // never starts buried inside the car on the first frame.
  cam.position.set(0, CAM_HEIGHT, CAM_DIST);
  cam.lookAt(0, 1.2, 0);
  window.cam = cam;
  // Fallback lighting
  try{
    const fallbackAmbient = new THREE.AmbientLight(0xdde6ff, 0.45);
    scene.add(fallbackAmbient);
    const skyLight = new THREE.HemisphereLight(0xbfd8ff, 0x1c2333, 0.7);
    scene.add(skyLight);
    const fallbackDir = new THREE.DirectionalLight(0xfff3d2, 1.15);
    fallbackDir.position.set(8, 16, 10);
    scene.add(fallbackDir);
  }catch(e){ console.log('fallback lighting error', e); }

  window.addEventListener('resize', ()=>{ applyDPR(); cam.aspect=window.innerWidth/window.innerHeight; cam.updateProjectionMatrix(); });

  function renderFrame(){
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.visibility = 'visible';
    renderer.domElement.style.opacity = '1';
    renderer.render(scene, cam);
  }

  // ---------- Camera shake (NaN-safe) ----------
  let shakeTime=0, shakeBase=0, shakeMag=0;
  function addShake(mag,dur){ shakeBase=Math.max(shakeBase,dur); shakeTime=Math.max(shakeTime,dur); shakeMag=Math.max(shakeMag,mag); }

  // ---------- World grid ----------
  const ground=new THREE.Mesh(new THREE.PlaneGeometry((STEP)*(HALF*2+2),(STEP)*(HALF*2+2)), makeLitMaterial(0x2a3345, {roughness:0.94, metalness:0.02}));
  ground.rotation.x=-Math.PI/2; ground.position.y=-0.01; scene.add(ground);

  const roadMat=makeLitMaterial(0x111318, {roughness:0.96, metalness:0.04});
  const addRoad=(w,l,x,z)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,0.02,l),roadMat); m.position.set(x,0,z); scene.add(m); };
  for(let i=-HALF;i<=HALF;i++){ addRoad((STEP)*(HALF*2+1), ROAD, 0, i*STEP); addRoad(ROAD, (STEP)*(HALF*2+1), i*STEP, 0); }

  // stripes
  const stripeGeo=new THREE.BoxGeometry(1.4,0.01,0.2);
  const stripeMat=makeLitMaterial(0xf1e9b8, {roughness:0.55, metalness:0.05, emissive:0x665d1b, emissiveIntensity:0.15});
  const stripesA=new THREE.InstancedMesh(stripeGeo,stripeMat,(HALF*2+1)*(HALF*2));
  const stripesB=new THREE.InstancedMesh(stripeGeo,stripeMat,(HALF*2+1)*(HALF*2));
  scene.add(stripesA,stripesB);
  { let i=0; for(let k=-HALF;k<=HALF;k++) for(let t=-HALF;t<HALF;t++) stripesA.setMatrixAt(i++, new THREE.Matrix4().makeTranslation(t*STEP+STEP/2,0.011,k*STEP)); stripesA.instanceMatrix.needsUpdate=true; }
  { let i=0; const RY=new THREE.Matrix4().makeRotationY(Math.PI/2); for(let k=-HALF;k<=HALF;k++) for(let t=-HALF;t<HALF;t++) stripesB.setMatrixAt(i++, new THREE.Matrix4().makeTranslation(k*STEP,0.011,t*STEP+STEP/2).multiply(RY)); stripesB.instanceMatrix.needsUpdate=true; }

  const aabbIntersectsRoad=(minX,maxX,minZ,maxZ)=>{
    const ix0=Math.floor((minX-ROAD*0.5)/STEP), ix1=Math.ceil((maxX+ROAD*0.5)/STEP);
    for(let ix=ix0; ix<=ix1; ix++){ const rx=ix*STEP, rxMin=rx-ROAD*0.5, rxMax=rx+ROAD*0.5; if(maxX>=rxMin && minX<=rxMax) return true; }
    const iz0=Math.floor((minZ-ROAD*0.5)/STEP), iz1=Math.ceil((maxZ+ROAD*0.5)/STEP);
    for(let iz=iz0; iz<=iz1; iz++){ const rz=iz*STEP, rzMin=rz-ROAD*0.5, rzMax=rz+ROAD*0.5; if(maxZ>=rzMin && minZ<=rzMax) return true; }
    return false;
  };

  // ---------- Buildings spawn ----------
  const palette=[0x6aa3ff,0x87b0ff,0x4e76ba,0x6d7a9c,0x5a6c99,0x7f8db3,0x9fb4dd,0x8aa0cc];
  let seed=7; const rng=()=> (seed=(seed*1664525+1013904223)>>>0, seed/4294967296);
  const buildingsParams=[]; // {id,bx,bz,w,d,h,minX,maxX,minZ,maxZ,alive}
  let nextBuildingId=1;

  const cellsPerSide=3, cellSize=LOT/cellsPerSide, lotMargin=1.5, minFootprint=2.8;
  for(let gx=-HALF; gx<=HALF; gx++){
    for(let gz=-HALF; gz<=HALF; gz++){
      if(Math.abs(gx)<=1 && Math.abs(gz)<=1) continue;
      const blockCx=gx*STEP, blockCz=gz*STEP;
      for(let cx=0; cx<cellsPerSide; cx++){
        for(let cz=0; cz<cellsPerSide; cz++){
          if(rng()<0.22) continue;
          const cellCenterX=blockCx+(-LOT_HALF+cellSize*(cx+0.5));
          const cellCenterZ=blockCz+(-LOT_HALF+cellSize*(cz+0.5));
          const maxW=Math.max(minFootprint, cellSize-2*lotMargin);
          const maxD=Math.max(minFootprint, cellSize-2*lotMargin);
          const w=THREE.MathUtils.clamp((0.55+0.45*rng())*maxW, minFootprint, maxW);
          const d=THREE.MathUtils.clamp((0.55+0.45*rng())*maxD, minFootprint, maxD);
          const h=3+(32-3)*Math.pow(rng(),1.3);
          const jitterMaxX=Math.max(0,(cellSize*0.5-lotMargin)-w*0.5);
          const jitterMaxZ=Math.max(0,(cellSize*0.5-lotMargin)-d*0.5);
          let bx=cellCenterX+(rng()*2-1)*Math.min(jitterMaxX,0.8);
          let bz=cellCenterZ+(rng()*2-1)*Math.min(jitterMaxZ,0.8);
          const halfW=w*0.5, halfD=d*0.5;
          const minX=blockCx-LOT_HALF+lotMargin+halfW, maxX=blockCx+LOT_HALF-lotMargin-halfW;
          const minZ=blockCz-LOT_HALF+lotMargin+halfD, maxZ=blockCz+LOT_HALF-lotMargin-halfD;
          bx=THREE.MathUtils.clamp(bx,minX,maxX); bz=THREE.MathUtils.clamp(bz,minZ,maxZ);
          const bMinX=bx-halfW, bMaxX=bx+halfW, bMinZ=bz-halfD, bMaxZ=bz+halfD;
          if(aabbIntersectsRoad(bMinX,bMaxX,bMinZ,bMaxZ)) continue;
          buildingsParams.push({id:nextBuildingId++, bx,bz,w,d,h, minX:bMinX,maxX:bMaxX,minZ:bMinZ,maxZ:bMaxZ, alive:true, health:20, maxHealth:20});
        }
      }
    }
  }

  // ---------- Building meshes ----------
  const buildingsGroup=new THREE.Group(); scene.add(buildingsGroup);
  const buildingMeshes=new Map();
  const randColor=()=> palette[(rng()*palette.length)|0];
  for(const b of buildingsParams){
    const buildingStyleRoll = rng();
    const buildingGeo = buildingStyleRoll < 0.34
      ? createTaperedBoxGeometry(b.w, b.h, b.d, 0.88, 0.92)
      : buildingStyleRoll < 0.68
        ? createBeveledTowerGeometry(b.w, b.h, b.d)
        : new THREE.BoxGeometry(b.w, b.h, b.d, 1, 2, 1);
    const mesh=new THREE.Mesh(buildingGeo, makeLitMaterial(randColor(), {
      roughness: 0.7 + rng() * 0.18,
      metalness: 0.08 + rng() * 0.08,
      emissive: 0x081018,
      emissiveIntensity: 0.12 + rng() * 0.08
    }));
    mesh.position.set(b.bx,b.h/2,b.bz); mesh.userData.bid=b.id;
    buildingsGroup.add(mesh); buildingMeshes.set(b.id, mesh);
  }

  // ---------- Windows & Doors ----------
  const winGeo=new THREE.PlaneGeometry(0.4,0.6);
  const winMat=makeGlassMaterial(0xd9e6ff, {side:THREE.DoubleSide, emissive:0xfff1a8, emissiveIntensity:0.45});
  const doorGeo=new THREE.PlaneGeometry(0.7,1.2);
  const doorMat=makeLitMaterial(0xb7bfcc, {side:THREE.DoubleSide, roughness:0.52, metalness:0.18});

  const winMatrices=[]; const doorMatrices=[];
  const winIndicesByBid=new Map(); const doorIndexByBid=new Map();
  let winIdxCounter=0, doorIdxCounter=0;

  const addFaceWindows=(bid, facePos,rotY,faceWidth,faceHeight)=>{
    const paneW=0.4, paneH=0.6, gapX=0.25, gapY=0.35, startY=0.6;
    const cols=Math.max(1,Math.floor((faceWidth-0.6)/(paneW+gapX)));
    const rows=Math.max(1,Math.floor((faceHeight-1.0)/(paneH+gapY)));
    const x0=-((cols-1)*(paneW+gapX))/2;
    const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), rotY);
    const s=new THREE.Vector3(1,1,1);
    const arr = winIndicesByBid.get(bid);
    for(let r=0;r<rows;r++){
      for(let c=0;c<cols;c++){
        if(Math.random()<0.18) continue;
        const xoff=x0 + c*(paneW+gapX);
        const y=startY + r*(paneH+gapY);
        const local=new THREE.Vector3(xoff,y,0);
        const world=local.applyQuaternion(q).add(facePos);
        winMatrices.push(new THREE.Matrix4().compose(world,q,s));
        arr.push(winIdxCounter++);
      }
    }
  };

  for(const b of buildingsParams){
    winIndicesByBid.set(b.id, []);
    addFaceWindows(b.id, new THREE.Vector3(b.bx,0,b.bz + b.d/2 + 0.02), 0,           b.w*0.9, b.h);
    addFaceWindows(b.id, new THREE.Vector3(b.bx,0,b.bz - b.d/2 - 0.02), Math.PI,     b.w*0.9, b.h);
    addFaceWindows(b.id, new THREE.Vector3(b.bx + b.w/2 + 0.02,0,b.bz), -Math.PI/2,  b.d*0.9, b.h);
    addFaceWindows(b.id, new THREE.Vector3(b.bx - b.w/2 - 0.02,0,b.bz),  Math.PI/2,  b.d*0.9, b.h);

    const xoff=(Math.random()*2-1)*Math.max(0,b.w*0.5-0.5);
    const doorPos=new THREE.Vector3(b.bx+xoff,0.6,b.bz + b.d/2 + 0.021);
    const dq=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),0);
    doorMatrices.push(new THREE.Matrix4().compose(doorPos,dq,new THREE.Vector3(1,1,1)));
    doorIndexByBid.set(b.id, doorIdxCounter++);
  }

  const winIM=new THREE.InstancedMesh(winGeo,winMat,winMatrices.length);
  const doorIM=new THREE.InstancedMesh(doorGeo,doorMat,doorMatrices.length);
  winIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  doorIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(winIM,doorIM);
  winMatrices.forEach((m,i)=>winIM.setMatrixAt(i,m)); winIM.instanceMatrix.needsUpdate=true;
  doorMatrices.forEach((m,i)=>doorIM.setMatrixAt(i,m)); doorIM.instanceMatrix.needsUpdate=true;

  function hideBuildingDecor(bid){
    const off = new THREE.Matrix4().makeTranslation(0,-999,0);
    const wins = winIndicesByBid.get(bid) || [];
    for(const idx of wins){ winIM.setMatrixAt(idx, off); }
    winIM.instanceMatrix.needsUpdate = true;
    const dIdx = doorIndexByBid.get(bid);
    if(dIdx!=null){ doorIM.setMatrixAt(dIdx, off); doorIM.instanceMatrix.needsUpdate = true; }
  }

  // ---------- Environmental Objects ----------
  
  // Trees (increased count and better placement)
  const MAX_TREES = 200;
  const treeTrunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 3.3, 10);
  const treeFoliageGeo = new THREE.IcosahedronGeometry(1.15, 1);
  const trunkMat = makeLitMaterial(0x7b4d2e, {roughness:0.95, metalness:0.02});
  const foliageMat = makeLitMaterial(0x2b8f4f, {roughness:0.88, metalness:0.01});
  const treeGroup = new THREE.Group(); scene.add(treeGroup);
  
  // Helper function to check if position is safe (not on road)
  function isSafePosition(x, z, radius = 1) {
    return !aabbIntersectsRoad(x - radius, x + radius, z - radius, z + radius);
  }
  
  for(let i = 0; i < MAX_TREES; i++) {
    if(Math.random() < 0.3) continue; // Less sparse placement
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(treeTrunkGeo, trunkMat);
    trunk.position.y = 1.65;
    const foliageLow = new THREE.Mesh(treeFoliageGeo, foliageMat.clone());
    foliageLow.scale.set(1.2, 1.05, 1.2);
    foliageLow.position.y = 2.9;
    const foliageMid = new THREE.Mesh(treeFoliageGeo, foliageMat.clone());
    foliageMid.scale.set(1.0, 1.1, 1.0);
    foliageMid.position.y = 3.95;
    const foliageTop = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.8, 10), foliageMat.clone());
    foliageTop.position.y = 5.05;
    tree.add(trunk, foliageLow, foliageMid, foliageTop);
    tree.rotation.y = Math.random() * Math.PI * 2;
    
    // Better placement algorithm - try multiple positions
    let attempts = 0;
    let placed = false;
    while(attempts < 10 && !placed) {
      const gx = (Math.random() - 0.5) * (HALF * 2 - 1) * STEP;
      const gz = (Math.random() - 0.5) * (HALF * 2 - 1) * STEP;
      
      if(isSafePosition(gx, gz, 1.8)) {
        tree.position.set(gx, 0, gz);
        treeGroup.add(tree);
        placed = true;
      }
      attempts++;
    }
  }
  
  // Traffic Lights (blinking yellow)
  const MAX_LIGHTS = 30;
  const lightPoleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.2, 10);
  const lightArmGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8);
  const lightBoxGeo = createTaperedBoxGeometry(0.34, 0.82, 0.34, 0.92, 0.92);
  const lightGlassGeo = new THREE.CircleGeometry(0.12, 8);
  const poleMat = makeLitMaterial(0x4b4f59, {roughness:0.6, metalness:0.45});
  const lightBoxMat = makeLitMaterial(0x303540, {roughness:0.58, metalness:0.35});
  const yellowLightMat = makeGlassMaterial(0xfff08a, {transparent: true, emissive:0xffd94a, emissiveIntensity:0.9});
  const trafficLights = []; const lightGroup = new THREE.Group(); scene.add(lightGroup);
  
  for(let gx = -HALF; gx <= HALF; gx++) {
    for(let gz = -HALF; gz <= HALF; gz++) {
      if(Math.random() < 0.5) continue; // More traffic lights
      const light = new THREE.Group();
      const pole = new THREE.Mesh(lightPoleGeo, poleMat);
      pole.position.y = 2.1;
      const arm = new THREE.Mesh(lightArmGeo, poleMat);
      arm.position.set(0.36, 3.62, 0);
      arm.rotation.z = Math.PI * 0.5;
      const box = new THREE.Mesh(lightBoxGeo, lightBoxMat);
      box.position.set(0.74, 3.62, 0);
      
      const yellowLight = new THREE.Mesh(lightGlassGeo, yellowLightMat);
      yellowLight.position.set(0.74, 3.62, 0.18);
      
      light.add(pole, arm, box, yellowLight);
      light.rotation.y = (gx + gz) % 2 === 0 ? Math.PI * 0.5 : 0;
      light.position.set(gx * STEP + (ROAD/2 + 1), 0, gz * STEP + (ROAD/2 + 1));
      lightGroup.add(light);
      trafficLights.push({mesh: light, yellowLight, blinkTimer: Math.random() * 2});
    }
  }
  
  // Street Signs (way more)
  const MAX_SIGNS = 80;
  const signPoleGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.6, 10);
  const signBoardGeo = createTaperedBoxGeometry(1.2, 0.78, 0.12, 0.96, 0.96);
  const signMat = makeLitMaterial(0x4a9eff, {roughness:0.48, metalness:0.18, emissive:0x102844, emissiveIntensity:0.18});
  const signGroup = new THREE.Group(); scene.add(signGroup);
  
  for(let i = 0; i < MAX_SIGNS; i++) {
    if(Math.random() < 0.4) continue; // More signs
    const sign = new THREE.Group();
    const pole = new THREE.Mesh(signPoleGeo, poleMat);
    pole.position.y = 1.25;
    const board = new THREE.Mesh(signBoardGeo, signMat.clone());
    board.position.y = 2.2;
    board.rotation.z = (Math.random() - 0.5) * 0.08;
    sign.add(pole, board);
    
    let attempts = 0;
    let placed = false;
    while(attempts < 8 && !placed) {
      const x = (Math.random() - 0.5) * (HALF * 2 - 1) * STEP;
      const z = (Math.random() - 0.5) * (HALF * 2 - 1) * STEP;
      
      if(isSafePosition(x, z, 0.8)) {
        sign.position.set(x, 0, z);
        signGroup.add(sign);
        placed = true;
      }
      attempts++;
    }
  }
  
  // Benches (way more)
  const MAX_BENCHES = 60;
  const benchSeatGeo = createTaperedBoxGeometry(1.55, 0.12, 0.56, 0.96, 0.96);
  const benchBackGeo = createTaperedBoxGeometry(1.5, 0.5, 0.12, 0.98, 0.96);
  const benchLegGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.42, 8);
  const benchMat = makeLitMaterial(0x865437, {roughness:0.9, metalness:0.04});
  const benchGroup = new THREE.Group(); scene.add(benchGroup);
  
  for(let i = 0; i < MAX_BENCHES; i++) {
    if(Math.random() < 0.4) continue; // More benches
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(benchSeatGeo, benchMat);
    seat.position.y = 0.4;
    const back = new THREE.Mesh(benchBackGeo, benchMat);
    back.position.set(0, 0.65, -0.2);
    
    // Legs
    const leg1 = new THREE.Mesh(benchLegGeo, benchMat); leg1.position.set(-0.6, 0.2, 0.15);
    const leg2 = new THREE.Mesh(benchLegGeo, benchMat); leg2.position.set(0.6, 0.2, 0.15);
    const leg3 = new THREE.Mesh(benchLegGeo, benchMat); leg3.position.set(-0.6, 0.2, -0.15);
    const leg4 = new THREE.Mesh(benchLegGeo, benchMat); leg4.position.set(0.6, 0.2, -0.15);
    
    bench.add(seat, back, leg1, leg2, leg3, leg4);
    bench.rotation.y = Math.random() * Math.PI * 2;
    
    let attempts = 0;
    let placed = false;
    while(attempts < 8 && !placed) {
      const x = (Math.random() - 0.5) * (HALF * 2 - 2) * STEP;
      const z = (Math.random() - 0.5) * (HALF * 2 - 2) * STEP;
      
      if(isSafePosition(x, z, 1.2)) {
        bench.position.set(x, 0, z);
        benchGroup.add(bench);
        placed = true;
      }
      attempts++;
    }
  }
  
  // Collision arrays for props
  const propCollisions = [];
  
  // Add trees to collision system
  for(let i = 0; i < treeGroup.children.length; i++) {
    const tree = treeGroup.children[i];
    propCollisions.push({
      type: 'tree',
      x: tree.position.x,
      z: tree.position.z,
      radius: 1.2,
      hp: 3,
      maxHp: 3,
      mesh: tree,
      destroyed: false
    });
  }
  
  // Add traffic lights to collision system
  for(let i = 0; i < lightGroup.children.length; i++) {
    const light = lightGroup.children[i];
    propCollisions.push({
      type: 'light',
      x: light.position.x,
      z: light.position.z,
      radius: 0.8,
      hp: 3,
      maxHp: 3,
      mesh: light,
      destroyed: false
    });
  }
  
  // Add signs to collision system
  for(let i = 0; i < signGroup.children.length; i++) {
    const sign = signGroup.children[i];
    propCollisions.push({
      type: 'sign',
      x: sign.position.x,
      z: sign.position.z,
      radius: 0.6,
      hp: 2,
      maxHp: 2,
      mesh: sign,
      destroyed: false
    });
  }
  
  // Add benches to collision system
  for(let i = 0; i < benchGroup.children.length; i++) {
    const bench = benchGroup.children[i];
    propCollisions.push({
      type: 'bench',
      x: bench.position.x,
      z: bench.position.z,
      radius: 1.0,
      hp: 2,
      maxHp: 2,
      mesh: bench,
      destroyed: false
    });
  }
  
  // Update traffic lights (blinking yellow)
  function updateTrafficLights(time) {
    trafficLights.forEach(light => {
      light.blinkTimer += 0.016; // Approximate 60fps
      const isOn = Math.sin(light.blinkTimer * 4) > 0; // Blink every ~0.78 seconds
      
      if(light.yellowLight && light.yellowLight.material) {
        light.yellowLight.material.color.setHex(isOn ? 0xffff33 : 0x444400);
        light.yellowLight.material.opacity = isOn ? 1.0 : 0.3;
      }
    });
  }

  // ---------- Static props & collision helpers ----------
  const obstacleCircles=[];
  (function spawnBollards(){
    const r=0.22, h=0.9, y=h/2;
    const geo=new THREE.CylinderGeometry(r,r,h,8);
    const mat=makeLitMaterial(0xd9bf6a, {roughness:0.62, metalness:0.38});
    const im=new THREE.InstancedMesh(geo,mat,(2*HALF+1)*(2*HALF+1)*4);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    let idx=0;
    for(let gx=-HALF; gx<=HALF; gx++){
      for(let gz=-HALF; gz<=HALF; gz++){
        if(Math.random()<0.7) continue;
        const cx=gx*STEP, cz=gz*STEP;
        const offs=[[ ROAD/2+0.7, ROAD/2+0.7],[-(ROAD/2+0.7), ROAD/2+0.7],[ ROAD/2+0.7,-(ROAD/2+0.7)],[-(ROAD/2+0.7),-(ROAD/2+0.7)]];
        for(const [ox,oz] of offs){
          const x=cx+ox, z=cz+oz;
          im.setMatrixAt(idx++, new THREE.Matrix4().makeTranslation(x,y,z));
          obstacleCircles.push({x,z,r});
        }
      }
    }
    im.count=idx; scene.add(im);
  })();

  const COLL_CELL=STEP;
  const hashAABB=new Map(), hashCirc=new Map();
  const hkey=(ix,iz)=>ix+','+iz;
  function putAABB(a){
    const ix0=Math.floor(a.minX/COLL_CELL), ix1=Math.floor(a.maxX/COLL_CELL);
    const iz0=Math.floor(a.minZ/COLL_CELL), iz1=Math.floor(a.maxZ/COLL_CELL);
    for(let ix=ix0; ix<=ix1; ix++) for(let iz=iz0; iz<=iz1; iz++){
      const k=hkey(ix,iz); if(!hashAABB.has(k)) hashAABB.set(k,[]); hashAABB.get(k).push(a);
    }
  }
  function putCircle(c){ const ix=Math.floor(c.x/COLL_CELL), iz=Math.floor(c.z/COLL_CELL); const k=hkey(ix,iz); if(!hashCirc.has(k)) hashCirc.set(k,[]); hashCirc.get(k).push(c); }
  for(const b of buildingsParams){ putAABB({minX:b.minX,maxX:b.maxX,minZ:b.minZ,maxZ:b.maxZ,bid:b.id}); }
  for(const c of obstacleCircles){ putCircle(c); }
  const nearbyAABBs=(x,z)=>{ const ix=Math.floor(x/COLL_CELL), iz=Math.floor(z/COLL_CELL); const out=[]; for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++){ const arr=hashAABB.get(hkey(ix+dx,iz+dz)); if(arr) out.push(...arr);} return out; };
  const nearbyCircles=(x,z)=>{ const ix=Math.floor(x/COLL_CELL), iz=Math.floor(z/COLL_CELL); const out=[]; for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++){ const arr=hashCirc.get(hkey(ix+dx,iz+dz)); if(arr) out.push(...arr);} return out; };
  function circleOverlapsAABB(x, z, radius, aabb){
    const cx = THREE.MathUtils.clamp(x, aabb.minX, aabb.maxX);
    const cz = THREE.MathUtils.clamp(z, aabb.minZ, aabb.maxZ);
    const dx = x - cx;
    const dz = z - cz;
    return dx * dx + dz * dz < radius * radius - 1e-9;
  }
  function isCircleBlockedByBuildings(x, z, radius){
    for(const aabb of nearbyAABBs(x, z)){
      if(circleOverlapsAABB(x, z, radius, aabb)) return true;
    }
    return false;
  }
  function resolveCircleVsBuildings(pos, vel, radius){
    let collided = false;
    for(let iter = 0; iter < 3; iter++){
      const aabbs = nearbyAABBs(pos.x, pos.z);
      let fixed = false;
      for(const aabb of aabbs){
        const cx = THREE.MathUtils.clamp(pos.x, aabb.minX, aabb.maxX);
        const cz = THREE.MathUtils.clamp(pos.z, aabb.minZ, aabb.maxZ);
        let dx = pos.x - cx;
        let dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if(d2 >= radius * radius - 1e-9) continue;

        let nx;
        let nz;
        let pen;
        if(d2 > 1e-12){
          const d = Math.sqrt(d2);
          nx = dx / d;
          nz = dz / d;
          pen = radius - d + 1e-3;
        } else {
          const pushLeft = pos.x - aabb.minX + radius + 1e-3;
          const pushRight = aabb.maxX - pos.x + radius + 1e-3;
          const pushDown = pos.z - aabb.minZ + radius + 1e-3;
          const pushUp = aabb.maxZ - pos.z + radius + 1e-3;
          const minPush = Math.min(pushLeft, pushRight, pushDown, pushUp);
          if(minPush === pushLeft){
            nx = -1; nz = 0; pen = pushLeft;
          } else if(minPush === pushRight){
            nx = 1; nz = 0; pen = pushRight;
          } else if(minPush === pushDown){
            nx = 0; nz = -1; pen = pushDown;
          } else {
            nx = 0; nz = 1; pen = pushUp;
          }
        }

        pos.x += nx * pen;
        pos.z += nz * pen;
        if(vel){
          const vn = vel.x * nx + vel.z * nz;
          if(vn < 0){
            vel.x -= vn * nx;
            vel.z -= vn * nz;
          }
        }
        collided = true;
        fixed = true;
      }
      if(!fixed) break;
    }
    return collided;
  }
  function removeBuildingFromHash(b){
    const ix0=Math.floor(b.minX/COLL_CELL), ix1=Math.floor(b.maxX/COLL_CELL);
    const iz0=Math.floor(b.minZ/COLL_CELL), iz1=Math.floor(b.maxZ/COLL_CELL);
    for(let ix=ix0; ix<=ix1; ix++) for(let iz=iz0; iz<=iz1; iz++){
      const k=hkey(ix,iz); const arr=hashAABB.get(k); if(!arr) continue;
      hashAABB.set(k, arr.filter(v=>v.bid!==b.id));
    }
  }

  // ---------- Battle Royale Dome System ----------
  const DOME_MAX_RADIUS = STEP * (HALF + 2); // Start larger than the map
  let domeRadius = DOME_MAX_RADIUS;
  let domeTargetRadius = DOME_MAX_RADIUS;
  let domeTimer = 0;
  let domePhase = 1; // Start with circle 1
  let domeShrinking = false;
  let domeShrinkTimer = 0;
  let domeState = 'waiting'; // 'waiting', 'shrinking', 'final'
  const DOME_WAIT_TIMES = [60, 30, 15];
  const DOME_WARNING_TIME = 10; // Final warning window before shrink
  const DOME_SHRINK_DURATIONS = [24, 18, 16];
  const DOME_MIN_RADIUS = STEP * 2; // Minimum size
  const DOME_END_RADIUS = STEP * 0.75;
  const MAX_DOME_PHASES = DOME_WAIT_TIMES.length;
  let currentDomeWaitTime = DOME_WAIT_TIMES[0];
  let currentDomeShrinkDuration = DOME_SHRINK_DURATIONS[0];
  let isFinalDomeCollapse = false;
  let domePreviewPrepared = false;
  let lastDomeCountdownBeep = 0;
  
  // Fixed circle sizing: full map, then 2/3, then 1/3.
  function getRadiusForPhase(phase) {
    if(phase <= 1) return DOME_MAX_RADIUS;
    if(phase === 2) return DOME_MAX_RADIUS * (2 / 3);
    if(phase === 3) return DOME_MAX_RADIUS * (1 / 3);
    return DOME_END_RADIUS;
  }
  function getWaitTimeForPhase(phase) {
    return DOME_WAIT_TIMES[Math.max(0, Math.min(DOME_WAIT_TIMES.length - 1, phase - 1))];
  }
  function getShrinkDurationForPhase(phase) {
    return DOME_SHRINK_DURATIONS[Math.max(0, Math.min(DOME_SHRINK_DURATIONS.length - 1, phase - 1))];
  }
  function getDomePhaseLabel(phase) {
    return phase >= MAX_DOME_PHASES ? 'Final Circle' : `Circle ${phase}`;
  }
  function getNextTargetRadiusForPhase(phase) {
    if(phase > MAX_DOME_PHASES) return DOME_END_RADIUS;
    return getRadiusForPhase(phase);
  }
  
  // Dome center (starts at origin, then moves randomly)
  let domeCenterX = 0;
  let domeCenterZ = 0;
  let domeCenterTargetX = 0;
  let domeCenterTargetZ = 0;
  
  // Timer display elements
  const domeTimerEl = document.getElementById('domeTimer');
  const domePhaseTextEl = document.getElementById('domePhaseText');
  const domeTimeTextEl = document.getElementById('domeTimeText');
  
  // Generate random dome center within current bounds
  function generateRandomDomeCenter(currentRadius) {
    const maxOffset = currentRadius * 0.3; // Center can move up to 30% of current radius
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * maxOffset;
    return {
      x: Math.cos(angle) * distance,
      z: Math.sin(angle) * distance
    };
  }
  
  // Create procedural dome geometry
  function createDomeGeometry(radius, segments = 32) {
    const geometry = new THREE.SphereGeometry(radius, segments, segments/2, 0, Math.PI * 2, 0, Math.PI/2);
    return geometry;
  }
  
  // Create dome visual
  let domeGeometry = createDomeGeometry(domeRadius);
  const domeMaterial = new THREE.MeshBasicMaterial({
    color: 0xff4444,
    transparent: true,
    opacity: 0.15,
    side: THREE.DoubleSide,
    wireframe: false
  });
  const domeMesh = new THREE.Mesh(domeGeometry, domeMaterial);
  domeMesh.position.set(domeCenterX, 0, domeCenterZ);
  scene.add(domeMesh);
  
  // Create dome wireframe for better visibility
  const domeWireGeometry = createDomeGeometry(domeRadius);
  const domeWireMaterial = new THREE.MeshBasicMaterial({
    color: 0xff6666,
    transparent: true,
    opacity: 0.8,
    wireframe: true
  });
  const domeWireMesh = new THREE.Mesh(domeWireGeometry, domeWireMaterial);
  domeWireMesh.position.set(domeCenterX, 0, domeCenterZ);
  scene.add(domeWireMesh);
  
  // Create dome preview wireframe (next circle edge)
  const domePreviewGeometry = createDomeGeometry(domeRadius * 0.8);
  const domePreviewMaterial = new THREE.MeshBasicMaterial({
    color: 0xffff00, // Yellow for next circle
    transparent: true,
    opacity: 0.3,
    wireframe: true
  });
  const domePreviewMesh = new THREE.Mesh(domePreviewGeometry, domePreviewMaterial);
  domePreviewMesh.position.set(domeCenterX, 0, domeCenterZ);
  domePreviewMesh.visible = false; // Hidden by default
  scene.add(domePreviewMesh);
  
  // Update dome system
  function updateDome(dt) {
    domeTimer += dt;
    
    // Update timer display
    function updateTimerDisplay() {
      if(domeState === 'final') {
        domeTimerEl.style.display = 'none';
        return;
      }
      
      domeTimerEl.style.display = 'block';
      domePhaseTextEl.textContent = getDomePhaseLabel(domePhase);
      
      // Show respawn warning after circle 3
      if(domePhase >= MAX_DOME_PHASES && Math.floor(domeTimer * 2) % 2 === 0) {
        document.getElementById('topWarning').textContent = '❌ RESPAWN CLOSED - No respawns after Circle 3!';
        document.getElementById('topWarning').style.display = 'block';
      } else {
        document.getElementById('topWarning').style.display = 'none';
      }
      
      if(domeState === 'waiting') {
        const timeLeft = Math.max(0, currentDomeWaitTime - domeTimer);
        domeTimeTextEl.textContent = Math.ceil(timeLeft);
        domeTimeTextEl.style.color = timeLeft <= DOME_WARNING_TIME ? '#ff4444' : '#ffffff';
        domeTimerEl.style.borderColor = timeLeft <= DOME_WARNING_TIME ? '#ff4444' : '#444444';
      } else if(domeState === 'shrinking') {
        const timeLeft = Math.max(0, currentDomeShrinkDuration - domeShrinkTimer);
        domeTimeTextEl.textContent = Math.ceil(timeLeft);
        domeTimeTextEl.style.color = '#ff8844';
        domeTimerEl.style.borderColor = '#ff8844';
      }
    }
    
    updateTimerDisplay();
    
    // State machine for dome phases
    if(domeState === 'waiting') {
      const timeLeft = Math.max(0, currentDomeWaitTime - domeTimer);
      
      const previewRevealTime = currentDomeWaitTime * 0.5;
      if(!domePreviewPrepared && timeLeft <= previewRevealTime) {
        // Calculate next dome position for preview
        const newRadius = getNextTargetRadiusForPhase(domePhase + 1);
        const newCenter = generateRandomDomeCenter(newRadius);
        domeCenterTargetX = newCenter.x;
        domeCenterTargetZ = newCenter.z;
        domeTargetRadius = newRadius;
        
        // Preview only shown on minimap (not in 3D world)
        domePreviewMesh.visible = false;
        
        note('Next safe zone revealed on minimap!');
        domePreviewPrepared = true;
        lastDomeCountdownBeep = 0;
      }

      const beepSecond = Math.ceil(timeLeft);
      if(domePreviewPrepared && beepSecond >= 1 && beepSecond <= 3 && beepSecond !== lastDomeCountdownBeep) {
        playAudioOneShot(oneShotAudioPaths.circleClose, 0.42);
        lastDomeCountdownBeep = beepSecond;
      }
      
      // Check if time to start shrinking
      if(domeTimer >= currentDomeWaitTime) {
        domeState = 'shrinking';
        domeShrinking = true;
        domeShrinkTimer = 0;
        domeTimer = 0;
        currentDomeShrinkDuration = getShrinkDurationForPhase(domePhase);
        isFinalDomeCollapse = domePhase >= MAX_DOME_PHASES;
        domePreviewPrepared = false;
        lastDomeCountdownBeep = 0;
        
        // Hide preview during shrinking
        domePreviewMesh.visible = false;
        
        // Store starting values for smooth interpolation
        window.domeStartRadius = domeRadius;
        window.domeStartCenterX = domeCenterX;
        window.domeStartCenterZ = domeCenterZ;
        
        note(isFinalDomeCollapse ? 'FINAL CIRCLE collapsing to the end!' : `BATTLE ROYALE: ${getDomePhaseLabel(domePhase + 1)} incoming!`);
        sounds.destroy(); // Shrink sound
      }
    }
    
    // Handle gradual shrinking over 10 seconds
    if(domeState === 'shrinking') {
      domeShrinkTimer += dt;
      const shrinkProgress = Math.min(1, domeShrinkTimer / currentDomeShrinkDuration);
      
      // Smooth interpolation for radius (gradually shrinking)
      domeRadius = window.domeStartRadius + (domeTargetRadius - window.domeStartRadius) * shrinkProgress;
      
      // Smooth interpolation for center position (gradually moving)
      domeCenterX = window.domeStartCenterX + (domeCenterTargetX - window.domeStartCenterX) * shrinkProgress;
      domeCenterZ = window.domeStartCenterZ + (domeCenterTargetZ - window.domeStartCenterZ) * shrinkProgress;
      
      // Update dome visual scale
      const scaleRatio = domeRadius / (STEP * (HALF + 2)); // Base scale
      domeMesh.scale.set(scaleRatio, scaleRatio, scaleRatio);
      domeWireMesh.scale.set(scaleRatio, scaleRatio, scaleRatio);
      
      // Update dome position
      domeMesh.position.set(domeCenterX, 0, domeCenterZ);
      domeWireMesh.position.set(domeCenterX, 0, domeCenterZ);
      
      // Finish shrinking
      if(shrinkProgress >= 1) {
        domeShrinking = false;
        domeShrinkTimer = 0;
        domePreviewPrepared = false;
        lastDomeCountdownBeep = 0;
        domeCenterX = domeCenterTargetX;
        domeCenterZ = domeCenterTargetZ;
        domeRadius = domeTargetRadius;
        
        // Clean up temporary variables
        delete window.domeStartRadius;
        delete window.domeStartCenterX;
        delete window.domeStartCenterZ;
        
        if(isFinalDomeCollapse) {
          domeState = 'final';
          domeTimer = 0;
          note('Final zone established! Last car alive wins.');
        } else {
          domePhase++;
          currentDomeWaitTime = getWaitTimeForPhase(domePhase);
          domeState = 'waiting';
          domeTimer = 0;
          note(`${getDomePhaseLabel(domePhase)} established!`);
          if(domePhase === MAX_DOME_PHASES) {
            showCenterAlert('FINAL CIRCLE', '#ff2a2a', 2200, '90px');
          }
        }
      }
    }
    
    // Check if player is outside dome
    const playerDist = Math.sqrt((carPos.x - domeCenterX) ** 2 + (carPos.z - domeCenterZ) ** 2);
    if(playerDist > domeRadius) {
      // 25% gradual damage per second outside dome
      const damagePerSecond = 25;
      damagePlayer(damagePerSecond * dt);
      playPulseSound('outside-zone', 0.8);
      
      if(Math.floor(domeTimer * 2) % 2 === 0) { // Flash message
        note('OUTSIDE SAFE ZONE! Taking damage!');
      }
      
      // Push player toward dome center
      const pushForce = 8.0;
      const centerDir = new THREE.Vector3(domeCenterX - carPos.x, 0, domeCenterZ - carPos.z).normalize();
      carVel.addScaledVector(centerDir, pushForce * dt);
    } else if(playerDist > domeRadius - 5) {
      // Warning when close to edge
      if(Math.floor(domeTimer * 4) % 4 === 0) { // Less frequent warning
        note('Approaching zone edge!');
      }
    }
    
    // Move NPCs toward dome center when outside
    for(let i = npcs.length - 1; i >= 0; i--) { // Safe reverse iteration
      const npc = npcs[i];
      if(!npc) continue; // Safety check
      
      const npcDist = Math.sqrt((npc.x - domeCenterX) ** 2 + (npc.z - domeCenterZ) ** 2);
      
      // NPCs take damage when outside dome
      if(npcDist > domeRadius) {
        // NPCs take 50% damage per second (more than player's 25%)
        const npcDamagePerSecond = 50 * dt;
        npc.hp = (npc.hp || 100) - npcDamagePerSecond;
        
        // Destroy NPC if health depletes
        if(npc.hp <= 0) {
          // Create explosion effect
          spawnDebrisBox(
            new THREE.Vector3(npc.x - 0.8, 0, npc.z - 0.8), 
            new THREE.Vector3(npc.x + 0.8, 1.2, npc.z + 0.8), 
            15, 6.0, true
          );
          
          // Clear NPC trails when destroyed by dome
          clearNPCTrails(i);
          
          // In battle royale mode, reduce total count OR respawn in first 3 circles
          if(isBattleRoyaleActive() && domePhase >= MAX_DOME_PHASES) {
            // After circle 3, no more respawns
            npcs.splice(i, 1);
            NPC_COUNT = npcs.length; // Update count to match array
            
            // Check for victory
            if(NPC_COUNT <= 0) {
              showBattleRoyaleVictory();
            }
          } else {
            // Respawn NPC near dome edge during first 3 circles
            spawnNPCNearDomeEdge(i);
          }
          
          // Add score for dome kill
          updateScore(200, 'enemy');
          sounds.destroy();
          continue;
        }
      } else {
        // Restore NPC health when in safe zone
        npc.hp = Math.min(100, (npc.hp || 100) + 20 * dt);
      }
      
      if(npcDist > domeRadius - 8) { // NPCs avoid edge with larger buffer
        // Force turn toward dome center
        const toDomeCenterX = domeCenterX - npc.x;
        const toDomeCenterZ = domeCenterZ - npc.z;
        
        if(npc.axis === 'h') {
          npc.sign = toDomeCenterX > 0 ? 1 : -1; // Turn toward dome center X
        } else {
          npc.sign = toDomeCenterZ > 0 ? 1 : -1; // Turn toward dome center Z
        }
      }
    }
  }

  // ---------- Battle Royale Helper Functions ----------
  function isBattleRoyaleActive() {
    return domeState === 'waiting' || domeState === 'shrinking' || domeState === 'final';
  }
  
  function showBattleRoyaleVictory() {
    if(gameState === 'resultSplash' || gameState === 'resultMenu') return;
    if(hp <= 0 || lives <= 0) {
      showMatchResult('defeat');
      return;
    }
    updateScore(5000, 'victory');
    showMatchResult('victory');
  }

  // ---------- Debris (slows vehicles, no damage) ----------
  const MAX_DEBRIS=600;
  const debrisGeo=new THREE.BoxGeometry(0.7,0.7,0.7);
  const debrisMat=makeLitMaterial(0xc7c7c7, {roughness:0.72, metalness:0.12});
  const debrisIM=new THREE.InstancedMesh(debrisGeo,debrisMat,MAX_DEBRIS);
  debrisIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisIM.frustumCulled=false;
  scene.add(debrisIM);
  const debris=[]; for(let i=0;i<MAX_DEBRIS;i++) debris.push({life:0,x:0,y:-999,z:0,vx:0,vy:0,vz:0, hot:0, radius:0, slowedP:false});

  // ---------- Powerups System ----------
  const MAX_POWERUPS = 20;
  
  // Create cross geometry for health powerups
  function createCrossGeometry() {
    const crossGeo = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];
    
    // Cross dimensions
    const w = 0.3, h = 1.0, d = 0.2; // width, height, depth
    
    // Vertical bar of cross
    vertices.push(
      -w, -h, -d,  w, -h, -d,  w,  h, -d, -w,  h, -d, // front
      -w, -h,  d,  w, -h,  d,  w,  h,  d, -w,  h,  d  // back
    );
    
    // Horizontal bar of cross  
    const hw = 1.0; // horizontal width
    vertices.push(
      -hw, -w, -d,  hw, -w, -d,  hw,  w, -d, -hw,  w, -d, // front
      -hw, -w,  d,  hw, -w,  d,  hw,  w,  d, -hw,  w,  d  // back
    );
    
    // Indices for vertical bar
    indices.push(0,1,2, 0,2,3, 4,7,6, 4,6,5, 0,4,5, 0,5,1, 2,6,7, 2,7,3, 0,3,7, 0,7,4, 1,5,6, 1,6,2);
    
    // Indices for horizontal bar (offset by 8)
    const offset = 8;
    indices.push(
      offset+0,offset+1,offset+2, offset+0,offset+2,offset+3,
      offset+4,offset+7,offset+6, offset+4,offset+6,offset+5,
      offset+0,offset+4,offset+5, offset+0,offset+5,offset+1,
      offset+2,offset+6,offset+7, offset+2,offset+7,offset+3,
      offset+0,offset+3,offset+7, offset+0,offset+7,offset+4,
      offset+1,offset+5,offset+6, offset+1,offset+6,offset+2
    );
    
    crossGeo.setIndex(indices);
    crossGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    crossGeo.computeVertexNormals();
    return crossGeo;
  }
  
  // Different geometries for different powerup types
  const powerupGeos = {
    health: createCrossGeometry(),
    speed: new THREE.CylinderGeometry(0.8, 0.8, 0.4, 8),
    weapon: new THREE.ConeGeometry(0.6, 1.2, 6),
    shield: new THREE.OctahedronGeometry(0.7),
    trail: new THREE.TorusGeometry(0.6, 0.2, 8, 16) // Torus for trail powerup
  };
  
  const powerupMats = {
    health: makeLitMaterial(0x4aff4a, {emissive:0x144d14, emissiveIntensity:0.25}),
    speed: makeLitMaterial(0xffff4a, {emissive:0x4f4b12, emissiveIntensity:0.22}),
    weapon: makeLitMaterial(0xff4aff, {emissive:0x4d144b, emissiveIntensity:0.24}),
    shield: makeLitMaterial(0x4affff, {emissive:0x12484d, emissiveIntensity:0.22}),
    trail: makeLitMaterial(0x00ffff, {emissive:0x0f4d4d, emissiveIntensity:0.25})
  };
  const powerupTypes = ['health', 'speed', 'weapon', 'shield', 'trail'];
  
  // Create separate instanced meshes for each powerup type
  const powerupMeshes = {};
  const powerupsPerType = Math.ceil(MAX_POWERUPS / powerupTypes.length);
  
  powerupTypes.forEach(type => {
    const mesh = new THREE.InstancedMesh(powerupGeos[type], powerupMats[type], powerupsPerType);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    powerupMeshes[type] = mesh;
    scene.add(mesh);
    
    // Hide all instances initially
    for(let i = 0; i < powerupsPerType; i++) {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, -999, 0));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  
  const powerups = [];
  for(let i = 0; i < MAX_POWERUPS; i++) {
    powerups.push({
      active: false, type: 'health', x: 0, y: -999, z: 0,
      bobTime: Math.random() * Math.PI * 2
    });
  }
  
  function spawnPowerup(x, z) {
    let slot = -1;
    for(let i = 0; i < MAX_POWERUPS; i++) {
      if(!powerups[i].active) { slot = i; break; }
    }
    if(slot < 0) return;
    
    const p = powerups[slot];
    p.active = true;
    
    // Health powerup limit: only 2 max during first 3 circles
    let availableTypes = [...powerupTypes];
    if(domePhase < MAX_DOME_PHASES) {
      const activeHealthPowerups = powerups.filter(pu => pu.active && pu.type === 'health').length;
      if(activeHealthPowerups >= 2) {
        availableTypes = availableTypes.filter(type => type !== 'health');
      }
    } else {
      // No health powerups after circle 3
      availableTypes = availableTypes.filter(type => type !== 'health');
    }
    
    p.type = availableTypes[Math.floor(Math.random() * availableTypes.length)];
    p.x = x; p.y = 0.6; p.z = z;
    p.bobTime = Math.random() * Math.PI * 2;
  }
  
  let weaponLevel = 1, speedBoost = 0, shieldTime = 0, trailTime = 0;
  
  function collectPowerup(index) {
    const p = powerups[index];
    switch(p.type) {
      case 'health':
        hp = Math.min(100, hp + 40);
        note('Health restored!');
        sounds.hit();
        break;
      case 'speed':
        speedBoost = 5.0;
        note('Speed boost!');
        sounds.hit();
        break;
      case 'weapon':
        weaponLevel = Math.min(3, weaponLevel + 1);
        note(`Weapon Level ${weaponLevel}!`);
        sounds.hit();
        break;
      case 'shield':
        shieldTime = 8.0;
        note('Shield activated!');
        sounds.hit();
        break;
      case 'trail':
        trailTime = 15.0; // 15 seconds of trail dropping
        note('Trail powerup activated!');
        sounds.hit();
        break;
    }
    updateScore(50, 'powerup');
    p.active = false;
    p.y = -999;
  }

  function spawnDebrisBox(cmin,cmax,count,impulse, makeHot=true){
    for(let i=0;i<count;i++){
      let slot=-1; for(let j=0;j<MAX_DEBRIS;j++){ if(debris[j].life<=0){ slot=j; break; } } if(slot<0) return;
      const d=debris[slot];
      d.x = THREE.MathUtils.lerp(cmin.x,cmax.x,Math.random());
      d.y = THREE.MathUtils.lerp(0.2,  Math.min(5,cmax.y), Math.random());
      d.z = THREE.MathUtils.lerp(cmin.z,cmax.z,Math.random());
      d.vx=(Math.random()*2-1)*impulse; d.vy=impulse*(0.8+0.4*Math.random()); d.vz=(Math.random()*2-1)*impulse;
      d.life=2.4+Math.random()*1.1;
      d.hot = makeHot ? 0.6+Math.random()*0.4 : 0;
      d.radius = 0.9;
      d.slowedP=false;
      d.sx = 0.3 + Math.random() * 1.3;
      d.sy = 0.3 + Math.random() * 1.3;
      d.sz = 0.3 + Math.random() * 1.3;
    }
  }

  // ---------- Player car (PS1-style procedural) ----------
  const { group: car, bodyMat, brakeL, brakeR } = generatePS1Car(Date.now() & 0xFFFFFF);
  scene.add(car);
  // Store the generated body colour so the shield effect can restore it correctly
  const _carBodyBaseColor = bodyMat.color.clone();

  const CAR_RADIUS=0.95;
  let carPos=new THREE.Vector3(0,0.1,0), carVel=new THREE.Vector3(), speed=0, heading=0;
  let steerInput=0, accelInput=0, handbrake=false;
  let lives=3, hp=100, invuln=0, respawnPoint=new THREE.Vector3(0,0.1,0);
  const hpFill = document.getElementById('hpfill');
  const livesEl = document.getElementById('lives');
  const updateHUD=()=>{ 
    hpFill.style.width=Math.max(0,Math.min(100,hp))+'%'; 
    hpFill.style.background = hp>50?'#37e36f':(hp>25?'#e3d037':'#e34837');
  };
  updateHUD();
  function fatalPlayer(){ 
    if(invuln > 0 || shieldTime > 0) return; 
    hp = 0; 
    damagePlayer(1); 
  }
  
  function damagePlayer(n){ 
    if(invuln > 0 || shieldTime > 0) return; 
    hp -= n; 
    addShake(0.45, 0.35); 
    playSpacedSound('player-damage', sounds.playerHit, 0.3);
    
    if(hp <= 0){ 
      lives--; 
      updateHUD(); 
      if(lives >= 0){ 
        respawn(); 
      } else { 
        hp = 0; 
        lives = 0; 
        updateHUD(); 
        note('Game Over (press R)'); 
        setTimeout(gameOver, 1500);
      } 
    } 
    updateHUD(); 
  }
  
  function respawn(){ 
    // Check if respawn is allowed (only during first 3 circles)
    if(domePhase >= MAX_DOME_PHASES) {
      note('❌ RESPAWN CLOSED - No more respawns after Circle 3!');
      // Player dies permanently
      lives = 0;
      hp = 0;
      updateHUD();
      setTimeout(gameOver, 1500);
      return;
    }
    
    hp = 100; 
    invuln = 2.0; 
    
    // Always respawn inside the current dome with proper positioning
    let spawnX, spawnZ;
    let attempts = 0;
    do {
      const angle = Math.random() * Math.PI * 2;
      const maxDistance = domeRadius - 10; // Stay well inside dome
      const distance = Math.random() * maxDistance;
      
      // Calculate position relative to dome center
      spawnX = domeCenterX + Math.cos(angle) * distance;
      spawnZ = domeCenterZ + Math.sin(angle) * distance;
      
      // Snap to nearest road center
      const roadX = Math.round(spawnX / STEP) * STEP;
      const roadZ = Math.round(spawnZ / STEP) * STEP;
      
      // Check if road position is safe and inside dome
      const aabbs = nearbyAABBs(roadX, roadZ);
      let colliding = false;
      for(const a of aabbs) {
        const cx = THREE.MathUtils.clamp(roadX, a.minX, a.maxX);
        const cz = THREE.MathUtils.clamp(roadZ, a.minZ, a.maxZ);
        const dx = roadX - cx, dz = roadZ - cz;
        const d2 = dx*dx + dz*dz;
        if(d2 < (CAR_RADIUS + 2) * (CAR_RADIUS + 2)) {
          colliding = true;
          break;
        }
      }
      
      // Check if still inside dome after road snapping
      const distFromCenter = Math.sqrt((roadX - domeCenterX) ** 2 + (roadZ - domeCenterZ) ** 2);
      if(!colliding && distFromCenter < domeRadius - 5) {
        spawnX = roadX;
        spawnZ = roadZ;
        break;
      }
      
      attempts++;
    } while (attempts < 15);
    
    carPos.set(spawnX, 0.1, spawnZ);
    respawnPoint.copy(carPos); // Update respawn point
    carVel.set(0,0,0); 
    speed = 0; 
    heading = 0; 
    weaponLevel = 1;
    speedBoost = 0;
    shieldTime = 0;
    wasStoppedForPushAudio = true;
    pushForwardArmed = true;
    note(`Respawn inside Circle ${domePhase}!`); 
    sounds.respawn();
  }

  // ---------- NPC cars ----------
  const laneShift=1.2, NPC_RADIUS=0.95;
  let NPC_COUNT=7;
  const NPC_MAX_SPEED=14, NPC_ACCEL=8, NPC_DECEL=12, HEADWAY=3.5; // Increased speed and aggression
  const LIGHT_PERIOD=8.0; const lightAxisGreen=(t)=> ((t%LIGHT_PERIOD)<(LIGHT_PERIOD*0.5))?'h':'v';
  const npcs=[];
  const N_BODY_W=1.8, N_BODY_L=4.0, N_CH_H=0.45; // Better proportions
  
  // Enhanced NPC geometries
  const npcBodyGeo=createTaperedBoxGeometry(N_BODY_W,N_CH_H,N_BODY_L,0.84,0.94);
  const npcSkirtGeo=createTaperedBoxGeometry(N_BODY_W+0.1,0.18,N_BODY_L+0.1,0.9,0.98);
  const npcRoofGeo=createTaperedBoxGeometry(1.4,0.65,2.0,0.88,0.9);
  const npcGlassGeo=new THREE.PlaneGeometry(1.3,0.4);
  const npcWinSideGeo=new THREE.PlaneGeometry(1.6,0.32);
  const npcHeadGeo=new THREE.CircleGeometry(0.22,8);
  const npcTailGeo=new THREE.CircleGeometry(0.2,8);
  const npcWheelGeo=new THREE.CylinderGeometry(0.35,0.35,0.18,12);
  
  // Materials
  const npcBodyMat=makeLitMaterial(0xffffff, {roughness:0.46, metalness:0.2});
  const npcRoofMat=makeLitMaterial(0xffffff, {roughness:0.4, metalness:0.22});
  const npcGlassMat=makeGlassMaterial(0x1b2230, {side:THREE.DoubleSide, roughness:0.14, metalness:0.3});
  const npcHeadMat=makeGlassMaterial(0xfff7a0, {side:THREE.DoubleSide, emissive:0xffef9a, emissiveIntensity:0.72});
  const npcTailMat=makeGlassMaterial(0xff2a2a, {side:THREE.DoubleSide, emissive:0x550909, emissiveIntensity:0.65});
  const npcWheelMat=makeLitMaterial(0x333333, {roughness:0.82, metalness:0.18});
  
  const carColors=[0x9ad1d4,0xffc9de,0xa7ff83,0xfff3a3,0xd1b3ff,0xffb482,0x99b3ff,0x9fd3a7,0xff6b6b,0x4ecdc4,0x45b7d1,0xf9ca24];
  
  // *** Vehicle Type Assignment Function ***
  // 7 distinct vehicle archetypes — one per NPC slot
  const NPC_TYPES   = ['sedan',  'van',     'tank',    'truck',   'armored', 'muscle',  'sedan'];
  const NPC_COLORS  = [0x4ecdc4, 0x8899aa,  0x4a5a1e,  0xff6622,  0x3d5a3d,  0xcc2222,  0x2255cc];
  const NPC_SPEEDS  = [1.0,       0.8,       0.65,      0.7,       0.75,      1.25,      1.0];

  function assignVehicleType(i) {
    if(!npcs[i]) return;
    const t = NPC_TYPES[i] || 'sedan';
    npcs[i].vehicleType = t;
    npcs[i].baseSpeed = NPC_MAX_SPEED * (NPC_SPEEDS[i] || 1.0);
    const c = new THREE.Color(NPC_COLORS[i] || carColors[i % carColors.length]);
    imBody.setColorAt(i, c);
    imSkirt.setColorAt(i, c);
    imRoof.setColorAt(i, c);
  }

  // *** NEW: Circular spawn system for battle royale ***
  function initializeBattleRoyaleSpawns() {
    const spawnRadius = domeRadius - 8; // Spawn just inside the dome edge
    const totalEntities = NPC_COUNT + 1; // NPCs + player
    const angleStep = (Math.PI * 2) / totalEntities;
    
    // Helper function to find safe spawn position on roads
    function findSafeSpawnPosition(angle, radius) {
      let attempts = 0;
      while(attempts < 20) {
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        
        // Snap to nearest road center
        const roadX = Math.round(x / STEP) * STEP;
        const roadZ = Math.round(z / STEP) * STEP;
        
        // Check for building collisions
        const aabbs = nearbyAABBs(roadX, roadZ);
        let colliding = false;
        for(const a of aabbs) {
          const cx = THREE.MathUtils.clamp(roadX, a.minX, a.maxX);
          const cz = THREE.MathUtils.clamp(roadZ, a.minZ, a.maxZ);
          const dx = roadX - cx, dz = roadZ - cz;
          const d2 = dx*dx + dz*dz;
          if(d2 < (CAR_RADIUS + 2) * (CAR_RADIUS + 2)) { // Add extra safety margin
            colliding = true;
            break;
          }
        }
        
        if(!colliding) {
          return { x: roadX, z: roadZ };
        }
        
        // Try slightly different angle or radius
        angle += (Math.random() - 0.5) * 0.5;
        radius += (Math.random() - 0.5) * 8;
        radius = Math.max(15, Math.min(domeRadius - 10, radius));
        attempts++;
      }
      
      // Fallback to nearest road intersection
      return { x: 0, z: 0 };
    }
    
    // Spawn player at angle 0
    const playerPos = findSafeSpawnPosition(0, spawnRadius);
    respawnPoint.set(playerPos.x, 0.1, playerPos.z);
    carPos.copy(respawnPoint);
    
    // Clear and repopulate NPCs array safely
    npcs.length = 0;
    for(let i = 0; i < NPC_COUNT; i++) {
      const angle = angleStep * (i + 1); // Offset by 1 to avoid player position
      const npcPos = findSafeSpawnPosition(angle, spawnRadius);
      
      // Calculate heading to face roughly toward center
      const headingToCenter = Math.atan2(-npcPos.z, -npcPos.x) + (Math.random() - 0.5) * 0.5;
      
      npcs[i] = {
        x: npcPos.x, z: npcPos.z, 
        axis: Math.random() < 0.5 ? 'h' : 'v',
        sign: Math.random() < 0.5 ? 1 : -1,
        lane: Math.random() < 0.5 ? 1 : -1,
        speed: 7 + Math.random() * 4,
        heading: headingToCenter,
        lastTrailX: npcPos.x, lastTrailZ: npcPos.z, 
        fireCd: 0, slowCd: 0, stuckT: 0,
        pursuitMode: false, pursuitTimer: 0, lastPlayerSeen: 0,
        aggression: 0.3 + Math.random() * 0.7, 
        intelligence: 0.2 + Math.random() * 0.8,
        turnCooldown: 0, lastTurnTime: 0, 
        preferredSpeed: 8 + Math.random() * 6,
        vehicleType: 'car',
        baseSpeed: NPC_MAX_SPEED,
        hp: 100,
        trailTime: 0,
        hitTimer: 0,
        name: pickNPCName()
      };
    }
    
    // Update NPC_COUNT to match array length
    NPC_COUNT = npcs.length;
    
    note('Battle Royale spawns initialized - everyone spread around the arena edge!');
  }

  // Create instanced meshes for all car parts
  const imBody=new THREE.InstancedMesh(npcBodyGeo,npcBodyMat,NPC_COUNT);
  const imSkirt=new THREE.InstancedMesh(npcSkirtGeo,npcBodyMat,NPC_COUNT);
  const imRoof=new THREE.InstancedMesh(npcRoofGeo,npcRoofMat,NPC_COUNT);
  const imGlass=new THREE.InstancedMesh(npcGlassGeo,npcGlassMat,NPC_COUNT);
  const imWinLeft=new THREE.InstancedMesh(npcWinSideGeo,npcGlassMat,NPC_COUNT);
  const imWinRight=new THREE.InstancedMesh(npcWinSideGeo,npcGlassMat,NPC_COUNT);
  const imHeadL=new THREE.InstancedMesh(npcHeadGeo,npcHeadMat,NPC_COUNT);
  const imHeadR=new THREE.InstancedMesh(npcHeadGeo,npcHeadMat,NPC_COUNT);
  const imTailL=new THREE.InstancedMesh(npcTailGeo,npcTailMat,NPC_COUNT);
  const imTailR=new THREE.InstancedMesh(npcTailGeo,npcTailMat,NPC_COUNT);
  const imWheelFL=new THREE.InstancedMesh(npcWheelGeo,npcWheelMat,NPC_COUNT);
  const imWheelFR=new THREE.InstancedMesh(npcWheelGeo,npcWheelMat,NPC_COUNT);
  const imWheelRL=new THREE.InstancedMesh(npcWheelGeo,npcWheelMat,NPC_COUNT);
  const imWheelRR=new THREE.InstancedMesh(npcWheelGeo,npcWheelMat,NPC_COUNT);
  
  const npcMeshes = [imBody,imSkirt,imRoof,imGlass,imWinLeft,imWinRight,imHeadL,imHeadR,imTailL,imTailR,imWheelFL,imWheelFR,imWheelRL,imWheelRR];
  npcMeshes.forEach(im=>{ 
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); 
    im.visible = true;
    im.frustumCulled = false;
    scene.add(im); 
  });

  // Extra instanced meshes for special vehicle types
  const _hiddenM = new THREE.Matrix4().makeTranslation(0, -999, 0);
  // Tank turret (box on top of tank body)
  const imTurret = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.3, 0.52, 1.9),
    makeLitMaterial(0x3a4a1e, {roughness:0.85, metalness:0.35}),
    NPC_COUNT
  );
  // Tank gun barrel (cylinder pointing forward)
  const imBarrel = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.1, 2.8, 8),
    makeLitMaterial(0x252e12, {roughness:0.75, metalness:0.5}),
    NPC_COUNT
  );
  // Truck container box (large rectangular body for shipping truck)
  const imTruckBox = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.9, 1.6, 4.8),
    makeLitMaterial(0xff6622, {roughness:0.7, metalness:0.1}),
    NPC_COUNT
  );
  // Tank treads — unit box scaled at render time
  const imTreadL = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    makeLitMaterial(0x2a3318, {roughness:0.92, metalness:0.38}),
    NPC_COUNT
  );
  const imTreadR = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    makeLitMaterial(0x2a3318, {roughness:0.92, metalness:0.38}),
    NPC_COUNT
  );
  [imTurret, imBarrel, imTruckBox, imTreadL, imTreadR].forEach(im => {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    scene.add(im);
    for(let _i=0; _i<NPC_COUNT; _i++) im.setMatrixAt(_i, _hiddenM);
    im.instanceMatrix.needsUpdate = true;
    npcMeshes.push(im);
  });
  
  // Initialize battle royale circular spawns
  initializeBattleRoyaleSpawns();
  
  // Assign vehicle types and update visual colors
  for(let i=0;i<NPC_COUNT;i++){ 
    assignVehicleType(i);
  }
  
  // Update instanced mesh colors
  imBody.instanceColor.needsUpdate=true; 
  imSkirt.instanceColor.needsUpdate=true;
  imRoof.instanceColor.needsUpdate=true;

  // Function to spawn NPCs near the dome edge
  function spawnNPCNearDomeEdge(i) {
    let attempts = 0;
    let x, z;
    
    do {
      // Generate position near dome edge (within 10-15% of dome radius from edge)
      const angle = Math.random() * Math.PI * 2;
      const minDistance = domeRadius * 0.7; // At least 70% of radius from center
      const maxDistance = domeRadius - 5; // Stay 5 units inside dome
      const distance = minDistance + Math.random() * (maxDistance - minDistance);
      
      x = domeCenterX + Math.cos(angle) * distance;
      z = domeCenterZ + Math.sin(angle) * distance;
      
      // Snap to road
      x = Math.round(x / STEP) * STEP;
      z = Math.round(z / STEP) * STEP;
      
      attempts++;
    } while (
      attempts < 10 && (
        Math.sqrt((x - domeCenterX) ** 2 + (z - domeCenterZ) ** 2) > domeRadius - 5 ||
        isCircleBlockedByBuildings(x, z, NPC_RADIUS + 0.5)
      )
    );
    
    // Determine heading based on position
    const axis = Math.random() < 0.5 ? 'h' : 'v';
    const sign = Math.random() < 0.5 ? 1 : -1;
    const lane = Math.random() < 0.5 ? 1 : -1;
    let heading;
    if(axis === 'h') { 
      heading = sign > 0 ? Math.PI/2 : -Math.PI/2; 
      z += lane * laneShift;
    } else { 
      heading = sign > 0 ? 0 : Math.PI; 
      x += lane * laneShift;
    }
    
    // Preserve vehicle type if already set
    const existingType = npcs[i] ? npcs[i].vehicleType : 'car';
    const existingBaseSpeed = npcs[i] ? npcs[i].baseSpeed : NPC_MAX_SPEED;
    
    npcs[i] = {
      x, z, axis, sign, lane, speed: (7 + Math.random() * 4), heading,
      lastTrailX: x, lastTrailZ: z, fireCd: 0, slowCd: 0, stuckT: 0,
      pursuitMode: false, pursuitTimer: 0, lastPlayerSeen: 0,
      aggression: 0.3 + Math.random() * 0.7, intelligence: 0.2 + Math.random() * 0.8,
      turnCooldown: 0, lastTurnTime: 0, preferredSpeed: 8 + Math.random() * 6,
      vehicleType: existingType, baseSpeed: existingBaseSpeed, hp: 100, trailTime: 0,
      hitTimer: 0,
      name: pickNPCName()
    };
  }

  // *** UPDATED: spawnNPC with enhanced AI properties ***
  function spawnNPC(i){
    const axis=Math.random()<0.5?'h':'v';
    const sign=Math.random()<0.5?1:-1;
    const lane=Math.random()<0.5?1:-1;
    const k=(Math.random()*((HALF*2-2)+1)|0)-(HALF-1);
    let x,z,heading;
    if(axis==='h'){ z=k*STEP + lane*laneShift; x=(sign>0? -HALF*STEP-12: HALF*STEP+12); heading=sign>0? Math.PI/2:-Math.PI/2; }
    else{ x=k*STEP + lane*laneShift; z=(sign>0? -HALF*STEP-12: HALF*STEP+12); heading=sign>0? 0:Math.PI; }
    
    // Preserve vehicle type and base speed if already set
    const existingType = npcs[i] ? npcs[i].vehicleType : 'car';
    const existingBaseSpeed = npcs[i] ? npcs[i].baseSpeed : NPC_MAX_SPEED;
    
    npcs[i]={x,z,axis,sign,lane,speed:(7+Math.random()*4),heading,
             lastTrailX:x,lastTrailZ:z, fireCd:0, slowCd:0, stuckT:0,
             // Enhanced AI properties
             pursuitMode:false, pursuitTimer:0, lastPlayerSeen:0,
             aggression:0.3+Math.random()*0.7, intelligence:0.2+Math.random()*0.8,
             turnCooldown:0, lastTurnTime:0, preferredSpeed:8+Math.random()*6,
             // Vehicle type properties
             vehicleType: existingType, baseSpeed: existingBaseSpeed, hp: 100, trailTime: 0,
             hitTimer: 0,
             name: pickNPCName() };
  }

  const tmpQ=new THREE.Quaternion(), tmpS=new THREE.Vector3(1,1,1), baseM=new THREE.Matrix4(), mPart=new THREE.Matrix4();

  // *** ENHANCED: Smart and aggressive NPC behavior ***
  function updateNPCs(dt, tNow){
    const greenAxis=lightAxisGreen(tNow);
    for(let i=0;i<npcs.length;i++){ // Use npcs.length instead of NPC_COUNT
      const a=npcs[i]; 
      if(!a) continue; // Safety check
      
      // Calculate distance and angle to player
      const dx=carPos.x-a.x, dz=carPos.z-a.z, distToPlayer=Math.sqrt(dx*dx+dz*dz);
      const angleToPlayer=Math.atan2(dx,dz);
      const angleDiff=Math.abs(Math.atan2(Math.sin(angleToPlayer-a.heading), Math.cos(angleToPlayer-a.heading)));
      
      // Enhanced AI Decision Making
      const canSeePlayer = distToPlayer < STEP*3 && angleDiff < Math.PI*0.4;
      const isCloseToPlayer = distToPlayer < STEP*2;
      
      // Update AI state
      a.turnCooldown -= dt;
      a.pursuitTimer -= dt;
      if(canSeePlayer) {
        a.lastPlayerSeen = tNow;
        a.pursuitMode = true;
        a.pursuitTimer = 3.0; // Pursue for 3 seconds after losing sight
      }
      
      // Determine desired speed and direction
      let desired = a.preferredSpeed;
      let shouldTurn = false;
      let newAxis = a.axis, newSign = a.sign;
      
      // AGGRESSIVE PURSUIT MODE
      if(a.pursuitMode && a.pursuitTimer > 0) {
        desired = NPC_MAX_SPEED * (0.8 + a.aggression * 0.4); // Faster when pursuing
        
        // Smart pathfinding - try to intercept player
        if(a.intelligence > 0.5 && a.turnCooldown <= 0) {
          const playerFutureX = carPos.x + carVel.x * 2;
          const playerFutureZ = carPos.z + carVel.z * 2;
          const futureDistX = Math.abs(playerFutureX - a.x);
          const futureDistZ = Math.abs(playerFutureZ - a.z);
          
          // Turn to intercept if intelligent enough
          if(a.axis === 'h' && futureDistZ < futureDistX && Math.random() < a.intelligence) {
            shouldTurn = true;
            newAxis = 'v';
            newSign = playerFutureZ > a.z ? 1 : -1;
          } else if(a.axis === 'v' && futureDistX < futureDistZ && Math.random() < a.intelligence) {
            shouldTurn = true;
            newAxis = 'h';
            newSign = playerFutureX > a.x ? 1 : -1;
          }
        }
        
        // Aggressive turning at intersections when pursuing
        const nearInter = (Math.abs((a.axis==='h'?a.x:a.z) % STEP) < 1.5);
        if(nearInter && Math.random() < (0.3 + a.aggression * 0.4)) {
          shouldTurn = true;
          if(a.axis==='h') {
            newAxis='v'; 
            newSign = dz > 0 ? 1 : -1; // Turn toward player
          } else {
            newAxis='h'; 
            newSign = dx > 0 ? 1 : -1; // Turn toward player
          }
        }
      } else {
        // Normal traffic behavior when not pursuing
        a.pursuitMode = false;
        
        // Standard traffic rules and lights
        let distToStopLine=1e9;
        if(a.axis==='h'){
          const nextIx=a.sign>0? Math.ceil(a.x/STEP):Math.floor(a.x/STEP);
          const interX=nextIx*STEP, stopX=interX - a.sign*(ROAD*0.5 - 0.6);
          distToStopLine=(stopX - a.x)*a.sign;
        } else {
          const nextIz=a.sign>0? Math.ceil(a.z/STEP):Math.floor(a.z/STEP);
          const interZ=nextIz*STEP, stopZ=interZ - a.sign*(ROAD*0.5 - 0.6);
          distToStopLine=(stopZ - a.z)*a.sign;
        }
        
        const isGreen=(a.axis===greenAxis);
        if(!isGreen && distToStopLine<12) desired=Math.min(desired, Math.max(0,(distToStopLine-1.0)*0.7));
        
        // Random turning at intersections (less frequent when not pursuing)
        const nearInter = (Math.abs((a.axis==='h'?a.x:a.z) % STEP) < 0.25);
        if(nearInter && isGreen && Math.random()<0.12){
          shouldTurn = true;
          if(a.axis==='h'){
            newAxis='v'; newSign = Math.random()<0.5? 1:-1;
          }else{
            newAxis='h'; newSign = Math.random()<0.5? 1:-1;
          }
        }
      }
      
      // Headway (collision avoidance with other NPCs)
      let minGap=Infinity;
      for(let j=0;j<npcs.length;j++){
        if(j===i || !npcs[j]) continue; const b=npcs[j];
        if(b.axis!==a.axis || b.lane!==a.lane) continue;
        if(a.axis==='h' && Math.abs(b.z-a.z)<0.12){ const gap=(b.x-a.x)*a.sign; if(gap>0&&gap<minGap) minGap=gap; }
        if(a.axis==='v' && Math.abs(b.x-a.x)<0.12){ const gap=(b.z-a.z)*a.sign; if(gap>0&&gap<minGap) minGap=gap; }
      }
      if(minGap<HEADWAY) desired=Math.min(desired, Math.max(0,(minGap-1.0)*0.9));
      
      // Execute turn
      if(shouldTurn && a.turnCooldown <= 0) {
        a.axis = newAxis;
        a.sign = newSign;
        a.turnCooldown = 1.0; // Prevent rapid turning
        a.lastTurnTime = tNow;
        
        // Update position to lane center
        if(a.axis==='h') {
          a.x = Math.round(a.x/STEP)*STEP + a.sign*laneShift;
        } else {
          a.z = Math.round(a.z/STEP)*STEP + a.sign*laneShift;
        }
      }
      
      // Speed control
      desired = Math.max(desired, 3); // Minimum cruising speed
      if(a.speed<desired) a.speed=Math.min(desired,a.speed+NPC_ACCEL*dt);
      else                a.speed=Math.max(desired,a.speed-NPC_DECEL*dt);
      
      // Debris slowdown (less aggressive)
      a.slowCd -= dt;
      if(a.slowCd<=0){
        for(let k=0;k<debris.length;k++){
          const d=debris[k]; if(d.life<=0 || d.y>0.3) continue;
          const dx2=a.x-d.x, dz2=a.z-d.z;
          if(dx2*dx2+dz2*dz2 < (NPC_RADIUS+d.radius)*(NPC_RADIUS+d.radius)){
            a.speed *= 0.988; // Much reduced slowdown (25% of original)
            a.slowCd = 0.25;
            break;
          }
        }
      }
      
      // Movement integration
      const prevX = a.x;
      const prevZ = a.z;
      if(a.axis==='h'){ 
        a.x+=a.sign*a.speed*dt; 
        a.heading=(a.sign>0? Math.PI/2: -Math.PI/2); 
      } else { 
        a.z+=a.sign*a.speed*dt; 
        a.heading=(a.sign>0? 0:Math.PI); 
      }

      const npcVel = a.axis === 'h'
        ? {x: a.sign * a.speed, z: 0}
        : {x: 0, z: a.sign * a.speed};
      if(resolveCircleVsBuildings(a, npcVel, NPC_RADIUS)) {
        a.speed = Math.max(2.5, Math.min(a.speed, a.preferredSpeed * 0.45));
        a.turnCooldown = 0;
        if(Math.abs(a.x - prevX) >= Math.abs(a.z - prevZ)) {
          a.axis = 'v';
          a.lane = Math.random() < 0.5 ? 1 : -1;
          a.sign = domeCenterZ >= a.z ? 1 : -1;
          a.x = Math.round(a.x / STEP) * STEP + a.lane * laneShift;
          a.heading = a.sign > 0 ? 0 : Math.PI;
        } else {
          a.axis = 'h';
          a.lane = Math.random() < 0.5 ? 1 : -1;
          a.sign = domeCenterX >= a.x ? 1 : -1;
          a.z = Math.round(a.z / STEP) * STEP + a.lane * laneShift;
          a.heading = a.sign > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      }
      
      // Anti-stuck system (enhanced)
      if(a.speed < 1.0) a.stuckT += dt; else a.stuckT = 0;
      if(a.stuckT > 1.5){ // Faster anti-stuck
        a.stuckT = 0;
        a.speed = a.preferredSpeed;
        a.turnCooldown = 0; // Allow immediate turn when stuck
        if(Math.random()<0.8){
          if(a.axis==='h'){
            a.axis='v'; a.sign = Math.random()<0.5?1:-1; 
            a.x = Math.round(a.x/STEP)*STEP + a.sign*laneShift;
          }else{
            a.axis='h'; a.sign = Math.random()<0.5?1:-1; 
            a.z = Math.round(a.z/STEP)*STEP + a.sign*laneShift;
          }
        }
      }
      
      // Enhanced firing behavior
      a.fireCd -= dt;
      const tgtAng=Math.atan2(dx,dz);
      const dAng=Math.abs(Math.atan2(Math.sin(tgtAng-a.heading), Math.cos(tgtAng-a.heading)));
      
      // More aggressive firing when pursuing or close
      const fireRange = a.pursuitMode ? STEP*STEP*2.0 : STEP*STEP*1.2;
      const fireAccuracy = a.pursuitMode ? 0.5 : 0.35;
      const fireRate = a.pursuitMode ? (0.25 + a.aggression*0.3) : (0.45 + Math.random()*0.55);
      
      if(a.fireCd<=0 && dAng<fireAccuracy && (dx*dx+dz*dz)< fireRange){
        fireBulletEnemy(a.x,0.6,a.z, Math.sin(a.heading), Math.cos(a.heading));
        a.fireCd = fireRate;
      }
      
      // Bounds recycling
      const limit=STEP*(HALF+1.5); 
      if(Math.abs(a.x)>limit || Math.abs(a.z)>limit) {
        clearNPCTrails(i);
        spawnNPC(i);
      }
      
      // Trail dropping only if NPC has trail powerup
      if(a.trailTime > 0) {
        dropTrailForNPC(i);
        a.trailTime -= dt; // Decrease NPC trail time
      }
      
      // Decrement hit timer
      if(a.hitTimer > 0) a.hitTimer -= dt;

      // Enhanced visual updates — per vehicle type silhouette
      tmpQ.setFromAxisAngle(new THREE.Vector3(0,1,0), a.heading);
      baseM.compose(new THREE.Vector3(a.x, 0.1, a.z), tmpQ, tmpS);

      // Helper: build instance matrix with local pos + per-part scale
      // scale is applied in object space before translation
      const pm = (lx,ly,lz, sx,sy,sz) => {
        const lp = new THREE.Vector3(lx,ly,lz).applyQuaternion(tmpQ);
        const q2 = tmpQ.clone();
        return new THREE.Matrix4().compose(
          new THREE.Vector3(a.x+lp.x, 0.1+lp.y, a.z+lp.z), q2,
          new THREE.Vector3(sx||1, sy||1, sz||1)
        );
      };
      const pmR = (lx,ly,lz, sx,sy,sz, rotY) => {
        const lp = new THREE.Vector3(lx,ly,lz).applyQuaternion(tmpQ);
        const q2 = tmpQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), rotY));
        return new THREE.Matrix4().compose(
          new THREE.Vector3(a.x+lp.x, 0.1+lp.y, a.z+lp.z), q2,
          new THREE.Vector3(sx||1, sy||1, sz||1)
        );
      };
      const wheelZ = new THREE.Matrix4().makeRotationZ(Math.PI/2);
      const pmW = (lx,ly,lz, s) => {
        const lp = new THREE.Vector3(lx,ly,lz).applyQuaternion(tmpQ);
        const q2 = tmpQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), Math.PI/2));
        return new THREE.Matrix4().compose(
          new THREE.Vector3(a.x+lp.x, 0.1+lp.y, a.z+lp.z), q2,
          new THREE.Vector3(s||1, s||1, s||1)
        );
      };

      // Default: special parts hidden
      imTurret.setMatrixAt(i, _hiddenM);
      imBarrel.setMatrixAt(i, _hiddenM);
      imTruckBox.setMatrixAt(i, _hiddenM);
      imTreadL.setMatrixAt(i, _hiddenM);
      imTreadR.setMatrixAt(i, _hiddenM);

      const vt = a.vehicleType || 'sedan';

      if(vt === 'van') {
        // ---- VAN: tall boxy body ----
        // Body W=1.8*1.15=2.07 → half=1.035. Skirt W=1.9*1.2=2.28 → half=1.14.
        // Wheels at ±1.16 so outer face (1.16+0.099*1.1≈1.27) clears skirt.
        imBody.setMatrixAt(i,  pm(0, 0.45, 0,   1.15, 2.2, 1.2));
        imSkirt.setMatrixAt(i, pm(0, 0.09, 0,   1.2,  1.0, 1.25));
        imRoof.setMatrixAt(i,  pm(0, 1.06, 0,   1.15, 0.08, 1.2));
        imGlass.setMatrixAt(i, pm(0, 1.1, 2.42, 1.1, 2.2, 1.0));
        imWinLeft.setMatrixAt(i,  pmR(1.05, 0.72, 0, 1.0, 3.2, 1.0,  Math.PI/2));
        imWinRight.setMatrixAt(i, pmR(-1.05, 0.72, 0, 1.0, 3.2, 1.0, -Math.PI/2));
        imHeadL.setMatrixAt(i, pm( 0.7, 0.6,  2.42, 1.0, 1.0, 1.0));
        imHeadR.setMatrixAt(i, pm(-0.7, 0.6,  2.42, 1.0, 1.0, 1.0));
        imTailL.setMatrixAt(i, pmR( 0.7, 0.6, -2.42, 1.0, 1.0, 1.0, Math.PI));
        imTailR.setMatrixAt(i, pmR(-0.7, 0.6, -2.42, 1.0, 1.0, 1.0, Math.PI));
        imWheelFL.setMatrixAt(i, pmW( 1.16, 0.39,  2.0, 1.1));
        imWheelFR.setMatrixAt(i, pmW(-1.16, 0.39,  2.0, 1.1));
        imWheelRL.setMatrixAt(i, pmW( 1.16, 0.39, -2.0, 1.1));
        imWheelRR.setMatrixAt(i, pmW(-1.16, 0.39, -2.0, 1.1));

      } else if(vt === 'tank') {
        // ---- TANK: wide low hull + turret + barrel + treads (no wheels) ----
        imBody.setMatrixAt(i,  pm(0, 0.38, 0,   1.7, 0.7, 1.3));
        imSkirt.setMatrixAt(i, pm(0, 0.09, 0,   1.8, 2.0, 1.4));
        imRoof.setMatrixAt(i,  _hiddenM);
        imGlass.setMatrixAt(i, _hiddenM);
        imWinLeft.setMatrixAt(i,  _hiddenM);
        imWinRight.setMatrixAt(i, _hiddenM);
        imWheelFL.setMatrixAt(i, _hiddenM);
        imWheelFR.setMatrixAt(i, _hiddenM);
        imWheelRL.setMatrixAt(i, _hiddenM);
        imWheelRR.setMatrixAt(i, _hiddenM);
        // Turret
        const tPos = new THREE.Vector3(0, 0.85, -0.2).applyQuaternion(tmpQ);
        imTurret.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(a.x+tPos.x, 0.1+tPos.y, a.z+tPos.z), tmpQ.clone(), new THREE.Vector3(1,1,1)
        ));
        // Barrel
        const bPos = new THREE.Vector3(0, 0.88, 1.55).applyQuaternion(tmpQ);
        const bQ = tmpQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), -Math.PI/2));
        imBarrel.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(a.x+bPos.x, 0.1+bPos.y, a.z+bPos.z), bQ, new THREE.Vector3(1,1,1)
        ));
        // Tank treads — unit-box geometry scaled to (width, height, length)
        imTreadL.setMatrixAt(i, pm( 1.28, 0.22, 0, 0.34, 0.44, 4.6));
        imTreadR.setMatrixAt(i, pm(-1.28, 0.22, 0, 0.34, 0.44, 4.6));
        imHeadL.setMatrixAt(i, pm( 0.6, 0.45, 2.6, 1.0, 1.0, 1.0));
        imHeadR.setMatrixAt(i, pm(-0.6, 0.45, 2.6, 1.0, 1.0, 1.0));
        imTailL.setMatrixAt(i, pmR( 0.6, 0.45,-2.6, 1.0, 1.0, 1.0, Math.PI));
        imTailR.setMatrixAt(i, pmR(-0.6, 0.45,-2.6, 1.0, 1.0, 1.0, Math.PI));

      } else if(vt === 'truck') {
        // ---- SHIPPING TRUCK: cab + container box ----
        // Skirt W=1.9*1.05=2.0 → half=1.0. Wheels at ±1.02.
        imBody.setMatrixAt(i,  pm(0, 0.45, 1.6,  1.0, 1.5, 0.55));
        imSkirt.setMatrixAt(i, pm(0, 0.09, 0,    1.05, 1.0, 1.85));
        imRoof.setMatrixAt(i,  pm(0, 1.18, 1.6,  0.95, 0.12, 0.5));
        imGlass.setMatrixAt(i, pm(0, 1.1, 1.97,  0.9, 1.4, 1.0));
        imWinLeft.setMatrixAt(i,  pmR(0.86, 0.9, 1.6, 1.0, 1.5, 0.5, Math.PI/2));
        imWinRight.setMatrixAt(i, pmR(-0.86, 0.9, 1.6, 1.0, 1.5, 0.5,-Math.PI/2));
        const cPos = new THREE.Vector3(0, 0.75, -0.8).applyQuaternion(tmpQ);
        imTruckBox.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(a.x+cPos.x, 0.1+cPos.y, a.z+cPos.z),
          tmpQ.clone(), new THREE.Vector3(1, 1, 1)
        ));
        imHeadL.setMatrixAt(i, pm( 0.55, 0.55, 1.95, 1.0, 1.0, 1.0));
        imHeadR.setMatrixAt(i, pm(-0.55, 0.55, 1.95, 1.0, 1.0, 1.0));
        imTailL.setMatrixAt(i, pmR( 0.6, 0.55,-2.38, 1.0, 1.0, 1.0, Math.PI));
        imTailR.setMatrixAt(i, pmR(-0.6, 0.55,-2.38, 1.0, 1.0, 1.0, Math.PI));
        imWheelFL.setMatrixAt(i, pmW( 1.02, 0.37, 1.7, 1.05));
        imWheelFR.setMatrixAt(i, pmW(-1.02, 0.37, 1.7, 1.05));
        imWheelRL.setMatrixAt(i, pmW( 1.02, 0.40,-1.8, 1.15));
        imWheelRR.setMatrixAt(i, pmW(-1.02, 0.40,-1.8, 1.15));

      } else if(vt === 'armored') {
        // ---- ARMORED VEHICLE: wide + heavy ----
        // Skirt W=1.9*1.6=3.04 → half=1.52. Wheels at ±1.55.
        imBody.setMatrixAt(i,  pm(0, 0.45, 0,   1.5, 1.1, 1.15));
        imSkirt.setMatrixAt(i, pm(0, 0.09, 0,   1.6, 1.5, 1.2));
        imRoof.setMatrixAt(i,  pm(0, 1.12, -0.1, 1.45, 0.22, 1.1));
        imGlass.setMatrixAt(i, pm(0, 1.18, 1.75, 1.2, 0.8, 1.0));
        imWinLeft.setMatrixAt(i,  pmR(1.12, 0.88, 0, 1.0, 0.9, 0.9, Math.PI/2));
        imWinRight.setMatrixAt(i, pmR(-1.12, 0.88, 0, 1.0, 0.9, 0.9,-Math.PI/2));
        imHeadL.setMatrixAt(i, pm( 0.72, 0.62, 2.3, 1.0, 1.0, 1.0));
        imHeadR.setMatrixAt(i, pm(-0.72, 0.62, 2.3, 1.0, 1.0, 1.0));
        imTailL.setMatrixAt(i, pmR( 0.72, 0.62,-2.3, 1.0, 1.0, 1.0, Math.PI));
        imTailR.setMatrixAt(i, pmR(-0.72, 0.62,-2.3, 1.0, 1.0, 1.0, Math.PI));
        imWheelFL.setMatrixAt(i, pmW( 1.55, 0.42, 1.6, 1.2));
        imWheelFR.setMatrixAt(i, pmW(-1.55, 0.42, 1.6, 1.2));
        imWheelRL.setMatrixAt(i, pmW( 1.55, 0.42,-1.6, 1.2));
        imWheelRR.setMatrixAt(i, pmW(-1.55, 0.42,-1.6, 1.2));

      } else if(vt === 'muscle') {
        // ---- MUSCLE CAR: wide, low, aggressive ----
        // Skirt W=1.9*1.5=2.85 → half=1.425. Wheels at ±1.46.
        imBody.setMatrixAt(i,  pm(0, 0.36, 0,   1.45, 0.75, 1.05));
        imSkirt.setMatrixAt(i, pm(0, 0.09, 0,   1.5,  1.0,  1.1));
        imRoof.setMatrixAt(i,  pm(0, 0.9, -0.3, 1.1, 0.55, 0.85));
        imGlass.setMatrixAt(i, pm(0, 1.0, 0.85, 1.05, 1.0, 1.0));
        imWinLeft.setMatrixAt(i,  pmR(0.86, 0.82, 0, 1.0, 1.8, 1.0, Math.PI/2));
        imWinRight.setMatrixAt(i, pmR(-0.86, 0.82, 0, 1.0, 1.8, 1.0,-Math.PI/2));
        imHeadL.setMatrixAt(i, pm( 0.65, 0.5, 2.06, 1.0, 1.0, 1.0));
        imHeadR.setMatrixAt(i, pm(-0.65, 0.5, 2.06, 1.0, 1.0, 1.0));
        imTailL.setMatrixAt(i, pmR( 0.65, 0.5,-2.06, 1.0, 1.0, 1.0, Math.PI));
        imTailR.setMatrixAt(i, pmR(-0.65, 0.5,-2.06, 1.0, 1.0, 1.0, Math.PI));
        imWheelFL.setMatrixAt(i, pmW( 1.46, 0.40, 1.5, 1.15));
        imWheelFR.setMatrixAt(i, pmW(-1.46, 0.40, 1.5, 1.15));
        imWheelRL.setMatrixAt(i, pmW( 1.46, 0.47,-1.5, 1.35));  // bigger rear wheels
        imWheelRR.setMatrixAt(i, pmW(-1.46, 0.47,-1.5, 1.35));

      } else {
        // ---- SEDAN (default) ----
        // Skirt W=1.9*1.0=1.9 → half=0.95. Wheels at ±0.97.
        imBody.setMatrixAt(i,  pm(0, N_CH_H, 0));
        imSkirt.setMatrixAt(i, pm(0, 0.09,   0));
        imRoof.setMatrixAt(i,  pm(0, N_CH_H+0.65, -0.15));
        imGlass.setMatrixAt(i, pm(0, N_CH_H+0.85,  1.0));
        imWinLeft.setMatrixAt(i,  pmR(0.75, N_CH_H+0.8, 0, 1,1,1,  Math.PI/2));
        imWinRight.setMatrixAt(i, pmR(-0.75, N_CH_H+0.8, 0, 1,1,1, -Math.PI/2));
        imHeadL.setMatrixAt(i, pm( 0.6, 0.6,  N_BODY_L/2+0.002));
        imHeadR.setMatrixAt(i, pm(-0.6, 0.6,  N_BODY_L/2+0.002));
        imTailL.setMatrixAt(i, pmR( 0.6, 0.6, -N_BODY_L/2-0.002, 1,1,1, Math.PI));
        imTailR.setMatrixAt(i, pmR(-0.6, 0.6, -N_BODY_L/2-0.002, 1,1,1, Math.PI));
        imWheelFL.setMatrixAt(i, pmW( 0.97, 0.35,  1.5));
        imWheelFR.setMatrixAt(i, pmW(-0.97, 0.35,  1.5));
        imWheelRL.setMatrixAt(i, pmW( 0.97, 0.35, -1.5));
        imWheelRR.setMatrixAt(i, pmW(-0.97, 0.35, -1.5));
      }
    } // end for loop

    // Resolve NPC-NPC collisions so they bounce off instead of stacking
    for(let i = 0; i < npcs.length - 1; i++) {
      const a = npcs[i]; if(!a) continue;
      for(let j = i + 1; j < npcs.length; j++) {
        const b = npcs[j]; if(!b) continue;
        const ndx = a.x - b.x, ndz = a.z - b.z;
        const minDist = NPC_RADIUS * 2.0;
        const nd2 = ndx*ndx + ndz*ndz;
        if(nd2 < minDist*minDist - 1e-9) {
          const nd = Math.max(Math.sqrt(nd2), 1e-6);
          const nnx = ndx/nd, nnz = ndz/nd, npen = minDist - nd + 1e-3;
          a.x += nnx * npen * 0.5; a.z += nnz * npen * 0.5;
          b.x -= nnx * npen * 0.5; b.z -= nnz * npen * 0.5;
          const aVel = getNPCVelocityVector(a);
          const bVel = getNPCVelocityVector(b);
          const aN = aVel.x*nnx + aVel.z*nnz;
          const bN = bVel.x*nnx + bVel.z*nnz;
          if(aN - bN > 0.1) { // Approaching — exchange momentum
            const rest = 0.5;
            const newAN = (aN + bN - rest*(aN - bN)) * 0.5;
            const newBN = (aN + bN + rest*(aN - bN)) * 0.5;
            setNPCVelocityVector(a, aVel.x + (newAN - aN)*nnx, aVel.z + (newAN - aN)*nnz);
            setNPCVelocityVector(b, bVel.x + (newBN - bN)*nnx, bVel.z + (newBN - bN)*nnz);
          }
          a.turnCooldown = Math.max(a.turnCooldown || 0, 0.5);
          b.turnCooldown = Math.max(b.turnCooldown || 0, 0.5);
        }
      }
    }

    npcMeshes.forEach(im=>im.instanceMatrix.needsUpdate=true);
  }

  // ---------- Hit marker (screen-space flash when bullet connects) ----------
  function spawnHitMarker(worldX, worldZ) {
    cam.updateMatrixWorld();
    const vp = new THREE.Vector3(worldX, 1.0, worldZ);
    const m4 = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    vp.applyMatrix4(m4);
    if(vp.z < -1 || vp.z > 1) return;
    const sx = ( vp.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-vp.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'hit-marker';
    el.style.left = sx + 'px';
    el.style.top  = sy + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 550);
  }

  // ---------- Bullets ----------
    const BULLET_SPEED=35, BULLET_TTL=1.8, BULLET_DMG=20; // 5 shots to kill (100hp)
  const ENEMY_BULLET_SPEED=30, ENEMY_DMG=20;              // 5 shots to kill player
  const START_COLLISION_GRACE=0.06;

  const MAX_PBUL=300, MAX_EBUL=300;
    const bulletGeo=new THREE.CapsuleGeometry(0.045, 0.28, 4, 10);
    bulletGeo.rotateX(Math.PI/2);
  const pMat=makeLitMaterial(0x9cf1ff, {roughness:0.24, metalness:0.75, emissive:0x2a5c75, emissiveIntensity:0.4});
  const eMat=makeLitMaterial(0xff9c9c, {roughness:0.24, metalness:0.72, emissive:0x6b2d2d, emissiveIntensity:0.38});
  const pIM=new THREE.InstancedMesh(bulletGeo,pMat,MAX_PBUL);
  const eIM=new THREE.InstancedMesh(bulletGeo,eMat,MAX_EBUL);
  pIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); eIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(pIM,eIM);
  pIM.frustumCulled=false; eIM.frustumCulled=false;
  const HIDDEN_INSTANCE_MATRIX = new THREE.Matrix4().makeTranslation(0, -999, 0);
  for(let i = 0; i < MAX_PBUL; i++) pIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX);
  for(let i = 0; i < MAX_EBUL; i++) eIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX);
  pIM.instanceMatrix.needsUpdate = true;
  eIM.instanceMatrix.needsUpdate = true;

  const pBul=[]; for(let i=0;i<MAX_PBUL;i++) pBul.push({life:0,age:0,x:0,y:-999,z:0,vx:0,vz:0});
  const eBul=[]; for(let i=0;i<MAX_EBUL;i++) eBul.push({life:0,age:0,x:0,y:-999,z:0,vx:0,vz:0});

  const MAX_FLASH=200;
  const flashGeo = new THREE.PlaneGeometry(0.8,0.8);
  const flashMat = new THREE.MeshBasicMaterial({color:0xfff1a3, transparent:true, opacity:1, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide});
  const flashIM = new THREE.InstancedMesh(flashGeo, flashMat, MAX_FLASH);
  flashIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flashIM.frustumCulled=false;
  scene.add(flashIM);
  for(let i = 0; i < MAX_FLASH; i++) flashIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX);
  flashIM.instanceMatrix.needsUpdate = true;
  const flashes=[]; for(let i=0;i<MAX_FLASH;i++) flashes.push({life:0,x:0,y:-999,z:0,scale:1});
  function spawnFlash(x,y,z){
    let slot=-1; for(let i=0;i<MAX_FLASH;i++){ if(flashes[i].life<=0){ slot=i; break; } }
    if(slot<0) return;
    flashes[slot].life=0.08+Math.random()*0.04;
    flashes[slot].x=x; flashes[slot].y=y; flashes[slot].z=z;
    flashes[slot].scale=0.8+Math.random()*0.6;
  }

  function fireBulletPlayer(){
    const fwd=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
    
    // Multi-shot based on weapon level
    const shots = weaponLevel === 1 ? 1 : (weaponLevel === 2 ? 3 : 5);
    const spreadAngle = weaponLevel === 1 ? 0 : (weaponLevel === 2 ? 0.2 : 0.35);
    
    for(let i = 0; i < shots; i++) {
      let shotAngle = heading;
      if(shots > 1) {
        const offset = (i - Math.floor(shots/2)) * spreadAngle;
        shotAngle += offset;
      }
      
      const shotFwd = new THREE.Vector3(Math.sin(shotAngle), 0, Math.cos(shotAngle));
      const x = carPos.x + shotFwd.x * 2.2, z = carPos.z + shotFwd.z * 2.2;
      const vx = shotFwd.x * BULLET_SPEED + carVel.x * 0.25;
      const vz = shotFwd.z * BULLET_SPEED + carVel.z * 0.25;
      
      let slot = -1;
      for(let j = 0; j < MAX_PBUL; j++) {
        if(pBul[j].life <= 0) { slot = j; break; }
      }
      if(slot < 0) continue;
      
      Object.assign(pBul[slot], {life: BULLET_TTL, age: 0, x, y: 0.6, z, vx, vz});
      spawnFlash(x, 0.7, z);
    }
    
    sounds.shoot();
  }
  function fireBulletEnemy(x,y,z,dx,dz){
    let slot=-1; for(let i=0;i<MAX_EBUL;i++){ if(eBul[i].life<=0){ slot=i; break; } } if(slot<0) return;
    eBul[slot].life=BULLET_TTL; eBul[slot].age=0; eBul[slot].x=x+dx*1.8; eBul[slot].y=0.6; eBul[slot].z=z+dz*1.8; eBul[slot].vx=dx*ENEMY_BULLET_SPEED; eBul[slot].vz=dz*ENEMY_BULLET_SPEED;
    spawnFlash(eBul[slot].x,0.7,eBul[slot].z);
  }

  // ---- Trails (8s, hole punch) ----
  const WALL_MAX=1600;
  const wallGeo=new THREE.BoxGeometry(0.35,0.7,1.0);
  const wallMatPlayer=makeLitMaterial(0x00aaff, {emissive:0x005577, emissiveIntensity:0.35, roughness:0.34, metalness:0.12});
  const wallMatEnemy =makeLitMaterial(0xff2244, {emissive:0x66101f, emissiveIntensity:0.34, roughness:0.34, metalness:0.12});
  const wallIMp = new THREE.InstancedMesh(wallGeo, wallMatPlayer, WALL_MAX);
  const wallIMe = new THREE.InstancedMesh(wallGeo, wallMatEnemy , WALL_MAX);
  wallIMp.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wallIMe.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wallIMp.frustumCulled=false; wallIMe.frustumCulled=false;
  scene.add(wallIMp, wallIMe);

  const wallsP=[], wallsE=[];
  const WALL_LIFE=8.0;
  const TRAIL_STEP=0.9;
  const MIN_SEG_LEN=0.6, MAX_SEG_LEN=3.8;
  const HOLE_SIZE=1.2;

  let lastTrailX=carPos.x, lastTrailZ=carPos.z;

  function dropTrailSegment(owner, x0,z0, x1,z1, ang){
    const dx=x1-x0, dz=z1-z0;
    let len=Math.sqrt(dx*dx+dz*dz);
    if(len<MIN_SEG_LEN) len=MIN_SEG_LEN; else if(len>MAX_SEG_LEN) len=MAX_SEG_LEN;
    const mx=(x0+x1)/2, mz=(z0+z1)/2;
    const seg={life:WALL_LIFE, x:mx, z:mz, ang, len, owner};
    const arr = owner==='p' ? wallsP : wallsE;
    arr.push(seg);
    const MAX_TOTAL=WALL_MAX-32;
    if(arr.length>MAX_TOTAL) arr.splice(0, arr.length-MAX_TOTAL);
  }

  function dropTrailForPlayer(){
    const dx=carPos.x-lastTrailX, dz=carPos.z-lastTrailZ;
    if(Math.sqrt(dx*dx+dz*dz)>=TRAIL_STEP){
      const ang=Math.atan2(Math.sin(heading), Math.cos(heading));
      dropTrailSegment('p', lastTrailX,lastTrailZ, carPos.x,carPos.z, ang);
      lastTrailX=carPos.x; lastTrailZ=carPos.z;
    }
  }

  function dropTrailForNPC(i){
    const a=npcs[i];
    const dx=a.x-a.lastTrailX, dz=a.z-a.lastTrailZ;
    if(Math.sqrt(dx*dx+dz*dz)>=TRAIL_STEP){
      dropTrailSegment('e', a.lastTrailX,a.lastTrailZ, a.x,a.z, a.heading);
      a.lastTrailX=a.x; a.lastTrailZ=a.z;
    }
  }

  // Clear trails for a specific NPC when destroyed
  function clearNPCTrails(npcIndex) {
    const npc = npcs[npcIndex];
    if(!npc) return;
    
    // Remove all trail segments near this NPC (within reasonable distance)
    for(let i = wallsE.length - 1; i >= 0; i--) {

  function getNPCVelocityVector(npc) {
    if(npc.axis === 'h') return {x: npc.sign * npc.speed, z: 0};
    return {x: 0, z: npc.sign * npc.speed};
  }

  function setNPCVelocityVector(npc, vx, vz) {
    if(Math.abs(vx) >= Math.abs(vz)) {
      npc.axis = 'h';
      npc.sign = vx >= 0 ? 1 : -1;
      npc.speed = Math.max(2.5, Math.min(npc.preferredSpeed * 1.15, Math.abs(vx)));
    } else {
      npc.axis = 'v';
      npc.sign = vz >= 0 ? 1 : -1;
      npc.speed = Math.max(2.5, Math.min(npc.preferredSpeed * 1.15, Math.abs(vz)));
    }
  }
      const trail = wallsE[i];
      const dx = trail.x - npc.x;
      const dz = trail.z - npc.z;
      const distSq = dx * dx + dz * dz;
      
      // Remove trails within a reasonable radius of the destroyed NPC
      if(distSq < (STEP * 2) * (STEP * 2)) {
        wallsE.splice(i, 1);
      }
    }
  }

  function updateWalls(dt){
    for(let i=wallsP.length-1;i>=0;i--){ wallsP[i].life-=dt; if(wallsP[i].life<=0) wallsP.splice(i,1); }
    for(let i=wallsE.length-1;i>=0;i--){ wallsE[i].life-=dt; if(wallsE[i].life<=0) wallsE.splice(i,1); }
    const upd=(im,arr)=>{
      const n=Math.min(arr.length,WALL_MAX);
      const Y=new THREE.Vector3(0,1,0);
      for(let i=0;i<n;i++){
        const w=arr[i];
        const pos=new THREE.Vector3(w.x,0.35,w.z);
        const rot=new THREE.Quaternion().setFromAxisAngle(Y,w.ang);
        const sca=new THREE.Vector3(1,1,w.len);
        im.setMatrixAt(i,new THREE.Matrix4().compose(pos,rot,sca));
      }
      im.count=n; im.instanceMatrix.needsUpdate=true;
    };
    upd(wallIMp, wallsP); upd(wallIMe, wallsE);
  }
  function circleHitsWall(cx,cz,r, w){
    const s=Math.sin(-w.ang), c=Math.cos(-w.ang);
    const dx=c*(cx-w.x) - s*(cz-w.z);
    const dz=s*(cx-w.x) + c*(cz-w.z);
    const halfW=0.175, halfL=w.len*0.5;
    const px=Math.max(-halfW, Math.min(dx, halfW));
    const pz=Math.max(-halfL, Math.min(dz, halfL));
    const ddx=dx-px, ddz=dz-pz; return (ddx*ddx+ddz*ddz) < r*r;
  }
  function pointHitsWall(px,pz, w){
    const s=Math.sin(-w.ang), c=Math.cos(-w.ang);
    const dx=c*(px-w.x) - s*(pz-w.z);
    const dz=s*(px-w.x) + c*(pz-w.z);
    const halfW=0.175, halfL=w.len*0.5;
    if(Math.abs(dx)<=halfW && Math.abs(dz)<=halfL) return {localZ:dz};
    return null;
  }
  function splitWallWithHole(arr, idx, localZ, holeSize){
    const w=arr[idx];
    const halfL=w.len*0.5;
    const zLeftEnd   = -halfL;
    const zRightEnd  =  halfL;
    const zHoleMin = Math.max(zLeftEnd,  localZ - holeSize*0.5);
    const zHoleMax = Math.min(zRightEnd, localZ + holeSize*0.5);
    const leftLen  = Math.max(0, (zHoleMin - zLeftEnd));
    const rightLen = Math.max(0, (zRightEnd - zHoleMax));
    arr.splice(idx,1);
    const emit = (centerLocalZ, len)=>{
      if(len<MIN_SEG_LEN) return;
      const rot = w.ang;
      const cx = w.x + Math.sin(rot)*centerLocalZ;
      const cz = w.z + Math.cos(rot)*centerLocalZ;
      arr.splice(idx,0,{life:w.life, x:cx, z:cz, ang:w.ang, len, owner:w.owner});
    };
    if(rightLen>=MIN_SEG_LEN){ const czR = zHoleMax + rightLen*0.5; emit(czR, rightLen); }
    if(leftLen >=MIN_SEG_LEN){ const czL = zLeftEnd + leftLen *0.5; emit(czL, leftLen ); }
  }

  // ---------- Bullet updates + hole punching ----------
  function updateBullets(dt){
    const q=new THREE.Quaternion(), s=new THREE.Vector3(1,1,1);
    const forwardAxis = new THREE.Vector3(0,0,1);
    const bulletDir = new THREE.Vector3();

    const punchWallsAtPoint=(x,z)=>{
      for(let k=0;k<wallsP.length;k++){
        const res=pointHitsWall(x,z,wallsP[k]); if(res){ splitWallWithHole(wallsP,k,res.localZ,HOLE_SIZE); return; }
      }
      for(let k=0;k<wallsE.length;k++){
        const res=pointHitsWall(x,z,wallsE[k]); if(res){ splitWallWithHole(wallsE,k,res.localZ,HOLE_SIZE); return; }
      }
    };

    for(let i=0;i<MAX_PBUL;i++){
      const b=pBul[i]; if(b.life<=0) continue;
      b.life-=dt; b.age+=dt; if(b.life<=0){ b.y=-999; pIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX); continue; }
      b.x+=b.vx*dt; b.z+=b.vz*dt;
      punchWallsAtPoint(b.x,b.z);
      if(b.age>=START_COLLISION_GRACE){
        if(checkBulletHitBuilding(b,true)){ b.life=0; b.y=-999; pIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX); continue; }
        if(checkBulletHitProp(b)){ b.life=0; b.y=-999; pIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX); continue; }
        if(checkBulletHitNPC(b)){ b.life=0; b.y=-999; pIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX); continue; }
      }
      bulletDir.set(b.vx, 0, b.vz);
      if(bulletDir.lengthSq() > 1e-8) {
        bulletDir.normalize();
        q.setFromUnitVectors(forwardAxis, bulletDir);
      } else {
        q.identity();
      }
      pIM.setMatrixAt(i,new THREE.Matrix4().compose(new THREE.Vector3(b.x,b.y,b.z),q,s));
    } pIM.instanceMatrix.needsUpdate=true;

    for(let i=0;i<MAX_EBUL;i++){
      const b=eBul[i]; if(b.life<=0) continue;
      b.life-=dt; b.age+=dt; if(b.life<=0){ b.y=-999; eIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX); continue; }
      b.x+=b.vx*dt; b.z+=b.vz*dt;
      punchWallsAtPoint(b.x,b.z);
      if(b.age>=START_COLLISION_GRACE){
        const dx=b.x-carPos.x, dz=b.z-carPos.z, r=CAR_RADIUS+0.25;
        if(dx*dx+dz*dz<r*r){ b.life=0; b.y=-999; eIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX); damagePlayer(ENEMY_DMG); continue; }
      }
      bulletDir.set(b.vx, 0, b.vz);
      if(bulletDir.lengthSq() > 1e-8) {
        bulletDir.normalize();
        q.setFromUnitVectors(forwardAxis, bulletDir);
      } else {
        q.identity();
      }
      eIM.setMatrixAt(i,new THREE.Matrix4().compose(new THREE.Vector3(b.x,b.y,b.z),q,s));
    } eIM.instanceMatrix.needsUpdate=true;
  }

  // ---------- Building/NPC hits ----------
  function checkBulletHitBuilding(b, removeBuilding){
    const near=nearbyAABBs(b.x,b.z);
    for(const a of near){
      if(a.bid==null) continue;
      const hit=(b.x>=a.minX && b.x<=a.maxX && b.z>=a.minZ && b.z<=a.maxZ);
      if(hit){
        if(!removeBuilding) return true;
        const bp=buildingsParams.find(x=>x.id===a.bid); 
        if(!bp||!bp.alive) return true;
        
        // Building damage - 20 shots to destroy, no debris until destruction
        bp.health--;
        const mesh=buildingMeshes.get(bp.id);
        
        if(bp.health > 0) {
          // Building damaged but not destroyed
          const damageLevel = (20 - bp.health) / 20; // 0 to 1
          if(mesh) {
            // Change color to show damage - gets redder with more damage
            const healthRatio = bp.health / bp.maxHealth;
            let color;
            if(healthRatio > 0.75) color = 0x4a9eff; // Blue (healthy)
            else if(healthRatio > 0.5) color = 0xffaa4a; // Orange (damaged)
            else if(healthRatio > 0.25) color = 0xff6a4a; // Red (heavily damaged)
            else color = 0x8B0000; // Dark red (critically damaged)
            
            mesh.material.color.setHex(color);
            
            // Slightly scale down as damage increases
            const scale = 1 - (damageLevel * 0.1);
            mesh.scale.set(1, scale, 1);
            mesh.position.y = (bp.h * scale) / 2;
          }
          
          // No debris until building is destroyed
          updateScore(25, 'building'); // Damage score
          playBulletImpactSound();
          if(bp.health % 5 === 0) { // Show health every 5 shots
            note(`Building damaged! ${bp.health}/20 HP`);
          }
          
        } else {
          // Building completely destroyed
          bp.alive=false;
          if(mesh){ buildingsGroup.remove(mesh); buildingMeshes.delete(bp.id); }
          spawnDebrisBox(new THREE.Vector3(bp.minX,0,bp.minZ), new THREE.Vector3(bp.maxX,bp.h,bp.maxZ), Math.min(55, Math.round(16 + (bp.w*bp.d*0.7))), 5.8, true);
          
          // Spawn powerup chance
          if(Math.random() < 0.3) {
            spawnPowerup(bp.bx, bp.bz);
          }
          
          hideBuildingDecor(bp.id);
          removeBuildingFromHash(bp);
          
          // Add score and sound
          updateScore(100, 'building');
          sounds.destroy();
          note('Building destroyed!');
        }
        
        const dx = (bp.bx - carPos.x), dz=(bp.bz - carPos.z); const d2=dx*dx+dz*dz;
        if(d2 < (STEP*STEP*1.1)) addShake(0.25,0.25);
        
        return true;
      }
    }
    return false;
  }
  
  // Check bullet collision with props
  function checkBulletHitProp(b) {
    for(let i = 0; i < propCollisions.length; i++) {
      const prop = propCollisions[i];
      if(prop.destroyed) continue;
      
      const dx = b.x - prop.x;
      const dz = b.z - prop.z;
      const r = 0.2 + prop.radius; // Bullet radius + prop radius
      
      if(dx * dx + dz * dz < r * r) {
        prop.hp--;
        
        // Visual feedback
        addShake(0.1, 0.05);
        playBulletImpactSound();
        spawnFlash(b.x, b.y, b.z);
        
        if(prop.hp <= 0) {
          prop.destroyed = true;
          prop.mesh.visible = false;
          
          // Spawn debris
          spawnDebrisBox(
            new THREE.Vector3(prop.x - 0.5, 0, prop.z - 0.5),
            new THREE.Vector3(prop.x + 0.5, 1.0, prop.z + 0.5),
            6, 2.5, false
          );
          
          sounds.destroy();
          updateScore(25, 'destruction');
          note(`${prop.type.charAt(0).toUpperCase() + prop.type.slice(1)} destroyed!`);
        }
        
        return true;
      }
    }
    return false;
  }
  
  function checkBulletHitNPC(b){
    for(let i = npcs.length - 1; i >= 0; i--){ // Safe reverse iteration
      const a=npcs[i];
      if(!a) continue; // Safety check
      
      const dx=b.x-a.x, dz=b.z-a.z, r=NPC_RADIUS+0.28;
      if(dx*dx+dz*dz<r*r){
        // Damage the NPC
        a.hp = (a.hp || 100) - BULLET_DMG; // 5 shots to kill (100hp, 20 dmg)

        // Reveal health bar for 3.5 seconds after hit
        a.hitTimer = 3.5;

        // Hit marker at bullet position
        spawnHitMarker(b.x, b.z);

        // Create hit effect
        spawnDebrisBox(new THREE.Vector3(a.x-0.8,0,a.z-0.8), new THREE.Vector3(a.x+0.8,1.2,a.z+0.8), 8, 3.0, true);
        
        const px=b.x-carPos.x, pz=b.z-carPos.z; if(px*px+pz*pz < STEP*STEP*0.8) addShake(0.18,0.2);
        
        // Check if NPC is destroyed
        if(a.hp <= 0) {
          // Spawn powerup chance
          if(Math.random() < 0.2) {
            spawnPowerup(a.x, a.z);
          }
          
          // Clear the destroyed NPC's trails
          clearNPCTrails(i);
          
          // In battle royale mode, check if we should respawn in first 3 circles
          if(isBattleRoyaleActive() && domePhase >= MAX_DOME_PHASES) {
            // After circle 3, no more respawns
            npcs.splice(i, 1);
            NPC_COUNT = npcs.length; // Update count to match array
            
            // Check for victory
            if(NPC_COUNT <= 0) {
              showBattleRoyaleVictory();
            }
          } else {
            // Respawn NPC near dome edge during first 3 circles or in normal mode
            if(isBattleRoyaleActive() && domePhase < MAX_DOME_PHASES) {
              spawnNPCNearDomeEdge(i);
            } else {
              spawnNPC(i);
            }
          }
          
          // Add score and sound
          updateScore(500, 'enemy');
          sounds.destroy();
        } else {
          // Just hit sound for partial damage
          updateScore(100, 'hit');
        }
        
        return true;
      }
    }
    return false;
  }

  // *** UPDATED: trails collision — player dies on red; NPCs die on blue only ***
  function updateWallsAndFatalCollisions(dt){
    updateWalls(dt);

    // player vs enemy (red)
    for(const w of wallsE){
      if(circleHitsWall(carPos.x,carPos.z,CAR_RADIUS,w)){ fatalPlayer(); break; }
    }

    // NPCs: only die to blue
    for(let i = npcs.length - 1; i >= 0; i--){ // Safe reverse iteration
      const a=npcs[i];
      if(!a) continue; // Safety check
      
      let hit=false;
      for(const w of wallsP){ if(circleHitsWall(a.x,a.z,NPC_RADIUS,w)){ hit=true; break; } }
      if(hit){
        // Damage the NPC
        a.hp = (a.hp || 100) - 100; // Instant kill from trail collision
        
        spawnDebrisBox(new THREE.Vector3(a.x-0.8,0,a.z-0.8), new THREE.Vector3(a.x+0.8,1.2,a.z+0.8), 8, 4.0, false);
        
        // Clear the destroyed NPC's trails
        clearNPCTrails(i);
        
        // In battle royale mode, reduce total count instead of respawning
        if(isBattleRoyaleActive()) {
          npcs.splice(i, 1);
          NPC_COUNT = npcs.length; // Update count to match array
          
          // Check for victory
          if(NPC_COUNT <= 0) {
            showBattleRoyaleVictory();
          }
        } else {
          spawnNPC(i);
        }
      }
    }
  }

  // ---------- Player physics & collisions ----------
  function resolveStatic(pos, vel){
    // Buildings
    resolveCircleVsBuildings(pos, vel, CAR_RADIUS);
    // Bollards
    for(const c of nearbyCircles(pos.x,pos.z)){
      const dx=pos.x-c.x, dz=pos.z-c.z, r=CAR_RADIUS+c.r, d2=dx*dx+dz*dz;
      if(d2<r*r-1e-9){ const d=Math.max(Math.sqrt(d2),1e-6), nx=dx/d, nz=dz/d, pen=r-d+1e-3; pos.x+=nx*pen; pos.z+=nz*pen; const vn=carVel.x*nx+carVel.z*nz; if(vn<0){ carVel.x-=vn*nx; carVel.z-=vn*nz; } }
    }
    // NPC bodies (with collision damage and safe iteration)
    for(let i = npcs.length - 1; i >= 0; i--) {
      const a = npcs[i];
      if(!a) continue; // Safety check
      
      const dx=pos.x-a.x, dz=pos.z-a.z, r=CAR_RADIUS+NPC_RADIUS, d2=dx*dx+dz*dz;
      if(d2<r*r-1e-9){ 
        // No damage on NPC collision — just physical push/bounce
        
        const d=Math.max(Math.sqrt(d2),1e-6), nx=dx/d, nz=dz/d, pen=r-d+1e-3;
        pos.x+=nx*(pen*0.6); pos.z+=nz*(pen*0.6);
        a.x-=nx*(pen*0.4); a.z-=nz*(pen*0.4);

        const npcVel = getNPCVelocityVector(a);
        const playerNormal = vel.x*nx + vel.z*nz;
        const npcNormal = npcVel.x*nx + npcVel.z*nz;
        const restitution = 0.65;
        const newPlayerNormal = (playerNormal + npcNormal - restitution * (playerNormal - npcNormal)) * 0.5;
        const newNPCNormal = (playerNormal + npcNormal + restitution * (playerNormal - npcNormal)) * 0.5;
        vel.x += (newPlayerNormal - playerNormal) * nx;
        vel.z += (newPlayerNormal - playerNormal) * nz;
        const bouncedNpcVX = npcVel.x + (newNPCNormal - npcNormal) * nx;
        const bouncedNpcVZ = npcVel.z + (newNPCNormal - npcNormal) * nz;
        setNPCVelocityVector(a, bouncedNpcVX, bouncedNpcVZ);
        a.turnCooldown = Math.max(a.turnCooldown || 0, 0.35);
        
        // Add screen shake and sound
        addShake(0.25, 0.2);
        playPulseSound('car-impact', 0.45);

      }
    }
    // Props collision (trees, lights, signs, benches)
    for(let i = 0; i < propCollisions.length; i++) {
      const prop = propCollisions[i];
      if(prop.destroyed) continue;
      
      const dx = pos.x - prop.x;
      const dz = pos.z - prop.z;
      const r = CAR_RADIUS + prop.radius;
      const d2 = dx * dx + dz * dz;
      
      if(d2 < r * r - 1e-9) {
        const d = Math.max(Math.sqrt(d2), 1e-6);
        const nx = dx / d;
        const nz = dz / d;
        const pen = r - d + 1e-3;
        
        // Push car away
        pos.x += nx * pen;
        pos.z += nz * pen;
        
        // Reflect velocity
        const vn = vel.x * nx + vel.z * nz;
        if(vn < 0) {
          vel.x -= vn * nx;
          vel.z -= vn * nz;
        }
        
        // Damage prop if moving fast enough
        if(Math.abs(speed) > 8) {
          prop.hp--;
          addShake(0.15, 0.1);
          playPulseSound('prop-impact', 0.45);
          
          if(prop.hp <= 0) {
            prop.destroyed = true;
            prop.mesh.visible = false;
            
            // Spawn debris
            spawnDebrisBox(
              new THREE.Vector3(prop.x - 0.5, 0, prop.z - 0.5),
              new THREE.Vector3(prop.x + 0.5, 1.0, prop.z + 0.5),
              8, 3.0, false
            );
            
            sounds.destroy();
            updateScore(50, 'destruction');
            note(`${prop.type.charAt(0).toUpperCase() + prop.type.slice(1)} destroyed!`);
          }
        }
        
        break; // Only handle one prop collision per frame
      }
    }
  }

  function updateCar(dt){
    // Update powerup timers
    if(speedBoost > 0) speedBoost -= dt;
    if(shieldTime > 0) shieldTime -= dt;
    if(trailTime > 0) trailTime -= dt;
    
    const steer=1.8*(0.3+Math.min(Math.abs(speed)/12,1.0))*steerInput; heading-=steer*dt;
    const fwd=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
    
    let maxSpeed = speedBoost > 0 ? 36 : 26;
    let targetSpeed=0; if(accelInput>0) targetSpeed=maxSpeed; else if(accelInput<0) targetSpeed=-8;
    if(speed<targetSpeed){ const rate=(speed<0? 28:18); speed=Math.min(targetSpeed, speed+rate*dt); }
    else if(speed>targetSpeed){ const rate=(speed>0? (accelInput<0?28:8) : 18); speed=Math.max(targetSpeed, speed-rate*dt); }
    speed *= Math.pow(handbrake?0.9:0.985, dt*60);

    // Check powerup collection
    for(let i = 0; i < MAX_POWERUPS; i++) {
      const p = powerups[i];
      if(!p.active) continue;
      const dx = carPos.x - p.x, dz = carPos.z - p.z;
      if(dx*dx + dz*dz < (CAR_RADIUS + 0.8) * (CAR_RADIUS + 0.8)) {
        collectPowerup(i);
      }
    }

    // debris slow: flying hit or rolling over
    for(let k=0;k<MAX_DEBRIS;k++){
      const d=debris[k]; if(d.life<=0) continue;
      const dx=carPos.x-d.x, dz=carPos.z-d.z;
      const r=CAR_RADIUS+d.radius; const d2=dx*dx+dz*dz;
      if(d2 < r*r){
        if(d.y>0.3 && d.hot>0 && !d.slowedP){ // airborne/hot chunk "impact"
          speed *= 0.96; carVel.multiplyScalar(0.975); d.slowedP=true;
        }else if(d.y<=0.3){ // rolling over ground debris (minimal slowdown)
          speed *= 0.99; carVel.multiplyScalar(0.995);
        }
      }
    }

    const desiredVel=fwd.clone().multiplyScalar(speed); carVel.lerp(desiredVel,0.9);
    const nextPos=carPos.clone().addScaledVector(carVel,dt); resolveStatic(nextPos,carVel); carPos.copy(nextPos); carPos.y=0.1;
    speed = carVel.dot(fwd); // Sync speed with post-collision velocity so bounce persists next frame
    const stopped=Math.abs(speed)<0.12; brakeL.material.color.setHex(stopped?0xff2a2a:0x6a1010); brakeR.material.color.setHex(stopped?0xff2a2a:0x6a1010);
    if(stopped) {
      pushForwardArmed = true;
    } else if(pushForwardArmed && accelInput > 0 && speed > 0.08) {
      safePlayAudio(audioAssets.pushForward, true);
      pushForwardArmed = false;
    }
    wasStoppedForPushAudio = stopped;
    
    // Shield visual effect
    if(shieldTime > 0) {
      const shieldPhase = Math.sin(performance.now() * 0.01) * 0.5 + 0.5;
      bodyMat.color.setHex(0x4affff);
      bodyMat.color.lerp(_carBodyBaseColor, shieldPhase);
    } else {
      bodyMat.color.copy(_carBodyBaseColor);
    }
    
    if(invuln>0){ invuln-=dt; const phase=((invuln*10)|0)%2; car.visible = phase===0; if(invuln<=0) car.visible=true; }
    car.position.copy(carPos); car.rotation.set(0,heading,0);

    // Only drop trail if trail powerup is active
    if(trailTime > 0) {
      dropTrailForPlayer();
    }
  }

  // ---------- Powerup updates ----------
  function updatePowerups(dt) {
    const q = new THREE.Quaternion();
    
    // Count active powerups by type
    const typeCounters = {health: 0, speed: 0, weapon: 0, shield: 0, trail: 0};
    
    for(let i = 0; i < MAX_POWERUPS; i++) {
      const p = powerups[i];
      if(!p.active) continue;
      
      p.bobTime += dt * 3;
      p.y = 0.6 + Math.sin(p.bobTime) * 0.2;
      
      const scale = 1 + Math.sin(p.bobTime * 2) * 0.1;
      const rotY = p.bobTime * 0.5;
      q.setFromAxisAngle(new THREE.Vector3(0,1,0), rotY);
      
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, p.y, p.z),
        q,
        new THREE.Vector3(scale, scale, scale)
      );
      
      // Set matrix on the appropriate mesh for this powerup type
      const mesh = powerupMeshes[p.type];
      const typeIndex = typeCounters[p.type];
      mesh.setMatrixAt(typeIndex, matrix);
      typeCounters[p.type]++;
    }
    
    // Hide unused instances and update matrices
    powerupTypes.forEach(type => {
      const mesh = powerupMeshes[type];
      const used = typeCounters[type];
      const total = powerupsPerType;
      
      // Hide unused instances
      for(let i = used; i < total; i++) {
        mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, -999, 0));
      }
      
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- Input ----------
  const keys = {}; let mouseDown = false;

  // Mouse steering — track screen position and project onto ground plane
  let mouseScreenX = window.innerWidth / 2;
  let mouseScreenY = window.innerHeight / 2;
  const _mouseRaycaster = new THREE.Raycaster();
  const _mouseGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _mouseWorldPos = new THREE.Vector3();

  window.addEventListener('mousemove', e => {
    mouseScreenX = e.clientX;
    mouseScreenY = e.clientY;
  });
  
  // Add keyboard listeners to multiple targets
  window.addEventListener('keydown', e => {
    const hadMoveKeyDown = !!(keys['KeyW'] || keys['ArrowUp'] || keys['KeyA'] || keys['ArrowLeft'] || keys['KeyS'] || keys['ArrowDown'] || keys['KeyD'] || keys['ArrowRight']);
    keys[e.code] = true;
    const preFight = gameState === 'countdown' || gameState === 'waitingForCountdown';
    const isMoveKey = e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyS' || e.code === 'ArrowDown' || e.code === 'KeyD' || e.code === 'ArrowRight';
    if(preFight && isMoveKey && !e.repeat && !hadMoveKeyDown) {
      if(revEngineReleaseTimeoutId != null) {
        clearTimeout(revEngineReleaseTimeoutId);
        revEngineReleaseTimeoutId = null;
      }
      if(revHoldFadeIntervalId != null) {
        clearInterval(revHoldFadeIntervalId);
        revHoldFadeIntervalId = null;
      }
      safePauseAudio(audioAssets.revHold);
      safePlayAudio(audioAssets.revEngine, true);
    }

    // Camera adjustments (always active)
    if(e.key===','){ CAM_DIST=Math.max(6,CAM_DIST-0.5); note('Cam dist: '+CAM_DIST.toFixed(1)); }
    if(e.key==='.'){ CAM_DIST=Math.min(30,CAM_DIST+0.5); note('Cam dist: '+CAM_DIST.toFixed(1)); }
    if(e.key==='/'){ CAM_DIST=10.5; CAM_HEIGHT=4.4; LOOK_AHEAD=3.8; note('Cam reset'); }
    if(e.key==='h'||e.key==='H'){ DPR=(DPR===1?0.75:(DPR===0.75?0.5:1)); applyDPR(); note('Resolution: '+DPR); }
    if(e.key==='p'||e.key==='P'){
      const isVisible = debugOverlay.style.display !== 'none';
      debugOverlay.style.display = isVisible ? 'none' : 'block';
      note(isVisible ? 'Debug hidden' : 'Debug shown');
    }

    // Active game states
    if(gameState==='playing'){
      if(e.code==='ControlLeft'||e.code==='ControlRight'||e.key==='Control'){ fireBulletPlayer(); }
    }

    if(gameState !== 'playing') return;

    if(e.code==='KeyR'){ carPos.set(0,0.1,0); carVel.set(0,0,0); speed=0; heading=0; _camSnapped=false; resetCameraToCarImmediate(); note('Reset'); lastTrailX=carPos.x; lastTrailZ=carPos.z; }
    if(e.code==='Escape'){
      gameState = gameState==='paused' ? 'playing' : 'paused';
      document.getElementById('gameMenu').style.display = gameState==='paused' ? 'flex' : 'none';
      if(gameState==='paused'){
        document.getElementById('menuContent').innerHTML = `
          <h1>PAUSED</h1>
          <button class="menu-btn" onclick="resumeGame()">RESUME</button>
          <button class="menu-btn" onclick="backToMenu()">MAIN MENU</button>
        `;
      }
    }
  });

  window.addEventListener('keyup', e => { keys[e.code] = false; });

  window.resumeGame = function() {
    gameState = 'playing';
    document.getElementById('gameMenu').style.display = 'none';
  };

  window.addEventListener('mousedown', e => {
    try{ renderer.domElement.focus(); document.body.focus(); window.focus(); }catch(err){}
    if(e.button===0 && gameState==='playing'){
      if(!e.target.closest('#mediaPlayer')) fireBulletPlayer();
    }
  });
  window.addEventListener('mouseup', e => { if(e.button===0) mouseDown=false; });

  function pollInputs(){
    if(gameState !== 'playing') {
      accelInput = 0;
      steerInput = 0;
      handbrake = false;
      return;
    }
    accelInput=(keys['KeyW']||keys['ArrowUp']?1:0)+(keys['KeyS']||keys['ArrowDown']?-1:0);

    // Mouse steering: cast ray from camera through mouse onto y=0 ground plane,
    // then steer toward that world-space point. A/D keys are added on top so
    // both inputs work together.
    const ndcX = (mouseScreenX / window.innerWidth) * 2 - 1;
    const ndcY = -(mouseScreenY / window.innerHeight) * 2 + 1;
    _mouseRaycaster.setFromCamera({ x: ndcX, y: ndcY }, cam);
    let mouseSteer = 0;
    if (_mouseRaycaster.ray.intersectPlane(_mouseGroundPlane, _mouseWorldPos)) {
      const mdx = _mouseWorldPos.x - carPos.x;
      const mdz = _mouseWorldPos.z - carPos.z;
      if (mdx * mdx + mdz * mdz > 2.0) {
        const targetH = Math.atan2(mdx, mdz);
        const diff = Math.atan2(Math.sin(targetH - heading), Math.cos(targetH - heading));
        // Linear ramp: 45° = half steer, 90° = full steer (negated to match heading-= convention)
        mouseSteer = -Math.sign(diff) * Math.min(1, Math.abs(diff) * 2 / Math.PI);
      }
    }
    // A/D keys add on top of mouse steering; combined result clamped to [-1, 1]
    const keySteer = (keys['KeyA']||keys['ArrowLeft']?-1:0)+(keys['KeyD']||keys['ArrowRight']?1:0);
    steerInput = Math.max(-1, Math.min(1, mouseSteer + keySteer));

    handbrake=!!keys['Space'];
  }

  // Add speedlines effect for high speed
  const MAX_SPEEDLINES = 100;
  const speedlineGeo = new THREE.BufferGeometry();
  const speedlinePositions = new Float32Array(MAX_SPEEDLINES * 6); // 2 points per line
  speedlineGeo.setAttribute('position', new THREE.BufferAttribute(speedlinePositions, 3));
  const speedlineMat = new THREE.LineBasicMaterial({color: 0x4a9eff, transparent: true, opacity: 0.6});
  const speedlines = new THREE.LineSegments(speedlineGeo, speedlineMat);
  scene.add(speedlines);
  
  function updateSpeedlines() {
    if(speed < 15) {
      speedlines.visible = false;
      return;
    }
    
    speedlines.visible = true;
    const intensity = Math.min(1, (speed - 15) / 15);
    speedlineMat.opacity = intensity * 0.6;
    
    for(let i = 0; i < MAX_SPEEDLINES; i++) {
      const angle = (Math.random() - 0.5) * Math.PI * 0.3;
      const distance = 5 + Math.random() * 10;
      const x = carPos.x + Math.sin(heading + angle) * distance;
      const z = carPos.z + Math.cos(heading + angle) * distance;
      const y = 0.2 + Math.random() * 2;
      
      const startIdx = i * 6;
      speedlinePositions[startIdx] = x;
      speedlinePositions[startIdx + 1] = y;
      speedlinePositions[startIdx + 2] = z;
      
      speedlinePositions[startIdx + 3] = x - Math.sin(heading) * 2;
      speedlinePositions[startIdx + 4] = y;
      speedlinePositions[startIdx + 5] = z - Math.cos(heading) * 2;
    }
    
    speedlineGeo.getAttribute('position').needsUpdate = true;
  }

  // ---------- Camera ----------
  let _camSnapped = false; // tracks whether camera has been snapped to car yet

  function snapCameraTocar(){
    const fwd=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
    const back=fwd.clone().multiplyScalar(-1);
    const snapPos=carPos.clone().addScaledVector(back,CAM_DIST).add(new THREE.Vector3(0,CAM_HEIGHT,0));
    cam.position.copy(snapPos);
    const target=carPos.clone().addScaledVector(fwd,LOOK_AHEAD);
    cam.lookAt(target.x, carPos.y+1.2, target.z);
    _camSnapped = true;
  }

  function updateCamera(){
    const fwd=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
    const back=fwd.clone().multiplyScalar(-1);
    const desired=carPos.clone().addScaledVector(back,CAM_DIST).add(new THREE.Vector3(0,CAM_HEIGHT,0));

    let offset = new THREE.Vector3();
    if(shakeTime>0 && shakeBase>0){
      const k = shakeTime / shakeBase;
      const amp = shakeMag * k;
      offset.set(
        (Math.random()-0.5)*amp,
        (Math.random()-0.5)*amp*0.6,
        (Math.random()-0.5)*amp
      );
      shakeTime -= Math.min(shakeTime, 0.016 + shakeTime*0.12);
      if(shakeTime<=0){ shakeTime=0; shakeBase=0; shakeMag*=0.8; }
    }

    const desiredPos = desired.add(offset);
    
    // Force minimum height above ground and car
    const minY = Math.max(carPos.y + 2.5, 2.5);
    desiredPos.y = Math.max(desiredPos.y, minY);
    
    // Force minimum distance behind the car
    const carToDesired = desiredPos.clone().sub(carPos);
    const distanceFromCar = carToDesired.length();
    const minDistance = Math.max(CAM_DIST * 0.8, 8);
    
    if(distanceFromCar < minDistance) {
      carToDesired.normalize().multiplyScalar(minDistance);
      desiredPos.copy(carPos).add(carToDesired);
      desiredPos.y = Math.max(desiredPos.y, minY);
    }
    
    // If not snapped yet, snap instantly to avoid starting under the car
    if(!_camSnapped){
      cam.position.copy(desiredPos);
      _camSnapped = true;
    } else {
      cam.position.lerp(desiredPos, 0.25);
    }
    
    // Final safety check - never let camera go below car
    if(cam.position.y < carPos.y + 1.5) {
      cam.position.y = carPos.y + 1.5;
    }
    
    const target=carPos.clone().addScaledVector(fwd,LOOK_AHEAD);
    cam.lookAt(target.x, carPos.y+1.2, target.z);
  }

  // ---------- Debris update ----------
  function updateDebris(dt){
    const q=new THREE.Quaternion(), s=new THREE.Vector3(1,1,1);
    for(let i=0;i<MAX_DEBRIS;i++){
      const d=debris[i]; if(d.life<=0) continue;
      d.vy += -9.8*dt*0.6; d.x+=d.vx*dt; d.y+=d.vy*dt; d.z+=d.vz*dt;
      if(d.y<0){ d.y=0; d.vx*=0.6; d.vz*=0.6; d.vy*=-0.2; }
      if(d.hot>0){ d.hot-=dt; }
      d.life-=dt;
      s.set(d.sx || 1, d.sy || 1, d.sz || 1);
      debrisIM.setMatrixAt(i,new THREE.Matrix4().compose(new THREE.Vector3(d.x,d.y,d.z),q,s));
    } debrisIM.instanceMatrix.needsUpdate=true;
  }

  // ---------- Menu Listeners ----------
  window.startGame = startGame;
  window.showInstructions = showInstructions;
  window.backToMenu = backToMenu;

  // ---------- Main loop ----------
  renderFrame();
  let tPrev=performance.now()/1000, fps=0,fpsS=0,fpsC=0;
  (function tick(){
  const tNow=performance.now()/1000, dt=Math.min(tNow-tPrev,0.05); tPrev=tNow;
    try {
      if(gameState === 'countdown') {
        startCountdown();
        gameState = 'waitingForCountdown';
      }

      updateLoopingAudio();
      pollInputs();

      if(gameState === 'playing') {
        updateCar(dt);
        updateBullets(dt);
        gameTime = tNow - gameStartTime;

        if(Math.floor(gameTime) % 10 === 0 && Math.floor(gameTime) !== Math.floor(gameTime - dt)) {
          updateScore(100, 'survival');
          note('Survival Bonus +100!');
        }

        updateNPCs(dt, tNow);
        updateDebris(dt);
        updatePowerups(dt);
        updateDome(dt);
        updateWallsAndFatalCollisions(dt);
        updateSpeedlines();
        updateTrafficLights(tNow);
        updateNPCBars();
        drawMinimap();
        updateScoreDisplay();
      }

      const q = cam.quaternion;
      for(let i=0;i<MAX_FLASH;i++){
        const f=flashes[i];
        if(f.life<=0){
          flashIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX);
          continue;
        }
        f.life-=dt;
        if(f.life<=0){
          flashIM.setMatrixAt(i, HIDDEN_INSTANCE_MATRIX);
          continue;
        }
        const t=Math.max(0,f.life);
        const scale=f.scale*(1.2 - (0.9*(0.08-t)/0.08));
        flashIM.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(f.x,f.y,f.z), q, new THREE.Vector3(scale,scale,scale)));
      }
      flashIM.instanceMatrix.needsUpdate=true;
    } catch (err) {}

    try {
      updateCamera();
      renderFrame();
    } catch (err) {}

    fpsS+=dt; fpsC++; if(fpsS>=0.5){ fps=Math.round(fpsC/fpsS); fpsS=0; fpsC=0; }
    
    // (debug log removed)

    requestAnimationFrame(tick);
  })(); // Close tick function IIFE

