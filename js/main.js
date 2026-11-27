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
  let activeDomain = null; // { owner, framesLeft, maxFrames }

  // Deterministic stage props for Domain Expansions (zero GC / flicker)
  const COSMOS_STARS = Array.from({ length: 110 }, (_, i) => ({
    angle: (i * 2.39996) % (Math.PI * 2),
    dist: 45 + ((i * 73) % 520),
    size: 1 + (i % 3) * 0.9,
    speed: 0.35 + (i % 5) * 0.25,
    hue: i % 4 === 0 ? '#93c5fd' : (i % 5 === 0 ? '#c4b5fd' : '#ffffff'),
  }));

  const SHRINE_SWORDS = Array.from({ length: 24 }, (_, i) => ({
    x: 45 + i * 44 + ((i * 19) % 18) - 9,
    height: 62 + ((i * 37) % 85),
    tilt: (((i * 29) % 40) - 20) * (Math.PI / 180),
    width: 3 + (i % 3),
    depth: i % 2 === 0 ? 0.55 : 0.9,
  }));

  const fx = new SF.EffectsManager();
  const projectiles = new SF.ProjectileManager();
  const ai = new SF.AIController();

  const p1 = new SF.Fighter({
    id: 'p1',
    name: 'GOGO',
    domainName: 'VAZIO INFINITO',
    signatureSpell: 'castBlueOrb',
    secondarySpell: 'castRedOrb',
    ultimateSpell: 'castHollowPurple',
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
    name: 'SUBUXA',
    domainName: 'SANTUÁRIO MALEVOLENTE',
    signatureSpell: 'castScythe',
    secondarySpell: 'castFireArrow',
    ultimateSpell: 'castWorldSlash',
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
      if (mode === 'cpu') ui.p2Name.textContent = 'CPU — SUBUXA';
      else if (mode === 'training') ui.p2Name.textContent = 'SUBUXA (TREINO)';
      else ui.p2Name.textContent = 'P2 — SUBUXA';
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

  // P1 (GOGO): Left side of keyboard (WASD + F/G/H + R/C/V/Q/X + Left Shift)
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
      magic: Boolean(keys.KeyR),
      magic2: Boolean(keys.KeyT),
      ultimate: Boolean(keys.KeyZ),
      domainShield: Boolean(keys.KeyC),
      domainExpand: Boolean(keys.KeyV),
      useReserve: Boolean(keys.KeyQ),
      heal: Boolean(keys.KeyX),
    };
  }

  // P2 (SUBUXA): Right side of keyboard (Arrow keys + Numpad ONLY)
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
      magic: Boolean(keys.Numpad4),
      magic2: Boolean(keys.Numpad5),
      ultimate: Boolean(keys.NumpadMultiply || keys.NumpadSubtract),
      domainShield: Boolean(keys.Numpad6),
      domainExpand: Boolean(keys.NumpadAdd || keys.Numpad9 || keys.NumpadEnter),
      useReserve: Boolean(keys.Numpad7),
      heal: Boolean(keys.Numpad8),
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
      if (!p1.simpleDomainActive && !p1HasDomain) {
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

    const p1Bf = Math.round(p1.getBlackFlashChance(false) * 100);
    const p2Bf = Math.round(p2.getBlackFlashChance(false) * 100);

    ui.p1Hp.style.width = `${p1Pct}%`;
    ui.p1HpDrain.style.width = `${p1Pct}%`;
    ui.p1HpText.textContent = `${Math.ceil(p1.hp)} / ${p1.maxHp} HP`;
    ui.p1Energy.style.width = `${(p1.energy / p1.maxEnergy) * 100}%`;
    ui.p1Energy.classList.toggle('ready', p1.energy >= 85 && !p1.techniqueBurnout);
    ui.p1Energy.classList.toggle('danger', p1.energy <= 15 || p1.techniqueBurnout);
    ui.p1EnergyText.textContent = p1.techniqueBurnout
      ? 'QUEIMADA!'
      : (p1.energy <= 15 ? `PERIGO ${Math.ceil(p1.energy)}` : (p1.energy >= 85 ? 'EXPANSÃO!' : `CE ${Math.floor(p1.energy)}`));
    ui.p1Reserve.textContent = `RES ${Math.floor(p1.reserveEnergy)} · BF ${p1Bf}%`;
    ui.p1Reserve.classList.toggle('empty', p1.reserveEnergy <= 0);
    ui.p1Stamina.style.width = `${(p1.stamina / p1.maxStamina) * 100}%`;
    ui.p1State.textContent = p1.currentMove ? p1.currentMove.name : p1.state;

    ui.p2Hp.style.width = `${p2Pct}%`;
    ui.p2HpDrain.style.width = `${p2Pct}%`;
    ui.p2HpText.textContent = `${Math.ceil(p2.hp)} / ${p2.maxHp} HP`;
    ui.p2Energy.style.width = `${(p2.energy / p2.maxEnergy) * 100}%`;
    ui.p2Energy.classList.toggle('ready', p2.energy >= 85 && !p2.techniqueBurnout);
    ui.p2Energy.classList.toggle('danger', p2.energy <= 15 || p2.techniqueBurnout);
    ui.p2EnergyText.textContent = p2.techniqueBurnout
      ? 'QUEIMADA!'
      : (p2.energy <= 15 ? `PERIGO ${Math.ceil(p2.energy)}` : (p2.energy >= 85 ? 'EXPANSÃO!' : `CE ${Math.floor(p2.energy)}`));
    ui.p2Reserve.textContent = `RES ${Math.floor(p2.reserveEnergy)} · BF ${p2Bf}%`;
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
    const isGogo = dom.owner.id === 'p1';
    const elapsed = dom.maxFrames - dom.framesLeft;

    if (isGogo) {
      drawInfiniteVoidStage(elapsed);
    } else {
      drawMalevolentShrineStage(elapsed);
    }

    // Domain duration bar & title at bottom center
    const primary = isGogo ? '#38bdf8' : '#f43f5e';
    const pct = dom.framesLeft / dom.maxFrames;
    ctx.save();
    ctx.font = 'italic 900 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = primary;
    ctx.fillText(`EXPANSÃO DE DOMÍNIO: ${dom.owner.domainName} (MAGIAS COM ACERTO CERTO)`, CANVAS_W * 0.5, GROUND_Y + 34);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(CANVAS_W * 0.5 - 150, GROUND_Y + 44, 300, 6);
    ctx.fillStyle = primary;
    ctx.fillRect(CANVAS_W * 0.5 - 150, GROUND_Y + 44, 300 * pct, 6);
    ctx.restore();
  }

  function drawInfiniteVoidStage(elapsed) {
    const cx = CANVAS_W * 0.5;
    const cy = 230;
    const t = elapsed * 0.025;

    // Deep cosmic space background
    const sky = ctx.createRadialGradient(cx, cy, 30, cx, cy, 660);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.42, '#070b1a');
    sky.addColorStop(1, '#020308');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Nebula wisps (cyan & violet)
    const neb1 = ctx.createRadialGradient(cx - 240, 160, 10, cx - 240, 160, 260);
    neb1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    neb1.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    const neb2 = ctx.createRadialGradient(cx + 260, 200, 10, cx + 260, 200, 280);
    neb2.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
    neb2.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // Streaming stars radiating in space
    ctx.save();
    for (const st of COSMOS_STARS) {
      const d = ((st.dist + elapsed * st.speed * 1.6) % 540) + 38;
      const sx = cx + Math.cos(st.angle + t * 0.08) * d;
      const sy = cy + Math.sin(st.angle + t * 0.08) * d * 0.65;
      if (sy > GROUND_Y) continue;

      const alpha = Math.min(1, (d - 38) / 140) * 0.9;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = st.hue;
      ctx.beginPath();
      ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
      ctx.fill();

      // Subtle light-speed streak
      ctx.strokeStyle = st.hue;
      ctx.lineWidth = st.size * 0.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - Math.cos(st.angle) * (st.speed * 10), sy - Math.sin(st.angle) * (st.speed * 6.5));
      ctx.stroke();
    }
    ctx.restore();

    // Central Singularity / Black Hole with glowing accretion ring
    ctx.save();
    const glow = ctx.createRadialGradient(cx, cy, 42, cx, cy, 165);
    glow.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
    glow.addColorStop(0.25, 'rgba(56, 189, 248, 0.55)');
    glow.addColorStop(0.6, 'rgba(99, 102, 241, 0.18)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.fill();

    // Tilted accretion disc
    ctx.translate(cx, cy);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 128, 26, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Event horizon (pitch black core)
    ctx.fillStyle = '#020308';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Cosmic glass floor
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, CANVAS_H);
    floor.addColorStop(0, 'rgba(14, 30, 62, 0.88)');
    floor.addColorStop(1, 'rgba(2, 6, 23, 0.98)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();
  }

  function drawMalevolentShrineStage(elapsed) {
    const cx = CANVAS_W * 0.5;

    // Apocalyptic blood-crimson sky
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#090205');
    sky.addColorStop(0.55, '#2b0610');
    sky.addColorStop(1, '#580c19');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // Giant crimson blood moon
    const moonGrad = ctx.createRadialGradient(cx, 200, 15, cx, 200, 155);
    moonGrad.addColorStop(0, 'rgba(254, 205, 211, 0.45)');
    moonGrad.addColorStop(0.5, 'rgba(225, 29, 72, 0.45)');
    moonGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(cx, 200, 155, 0, Math.PI * 2);
    ctx.fill();

    // Dark Cursed Torii / Shrine silhouette in background
    ctx.save();
    ctx.fillStyle = 'rgba(12, 3, 6, 0.85)';
    // Pillars
    ctx.fillRect(cx - 125, 210, 22, GROUND_Y - 210);
    ctx.fillRect(cx + 103, 210, 22, GROUND_Y - 210);
    // Curved top shrine roof
    ctx.beginPath();
    ctx.moveTo(cx - 195, 205);
    ctx.quadraticCurveTo(cx, 175, cx + 195, 205);
    ctx.lineTo(cx + 170, 226);
    ctx.quadraticCurveTo(cx, 204, cx - 170, 226);
    ctx.closePath();
    ctx.fill();
    // Second crossbeam
    ctx.fillRect(cx - 148, 250, 296, 16);
    ctx.restore();

    // Field of dark swords planted in the ground!
    ctx.save();
    for (const sw of SHRINE_SWORDS) {
      ctx.save();
      ctx.translate(sw.x, GROUND_Y + 4);
      ctx.rotate(sw.tilt);
      ctx.globalAlpha = sw.depth;

      // Blade
      ctx.fillStyle = '#11060a';
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-sw.width, 0);
      ctx.lineTo(-sw.width * 0.7, -sw.height);
      ctx.lineTo(0, -sw.height - 14);
      ctx.lineTo(sw.width * 0.7, -sw.height);
      ctx.lineTo(sw.width, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Guard (tsuba) & hilt sticking up
      const guardY = -sw.height + 20;
      ctx.fillStyle = '#881337';
      ctx.fillRect(-sw.width * 2.4, guardY, sw.width * 4.8, 4);
      ctx.fillStyle = '#090205';
      ctx.fillRect(-sw.width * 0.65, guardY - 22, sw.width * 1.3, 22);
      ctx.restore();
    }
    ctx.restore();

    // Flickering black-and-white cursed slash lines across the air
    ctx.save();
    const slashPhase = Math.floor(elapsed / 6);
    for (let i = 0; i < 4; i++) {
      const seed = (slashPhase * 17 + i * 53) % 997;
      const sx = 90 + (seed * 13) % (CANVAS_W - 180);
      const sy = 90 + (seed * 7) % (GROUND_Y - 150);
      const ang = ((seed % 120) - 60) * (Math.PI / 180);
      const len = 65 + (seed % 70);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx - Math.cos(ang) * len, sy - Math.sin(ang) * len);
      ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();

    // Dark blood-stone shrine floor
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, CANVAS_H);
    floor.addColorStop(0, '#360814');
    floor.addColorStop(1, '#0e0206');
    ctx.fillStyle = floor;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();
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
