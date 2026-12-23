(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;
  const GROUND_Y = H - 56;
  const GRAVITY = 1280;

  // DOM refs
  const scoreVal = document.getElementById("scoreVal");
  const bestVal = document.getElementById("bestVal");
  const waveVal = document.getElementById("waveVal");
  const eggBar = document.getElementById("eggBar");
  const eggPct = document.getElementById("eggPct");
  const hatchBar = document.getElementById("hatchBar");
  const hatchPct = document.getElementById("hatchPct");
  const muteBtn = document.getElementById("muteBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const startOverlay = document.getElementById("startOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const victoryOverlay = document.getElementById("victoryOverlay");
  const victoryMsg = document.getElementById("victoryMsg");
  const victoryScore = document.getElementById("victoryScore");
  const victoryWave = document.getElementById("victoryWave");
  const victoryBest = document.getElementById("victoryBest");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const victoryRestartBtn = document.getElementById("victoryRestartBtn");
  const victoryMenuBtn = document.getElementById("victoryMenuBtn");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const instructionsPanel = document.getElementById("instructionsPanel");
  const levelBtns = Array.from(document.querySelectorAll(".level-btn"));
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const restartBtn = document.getElementById("restartBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const finalScore = document.getElementById("finalScore");
  const finalWave = document.getElementById("finalWave");
  const finalBest = document.getElementById("finalBest");

  const LEVELS = {
    1: { name: "Ember Nest", startWave: 1, spawnMul: 1.65, speedMul: 0.60, hatchRate: 3.2, hatchPerKill: 10, waveBase: 4, twinEggs: false, skyTop: "#140b1d", skyMid: "#2a132c", skyBot: "#4a1b1d" },
    2: { name: "Obsidian Ridge", startWave: 2, spawnMul: 1.0, speedMul: 1.05, hatchRate: 2.4, hatchPerKill: 7, waveBase: 5, twinEggs: false, skyTop: "#0e1024", skyMid: "#1e1b3a", skyBot: "#3b1c2e" },
    3: { name: "Inferno Core", startWave: 2, spawnMul: 0.92, speedMul: 1.10, hatchRate: 2.2, hatchPerKill: 6, waveBase: 5, twinEggs: true, skyTop: "#1f090d", skyMid: "#3d1216", skyBot: "#6b1f1a" }
  };
  let selectedLevel = 1;

  const HIGH_SCORE_KEY = "dragon_egg_high_score_v1";

  // Simple Web Audio SFX
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    tone(freqStart, freqEnd, duration, type = "sine", volume = 0.08) {
      if (this.muted) return;
      this.ensure();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    flap() { this.tone(220, 380, 0.09, "triangle", 0.05); }
    fire() { this.tone(520, 140, 0.14, "sawtooth", 0.06); }
    hit() { this.tone(300, 90, 0.1, "square", 0.05); }
    eggHit() { this.tone(180, 60, 0.22, "sawtooth", 0.1); }
    pickup() { this.tone(660, 990, 0.14, "triangle", 0.07); }
    waveClear() {
      this.tone(440, 554, 0.12, "triangle", 0.07);
      setTimeout(() => this.tone(554, 659, 0.14, "triangle", 0.07), 90);
      setTimeout(() => this.tone(659, 880, 0.22, "triangle", 0.08), 180);
    }
    gameOver() {
      this.tone(280, 160, 0.22, "sawtooth", 0.09);
      setTimeout(() => this.tone(160, 65, 0.42, "sawtooth", 0.1), 190);
    }
  }

  const sfx = new SoundFX();

  // Platforms (single-screen arena)
  const platforms = [
    { x: 110, y: 382, w: 185, h: 18 },
    { x: W - 295, y: 382, w: 185, h: 18 },
    { x: 240, y: 270, w: 165, h: 18 },
    { x: W - 405, y: 270, w: 165, h: 18 }
  ];

  // Background stars
  const stars = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 197 + 43) % W,
    y: (i * 89 + 21) % 240,
    r: (i % 3) * 0.65 + 0.7,
    phase: i * 0.8
  }));

  // Ambient rising volcanic embers for lively atmosphere
  const embers = Array.from({ length: 18 }, (_, i) => ({
    x: (i * 57 + 23) % W,
    y: (i * 41) % GROUND_Y,
    speed: 18 + (i % 5) * 9,
    r: 1.2 + (i % 3) * 0.7,
    drift: i * 1.1
  }));

  // Input state
  const keys = new Set();
  const mouse = { x: W / 2 + 120, y: GROUND_Y - 40, down: false };

  // Game state
  let mode = "start"; // "start" | "playing" | "paused" | "gameover"
  let score = 0;
  let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
  let wave = 1;
  let waveKills = 0;
  let waveTarget = 6;
  let spawnTimer = 0;
  let meteorTimer = 3.2;
  let waveBannerTimer = 0;
  let screenShake = 0;
  let time = 0;

  let egg;
  let eggs;
  let player;
  let enemies;
  let fireballs;
  let hazards;
  let pickups;
  let particles;
  let popups;

  function resetState() {
    const cfg = LEVELS[selectedLevel] || LEVELS[1];
    score = 0;
    wave = cfg.startWave;
    waveKills = 0;
    waveTarget = cfg.waveBase + (wave - 1);
    spawnTimer = 0.8 * cfg.spawnMul;
    meteorTimer = selectedLevel === 1 ? 7.5 : selectedLevel === 2 ? 4.2 : 2.8;
    waveBannerTimer = 1.6;
    screenShake = 0;

    egg = {
      x: W / 2,
      y: GROUND_Y - 28,
      r: 26,
      hp: 100,
      maxHp: 100,
      hatch: 0,
      hatchedCount: 0,
      hitFlash: 0,
      wobble: 0
    };

    if (cfg.twinEggs) {
      eggs = [
        { x: W * 0.28, y: GROUND_Y - 28, r: 24, hp: 100, maxHp: 100, hatch: 0, hatchedCount: 0, hitFlash: 0, wobble: 0 },
        { x: W * 0.72, y: GROUND_Y - 28, r: 24, hp: 100, maxHp: 100, hatch: 0, hatchedCount: 0, hitFlash: 0, wobble: 0 }
      ];
      egg = eggs[0];
    } else {
      eggs = [egg];
    }

    player = {
      x: W / 2 - 90,
      y: GROUND_Y - 24,
      vx: 0,
      vy: 0,
      r: 20,
      facing: 1,
      grounded: false,
      flapsLeft: 2,
      fireCooldown: 0,
      shieldTimer: 0,
      pulseCooldown: 0,
      pulseVisual: 0,
      fanCooldown: 0,
      wingPhase: 0
    };

    enemies = [];
    fireballs = [];
    hazards = [];
    pickups = [];
    particles = [];
    popups = [];
    keys.clear();
    mouse.down = false;
    updateHUD();
  }

  function getNearestEgg(x, y) {
    let best = eggs[0];
    let bestD = Infinity;
    for (const target of eggs) {
      const d = Math.hypot(target.x - x, target.y - y);
      if (d < bestD) {
        bestD = d;
        best = target;
      }
    }
    return best;
  }

  function updateHUD() {
    scoreVal.textContent = String(score);
    bestVal.textContent = String(highScore);
    waveVal.textContent = String(wave);
    const totalHp = eggs.reduce((sum, item) => sum + item.hp, 0);
    const totalMax = eggs.reduce((sum, item) => sum + item.maxHp, 0) || 1;
    const pct = Math.max(0, Math.min(100, (totalHp / totalMax) * 100));
    eggBar.style.width = `${pct}%`;
    eggPct.textContent = `${Math.round(pct)}%`;
    if (pct < 35) {
      eggBar.style.background = "linear-gradient(90deg, #ff2e4c, #ff6b4a)";
    } else if (pct < 65) {
      eggBar.style.background = "linear-gradient(90deg, #ff6b35, #ffb703)";
    } else {
      eggBar.style.background = "linear-gradient(90deg, #ff8c32, #ffd166)";
    }
    const avgHatch = eggs.reduce((sum, item) => sum + item.hatch, 0) / (eggs.length || 1);
    const hPct = Math.max(0, Math.min(100, avgHatch));
    hatchBar.style.width = `${hPct}%`;
    hatchPct.textContent = `${Math.floor(hPct)}%`;
  }

  function addPopup(x, y, text, color = "#ffd166") {
    popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  function spawnParticles(x, y, count, color, speed = 150, life = 0.5) {
    if (particles.length > 160) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.75);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 40,
        r: 2 + Math.random() * 3.5,
        color,
        life: life * (0.65 + Math.random() * 0.5),
        maxLife: life
      });
    }
  }

  function spawnEnemy() {
    const cfg = LEVELS[selectedLevel] || LEVELS[1];
    const roll = Math.random();
    const fromLeft = Math.random() < 0.5;
    const side = fromLeft ? -1 : 1;

    // Gentle gradual introduction on Level 1 (Ember Nest)
    let type = "goblin";
    if (selectedLevel === 1 && wave === 1) {
      type = "goblin";
    } else if (selectedLevel === 1 && wave === 2) {
      type = roll < 0.62 ? "goblin" : "bat";
    } else {
      type = roll < 0.48 ? "goblin" : roll < 0.8 ? "bat" : "imp";
    }

    if (type === "goblin") {
      // Goblin walker
      enemies.push({
        type: "goblin",
        x: fromLeft ? -24 : W + 24,
        y: GROUND_Y - 18,
        vx: 0,
        vy: 0,
        r: 17,
        hp: 1 + Math.floor((wave - 1) / 3),
        speed: (62 + wave * 6 + Math.random() * 14) * cfg.speedMul,
        damage: selectedLevel === 1 ? 10 : 14,
        score: 100,
        hitFlash: 0,
        phase: Math.random() * 6
      });
    } else if (type === "bat") {
      // Shadow Bat swooper
      enemies.push({
        type: "bat",
        x: fromLeft ? -24 : W + 24,
        y: 90 + Math.random() * 170,
        vx: 0,
        vy: 0,
        r: 15,
        hp: 1,
        speed: (78 + wave * 7 + Math.random() * 18) * cfg.speedMul,
        damage: selectedLevel === 1 ? 8 : 10,
        score: 140,
        hitFlash: 0,
        phase: Math.random() * 6
      });
    } else {
      // Fire Imp hopper
      enemies.push({
        type: "imp",
        x: fromLeft ? -24 : W + 24,
        y: 230 + Math.random() * 120,
        vx: -side * (55 + wave * 4) * cfg.speedMul,
        vy: 0,
        r: 18,
        hp: 2 + Math.floor((wave - 1) / 4),
        speed: (54 + wave * 5) * cfg.speedMul,
        damage: selectedLevel === 1 ? 12 : 18,
        score: 200,
        hitFlash: 0,
        hopTimer: 0.7 + Math.random() * 0.7,
        phase: Math.random() * 6
      });
    }
  }

  function triggerRepelPulse() {
    if (player.pulseCooldown > 0) return;
    player.pulseCooldown = 4.0;
    player.pulseVisual = 0.45;
    screenShake = Math.max(screenShake, 6);
    sfx.waveClear();

    const radius = selectedLevel === 3 ? 130 : 145;
    spawnParticles(player.x, player.y, 20, "#72efdd", 210, 0.45);
    addPopup(player.x, player.y - 26, "PULSE!", "#72efdd");

    for (const e of enemies) {
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius + e.r) {
        e.x += (dx / d) * 115;
        e.y = Math.min(GROUND_Y - e.r, e.y + (dy / d) * 40 - 18);
        e.hitFlash = 0.16;
      }
    }

    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      if (Math.hypot(h.x - player.x, h.y - player.y) < radius + h.r) {
        spawnParticles(h.x, h.y, 8, "#ffd166", 120, 0.3);
        hazards.splice(i, 1);
      }
    }
  }

  function shootFlameFan(targetX, targetY) {
    if (player.fanCooldown > 0) return;
    player.fanCooldown = 2.2;
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const baseAngle = Math.atan2(dy, dx);
    player.facing = Math.cos(baseAngle) >= 0 ? 1 : -1;
    const speed = 540;
    for (const offset of [-0.22, 0, 0.22]) {
      const a = baseAngle + offset;
      fireballs.push({
        x: player.x + Math.cos(a) * 18,
        y: player.y + Math.sin(a) * 18 - 2,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        r: 9,
        life: 0.95,
        damage: 1
      });
    }
    spawnParticles(player.x, player.y, 10, "#ffd166", 130, 0.3);
    addPopup(player.x, player.y - 24, "TRIPLE FLAME!", "#ffd166");
    sfx.fire();
  }

  function shootFire(targetX, targetY) {
    if (player.fireCooldown > 0) return;
    const rapid = player.shieldTimer > 0;
    player.fireCooldown = rapid ? 0.14 : 0.24;

    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    player.facing = ux >= 0 ? 1 : -1;

    const speed = 560;
    fireballs.push({
      x: player.x + ux * 18,
      y: player.y + uy * 18 - 2,
      vx: ux * speed,
      vy: uy * speed,
      r: rapid ? 10 : 8,
      life: 1.05,
      damage: 1
    });

    spawnParticles(player.x + ux * 20, player.y + uy * 16, 5, "#ffb703", 90, 0.25);
    sfx.fire();
  }

  function setMode(next) {
    mode = next;
    startOverlay.classList.toggle("visible", mode === "start");
    pauseOverlay.classList.toggle("visible", mode === "paused");
    victoryOverlay.classList.toggle("visible", mode === "victory");
    gameOverOverlay.classList.toggle("visible", mode === "gameover");
  }

  function triggerVictory() {
    if (score > highScore) {
      highScore = score;
      localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
    }
    victoryScore.textContent = String(score);
    victoryWave.textContent = String(wave);
    victoryBest.textContent = String(highScore);
    if (selectedLevel < 3) {
      const nextCfg = LEVELS[selectedLevel + 1];
      victoryMsg.textContent = `The Dragon Egg hatched safely! Next up: ${nextCfg.name}.`;
      nextLevelBtn.textContent = "NEXT LEVEL";
    } else {
      victoryMsg.textContent = "Both Twin Eggs hatched! You conquered the Inferno Core!";
      nextLevelBtn.textContent = "CONTINUE";
    }
    updateHUD();
    sfx.waveClear();
    setMode("victory");
  }

  function startGame() {
    sfx.ensure();
    resetState();
    setMode("playing");
  }

  function togglePause() {
    if (mode === "playing") setMode("paused");
    else if (mode === "paused") setMode("playing");
  }

  function triggerGameOver() {
    if (score > highScore) {
      highScore = score;
      localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
    }
    finalScore.textContent = String(score);
    finalWave.textContent = String(wave);
    finalBest.textContent = String(highScore);
    updateHUD();
    spawnParticles(egg.x, egg.y, 40, "#ff9f1c", 240, 0.9);
    spawnParticles(egg.x, egg.y, 24, "#fff2b2", 180, 0.7);
    screenShake = 16;
    sfx.gameOver();
    setMode("gameover");
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      e.preventDefault();
    }

    if (code === "KeyM") {
      sfx.muted = !sfx.muted;
      muteBtn.textContent = sfx.muted ? "🔇" : "🔊";
      return;
    }

    if (code === "KeyP" && (mode === "playing" || mode === "paused")) {
      togglePause();
      return;
    }

    if (code === "KeyR" && mode === "gameover") {
      startGame();
      return;
    }

    if ((code === "Space" || code === "KeyW" || code === "ArrowUp") && mode === "playing" && !keys.has(code)) {
      if (player.grounded || player.flapsLeft > 0) {
        player.vy = player.grounded ? -510 : -440;
        if (!player.grounded) player.flapsLeft -= 1;
        player.grounded = false;
        spawnParticles(player.x, player.y + 14, 5, "#ff8c32", 80, 0.25);
        sfx.flap();
      }
    }

    if ((code === "KeyF" || code === "KeyJ") && mode === "playing") {
      shootFire(player.x + player.facing * 200, player.y);
    }

    if ((code === "KeyE" || code === "ShiftLeft" || code === "ShiftRight") && mode === "playing") {
      triggerRepelPulse();
    }

    if (code === "KeyQ" && mode === "playing") {
      shootFlameFan(mouse.x, mouse.y);
    }

    keys.add(code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  function updateMousePos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((clientX - rect.left) / rect.width) * W;
    mouse.y = ((clientY - rect.top) / rect.height) * H;
  }

  canvas.addEventListener("mousemove", (e) => updateMousePos(e.clientX, e.clientY));
  canvas.addEventListener("mousedown", (e) => {
    updateMousePos(e.clientX, e.clientY);
    mouse.down = true;
    if (mode === "playing") shootFire(mouse.x, mouse.y);
  });
  window.addEventListener("mouseup", () => { mouse.down = false; });

  startBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  nextLevelBtn.addEventListener("click", () => {
    if (selectedLevel < 3) {
      selectedLevel += 1;
      for (const b of levelBtns) b.classList.toggle("active", Number(b.dataset.level) === selectedLevel);
      startGame();
    } else {
      setMode("playing");
    }
  });
  victoryRestartBtn.addEventListener("click", startGame);
  victoryMenuBtn.addEventListener("click", () => {
    resetState();
    setMode("start");
  });
  pauseMenuBtn.addEventListener("click", () => {
    resetState();
    setMode("start");
  });
  gameOverMenuBtn.addEventListener("click", () => {
    resetState();
    setMode("start");
  });
  instructionsBtn.addEventListener("click", () => {
    const isHidden = instructionsPanel.hasAttribute("hidden");
    if (isHidden) {
      instructionsPanel.removeAttribute("hidden");
      instructionsBtn.setAttribute("aria-expanded", "true");
      instructionsBtn.textContent = "HIDE GUIDE";
    } else {
      instructionsPanel.setAttribute("hidden", "");
      instructionsBtn.setAttribute("aria-expanded", "false");
      instructionsBtn.textContent = "INSTRUCTIONS";
    }
  });
  for (const btn of levelBtns) {
    btn.addEventListener("click", () => {
      selectedLevel = Number(btn.dataset.level) || 1;
      for (const b of levelBtns) b.classList.toggle("active", b === btn);
      resetState();
    });
  }
  muteBtn.addEventListener("click", () => {
    sfx.muted = !sfx.muted;
    muteBtn.textContent = sfx.muted ? "🔇" : "🔊";
  });

  // Update loop
  function update(dt) {
    time += dt;
    if (mode !== "playing") return;

    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 36);
    if (waveBannerTimer > 0) waveBannerTimer -= dt;
    // Update all protected eggs
    const cfgEgg = LEVELS[selectedLevel] || LEVELS[1];
    for (const target of eggs) {
      if (target.hitFlash > 0) target.hitFlash -= dt;
      if (target.wobble > 0) target.wobble = Math.max(0, target.wobble - dt * 4);

      target.hatch += dt * cfgEgg.hatchRate;
      if (target.hatch >= 100) {
        target.hatch = 0;
        target.hatchedCount += 1;
        target.hp = Math.min(target.maxHp, target.hp + 25);
        target.wobble = 1.2;
        score += 500;
        if (score > highScore) {
          highScore = score;
          localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
        }
        spawnParticles(target.x, target.y, 32, "#ffd166", 220, 0.75);
        spawnParticles(target.x, target.y, 18, "#72efdd", 180, 0.65);
        addPopup(target.x, target.y - 56, "HATCHED! +500", "#ffd166");
        triggerVictory();
        return;
      }
    }
    // Keep HUD bars (especially HATCH %) smoothly updated every frame
    updateHUD();

    // Player movement
    const left = keys.has("KeyA") || keys.has("ArrowLeft");
    const right = keys.has("KeyD") || keys.has("ArrowRight");
    const accel = 2200;
    const maxSpeed = 330;

    if (left) {
      player.vx -= accel * dt;
      player.facing = -1;
    } else if (right) {
      player.vx += accel * dt;
      player.facing = 1;
    } else {
      player.vx *= Math.pow(0.001, dt);
    }
    player.vx = Math.max(-maxSpeed, Math.min(maxSpeed, player.vx));

    const prevBottom = player.y + player.r;
    player.vy += GRAVITY * dt;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep inside screen
    if (player.x < player.r + 6) { player.x = player.r + 6; player.vx = 0; }
    if (player.x > W - player.r - 6) { player.x = W - player.r - 6; player.vx = 0; }
    if (player.y < player.r + 6) { player.y = player.r + 6; player.vy = Math.max(0, player.vy); }

    player.grounded = false;
    // Platform collisions (one-way from above)
    if (player.vy >= 0) {
      for (const p of platforms) {
        if (
          player.x > p.x - 10 &&
          player.x < p.x + p.w + 10 &&
          prevBottom <= p.y + 8 &&
          player.y + player.r >= p.y
        ) {
          player.y = p.y - player.r;
          player.vy = 0;
          player.grounded = true;
          player.flapsLeft = 2;
        }
      }
    }

    // Ground collision
    if (player.y + player.r >= GROUND_Y) {
      player.y = GROUND_Y - player.r;
      player.vy = 0;
      player.grounded = true;
      player.flapsLeft = 2;
    }

    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    player.shieldTimer = Math.max(0, player.shieldTimer - dt);
    player.pulseCooldown = Math.max(0, player.pulseCooldown - dt);
    player.pulseVisual = Math.max(0, player.pulseVisual - dt);
    player.fanCooldown = Math.max(0, player.fanCooldown - dt);
    player.wingPhase += dt * (player.grounded ? 6 : 16);

    if (mouse.down) shootFire(mouse.x, mouse.y);

    // Occasional falling parabolic arc meteors (staggered pairs on Level 3 twin eggs)
    meteorTimer -= dt;
    if (meteorTimer <= 0 && (selectedLevel >= 2 || wave >= 3)) {
      if (selectedLevel === 3 && eggs.length === 2 && Math.random() < 0.55) {
        eggs.forEach((targetEgg, idx) => {
          const startX = targetEgg.x + (Math.random() - 0.5) * 180;
          const flightTime = 1.7 + idx * 0.65;
          hazards.push({
            pattern: "arc",
            x: Math.max(40, Math.min(W - 40, startX)),
            y: -16 - idx * 42,
            vx: (targetEgg.x - startX) / flightTime,
            vy: 30,
            ay: 240,
            r: 10,
            life: 6,
            phase: 0
          });
        });
      } else {
        const targetEgg = eggs[Math.floor(Math.random() * eggs.length)];
        const startX = 80 + Math.random() * (W - 160);
        const flightTime = 1.9;
        hazards.push({
          pattern: "arc",
          x: startX,
          y: -16,
          vx: (targetEgg.x - startX) / flightTime,
          vy: 30,
          ay: 240,
          r: 10,
          life: 5,
          phase: 0
        });
      }
      meteorTimer = Math.max(1.8, (selectedLevel === 1 ? 6.5 : selectedLevel === 2 ? 4.2 : 2.9) - wave * 0.12);
    }

    // Update incoming hazard orbs (straight, sine wave, parabolic arc)
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.phase = (h.phase || 0) + dt * 8;
      if (h.pattern === "wave") {
        const speed = Math.hypot(h.vx, h.vy) || 1;
        const nx = -h.vy / speed;
        const ny = h.vx / speed;
        h.x += (h.vx + nx * Math.sin(h.phase) * 95) * dt;
        h.y += (h.vy + ny * Math.sin(h.phase) * 95) * dt;
      } else if (h.pattern === "arc") {
        h.vy += (h.ay || 240) * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
      } else {
        h.x += h.vx * dt;
        h.y += h.vy * dt;
      }
      h.life -= dt;

      // Fireball vs Hazard collision (shoot down incoming hazards!)
      let shotDown = false;
      for (let j = fireballs.length - 1; j >= 0; j--) {
        const f = fireballs[j];
        if (Math.hypot(f.x - h.x, f.y - h.y) < f.r + h.r) {
          fireballs.splice(j, 1);
          shotDown = true;
          score += 40;
          if (score > highScore) {
            highScore = score;
            localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
          }
          spawnParticles(h.x, h.y, 10, "#ffd166", 140, 0.35);
          addPopup(h.x, h.y - 10, "+40", "#ffd166");
          sfx.hit();
          updateHUD();
          break;
        }
      }
      if (shotDown) {
        hazards.splice(i, 1);
        continue;
      }

      // Player intercepts/blocks hazard orb!
      if (Math.hypot(h.x - player.x, h.y - player.y) < h.r + player.r + 4) {
        score += 75;
        player.pulseCooldown = Math.max(0, player.pulseCooldown - 0.6);
        if (score > highScore) {
          highScore = score;
          localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
        }
        spawnParticles(h.x, h.y, 12, "#72efdd", 140, 0.35);
        addPopup(h.x, h.y - 12, "BLOCK +75!", "#72efdd");
        sfx.hit();
        updateHUD();
        hazards.splice(i, 1);
        continue;
      }

      // Egg hit by hazard orb
      let eggHit = null;
      for (const target of eggs) {
        if (Math.hypot(h.x - target.x, h.y - target.y) < h.r + target.r) {
          eggHit = target;
          break;
        }
      }
      if (eggHit) {
        if (player.shieldTimer <= 0) {
          eggHit.hp -= 10;
          eggHit.hitFlash = 0.22;
          eggHit.wobble = 0.85;
          screenShake = 7;
          spawnParticles(eggHit.x, eggHit.y, 10, "#ff4d5a", 150, 0.4);
          addPopup(eggHit.x, eggHit.y - 40, "-10", "#ff4d5a");
          sfx.eggHit();
        }
        hazards.splice(i, 1);
        updateHUD();
        if (eggHit.hp <= 0) {
          eggHit.hp = 0;
          egg = eggHit;
          updateHUD();
          triggerGameOver();
          return;
        }
        continue;
      }

      if (h.life <= 0 || h.y > GROUND_Y + 6 || h.x < -30 || h.x > W + 30) {
        hazards.splice(i, 1);
      }
    }

    // Spawn enemies (scaled by level spawnMul)
    spawnTimer -= dt;
    const cfgSpawn = LEVELS[selectedLevel] || LEVELS[1];
    const maxEnemies = selectedLevel === 1 && wave === 1 ? 3 : 4 + wave * 2;
    if (spawnTimer <= 0 && enemies.length < maxEnemies) {
      spawnEnemy();
      spawnTimer = Math.max(0.42, (1.55 - wave * 0.11) * cfgSpawn.spawnMul);
    }

    // Update fireballs
    for (let i = fireballs.length - 1; i >= 0; i--) {
      const f = fireballs[i];
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.life -= dt;
      if (Math.random() < 0.55) {
        particles.push({
          x: f.x,
          y: f.y,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          r: 2 + Math.random() * 2,
          color: "#ff9f1c",
          life: 0.18,
          maxLife: 0.18
        });
      }
      if (f.life <= 0 || f.x < -30 || f.x > W + 30 || f.y < -30 || f.y > GROUND_Y + 6) {
        fireballs.splice(i, 1);
      }
    }

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.phase += dt * 7;
      if (e.hitFlash > 0) e.hitFlash -= dt;

      const targetEgg = getNearestEgg(e.x, e.y);
      const dx = targetEgg.x - e.x;
      const dy = targetEgg.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (e.type === "goblin") {
        e.vx = Math.sign(dx) * e.speed;
        e.x += e.vx * dt;
        e.y = GROUND_Y - e.r - Math.abs(Math.sin(e.phase)) * 6;
      } else if (e.type === "bat") {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt + Math.sin(e.phase * 1.4) * 38 * dt;
      } else {
        e.vx = Math.sign(dx) * e.speed;
        e.vy += GRAVITY * 0.72 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.hopTimer -= dt;
        if (e.y + e.r >= GROUND_Y) {
          e.y = GROUND_Y - e.r;
          e.vy = e.hopTimer <= 0 ? -340 : 0;
          if (e.hopTimer <= 0) {
            e.hopTimer = 0.8 + Math.random() * 0.6;
            // Occasionally lob a glowing hazard orb (straight or sine-wave) toward the nearest egg
            if (Math.random() < 0.48 && Math.abs(e.x - targetEgg.x) > 130) {
              const hdx = targetEgg.x - e.x;
              const hdy = targetEgg.y - e.y;
              const hlen = Math.hypot(hdx, hdy) || 1;
              const pattern = Math.random() < 0.45 ? "wave" : "straight";
              hazards.push({
                pattern,
                x: e.x,
                y: e.y - 8,
                vx: (hdx / hlen) * 190,
                vy: (hdy / hlen) * 190,
                r: 8,
                life: 4.5,
                phase: Math.random() * 6
              });
            }
          }
        }
      }

      // Guardian body-block knockback protects the egg
      const pdx = e.x - player.x;
      const pdy = e.y - player.y;
      const pd = Math.hypot(pdx, pdy) || 1;
      if (pd < e.r + player.r && e.hitFlash <= 0) {
        e.x += (pdx / pd) * 48;
        e.y = Math.min(GROUND_Y - e.r, e.y - 12);
        e.hitFlash = 0.14;
        spawnParticles(e.x, e.y, 6, "#ffd166", 110, 0.25);
        sfx.hit();
      }

      // Check fireball hits
      let killed = false;
      for (let j = fireballs.length - 1; j >= 0; j--) {
        const f = fireballs[j];
        if (Math.hypot(f.x - e.x, f.y - e.y) < f.r + e.r) {
          fireballs.splice(j, 1);
          e.hp -= f.damage;
          e.hitFlash = 0.12;
          // Crisp knockback away from fireball impact
          e.x += Math.sign(f.vx || 1) * 18;
          e.y = Math.min(GROUND_Y - e.r, e.y - 6);
          spawnParticles(e.x, e.y, 7, "#ff8c32", 140, 0.35);
          sfx.hit();

          if (e.hp <= 0) {
            killed = true;
            score += e.score;
            if (score > highScore) {
              highScore = score;
              localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
            }
            addPopup(e.x, e.y - 12, `+${e.score}`);
            const cfgKill = LEVELS[selectedLevel] || LEVELS[1];
            for (const target of eggs) {
              target.hatch = Math.min(100, target.hatch + cfgKill.hatchPerKill);
            }
            spawnParticles(e.x, e.y, 16, e.type === "bat" ? "#c77dff" : "#ff6b35", 190, 0.5);

            // Chance to drop pickup
            if (Math.random() < 0.22) {
              pickups.push({
                type: Math.random() < 0.65 ? "ember" : "crystal",
                x: e.x,
                y: e.y - 8,
                vy: -150,
                r: 11,
                life: 8
              });
            }

            waveKills += 1;
            if (waveKills >= waveTarget) {
              wave += 1;
              waveKills = 0;
              waveTarget = cfgKill.waveBase + wave;
              waveBannerTimer = 2.1;
              for (const target of eggs) {
                target.hp = Math.min(target.maxHp, target.hp + 10);
              }
              if (selectedLevel === 1 && wave === 2) {
                addPopup(egg.x, egg.y - 54, "NEW: BATS! FLAP WITH SPACE", "#72efdd");
              } else if (selectedLevel === 1 && wave === 3) {
                addPopup(egg.x, egg.y - 54, "NEW: IMPS! PRESS E/SHIFT TO PULSE", "#72efdd");
              } else {
                addPopup(egg.x, egg.y - 54, `WAVE ${wave}!`, "#72efdd");
              }
              sfx.waveClear();
            }
            updateHUD();
            break;
          }
        }
      }

      if (killed) {
        enemies.splice(i, 1);
        continue;
      }

      // Check egg hit
      if (Math.hypot(targetEgg.x - e.x, targetEgg.y - e.y) < targetEgg.r + e.r - 4) {
        if (player.shieldTimer <= 0) {
          targetEgg.hp -= e.damage;
          targetEgg.hitFlash = 0.25;
          targetEgg.wobble = 1;
          screenShake = 9;
          spawnParticles(targetEgg.x, targetEgg.y, 14, "#ff4d5a", 180, 0.45);
          addPopup(targetEgg.x, targetEgg.y - 40, `-${e.damage}`, "#ff4d5a");
          sfx.eggHit();
        } else {
          spawnParticles(e.x, e.y, 10, "#72efdd", 140, 0.35);
          sfx.hit();
        }
        enemies.splice(i, 1);
        updateHUD();
        if (targetEgg.hp <= 0) {
          targetEgg.hp = 0;
          egg = targetEgg;
          updateHUD();
          triggerGameOver();
          return;
        }
      }
    }

    // Update pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.life -= dt;
      p.vy += GRAVITY * 0.55 * dt;
      p.y += p.vy * dt;
      if (p.y + p.r >= GROUND_Y) {
        p.y = GROUND_Y - p.r;
        p.vy = 0;
      }
      if (Math.hypot(player.x - p.x, player.y - p.y) < player.r + p.r + 6) {
        if (p.type === "ember") {
          for (const target of eggs) {
            target.hp = Math.min(target.maxHp, target.hp + 15);
          }
          score += 50;
          addPopup(p.x, p.y - 10, "+15 EGG", "#ffd166");
        } else {
          player.shieldTimer = 5.5;
          addPopup(p.x, p.y - 10, "SUN SHIELD!", "#72efdd");
        }
        spawnParticles(p.x, p.y, 12, p.type === "ember" ? "#ffd166" : "#72efdd", 140, 0.4);
        sfx.pickup();
        pickups.splice(i, 1);
        updateHUD();
      } else if (p.life <= 0) {
        pickups.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Update popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 42 * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }
  }

  // Rendering
  function drawBackground() {
    const cfg = LEVELS[selectedLevel] || LEVELS[1];
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, cfg.skyTop);
    sky.addColorStop(0.55, cfg.skyMid);
    sky.addColorStop(1, cfg.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Stars
    for (const s of stars) {
      const alpha = 0.35 + Math.sin(time * 2 + s.phase) * 0.25;
      ctx.fillStyle = `rgba(255, 240, 210, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant volcanic ridges
    ctx.fillStyle = "#220f24";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(130, 310);
    ctx.lineTo(270, 405);
    ctx.lineTo(440, 285);
    ctx.lineTo(540, 285);
    ctx.lineTo(690, 405);
    ctx.lineTo(820, 300);
    ctx.lineTo(W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Ambient rising volcanic embers
    for (const em of embers) {
      const ey = (em.y - time * em.speed) % GROUND_Y;
      const y = ey < 0 ? ey + GROUND_Y : ey;
      const x = em.x + Math.sin(time * 1.6 + em.drift) * 14;
      const a = 0.25 + (y / GROUND_Y) * 0.35;
      ctx.fillStyle = `rgba(255, 170, 75, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, em.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle magma glow behind egg
    const glow = ctx.createRadialGradient(W / 2, GROUND_Y - 24, 18, W / 2, GROUND_Y - 24, 190);
    glow.addColorStop(0, "rgba(255, 145, 50, 0.28)");
    glow.addColorStop(1, "rgba(255, 145, 50, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, GROUND_Y - 220, W, 240);

    // Ground stone
    ctx.fillStyle = "#2c1a24";
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = "#ff6d2e";
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, GROUND_Y, W, 3);
    ctx.globalAlpha = 1;

    // Lava cracks along bottom
    ctx.fillStyle = "#ff5a1f";
    ctx.fillRect(0, H - 10, W, 10);
    ctx.fillStyle = "#ffb703";
    for (let x = 20; x < W; x += 90) {
      const w = 36 + Math.sin(time * 2 + x) * 10;
      ctx.fillRect(x, H - 8, w, 4);
    }

    // Platforms (crisp edges & underside shadow)
    for (const p of platforms) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.roundRect(p.x + 2, p.y + 6, p.w, p.h, 8);
      ctx.fill();

      ctx.fillStyle = "#3c2331";
      ctx.strokeStyle = "rgba(255, 190, 120, 0.3)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 200, 120, 0.45)";
      ctx.fillRect(p.x + 10, p.y + 1, p.w - 20, 3);
    }
  }

  function drawEgg(target = egg) {
    // Nest
    ctx.fillStyle = "#4d2c1f";
    ctx.beginPath();
    ctx.ellipse(target.x, GROUND_Y - 4, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7a492e";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.save();
    ctx.translate(target.x, target.y);
    const rot = Math.sin(time * 28) * target.wobble * 0.16;
    ctx.rotate(rot);

    // Pulse aura
    const pulse = 1 + Math.sin(time * 4) * 0.05;
    const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, 44 * pulse);
    aura.addColorStop(0, "rgba(255, 200, 90, 0.45)");
    aura.addColorStop(1, "rgba(255, 120, 40, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Shield ring if active
    if (player.shieldTimer > 0) {
      ctx.strokeStyle = "rgba(114, 239, 221, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Circular hatching progress ring around the central egg
    const hatchRatio = Math.max(0, Math.min(1, target.hatch / 100));
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 39, -Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();

    ctx.strokeStyle = hatchRatio > 0.75 ? "#ffd166" : "#72efdd";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 39, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hatchRatio);
    ctx.stroke();

    // Egg shell
    const grad = ctx.createRadialGradient(-8, -12, 4, 0, 2, 32);
    if (target.hitFlash > 0) {
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(1, "#ff4d5a");
    } else {
      grad.addColorStop(0, "#fff5c2");
      grad.addColorStop(0.55, "#ff9933");
      grad.addColorStop(1, "#a8242e");
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.bezierCurveTo(22, -26, 26, 12, 16, 24);
    ctx.quadraticCurveTo(0, 32, -16, 24);
    ctx.bezierCurveTo(-26, 12, -22, -26, 0, -30);
    ctx.fill();

    // Cracks based on HP
    const hpRatioShell = target.hp / target.maxHp;
    if (hpRatioShell < 0.75) {
      ctx.strokeStyle = "#3a0e16";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(1, -2);
      ctx.lineTo(-4, 7);
      ctx.stroke();
    }
    if (hpRatioShell < 0.4) {
      ctx.beginPath();
      ctx.moveTo(8, -12);
      ctx.lineTo(3, 0);
      ctx.lineTo(11, 10);
      ctx.stroke();
    }

    ctx.restore();

    // Diegetic Egg HP & Hatch % readout directly beneath the nest
    const barW = 92;
    const bx = target.x - barW / 2;
    const by = GROUND_Y + 12;
    const hpRatio = Math.max(0, Math.min(1, target.hp / target.maxHp));

    ctx.fillStyle = "rgba(15, 8, 18, 0.75)";
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 3, barW + 8, 12, 6);
    ctx.fill();

    ctx.fillStyle = hpRatio < 0.35 ? "#ff4d5a" : hpRatio < 0.65 ? "#ffb703" : "#ff8c32";
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(0, barW * hpRatio), 6, 3);
    ctx.fill();

    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#f8efe6";
    ctx.textAlign = "center";
    ctx.fillText(`HP ${Math.ceil(target.hp)}  •  HATCH ${Math.floor(target.hatch)}%`, target.x, by + 21);
  }

  function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.scale(player.facing, 1);

    const wingY = Math.sin(player.wingPhase) * 9;

    // Wing
    ctx.fillStyle = "#c73e1d";
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(-22, -14 + wingY);
    ctx.lineTo(-14, 6 + wingY * 0.4);
    ctx.closePath();
    ctx.fill();

    // Tail
    ctx.strokeStyle = "#ff7b29";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.quadraticCurveTo(-24, 12, -28, 4);
    ctx.stroke();

    // Body
    ctx.fillStyle = player.shieldTimer > 0 ? "#48cae4" : "#ff6b35";
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.ellipse(4, 5, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Horn
    ctx.fillStyle = "#ffe8a3";
    ctx.beginPath();
    ctx.moveTo(-2, -15);
    ctx.lineTo(-8, -26);
    ctx.lineTo(4, -16);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#1b0d17";
    ctx.beginPath();
    ctx.arc(8, -5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(9, -6, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Diegetic Egg HP & Hatch % readout directly beneath the nest
    const barW = 92;
    const bx = egg.x - barW / 2;
    const by = GROUND_Y + 12;
    const hpRatio = Math.max(0, Math.min(1, egg.hp / egg.maxHp));

    ctx.fillStyle = "rgba(15, 8, 18, 0.75)";
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 3, barW + 8, 12, 6);
    ctx.fill();

    ctx.fillStyle = hpRatio < 0.35 ? "#ff4d5a" : hpRatio < 0.65 ? "#ffb703" : "#ff8c32";
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(0, barW * hpRatio), 6, 3);
    ctx.fill();

    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#f8efe6";
    ctx.textAlign = "center";
    ctx.fillText(`HP ${Math.ceil(egg.hp)}  •  HATCH ${Math.floor(egg.hatch)}%`, egg.x, by + 21);
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const squash = e.hitFlash > 0 ? 1.18 : 1 + Math.sin(e.phase * 1.8) * 0.05;
    ctx.scale(squash, 2 - squash);

    if (e.type === "goblin") {
      ctx.fillStyle = e.hitFlash > 0 ? "#fff" : "#5cb85c";
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2b1b17";
      ctx.fillRect(-10, -4, 20, 6);
      ctx.fillStyle = "#ff4d5a";
      ctx.beginPath();
      ctx.arc(-5, -2, 2.2, 0, Math.PI * 2);
      ctx.arc(5, -2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === "bat") {
      const flap = Math.sin(e.phase * 2) * 10;
      ctx.fillStyle = e.hitFlash > 0 ? "#fff" : "#7b2cbf";
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(-22, -10 + flap);
      ctx.lineTo(-10, 6);
      ctx.lineTo(0, 4);
      ctx.lineTo(10, 6);
      ctx.lineTo(22, -10 + flap);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(-4, -2, 2, 0, Math.PI * 2);
      ctx.arc(4, -2, 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = e.hitFlash > 0 ? "#fff" : "#e63946";
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.moveTo(-10, -12);
      ctx.lineTo(-14, -24);
      ctx.lineTo(-4, -14);
      ctx.moveTo(10, -12);
      ctx.lineTo(14, -24);
      ctx.lineTo(4, -14);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(-5, -3, 2.5, 0, Math.PI * 2);
      ctx.arc(5, -3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Diegetic Egg HP & Hatch % readout directly beneath the nest
    const barW = 92;
    const bx = egg.x - barW / 2;
    const by = GROUND_Y + 12;
    const hpRatio = Math.max(0, Math.min(1, egg.hp / egg.maxHp));

    ctx.fillStyle = "rgba(15, 8, 18, 0.75)";
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 3, barW + 8, 12, 6);
    ctx.fill();

    ctx.fillStyle = hpRatio < 0.35 ? "#ff4d5a" : hpRatio < 0.65 ? "#ffb703" : "#ff8c32";
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(0, barW * hpRatio), 6, 3);
    ctx.fill();

    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#f8efe6";
    ctx.textAlign = "center";
    ctx.fillText(`HP ${Math.ceil(egg.hp)}  •  HATCH ${Math.floor(egg.hatch)}%`, egg.x, by + 21);
  }

  function render() {
    ctx.save();
    if (screenShake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * screenShake,
        (Math.random() - 0.5) * screenShake
      );
    }

    drawBackground();
    for (const target of eggs) {
      drawEgg(target);
    }

    // Pickups
    for (const p of pickups) {
      const bob = Math.sin(time * 6 + p.x) * 3;
      const py = p.y + bob;
      const isEmber = p.type === "ember";
      const glowColor = isEmber ? "rgba(255, 209, 102, 0.35)" : "rgba(114, 239, 221, 0.35)";
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(p.x, py, p.r + 6 + Math.sin(time * 8) * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isEmber ? "#ffd166" : "#72efdd";
      ctx.strokeStyle = "#1b0d17";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, py, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Clear mini symbol inside pickup
      ctx.fillStyle = "#1b0d17";
      if (isEmber) {
        ctx.fillRect(p.x - 1.5, py - 5, 3, 10);
        ctx.fillRect(p.x - 5, py - 1.5, 10, 3);
      } else {
        ctx.beginPath();
        ctx.moveTo(p.x, py - 5.5);
        ctx.lineTo(p.x + 5.5, py);
        ctx.lineTo(p.x, py + 5.5);
        ctx.lineTo(p.x - 5.5, py);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Hazard orbs (distinct color per movement pattern)
    for (const h of hazards) {
      const isWave = h.pattern === "wave";
      const isArc = h.pattern === "arc";
      const auraColor = isArc ? "rgba(255, 140, 50, 0.4)" : isWave ? "rgba(199, 125, 255, 0.4)" : "rgba(255, 77, 90, 0.35)";
      const coreColor = isArc ? "#ff8c32" : isWave ? "#c77dff" : "#ff4d5a";
      ctx.fillStyle = auraColor;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r + 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = coreColor;
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Fireballs
    for (const f of fireballs) {
      const g = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.r * 1.4);
      g.addColorStop(0, "#fff8d6");
      g.addColorStop(0.55, "#ff9933");
      g.addColorStop(1, "rgba(255, 60, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const e of enemies) drawEnemy(e);

    // Player
    // Ground shadow
    const shadowScale = Math.max(0.35, 1 - (GROUND_Y - player.y) / 480);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(player.x, GROUND_Y + 2, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    drawPlayer();

    // Repel Pulse cooldown arc around player
    if (mode === "playing" && player.pulseCooldown > 0) {
      const readyPct = 1 - Math.min(1, player.pulseCooldown / 4.0);
      ctx.save();
      ctx.strokeStyle = "rgba(114, 239, 221, 0.5)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * readyPct);
      ctx.stroke();
      ctx.restore();
    }

    // Repel pulse expanding ring
    if (player.pulseVisual > 0) {
      const t = 1 - player.pulseVisual / 0.45;
      ctx.save();
      ctx.strokeStyle = `rgba(114, 239, 221, ${0.9 * (1 - t)})`;
      ctx.lineWidth = 4 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(player.x, player.y, 26 + t * 125, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle aim reticle while playing
    if (mode === "playing") {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 209, 102, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 209, 102, 0.7)";
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Minimal on-canvas wave progress bar & level badge
    if (mode === "playing") {
      const cfg = LEVELS[selectedLevel] || LEVELS[1];
      const barW = 180;
      const barH = 6;
      const bx = W / 2 - barW / 2;
      const by = 18;
      const pct = Math.max(0, Math.min(1, waveKills / waveTarget));

      ctx.fillStyle = "rgba(18, 10, 22, 0.65)";
      ctx.beginPath();
      ctx.roundRect(bx - 12, by - 12, barW + 24, 34, 10);
      ctx.fill();

      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#e8d7e4";
      ctx.textAlign = "center";
      ctx.fillText(`${cfg.name.toUpperCase()}  •  ${waveKills}/${waveTarget}`, W / 2, by - 2);

      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.beginPath();
      ctx.roundRect(bx, by + 4, barW, barH, 4);
      ctx.fill();

      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.roundRect(bx, by + 4, Math.max(4, barW * pct), barH, 4);
      ctx.fill();
    }

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating popups
    ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const pop of popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    // Wave banner
    if (waveBannerTimer > 0 && mode === "playing") {
      ctx.globalAlpha = Math.min(1, waveBannerTimer);
      ctx.font = "800 32px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#ffd166";
      ctx.textAlign = "center";
      ctx.fillText(`WAVE ${wave}`, W / 2, 118);
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Diegetic Egg HP & Hatch % readout directly beneath the nest
    const barW = 92;
    const bx = egg.x - barW / 2;
    const by = GROUND_Y + 12;
    const hpRatio = Math.max(0, Math.min(1, egg.hp / egg.maxHp));

    ctx.fillStyle = "rgba(15, 8, 18, 0.75)";
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 3, barW + 8, 12, 6);
    ctx.fill();

    ctx.fillStyle = hpRatio < 0.35 ? "#ff4d5a" : hpRatio < 0.65 ? "#ffb703" : "#ff8c32";
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(0, barW * hpRatio), 6, 3);
    ctx.fill();

    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#f8efe6";
    ctx.textAlign = "center";
    ctx.fillText(`HP ${Math.ceil(egg.hp)}  •  HATCH ${Math.floor(egg.hatch)}%`, egg.x, by + 21);
  }

  // Main loop
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  resetState();
  requestAnimationFrame(loop);
})();
