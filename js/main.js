window.StickFight = window.StickFight || {};

(function (SF) {
  const CANVAS_W = 1100;
  const CANVAS_H = 560;
  const WORLD_W = 4000;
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
    btnPause: document.getElementById('btn-pause'),
    btnReset: document.getElementById('btn-reset'),
    modeButtons: document.querySelectorAll('.mode-btn'),
    cpuDifficulty: document.getElementById('cpu-difficulty'),

    charOverlay: document.getElementById('char-select-overlay'),
    csP1Grid: document.getElementById('cs-p1-grid'),
    csP2Grid: document.getElementById('cs-p2-grid'),
    csP1Preview: document.getElementById('cs-p1-preview'),
    csP2Preview: document.getElementById('cs-p2-preview'),
    csP1Stats: document.getElementById('cs-p1-stats'),
    csP2Stats: document.getElementById('cs-p2-stats'),
    csP1Details: document.getElementById('cs-p1-details'),
    csP2Details: document.getElementById('cs-p2-details'),
    csP2Title: document.getElementById('cs-p2-title'),
    btnStartFight: document.getElementById('btn-start-fight'),
    matchResultOverlay: document.getElementById('match-result-overlay'),
    mrTitle: document.getElementById('mr-title'),
    mrScore: document.getElementById('mr-score'),
    mrSub: document.getElementById('mr-sub'),
    btnBackMenu: document.getElementById('btn-back-menu'),
    btnTutP1: document.getElementById('btn-tut-p1'),
    btnTutP2: document.getElementById('btn-tut-p2'),
    tutOverlay: document.getElementById('char-tutorial-overlay'),
    tutCharTitle: document.getElementById('tut-char-title'),
    tutCharGuide: document.getElementById('tut-char-guide'),
    tutCharSelect: document.getElementById('tut-char-select'),
    btnTutClose: document.getElementById('btn-tut-close'),
    tutKeysBar: document.getElementById('tut-keys-bar'),
    tutCanvas: document.getElementById('tut-canvas'),
    tutCaption: document.getElementById('tut-caption'),
    tutMovesList: document.getElementById('tut-moves-list'),

    onlineBadge: document.getElementById('online-ping-badge'),
    onlineOverlay: document.getElementById('online-overlay'),
    btnOnlineCreate: document.getElementById('btn-online-create'),
    onlineRoomBox: document.getElementById('online-room-box'),
    onlineRoomCode: document.getElementById('online-room-code'),
    btnOnlineCopy: document.getElementById('btn-online-copy'),
    onlineJoinInput: document.getElementById('online-join-input'),
    btnOnlineJoin: document.getElementById('btn-online-join'),
    onlineStatusText: document.getElementById('online-status-text'),
    onlinePingText: document.getElementById('online-ping-text'),
    btnOnlineDisconnect: document.getElementById('btn-online-disconnect'),
    btnOnlineClose: document.getElementById('btn-online-close'),
  };

  let mode = 'cpu'; // 'cpu' | 'tower' | 'training' | 'pvp' | 'online'
  let showHitboxes = false;
  let charSelectOpen = false;
  let onlineOpen = false;
  let tutOpen = false;
  let tutCharId = 'gogo';
  let tutMoveIdx = 0;
  let matchResultOpen = false;
  let matchResultTimer = 0;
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
  const entities = new SF.EntityManager();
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
    // Allow typing room code inside the Online input field
    if (document.activeElement === ui.onlineJoinInput) {
      if (e.code === 'Enter') {
        e.preventDefault();
        if (ui.btnOnlineJoin) ui.btnOnlineJoin.click();
      }
      return;
    }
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
    if (e.code === 'KeyP' && !charSelectOpen && !matchResultOpen) {
      e.preventDefault();
      togglePause();
      return;
    }
    if (e.code === 'Backspace' && !charSelectOpen) {
      e.preventDefault();
      startMatch();
      return;
    }
    if (e.code === 'Escape' && tutOpen) {
      e.preventDefault();
      closeTutorial();
      return;
    }
    if (e.code === 'Enter' && matchResultOpen) {
      e.preventDefault();
      returnToMenuFromResult();
      return;
    }
    if (e.code === 'Enter' && charSelectOpen) {
      e.preventDefault();
      ui.btnStartFight.click();
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    keys[e.code] = true;

    // Guest sends input immediately on keydown for crisp low-latency response!
    if (mode === 'online' && net && net.isGuest() && net.isConnected() && !charSelectOpen && !onlineOpen) {
      sendGuestInput();
    }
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

  let paused = false;

  function setPaused(next) {
    paused = Boolean(next);
    if (ui.btnPause) {
      ui.btnPause.textContent = paused ? 'Retomar [P]' : 'Pausar [P]';
      ui.btnPause.classList.toggle('active', paused);
    }
    if (paused) {
      showBanner('PAUSADO');
    } else if (roundPhase === 'FIGHT') {
      showBanner('');
    }
  }

  function togglePause() {
    if (charSelectOpen || matchResultOpen) return;
    setPaused(!paused);
  }

  function toggleSound() {
    const on = SF.Sound.toggle();
    ui.btnSound.textContent = on ? 'Som: ON' : 'Som: OFF';
  }

  ui.btnHitboxes.addEventListener('click', toggleHitboxes);
  ui.btnSound.addEventListener('click', toggleSound);
  if (ui.btnPause) ui.btnPause.addEventListener('click', togglePause);
  ui.btnReset.addEventListener('click', () => {
    if (mode === 'tower') startTowerRun();
    else startMatch();
  });
  ui.btnChars.addEventListener('click', () => openCharSelect());
  ui.btnStartFight.addEventListener('click', () => {
    if (mode === 'online' && net && net.isConnected()) {
      if (net.isGuest()) {
        // Only Host starts the match; notify Host that Guest is ready
        net.send({ t: 'ready', p2: selectedP2 });
        return;
      }
      closeCharSelect();
      applyCharacterSelection();
      startMatch();
      net.send({ t: 'start', p1: selectedP1, p2: selectedP2 });
      return;
    }
    closeCharSelect();
    if (mode === 'tower') {
      startTowerRun();
    } else {
      applyCharacterSelection();
      startMatch();
    }
  });

  if (ui.cpuDifficulty) {
    ai.setDifficulty(ui.cpuDifficulty.value);
    ui.cpuDifficulty.addEventListener('change', () => {
      ai.setDifficulty(ui.cpuDifficulty.value);
      if (charSelectOpen) refreshCharSelect();
    });
  }

  ui.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode;
      if (mode === 'online' && nextMode !== 'online' && net && (net.connected || net.role)) {
        net.disconnect();
      }
      mode = nextMode;
      ui.modeButtons.forEach((b) => b.classList.toggle('active', b === btn));
      if (ui.cpuDifficulty) ui.cpuDifficulty.disabled = mode !== 'cpu';
      if (mode !== 'tower' && ui.cpuDifficulty) {
        ai.setDifficulty(ui.cpuDifficulty.value);
      }
      updateFighterNameLabels();
      if (mode === 'online') {
        openOnlineOverlay();
        return;
      }
      closeOnlineOverlay();
      if (charSelectOpen) {
        refreshCharSelect();
      } else if (mode === 'tower') {
        startTowerRun();
      } else {
        startMatch();
      }
    });
  });

  // ===== Character Select UI =====
  function renderCharStats(container, charId, isAlt = false) {
    const c = SF.Characters.getCharacter(charId);
    const accent = isAlt ? c.altAccent : c.accent;
    const pct = (val, max) => Math.max(8, Math.min(100, Math.round((val / max) * 100)));

    const speedPct = pct(c.stats.walkFwd, 6.6);
    const powerPct = pct(c.stats.meleeMult, 1.20);
    const staminaPct = pct(c.stats.staminaRegen, 0.68);
    const hasBF = c.capabilities.blackFlash !== false && c.blackFlash.max > 0;
    const bfPct = hasBF ? pct(c.blackFlash.max, 0.8) : 0;

    const domainText = c.domain
      ? `<span>Domínio: <strong>${c.domain.name}</strong></span><span>${c.domain.incomplete ? 'Incompleto' : 'Completo'} · Int ${c.domain.integrity}</span>`
      : `<span>Domínio: Sem Expansão</span><span>—</span>`;

    container.innerHTML = `
      <div class="cs-char-head">
        <span class="cs-char-name" style="color:${accent}">${c.name}</span>
        <span class="cs-char-title" style="color:${accent}">${c.title}</span>
      </div>
      <div class="cs-passive"><strong>Passiva (${c.passiveName}):</strong> ${c.passiveDesc}</div>
      <div class="cs-stat-list">
        <div class="cs-stat-row">
          <span class="cs-stat-label">Velocidade</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${speedPct}%;background:${accent}"></div></div>
          <span class="cs-stat-val">${c.stats.walkFwd.toFixed(1)} / ${c.stats.walkBack.toFixed(1)}</span>
        </div>
        <div class="cs-stat-row">
          <span class="cs-stat-label">Força Física</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${powerPct}%;background:${accent}"></div></div>
          <span class="cs-stat-val">${Math.round(c.stats.meleeMult * 100)}%</span>
        </div>
        <div class="cs-stat-row">
          <span class="cs-stat-label">Vigor</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${staminaPct}%;background:${accent}"></div></div>
          <span class="cs-stat-val">${c.stats.staminaRegen.toFixed(2)}/f</span>
        </div>
        <div class="cs-stat-row">
          <span class="cs-stat-label">Black Flash</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${bfPct}%;background:${accent}"></div></div>
          <span class="cs-stat-val">${hasBF ? `${Math.round(c.blackFlash.base * 100)}%→${Math.round(c.blackFlash.max * 100)}%` : 'Não possui'}</span>
        </div>
      </div>
      <div class="cs-domain-pill${c.domain ? '' : ' none'}">${domainText}</div>
    `;
  }

  function renderCharDetails(container, charId) {
    const c = SF.Characters.getCharacter(charId);
    const caps = c.capabilities;
    const capTag = (label, on) => `<span class="cs-cap${on ? '' : ' off'}">${label}</span>`;
    const cmds = c.commandSummary.map((line) => `<li>• ${line}</li>`).join('');
    const defLabel = caps.hollowWickerBasket ? 'Cesto de Vime' : (caps.domainAmplification ? 'Amplificação' : 'Dom. Simples');
    const defOn = Boolean(caps.simpleDomain || caps.hollowWickerBasket || caps.domainAmplification);
    const ultLabel = caps.transformation ? 'Transformação' : 'Ultimato';
    const ultOn = Boolean(caps.ultimate || caps.transformation);
    container.innerHTML = `
      <div class="cs-caps">
        ${capTag(caps.hasCursedEnergy === false ? 'Sem CE' : 'Energia CE', caps.hasCursedEnergy !== false)}
        ${capTag(caps.autoRegen ? 'Regen Auto' : 'Reversa (RCT)', Boolean(caps.reversa || caps.autoRegen))}
        ${capTag(defLabel, defOn)}
        ${capTag(c.domain && c.domain.incomplete ? 'Exp. Incompleta' : 'Expansão', caps.expandDomain)}
        ${capTag(ultLabel, ultOn)}
      </div>
      <ul class="cs-cmds">${cmds}</ul>
    `;
  }

  function getPreviewPose(charId, t) {
    const L = SF.Poses.LIBRARY;
    const wave = 0.5 + 0.5 * Math.sin(t * 2.6);
    if (charId === 'gogo') return SF.Poses.lerpPose(L.idle, L.castPose, 0.52 + 0.14 * wave);
    if (charId === 'subuxa') return SF.Poses.lerpPose(L.idle, L.hookWindup, 0.62 + 0.16 * wave);
    if (charId === 'itadori') return SF.Poses.lerpPose(L.jabWindup, L.uppercutWindup, 0.25 + 0.22 * wave);
    if (charId === 'todo') return SF.Poses.lerpPose(L.idle, L.domainSign, 0.58 + 0.16 * wave);
    if (charId === 'kashimo') return SF.Poses.lerpPose(L.idle, L.heavyStraightWindup, 0.45 + 0.18 * wave);
    if (charId === 'choso') return SF.Poses.lerpPose(L.idle, L.bowDrawPose, 0.55 + 0.15 * wave);
    if (charId === 'higuruma') return SF.Poses.lerpPose(L.idle, L.heavyWindup, 0.40 + 0.16 * wave);
    if (charId === 'hakari') return SF.Poses.lerpPose(L.jabActive, L.domainSign, 0.40 + 0.20 * wave);
    if (charId === 'toji') return SF.Poses.lerpPose(L.dashFwd, L.hookWindup, 0.50 + 0.16 * wave);
    // megumi
    return SF.Poses.lerpPose(L.crouch, L.castPose, 0.42 + 0.14 * wave);
  }

  function drawCharPreview(canvasEl, charId, facing, isAlt, nowMs) {
    if (!canvasEl) return;
    const pctx = canvasEl.getContext('2d');
    const w = canvasEl.width;
    const h = canvasEl.height;
    const t = nowMs * 0.001;
    const c = SF.Characters.getCharacter(charId);
    const bodyColor = isAlt ? c.altColor : c.color;
    const accent = isAlt ? c.altAccent : c.accent;

    pctx.clearRect(0, 0, w, h);

    // Subtle radial energy backdrop
    const bgGrad = pctx.createRadialGradient(w * 0.5, h * 0.56, 8, w * 0.5, h * 0.56, 95);
    bgGrad.addColorStop(0, `${accent}33`);
    bgGrad.addColorStop(0.6, `${accent}0f`);
    bgGrad.addColorStop(1, 'rgba(11, 14, 23, 0)');
    pctx.fillStyle = bgGrad;
    pctx.fillRect(0, 0, w, h);

    const baseX = w * 0.5;
    const baseY = 168;

    // Ground energy pedestal
    pctx.save();
    pctx.fillStyle = `${accent}29`;
    pctx.beginPath();
    pctx.ellipse(baseX, baseY + 3, 52, 10, 0, 0, Math.PI * 2);
    pctx.fill();
    pctx.strokeStyle = `${accent}88`;
    pctx.lineWidth = 1.5;
    pctx.beginPath();
    pctx.ellipse(baseX, baseY + 3, 40 + Math.sin(t * 3) * 3, 7, 0, 0, Math.PI * 2);
    pctx.stroke();
    pctx.restore();

    const pose = getPreviewPose(charId, t);
    const joints = SF.Poses.computeJoints(pose, baseX, baseY, facing);

    // Background character-specific aura/effects (behind skeleton)
    pctx.save();
    if (charId === 'gogo') {
      // Infinity barrier concentric rings
      for (let i = 0; i < 2; i++) {
        const pulse = ((t * 0.7 + i * 0.5) % 1);
        pctx.strokeStyle = accent;
        pctx.globalAlpha = (1 - pulse) * 0.45;
        pctx.lineWidth = 1.8;
        pctx.beginPath();
        pctx.arc(joints.shoulder.x, joints.shoulder.y + 8, 28 + pulse * 44, 0, Math.PI * 2);
        pctx.stroke();
      }
    } else if (charId === 'megumi') {
      // Ten Shadows dark pool + rising tendrils
      pctx.fillStyle = 'rgba(5, 10, 15, 0.85)';
      pctx.beginPath();
      pctx.ellipse(baseX, baseY + 3, 58, 12, 0, 0, Math.PI * 2);
      pctx.fill();
      pctx.strokeStyle = accent;
      pctx.lineWidth = 2.2;
      for (let i = -2; i <= 2; i++) {
        const ox = baseX + i * 18;
        const rise = 24 + ((t * 28 + Math.abs(i) * 19) % 45);
        pctx.globalAlpha = 0.65 - rise / 80;
        pctx.beginPath();
        pctx.moveTo(ox, baseY);
        pctx.quadraticCurveTo(ox + Math.sin(t * 4 + i) * 10, baseY - rise * 0.5, ox - Math.cos(t * 3 + i) * 7, baseY - rise);
        pctx.stroke();
      }
    } else if (charId === 'todo') {
      // Boogie Woogie spatial swap rings
      for (let i = 0; i < 2; i++) {
        const pulse = ((t * 0.9 + i * 0.5) % 1);
        pctx.strokeStyle = i === 0 ? accent : '#34d399';
        pctx.globalAlpha = (1 - pulse) * 0.55;
        pctx.lineWidth = 2;
        pctx.beginPath();
        pctx.ellipse(joints.fHand.x, joints.fHand.y, 12 + pulse * 42, 6 + pulse * 20, 0.25 * facing, 0, Math.PI * 2);
        pctx.stroke();
      }
    } else if (charId === 'subuxa') {
      // Malevolent slash arcs
      for (let i = 0; i < 3; i++) {
        const phase = (t * 1.4 + i * 0.33) % 1;
        pctx.globalAlpha = Math.sin(phase * Math.PI) * 0.7;
        pctx.strokeStyle = i % 2 === 0 ? accent : '#09090b';
        pctx.lineWidth = i % 2 === 0 ? 2.5 : 4;
        const ang = -0.6 + i * 0.55;
        pctx.beginPath();
        pctx.arc(joints.shoulder.x, joints.shoulder.y + 6, 44 + i * 9, ang, ang + 1.1);
        pctx.stroke();
      }
    } else if (charId === 'itadori') {
      // Divergent kinetic aura
      pctx.strokeStyle = accent;
      pctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 5);
      pctx.lineWidth = 2;
      pctx.beginPath();
      pctx.arc(joints.fHand.x, joints.fHand.y, 14 + Math.sin(t * 6) * 4, 0, Math.PI * 2);
      pctx.stroke();
    }
    pctx.restore();

    // Flowing headband / energy ribbon trail
    const trail = [];
    for (let i = 0; i < 5; i++) {
      trail.push({
        x: joints.head.x - facing * (6 + i * 7),
        y: joints.head.y - 2 + Math.sin(t * 7 - i * 0.9) * (2 + i * 0.8),
      });
    }

    // Draw articulated stickman in fighting stance
    SF.Poses.drawSkeleton(pctx, joints, bodyColor, 6.2, false, accent, trail, charId, facing);

    // Foreground character-specific effects (in front of skeleton)
    pctx.save();
    if (charId === 'gogo') {
      // Orbiting Blue & Red cursed orbs
      const orbitA = t * 2.8;
      const blueX = joints.fHand.x + Math.cos(orbitA) * 14;
      const blueY = joints.fHand.y + Math.sin(orbitA) * 8;
      const redX = joints.bHand.x + Math.cos(orbitA + Math.PI) * 13;
      const redY = joints.bHand.y + Math.sin(orbitA + Math.PI) * 8;

      for (const orb of [{ x: blueX, y: blueY, col: '#38bdf8' }, { x: redX, y: redY, col: '#ef4444' }]) {
        const g = pctx.createRadialGradient(orb.x, orb.y, 1, orb.x, orb.y, 13);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, orb.col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        pctx.fillStyle = g;
        pctx.beginPath();
        pctx.arc(orb.x, orb.y, 13, 0, Math.PI * 2);
        pctx.fill();
      }
    } else if (charId === 'itadori') {
      // Crackling Black Flash red/black lightning sparks on front fist
      for (let i = 0; i < 4; i++) {
        const a = t * 8 + i * 1.57;
        const r1 = 8;
        const r2 = 22 + (i % 2) * 8;
        pctx.strokeStyle = i % 2 === 0 ? '#ef4444' : '#09090b';
        pctx.lineWidth = i % 2 === 0 ? 2 : 3;
        pctx.beginPath();
        pctx.moveTo(joints.fHand.x + Math.cos(a) * r1, joints.fHand.y + Math.sin(a) * r1);
        pctx.lineTo(joints.fHand.x + Math.cos(a + 0.3) * (r1 + 8), joints.fHand.y + Math.sin(a + 0.3) * (r1 + 8));
        pctx.lineTo(joints.fHand.x + Math.cos(a - 0.1) * r2, joints.fHand.y + Math.sin(a - 0.1) * r2);
        pctx.stroke();
      }
    } else if (charId === 'subuxa') {
      // Rising crimson embers
      for (let i = 0; i < 6; i++) {
        const progress = (t * 0.9 + i * 0.17) % 1;
        const ex = baseX + Math.sin(i * 2.1 + t * 2) * 42;
        const ey = baseY - progress * 125;
        pctx.globalAlpha = (1 - progress) * 0.85;
        pctx.fillStyle = i % 2 === 0 ? accent : '#f97316';
        pctx.beginPath();
        pctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        pctx.fill();
      }
    } else if (charId === 'todo') {
      // Bright clap spark between hands
      const cx = (joints.fHand.x + joints.bHand.x) * 0.5;
      const cy = (joints.fHand.y + joints.bHand.y) * 0.5;
      const sparkR = 6 + Math.abs(Math.sin(t * 5)) * 7;
      pctx.strokeStyle = '#e0e7ff';
      pctx.lineWidth = 2;
      pctx.beginPath();
      pctx.moveTo(cx - sparkR, cy);
      pctx.lineTo(cx + sparkR, cy);
      pctx.moveTo(cx, cy - sparkR);
      pctx.lineTo(cx, cy + sparkR);
      pctx.stroke();
    } else if (charId === 'megumi') {
      // Floating shadow wisps
      for (let i = 0; i < 5; i++) {
        const progress = (t * 0.75 + i * 0.2) % 1;
        const wx = baseX + Math.cos(i * 1.9 + t * 2.5) * 36;
        const wy = baseY - 12 - progress * 105;
        pctx.globalAlpha = (1 - progress) * 0.8;
        pctx.fillStyle = accent;
        pctx.beginPath();
        pctx.arc(wx, wy, 2.5, 0, Math.PI * 2);
        pctx.fill();
      }
    } else if (charId === 'kashimo') {
      for (let i = 0; i < 4; i++) {
        const a = t * 7 + i * 1.57;
        pctx.strokeStyle = '#67e8f9';
        pctx.lineWidth = 2;
        pctx.beginPath();
        pctx.moveTo(joints.fHand.x + Math.cos(a) * 8, joints.fHand.y + Math.sin(a) * 8);
        pctx.lineTo(joints.fHand.x + Math.cos(a + 0.35) * 20, joints.fHand.y + Math.sin(a + 0.35) * 20);
        pctx.stroke();
      }
    } else if (charId === 'choso') {
      for (let i = 0; i < 3; i++) {
        const a = t * 2.4 + (i * Math.PI * 2) / 3;
        const ox = baseX + Math.cos(a) * 42;
        const oy = baseY - 62 + Math.sin(a) * 18;
        pctx.fillStyle = '#dc2626';
        pctx.beginPath();
        pctx.arc(ox, oy, 6, 0, Math.PI * 2);
        pctx.fill();
      }
    } else if (charId === 'higuruma') {
      pctx.strokeStyle = '#facc15';
      pctx.lineWidth = 1.8;
      pctx.globalAlpha = 0.55;
      pctx.beginPath();
      pctx.arc(joints.fHand.x, joints.fHand.y - 12, 16 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      pctx.stroke();
    } else if (charId === 'hakari') {
      for (let i = 0; i < 2; i++) {
        const pulse = (t * 0.8 + i * 0.5) % 1;
        pctx.strokeStyle = i === 0 ? '#22c55e' : '#fef08a';
        pctx.globalAlpha = (1 - pulse) * 0.6;
        pctx.lineWidth = 2;
        pctx.beginPath();
        pctx.arc(baseX, baseY - 64, 24 + pulse * 36, 0, Math.PI * 2);
        pctx.stroke();
      }
    } else if (charId === 'toji') {
      pctx.strokeStyle = 'rgba(203, 213, 225, 0.5)';
      pctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const sy = baseY - 35 - i * 26;
        pctx.beginPath();
        pctx.moveTo(baseX - facing * 42, sy);
        pctx.lineTo(baseX - facing * (14 + Math.sin(t * 6 + i) * 6), sy);
        pctx.stroke();
      }
    }
    pctx.restore();
  }

  function renderCharPreviews(nowMs) {
    const mirror = selectedP1 === selectedP2;
    drawCharPreview(ui.csP1Preview, selectedP1, 1, false, nowMs);
    drawCharPreview(ui.csP2Preview, selectedP2, -1, mirror, nowMs);
  }

  function buildCharGrid(gridEl, currentId, onPick) {
    gridEl.innerHTML = '';
    for (const id of SF.Characters.ROSTER_ORDER) {
      const c = SF.Characters.getCharacter(id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'cs-card' + (id === currentId ? ' selected' : '');
      card.style.borderColor = id === currentId ? c.accent : '';
      card.innerHTML = `
        <div class="cs-card-dot" style="background:${c.accent}"></div>
        <div class="cs-card-name">${c.name}</div>
      `;
      card.addEventListener('click', () => onPick(id));
      gridEl.appendChild(card);
    }
  }

  // ===== Mortal Kombat-style Tower (Mata-Mata) =====
  let towerLadder = [];
  let towerIndex = 0;

  function buildTowerLadder(playerCharId) {
    const finalBoss = playerCharId === 'gogo'
      ? 'subuxa'
      : (playerCharId === 'subuxa' ? 'gogo' : (Math.random() < 0.5 ? 'subuxa' : 'gogo'));
    const pool = SF.Characters.ROSTER_ORDER.filter((id) => id !== finalBoss && id !== playerCharId);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    pool.push(finalBoss);
    return pool;
  }

  function applyTowerDifficulty() {
    if (towerIndex === towerLadder.length - 1) ai.setDifficulty('hard');
    else if (towerIndex >= 5) ai.setDifficulty('hard');
    else if (towerIndex >= 2) ai.setDifficulty('medium');
    else ai.setDifficulty('easy');
  }

  function startTowerRun() {
    towerLadder = buildTowerLadder(selectedP1);
    towerIndex = 0;
    selectedP2 = towerLadder[0];
    applyTowerDifficulty();
    applyCharacterSelection();
    startMatch();
  }

  function refreshCharSelect() {
    const mirror = selectedP1 === selectedP2;
    const diffNames = { easy: 'FÁCIL', medium: 'MÉDIO', hard: 'DIFÍCIL', insane: 'MONSTRO' };
    const diffTag = ui.cpuDifficulty ? (diffNames[ui.cpuDifficulty.value] || 'MÉDIO') : 'MÉDIO';
    ui.csP2Title.textContent = mode === 'online'
      ? (net && net.isGuest() ? 'VOCÊ — JOGADOR 2 (CONVIDADO)' : 'JOGADOR 2 (ONLINE)')
      : (mode === 'pvp'
        ? 'JOGADOR 2'
        : (mode === 'training'
          ? 'BONECO DE TREINO'
          : (mode === 'tower' ? 'TORRE MATA-MATA (BOSS: GOGO / SUBUXA)' : `CPU (${diffTag})`)));
    buildCharGrid(ui.csP1Grid, selectedP1, (id) => {
      if (mode === 'online' && net && net.isGuest()) return; // Guest only picks P2
      selectedP1 = id;
      if (mode === 'online' && net && net.isHost() && net.isConnected()) {
        net.send({ t: 'char', slot: 1, id });
      }
      refreshCharSelect();
    });
    buildCharGrid(ui.csP2Grid, selectedP2, (id) => {
      if (mode === 'online' && net && net.isHost()) return; // Host only picks P1
      selectedP2 = id;
      if (mode === 'online' && net && net.isGuest() && net.isConnected()) {
        net.send({ t: 'char', slot: 2, id });
      }
      refreshCharSelect();
    });
    if (ui.btnStartFight) {
      ui.btnStartFight.textContent = (mode === 'online' && net && net.isGuest())
        ? 'AGUARDANDO HOST...'
        : 'LUTAR! [Enter]';
    }
    renderCharStats(ui.csP1Stats, selectedP1, false);
    renderCharStats(ui.csP2Stats, selectedP2, mirror);
    renderCharDetails(ui.csP1Details, selectedP1);
    renderCharDetails(ui.csP2Details, selectedP2);
    renderCharPreviews(performance.now());
  }

  function openCharSelect() {
    setPaused(false);
    charSelectOpen = true;
    for (const k in keys) keys[k] = false;
    refreshCharSelect();
    ui.charOverlay.classList.add('open');
  }

  function closeCharSelect() {
    charSelectOpen = false;
    ui.charOverlay.classList.remove('open');
  }

  let towerAdvancing = false;

  function showMatchResult() {
    matchResultOpen = true;
    towerAdvancing = false;
    const isTower = mode === 'tower';
    const isFinalBoss = isTower && towerIndex === towerLadder.length - 1;
    const p1WonMatch = p1.roundsWon > p2.roundsWon;
    matchResultTimer = (isTower && p1WonMatch && !isFinalBoss) ? 360 : 240; // 6s between Mata-Mata fights!

    const p2Label = mode === 'pvp' ? `P2 (${p2.name})` : (isTower && isFinalBoss ? `BOSS (${p2.name})` : `CPU (${p2.name})`);
    let winnerText = p1WonMatch
      ? `VITÓRIA DE P1 — ${p1.name}!`
      : (p2.roundsWon > p1.roundsWon ? `VITÓRIA DE ${p2Label}!` : 'EMPATE!');

    let towerSub = '';
    if (isTower) {
      if (p1WonMatch && !isFinalBoss) {
        towerAdvancing = true;
        const nextChar = SF.Characters.getCharacter(towerLadder[towerIndex + 1]);
        const nextIsBoss = towerIndex + 1 === towerLadder.length - 1;
        winnerText = `LUTA ${towerIndex + 1}/${towerLadder.length} VENCIDA!`;
        towerSub = nextIsBoss
          ? `BOSS FINAL A SEGUIR: ${nextChar.name}!`
          : `Próximo oponente (${towerIndex + 2}/${towerLadder.length}): ${nextChar.name}`;
        if (ui.btnBackMenu) ui.btnBackMenu.textContent = 'PRÓXIMA LUTA';
      } else if (p1WonMatch && isFinalBoss) {
        winnerText = `CAMPEÃO DO MATA-MATA — ${p1.name}!`;
        towerSub = `Você derrotou o Boss Final ${p2.name} e zerou a torre!`;
        if (ui.btnBackMenu) ui.btnBackMenu.textContent = 'VOLTAR AO MENU';
      } else {
        winnerText = `ELIMINADO NA LUTA ${towerIndex + 1}/${towerLadder.length}`;
        if (ui.btnBackMenu) ui.btnBackMenu.textContent = 'VOLTAR AO MENU';
      }
    } else if (ui.btnBackMenu) {
      ui.btnBackMenu.textContent = 'VOLTAR AO MENU';
    }

    ui.mrTitle.textContent = winnerText;
    const flawlessNote = (p1.flawlessWins > 0 || p2.flawlessWins > 0)
      ? `<div style="width:100%;margin-top:8px;font-size:0.95rem;color:#fde047;font-weight:800;letter-spacing:0.06em;">★ HUMILHOU (VITÓRIA PERFEITA): P1 (${p1.flawlessWins || 0}) · ${mode === 'pvp' ? 'P2' : 'CPU'} (${p2.flawlessWins || 0})</div>`
      : '';
    const towerNote = towerSub
      ? `<div style="width:100%;margin-top:6px;font-size:0.92rem;color:#38bdf8;font-weight:700;">${towerSub}</div>`
      : '';
    ui.mrScore.innerHTML = `
      <span style="color:${p1.accent}">P1 (${p1.name})</span>
      <span class="mr-num">${p1.roundsWon} × ${p2.roundsWon}</span>
      <span style="color:${p2.accent}">${p2Label}</span>
      ${flawlessNote}
      ${towerNote}
    `;
    ui.mrSub.textContent = towerAdvancing ? 'Próxima luta em 6s...' : 'Voltando ao menu em 4s...';
    ui.matchResultOverlay.classList.add('open');
    showBanner('');
  }

  function returnToMenuFromResult() {
    matchResultOpen = false;
    matchResultTimer = 0;
    ui.matchResultOverlay.classList.remove('open');
    if (towerAdvancing && mode === 'tower' && towerIndex + 1 < towerLadder.length) {
      towerAdvancing = false;
      towerIndex++;
      selectedP2 = towerLadder[towerIndex];
      applyTowerDifficulty();
      applyCharacterSelection();
      startMatch();
      return;
    }
    towerAdvancing = false;
    openCharSelect();
  }

  if (ui.btnBackMenu) {
    ui.btnBackMenu.addEventListener('click', returnToMenuFromResult);
  }

  // ===== Character Tutorial System =====
  const UNIVERSAL_MOVES_CE = [
    {
      title: 'Combate Físico, Combos & Kokusen',
      keys: ['F', 'G', 'H'],
      p2Keys: ['Num1', 'Num2', 'Num3'],
      desc: 'Combos manuais com A/S/D! Chão: Baixo+F (Soco Baixo), Baixo+G/H (Rasteira / Dupla), Frente+G (Chute Duplo), Trás+F/G/H. Ar: Frente+G (Voadora Dupla). Encadeie no acerto!',
      anim: 'melee',
    },
    {
      title: 'Defesa, Esquiva & Reserva',
      keys: ['Espaço', 'Shift', 'Q'],
      p2Keys: ['Num9 / .', 'Num0', 'Num7'],
      desc: 'Espaço/Num9 defende (+Baixo abaixa). Shift/Num0 dá Dash. Q/Num7 ativa Reserva de Energia para recuperação emergencial de CE.',
      anim: 'guard',
    },
    {
      title: 'Reforço Corporal',
      keys: ['E'],
      p2Keys: ['Num8'],
      desc: 'Alterna Reforço Corporal (drena CE): +35% dano físico e -35% dano recebido, mas trava técnicas/domínio e só permite golpes físicos/Kokusen.',
      anim: 'buff',
      color: '#f59e0b',
    },
  ];

  const UNIVERSAL_MOVES_TOJI = [
    {
      title: 'Combate Físico, Combos & Agarrão',
      keys: ['F', 'G', 'H', 'F + G'],
      p2Keys: ['Num1', 'Num2', 'Num3', 'Num1 + Num2'],
      desc: 'Combos manuais com A/S/D: Baixo+F (Soco Baixo), Baixo+G/H (Rasteira / Dupla), Frente+G (Chute Duplo), Ar Frente+G (Voadora Dupla), Trás+F/G/H e F+G (Agarrão).',
      anim: 'melee',
    },
    {
      title: 'Defesa & Imunidade de Restrição',
      keys: ['Espaço', 'Shift'],
      p2Keys: ['Num9 / .', 'Num0'],
      desc: 'Espaço/Num9 defende (+Baixo abaixa). Shift/Num0 dá Dash. Imune a acertos garantidos de Domínios com CE e aos cortes normais do Santuário!',
      anim: 'guard',
    },
  ];

  const CHAR_TUTORIALS = {
    gogo: {
      guide: 'Controle o espaço com Azul (atrai) e Vermelho (esmaga na parede). Expanda o Vazio Infinito para desacelerar o rival e finalize com o Vazio Roxo.',
      moves: [
        { title: 'Bola Azul (Atração)', keys: ['R'], p2Keys: ['Num4'], desc: '24 CE. Dispara esfera azul lenta que puxa o oponente em sua direção e causa dano contínuo.', anim: 'pullOrb', color: '#38bdf8' },
        { title: 'Vermelho (Repulsão)', keys: ['X', 'R'], p2Keys: ['Num5', 'Num4'], desc: '32 CE. Segure Reversa + Técnica para disparar o Vermelho rápido e esmagar o alvo contra a parede!', anim: 'pushOrb', color: '#ef4444' },
        { title: 'Vazio Roxo (Ultimato 1x)', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: 'Req 60 CE (40 no Vazio Infinito), 1x/round. Destrói obstáculos no caminho e causa (100% HP - 1) de dano: só sobrevive se estiver com vida cheia!', anim: 'hollowPurple', color: '#a855f7' },
        { title: 'Vazio Infinito (Domínio)', keys: ['Frente', 'C'], p2Keys: ['Frente', 'Num6'], desc: '80 CE. Domínio fechado que reduz a velocidade do alvo. Quebra se você tomar 30 de dano ou quebrarem por fora.', anim: 'domain', color: '#38bdf8' },
        { title: 'Cura (Reversa / RCT)', keys: ['X (segurar)'], p2Keys: ['Num5 (segurar)'], desc: 'Segure Reversa para curar HP (consome CE) ou remover Cérebro Cansado.', anim: 'buff', color: '#4ade80' },
        { title: 'Domínio Simples', keys: ['C'], p2Keys: ['Num6'], desc: 'Alterna barreira anti-domínio (drena CE) para anular acertos garantidos.', anim: 'guard', color: '#c084fc' },
      ],
    },
    subuxa: {
      guide: 'Pressione sem parar com Corte Foice e Flecha de Fogo. Expanda o Santuário Malevolente (aberto) para aplicar cortes contínuos e finalize com o Corte do Mundo.',
      moves: [
        { title: 'Corte Foice', keys: ['R'], p2Keys: ['Num4'], desc: '12 CE. Dispara um corte veloz à frente para manter pressão à média distância.', anim: 'slash', color: '#fb7185' },
        { title: 'Flecha de Fogo', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '22 CE. Carrega e dispara uma flecha flamejante de longo alcance com alto dano e knockback.', anim: 'beam', color: '#f97316' },
        { title: 'Corte do Mundo (1x)', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: 'Req 60 CE (1x/round). Surge diretamente no oponente causando (100% HP - 1) de dano: só sobrevive se estiver com vida cheia!', anim: 'worldSlash', color: '#ffffff' },
        { title: 'Santuário Malevolente', keys: ['Frente', 'C'], p2Keys: ['Frente', 'Num6'], desc: '80 CE. Domínio ABERTO (880px): aplica cortes a cada 1s (Toji é imune aos cortes normais). Quebra com 30 de dano.', anim: 'domain', color: '#fb7185' },
        { title: 'Cura (Reversa / RCT)', keys: ['X (segurar)'], p2Keys: ['Num5 (segurar)'], desc: 'Segure Reversa para curar HP (consome CE) ou remover Cérebro Cansado.', anim: 'buff', color: '#4ade80' },
        { title: 'Domínio Simples', keys: ['C'], p2Keys: ['Num6'], desc: 'Alterna barreira anti-domínio (drena CE) para anular acertos garantidos.', anim: 'guard', color: '#c084fc' },
      ],
    },
    itadori: {
      guide: 'Brawler corpo-a-corpo com maior taxa de Black Flash (12%→75%). Pressione de perto, reduza a cura rival com Golpe na Alma e domine no Santuário da Alma.',
      moves: [
        { title: 'Punho Divergente', keys: ['R'], p2Keys: ['Num4'], desc: '12 CE. Golpe físico (6 HP) que gera um 2º impacto amaldiçoado atrasado (4 HP) no oponente.', anim: 'melee', color: '#fb923c' },
        { title: 'Golpe na Alma', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '22 CE. Golpe direto na alma (10 HP) que reduz a eficiência de cura do oponente em 50% por 4s.', anim: 'melee', color: '#f472b6' },
        { title: 'Santuário da Alma', keys: ['Frente', 'C'], p2Keys: ['Frente', 'Num6'], desc: '80 CE. Domínio fechado que intensifica seus golpes físicos e aplica ferimento na alma.', anim: 'domain', color: '#fb923c' },
        { title: 'Cura (Reversa / RCT)', keys: ['X (segurar)'], p2Keys: ['Num5 (segurar)'], desc: 'Segure Reversa para curar HP (consome CE) ou remover Cérebro Cansado.', anim: 'buff', color: '#4ade80' },
        { title: 'Domínio Simples', keys: ['C'], p2Keys: ['Num6'], desc: 'Alterna barreira anti-domínio (drena CE) para anular acertos garantidos.', anim: 'guard', color: '#c084fc' },
      ],
    },
    todo: {
      guide: 'Desoriente o oponente com Boogie Woogie! Ao trocar de lado, o rival fica travado olhando para o lado errado — use para punir pelas costas.',
      moves: [
        { title: 'Boogie Woogie', keys: ['R'], p2Keys: ['Num4'], desc: '10 CE. Bate palmas, troca de posição com o inimigo de qualquer distância e trava a direção dele por 40 frames!', anim: 'swap', color: '#a78bfa' },
        { title: 'Pedra Imbuída', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '8 CE. Arremessa uma pedra amaldiçoada na arena para usar como âncora de troca.', anim: 'pushOrb', color: '#a78bfa' },
        { title: 'Troca com Pedra', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: '8 CE. Troca instantaneamente de lugar com a pedra ativa para escapar de cantos ou cruzar por trás do rival.', anim: 'swap', color: '#34d399' },
        { title: 'Palma Falsa', keys: ['Trás', 'R'], p2Keys: ['Trás', 'Num4'], desc: '0 CE. Finta uma palma sem trocar de posição para enganar o oponente.', anim: 'buff', color: '#c084fc' },
        { title: 'Domínio Simples', keys: ['C'], p2Keys: ['Num6'], desc: 'Alterna barreira anti-domínio (drena CE) para anular acerto garantido de expansões.', anim: 'guard', color: '#c084fc' },
      ],
    },
    megumi: {
      guide: 'Invoque Shikigamis conforme sua postura! Use o Lobo em pé, a Coruja no ar (cuidado com o raio!) e o Touro abaixado como aposta mortal.',
      moves: [
        { title: 'Lobo das Sombras (Em pé)', keys: ['R'], p2Keys: ['Num4'], desc: '36 CE. O lobo nasce atrás do Megumi, salta por cima da cabeça dele e avança contra o inimigo.', anim: 'wolfJump', color: '#10b981' },
        { title: 'Coruja Vermelha (No ar)', keys: ['W (no ar)', 'R'], p2Keys: ['↑ (no ar)', 'Num4'], desc: '40 CE. Voa acima do alvo, para e solta um raio vertical (você também toma se ficar embaixo!).', anim: 'owlLightning', color: '#ef4444' },
        { title: 'Touro Perfurante (Abaixado)', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: '48 CE. Avisa 1s antes e atravessa a arena dando HITKILL em quem tocar (até você!).', anim: 'bullWarn', color: '#dc2626' },
        { title: 'Jardim das Sombras', keys: ['Frente', 'C'], p2Keys: ['Frente', 'Num6'], desc: '80 CE. Expansão incompleta aberta que reduz custo de invocações e permite até 4 simultâneas.', anim: 'domain', color: '#10b981' },
      ],
    },
    kashimo: {
      guide: 'Acumule 5 cargas elétricas no rival com golpes físicos e então libere a Descarga Elétrica! Guarde Besta Mítica Âmbar para finalizar o round em até 15s.',
      moves: [
        { title: 'Descarga Elétrica', keys: ['R'], p2Keys: ['Num4'], desc: 'Req 5 cargas no inimigo + 22 CE. Dispara raio certeiro de 24 HP (alcance 65% da arena). Bloqueios não geram cargas.', anim: 'discharge', color: '#22d3ee' },
        { title: 'Investida Eletrificada', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '16 CE. Avanço rápido com golpe que aplica 1 carga elétrica ao acertar.', anim: 'melee', color: '#22d3ee' },
        { title: 'Bastão / Arco Elétrico', keys: ['Trás', 'R'], p2Keys: ['Trás', 'Num4'], desc: '10 CE posiciona 1 bastão (8s). Pressionar Trás+Técnica de novo (16 CE) cria arco elétrico de 12 HP entre vocês.', anim: 'staff', color: '#67e8f9' },
        { title: 'Besta Mítica Âmbar (1x)', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: 'Req 60 CE (-45 CE). Transforma por 15s (+25% dano, +20% vel, -2 HP/s). Colapsa ao fim dos 15s se não vencer!', anim: 'amber', color: '#22d3ee' },
        { title: 'Cesto de Vime Oco', keys: ['C'], p2Keys: ['Num6'], desc: 'Substitui o Domínio Simples: anula acerto garantido de expansões enquanto mantido (drena CE).', anim: 'guard', color: '#22d3ee' },
      ],
    },
    choso: {
      guide: 'Prepare o campo com até 3 esferas de Convergência, exploda-as com Supernova no timing certo e puna saltos/recuos com Sangue Perfurante venenoso.',
      moves: [
        { title: 'Sangue Perfurante', keys: ['R'], p2Keys: ['Num4'], desc: '26 CE. Feixe fino e muito rápido (80% da arena, 15 HP) que acumula veneno (+1 HP/s por acerto até o fim do round ou Reversa).', anim: 'beam', color: '#dc2626' },
        { title: 'Convergência', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '12 CE. Cria até 3 esferas de sangue comprimido à frente para controle territorial.', anim: 'pushOrb', color: '#b91c1c' },
        { title: 'Supernova', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: '8 CE. Avisa por 12f e detona todas as esferas (100% / 60% / 35% de dano + veneno).', anim: 'discharge', color: '#ef4444' },
        { title: 'Escama Vermelha', keys: ['Trás', 'R'], p2Keys: ['Trás', 'Num4'], desc: '20 CE. Fortalecimento de sangue por 5s (+15% dano físico e velocidade, 10s cooldown).', anim: 'buff', color: '#dc2626' },
        { title: 'Cura (Reversa / RCT)', keys: ['X (segurar)'], p2Keys: ['Num5 (segurar)'], desc: 'Segure Reversa para curar HP (consome CE) ou remover Cérebro Cansado.', anim: 'buff', color: '#4ade80' },
        { title: 'Domínio Simples', keys: ['C'], p2Keys: ['Num6'], desc: 'Alterna barreira anti-domínio (drena CE) para anular acertos garantidos.', anim: 'guard', color: '#c084fc' },
      ],
    },
    higuruma: {
      guide: 'Controle a média distância com o Martelo do Juiz, contra-ataque com a Postura e abra o Tribunal para confiscar a técnica rival ou conquistar a Espada do Carrasco.',
      moves: [
        { title: 'Martelada', keys: ['R'], p2Keys: ['Num4'], desc: '12 CE. Golpe de martelo de médio alcance (10 HP).', anim: 'gavel', color: '#eab308' },
        { title: 'Martelo Ampliado', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '24 CE. Amplia o martelo causando 17 HP e forte knockback.', anim: 'gavel', color: '#facc15' },
        { title: 'Postura do Juiz', keys: ['Trás', 'R'], p2Keys: ['Trás', 'Num4'], desc: '8 CE. Postura de 24f que anula 1 golpe físico convencional se usada no timing exato.', anim: 'guard', color: '#eab308' },
        { title: 'Sentença Mortal (1x)', keys: ['Frente', 'C'], p2Keys: ['Frente', 'Num6'], desc: '80 CE. Suspende a luta (4s) e julga evidências: Absolvição, Confisco (5s sem técnica) ou Pena de Morte.', anim: 'judgment', color: '#facc15' },
        { title: 'Espada do Carrasco', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: 'Disponível só após Pena de Morte (6s, 1 tentativa). Corte pesado de 62 HP!', anim: 'gavel', color: '#facc15' },
        { title: 'Amplificação de Domínio', keys: ['C'], p2Keys: ['Num6'], desc: 'Alterna Amplificação (drena CE) para anular acertos garantidos de expansões.', anim: 'guard', color: '#eab308' },
      ],
    },
    hakari: {
      guide: 'Jogue seguro até juntar 85 CE para expandir a Aposta Mortal Ociosa. Acerte golpes dentro dela para subir a chance do Jackpot e dominar com ER infinita!',
      moves: [
        { title: 'Bola de Pachinko', keys: ['R'], p2Keys: ['Num4'], desc: '10 CE. Projétil rápido (6 HP) para interromper avanços e preparar entradas.', anim: 'pushOrb', color: '#22c55e' },
        { title: 'Portas do Trem', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '18 CE. Invoca portas à frente que fecham causando 8 HP e stun.', anim: 'doors', color: '#4ade80' },
        { title: 'Energia Áspera', keys: ['Trás', 'R'], p2Keys: ['Trás', 'Num4'], desc: '12 CE. Aumenta o dano físico em 15% por 4s.', anim: 'buff', color: '#22c55e' },
        { title: 'Aposta Mortal → Jackpot', keys: ['Frente', 'C'], p2Keys: ['Frente', 'Num6'], desc: '85 req / 80 CE. 5 sorteios (20%→40% +5%/hit). No Jackpot: 10s com 100 CE contínua e +30 HP/s automático!', anim: 'jackpot', color: '#22c55e' },
      ],
    },
    toji: {
      guide: 'Sem Energia Amaldiçoada: use sua velocidade e força brutas (+32% dano), anule projéteis com a Lança, corte curas com a Katana e ignore acertos garantidos de CE!',
      moves: [
        { title: 'Lança Invertida do Céu', keys: ['R'], p2Keys: ['Num4'], desc: '14% Stamina (16 HP). Anula projéteis amaldiçoados que tocarem a hitbox da lança.', anim: 'spear', color: '#cbd5e1' },
        { title: 'Katana Divisora de Almas', keys: ['Frente', 'R'], p2Keys: ['Frente', 'Num4'], desc: '20% Stamina (22 HP). Reduz a cura do adversário em 60% por 5 segundos.', anim: 'gavel', color: '#94a3b8' },
        { title: 'Corrente de Mil Milhas', keys: ['Trás', 'R'], p2Keys: ['Trás', 'Num4'], desc: '16% Stamina. Prepara por 1s e gira em 520px de diâmetro acertando tudo no alcance (10→28 HP na ponta!).', anim: 'chain', color: '#e2e8f0' },
        { title: 'Caçador de Feiticeiros (1x)', keys: ['S', 'R'], p2Keys: ['↓', 'Num4'], desc: 'Req 65% Stamina. Investida rápida de 48 HP que continua apenas se o 1º golpe acertar!', anim: 'sorcererKiller', color: '#f97316' },
      ],
    },
  };

  function getTutorialMoves(charId) {
    const entry = CHAR_TUTORIALS[charId] || CHAR_TUTORIALS.gogo;
    const universals = charId === 'toji' ? UNIVERSAL_MOVES_TOJI : UNIVERSAL_MOVES_CE;
    return [...entry.moves, ...universals];
  }

  function renderTutorialPanel() {
    const c = SF.Characters.getCharacter(tutCharId);
    const data = CHAR_TUTORIALS[tutCharId] || CHAR_TUTORIALS.gogo;
    const moves = getTutorialMoves(tutCharId);
    if (tutMoveIdx >= moves.length) tutMoveIdx = 0;

    ui.tutCharTitle.textContent = `TUTORIAL — ${c.name} (${c.title})`;
    ui.tutCharTitle.style.color = c.accent;
    ui.tutCharGuide.textContent = data.guide;
    if (ui.tutCharSelect) ui.tutCharSelect.value = tutCharId;

    ui.tutMovesList.innerHTML = '';
    moves.forEach((mv, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tut-move-btn' + (idx === tutMoveIdx ? ' active' : '');
      btn.innerHTML = `
        <div class="tut-move-top">
          <span>${mv.title}</span>
          <span class="tut-move-keys">${mv.keys.join(' + ')}</span>
        </div>
        <div class="tut-move-desc">${mv.desc}</div>
      `;
      btn.addEventListener('click', () => {
        tutMoveIdx = idx;
        renderTutorialPanel();
      });
      ui.tutMovesList.appendChild(btn);
    });

    const active = moves[tutMoveIdx];
    ui.tutCaption.textContent = active.desc;
    const p1Html = active.keys.map((k) => `<span class="tut-key" data-tut-key>${k}</span>`).join('<span>+</span>');
    const p2Keys = active.p2Keys || active.keys;
    const p2Html = p2Keys.map((k) => `<span class="tut-key" data-tut-key>${k}</span>`).join('<span>+</span>');
    ui.tutKeysBar.innerHTML = `<span>P1:</span> ${p1Html} <span style="margin-left:10px;opacity:0.75">| P2:</span> ${p2Html}`;
  }

  function openTutorial(charId) {
    tutCharId = charId || selectedP1;
    tutMoveIdx = 0;
    tutOpen = true;
    if (ui.tutCharSelect && ui.tutCharSelect.options.length === 0) {
      for (const id of SF.Characters.ROSTER_ORDER) {
        const ch = SF.Characters.getCharacter(id);
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = ch.name;
        ui.tutCharSelect.appendChild(opt);
      }
    }
    renderTutorialPanel();
    ui.tutOverlay.classList.add('open');
  }

  function closeTutorial() {
    tutOpen = false;
    ui.tutOverlay.classList.remove('open');
  }

  function renderTutorialCanvas(nowMs) {
    const canvasEl = ui.tutCanvas;
    if (!canvasEl) return;
    const tctx = canvasEl.getContext('2d');
    const w = canvasEl.width;
    const h = canvasEl.height;
    const cycle = (nowMs * 0.001) % 2.6; // 2.6s loop per demonstration
    const phase = cycle / 2.6; // 0..1
    const c = SF.Characters.getCharacter(tutCharId);
    const moves = getTutorialMoves(tutCharId);
    const mv = moves[tutMoveIdx] || moves[0];
    const effColor = mv.color || c.accent;

    // Pulse keycaps during windup/active phase (0.12..0.55)
    const keysPressed = phase >= 0.12 && phase <= 0.55;
    if (ui.tutKeysBar) {
      const keyEls = ui.tutKeysBar.querySelectorAll('[data-tut-key]');
      keyEls.forEach((el) => el.classList.toggle('active', keysPressed));
    }

    tctx.clearRect(0, 0, w, h);

    // Arena floor
    const groundY = 192;
    tctx.fillStyle = '#182032';
    tctx.fillRect(0, groundY, w, h - groundY);
    tctx.strokeStyle = 'rgba(226, 232, 240, 0.3)';
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.moveTo(0, groundY);
    tctx.lineTo(w, groundY);
    tctx.stroke();

    // Domain / Judgment / Jackpot background
    if ((mv.anim === 'domain' || mv.anim === 'judgment' || mv.anim === 'jackpot') && phase > 0.22) {
      tctx.save();
      tctx.fillStyle = `${effColor}24`;
      tctx.fillRect(0, 0, w, groundY);
      tctx.strokeStyle = effColor;
      tctx.lineWidth = 2;
      tctx.setLineDash([8, 8]);
      tctx.strokeRect(26, 18, w - 52, groundY - 18);
      tctx.restore();
    }

    const L = SF.Poses.LIBRARY;
    let p1X = 115;
    let p1Y = groundY;
    let p2X = 325;
    let p2Y = groundY;
    let p1Pose = L.idle;
    let p2Pose = L.idle;

    if (mv.anim === 'melee' || mv.anim === 'spear' || mv.anim === 'gavel') {
      if (phase < 0.25) p1Pose = SF.Poses.lerpPose(L.idle, L.heavyStraightWindup, phase / 0.25);
      else if (phase < 0.55) {
        p1Pose = L.heavyStraightActive;
        p1X = 115 + Math.sin(((phase - 0.25) / 0.3) * Math.PI) * 140;
      } else p1Pose = SF.Poses.lerpPose(L.heavyStraightActive, L.idle, (phase - 0.55) / 0.45);

      if (phase >= 0.4 && phase < 0.72) {
        p2Pose = L.hitstun;
        p2X = 325 + ((phase - 0.4) / 0.32) * 26;
      }
    } else if (mv.anim === 'sorcererKiller') {
      if (phase < 0.22) p1Pose = SF.Poses.lerpPose(L.idle, L.heavyStraightWindup, phase / 0.22);
      else if (phase < 0.45) {
        p1Pose = L.heavyStraightActive;
        p1X = 115 + ((phase - 0.22) / 0.23) * 155;
        if (phase >= 0.36) p2Pose = L.hitstun;
      } else if (phase < 0.72) {
        // 1st hit connected -> follow-up uppercut!
        p1X = 270;
        p1Pose = L.upperActive || L.heavyStraightActive;
        p2X = 335;
        p2Y = groundY - Math.sin(((phase - 0.45) / 0.27) * Math.PI) * 44;
        p2Pose = L.hitstun;
      } else {
        p1Pose = SF.Poses.lerpPose(L.heavyStraightActive, L.idle, (phase - 0.72) / 0.28);
      }
    } else if (mv.anim === 'guard') {
      p1Pose = phase >= 0.15 && phase <= 0.65 ? L.blockStand : L.idle;
      p2Pose = phase >= 0.2 && phase <= 0.5 ? L.jabActive : L.idle;
      p2X = phase >= 0.2 && phase <= 0.5 ? 195 : 295;
    } else if (mv.anim === 'swap') {
      if (phase < 0.35) p1Pose = L.domainSign;
      else {
        p1X = 325;
        p2X = 115;
        p1Pose = L.castPose;
      }
    } else if (mv.anim === 'chain') {
      p1Pose = phase < 0.25 ? L.bowDrawPose : (phase < 0.6 ? L.bowReleasePose : L.idle);
      if (phase >= 0.35 && phase < 0.75) {
        p2X = 325 - ((phase - 0.35) / 0.4) * 110;
        p2Pose = L.hitstun;
      }
    } else if (mv.anim === 'owlLightning') {
      // Megumi jumps into the air to cast Red Owl
      if (phase < 0.25) {
        p1Y = groundY - (phase / 0.25) * 48;
        p1Pose = L.domainSign;
      } else if (phase < 0.55) {
        p1Y = groundY - 48;
        p1Pose = L.castPose;
      } else {
        p1Y = groundY - Math.max(0, 1 - (phase - 0.55) / 0.25) * 48;
      }
      if (phase >= 0.58 && phase <= 0.82) p2Pose = L.hitstun;
    } else if (mv.anim === 'bullWarn') {
      // Megumi crouches to summon Piercing Bull
      p1Pose = phase < 0.4 ? L.crouch : L.idle;
      if (phase >= 0.62 && phase <= 0.88) {
        p2Pose = L.hitstun;
        p2Y = groundY - Math.sin(((phase - 0.62) / 0.26) * Math.PI) * 38;
      }
    } else if (mv.anim === 'pullOrb') {
      if (phase < 0.28) p1Pose = SF.Poses.lerpPose(L.idle, L.domainSign, phase / 0.28);
      else if (phase < 0.65) p1Pose = L.castPose;
      if (phase >= 0.4 && phase <= 0.82) {
        const orbX = 148 + ((phase - 0.28) / 0.52) * 90;
        p2X = Math.max(orbX + 26, 325 - ((phase - 0.4) / 0.42) * 85);
        p2Pose = L.hitstun;
      }
    } else if (mv.anim === 'pushOrb') {
      if (phase < 0.28) p1Pose = SF.Poses.lerpPose(L.idle, L.domainSign, phase / 0.28);
      else if (phase < 0.62) p1Pose = L.castPose;
      if (phase >= 0.52 && phase <= 0.86) {
        p2X = Math.min(w - 30, 325 + ((phase - 0.52) / 0.34) * 90);
        p2Pose = L.hitstun;
      }
    } else if (mv.anim === 'worldSlash' || mv.anim === 'hollowPurple') {
      if (phase < 0.28) p1Pose = SF.Poses.lerpPose(L.idle, L.domainSign, phase / 0.28);
      else if (phase < 0.62) p1Pose = L.castPose;
      if (phase >= 0.52 && phase <= 0.85) p2Pose = L.hitstun;
    } else {
      if (phase < 0.28) p1Pose = SF.Poses.lerpPose(L.idle, L.domainSign, phase / 0.28);
      else if (phase < 0.62) p1Pose = L.castPose;
      else p1Pose = SF.Poses.lerpPose(L.castPose, L.idle, (phase - 0.62) / 0.38);
    }

    // Draw Dummy Opponent (right)
    const j2 = SF.Poses.computeJoints(p2Pose, p2X, p2Y, p2X >= p1X ? -1 : 1);
    SF.Poses.drawSkeleton(tctx, j2, '#94a3b8', 5.4, false, '#64748b', null, null, -1);

    // Draw Selected Character (left)
    const j1 = SF.Poses.computeJoints(p1Pose, p1X, p1Y, p2X >= p1X ? 1 : -1);
    SF.Poses.drawSkeleton(tctx, j1, c.color, 5.8, false, c.accent, null, tutCharId, 1);

    // Draw Animation Projectile / Effect
    tctx.save();
    if (mv.anim === 'pullOrb' && phase >= 0.28 && phase <= 0.85) {
      const prog = (phase - 0.28) / 0.57;
      const px = 148 + prog * 95;
      const py = groundY - 68;
      tctx.fillStyle = effColor;
      tctx.shadowColor = effColor;
      tctx.shadowBlur = 16;
      tctx.beginPath();
      tctx.arc(px, py, 16, 0, Math.PI * 2);
      tctx.fill();
      // Pull rings
      tctx.strokeStyle = '#bae6fd';
      tctx.lineWidth = 2;
      tctx.beginPath();
      tctx.arc(px, py, 28 - (prog * 14) % 14, 0, Math.PI * 2);
      tctx.stroke();
    } else if (mv.anim === 'pushOrb' && phase >= 0.28 && phase <= 0.85) {
      const prog = (phase - 0.28) / 0.57;
      const px = 148 + prog * 195;
      const py = groundY - 70;
      tctx.fillStyle = effColor;
      tctx.shadowColor = effColor;
      tctx.shadowBlur = 16;
      tctx.beginPath();
      tctx.arc(px, py, 14, 0, Math.PI * 2);
      tctx.fill();
      if (phase >= 0.65) {
        // Wall impact flash on right border
        tctx.strokeStyle = '#fca5a5';
        tctx.lineWidth = 4;
        tctx.beginPath();
        tctx.moveTo(w - 14, groundY - 120);
        tctx.lineTo(w - 14, groundY);
        tctx.stroke();
      }
    } else if (mv.anim === 'hollowPurple') {
      // Obstacle between Gogo and opponent gets obliterated!
      const obsX = 235;
      if (phase < 0.5) {
        tctx.fillStyle = '#475569';
        tctx.strokeStyle = '#94a3b8';
        tctx.lineWidth = 2;
        tctx.fillRect(obsX - 14, groundY - 46, 28, 46);
        tctx.strokeRect(obsX - 14, groundY - 46, 28, 46);
      }
      if (phase >= 0.28 && phase <= 0.85) {
        const prog = (phase - 0.28) / 0.57;
        const px = 145 + prog * 235;
        const py = groundY - 68;
        tctx.fillStyle = effColor;
        tctx.shadowColor = effColor;
        tctx.shadowBlur = 22;
        tctx.beginPath();
        tctx.arc(px, py, 26, 0, Math.PI * 2);
        tctx.fill();
        tctx.fillStyle = '#f5d0fe';
        tctx.beginPath();
        tctx.arc(px, py, 12, 0, Math.PI * 2);
        tctx.fill();
      }
    } else if (mv.anim === 'worldSlash' && phase >= 0.42 && phase <= 0.82) {
      // Appears right at the target (ignores distance!)
      tctx.strokeStyle = '#ffffff';
      tctx.shadowColor = '#fb7185';
      tctx.shadowBlur = 16;
      tctx.lineWidth = 6;
      tctx.beginPath();
      tctx.moveTo(p2X - 38, groundY - 108);
      tctx.lineTo(p2X + 38, groundY - 12);
      tctx.moveTo(p2X + 36, groundY - 105);
      tctx.lineTo(p2X - 36, groundY - 18);
      tctx.stroke();
    } else if ((mv.anim === 'beam' || mv.anim === 'slash') && phase >= 0.28 && phase <= 0.78) {
      const prog = (phase - 0.28) / 0.5;
      const px = 148 + prog * 185;
      const py = groundY - 70;
      tctx.fillStyle = effColor;
      tctx.shadowColor = effColor;
      tctx.shadowBlur = 14;
      if (mv.anim === 'beam') {
        tctx.fillRect(140, py - 8, prog * 230, 16);
      } else {
        tctx.strokeStyle = effColor;
        tctx.lineWidth = 5;
        tctx.beginPath();
        tctx.arc(px, py, 22, -0.9, 0.9);
        tctx.stroke();
      }
    } else if (mv.anim === 'wolfJump' && phase >= 0.25 && phase <= 0.86) {
      const prog = (phase - 0.25) / 0.61;
      // Spawns behind Megumi (x=72), leaps in an arc OVER his head (x=115), lands and lunges at p2X
      const wx = 72 + prog * 245;
      const arc = prog < 0.45 ? Math.sin((prog / 0.45) * Math.PI) * 95 : 0;
      const wy = groundY - 18 - arc;
      tctx.fillStyle = effColor;
      tctx.beginPath();
      tctx.ellipse(wx, wy, 20, 12, 0, 0, Math.PI * 2);
      tctx.fill();
      tctx.fillStyle = '#0f172a';
      tctx.fillRect(wx + 8, wy - 6, 8, 5);
    } else if (mv.anim === 'owlLightning' && phase >= 0.25 && phase <= 0.88) {
      const prog = (phase - 0.25) / 0.63;
      const ox = prog < 0.45 ? 115 + (prog / 0.45) * (p2X - 115) : p2X;
      const oy = 42;
      tctx.fillStyle = effColor;
      tctx.beginPath();
      tctx.ellipse(ox, oy, 22, 12, 0, 0, Math.PI * 2);
      tctx.fill();
      if (prog >= 0.5 && prog <= 0.9) {
        tctx.strokeStyle = '#fde047';
        tctx.shadowColor = '#ef4444';
        tctx.shadowBlur = 14;
        tctx.lineWidth = 5;
        tctx.beginPath();
        tctx.moveTo(ox, oy + 12);
        tctx.lineTo(ox - 10, 105);
        tctx.lineTo(ox + 10, 145);
        tctx.lineTo(ox, groundY);
        tctx.stroke();
      }
    } else if (mv.anim === 'bullWarn') {
      if (phase >= 0.15 && phase < 0.52) {
        // 1s telegraph + red dashed line
        tctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
        tctx.setLineDash([8, 6]);
        tctx.lineWidth = 3;
        tctx.beginPath();
        tctx.moveTo(15, groundY - 28);
        tctx.lineTo(w - 15, groundY - 28);
        tctx.stroke();
        tctx.setLineDash([]);
        tctx.fillStyle = '#fca5a5';
        tctx.font = 'bold 12px Inter, sans-serif';
        tctx.textAlign = 'center';
        tctx.fillText('O touro celestial está vindo!', w * 0.5, 48);
      } else if (phase >= 0.52 && phase <= 0.88) {
        const bx = -20 + ((phase - 0.52) / 0.36) * (w + 60);
        tctx.fillStyle = '#dc2626';
        tctx.beginPath();
        tctx.ellipse(bx, groundY - 26, 34, 18, 0, 0, Math.PI * 2);
        tctx.fill();
      }
    } else if (mv.anim === 'judgment' && phase >= 0.25) {
      tctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      tctx.strokeStyle = '#facc15';
      tctx.lineWidth = 2;
      tctx.fillRect(w * 0.5 - 125, 28, 250, 56);
      tctx.strokeRect(w * 0.5 - 125, 28, 250, 56);
      tctx.fillStyle = '#fde047';
      tctx.font = 'bold 12px Inter, sans-serif';
      tctx.textAlign = 'center';
      tctx.fillText('JULGAMENTO: CONFISCO / PENA DE MORTE', w * 0.5, 52);
      tctx.fillStyle = '#e2e8f0';
      tctx.font = '11px Inter, sans-serif';
      tctx.fillText('Apresente provas: F / G / H', w * 0.5, 72);
    } else if (mv.anim === 'jackpot' && phase >= 0.28) {
      tctx.fillStyle = '#4ade80';
      tctx.font = 'bold 16px Inter, sans-serif';
      tctx.textAlign = 'center';
      tctx.fillText(phase < 0.55 ? 'SORTEANDO JACKPOT...' : 'JACKPOT! 100 CE + 30 HP/s', w * 0.5, 46);
      if (phase >= 0.55) {
        tctx.strokeStyle = '#22c55e';
        tctx.lineWidth = 3;
        tctx.beginPath();
        tctx.ellipse(p1X, groundY - 62, 32, 56, 0, 0, Math.PI * 2);
        tctx.stroke();
      }
    } else if (mv.anim === 'discharge' && phase >= 0.3 && phase <= 0.75) {
      tctx.strokeStyle = effColor;
      tctx.shadowColor = effColor;
      tctx.shadowBlur = 16;
      tctx.lineWidth = 6;
      tctx.beginPath();
      tctx.moveTo(p2X, 24);
      tctx.lineTo(p2X - 12, 90);
      tctx.lineTo(p2X + 12, 130);
      tctx.lineTo(p2X, groundY);
      tctx.stroke();
    } else if (mv.anim === 'staff' && phase >= 0.25) {
      tctx.strokeStyle = '#22d3ee';
      tctx.lineWidth = 4;
      tctx.beginPath();
      tctx.moveTo(240, groundY);
      tctx.lineTo(240, groundY - 75);
      tctx.stroke();
      if (phase >= 0.55 && phase <= 0.85) {
        tctx.strokeStyle = '#67e8f9';
        tctx.lineWidth = 3;
        tctx.beginPath();
        tctx.moveTo(p1X, groundY - 60);
        tctx.lineTo(180, groundY - 72);
        tctx.lineTo(240, groundY - 48);
        tctx.stroke();
      }
    } else if (mv.anim === 'chain' && phase >= 0.2 && phase <= 0.8) {
      const ang = phase * 24;
      const rx = 125;
      const ry = 46;
      tctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
      tctx.lineWidth = 3.5;
      tctx.beginPath();
      tctx.ellipse(p1X, groundY - 68, rx, ry, 0, ang - 2.2, ang + 0.3);
      tctx.stroke();
      tctx.fillStyle = '#f8fafc';
      tctx.beginPath();
      tctx.arc(p1X + Math.cos(ang) * rx, groundY - 68 + Math.sin(ang) * ry, 5, 0, Math.PI * 2);
      tctx.fill();
    } else if (mv.anim === 'doors' && phase >= 0.35 && phase <= 0.8) {
      tctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
      tctx.strokeStyle = '#4ade80';
      tctx.lineWidth = 2.5;
      tctx.fillRect(285, groundY - 108, 74, 108);
      tctx.strokeRect(285, groundY - 108, 74, 108);
    } else if ((mv.anim === 'buff' || mv.anim === 'amber') && phase >= 0.25) {
      tctx.strokeStyle = effColor;
      tctx.lineWidth = 3;
      tctx.beginPath();
      tctx.ellipse(p1X, groundY - 62, 30, 54, 0, 0, Math.PI * 2);
      tctx.stroke();
    }
    tctx.restore();
  }

  if (ui.btnTutP1) ui.btnTutP1.addEventListener('click', () => openTutorial(selectedP1));
  if (ui.btnTutP2) ui.btnTutP2.addEventListener('click', () => openTutorial(selectedP2));
  if (ui.btnTutClose) ui.btnTutClose.addEventListener('click', closeTutorial);
  if (ui.tutCharSelect) {
    ui.tutCharSelect.addEventListener('change', () => {
      tutCharId = ui.tutCharSelect.value;
      tutMoveIdx = 0;
      renderTutorialPanel();
    });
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
    else if (mode === 'tower') {
      const isBoss = towerLadder.length > 0 && towerIndex === towerLadder.length - 1;
      ui.p2Name.textContent = isBoss ? `BOSS FINAL — ${p2.name}` : `TORRE ${towerIndex + 1}/${towerLadder.length || 9} — ${p2.name}`;
    } else if (mode === 'training') ui.p2Name.textContent = `${p2.name} (TREINO)`;
    else ui.p2Name.textContent = `P2 — ${p2.name}`;
    ui.p2Name.style.color = p2.accent;
  }

  function showBanner(text, autoHideFrames = 0, flawless = false) {
    ui.banner.textContent = text;
    ui.banner.classList.toggle('show', Boolean(text));
    ui.banner.classList.toggle('flawless', Boolean(text && flawless));
    bannerTimer = autoHideFrames;
  }

  function startMatch() {
    setPaused(false);
    p1.roundsWon = 0;
    p2.roundsWon = 0;
    p1.flawlessWins = 0;
    p2.flawlessWins = 0;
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
    entities.clear();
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
      if (mode === 'tower' && towerLadder.length > 0) {
        const isBoss = towerIndex === towerLadder.length - 1;
        ui.roundLabel.textContent = isBoss ? `BOSS FINAL · R${roundNumber}` : `LUTA ${towerIndex + 1}/${towerLadder.length} · R${roundNumber}`;
        showBanner(isBoss && roundNumber === 1 ? `BOSS FINAL: ${p2.name}!\nROUND ${roundNumber}` : `ROUND ${roundNumber}`);
      } else {
        ui.roundLabel.textContent = `ROUND ${roundNumber}`;
        showBanner(`ROUND ${roundNumber}`);
      }
      ui.timer.textContent = '99';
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

    const p1Air = Boolean(p1.currentMove && p1.currentMove.air);
    const p2Air = Boolean(p2.currentMove && p2.currentMove.air);
    const p2Priority = p2Air && !p1Air;

    const applyHit1 = () => {
      if (p1Hit && p1Hit.hitData.hitsObstacles) {
        obstacles.damageObstaclesInBox(p1Hit.box, 14, fx);
      }
      if (p1Hit && boxesOverlap(p1Hit.box, p2Hurt)) {
        const res = p2.receiveHit(p1Hit.hitData, p1, fx, p1SureHit, p1Hit.reinforced);
        if (res) {
          p1.markHitResolved(p1Hit.hitIndex, res.blocked);
          domains.onFighterDamaged(p2, res.damageDealt || 0, fx);
          if (!res.blocked) domains.onFighterPhysicalHit(p1);
          maxHitstop = Math.max(maxHitstop, res.hitstop);
          maxShake = Math.max(maxShake, res.shake);
          trainingRegenDelay = 90;
        }
      } else if (p1Hit && domains.tryHitClosedBarrier(p1, p1Hit.box, p1Hit.hitData, fx)) {
        p1.markHitResolved(p1Hit.hitIndex, false);
        maxHitstop = Math.max(maxHitstop, 4);
        maxShake = Math.max(maxShake, 3);
      }
    };

    const applyHit2 = () => {
      if (p2Hit && p2Hit.hitData.hitsObstacles) {
        obstacles.damageObstaclesInBox(p2Hit.box, 14, fx);
      }
      if (p2Hit && boxesOverlap(p2Hit.box, p1Hurt)) {
        const res = p1.receiveHit(p2Hit.hitData, p2, fx, p2SureHit, p2Hit.reinforced);
        if (res) {
          p2.markHitResolved(p2Hit.hitIndex, res.blocked);
          domains.onFighterDamaged(p1, res.damageDealt || 0, fx);
          if (!res.blocked) domains.onFighterPhysicalHit(p2);
          maxHitstop = Math.max(maxHitstop, res.hitstop);
          maxShake = Math.max(maxShake, res.shake);
        }
      } else if (p2Hit && domains.tryHitClosedBarrier(p2, p2Hit.box, p2Hit.hitData, fx)) {
        p2.markHitResolved(p2Hit.hitIndex, false);
        maxHitstop = Math.max(maxHitstop, 4);
        maxShake = Math.max(maxShake, 3);
      }
    };

    if (p2Priority) {
      applyHit2();
      if (p1.state !== 'HITSTUN' && p1.state !== 'KNOCKDOWN' && p1.state !== 'KO') {
        applyHit1();
      }
    } else {
      applyHit1();
      if (!(p1Air && !p2Air && (p2.state === 'HITSTUN' || p2.state === 'KNOCKDOWN' || p2.state === 'KO'))) {
        applyHit2();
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
    const flawless = Boolean(winner && winner.isFlawlessVictory());

    if (winner === p1 || winner === p2) {
      winner.roundsWon++;
      if (flawless) {
        winner.flawlessWins = (winner.flawlessWins || 0) + 1;
        fx.spawnText(winner.x, winner.y - 148, 'HUMILHOU!', '#fde047');
        const mainText = winner.roundsWon >= 2 ? `${winner.name} VENCEU!` : `${suffix}K.O.`;
        showBanner(`${mainText}\nHUMILHOU! VITÓRIA PERFEITA!`, 0, true);
      } else {
        showBanner(winner.roundsWon >= 2 ? `${winner.name} VENCEU!` : `${suffix}K.O.`);
      }
    } else {
      showBanner('EMPATE!');
    }
    updateRoundDots();
  }

  function stepSimulation() {
    if (onlineOpen || charSelectOpen || paused) return;

    // Guest (P2) Online mode: send local WASD inputs + run smooth local extrapolation between Host snapshots!
    if (mode === 'online' && net && net.isGuest()) {
      if (net.isConnected()) {
        sendGuestInput();
        stepGuestPrediction();
      }
      return;
    }

    if (matchResultOpen) {
      matchResultTimer--;
      const secs = Math.max(1, Math.ceil(matchResultTimer / 60));
      ui.mrSub.textContent = towerAdvancing ? `Próxima luta em ${secs}s...` : `Voltando ao menu em ${secs}s...`;
      if (matchResultTimer <= 0) {
        returnToMenuFromResult();
      }
      fx.update();
      return;
    }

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

    if (domains.isJudgmentActive()) {
      const def = domains.judgment.defendant;
      const defInput = def === p1
        ? SF.Input.readPlayer('p1', keys)
        : (mode === 'online' ? consumeRemoteP2Input() : (mode === 'pvp' ? SF.Input.readPlayer('p2', keys) : ai.getJudgmentInput(def, domains.judgment)));
      domains.submitJudgmentInput(def, defInput, fx, showBanner);
      domains.update(p1, p2, fx, roundPhase, showBanner);
      fx.update();
      if (mode === 'online' && net && net.isHost() && net.isConnected()) {
        net.send(buildSnapshot());
      }
      return;
    }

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
          showMatchResult();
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
    if (mode === 'online' && net && net.isHost()) {
      p2.setInput(consumeRemoteP2Input());
    } else if (mode === 'pvp') {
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

    p1.update(p2, fx, projectiles, summons, domains, allowControl, entities);
    p2.update(p1, fx, projectiles, summons, domains, allowControl, entities);

    if (ui.cheatInfEnergy && ui.cheatInfEnergy.checked) {
      p1.energy = p1.maxEnergy;
      p1.reserveEnergy = p1.maxReserve;
      p2.energy = p2.maxEnergy;
      p2.reserveEnergy = p2.maxReserve;
    }

    // Check Domain Expansion activations (handles simultaneous same-frame activation cleanly!)
    if (p1.wantsDomainExpansion) {
      p1.wantsDomainExpansion = false;
      const dRes = domains.activate(p1, fx, showBanner, p2);
      hitstopFrames = Math.max(hitstopFrames, dRes.hitstop);
      shakeMag = Math.max(shakeMag, dRes.shake);
    }
    if (p2.wantsDomainExpansion) {
      p2.wantsDomainExpansion = false;
      const dRes = domains.activate(p2, fx, showBanner, p1);
      hitstopFrames = Math.max(hitstopFrames, dRes.hitstop);
      shakeMag = Math.max(shakeMag, dRes.shake);
    }

    resolvePushboxes();
    if (roundPhase === 'FIGHT') {
      resolveCombat();

      const prevP1Hp = p1.hp;
      const prevP2Hp = p2.hp;
      const projRes = projectiles.update(p1, p2, fx, WORLD_W, obstacles, domains);
      if (projRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, projRes.hitstop);
      if (projRes.shake > 0) shakeMag = Math.max(shakeMag, projRes.shake);

      const obRes = obstacles.update(p1, p2, fx, domains);
      if (obRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, obRes.hitstop);
      if (obRes.shake > 0) shakeMag = Math.max(shakeMag, obRes.shake);

      const sumRes = summons.update(p1, p2, fx, projectiles, GROUND_Y, STAGE_LEFT, STAGE_RIGHT, domains);
      if (sumRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, sumRes.hitstop);
      if (sumRes.shake > 0) shakeMag = Math.max(shakeMag, sumRes.shake);
      if (sumRes.banner) showBanner(sumRes.banner, 60);

      const entRes = entities.update(p1, p2, fx, projectiles, domains);
      if (entRes.hitstop > 0) hitstopFrames = Math.max(hitstopFrames, entRes.hitstop);
      if (entRes.shake > 0) shakeMag = Math.max(shakeMag, entRes.shake);

      // Track projectile/summon damage for Domain Clash integrity
      if (p1.hp < prevP1Hp) domains.onFighterDamaged(p1, prevP1Hp - p1.hp, fx);
      if (p2.hp < prevP2Hp) {
        domains.onFighterDamaged(p2, prevP2Hp - p2.hp, fx);
        trainingRegenDelay = 90;
      }

      domains.update(p1, p2, fx, roundPhase, showBanner);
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
      if (p1.hp < p1.maxHp) p1.tookDamageThisRound = true;
      if (p2.hp < p2.maxHp) p2.tookDamageThisRound = true;
      const p1Dead = p1.hp <= 0 || (p1.hasCursedEnergy() && p1.energy <= 0);
      const p2Dead = p2.hp <= 0 || (p2.hasCursedEnergy() && p2.energy <= 0);
      if (p1Dead && p2Dead) {
        finishRound(null);
      } else if ((p1Dead || p2Dead) && !summons.hasActiveBull()) {
        if (p2Dead) finishRound(p1, (p2.hasCursedEnergy() && p2.energy <= 0) ? 'EXAUSTÃO' : '');
        else finishRound(p2, (p1.hasCursedEnergy() && p1.energy <= 0) ? 'EXAUSTÃO' : '');
      }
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

    // Host (P1) broadcasts compact 60 Hz state snapshot + synced SFX to Guest!
    if (mode === 'online' && net && net.isHost() && net.isConnected()) {
      net.send(buildSnapshot());
    }
  }

  function updateStatusPill(el, fighter, opponent) {
    const jackpot = fighter.getStatus('jackpot');
    if (jackpot) {
      el.textContent = `JACKPOT ${Math.ceil(jackpot.duration / 60)}s`;
      el.className = 'status-pill';
      return;
    }
    const trans = fighter.getStatus('transformation');
    if (trans) {
      el.textContent = `ÂMBAR ${Math.ceil(trans.duration / 60)}s`;
      el.className = 'status-pill warn';
      return;
    }
    const sword = fighter.getStatus('executionerSword');
    if (sword) {
      el.textContent = `ESPADA ${Math.ceil(sword.duration / 60)}s`;
      el.className = 'status-pill';
      return;
    }
    if (fighter.hasStatus('confiscation')) {
      el.textContent = 'CONFISCADO';
      el.className = 'status-pill warn';
      return;
    }
    const poison = fighter.getStatus('poison');
    if (poison) {
      el.textContent = `VENENO ${poison.stacks || 1}x`;
      el.className = 'status-pill warn';
      return;
    }
    if (fighter.bodyReinforceActive) {
      el.textContent = 'REFORÇO';
      el.className = 'status-pill';
      return;
    }
    if (fighter.soulDebuffFrames > 0) {
      const pctOff = Math.round((1 - (fighter.soulHealMult || 0.5)) * 100);
      el.textContent = `-${pctOff}% CURA`;
      el.className = 'status-pill warn';
      return;
    }
    if (fighter.charId === 'kashimo' && opponent) {
      const ch = opponent.getStatus('electricCharge');
      const stacks = ch ? ch.stacks : 0;
      el.textContent = `CARGAS ${stacks}/5`;
      el.className = 'status-pill' + (stacks < 5 ? ' dim' : '');
      return;
    }
    if (fighter.charId === 'toji') {
      el.textContent = fighter.ultimateUsed ? 'CAÇADOR 0/1' : 'CAÇADOR 1/1';
      el.className = 'status-pill' + (fighter.ultimateUsed ? ' dim' : '');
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
    el.textContent = fighter.charDef.passiveName.slice(0, 10).toUpperCase();
    el.className = 'status-pill dim';
  }

  function syncFighterHud(f, opp, els) {
    const pct = Math.max(0, (f.hp / f.maxHp) * 100);
    els.hp.style.width = `${pct}%`;
    els.hpDrain.style.width = `${pct}%`;
    els.hpText.textContent = `${Math.ceil(f.hp)} / ${f.maxHp} HP`;

    if (!f.hasCursedEnergy()) {
      els.energy.style.width = '0%';
      els.energy.classList.remove('ready', 'danger');
      els.energyText.textContent = 'SEM CE';
      els.reserve.textContent = `STM ${Math.floor(f.stamina)}/${f.maxStamina} · FÍSICO`;
      els.reserve.classList.remove('empty');
    } else {
      const bf = Math.round(f.getBlackFlashChance(false) * 100);
      els.energy.style.width = `${(f.energy / f.maxEnergy) * 100}%`;
      els.energy.classList.toggle('ready', f.charDef.capabilities.expandDomain && f.energy >= (f.charDef.domain?.reqEnergy || 55) && !f.techniqueBurnout);
      els.energy.classList.toggle('danger', f.energy <= 15 || f.techniqueBurnout);
      els.energyText.textContent = f.techniqueBurnout
        ? 'QUEIMADA!'
        : (f.energy <= 15 ? `PERIGO ${Math.ceil(f.energy)}` : (domains.hasActiveDomain(f) ? `DOM ${Math.floor(f.energy)}` : `CE ${Math.floor(f.energy)}`));
      const disc = f.kokusenHits > 0 ? ` · -${Math.round((1 - f.getEnergyCostMultiplier()) * 100)}%CE` : '';
      els.reserve.textContent = `RES ${Math.floor(f.reserveEnergy)} · BF ${bf}%${disc}`;
      els.reserve.classList.toggle('empty', f.reserveEnergy <= 0);
    }

    updateStatusPill(els.status, f, opp);
    els.stamina.style.width = `${(f.stamina / f.maxStamina) * 100}%`;
    els.state.textContent = f.currentMove ? f.currentMove.name : f.state;
  }

  function syncHud() {
    syncFighterHud(p1, p2, {
      hp: ui.p1Hp, hpDrain: ui.p1HpDrain, hpText: ui.p1HpText,
      energy: ui.p1Energy, energyText: ui.p1EnergyText,
      reserve: ui.p1Reserve, status: ui.p1Status,
      stamina: ui.p1Stamina, state: ui.p1State,
    });
    syncFighterHud(p2, p1, {
      hp: ui.p2Hp, hpDrain: ui.p2HpDrain, hpText: ui.p2HpText,
      energy: ui.p2Energy, energyText: ui.p2EnergyText,
      reserve: ui.p2Reserve, status: ui.p2Status,
      stamina: ui.p2Stamina, state: ui.p2State,
    });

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
    // Layer 1: Deep Shibuya Night Sky Gradient + Stars + Moon
    const sky = ctx.createLinearGradient(0, -420, 0, GROUND_Y);
    sky.addColorStop(0, '#060913');
    sky.addColorStop(0.45, '#11182c');
    sky.addColorStop(0.85, '#1e2640');
    sky.addColorStop(1, '#2a2438');
    ctx.fillStyle = sky;
    ctx.fillRect(-600, -600, WORLD_W + 1200, GROUND_Y + 600);

    // Subtle stars
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    for (let x = 40; x < WORLD_W; x += 130) {
      const sy = 40 + ((x * 53) % 180);
      const sr = (x % 3 === 0) ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(x, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Atmospheric Full Moon
    const moonX = WORLD_W * 0.5;
    const moonY = 115;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 24, moonX, moonY, 175);
    moonGlow.addColorStop(0, 'rgba(226, 232, 240, 0.35)');
    moonGlow.addColorStop(0.5, 'rgba(148, 163, 184, 0.1)');
    moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 175, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 38, 0, Math.PI * 2);
    ctx.fill();

    // Layer 2: Distant Skyscraper Silhouettes (hazy purple-blue depth)
    ctx.fillStyle = 'rgba(15, 21, 38, 0.72)';
    for (let x = -120; x < WORLD_W + 200; x += 165) {
      const bh = 210 + ((x * 41) % 210);
      const bw = 110 + ((x * 17) % 60);
      ctx.fillRect(x, GROUND_Y - bh, bw, bh);
    }

    // Layer 3: Midground City Buildings + Lit Windows + Neon Signs
    for (let x = 30; x < WORLD_W; x += 220) {
      const bh = 150 + ((x * 29) % 175);
      const bw = 115 + ((x * 19) % 65);
      const by = GROUND_Y - bh;

      ctx.fillStyle = '#0d121f';
      ctx.fillRect(x, by, bw, bh);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, by, bw, bh);

      // Rooftop antenna
      if (x % 440 < 220) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + bw * 0.5, by);
        ctx.lineTo(x + bw * 0.5, by - 28);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(x + bw * 0.5, by - 30, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lit apartment windows grid
      for (let wy = by + 18; wy < GROUND_Y - 36; wy += 24) {
        for (let wx = x + 14; wx < x + bw - 18; wx += 22) {
          if (((wx * 7 + wy * 13) % 5) === 0) continue;
          ctx.fillStyle = ((wx + wy) % 11 === 0) ? 'rgba(56, 189, 248, 0.35)' : 'rgba(250, 204, 21, 0.28)';
          ctx.fillRect(wx, wy, 10, 12);
        }
      }

      // Vertical Neon Sign on select buildings
      if (x % 660 < 220) {
        const neonColor = (x % 1320 < 660) ? '#38bdf8' : '#fb7185';
        ctx.fillStyle = 'rgba(10, 14, 24, 0.9)';
        ctx.strokeStyle = neonColor;
        ctx.lineWidth = 1.5;
        ctx.fillRect(x + bw - 22, by + 32, 14, 54);
        ctx.strokeRect(x + bw - 22, by + 32, 14, 54);
      }
    }

    // Layer 4: Sidewalk Curb, Guardrail & Streetlamps with Warm Light Cones
    ctx.fillStyle = '#151b2b';
    ctx.fillRect(-600, GROUND_Y - 26, WORLD_W + 1200, 26);
    ctx.fillStyle = '#252f47';
    ctx.fillRect(-600, GROUND_Y - 28, WORLD_W + 1200, 4);

    for (let x = 260; x < WORLD_W; x += 480) {
      // Lamp post
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y - 26);
      ctx.lineTo(x, GROUND_Y - 195);
      ctx.lineTo(x + 26, GROUND_Y - 195);
      ctx.stroke();

      // Warm glow cone
      const cone = ctx.createRadialGradient(x + 24, GROUND_Y - 190, 4, x + 24, GROUND_Y - 80, 160);
      cone.addColorStop(0, 'rgba(253, 224, 71, 0.32)');
      cone.addColorStop(0.55, 'rgba(251, 146, 60, 0.08)');
      cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(x + 14, GROUND_Y - 192);
      ctx.lineTo(x + 120, GROUND_Y);
      ctx.lineTo(x - 70, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x + 24, GROUND_Y - 192, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layer 5: Asphalt Street Floor + Road Lane Dashes + Perspective Grid
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 320);
    floor.addColorStop(0, '#273045');
    floor.addColorStop(0.4, '#1b2233');
    floor.addColorStop(1, '#0e131e');
    ctx.fillStyle = floor;
    ctx.fillRect(-600, GROUND_Y, WORLD_W + 1200, 400);

    // Road center dashed yellow markings
    ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
    for (let x = 80; x < WORLD_W - 80; x += 140) {
      ctx.fillRect(x, GROUND_Y + 38, 72, 5);
    }

    // Perspective street tiles
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.5;
    for (let x = 100; x <= WORLD_W - 100; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x + (x - WORLD_W * 0.5) * 0.14, GROUND_Y + 140);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-600, GROUND_Y);
    ctx.lineTo(WORLD_W + 600, GROUND_Y);
    ctx.stroke();

    // Arena edge energy barrier markers
    ctx.fillStyle = 'rgba(245, 158, 11, 0.65)';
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

    // Draw base stage unless replaced by a Closed Domain (with victim trapped) / Clash
    const domEntry = domains.getDominantEntry();
    const replacedSky = domains.hasAny() && (domains.isClashing() || (domEntry && !domEntry.isOpen && domEntry.victimTrapped));
    if (!replacedSky) {
      drawBaseWorldStage();
    }
    domains.drawWorldStage(ctx, WORLD_W, CANVAS_H, GROUND_Y);

    // Draw destructible Cars & Rocks
    obstacles.draw(ctx);

    summons.draw(ctx, showHitboxes);
    entities.draw(ctx, showHitboxes);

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
    if (charSelectOpen) {
      renderCharPreviews(now);
    }
    if (tutOpen) {
      renderTutorialCanvas(now);
    }
    requestAnimationFrame(loop);
  }

  // =========================================================================
  // ONLINE P2P NETCODE (Host Authoritative + Guest Prediction + SFX Sync)
  // =========================================================================
  const net = window.arenaOnline || null;
  const LATCH_KEYS = ['punch', 'kick', 'special', 'technique', 'domain', 'reserve', 'dash', 'up', 'bodyReinforce'];
  let remoteP2Input = SF.Input.createEmptyInput();
  let remoteP2Latch = {};
  let inSeqOut = 0;
  let inSeqIn = 0;
  let stSeqOut = 0;
  let stSeqIn = 0;
  let pendingSfx = [];
  let replayingRemoteSfx = false;
  let currentBannerText = '';

  // Smooth position reconciliation: lerp small diffs (<90px), instant snap large diffs (>90px)
  function blendPos(cur, target, factor) {
    return Math.abs(target - cur) > 90 ? target : cur + (target - cur) * factor;
  }

  // Wrap SF.Sound methods so Host automatically syncs all SFX to Guest inside 60 Hz snapshots
  if (SF.Sound) {
    const soundFns = [
      'whiff', 'hit', 'block', 'dash', 'jump', 'ko', 'kokusen',
      'castEnergy', 'castFire', 'domainExpand', 'shieldBreak', 'heal',
      'ultimate', 'parry', 'clap', 'summon', 'gavel', 'jackpot', 'lightning', 'poison',
    ];
    for (const fnName of soundFns) {
      if (typeof SF.Sound[fnName] !== 'function') continue;
      const orig = SF.Sound[fnName];
      SF.Sound[fnName] = function (...args) {
        if (!replayingRemoteSfx && mode === 'online' && net && net.isHost() && net.isConnected()) {
          pendingSfx.push([fnName, ...args]);
        }
        return orig.apply(this, args);
      };
    }
  }

  // Track banner text for snapshot sync
  const origShowBanner = showBanner;
  showBanner = function (text, autoHideFrames = 0) {
    currentBannerText = text || '';
    return origShowBanner(text, autoHideFrames);
  };

  function sendGuestInput() {
    if (!net || !net.isConnected()) return;
    // Guest uses comfortable P1 WASD controls on their own keyboard!
    const inp = SF.Input.readPlayer('p1', keys);
    net.send({ t: 'in', q: ++inSeqOut, i: inp });
  }

  function consumeRemoteP2Input() {
    const merged = Object.assign({}, remoteP2Input);
    for (const k of LATCH_KEYS) {
      if (remoteP2Latch[k]) {
        merged[k] = true;
        remoteP2Latch[k] = false;
      }
    }
    return merged;
  }

  function packFighter(f) {
    return [
      Math.round(f.x * 10) / 10,
      Math.round(f.y * 10) / 10,
      Math.round(f.vx * 10) / 10,
      Math.round(f.vy * 10) / 10,
      f.facing,
      f.grounded ? 1 : 0,
      Math.round(f.hp * 10) / 10,
      f.maxHp,
      Math.round(f.energy * 10) / 10,
      Math.round(f.reserveEnergy * 10) / 10,
      Math.round(f.stamina * 10) / 10,
      f.maxStamina,
      f.state,
      f.stateFrame,
      f.moveName || '',
      f.roundsWon,
      f.comboDone,
      f.comboTimer,
      f.simpleDomainActive ? 1 : 0,
      f.bodyReinforceActive ? 1 : 0,
      f.techniqueBurnout ? 1 : 0,
      f.ultimateUsed ? 1 : 0,
      Math.round(f.blackFlashBonus * 1000) / 1000,
      f.soulDebuffFrames,
      f.invulnFrames,
      f.kokusenHits || 0,
      f.charId,
    ];
  }

  function unpackFighter(f, d) {
    if (!d) return;
    if (d[26] && f.charId !== d[26]) {
      f.setCharacter(d[26], f === p2 && p1.charId === d[26]);
    }
    f.x = blendPos(f.x, d[0], 0.45);
    f.y = blendPos(f.y, d[1], 0.45);
    f.vx = d[2];
    f.vy = d[3];
    f.facing = d[4];
    f.grounded = Boolean(d[5]);
    f.hp = d[6];
    f.maxHp = d[7];
    f.energy = d[8];
    f.reserveEnergy = d[9];
    f.stamina = d[10];
    f.maxStamina = d[11];
    f.state = d[12];
    f.stateFrame = d[13];
    f.moveName = d[14] || null;
    f.currentMove = f.moveName ? (SF.MOVES[f.moveName] || null) : null;
    f.roundsWon = d[15];
    f.comboDone = d[16];
    f.comboTimer = d[17];
    f.simpleDomainActive = Boolean(d[18]);
    f.bodyReinforceActive = Boolean(d[19]);
    f.techniqueBurnout = Boolean(d[20]);
    f.ultimateUsed = Boolean(d[21]);
    f.blackFlashBonus = d[22];
    f.soulDebuffFrames = d[23];
    f.invulnFrames = d[24];
    f.kokusenHits = d[25] || 0;
  }

  function buildSnapshot() {
    return {
      t: 'st',
      q: ++stSeqOut,
      p1: packFighter(p1),
      p2: packFighter(p2),
      rp: roundPhase,
      rn: roundNumber,
      rt: roundTimer,
      bn: currentBannerText,
      sh: Math.round(shakeMag * 10) / 10,
      ob: obstacles.list.map((o) => (o.alive ? Math.round(o.hp) : 0)),
      pr: projectiles.list.filter((x) => x.alive).map((x) => ({
        t: x.type,
        o: x.owner === p1 ? 1 : 2,
        x: Math.round(x.x),
        y: Math.round(x.y),
        vx: Math.round(x.vx * 10) / 10,
        vy: Math.round(x.vy * 10) / 10,
        r: x.radius,
        f: x.facing,
        l: x.life,
        sh: x.sureHit ? 1 : 0,
        cm: x.colorMain,
        cc: x.colorCore,
        pr: x.pullRadius || 0,
      })),
      sm: summons.list.filter((s) => s.alive).map((s) => ({
        t: s.type,
        o: s.owner === p1 ? 1 : 2,
        x: Math.round(s.x),
        y: Math.round(s.y),
        f: s.facing,
        l: s.life,
        w: s.w,
        h: s.h,
        tr: s.tongueReach || 0,
      })),
      en: entities.list.filter((e) => e.alive).map((e) => ({
        t: e.type,
        o: e.owner === p1 ? 1 : 2,
        x: Math.round(e.x),
        y: Math.round(e.y),
        f: e.facing || 1,
        l: e.life || 0,
      })),
      dm: domains.entries.map((d) => ({
        o: d.owner === p1 ? 1 : 2,
        ox: Math.round(d.originX),
        r: d.radius,
        io: d.isOpen ? 1 : 0,
        el: d.elapsed,
        int: Math.round(d.integrity),
        mi: d.maxIntegrity,
        vt: d.victimTrapped ? 1 : 0,
      })),
      sfx: pendingSfx.splice(0),
    };
  }

  function applySnapshot(msg) {
    if (msg.q <= stSeqIn) return; // Discard out-of-order / old UDP packets!
    stSeqIn = msg.q;

    unpackFighter(p1, msg.p1);
    unpackFighter(p2, msg.p2);

    roundPhase = msg.rp;
    roundNumber = msg.rn;
    roundTimer = msg.rt;
    ui.roundLabel.textContent = `ROUND ${roundNumber}`;
    ui.timer.textContent = String(roundTimer).padStart(2, '0');
    updateRoundDots();
    if (msg.bn !== currentBannerText) {
      origShowBanner(msg.bn || '');
      currentBannerText = msg.bn || '';
    }
    if (msg.sh > shakeMag) shakeMag = msg.sh;

    // Sync obstacles
    if (Array.isArray(msg.ob)) {
      for (let i = 0; i < obstacles.list.length && i < msg.ob.length; i++) {
        obstacles.list[i].hp = msg.ob[i];
        obstacles.list[i].alive = msg.ob[i] > 0;
      }
    }

    // Sync visual projectiles
    projectiles.list = (msg.pr || []).map((x) => ({
      type: x.t,
      owner: x.o === 1 ? p1 : p2,
      x: x.x,
      y: x.y,
      vx: x.vx,
      vy: x.vy,
      radius: x.r,
      facing: x.f,
      life: x.l,
      sureHit: Boolean(x.sh),
      colorMain: x.cm,
      colorCore: x.cc,
      pullRadius: x.pr || 0,
      alive: true,
    }));

    // Sync visual summons
    summons.list = (msg.sm || []).map((s) => ({
      type: s.t,
      owner: s.o === 1 ? p1 : p2,
      x: s.x,
      y: s.y,
      facing: s.f,
      life: s.l,
      w: s.w || 48,
      h: s.h || 36,
      tongueReach: s.tr || 0,
      alive: true,
    }));

    // Sync visual entities
    entities.list = (msg.en || []).map((e) => ({
      type: e.t,
      owner: e.o === 1 ? p1 : p2,
      x: e.x,
      y: e.y,
      facing: e.f,
      life: e.l,
      alive: true,
    }));

    // Sync visual domains
    domains.entries = (msg.dm || []).map((d) => {
      const own = d.o === 1 ? p1 : p2;
      return {
        owner: own,
        config: own.charDef.domain || { type: 'infiniteVoid', name: 'DOMÍNIO' },
        originX: d.ox,
        radius: d.r,
        isOpen: Boolean(d.io),
        elapsed: d.el,
        integrity: d.int,
        maxIntegrity: d.mi,
        victimTrapped: Boolean(d.vt),
      };
    });

    // Replay synced SFX from Host!
    if (Array.isArray(msg.sfx) && msg.sfx.length > 0 && SF.Sound) {
      replayingRemoteSfx = true;
      for (const item of msg.sfx) {
        const fn = SF.Sound[item[0]];
        if (typeof fn === 'function') {
          try { fn.apply(SF.Sound, item.slice(1)); } catch (_) {}
        }
      }
      replayingRemoteSfx = false;
    }
  }

  function stepGuestPrediction() {
    if (shakeMag > 0) {
      shakeMag *= 0.82;
      if (shakeMag < 0.4) shakeMag = 0;
    }
    // Smooth velocity extrapolation between Host snapshots
    for (const f of [p1, p2]) {
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x + f.vx * 0.5));
      if (!f.grounded) f.y = Math.min(GROUND_Y, f.y + f.vy * 0.5);
      f.idleTime++;
      f.updatePose(fx);
    }
    for (const pr of projectiles.list) {
      pr.x += pr.vx * 0.5;
      pr.y += pr.vy * 0.5;
      pr.life++;
    }
    // Update dynamic camera smoothly
    const dist = Math.abs(p1.x - p2.x);
    const desiredZoom = Math.max(0.44, Math.min(1.04, 820 / (dist + 380)));
    camZoom += (desiredZoom - camZoom) * 0.1;
    const halfViewW = (CANVAS_W * 0.5) / camZoom;
    const desiredCamX = halfViewW * 2 >= WORLD_W
      ? WORLD_W * 0.5
      : Math.max(halfViewW, Math.min(WORLD_W - halfViewW, (p1.x + p2.x) * 0.5));
    camX += (desiredCamX - camX) * 0.14;

    fx.update();
    syncHud();
  }

  function openOnlineOverlay() {
    onlineOpen = true;
    closeCharSelect();
    for (const k in keys) keys[k] = false;
    if (ui.onlineOverlay) ui.onlineOverlay.classList.add('open');
  }

  function closeOnlineOverlay() {
    onlineOpen = false;
    if (ui.onlineOverlay) ui.onlineOverlay.classList.remove('open');
  }

  function updateOnlineBadge() {
    if (!ui.onlineBadge) return;
    if (net && net.isConnected()) {
      const roleTag = net.isHost() ? 'HOST P1' : 'GUEST P2';
      ui.onlineBadge.textContent = `${roleTag} · ${net.ping || '--'}ms`;
      ui.onlineBadge.style.display = 'inline-block';
    } else {
      ui.onlineBadge.style.display = 'none';
    }
  }

  if (net) {
    net.on({
      status(s) {
        if (ui.onlineStatusText) ui.onlineStatusText.textContent = s.detail || s.state;
        if (ui.btnOnlineDisconnect) {
          ui.btnOnlineDisconnect.style.display = (s.state === 'waiting' || s.state === 'connected' || s.state === 'connecting') ? 'inline-block' : 'none';
        }
        if (ui.onlineRoomBox) {
          ui.onlineRoomBox.style.display = (net.isHost() && s.code) ? 'flex' : 'none';
        }
        if (ui.onlineRoomCode && s.code) ui.onlineRoomCode.textContent = s.code;
        if (ui.onlinePingText) ui.onlinePingText.style.display = s.connected ? 'inline-block' : 'none';
        updateOnlineBadge();

        if (s.state === 'connected') {
          inSeqOut = 0; inSeqIn = 0; stSeqOut = 0; stSeqIn = 0;
          pendingSfx.length = 0;
          remoteP2Input = SF.Input.createEmptyInput();
          remoteP2Latch = {};
          closeOnlineOverlay();
          openCharSelect();
          if (net.isHost()) {
            net.send({ t: 'char', slot: 1, id: selectedP1 });
          } else {
            net.send({ t: 'char', slot: 2, id: selectedP2 });
          }
        }
      },
      ping(ms) {
        if (ui.onlinePingText) ui.onlinePingText.textContent = `PING: ${ms} ms`;
        updateOnlineBadge();
      },
      data(msg) {
        if (!msg || !msg.t) return;
        if (msg.t === 'in' && net.isHost()) {
          if (msg.q <= inSeqIn) return;
          inSeqIn = msg.q;
          remoteP2Input = Object.assign(SF.Input.createEmptyInput(), msg.i || {});
          for (const k of LATCH_KEYS) {
            if (remoteP2Input[k]) remoteP2Latch[k] = true;
          }
          return;
        }
        if (msg.t === 'st' && net.isGuest()) {
          applySnapshot(msg);
          return;
        }
        if (msg.t === 'char') {
          if (msg.slot === 1) selectedP1 = msg.id;
          else if (msg.slot === 2) selectedP2 = msg.id;
          if (charSelectOpen) refreshCharSelect();
          return;
        }
        if (msg.t === 'start' && net.isGuest()) {
          selectedP1 = msg.p1 || selectedP1;
          selectedP2 = msg.p2 || selectedP2;
          stSeqIn = 0;
          closeCharSelect();
          applyCharacterSelection();
          startMatch();
          return;
        }
      },
    });

    if (ui.btnOnlineCreate) {
      ui.btnOnlineCreate.addEventListener('click', () => {
        net.createRoom().catch(() => {});
      });
    }
    if (ui.btnOnlineJoin) {
      ui.btnOnlineJoin.addEventListener('click', () => {
        const code = ui.onlineJoinInput ? ui.onlineJoinInput.value : '';
        net.joinRoom(code).catch(() => {});
      });
    }
    if (ui.btnOnlineCopy) {
      ui.btnOnlineCopy.addEventListener('click', () => {
        const url = `${location.origin}${location.pathname}?sala=${net.code}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => {
            ui.btnOnlineCopy.textContent = 'LINK COPIADO!';
            setTimeout(() => { ui.btnOnlineCopy.textContent = 'COPIAR LINK'; }, 1800);
          }).catch(() => {});
        }
      });
    }
    if (ui.btnOnlineDisconnect) {
      ui.btnOnlineDisconnect.addEventListener('click', () => {
        net.disconnect();
      });
    }
    if (ui.btnOnlineClose) {
      ui.btnOnlineClose.addEventListener('click', () => {
        closeOnlineOverlay();
        if (!net.isConnected()) {
          mode = 'cpu';
          ui.modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === 'cpu'));
          openCharSelect();
        }
      });
    }
  }

  applyCharacterSelection();

  // Auto-join invite link (?sala=XXXX)!
  const inviteSala = new URLSearchParams(location.search).get('sala');
  if (inviteSala && net) {
    mode = 'online';
    ui.modeButtons.forEach((b) => b.classList.toggle('active', b.dataset.mode === 'online'));
    openOnlineOverlay();
    if (ui.onlineJoinInput) ui.onlineJoinInput.value = inviteSala.toUpperCase();
    net.joinRoom(inviteSala).catch(() => {});
  } else {
    openCharSelect();
  }
  requestAnimationFrame(loop);
})(window.StickFight);
