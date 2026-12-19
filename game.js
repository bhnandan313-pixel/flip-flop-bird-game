/* Flip Flop Bird — a cute one-button flappy bird game (Canvas) */
(function () {
  "use strict";

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var W = canvas.width;   // 420
  var H = canvas.height;  // 640
  var GROUND_H = 64;

  var hudScore = document.getElementById("hudScore");
  var hudBest = document.getElementById("hudBest");
  var hudMode = document.getElementById("hudMode");
  var modeSelect = document.getElementById("modeSelect");
  var modeDesc = document.getElementById("modeDesc");
  var modeBtns = document.querySelectorAll(".mode-btn");
  var overlayReady = document.getElementById("overlayReady");
  var overlayOver = document.getElementById("overlayOver");
  var pausedBadge = document.getElementById("pausedBadge");
  var finalScoreEl = document.getElementById("finalScore");
  var finalBestEl = document.getElementById("finalBest");
  var finalModeEl = document.getElementById("finalMode");
  var medalEl = document.getElementById("medal");
  var newBestEl = document.getElementById("newBest");
  var btnSound = document.getElementById("btnSound");

  // ---------- Difficulty / speed modes ----------
  // pipeSpeed = base scroll speed (px/frame). pipeSpeedStep = extra speed per pipe passed.
  var MODES = {
    easy: {
      label: "Easy",
      desc: "Slow & steady — big gaps, chill speed. Perfect for learning.",
      gravity: 0.36, flap: -7.4, maxFall: 9,
      pipeSpeed: 1.8, pipeSpeedStep: 0.015, pipeGap: 178, pipeEvery: 165,
      points: 1
    },
    intermediate: {
      label: "Intermediate",
      desc: "The classic balance.",
      gravity: 0.45, flap: -8.2, maxFall: 11,
      pipeSpeed: 2.4, pipeSpeedStep: 0.03, pipeGap: 148, pipeEvery: 175,
      points: 1
    },
    insane: {
      label: "Insane",
      desc: "Blazing fast, tiny gaps — 2× points per pipe. Good luck!",
      gravity: 0.58, flap: -9.2, maxFall: 13.5,
      pipeSpeed: 3.9, pipeSpeedStep: 0.05, pipeGap: 116, pipeEvery: 190,
      points: 2
    }
  };
  var MODE_KEYS = ["easy", "intermediate", "insane"];

  // ---------- Config (live values, filled from the selected mode) ----------
  var CFG = {
    gravity: 0.45,
    flap: -8.2,
    maxFall: 11,
    pipeSpeed: 2.4,
    pipeSpeedStep: 0.03,
    pipeGap: 148,
    pipeWidth: 68,
    pipeEvery: 175,
    birdX: 92,
    birdR: 17
  };

  // ---------- State ----------
  var state = "ready"; // ready | playing | over
  var paused = false;
  var bird, pipes, score, pipesPassed, frame, groundX, clouds, shake, flash;
  var mode = localStorage.getItem("flipFlopBirdMode") || "intermediate";
  if (!MODES[mode]) mode = "intermediate";
  var soundOn = localStorage.getItem("flipFlopBirdSound") !== "off";

  // Best score is tracked per mode. Migrates the old single best into Intermediate.
  function bestKey(m) { return "flipFlopBirdBest_" + m; }
  function getBest(m) {
    var v = parseInt(localStorage.getItem(bestKey(m)) || "0", 10);
    if (isNaN(v)) v = 0;
    if (m === "intermediate" && v === 0) {
      var legacy = parseInt(localStorage.getItem("flipFlopBirdBest") || "0", 10) || 0;
      if (legacy > 0) { localStorage.setItem(bestKey(m), String(legacy)); v = legacy; }
    }
    return v;
  }
  var best = getBest(mode);

  function applyMode() {
    var m = MODES[mode];
    CFG.gravity = m.gravity;
    CFG.flap = m.flap;
    CFG.maxFall = m.maxFall;
    CFG.pipeSpeed = m.pipeSpeed;
    CFG.pipeSpeedStep = m.pipeSpeedStep;
    CFG.pipeGap = m.pipeGap;
    CFG.pipeEvery = m.pipeEvery;
  }

  function updateModeUI() {
    var m = MODES[mode];
    hudMode.textContent = m.label;
    hudBest.textContent = best;
    if (modeDesc) modeDesc.textContent = m.desc;
    if (modeSelect) modeSelect.value = mode;
    modeBtns.forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-mode") === mode);
    });
  }

  // Switch difficulty. Mid-run changes restart the run so the new gap/speed
  // applies fairly from a clean slate.
  function setMode(newMode, restartIfPlaying) {
    if (!MODES[newMode]) return;
    var changed = newMode !== mode;
    mode = newMode;
    localStorage.setItem("flipFlopBirdMode", mode);
    applyMode();
    best = getBest(mode);
    updateModeUI();
    if (changed && restartIfPlaying && (state === "playing" || state === "over")) {
      startGame();
    } else if (changed && state === "ready") {
      reset();
    }
  }

  applyMode();
  updateModeUI();

  function reset() {
    bird = { x: CFG.birdX, y: H / 2 - 20, vy: 0, rot: 0, wing: 0 };
    pipes = [];
    score = 0;
    pipesPassed = 0;
    frame = 0;
    groundX = 0;
    shake = 0;
    flash = 0;
    clouds = [];
    for (var i = 0; i < 5; i++) {
      clouds.push({ x: Math.random() * W, y: 24 + Math.random() * 160, s: 0.7 + Math.random() * 0.8, v: 0.25 + Math.random() * 0.4 });
    }
    hudScore.textContent = "0";
  }

  function spawnPipe(x) {
    var minY = 70;
    var maxY = H - GROUND_H - CFG.pipeGap - 70;
    var top = minY + Math.random() * Math.max(10, maxY - minY);
    pipes.push({ x: x, top: top, passed: false });
  }

  // ---------- Sound (tiny WebAudio synth, no files) ----------
  var audioCtx = null;
  function beep(freq, dur, type, vol, slideTo) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol || 0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + dur);
    } catch (e) { /* audio unavailable — fine */ }
  }
  var sfxFlap  = function () { beep(520, 0.09, "square", 0.05, 760); };
  var sfxScore = function () { beep(880, 0.08, "sine", 0.12); setTimeout(function () { beep(1320, 0.12, "sine", 0.12); }, 70); };
  var sfxHit   = function () { beep(180, 0.22, "sawtooth", 0.16, 60); };

  function updateSoundBtn() {
    btnSound.textContent = soundOn ? "🔊 Sound: On" : "🔇 Sound: Off";
  }
  updateSoundBtn();

  // ---------- Game flow ----------
  function startGame() {
    reset();
    state = "playing";
    paused = false;
    pausedBadge.classList.add("hidden");
    overlayReady.classList.add("hidden");
    overlayOver.classList.add("hidden");
  }

  function gameOver() {
    state = "over";
    sfxHit();
    shake = 8;
    flash = 0.55;
    var isNewBest = score > best;
    if (isNewBest) {
      best = score;
      localStorage.setItem(bestKey(mode), String(best));
    }
    hudBest.textContent = best;
    finalScoreEl.textContent = score;
    finalBestEl.textContent = best;
    if (finalModeEl) finalModeEl.textContent = MODES[mode].label;
    newBestEl.classList.toggle("hidden", !isNewBest);
    // Medals are based on pipes cleared, so Insane's 2× points don't inflate them.
    var cleared = MODES[mode].points > 1 ? Math.round(score / MODES[mode].points) : score;
    medalEl.textContent =
      cleared >= 40 ? "🏆 Platinum" :
      cleared >= 30 ? "🥇 Gold" :
      cleared >= 20 ? "🥈 Silver" :
      cleared >= 10 ? "🥉 Bronze" : "🐣 Keep flapping!";
    setTimeout(function () { overlayOver.classList.remove("hidden"); }, 450);
  }

  function flap() {
    if (state === "ready") { startGame(); }
    if (state !== "playing" || paused) return;
    bird.vy = CFG.flap;
    bird.wing = 1; // restart wing-flap animation
    sfxFlap();
  }

  function togglePause() {
    if (state !== "playing") return;
    paused = !paused;
    pausedBadge.classList.toggle("hidden", !paused);
  }

  // ---------- Update ----------
  function update() {
    frame++;

    // clouds always drift (even on ready screen)
    clouds.forEach(function (c) {
      c.x -= c.v;
      if (c.x < -90) { c.x = W + 40; c.y = 24 + Math.random() * 160; }
    });

    if (state === "ready") {
      bird.y = H / 2 - 40 + Math.sin(frame * 0.06) * 8;
      bird.rot = Math.sin(frame * 0.06) * 0.08;
      bird.wing += 0.35;
      groundX -= CFG.pipeSpeed * 0.5;
      return;
    }
    if (state !== "playing" || paused) return;

    var speed = CFG.pipeSpeed + (pipesPassed || 0) * CFG.pipeSpeedStep;

    // bird physics
    bird.vy = Math.min(CFG.maxFall, bird.vy + CFG.gravity);
    bird.y += bird.vy;
    bird.rot = Math.max(-0.45, Math.min(1.25, bird.vy * 0.09));
    if (bird.wing > 0) bird.wing = Math.max(0, bird.wing - 0.08);

    // ground scroll
    groundX = (groundX - speed) % 48;

    // pipes
    if (pipes.length === 0 || W - pipes[pipes.length - 1].x >= CFG.pipeEvery) {
      spawnPipe(W + 10);
    }
    for (var i = pipes.length - 1; i >= 0; i--) {
      var p = pipes[i];
      p.x -= speed;
      if (p.x + CFG.pipeWidth < -10) { pipes.splice(i, 1); continue; }
      if (!p.passed && p.x + CFG.pipeWidth < bird.x - CFG.birdR) {
        p.passed = true;
        pipesPassed++;
        score += MODES[mode].points;
        hudScore.textContent = score;
        sfxScore();
      }
      // collision (circle vs rects, slightly forgiving)
      var r = CFG.birdR - 2;
      var hitTop = bird.x + r > p.x && bird.x - r < p.x + CFG.pipeWidth &&
                   bird.y - r < p.top;
      var hitBot = bird.x + r > p.x && bird.x - r < p.x + CFG.pipeWidth &&
                   bird.y + r > p.top + CFG.pipeGap;
      if (hitTop || hitBot) { gameOver(); return; }
    }

    // floor / ceiling
    if (bird.y + CFG.birdR >= H - GROUND_H) {
      bird.y = H - GROUND_H - CFG.birdR;
      gameOver();
      return;
    }
    if (bird.y - CFG.birdR < 0) { bird.y = CFG.birdR; bird.vy = 0; }
  }

  // ---------- Drawing ----------
  function drawCloud(x, y, s) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.arc(20, -6, 24, 0, Math.PI * 2);
    ctx.arc(42, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-2, -2, 62, 16);
    ctx.restore();
  }

  function drawPipe(x, y, h, isTop) {
    if (h <= 0) return;
    var w = CFG.pipeWidth;
    var grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#5da83a");
    grad.addColorStop(0.35, "#8bd35b");
    grad.addColorStop(0.65, "#6fbf45");
    grad.addColorStop(1, "#4c8f2e");

    ctx.fillStyle = grad;
    ctx.strokeStyle = "#356b1d";
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // cap
    var capH = 26, capX = x - 4, capW = w + 8;
    var capY = isTop ? y + h - capH : y;
    var capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, "#6fbf45");
    capGrad.addColorStop(0.4, "#a5e37a");
    capGrad.addColorStop(1, "#579c35");
    ctx.fillStyle = capGrad;
    ctx.fillRect(capX, capY, capW, capH);
    ctx.strokeRect(capX, capY, capW, capH);
  }

  function drawBird() {
    var b = bird;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);

    var r = CFG.birdR;

    // tail
    ctx.fillStyle = "#f08a1d";
    ctx.beginPath();
    ctx.moveTo(-r + 2, 2); ctx.lineTo(-r - 10, -3); ctx.lineTo(-r - 10, 7); ctx.closePath();
    ctx.fill();

    // body
    var bodyGrad = ctx.createLinearGradient(0, -r, 0, r);
    bodyGrad.addColorStop(0, "#ffe066");
    bodyGrad.addColorStop(1, "#ffb703");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r + 3, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d98e00";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // belly
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.ellipse(4, 6, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // flip-flop wing (flaps up/down with a flip)
    var flapPhase = state === "playing" ? (bird.wing > 0 ? Math.sin(bird.wing * Math.PI * 3) * 0.9 : 0.15)
                                        : Math.sin(frame * 0.35) * 0.55;
    ctx.save();
    ctx.translate(-2, 1);
    ctx.rotate(-0.9 + flapPhase);
    ctx.fillStyle = "#fb8500";
    ctx.beginPath();
    ctx.ellipse(-8, 0, 13, 7, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c96a00";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // eye
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(8, -5, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.stroke();
    ctx.fillStyle = "#222";
    ctx.beginPath(); ctx.arc(10, -5, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(11, -6.2, 1.1, 0, Math.PI * 2); ctx.fill();

    // cheek
    ctx.fillStyle = "rgba(255,120,120,0.55)";
    ctx.beginPath(); ctx.arc(7, 1, 3.5, 0, Math.PI * 2); ctx.fill();

    // beak
    ctx.fillStyle = "#ff5708";
    ctx.beginPath();
    ctx.moveTo(r + 1, -3); ctx.lineTo(r + 11, 0); ctx.lineTo(r + 1, 4); ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawGround() {
    var gy = H - GROUND_H;
    // grass strip
    ctx.fillStyle = "#7ec850";
    ctx.fillRect(0, gy, W, 14);
    ctx.fillStyle = "#5da83a";
    ctx.fillRect(0, gy + 14, W, 4);
    // dirt
    ctx.fillStyle = "#e8d18a";
    ctx.fillRect(0, gy + 18, W, GROUND_H - 18);
    ctx.fillStyle = "#ddbd62";
    for (var x = groundX; x < W; x += 48) {
      ctx.fillRect(x, gy + 30, 22, 10);
      ctx.fillRect(x + 24, gy + 48, 22, 10);
    }
    // grass blades
    ctx.strokeStyle = "#4c8f2e";
    ctx.lineWidth = 2;
    for (var gx = groundX; gx < W; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gx + 8, gy); ctx.lineTo(gx + 8, gy - 7); ctx.stroke();
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      shake *= 0.85;
      if (shake < 0.4) shake = 0;
    }

    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#4fc3e8");
    sky.addColorStop(0.6, "#8fd8ef");
    sky.addColorStop(1, "#c9f0fb");
    ctx.fillStyle = sky;
    ctx.fillRect(-12, -12, W + 24, H + 24);

    // sun
    ctx.fillStyle = "#ffd93b";
    ctx.beginPath(); ctx.arc(W - 56, 62, 28, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffbe0b"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(W - 56, 62, 36, 0, Math.PI * 2); ctx.stroke();

    // clouds
    clouds.forEach(function (c) { drawCloud(c.x, c.y, c.s); });

    // distant hills
    ctx.fillStyle = "#9ad67e";
    ctx.beginPath();
    ctx.moveTo(0, H - GROUND_H);
    for (var hx = 0; hx <= W; hx += 10) {
      ctx.lineTo(hx, H - GROUND_H - 26 - Math.sin(hx * 0.02 + frame * 0.002) * 14 - Math.cos(hx * 0.008) * 10);
    }
    ctx.lineTo(W, H - GROUND_H); ctx.closePath(); ctx.fill();

    // pipes
    pipes.forEach(function (p) {
      drawPipe(p.x, -4, p.top + 4, true);
      drawPipe(p.x, p.top + CFG.pipeGap, H - GROUND_H - (p.top + CFG.pipeGap) + 4, false);
    });

    drawGround();
    drawBird();

    // "get ready" hint arrow on ready screen
    if (state === "ready") {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.font = "bold 20px 'Segoe UI', Arial";
      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 6;
      ctx.fillText("Tap to flap!", W / 2, H / 2 + 56);
      ctx.shadowBlur = 0;
    }

    // hit flash
    if (flash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + flash + ")";
      ctx.fillRect(-12, -12, W + 24, H + 24);
      flash -= 0.06;
    }

    ctx.restore();
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- Input ----------
  function onFlapInput(e) {
    if (e && e.target && e.target.tagName === "BUTTON") return;
    flap();
  }

  canvas.addEventListener("mousedown", onFlapInput);
  canvas.addEventListener("touchstart", function (e) { e.preventDefault(); flap(); }, { passive: false });

  document.addEventListener("keydown", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      if (!e.repeat) flap();
    } else if (e.code === "KeyP") {
      togglePause();
    } else if (e.code === "KeyR") {
      startGame();
    } else if (e.code === "Enter") {
      if (state === "ready" || state === "over") startGame();
    } else if (e.code === "Digit1") {
      setMode("easy", true);
    } else if (e.code === "Digit2") {
      setMode("intermediate", true);
    } else if (e.code === "Digit3") {
      setMode("insane", true);
    }
  });

  document.getElementById("btnStart").addEventListener("click", function (e) { e.stopPropagation(); startGame(); flap(); });
  document.getElementById("btnRestart").addEventListener("click", function (e) { e.stopPropagation(); startGame(); });
  document.getElementById("btnRestart2").addEventListener("click", function () { startGame(); });
  document.getElementById("btnPause").addEventListener("click", function () { togglePause(); });
  document.getElementById("btnFlap").addEventListener("click", function () { flap(); });
  modeBtns.forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      setMode(btn.getAttribute("data-mode"), false);
      sfxScore();
    });
  });
  if (modeSelect) {
    modeSelect.addEventListener("change", function () {
      setMode(modeSelect.value, true);
    });
  }
  btnSound.addEventListener("click", function () {
    soundOn = !soundOn;
    localStorage.setItem("flipFlopBirdSound", soundOn ? "on" : "off");
    updateSoundBtn();
    if (soundOn) sfxScore();
  });

  // prevent spacebar scrolling / button re-trigger
  document.addEventListener("click", function (e) {
    if (e.target === document.body) e.preventDefault();
  });

  // ---------- Boot ----------
  reset();
  loop();
})();
