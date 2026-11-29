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
  };

  let mode = 'cpu'; // 'cpu' | 'training' | 'pvp'
  let showHitboxes = false;
  let charSelectOpen = false;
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

  if (ui.cpuDifficulty) {
    ai.setDifficulty(ui.cpuDifficulty.value);
    ui.cpuDifficulty.addEventListener('change', () => {
      ai.setDifficulty(ui.cpuDifficulty.value);
      if (charSelectOpen) refreshCharSelect();
    });
  }

  ui.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      ui.modeButtons.forEach((b) => b.classList.toggle('active', b === btn));
      if (ui.cpuDifficulty) ui.cpuDifficulty.disabled = mode !== 'cpu';
      updateFighterNameLabels();
      if (charSelectOpen) {
        refreshCharSelect();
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

  function refreshCharSelect() {
    const mirror = selectedP1 === selectedP2;
    const diffNames = { easy: 'FÁCIL', medium: 'MÉDIO', hard: 'DIFÍCIL', insane: 'MONSTRO' };
    const diffTag = ui.cpuDifficulty ? (diffNames[ui.cpuDifficulty.value] || 'MÉDIO') : 'MÉDIO';
    ui.csP2Title.textContent = mode === 'pvp' ? 'JOGADOR 2' : (mode === 'training' ? 'BONECO DE TREINO' : `CPU (${diffTag})`);
    buildCharGrid(ui.csP1Grid, selectedP1, (id) => {
      selectedP1 = id;
      refreshCharSelect();
    });
    buildCharGrid(ui.csP2Grid, selectedP2, (id) => {
      selectedP2 = id;
      refreshCharSelect();
    });
    renderCharStats(ui.csP1Stats, selectedP1, false);
    renderCharStats(ui.csP2Stats, selectedP2, mirror);
    renderCharDetails(ui.csP1Details, selectedP1);
    renderCharDetails(ui.csP2Details, selectedP2);
    renderCharPreviews(performance.now());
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

  function showMatchResult() {
    matchResultOpen = true;
    matchResultTimer = 240; // 4 seconds
    const p2Label = mode === 'cpu' ? `CPU (${p2.name})` : `P2 (${p2.name})`;
    const winnerText = p1.roundsWon > p2.roundsWon
      ? `VITÓRIA DE P1 — ${p1.name}!`
      : (p2.roundsWon > p1.roundsWon ? `VITÓRIA DE ${p2Label}!` : 'EMPATE!');
    ui.mrTitle.textContent = winnerText;
    ui.mrScore.innerHTML = `
      <span style="color:${p1.accent}">P1 (${p1.name})</span>
      <span class="mr-num">${p1.roundsWon} × ${p2.roundsWon}</span>
      <span style="color:${p2.accent}">${p2Label}</span>
    `;
    ui.mrSub.textContent = 'Voltando ao menu em 4s...';
    ui.matchResultOverlay.classList.add('open');
    showBanner('');
  }

  function returnToMenuFromResult() {
    matchResultOpen = false;
    matchResultTimer = 0;
    ui.matchResultOverlay.classList.remove('open');
    openCharSelect();
  }

  if (ui.btnBackMenu) {
    ui.btnBackMenu.addEventListener('click', returnToMenuFromResult);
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

    const p1Air = Boolean(p1.currentMove && p1.currentMove.air);
    const p2Air = Boolean(p2.currentMove && p2.currentMove.air);
    const p2Priority = p2Air && !p1Air;

    const applyHit1 = () => {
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

    if (matchResultOpen) {
      matchResultTimer--;
      ui.mrSub.textContent = `Voltando ao menu em ${Math.max(1, Math.ceil(matchResultTimer / 60))}s...`;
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
        : (mode === 'pvp' ? SF.Input.readPlayer('p2', keys) : ai.getJudgmentInput(def, domains.judgment));
      domains.submitJudgmentInput(def, defInput, fx, showBanner);
      domains.update(p1, p2, fx, roundPhase, showBanner);
      fx.update();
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
    if (fighter.hasStatus('poison')) {
      el.textContent = 'VENENO';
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
    requestAnimationFrame(loop);
  }

  applyCharacterSelection();
  openCharSelect();
  requestAnimationFrame(loop);
})(window.StickFight);
