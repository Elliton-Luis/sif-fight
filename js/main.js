window.StickFight = window.StickFight || {};

(function (SF) {
  const CANVAS_W = 1100;
  const CANVAS_H = 560;
  const GROUND_Y = 472;
  const STAGE_LEFT = 72;
  const STAGE_RIGHT = CANVAS_W - 72;
  const FIXED_DT = 1000 / 60;
  const DOMAIN_DURATION = 300; // 5 seconds at 60 FPS

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    p1Hp: document.getElementById('p1-hp'),
    p1HpDrain: document.getElementById('p1-hp-drain'),
    p1HpText: document.getElementById('p1-hp-text'),
    p1Energy: document.getElementById('p1-energy'),
    p1EnergyText: document.getElementById('p1-energy-text'),
    p1Reserve: document.getElementById('p1-reserve'),
    p1Stamina: document.getElementById('p1-stamina'),
    p1State: document.getElementById('p1-state'),
    p1Combo: document.getElementById('p1-combo'),
    p1Rounds: document.getElementById('p1-rounds'),

    p2Name: document.getElementById('p2-name'),
    p2Hp: document.getElementById('p2-hp'),
    p2HpDrain: document.getElementById('p2-hp-drain'),
    p2HpText: document.getElementById('p2-hp-text'),
    p2Energy: document.getElementById('p2-energy'),
    p2EnergyText: document.getElementById('p2-energy-text'),
    p2Reserve: document.getElementById('p2-reserve'),
    p2Stamina: document.getElementById('p2-stamina'),
    p2State: document.getElementById('p2-state'),
    p2Combo: document.getElementById('p2-combo'),
    p2Rounds: document.getElementById('p2-rounds'),

    timer: document.getElementById('timer'),
    roundLabel: document.getElementById('round-label'),
    banner: document.getElementById('banner'),

    cheatInfEnergy: document.getElementById('cheat-inf-energy'),
    btnHitboxes: document.getElementById('btn-hitboxes'),
    btnSound: document.getElementById('btn-sound'),
    btnReset: document.getElementById('btn-reset'),
    modeButtons: document.querySelectorAll('.mode-btn'),
  };

  let mode = 'cpu'; // 'cpu' | 'training' | 'pvp'
  let showHitboxes = false;
  let roundNumber = 1;
  let roundTimer = 99;
  let timerFrames = 0;
  let roundPhase = 'INTRO'; // INTRO | FIGHT | KO
  let phaseTimer = 0;
  let hitstopFrames = 0;
  let shakeMag = 0;
  let trainingRegenDelay = 0;
  let bannerTimer = 0;

  // Active Domain Expansion state
  let activeDomain = null; // { owner, framesLeft, maxFrames, strikeTimer }

  const fx = new SF.EffectsManager();
  const projectiles = new SF.ProjectileManager();
  const ai = new SF.AIController();

  const p1 = new SF.Fighter({
    id: 'p1',
    name: 'KENJI',
    domainName: 'SANTUÁRIO DO VAZIO AZUL',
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
    domainName: 'FORNALHA CARMESIM',
    color: '#ffe4e8',
    accent: '#fb7185',
    x: CANVAS_W - 340,
    groundY: GROUND_Y,
    stageLeft: STAGE_LEFT,
    stageRight: STAGE_RIGHT,
    facing: -1,
  });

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
    if (e.code === 'Backspace') {
      e.preventDefault();
      startMatch();
      return;
    }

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

  function showBanner(text, autoHideFrames = 0) {
    ui.banner.textContent = text;
    ui.banner.classList.toggle('show', Boolean(text));
    bannerTimer = autoHideFrames;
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
    projectiles.clear();
    ai.reset();
    activeDomain = null;
    hitstopFrames = 0;
    shakeMag = 0;
    roundTimer = 99;
    timerFrames = 0;
    trainingRegenDelay = 0;

    if (mode === 'training') {
      roundPhase = 'FIGHT';
      phaseTimer = 0;
      p1.energy = 100; // Full energy in training so you can test magic & domain right away!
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

  // P1: Left side of keyboard (WASD + F/G/H + R/T/C/V/Q + Left Shift)
  function readP1Input() {
    return {
      left: Boolean(keys.KeyA),
      right: Boolean(keys.KeyD),
      up: Boolean(keys.KeyW),
      down: Boolean(keys.KeyS),
      punch: Boolean(keys.KeyF),
      kick: Boolean(keys.KeyG),
      special: Boolean(keys.KeyH),
      dash: Boolean(keys.ShiftLeft),
      magicEnergy: Boolean(keys.KeyR),
      magicFire: Boolean(keys.KeyT),
      domainShield: Boolean(keys.KeyC),
      domainExpand: Boolean(keys.KeyV),
      useReserve: Boolean(keys.KeyQ),
    };
  }

  // P2: Right side of keyboard (Arrow keys + Numpad ONLY — super comfortable for 2P!)
  function readP2Input() {
    return {
      left: Boolean(keys.ArrowLeft),
      right: Boolean(keys.ArrowRight),
      up: Boolean(keys.ArrowUp),
      down: Boolean(keys.ArrowDown),
      punch: Boolean(keys.Numpad1),
      kick: Boolean(keys.Numpad2),
      special: Boolean(keys.Numpad3),
      dash: Boolean(keys.Numpad0),
      magicEnergy: Boolean(keys.Numpad4),
      magicFire: Boolean(keys.Numpad5),
      domainShield: Boolean(keys.Numpad6),
      domainExpand: Boolean(keys.NumpadAdd || keys.Numpad9 || keys.NumpadEnter),
      useReserve: Boolean(keys.Numpad7),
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

  function activateDomain(owner) {
    owner.wantsDomainExpansion = false;
    activeDomain = {
      owner,
      framesLeft: DOMAIN_DURATION,
      maxFrames: DOMAIN_DURATION,
      strikeTimer: 55,
    };
    hitstopFrames = 22;
    shakeMag = 14;
    SF.Sound.domainExpand();
    fx.screenFlash = {
      color: owner.id === 'p1' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(244, 63, 94, 0.35)',
      life: 0,
      maxLife: 18,
    };
    showBanner(`EXPANSÃO DE DOMÍNIO!`, 70);
  }

  function updateActiveDomain() {
    if (!activeDomain) return;
    activeDomain.framesLeft--;
    activeDomain.strikeTimer--;

    const owner = activeDomain.owner;
    const victim = owner === p1 ? p2 : p1;

    // Periodic Sure-Hit Domain Strike (guaranteed hit unless victim holds Simple Domain Shield!)
    if (activeDomain.strikeTimer <= 0 && roundPhase === 'FIGHT' && victim.state !== 'KO') {
      activeDomain.strikeTimer = 72;
      const strikeData = {
        damage: 8,
        hitstun: 14,
        blockstun: 10,
        hitstop: 5,
        knockbackX: 4.0,
        knockbackY: -2.0,
        heavy: false,
        hitLevel: 'mid',
        isDomainStrike: true,
      };
      const res = victim.receiveHit(strikeData, owner, fx, true);
      fx.spawnMagicExplosion(
        victim.x,
        victim.y - 68,
        owner.id === 'p1' ? '#38bdf8' : '#f43f5e',
        '#ffffff'
      );
      if (res) {
        hitstopFrames = Math.max(hitstopFrames, res.hitstop);
        shakeMag = Math.max(shakeMag, res.shake);
        if (victim === p2) trainingRegenDelay = 90;
      }
    }

    if (activeDomain.framesLeft <= 0) {
      activeDomain = null;
    }
  }

  function resolveCombat() {
    const p1Hit = p1.getActiveHit();
    const p2Hit = p2.getActiveHit();
    const p1Hurt = p1.getHurtbox();
    const p2Hurt = p2.getHurtbox();

    const p1SureHit = Boolean(activeDomain && activeDomain.owner === p1);
    const p2SureHit = Boolean(activeDomain && activeDomain.owner === p2);

    let maxHitstop = 0;
    let maxShake = 0;

    if (p1Hit && boxesOverlap(p1Hit.box, p2Hurt)) {
      const res = p2.receiveHit(p1Hit.hitData, p1, fx, p1SureHit);
      if (res) {
        p1.markHitResolved(p1Hit.hitIndex, res.blocked);
        maxHitstop = Math.max(maxHitstop, res.hitstop);
        maxShake = Math.max(maxShake, res.shake);
        trainingRegenDelay = 90;
      }
    }

    if (p2Hit && boxesOverlap(p2Hit.box, p1Hurt)) {
      const res = p1.receiveHit(p2Hit.hitData, p2, fx, p2SureHit);
      if (res) {
        p2.markHitResolved(p2Hit.hitIndex, res.blocked);
        maxHitstop = Math.max(maxHitstop, res.hitstop);
        maxShake = Math.max(maxShake, res.shake);
      }
    }

    if (maxHitstop > 0) hitstopFrames = Math.max(hitstopFrames, maxHitstop);
    if (maxShake > 0) shakeMag = Math.max(shakeMag, maxShake);
  }

  function finishRound(winner, reason = '') {
    roundPhase = 'KO';
    phaseTimer = 110;
    activeDomain = null;

    const suffix = reason ? `${reason}! ` : '';

    if (winner === p1) {
      p1.roundsWon++;
      showBanner(p1.roundsWon >= 2 ? 'P1 VENCEU!' : `${suffix}K.O.`);
    } else if (winner === p2) {
      p2.roundsWon++;
      showBanner(p2.roundsWon >= 2 ? (mode === 'cpu' ? 'CPU VENCEU!' : 'P2 VENCEU!') : `${suffix}K.O.`);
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

    if (bannerTimer > 0) {
      bannerTimer--;
      if (bannerTimer === 0 && roundPhase === 'FIGHT') {
        showBanner('');
      }
    }

    if (hitstopFrames > 0) {
      hitstopFrames--;
      fx.update();
      return;
    }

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

    p1.setInput(readP1Input());
    if (mode === 'pvp') {
      p2.setInput(readP2Input());
    } else {
      p2.setInput(ai.getInput(p2, p1, mode));
    }

    const p1HasDomain = Boolean(activeDomain && activeDomain.owner === p1);
    const p2HasDomain = Boolean(activeDomain && activeDomain.owner === p2);

    // Cheat: Infinite Energy (for testing spells, domains & expansions)
    if (ui.cheatInfEnergy && ui.cheatInfEnergy.checked) {
      p1.energy = p1.maxEnergy;
      p1.reserveEnergy = p1.maxReserve;
      p2.energy = p2.maxEnergy;
      p2.reserveEnergy = p2.maxReserve;
    }

    p1.update(p2, fx, projectiles, allowControl, p1HasDomain);
    p2.update(p1, fx, projectiles, allowControl, p2HasDomain);

    if (ui.cheatInfEnergy && ui.cheatInfEnergy.checked) {
      p1.energy = p1.maxEnergy;
      p1.reserveEnergy = p1.maxReserve;
      p2.energy = p2.maxEnergy;
      p2.reserveEnergy = p2.maxReserve;
    }

    // Check Domain Expansion activation
    if (p1.wantsDomainExpansion) activateDomain(p1);
    if (p2.wantsDomainExpansion) activateDomain(p2);

    resolvePushboxes();
    if (roundPhase === 'FIGHT') {
      resolveCombat();
      const projRes = projectiles.update(p1, p2, fx, CANVAS_W);
      if (projRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, projRes.hitstop);
      if (projRes.shake > 0) shakeMag = Math.max(shakeMag, projRes.shake);
      updateActiveDomain();
    }

    // Training mode auto-regen HP & Energy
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
      if (p1.exhausted && p1.grounded) {
        p1.exhausted = false;
        p1.energy = 50;
        p1.reserveEnergy = p1.maxReserve;
        p1.state = 'IDLE';
      }
      // Faster energy regen in training for testing spells & Domain Expansion
      if (p1.state !== 'DOMAIN_SHIELD' && !p1HasDomain) {
        p1.energy = Math.min(p1.maxEnergy, p1.energy + 0.18);
      }
    } else if (roundPhase === 'FIGHT') {
      const p1Dead = p1.hp <= 0 || p1.energy <= 0;
      const p2Dead = p2.hp <= 0 || p2.energy <= 0;
      if (p1Dead && p2Dead) finishRound(null);
      else if (p2Dead) finishRound(p1, p2.energy <= 0 ? 'EXAUSTÃO' : '');
      else if (p1Dead) finishRound(p2, p1.energy <= 0 ? 'EXAUSTÃO' : '');
    }

    fx.update();
    syncHud();
  }

  function syncHud() {
    const p1Pct = Math.max(0, (p1.hp / p1.maxHp) * 100);
    const p2Pct = Math.max(0, (p2.hp / p2.maxHp) * 100);

    ui.p1Hp.style.width = `${p1Pct}%`;
    ui.p1HpDrain.style.width = `${p1Pct}%`;
    ui.p1HpText.textContent = `${Math.ceil(p1.hp)} / ${p1.maxHp} HP`;
    ui.p1Energy.style.width = `${(p1.energy / p1.maxEnergy) * 100}%`;
    ui.p1Energy.classList.toggle('ready', p1.energy >= 85);
    ui.p1Energy.classList.toggle('danger', p1.energy <= 15);
    ui.p1EnergyText.textContent = p1.energy <= 15 ? `PERIGO ${Math.ceil(p1.energy)}` : (p1.energy >= 85 ? 'EXPANSÃO!' : `CE ${Math.floor(p1.energy)}`);
    ui.p1Reserve.textContent = `RES ${Math.floor(p1.reserveEnergy)}`;
    ui.p1Reserve.classList.toggle('empty', p1.reserveEnergy <= 0);
    ui.p1Stamina.style.width = `${(p1.stamina / p1.maxStamina) * 100}%`;
    ui.p1State.textContent = p1.currentMove ? p1.currentMove.name : p1.state;

    ui.p2Hp.style.width = `${p2Pct}%`;
    ui.p2HpDrain.style.width = `${p2Pct}%`;
    ui.p2HpText.textContent = `${Math.ceil(p2.hp)} / ${p2.maxHp} HP`;
    ui.p2Energy.style.width = `${(p2.energy / p2.maxEnergy) * 100}%`;
    ui.p2Energy.classList.toggle('ready', p2.energy >= 85);
    ui.p2Energy.classList.toggle('danger', p2.energy <= 15);
    ui.p2EnergyText.textContent = p2.energy <= 15 ? `PERIGO ${Math.ceil(p2.energy)}` : (p2.energy >= 85 ? 'EXPANSÃO!' : `CE ${Math.floor(p2.energy)}`);
    ui.p2Reserve.textContent = `RES ${Math.floor(p2.reserveEnergy)}`;
    ui.p2Reserve.classList.toggle('empty', p2.reserveEnergy <= 0);
    ui.p2Stamina.style.width = `${(p2.stamina / p2.maxStamina) * 100}%`;
    ui.p2State.textContent = p2.currentMove ? p2.currentMove.name : p2.state;

    const p1ShowCombo = p1.comboDone >= 2 && p1.comboTimer > 0;
    ui.p1Combo.classList.toggle('visible', p1ShowCombo);
    if (p1ShowCombo) {
      ui.p1Combo.querySelector('.combo-num').textContent = p1.comboDone;
      ui.p1Combo.querySelector('.combo-mult').textContent = `x${p1.getComboMultiplier().toFixed(2)}`;
    }

    const p2ShowCombo = p2.comboDone >= 2 && p2.comboTimer > 0;
    ui.p2Combo.classList.toggle('visible', p2ShowCombo);
    if (p2ShowCombo) {
      ui.p2Combo.querySelector('.combo-num').textContent = p2.comboDone;
      ui.p2Combo.querySelector('.combo-mult').textContent = `x${p2.getComboMultiplier().toFixed(2)}`;
    }
  }

  function drawStage() {
    if (activeDomain) {
      drawDomainStage(activeDomain);
      return;
    }

    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#121622');
    sky.addColorStop(0.65, '#191f2f');
    sky.addColorStop(1, '#232a3e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    const glow = ctx.createRadialGradient(CANVAS_W * 0.5, 220, 20, CANVAS_W * 0.5, 220, 340);
    glow.addColorStop(0, 'rgba(245, 158, 11, 0.10)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    ctx.fillStyle = 'rgba(10, 13, 20, 0.42)';
    const pillars = [120, 340, 760, 980];
    for (const px of pillars) {
      ctx.fillRect(px - 16, 40, 32, GROUND_Y - 40);
    }

    ctx.fillStyle = '#121621';
    ctx.fillRect(0, GROUND_Y - 22, CANVAS_W, 22);

    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, CANVAS_H);
    floor.addColorStop(0, '#262e42');
    floor.addColorStop(1, '#141824');
    ctx.fillStyle = floor;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const centerX = CANVAS_W * 0.5;
    for (let x = -500; x <= 500; x += 100) {
      ctx.beginPath();
      ctx.moveTo(centerX + x, GROUND_Y);
      ctx.lineTo(centerX + x * 1.45, CANVAS_H);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.fillRect(STAGE_LEFT - 3, GROUND_Y - 10, 6, 10);
    ctx.fillRect(STAGE_RIGHT - 3, GROUND_Y - 10, 6, 10);
  }

  function drawDomainStage(dom) {
    const isP1 = dom.owner.id === 'p1';
    const primary = isP1 ? '#38bdf8' : '#f43f5e';
    const deep = isP1 ? '#081226' : '#220710';
    const t = (dom.maxFrames - dom.framesLeft) * 0.03;

    // Dark mystical void sky
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#04050a');
    sky.addColorStop(1, deep);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Giant rotating cursed seal in background
    ctx.save();
    ctx.translate(CANVAS_W * 0.5, 245);
    ctx.rotate(t * 0.35);
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 175, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([24, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 140, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Geometric star inside seal
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const x = Math.cos(a) * 140;
      const y = Math.sin(a) * 140;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Glowing domain floor
    ctx.fillStyle = isP1 ? 'rgba(14, 42, 71, 0.72)' : 'rgba(69, 10, 26, 0.72)';
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();

    // Domain duration bar & name at bottom center
    const pct = dom.framesLeft / dom.maxFrames;
    ctx.save();
    ctx.font = 'italic 900 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = primary;
    ctx.fillText(`DOMÍNIO ATIVO: ${dom.owner.domainName} (ACERTO CERTO)`, CANVAS_W * 0.5, GROUND_Y + 34);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(CANVAS_W * 0.5 - 140, GROUND_Y + 44, 280, 6);
    ctx.fillStyle = primary;
    ctx.fillRect(CANVAS_W * 0.5 - 140, GROUND_Y + 44, 280 * pct, 6);
    ctx.restore();
  }

  function render() {
    ctx.save();

    if (shakeMag > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    drawStage();

    if (p1.state === 'ATTACK' && p2.state !== 'ATTACK') {
      p2.draw(ctx, showHitboxes);
      p1.draw(ctx, showHitboxes);
    } else {
      p1.draw(ctx, showHitboxes);
      p2.draw(ctx, showHitboxes);
    }

    projectiles.draw(ctx);
    fx.draw(ctx);
    ctx.restore();
  }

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
