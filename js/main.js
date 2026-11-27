window.StickFight = window.StickFight || {};

(function (SF) {
  const CANVAS_W = 1100;
  const CANVAS_H = 560;
  const WORLD_W = 2600;
  const GROUND_Y = 472;
  const STAGE_LEFT = 80;
  const STAGE_RIGHT = WORLD_W - 80;
  const FIXED_DT = 1000 / 60;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    p1Name: document.getElementById('p1-name'),
    p1Hp: document.getElementById('p1-hp'),
    p1HpDrain: document.getElementById('p1-hp-drain'),
    p1HpText: document.getElementById('p1-hp-text'),
    p1Energy: document.getElementById('p1-energy'),
    p1EnergyText: document.getElementById('p1-energy-text'),
    p1Reserve: document.getElementById('p1-reserve'),
    p1Status: document.getElementById('p1-status'),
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
    p2Status: document.getElementById('p2-status'),
    p2Stamina: document.getElementById('p2-stamina'),
    p2State: document.getElementById('p2-state'),
    p2Combo: document.getElementById('p2-combo'),
    p2Rounds: document.getElementById('p2-rounds'),

    timer: document.getElementById('timer'),
    roundLabel: document.getElementById('round-label'),
    banner: document.getElementById('banner'),

    cheatInfEnergy: document.getElementById('cheat-inf-energy'),
    btnChars: document.getElementById('btn-chars'),
    btnHitboxes: document.getElementById('btn-hitboxes'),
    btnSound: document.getElementById('btn-sound'),
    btnReset: document.getElementById('btn-reset'),
    modeButtons: document.querySelectorAll('.mode-btn'),

    charOverlay: document.getElementById('char-select-overlay'),
    csP1Grid: document.getElementById('cs-p1-grid'),
    csP2Grid: document.getElementById('cs-p2-grid'),
    csP1Details: document.getElementById('cs-p1-details'),
    csP2Details: document.getElementById('cs-p2-details'),
    csP2Title: document.getElementById('cs-p2-title'),
    btnStartFight: document.getElementById('btn-start-fight'),
  };

  let mode = 'cpu'; // 'cpu' | 'training' | 'pvp'
  let showHitboxes = false;
  let charSelectOpen = false;
  let selectedP1 = 'gogo';
  let selectedP2 = 'subuxa';

  let roundNumber = 1;
  let roundTimer = 99;
  let timerFrames = 0;
  let roundPhase = 'INTRO'; // INTRO | FIGHT | KO
  let phaseTimer = 0;
  let hitstopFrames = 0;
  let shakeMag = 0;
  let trainingRegenDelay = 0;
  let bannerTimer = 0;

  const fx = new SF.EffectsManager();
  const projectiles = new SF.ProjectileManager();
  const obstacles = new SF.ObstacleManager(WORLD_W, GROUND_Y);
  const summons = new SF.SummonManager();
  const domains = new SF.DomainManager();
  const ai = new SF.AIController();

  // Dynamic camera (smooth pan + zoom out as fighters move farther apart!)
  let camX = WORLD_W * 0.5;
  let camZoom = 1.0;

  const p1 = new SF.Fighter({
    id: 'p1',
    charId: selectedP1,
    x: WORLD_W * 0.5 - 180,
    groundY: GROUND_Y,
    stageLeft: STAGE_LEFT,
    stageRight: STAGE_RIGHT,
    facing: 1,
  });

  const p2 = new SF.Fighter({
    id: 'p2',
    charId: selectedP2,
    x: WORLD_W * 0.5 + 180,
    groundY: GROUND_Y,
    stageLeft: STAGE_LEFT,
    stageRight: STAGE_RIGHT,
    facing: -1,
  });

  const keys = Object.create(null);

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return; // Prevent OS key repeat from firing skills repeatedly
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
    if (e.code === 'Backspace' && !charSelectOpen) {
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
  ui.btnChars.addEventListener('click', () => openCharSelect());
  ui.btnStartFight.addEventListener('click', () => {
    closeCharSelect();
    applyCharacterSelection();
    startMatch();
  });

  ui.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      ui.modeButtons.forEach((b) => b.classList.toggle('active', b === btn));
      updateFighterNameLabels();
      startMatch();
    });
  });

  // ===== Character Select UI =====
  function renderCharDetails(container, charId) {
    const c = SF.Characters.getCharacter(charId);
    const caps = c.capabilities;
    const capTag = (label, on) => `<span class="cs-cap${on ? '' : ' off'}">${label}</span>`;
    const cmds = c.commandSummary.map((line) => `<li>• ${line}</li>`).join('');
    container.innerHTML = `
      <div><strong>${c.name}</strong> — <span style="color:${c.accent}">${c.title}</span></div>
      <div style="color:#94a3b8;font-size:0.71rem;margin-top:2px;">Passiva (${c.passiveName}): ${c.passiveDesc}</div>
      <div class="cs-caps">
        ${capTag('Reversa', caps.reversa)}
        ${capTag('Dom. Simples', caps.simpleDomain)}
        ${capTag(c.domain && c.domain.incomplete ? 'Exp. Incompleta' : 'Expansão', caps.expandDomain)}
        ${capTag('Ultimato', caps.ultimate)}
      </div>
      <ul class="cs-cmds">${cmds}</ul>
    `;
  }

  function buildCharGrid(gridEl, currentId, onPick) {
    gridEl.innerHTML = '';
    for (const id of SF.Characters.ROSTER_ORDER) {
      const c = SF.Characters.getCharacter(id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'cs-card' + (id === currentId ? ' selected' : '');
      card.innerHTML = `
        <div class="cs-card-dot" style="background:${c.accent}"></div>
        <div class="cs-card-name">${c.name}</div>
      `;
      card.addEventListener('click', () => onPick(id));
      gridEl.appendChild(card);
    }
  }

  function refreshCharSelect() {
    ui.csP2Title.textContent = mode === 'pvp' ? 'JOGADOR 2' : (mode === 'training' ? 'BONECO DE TREINO' : 'CPU');
    buildCharGrid(ui.csP1Grid, selectedP1, (id) => {
      selectedP1 = id;
      refreshCharSelect();
    });
    buildCharGrid(ui.csP2Grid, selectedP2, (id) => {
      selectedP2 = id;
      refreshCharSelect();
    });
    renderCharDetails(ui.csP1Details, selectedP1);
    renderCharDetails(ui.csP2Details, selectedP2);
  }

  function openCharSelect() {
    charSelectOpen = true;
    for (const k in keys) keys[k] = false;
    refreshCharSelect();
    ui.charOverlay.classList.add('open');
  }

  function closeCharSelect() {
    charSelectOpen = false;
    ui.charOverlay.classList.remove('open');
  }

  function applyCharacterSelection() {
    const mirror = selectedP1 === selectedP2;
    p1.setCharacter(selectedP1, false);
    p2.setCharacter(selectedP2, mirror); // Alternate palette for mirror matches!
    updateFighterNameLabels();
  }

  function updateFighterNameLabels() {
    ui.p1Name.textContent = `P1 — ${p1.name}`;
    ui.p1Name.style.color = p1.accent;
    if (mode === 'cpu') ui.p2Name.textContent = `CPU — ${p2.name}`;
    else if (mode === 'training') ui.p2Name.textContent = `${p2.name} (TREINO)`;
    else ui.p2Name.textContent = `P2 — ${p2.name}`;
    ui.p2Name.style.color = p2.accent;
  }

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
    obstacles.reset();
    summons.clear();
    domains.clear();
    ai.reset();
    camX = WORLD_W * 0.5;
    camZoom = 1.0;
    hitstopFrames = 0;
    shakeMag = 0;
    roundTimer = 99;
    timerFrames = 0;
    trainingRegenDelay = 0;

    if (mode === 'training') {
      roundPhase = 'FIGHT';
      phaseTimer = 0;
      p1.energy = 100;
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
    const p1Hit = p1.getActiveHit();
    const p2Hit = p2.getActiveHit();
    const p1Hurt = p1.getHurtbox();
    const p2Hurt = p2.getHurtbox();

    const p1SureHit = domains.hasSureHit(p1, p2);
    const p2SureHit = domains.hasSureHit(p2, p1);

    let maxHitstop = 0;
    let maxShake = 0;

    if (p1Hit && boxesOverlap(p1Hit.box, p2Hurt)) {
      const res = p2.receiveHit(p1Hit.hitData, p1, fx, p1SureHit, p1Hit.reinforced);
      if (res) {
        p1.markHitResolved(p1Hit.hitIndex, res.blocked);
        domains.onFighterDamaged(p2, res.damageDealt || 0, fx);
        maxHitstop = Math.max(maxHitstop, res.hitstop);
        maxShake = Math.max(maxShake, res.shake);
        trainingRegenDelay = 90;
      }
    }

    if (p2Hit && boxesOverlap(p2Hit.box, p1Hurt)) {
      const res = p1.receiveHit(p2Hit.hitData, p2, fx, p2SureHit, p2Hit.reinforced);
      if (res) {
        p2.markHitResolved(p2Hit.hitIndex, res.blocked);
        domains.onFighterDamaged(p1, res.damageDealt || 0, fx);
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
    domains.clear();

    const suffix = reason ? `${reason}! ` : '';

    if (winner === p1) {
      p1.roundsWon++;
      showBanner(p1.roundsWon >= 2 ? `${p1.name} VENCEU!` : `${suffix}K.O.`);
    } else if (winner === p2) {
      p2.roundsWon++;
      showBanner(p2.roundsWon >= 2 ? `${p2.name} VENCEU!` : `${suffix}K.O.`);
    } else {
      showBanner('EMPATE!');
    }
    updateRoundDots();
  }

  function stepSimulation() {
    if (charSelectOpen) return;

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

    p1.setInput(SF.Input.readPlayer('p1', keys));
    if (mode === 'pvp') {
      p2.setInput(SF.Input.readPlayer('p2', keys));
    } else {
      p2.setInput(ai.getInput(p2, p1, mode, domains));
    }

    if (ui.cheatInfEnergy && ui.cheatInfEnergy.checked) {
      p1.energy = p1.maxEnergy;
      p1.reserveEnergy = p1.maxReserve;
      p2.energy = p2.maxEnergy;
      p2.reserveEnergy = p2.maxReserve;
    }

    p1.update(p2, fx, projectiles, summons, domains, allowControl);
    p2.update(p1, fx, projectiles, summons, domains, allowControl);

    if (ui.cheatInfEnergy && ui.cheatInfEnergy.checked) {
      p1.energy = p1.maxEnergy;
      p1.reserveEnergy = p1.maxReserve;
      p2.energy = p2.maxEnergy;
      p2.reserveEnergy = p2.maxReserve;
    }

    // Check Domain Expansion activations (handles simultaneous same-frame activation cleanly!)
    if (p1.wantsDomainExpansion) {
      p1.wantsDomainExpansion = false;
      const dRes = domains.activate(p1, fx, showBanner);
      hitstopFrames = Math.max(hitstopFrames, dRes.hitstop);
      shakeMag = Math.max(shakeMag, dRes.shake);
    }
    if (p2.wantsDomainExpansion) {
      p2.wantsDomainExpansion = false;
      const dRes = domains.activate(p2, fx, showBanner);
      hitstopFrames = Math.max(hitstopFrames, dRes.hitstop);
      shakeMag = Math.max(shakeMag, dRes.shake);
    }

    resolvePushboxes();
    if (roundPhase === 'FIGHT') {
      resolveCombat();

      const prevP1Hp = p1.hp;
      const prevP2Hp = p2.hp;
      const projRes = projectiles.update(p1, p2, fx, WORLD_W, obstacles);
      if (projRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, projRes.hitstop);
      if (projRes.shake > 0) shakeMag = Math.max(shakeMag, projRes.shake);

      const obRes = obstacles.update(p1, p2, fx, domains);
      if (obRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, obRes.hitstop);
      if (obRes.shake > 0) shakeMag = Math.max(shakeMag, obRes.shake);

      const sumRes = summons.update(p1, p2, fx, projectiles, GROUND_Y, STAGE_LEFT, STAGE_RIGHT);
      if (sumRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, sumRes.hitstop);
      if (sumRes.shake > 0) shakeMag = Math.max(shakeMag, sumRes.shake);

      // Track projectile/summon damage for Domain Clash integrity
      if (p1.hp < prevP1Hp) domains.onFighterDamaged(p1, prevP1Hp - p1.hp, fx);
      if (p2.hp < prevP2Hp) {
        domains.onFighterDamaged(p2, prevP2Hp - p2.hp, fx);
        trainingRegenDelay = 90;
      }

      domains.update(p1, p2, fx, roundPhase);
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
      if (!p1.simpleDomainActive && !domains.hasActiveDomain(p1)) {
        p1.energy = Math.min(p1.maxEnergy, p1.energy + 0.18);
      }
    } else if (roundPhase === 'FIGHT') {
      const p1Dead = p1.hp <= 0 || p1.energy <= 0;
      const p2Dead = p2.hp <= 0 || p2.energy <= 0;
      if (p1Dead && p2Dead) finishRound(null);
      else if (p2Dead) finishRound(p1, p2.energy <= 0 ? 'EXAUSTÃO' : '');
      else if (p1Dead) finishRound(p2, p1.energy <= 0 ? 'EXAUSTÃO' : '');
    }

    // Update dynamic camera: zooms out smoothly as fighters move apart!
    const dist = Math.abs(p1.x - p2.x);
    const desiredZoom = Math.max(0.44, Math.min(1.04, 820 / (dist + 380)));
    camZoom += (desiredZoom - camZoom) * 0.1;

    const halfViewW = (CANVAS_W * 0.5) / camZoom;
    let desiredCamX = (p1.x + p2.x) * 0.5;
    if (halfViewW * 2 >= WORLD_W) {
      desiredCamX = WORLD_W * 0.5;
    } else {
      desiredCamX = Math.max(halfViewW, Math.min(WORLD_W - halfViewW, desiredCamX));
    }
    camX += (desiredCamX - camX) * 0.14;

    fx.update();
    syncHud();
  }

  function updateStatusPill(el, fighter) {
    if (fighter.soulDebuffFrames > 0) {
      el.textContent = '-50% CURA';
      el.className = 'status-pill warn';
      return;
    }
    if (fighter.charId === 'megumi') {
      const count = summons.countByOwner(fighter);
      const maxS = domains.getMaxSummons(fighter);
      el.textContent = `INV ${count}/${maxS}`;
      el.className = 'status-pill' + (count === 0 ? ' dim' : '');
      return;
    }
    if (fighter.charDef.capabilities.ultimate) {
      el.textContent = fighter.ultimateUsed ? 'ULT 0/1' : 'ULT 1/1';
      el.className = 'status-pill' + (fighter.ultimateUsed ? ' dim' : '');
      return;
    }
    el.textContent = fighter.charDef.passiveName.slice(0, 8).toUpperCase();
    el.className = 'status-pill dim';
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
    ui.p1Energy.classList.toggle('ready', p1.charDef.capabilities.expandDomain && p1.energy >= 45 && !p1.techniqueBurnout);
    ui.p1Energy.classList.toggle('danger', p1.energy <= 15 || p1.techniqueBurnout);
    ui.p1EnergyText.textContent = p1.techniqueBurnout
      ? 'QUEIMADA!'
      : (p1.energy <= 15 ? `PERIGO ${Math.ceil(p1.energy)}` : (domains.hasActiveDomain(p1) ? `DOM ${Math.floor(p1.energy)}` : `CE ${Math.floor(p1.energy)}`));
    ui.p1Reserve.textContent = `RES ${Math.floor(p1.reserveEnergy)} · BF ${p1Bf}%`;
    ui.p1Reserve.classList.toggle('empty', p1.reserveEnergy <= 0);
    updateStatusPill(ui.p1Status, p1);
    ui.p1Stamina.style.width = `${(p1.stamina / p1.maxStamina) * 100}%`;
    ui.p1State.textContent = p1.currentMove ? p1.currentMove.name : p1.state;

    ui.p2Hp.style.width = `${p2Pct}%`;
    ui.p2HpDrain.style.width = `${p2Pct}%`;
    ui.p2HpText.textContent = `${Math.ceil(p2.hp)} / ${p2.maxHp} HP`;
    ui.p2Energy.style.width = `${(p2.energy / p2.maxEnergy) * 100}%`;
    ui.p2Energy.classList.toggle('ready', p2.charDef.capabilities.expandDomain && p2.energy >= 45 && !p2.techniqueBurnout);
    ui.p2Energy.classList.toggle('danger', p2.energy <= 15 || p2.techniqueBurnout);
    ui.p2EnergyText.textContent = p2.techniqueBurnout
      ? 'QUEIMADA!'
      : (p2.energy <= 15 ? `PERIGO ${Math.ceil(p2.energy)}` : (domains.hasActiveDomain(p2) ? `DOM ${Math.floor(p2.energy)}` : `CE ${Math.floor(p2.energy)}`));
    ui.p2Reserve.textContent = `RES ${Math.floor(p2.reserveEnergy)} · BF ${p2Bf}%`;
    ui.p2Reserve.classList.toggle('empty', p2.reserveEnergy <= 0);
    updateStatusPill(ui.p2Status, p2);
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

  function drawBaseWorldStage() {
    // Wide 2600px urban night arena sky
    const sky = ctx.createLinearGradient(0, -400, 0, GROUND_Y);
    sky.addColorStop(0, '#0d111b');
    sky.addColorStop(0.65, '#191f2f');
    sky.addColorStop(1, '#232a3e');
    ctx.fillStyle = sky;
    ctx.fillRect(-600, -600, WORLD_W + 1200, GROUND_Y + 600);

    // Distant city buildings / dojo silhouettes across 2600px
    ctx.fillStyle = 'rgba(10, 13, 22, 0.55)';
    for (let x = 60; x < WORLD_W; x += 190) {
      const bh = 140 + ((x * 37) % 190);
      const bw = 95 + ((x * 13) % 65);
      ctx.fillRect(x, GROUND_Y - bh, bw, bh);
    }

    // Horizon molding
    ctx.fillStyle = '#121621';
    ctx.fillRect(-600, GROUND_Y - 22, WORLD_W + 1200, 22);

    // Asphalt / dojo street floor
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 320);
    floor.addColorStop(0, '#262e42');
    floor.addColorStop(1, '#111520');
    ctx.fillStyle = floor;
    ctx.fillRect(-600, GROUND_Y, WORLD_W + 1200, 400);

    // Distance markers along the 2600px floor
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    for (let x = 100; x <= WORLD_W - 100; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x + (x - WORLD_W * 0.5) * 0.14, GROUND_Y + 140);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-600, GROUND_Y);
    ctx.lineTo(WORLD_W + 600, GROUND_Y);
    ctx.stroke();

    // Arena edge wall markers
    ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.fillRect(STAGE_LEFT - 4, GROUND_Y - 120, 8, 120);
    ctx.fillRect(STAGE_RIGHT - 4, GROUND_Y - 120, 8, 120);
  }

  function render() {
    ctx.save();
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Screen shake
    if (shakeMag > 0) {
      const sx = (Math.random() - 0.5) * shakeMag * 2;
      const sy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // Apply dynamic camera transform anchored at ground horizon!
    ctx.save();
    const anchorY = GROUND_Y;
    ctx.translate(CANVAS_W * 0.5, anchorY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -anchorY);

    // Draw base stage unless replaced by a Closed Domain / Clash
    const replacedSky = domains.hasAny() && (domains.isClashing() || !domains.getDominantEntry().isOpen);
    if (!replacedSky) {
      drawBaseWorldStage();
    }
    domains.drawWorldStage(ctx, WORLD_W, CANVAS_H, GROUND_Y);

    // Draw destructible Cars & Rocks
    obstacles.draw(ctx);

    summons.draw(ctx, showHitboxes);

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

    // Screen-space Domain HUD banner/integrity bars
    domains.drawHudOverlay(ctx, CANVAS_W, CANVAS_H);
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

  applyCharacterSelection();
  startMatch();
  requestAnimationFrame(loop);
})(window.StickFight);
