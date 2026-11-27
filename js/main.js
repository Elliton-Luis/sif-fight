window.StickFight = window.StickFight || {};

(function (SF) {
  const CANVAS_W = 1100;
  const CANVAS_H = 560;
  const GROUND_Y = 472;
  const STAGE_LEFT = 72;
  const STAGE_RIGHT = CANVAS_W - 72;
  const FIXED_DT = 1000 / 60;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // HUD elements
  const ui = {
    p1Hp: document.getElementById('p1-hp'),
    p1HpDrain: document.getElementById('p1-hp-drain'),
    p1Stamina: document.getElementById('p1-stamina'),
    p1State: document.getElementById('p1-state'),
    p1Combo: document.getElementById('p1-combo'),
    p1Rounds: document.getElementById('p1-rounds'),

    p2Name: document.getElementById('p2-name'),
    p2Hp: document.getElementById('p2-hp'),
    p2HpDrain: document.getElementById('p2-hp-drain'),
    p2Stamina: document.getElementById('p2-stamina'),
    p2State: document.getElementById('p2-state'),
    p2Combo: document.getElementById('p2-combo'),
    p2Rounds: document.getElementById('p2-rounds'),

    timer: document.getElementById('timer'),
    roundLabel: document.getElementById('round-label'),
    banner: document.getElementById('banner'),

    btnHitboxes: document.getElementById('btn-hitboxes'),
    btnSound: document.getElementById('btn-sound'),
    btnReset: document.getElementById('btn-reset'),
    modeButtons: document.querySelectorAll('.mode-btn'),
  };

  // Game state
  let mode = 'cpu'; // 'cpu' | 'training' | 'pvp'
  let showHitboxes = false;
  let roundNumber = 1;
  let roundTimer = 99;
  let timerFrames = 0;
  let roundPhase = 'INTRO'; // INTRO | FIGHT | KO | MATCH_END
  let phaseTimer = 0;
  let hitstopFrames = 0;
  let shakeMag = 0;
  let trainingRegenDelay = 0;

  const fx = new SF.EffectsManager();
  const ai = new SF.AIController();

  const p1 = new SF.Fighter({
    id: 'p1',
    name: 'KENJI',
    color: '#e2f1ff',
    accent: '#38bdf8',
    x: 340,
    groundY: GROUND_Y,
    stageLeft: STAGE_LEFT,
    stageRight: STAGE_RIGHT,
    facing: 1,
  });

  const p2 = new SF.Fighter({
    id: 'p2',
    name: 'RYUJI',
    color: '#ffe4e8',
    accent: '#fb7185',
    x: CANVAS_W - 340,
    groundY: GROUND_Y,
    stageLeft: STAGE_LEFT,
    stageRight: STAGE_RIGHT,
    facing: -1,
  });

  // Keyboard tracking
  const keys = Object.create(null);

  window.addEventListener('keydown', (e) => {
    SF.Sound.unlock();

    if (e.code === 'F1') {
      e.preventDefault();
      toggleHitboxes();
      return;
    }
    if (e.code === 'KeyM') {
      toggleSound();
      return;
    }
    if (e.code === 'KeyR') {
      startMatch();
      return;
    }

    // Prevent arrow keys & space from scrolling the page
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    keys[e.code] = true;
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
  });

  // Toolbar controls
  function toggleHitboxes() {
    showHitboxes = !showHitboxes;
    ui.btnHitboxes.classList.toggle('is-on', showHitboxes);
  }

  function toggleSound() {
    const on = SF.Sound.toggle();
    ui.btnSound.textContent = on ? 'Som: ON' : 'Som: OFF';
  }

  ui.btnHitboxes.addEventListener('click', toggleHitboxes);
  ui.btnSound.addEventListener('click', toggleSound);
  ui.btnReset.addEventListener('click', () => startMatch());

  ui.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      ui.modeButtons.forEach((b) => b.classList.toggle('active', b === btn));
      if (mode === 'cpu') ui.p2Name.textContent = 'CPU — RYUJI';
      else if (mode === 'training') ui.p2Name.textContent = 'BONECO DE TREINO';
      else ui.p2Name.textContent = 'P2 — RYUJI';
      startMatch();
    });
  });

  function showBanner(text) {
    ui.banner.textContent = text;
    ui.banner.classList.toggle('show', Boolean(text));
  }

  function startMatch() {
    p1.roundsWon = 0;
    p2.roundsWon = 0;
    roundNumber = 1;
    updateRoundDots();
    startRound();
  }

  function startRound() {
    p1.reset(1);
    p2.reset(-1);
    fx.clear();
    ai.reset();
    hitstopFrames = 0;
    shakeMag = 0;
    roundTimer = 99;
    timerFrames = 0;
    trainingRegenDelay = 0;

    if (mode === 'training') {
      roundPhase = 'FIGHT';
      phaseTimer = 0;
      ui.roundLabel.textContent = 'TREINO';
      ui.timer.textContent = '∞';
      showBanner('');
    } else {
      roundPhase = 'INTRO';
      phaseTimer = 75;
      ui.roundLabel.textContent = `ROUND ${roundNumber}`;
      ui.timer.textContent = '99';
      showBanner(`ROUND ${roundNumber}`);
    }
    syncHud();
  }

  function updateRoundDots() {
    const p1Dots = ui.p1Rounds.querySelectorAll('.round-dot');
    const p2Dots = ui.p2Rounds.querySelectorAll('.round-dot');
    p1Dots.forEach((d, i) => d.classList.toggle('won', i < p1.roundsWon));
    p2Dots.forEach((d, i) => d.classList.toggle('won', i < p2.roundsWon));
  }

  function readP1Input() {
    return {
      left: Boolean(keys.KeyA),
      right: Boolean(keys.KeyD),
      up: Boolean(keys.KeyW),
      down: Boolean(keys.KeyS),
      light: Boolean(keys.KeyF),
      heavy: Boolean(keys.KeyG),
      dash: Boolean(keys.KeyH || keys.ShiftLeft),
    };
  }

  function readP2Input() {
    return {
      left: Boolean(keys.ArrowLeft),
      right: Boolean(keys.ArrowRight),
      up: Boolean(keys.ArrowUp),
      down: Boolean(keys.ArrowDown),
      light: Boolean(keys.KeyJ || keys.Numpad1),
      heavy: Boolean(keys.KeyK || keys.Numpad2),
      dash: Boolean(keys.KeyL || keys.Numpad3 || keys.ShiftRight),
    };
  }

  function boxesOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function resolvePushboxes() {
    const a = p1.getPushbox();
    const b = p2.getPushbox();
    if (!boxesOverlap(a, b)) return;

    const centerA = a.x + a.w * 0.5;
    const centerB = b.x + b.w * 0.5;
    const overlapX = Math.min(a.x + a.w - b.x, b.x + b.w - a.x);

    if (overlapX <= 0) return;
    const push = overlapX * 0.5;

    if (centerA <= centerB) {
      p1.x = Math.max(STAGE_LEFT, p1.x - push);
      p2.x = Math.min(STAGE_RIGHT, p2.x + push);
    } else {
      p1.x = Math.min(STAGE_RIGHT, p1.x + push);
      p2.x = Math.max(STAGE_LEFT, p2.x - push);
    }
  }

  function resolveCombat() {
    const p1Hit = p1.getActiveHitbox();
    const p2Hit = p2.getActiveHitbox();
    const p1Hurt = p1.getHurtbox();
    const p2Hurt = p2.getHurtbox();

    let maxHitstop = 0;
    let maxShake = 0;

    if (p1Hit && boxesOverlap(p1Hit, p2Hurt)) {
      const res = p2.receiveHit(p1.currentMove, p1, fx);
      if (res) {
        if (res.blocked) p1.moveWasBlocked = true;
        else p1.moveHasHit = true;
        maxHitstop = Math.max(maxHitstop, res.hitstop);
        maxShake = Math.max(maxShake, res.shake);
        trainingRegenDelay = 90;
      }
    }

    if (p2Hit && boxesOverlap(p2Hit, p1Hurt)) {
      const res = p1.receiveHit(p2.currentMove, p2, fx);
      if (res) {
        if (res.blocked) p2.moveWasBlocked = true;
        else p2.moveHasHit = true;
        maxHitstop = Math.max(maxHitstop, res.hitstop);
        maxShake = Math.max(maxShake, res.shake);
      }
    }

    if (maxHitstop > 0) hitstopFrames = Math.max(hitstopFrames, maxHitstop);
    if (maxShake > 0) shakeMag = Math.max(shakeMag, maxShake);
  }

  function finishRound(winner) {
    roundPhase = 'KO';
    phaseTimer = 110;

    if (winner === p1) {
      p1.roundsWon++;
      showBanner(p1.roundsWon >= 2 ? 'P1 VENCEU!' : 'K.O.');
    } else if (winner === p2) {
      p2.roundsWon++;
      showBanner(p2.roundsWon >= 2 ? (mode === 'cpu' ? 'CPU VENCEU!' : 'P2 VENCEU!') : 'K.O.');
    } else {
      showBanner('EMPATE!');
    }
    updateRoundDots();
  }

  function stepSimulation() {
    if (shakeMag > 0) {
      shakeMag *= 0.82;
      if (shakeMag < 0.4) shakeMag = 0;
    }

    // Hitstop freezes fighter physics while particles & shake remain crisp
    if (hitstopFrames > 0) {
      hitstopFrames--;
      fx.update();
      return;
    }

    // Round phase logic
    const allowControl = roundPhase === 'FIGHT';

    if (roundPhase === 'INTRO') {
      phaseTimer--;
      if (phaseTimer === 28) showBanner('FIGHT!');
      if (phaseTimer <= 0) {
        roundPhase = 'FIGHT';
        showBanner('');
      }
    } else if (roundPhase === 'KO') {
      phaseTimer--;
      if (phaseTimer <= 0) {
        if (p1.roundsWon >= 2 || p2.roundsWon >= 2) {
          startMatch();
        } else {
          roundNumber++;
          startRound();
        }
        return;
      }
    } else if (roundPhase === 'FIGHT' && mode !== 'training') {
      timerFrames++;
      if (timerFrames >= 60) {
        timerFrames = 0;
        roundTimer = Math.max(0, roundTimer - 1);
        ui.timer.textContent = String(roundTimer).padStart(2, '0');
        if (roundTimer === 0) {
          if (p1.hp > p2.hp) finishRound(p1);
          else if (p2.hp > p1.hp) finishRound(p2);
          else finishRound(null);
        }
      }
    }

    // Read inputs
    p1.setInput(readP1Input());
    if (mode === 'pvp') {
      p2.setInput(readP2Input());
    } else {
      p2.setInput(ai.getInput(p2, p1, mode));
    }

    // Update fighters
    p1.update(p2, fx, allowControl);
    p2.update(p1, fx, allowControl);

    // Pushbox & Hitbox resolution
    resolvePushboxes();
    if (roundPhase === 'FIGHT') {
      resolveCombat();
    }

    // Training mode HP auto-regen
    if (mode === 'training') {
      if (trainingRegenDelay > 0) {
        trainingRegenDelay--;
      } else if (p2.state === 'IDLE' && p2.hp < p2.maxHp) {
        p2.hp = Math.min(p2.maxHp, p2.hp + 1.5);
      }
      if (p2.state === 'KO' && p2.grounded) {
        p2.hp = p2.maxHp;
        p2.state = 'IDLE';
      }
    } else if (roundPhase === 'FIGHT') {
      if (p1.hp <= 0 && p2.hp <= 0) finishRound(null);
      else if (p2.hp <= 0) finishRound(p1);
      else if (p1.hp <= 0) finishRound(p2);
    }

    fx.update();
    syncHud();
  }

  function syncHud() {
    const p1Pct = Math.max(0, (p1.hp / p1.maxHp) * 100);
    const p2Pct = Math.max(0, (p2.hp / p2.maxHp) * 100);

    ui.p1Hp.style.width = `${p1Pct}%`;
    ui.p1HpDrain.style.width = `${p1Pct}%`;
    ui.p1Stamina.style.width = `${(p1.stamina / p1.maxStamina) * 100}%`;
    ui.p1State.textContent = p1.currentMove ? p1.currentMove.name : p1.state;

    ui.p2Hp.style.width = `${p2Pct}%`;
    ui.p2HpDrain.style.width = `${p2Pct}%`;
    ui.p2Stamina.style.width = `${(p2.stamina / p2.maxStamina) * 100}%`;
    ui.p2State.textContent = p2.currentMove ? p2.currentMove.name : p2.state;

    // Combo counters (show when >= 2 hits)
    const p1ShowCombo = p1.comboDone >= 2 && p1.comboTimer > 0;
    ui.p1Combo.classList.toggle('visible', p1ShowCombo);
    if (p1ShowCombo) ui.p1Combo.querySelector('.combo-num').textContent = p1.comboDone;

    const p2ShowCombo = p2.comboDone >= 2 && p2.comboTimer > 0;
    ui.p2Combo.classList.toggle('visible', p2ShowCombo);
    if (p2ShowCombo) ui.p2Combo.querySelector('.combo-num').textContent = p2.comboDone;
  }

  function drawStage() {
    // Background gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#121622');
    sky.addColorStop(0.65, '#191f2f');
    sky.addColorStop(1, '#232a3e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // Subtle dojo moon / spotlight glow
    const glow = ctx.createRadialGradient(CANVAS_W * 0.5, 220, 20, CANVAS_W * 0.5, 220, 340);
    glow.addColorStop(0, 'rgba(245, 158, 11, 0.10)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // Minimalist architectural dojo pillars
    ctx.fillStyle = 'rgba(10, 13, 20, 0.42)';
    const pillars = [120, 340, 760, 980];
    for (const px of pillars) {
      ctx.fillRect(px - 16, 40, 32, GROUND_Y - 40);
    }

    // Horizon molding
    ctx.fillStyle = '#121621';
    ctx.fillRect(0, GROUND_Y - 22, CANVAS_W, 22);

    // Floor surface
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, CANVAS_H);
    floor.addColorStop(0, '#262e42');
    floor.addColorStop(1, '#141824');
    ctx.fillStyle = floor;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    // Perspective floor grid (great for judging footsies / spacing!)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const centerX = CANVAS_W * 0.5;
    for (let x = -500; x <= 500; x += 100) {
      ctx.beginPath();
      ctx.moveTo(centerX + x, GROUND_Y);
      ctx.lineTo(centerX + x * 1.45, CANVAS_H);
      ctx.stroke();
    }

    // Ground horizon line
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();

    // Stage corner markers
    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.fillRect(STAGE_LEFT - 3, GROUND_Y - 10, 6, 10);
    ctx.fillRect(STAGE_RIGHT - 3, GROUND_Y - 10, 6, 10);
  }

  function render() {
    ctx.save();

    // Screen shake
    if (shakeMag > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    drawStage();

    // Draw attacking fighter on top for crisp visual priority
    if (p1.state === 'ATTACK' && p2.state !== 'ATTACK') {
      p2.draw(ctx, showHitboxes);
      p1.draw(ctx, showHitboxes);
    } else {
      p1.draw(ctx, showHitboxes);
      p2.draw(ctx, showHitboxes);
    }

    fx.draw(ctx);
    ctx.restore();
  }

  // Fixed-timestep 60 FPS loop
  let lastTime = performance.now();
  let accumulator = 0;

  function loop(now) {
    const delta = Math.min(now - lastTime, 100);
    lastTime = now;
    accumulator += delta;

    while (accumulator >= FIXED_DT) {
      stepSimulation();
      accumulator -= FIXED_DT;
    }

    render();
    requestAnimationFrame(loop);
  }

  startMatch();
  requestAnimationFrame(loop);
})(window.StickFight);
