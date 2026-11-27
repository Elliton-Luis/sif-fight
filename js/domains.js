window.StickFight = window.StickFight || {};

(function (SF) {
  const DOMAIN_DURATION = 300; // 5 seconds at 60 FPS

  // Pre-generated deterministic stage visuals (zero GC / flicker)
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

  class DomainManager {
    constructor() {
      this.entries = []; // 0 = none, 1 = active domain, 2 = DOMAIN CLASH!
    }

    clear() {
      this.entries.length = 0;
    }

    isClashing() {
      return this.entries.length >= 2;
    }

    hasAny() {
      return this.entries.length > 0;
    }

    getEntryFor(fighter) {
      return this.entries.find((e) => e.owner === fighter) || null;
    }

    getDominantEntry() {
      if (this.entries.length === 1) return this.entries[0];
      return null;
    }

    hasUncontestedDomain(fighter) {
      const dom = this.getDominantEntry();
      return Boolean(dom && dom.owner === fighter);
    }

    hasSureHit(fighter) {
      const dom = this.getDominantEntry();
      if (!dom || dom.owner !== fighter) return false;
      // Megumi's incomplete domain & Itadori's physical soul domain do NOT make everything unavoidable
      return dom.config.type === 'infiniteVoid' || dom.config.type === 'malevolentShrine';
    }

    hasActiveDomain(fighter) {
      return Boolean(this.getEntryFor(fighter));
    }

    /**
     * Activates a fighter's Domain Expansion. If opponent already has one, starts a Domain Clash!
     */
    activate(owner, fx, showBanner) {
      const cfg = owner.charDef.domain;
      if (!cfg) return { hitstop: 0, shake: 0 };

      // Replace own existing domain if somehow triggered again
      const existingIdx = this.entries.findIndex((e) => e.owner === owner);
      if (existingIdx !== -1) this.entries.splice(existingIdx, 1);

      this.entries.push({
        owner,
        config: cfg,
        framesLeft: DOMAIN_DURATION,
        maxFrames: DOMAIN_DURATION,
        integrity: cfg.integrity || 15,
        maxIntegrity: cfg.integrity || 15,
        dotTimer: 60,
      });

      SF.Sound.domainExpand();
      fx.screenFlash = {
        color: owner.accent + '55',
        life: 0,
        maxLife: 18,
      };

      if (this.isClashing()) {
        if (showBanner) showBanner('DISPUTA DE DOMÍNIOS!', 75);
      } else {
        if (showBanner) showBanner(`${cfg.name}!`, 65);
      }

      return { hitstop: 20, shake: 13 };
    }

    /**
     * During a Domain Clash, taking damage reduces that caster's domain integrity.
     */
    onFighterDamaged(fighter, damage, fx) {
      if (!this.isClashing() || damage <= 0) return;
      const entry = this.getEntryFor(fighter);
      if (!entry) return;

      entry.integrity = Math.max(0, entry.integrity - damage);
      if (entry.integrity <= 0 && fx) {
        fx.spawnText(fighter.x, fighter.y - 148, 'DOMÍNIO COLAPSOU!', '#f43f5e');
        SF.Sound.shieldBreak();
      }
    }

    /**
     * Movement speed multiplier from enemy's uncontested Infinite Void (-25% when unprotected).
     */
    getSpeedMultiplier(fighter) {
      const dom = this.getDominantEntry();
      if (!dom || dom.owner === fighter) return 1.0;
      if (dom.config.type === 'infiniteVoid' && !fighter.isDomainShielding()) {
        return dom.config.slowFactor || 0.75;
      }
      return 1.0;
    }

    /**
     * Summon cost multiplier & max summons for Megumi's Chimera Shadow Garden.
     */
    getSummonCostMultiplier(fighter) {
      const entry = this.getEntryFor(fighter);
      if (entry && entry.config.type === 'chimeraShadow') {
        return entry.config.summonCostMult || 0.7;
      }
      return 1.0;
    }

    getMaxSummons(fighter) {
      const entry = this.getEntryFor(fighter);
      if (entry && entry.config.type === 'chimeraShadow') {
        return entry.config.maxSummons || 4;
      }
      return 2;
    }

    /**
     * Updates timers, integrity collapse (simultaneous collapse handled cleanly), and passive effects.
     */
    update(p1, p2, fx, roundPhase) {
      if (this.entries.length === 0) return;

      // Tick all active domain timers
      for (const e of this.entries) {
        e.framesLeft--;
      }

      // Remove expired or collapsed domains simultaneously (no artificial winner on same-frame end)
      this.entries = this.entries.filter((e) => e.framesLeft > 0 && e.integrity > 0 && e.owner.state !== 'KO');

      if (this.entries.length !== 1 || roundPhase !== 'FIGHT') return;

      // Uncontested single domain passive effects
      const dom = this.entries[0];
      const victim = dom.owner === p1 ? p2 : p1;

      if (dom.config.type === 'malevolentShrine' && victim.state !== 'KO') {
        dom.dotTimer--;
        if (dom.dotTimer <= 0) {
          dom.dotTimer = 60; // Every 1 second = 2 HP
          if (!victim.isDomainShielding()) {
            // Environmental slash: 2 HP/s, does NOT charge 8 CE to Simple Domain when protected
            const dmg = dom.config.dotPerSec || 2;
            victim.hp = Math.max(0, victim.hp - dmg);
            fx.spawnHitSpark(victim.x, victim.y - 72, dom.owner.facing, false);
            fx.spawnText(victim.x, victim.y - 126, `-${dmg} CORTE`, '#fb7185');
            if (victim.hp <= 0) {
              victim.state = 'KO';
              victim.stateFrame = 0;
              victim.vy = -6;
              victim.grounded = false;
              SF.Sound.ko();
            }
          }
        }
      }
    }

    drawStage(ctx, canvasW, canvasH, groundY) {
      if (this.entries.length === 0) return false;

      if (this.isClashing()) {
        this.drawClashStage(ctx, canvasW, canvasH, groundY);
        return true;
      }

      const dom = this.entries[0];
      const elapsed = dom.maxFrames - dom.framesLeft;
      this.drawSingleDomainBg(ctx, dom.config.type, elapsed, canvasW, canvasH, groundY);

      // Clean duration bar at bottom center
      const primary = dom.owner.accent;
      const pct = dom.framesLeft / dom.maxFrames;
      ctx.save();
      ctx.font = 'italic 900 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = primary;
      const subtitle = dom.config.incomplete
        ? 'EXPANSÃO INCOMPLETA'
        : (dom.config.type === 'soulSanctuary' ? 'ALMA INTENSIFICADA' : 'ACERTO GARANTIDO');
      ctx.fillText(`${dom.config.name} (${subtitle})`, canvasW * 0.5, groundY + 34);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(canvasW * 0.5 - 150, groundY + 44, 300, 6);
      ctx.fillStyle = primary;
      ctx.fillRect(canvasW * 0.5 - 150, groundY + 44, 300 * pct, 6);
      ctx.restore();
      return true;
    }

    drawClashStage(ctx, canvasW, canvasH, groundY) {
      const leftEntry = this.entries[0];
      const rightEntry = this.entries[1];
      const midX = canvasW * 0.5;
      const elapsed = Math.max(leftEntry.maxFrames - leftEntry.framesLeft, rightEntry.maxFrames - rightEntry.framesLeft);

      // Left half: Domain 1
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, midX, canvasH);
      ctx.clip();
      this.drawSingleDomainBg(ctx, leftEntry.config.type, elapsed, canvasW, canvasH, groundY);
      ctx.restore();

      // Right half: Domain 2
      ctx.save();
      ctx.beginPath();
      ctx.rect(midX, 0, midX, canvasH);
      ctx.clip();
      this.drawSingleDomainBg(ctx, rightEntry.config.type, elapsed, canvasW, canvasH, groundY);
      ctx.restore();

      // Crackling clash rift down the center
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(midX, 0);
      for (let y = 30; y <= groundY; y += 34) {
        const jx = Math.sin(elapsed * 0.4 + y * 0.13) * 10;
        ctx.lineTo(midX + jx, y);
      }
      ctx.stroke();
      ctx.restore();

      // Compact Clash Integrity HUD at bottom
      ctx.save();
      ctx.font = 'italic 900 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('DISPUTA DE DOMÍNIOS — ACERTO GARANTIDO ANULADO', midX, groundY + 28);

      // Entry 1 integrity bar (left)
      const p1Pct = leftEntry.integrity / leftEntry.maxIntegrity;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(midX - 240, groundY + 38, 210, 8);
      ctx.fillStyle = leftEntry.owner.accent;
      ctx.fillRect(midX - 240 + (210 * (1 - p1Pct)), groundY + 38, 210 * p1Pct, 8);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`${leftEntry.owner.name} ${Math.ceil(leftEntry.integrity)}/${leftEntry.maxIntegrity}`, midX - 34, groundY + 62);

      // Entry 2 integrity bar (right)
      const p2Pct = rightEntry.integrity / rightEntry.maxIntegrity;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(midX + 30, groundY + 38, 210, 8);
      ctx.fillStyle = rightEntry.owner.accent;
      ctx.fillRect(midX + 30, groundY + 38, 210 * p2Pct, 8);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`${rightEntry.owner.name} ${Math.ceil(rightEntry.integrity)}/${rightEntry.maxIntegrity}`, midX + 34, groundY + 62);
      ctx.restore();
    }

    drawSingleDomainBg(ctx, type, elapsed, canvasW, canvasH, groundY) {
      if (type === 'infiniteVoid') this.drawInfiniteVoid(ctx, elapsed, canvasW, canvasH, groundY);
      else if (type === 'malevolentShrine') this.drawMalevolentShrine(ctx, elapsed, canvasW, canvasH, groundY);
      else if (type === 'soulSanctuary') this.drawSoulSanctuary(ctx, elapsed, canvasW, canvasH, groundY);
      else if (type === 'chimeraShadow') this.drawChimeraShadow(ctx, elapsed, canvasW, canvasH, groundY);
    }

    drawInfiniteVoid(ctx, elapsed, canvasW, canvasH, groundY) {
      const cx = canvasW * 0.5;
      const cy = 230;
      const t = elapsed * 0.025;

      const sky = ctx.createRadialGradient(cx, cy, 30, cx, cy, 660);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.42, '#070b1a');
      sky.addColorStop(1, '#020308');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvasW, canvasH);

      const neb1 = ctx.createRadialGradient(cx - 240, 160, 10, cx - 240, 160, 260);
      neb1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      neb1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, canvasW, groundY);

      const neb2 = ctx.createRadialGradient(cx + 260, 200, 10, cx + 260, 200, 280);
      neb2.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
      neb2.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, canvasW, groundY);

      ctx.save();
      for (const st of COSMOS_STARS) {
        const d = ((st.dist + elapsed * st.speed * 1.6) % 540) + 38;
        const sx = cx + Math.cos(st.angle + t * 0.08) * d;
        const sy = cy + Math.sin(st.angle + t * 0.08) * d * 0.65;
        if (sy > groundY) continue;
        ctx.globalAlpha = Math.min(1, (d - 38) / 140) * 0.9;
        ctx.fillStyle = st.hue;
        ctx.beginPath();
        ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = st.hue;
        ctx.lineWidth = st.size * 0.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - Math.cos(st.angle) * (st.speed * 10), sy - Math.sin(st.angle) * (st.speed * 6.5));
        ctx.stroke();
      }
      ctx.restore();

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

      ctx.translate(cx, cy);
      ctx.rotate(-0.18);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 128, 26, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#020308';
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      const floor = ctx.createLinearGradient(0, groundY, 0, canvasH);
      floor.addColorStop(0, 'rgba(14, 30, 62, 0.88)');
      floor.addColorStop(1, 'rgba(2, 6, 23, 0.98)');
      ctx.fillStyle = floor;
      ctx.fillRect(0, groundY, canvasW, canvasH - groundY);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(canvasW, groundY);
      ctx.stroke();
    }

    drawMalevolentShrine(ctx, elapsed, canvasW, canvasH, groundY) {
      const cx = canvasW * 0.5;
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#090205');
      sky.addColorStop(0.55, '#2b0610');
      sky.addColorStop(1, '#580c19');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvasW, groundY);

      const moonGrad = ctx.createRadialGradient(cx, 200, 15, cx, 200, 155);
      moonGrad.addColorStop(0, 'rgba(254, 205, 211, 0.45)');
      moonGrad.addColorStop(0.5, 'rgba(225, 29, 72, 0.45)');
      moonGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(cx, 200, 155, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.fillStyle = 'rgba(12, 3, 6, 0.85)';
      ctx.fillRect(cx - 125, 210, 22, groundY - 210);
      ctx.fillRect(cx + 103, 210, 22, groundY - 210);
      ctx.beginPath();
      ctx.moveTo(cx - 195, 205);
      ctx.quadraticCurveTo(cx, 175, cx + 195, 205);
      ctx.lineTo(cx + 170, 226);
      ctx.quadraticCurveTo(cx, 204, cx - 170, 226);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - 148, 250, 296, 16);
      ctx.restore();

      ctx.save();
      for (const sw of SHRINE_SWORDS) {
        ctx.save();
        ctx.translate(sw.x, groundY + 4);
        ctx.rotate(sw.tilt);
        ctx.globalAlpha = sw.depth;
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

        const guardY = -sw.height + 20;
        ctx.fillStyle = '#881337';
        ctx.fillRect(-sw.width * 2.4, guardY, sw.width * 4.8, 4);
        ctx.fillStyle = '#090205';
        ctx.fillRect(-sw.width * 0.65, guardY - 22, sw.width * 1.3, 22);
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      const slashPhase = Math.floor(elapsed / 6);
      for (let i = 0; i < 4; i++) {
        const seed = (slashPhase * 17 + i * 53) % 997;
        const sx = 90 + (seed * 13) % (canvasW - 180);
        const sy = 90 + (seed * 7) % (groundY - 150);
        const ang = ((seed % 120) - 60) * (Math.PI / 180);
        const len = 65 + (seed % 70);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(ang) * len, sy - Math.sin(ang) * len);
        ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.restore();

      const floor = ctx.createLinearGradient(0, groundY, 0, canvasH);
      floor.addColorStop(0, '#360814');
      floor.addColorStop(1, '#0e0206');
      ctx.fillStyle = floor;
      ctx.fillRect(0, groundY, canvasW, canvasH - groundY);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(canvasW, groundY);
      ctx.stroke();
    }

    drawSoulSanctuary(ctx, elapsed, canvasW, canvasH, groundY) {
      // Itadori's twilight station / soul horizon domain
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#1c1026');
      sky.addColorStop(0.55, '#431a2c');
      sky.addColorStop(1, '#9a3412');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvasW, groundY);

      // Warm sunset sun on horizon
      const cx = canvasW * 0.5;
      const sun = ctx.createRadialGradient(cx, groundY - 40, 10, cx, groundY - 40, 220);
      sun.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
      sun.addColorStop(0.45, 'rgba(251, 146, 60, 0.35)');
      sun.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, canvasW, groundY);

      // Subtle rising golden soul motes
      ctx.save();
      for (let i = 0; i < 24; i++) {
        const mx = (i * 97 + elapsed * 0.4) % canvasW;
        const my = groundY - ((i * 53 + elapsed * 1.1) % (groundY - 60));
        ctx.fillStyle = 'rgba(253, 186, 116, 0.5)';
        ctx.beginPath();
        ctx.arc(mx, my, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const floor = ctx.createLinearGradient(0, groundY, 0, canvasH);
      floor.addColorStop(0, '#2e161b');
      floor.addColorStop(1, '#12090d');
      ctx.fillStyle = floor;
      ctx.fillRect(0, groundY, canvasW, canvasH - groundY);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(canvasW, groundY);
      ctx.stroke();
    }

    drawChimeraShadow(ctx, elapsed, canvasW, canvasH, groundY) {
      // Megumi's liquid shadow incomplete domain
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#020608');
      sky.addColorStop(0.7, '#061a18');
      sky.addColorStop(1, '#0b2e28');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvasW, groundY);

      // Shadow tendrils rising gently from floor
      ctx.save();
      ctx.fillStyle = 'rgba(4, 15, 13, 0.78)';
      for (let i = 0; i < 12; i++) {
        const bx = 60 + i * 92;
        const sway = Math.sin(elapsed * 0.05 + i) * 18;
        const h = 90 + (i % 4) * 38;
        ctx.beginPath();
        ctx.moveTo(bx - 22, groundY);
        ctx.quadraticCurveTo(bx + sway, groundY - h * 0.6, bx + sway * 1.4, groundY - h);
        ctx.quadraticCurveTo(bx + sway + 14, groundY - h * 0.5, bx + 22, groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const floor = ctx.createLinearGradient(0, groundY, 0, canvasH);
      floor.addColorStop(0, '#04221d');
      floor.addColorStop(1, '#010a09');
      ctx.fillStyle = floor;
      ctx.fillRect(0, groundY, canvasW, canvasH - groundY);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(canvasW, groundY);
      ctx.stroke();
    }
  }

  SF.DomainManager = DomainManager;
})(window.StickFight);
