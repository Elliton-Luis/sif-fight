window.StickFight = window.StickFight || {};

(function (SF) {
  // Domains spend high CE upfront on creation, 0 CE to maintain, and allow CE recovery inside!
  const DOMAIN_ACTIVE_DRAIN = 0;
  const DOMAIN_SHRINE_SLASH_COST = 0;
  const DOMAIN_TECH_DAMAGE_MULT = 1.2; // +20% technique power inside own Domain!
  const CLOSED_BARRIER_RADIUS = 470;
  const OPEN_DOMAIN_RADIUS = 780;
  const OPEN_SHRINE_RADIUS = 880; // Large 1760px Open Malevolent Shrine (escapable on the 4000px map!)

  // Hakari Gamble constants
  const HAKARI_BASE_PROB = 0.20;
  const HAKARI_FAIL_INC = 0.05;
  const HAKARI_MAX_BASE_PROB = 0.40;
  const HAKARI_HIT_BONUS = 0.05;
  const HAKARI_MAX_HIT_BONUS = 0.10;
  const HAKARI_ROLL_INTERVAL = 60;
  const HAKARI_MAX_ROLLS = 5;
  const HAKARI_MAX_DURATION = 360; // 6 seconds

  // Deterministic visuals across the expanded 4000px arena
  const COSMOS_STARS = Array.from({ length: 140 }, (_, i) => ({
    angle: (i * 2.39996) % (Math.PI * 2),
    dist: 45 + ((i * 83) % 620),
    size: 1 + (i % 3) * 0.9,
    speed: 0.35 + (i % 5) * 0.25,
    hue: i % 4 === 0 ? '#93c5fd' : (i % 5 === 0 ? '#c4b5fd' : '#ffffff'),
  }));

  const SHRINE_SWORDS = Array.from({ length: 48 }, (_, i) => ({
    offset: -OPEN_SHRINE_RADIUS + 30 + i * ((OPEN_SHRINE_RADIUS * 2 - 60) / 47),
    height: 62 + ((i * 37) % 92),
    tilt: (((i * 29) % 40) - 20) * (Math.PI / 180),
    width: 3 + (i % 3),
    depth: i % 2 === 0 ? 0.55 : 0.9,
  }));

  class DomainManager {
    constructor() {
      this.entries = []; // 0 = none, 1 = active domain, 2 = DOMAIN CLASH!
      this.judgment = null;
      this.rng = Math.random;
    }

    clear() {
      this.entries.length = 0;
      this.judgment = null;
    }

    isJudgmentActive() {
      return Boolean(this.judgment);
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

    hasActiveDomain(fighter) {
      return Boolean(this.getEntryFor(fighter));
    }

    hasUncontestedDomain(fighter) {
      const dom = this.getDominantEntry();
      return Boolean(dom && dom.owner === fighter);
    }

    isPositionInside(entry, x) {
      return Math.abs(x - entry.originX) <= entry.radius;
    }

    /**
     * Sure-hit applies only when caster's domain is uncontested AND target is inside its radius!
     * (Against Subuxa's Open Domain, running outside the radius escapes sure-hit!)
     */
    hasSureHit(fighter, target = null) {
      const dom = this.getDominantEntry();
      if (!dom || dom.owner !== fighter) return false;
      if (dom.config.type !== 'infiniteVoid' && dom.config.type !== 'malevolentShrine') return false;
      // Fighters without Cursed Energy (Toji) are immune to Domain sure-hit lock!
      if (target && target.hasCursedEnergy && !target.hasCursedEnergy()) return false;
      if (target && !this.isPositionInside(dom, target.x)) return false;
      return true;
    }

    /**
     * Activates a fighter's Domain Expansion.
     * - Subuxa's Malevolent Shrine is OPEN (massive 2080px radius, escapable).
     * - Closed Domains (Gogo / Itadori) only trap opponents who were INSIDE the radius at activation!
     *   If the opponent was outside, they stay outside and can break the barrier from outside!
     */
    activate(owner, fx, showBanner, opponent = null) {
      const cfg = owner.charDef.domain;
      if (!cfg) return { hitstop: 0, shake: 0 };

      const existingIdx = this.entries.findIndex((e) => e.owner === owner);
      if (existingIdx !== -1) this.entries.splice(existingIdx, 1);

      const isOpen = cfg.type === 'malevolentShrine' || cfg.type === 'chimeraShadow';
      const radius = cfg.type === 'malevolentShrine'
        ? OPEN_SHRINE_RADIUS
        : (isOpen ? OPEN_DOMAIN_RADIUS : CLOSED_BARRIER_RADIUS);
      // Anchor origin inside valid stage area
      const originX = Math.max(owner.stageLeft + 180, Math.min(owner.stageRight - 180, owner.x));
      const victimTrapped = isOpen
        ? false
        : (opponent ? Math.abs(opponent.x - originX) <= radius : true);

      const entry = {
        owner,
        config: cfg,
        originX,
        radius,
        isOpen,
        victimTrapped,
        elapsed: 0,
        integrity: cfg.integrity || 15,
        maxIntegrity: cfg.integrity || 15,
        ownerDamageTaken: 0,
        maxOwnerDamage: 30,
        dotTimer: 60,
        // Hakari Gamble state
        gambleBaseProb: HAKARI_BASE_PROB,
        gambleHitBonus: 0,
        gambleRolls: 0,
        gambleLastResult: '',
      };
      this.entries.push(entry);

      SF.Sound.domainExpand();
      fx.screenFlash = {
        color: owner.accent + '55',
        life: 0,
        maxLife: 18,
      };

      if (this.isClashing()) {
        if (showBanner) showBanner('DISPUTA DE DOMÍNIOS!', 75);
      } else if (cfg.type === 'deadlySentence' && opponent) {
        this.startJudgment(owner, opponent);
        if (showBanner) showBanner(''); // Keep center clear so courtroom text is readable!
      } else {
        const tag = isOpen
          ? `${cfg.name} (ABERTO)!`
          : (victimTrapped ? `${cfg.name}!` : `${cfg.name} (OPONENTE FORA!)`);
        if (showBanner) showBanner(tag, 65);
      }

      return { hitstop: 20, shake: 13 };
    }

    onFighterPhysicalHit(attacker) {
      const entry = this.getEntryFor(attacker);
      if (entry && entry.config.type === 'idleDeathGamble' && !this.isClashing()) {
        entry.gambleHitBonus = Math.min(HAKARI_MAX_HIT_BONUS, entry.gambleHitBonus + HAKARI_HIT_BONUS);
      }
    }

    startJudgment(owner, defendant) {
      const ev = defendant.evidence || { ultimatesUsed: 0, domainsUsed: 0, techsUsed: 0, hitsLanded: 0, damageDealt: 0 };
      const score =
        ev.ultimatesUsed * 3 +
        ev.domainsUsed * 2 +
        Math.min(3, Math.floor(ev.techsUsed / 3)) +
        Math.min(2, Math.floor(ev.hitsLanded / 4)) +
        Math.min(2, Math.floor(ev.damageDealt / 50));

      let accusation = 'CONDUTA SUSPEITA';
      if (ev.ultimatesUsed > 0) accusation = 'USO DE TÉCNICA LETAL';
      else if (ev.domainsUsed > 0) accusation = 'EXPANSÃO DE DOMÍNIO';
      else if (ev.techsUsed >= 3) accusation = 'USO INTENSO DE TÉCNICAS';
      else if (ev.damageDealt >= 50) accusation = 'AGRESSÃO GRAVE';

      const ownerDmgDealt = (owner.evidence && owner.evidence.damageDealt) || 0;
      const dmgDeficit = ev.damageDealt - ownerDmgDealt;

      this.judgment = {
        owner,
        defendant,
        timer: 360, // 6 seconds so players can clearly read everything
        graceFrames: 30, // 0.5s grace period so held combat inputs don't skip courtroom!
        score,
        accusation,
        ownerDmgDealt,
        dmgDeficit,
        ev: Object.assign({}, ev),
      };
    }

    submitJudgmentInput(defendant, input, fx, showBanner) {
      if (!this.judgment || this.judgment.defendant !== defendant) return false;
      if (this.judgment.graceFrames > 0) return false;
      if (input.punch) {
        this.resolveJudgment('contest', fx, showBanner);
        return true;
      }
      if (input.kick) {
        this.resolveJudgment('admit', fx, showBanner);
        return true;
      }
      if (input.special) {
        this.resolveJudgment('alt', fx, showBanner);
        return true;
      }
      return false;
    }

    resolveJudgment(choice, fx, showBanner) {
      const j = this.judgment;
      if (!j) return null;
      this.judgment = null;

      const { owner, defendant, score, ev, dmgDeficit } = j;
      let effectiveScore = score;
      if (choice === 'contest') {
        if (ev.ultimatesUsed === 0 && ev.domainsUsed === 0) effectiveScore -= 2;
      } else if (choice === 'alt') {
        if (ev.techsUsed < 4) effectiveScore -= 1;
      }

      let verdict = 'absolution';
      if (dmgDeficit > 0) {
        // Higuruma suffered more damage than he dealt -> guaranteed Domain buff!
        verdict = (dmgDeficit >= 25 || effectiveScore >= 5) ? 'deathPenalty' : 'confiscation';
      } else if (choice === 'admit') {
        verdict = effectiveScore >= 2 ? 'confiscation' : 'absolution';
      } else if (effectiveScore >= 6) {
        verdict = 'deathPenalty';
      } else if (effectiveScore >= 3) {
        verdict = 'confiscation';
      }

      if (verdict === 'confiscation') {
        if (!defendant.techniqueBurnout && !defendant.hasStatus('confiscation')) {
          defendant.addStatus({
            id: 'confiscation',
            source: 'higuruma',
            duration: 300, // 5 seconds
            policy: 'ignore',
            color: '#eab308',
          });
        }
        if (fx) fx.spawnText(defendant.x, defendant.y - 144, 'CONFISCO (5s)!', '#eab308');
        if (showBanner) showBanner('VEREDITO: CONFISCO!', 65);
      } else if (verdict === 'deathPenalty') {
        owner.addStatus({
          id: 'executionerSword',
          source: 'higuruma',
          duration: 360, // 6 seconds
          stacks: 1,
          policy: 'replace',
          color: '#facc15',
        });
        if (fx) fx.spawnText(owner.x, owner.y - 144, 'PENA DE MORTE — ESPADA!', '#facc15');
        if (showBanner) showBanner('VEREDITO: PENA DE MORTE!', 75);
      } else {
        if (fx) fx.spawnText(defendant.x, defendant.y - 144, 'ABSOLVIÇÃO!', '#4ade80');
        if (showBanner) showBanner('VEREDITO: ABSOLVIÇÃO!', 60);
      }

      // Remove Judgment domain immediately and return to combat
      this.entries = this.entries.filter((e) => e.owner !== owner || e.config.type !== 'deadlySentence');
      return verdict;
    }

    deactivate(owner, fx) {
      const idx = this.entries.findIndex((e) => e.owner === owner);
      if (idx === -1) return false;
      this.entries.splice(idx, 1);
      owner.domainCooldown = Math.max(owner.domainCooldown || 0, 300); // 5s cooldown prevents domain spam
      if (fx) fx.spawnText(owner.x, owner.y - 138, 'DOMÍNIO ENCERRADO', owner.accent);
      return true;
    }

    onFighterDamaged(fighter, damage, fx) {
      if (damage <= 0) return;
      const entry = this.getEntryFor(fighter);
      if (!entry) return;

      if (this.isClashing()) {
        entry.integrity = Math.max(0, entry.integrity - damage);
        if (entry.integrity <= 0) {
          if (fx) fx.spawnText(fighter.x, fighter.y - 148, 'DOMÍNIO COLAPSOU!', '#f43f5e');
          SF.Sound.shieldBreak();
          fighter.domainCooldown = Math.max(fighter.domainCooldown || 0, 360);
          if (fighter.triggerBurnoutCooldown) fighter.triggerBurnoutCooldown(fx, 360);
        }
        return;
      }

      // Taking 30 total damage while maintaining a Domain breaks the Domain & triggers Brain Burnout!
      entry.ownerDamageTaken += damage;
      if (entry.ownerDamageTaken >= entry.maxOwnerDamage) {
        entry.integrity = 0;
        SF.Sound.shieldBreak();
        if (fx) fx.spawnText(fighter.x, fighter.y - 148, 'DOMÍNIO QUEBRADO! (30 DANO)', '#f43f5e');
        fighter.domainCooldown = Math.max(fighter.domainCooldown || 0, 360);
        if (fighter.triggerBurnoutCooldown) fighter.triggerBurnoutCooldown(fx, 360);
      }
    }

    getSpeedMultiplier(fighter) {
      if (fighter.hasCursedEnergy && !fighter.hasCursedEnergy()) return 1.0;
      const dom = this.getDominantEntry();
      if (!dom || dom.owner === fighter) return 1.0;
      if (dom.config.type === 'infiniteVoid' && this.isPositionInside(dom, fighter.x) && !fighter.isDomainShielding()) {
        return dom.config.slowFactor || 0.75;
      }
      return 1.0;
    }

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

    getTechniqueDamageMultiplier(fighter) {
      return this.hasActiveDomain(fighter) ? DOMAIN_TECH_DAMAGE_MULT : 1.0;
    }

    /**
     * Enforces CLOSED domain barrier bounds:
     * - Caster is always kept inside [left, right].
     * - Victim is kept inside ONLY if victimTrapped is true; otherwise kept OUTSIDE so they can break the shell!
     */
    enforceClosedBarriers(p1, p2) {
      const outsidePad = 20;
      for (const e of this.entries) {
        if (e.isOpen) continue;
        const left = Math.max(p1.stageLeft, e.originX - e.radius);
        const right = Math.min(p1.stageRight, e.originX + e.radius);
        const victim = e.owner === p1 ? p2 : p1;

        // Owner is always inside
        if (e.owner.x < left) { e.owner.x = left; if (e.owner.vx < 0) e.owner.vx = 0; }
        if (e.owner.x > right) { e.owner.x = right; if (e.owner.vx > 0) e.owner.vx = 0; }

        if (e.victimTrapped) {
          if (victim.x < left) { victim.x = left; if (victim.vx < 0) victim.vx = 0; }
          if (victim.x > right) { victim.x = right; if (victim.vx > 0) victim.vx = 0; }
        } else {
          // Keep outside fighter outside the closed shell
          if (victim.x >= left - outsidePad && victim.x <= right + outsidePad) {
            if (victim.x <= e.originX) {
              victim.x = Math.max(victim.stageLeft, left - outsidePad);
              if (victim.vx > 0) victim.vx = 0;
            } else {
              victim.x = Math.min(victim.stageRight, right + outsidePad);
              if (victim.vx < 0) victim.vx = 0;
            }
          }
        }
      }
    }

    damageClosedBarrier(entry, dmg, impactX, impactY, facing, fx, heavy = false) {
      if (!entry || entry.integrity <= 0) return;
      entry.integrity = Math.max(0, entry.integrity - dmg);
      if (fx) {
        fx.spawnHitSpark(impactX, impactY, facing, heavy);
        fx.spawnText(impactX, impactY - 26, `-${dmg} BARREIRA`, entry.owner.accent);
      }
      if (entry.integrity <= 0) {
        SF.Sound.shieldBreak();
        if (fx) fx.spawnText(impactX, impactY - 56, 'BARREIRA QUEBRADA!', '#f43f5e');
      } else {
        SF.Sound.hit(heavy);
      }
    }

    /**
     * Returns the closed domain entry if target is pressed against its physical barrier wall.
     */
    getClosedBarrierWall(target, pad = 16) {
      for (const e of this.entries) {
        if (e.isOpen || e.integrity <= 0) continue;
        const left = Math.max(target.stageLeft, e.originX - e.radius);
        const right = Math.min(target.stageRight, e.originX + e.radius);
        if (Math.abs(target.x - left) <= pad || Math.abs(target.x - right) <= pad) {
          return { entry: e, wallX: Math.abs(target.x - left) <= pad ? left : right };
        }
      }
      return null;
    }

    /**
     * Allows an outside fighter to attack and shatter a closed domain barrier from the outside!
     */
    tryHitClosedBarrier(attacker, hitBox, hitData, fx) {
      if (!hitBox) return false;
      for (const e of this.entries) {
        if (e.isOpen || e.victimTrapped || e.owner === attacker || e.integrity <= 0) continue;
        const left = Math.max(attacker.stageLeft, e.originX - e.radius);
        const right = Math.min(attacker.stageRight, e.originX + e.radius);
        const wallTop = attacker.groundY - 240;
        const wallBot = attacker.groundY + 10;
        const wallHalfW = 28;

        const hitsLeft = hitBox.x + hitBox.w >= left - wallHalfW && hitBox.x <= left + wallHalfW;
        const hitsRight = hitBox.x + hitBox.w >= right - wallHalfW && hitBox.x <= right + wallHalfW;
        const hitsY = hitBox.y + hitBox.h >= wallTop && hitBox.y <= wallBot;

        if ((hitsLeft || hitsRight) && hitsY) {
          const dmg = Math.max(1, Math.round((hitData.damage || 6) * 0.65));
          const impactX = hitsLeft ? left : right;
          const impactY = Math.min(attacker.groundY - 20, Math.max(wallTop + 20, hitBox.y + hitBox.h * 0.5));
          this.damageClosedBarrier(e, dmg, impactX, impactY, attacker.facing, fx, Boolean(hitData.heavy));
          return true;
        }
      }
      return false;
    }

    update(p1, p2, fx, roundPhase, showBanner = null) {
      if (this.judgment) {
        if (this.judgment.graceFrames > 0) this.judgment.graceFrames--;
        this.judgment.timer--;
        if (this.judgment.timer <= 0) {
          this.resolveJudgment('contest', fx, showBanner);
        }
        return;
      }

      if (this.entries.length === 0) return;

      for (const e of this.entries) {
        // Do not advance gamble timers while clashed!
        if (this.isClashing() && e.config.type === 'idleDeathGamble') continue;
        e.elapsed++;
      }

      // Remove collapsed or caster-KO'd domains (0 maintenance drain, so energy <= 0 no longer collapses it!)
      this.entries = this.entries.filter((e) => e.integrity > 0 && e.owner.state !== 'KO');

      // Trap fighters inside closed barriers (Gogo / Itadori); Subuxa's Open Domain lets you run away!
      this.enforceClosedBarriers(p1, p2);

      if (this.entries.length !== 1 || roundPhase !== 'FIGHT') return;

      const dom = this.entries[0];
      const victim = dom.owner === p1 ? p2 : p1;

      // Hakari's Idle Death Gamble: fixed 60-frame interval rolls after 60f formation!
      if (dom.config.type === 'idleDeathGamble') {
        if (dom.elapsed >= HAKARI_ROLL_INTERVAL && dom.elapsed % HAKARI_ROLL_INTERVAL === 0 && dom.gambleRolls < HAKARI_MAX_ROLLS) {
          dom.gambleRolls++;
          const prob = Math.min(0.65, dom.gambleBaseProb + dom.gambleHitBonus);
          if (this.rng() < prob) {
            this.entries = this.entries.filter((e) => e !== dom);
            dom.owner.activateJackpot(fx, showBanner);
            return;
          }
          dom.gambleBaseProb = Math.min(HAKARI_MAX_BASE_PROB, dom.gambleBaseProb + HAKARI_FAIL_INC);
          dom.gambleHitBonus = 0;
          if (fx) fx.spawnText(dom.owner.x, dom.owner.y - 134, `APOSTA ${dom.gambleRolls}/${HAKARI_MAX_ROLLS} FALHOU`, '#94a3b8');
        }
        if (dom.gambleRolls >= HAKARI_MAX_ROLLS || dom.elapsed >= HAKARI_MAX_DURATION) {
          this.entries = this.entries.filter((e) => e !== dom);
          dom.owner.domainCooldown = 240; // 4s cooldown before next expansion
          if (fx) fx.spawnText(dom.owner.x, dom.owner.y - 134, 'APOSTA ENCERRADA', '#94a3b8');
          return;
        }
      }

      if (dom.config.type === 'malevolentShrine' && victim.state !== 'KO' && (!victim.hasCursedEnergy || victim.hasCursedEnergy())) {
        // Only hits if victim is INSIDE the Open Domain's radius (escaping stops the slashes!)
        if (this.isPositionInside(dom, victim.x)) {
          dom.dotTimer--;
          if (dom.dotTimer <= 0) {
            dom.dotTimer = 60;
            if (!victim.isDomainShielding()) {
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
              dom.owner.energy = Math.max(0, dom.owner.energy - DOMAIN_SHRINE_SLASH_COST);
              if (dom.owner.energy <= 0) {
                dom.owner.triggerExhaustionKO(fx);
              }
            }
          }
        }
      }
    }

    /**
     * Draws domain visuals in WORLD coordinates (inside the camera transform!).
     * Returns true if a closed domain replaced the entire sky.
     */
    drawWorldStage(ctx, worldW, canvasH, groundY) {
      if (this.entries.length === 0) return false;

      if (this.isClashing()) {
        this.drawClashWorld(ctx, worldW, canvasH, groundY);
        return true;
      }

      const dom = this.entries[0];
      if (dom.isOpen) {
        // Open Domain (Subuxa / Megumi): drawn OVER the real world inside its radius so you can literally see the exit!
        this.drawOpenDomainOverlay(ctx, dom, canvasH, groundY);
        return false;
      }

      // Closed Domain (Gogo / Itadori): if victim is trapped, replaces the whole sky;
      // if victim is outside, clips the domain interior inside [left, right] so the outside arena remains visible!
      if (dom.victimTrapped) {
        this.drawSingleDomainBg(ctx, dom, worldW, canvasH, groundY);
        this.drawClosedBarrierWalls(ctx, dom, groundY);
        return true;
      }

      const left = Math.max(dom.owner.stageLeft, dom.originX - dom.radius);
      const right = Math.min(dom.owner.stageRight, dom.originX + dom.radius);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, -400, right - left, groundY + 410);
      ctx.clip();
      this.drawSingleDomainBg(ctx, dom, worldW, canvasH, groundY);
      ctx.restore();
      this.drawClosedBarrierWalls(ctx, dom, groundY);
      return false;
    }

    /**
     * Draws crisp screen-space Domain HUD banner/bars at the bottom of the viewport.
     */
    drawHudOverlay(ctx, canvasW, canvasH) {
      if (this.judgment) {
        const j = this.judgment;
        const cx = canvasW * 0.5;
        const cy = canvasH * 0.44;
        ctx.save();
        ctx.fillStyle = 'rgba(10, 12, 20, 0.95)';
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(cx - 290, cy - 118, 580, 236, 12);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#facc15';
        ctx.font = '900 16px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`SENTENÇA MORTAL — ${j.defendant.name} NO TRIBUNAL (${Math.ceil(j.timer / 60)}s)`, cx, cy - 88);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('REGRA DE NÃO-VIOLÊNCIA: NINGUÉM PODE ATACAR NO TRIBUNAL', cx, cy - 66);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`ACUSAÇÃO: ${j.accusation} · PESO DAS EVIDÊNCIAS: ${j.score}`, cx, cy - 42);

        const deficitText = j.dmgDeficit > 0
          ? `${j.owner.name} sofreu mais dano (${Math.round(j.ev.damageDealt)} vs ${Math.round(j.ownerDmgDealt)}) → BUFF GARANTIDO!`
          : `Dano sofrido por ${j.owner.name}: ${Math.round(j.ev.damageDealt)} | Causado: ${Math.round(j.ownerDmgDealt)}`;
        ctx.fillStyle = j.dmgDeficit > 0 ? '#fde047' : '#94a3b8';
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(deficitText, cx, cy - 18);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`Ultimatos: ${j.ev.ultimatesUsed} | Domínios: ${j.ev.domainsUsed} | Técnicas: ${j.ev.techsUsed}`, cx, cy + 4);

        const defKeys = j.defendant.id === 'p1' ? ['F', 'G', 'H'] : ['Num1', 'Num2', 'Num3'];
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(`[${defKeys[0]}] CONTESTAR (-2 peso s/ Ult/Dom)`, cx, cy + 34);
        ctx.fillStyle = '#fb923c';
        ctx.fillText(`[${defKeys[1]}] ADMITIR (evita Pena de Morte)`, cx, cy + 58);
        ctx.fillStyle = '#c084fc';
        ctx.fillText(`[${defKeys[2]}] DEFESA ALTERNATIVA`, cx, cy + 82);
        ctx.restore();
        return;
      }

      if (this.entries.length === 0) return;

      const midX = canvasW * 0.5;
      const baseY = canvasH - 34;

      ctx.save();
      ctx.font = 'italic 900 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';

      if (this.isClashing()) {
        const leftEntry = this.entries[0];
        const rightEntry = this.entries[1];
        ctx.fillStyle = '#fde047';
        ctx.fillText('DISPUTA DE DOMÍNIOS — ACERTO GARANTIDO ANULADO', midX, baseY - 12);

        const p1Pct = leftEntry.integrity / leftEntry.maxIntegrity;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(midX - 240, baseY - 2, 210, 8);
        ctx.fillStyle = leftEntry.owner.accent;
        ctx.fillRect(midX - 240 + 210 * (1 - p1Pct), baseY - 2, 210 * p1Pct, 8);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(`${leftEntry.owner.name} ${Math.ceil(leftEntry.integrity)}/${leftEntry.maxIntegrity}`, midX - 34, baseY + 20);

        const p2Pct = rightEntry.integrity / rightEntry.maxIntegrity;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(midX + 30, baseY - 2, 210, 8);
        ctx.fillStyle = rightEntry.owner.accent;
        ctx.fillRect(midX + 30, baseY - 2, 210 * p2Pct, 8);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(`${rightEntry.owner.name} ${Math.ceil(rightEntry.integrity)}/${rightEntry.maxIntegrity}`, midX + 34, baseY + 20);
      } else {
        const dom = this.entries[0];
        const primary = dom.owner.accent;
        const kind = dom.isOpen
          ? 'ABERTO (FUGÍVEL)'
          : (dom.victimTrapped ? 'FECHADO' : 'FECHADO · OPONENTE FORA (QUEBRÁVEL)');
        const closeKey = dom.owner.id === 'p1' ? 'C' : 'Num6';
        if (dom.config.type === 'idleDeathGamble') {
          const probPct = Math.round(Math.min(0.65, dom.gambleBaseProb + dom.gambleHitBonus) * 100);
          ctx.fillStyle = '#4ade80';
          ctx.fillText(`${dom.config.name} · CHANCE JACKPOT: ${probPct}% · TENTATIVA ${dom.gambleRolls}/${HAKARI_MAX_ROLLS}`, midX, baseY + 8);
        } else if (!dom.isOpen && !dom.victimTrapped) {
          const pct = Math.max(0, dom.integrity / dom.maxIntegrity);
          ctx.fillStyle = 'rgba(0,0,0,0.72)';
          ctx.fillRect(midX - 130, baseY - 12, 260, 7);
          ctx.fillStyle = primary;
          ctx.fillRect(midX - 130, baseY - 12, 260 * pct, 7);
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(`${dom.config.name} · BARREIRA ${Math.ceil(dom.integrity)}/${dom.maxIntegrity} · [${closeKey}] ENCERRAR`, midX, baseY + 12);
        } else {
          const stabPct = Math.max(0, 1 - dom.ownerDamageTaken / dom.maxOwnerDamage);
          ctx.fillStyle = 'rgba(0,0,0,0.72)';
          ctx.fillRect(midX - 130, baseY - 12, 260, 7);
          ctx.fillStyle = primary;
          ctx.fillRect(midX - 130, baseY - 12, 260 * stabPct, 7);
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(`${dom.config.name} · ${kind} · QUEBRA EM ${Math.max(0, Math.ceil(dom.maxOwnerDamage - dom.ownerDamageTaken))}/30 DANO · [${closeKey}] ENCERRAR`, midX, baseY + 12);
        }
      }
      ctx.restore();
    }

    drawClosedBarrierWalls(ctx, dom, groundY) {
      const left = dom.originX - dom.radius;
      const right = dom.originX + dom.radius;
      ctx.save();
      ctx.strokeStyle = dom.owner.accent;
      ctx.shadowColor = dom.owner.accent;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(left, -400);
      ctx.lineTo(left, groundY + 10);
      ctx.moveTo(right, -400);
      ctx.lineTo(right, groundY + 10);
      ctx.stroke();

      // Subtle translucent barrier dome arc
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(dom.originX, groundY, dom.radius, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }

    drawOpenDomainOverlay(ctx, dom, canvasH, groundY) {
      const left = dom.originX - dom.radius;
      const right = dom.originX + dom.radius;
      const width = dom.radius * 2;

      ctx.save();
      // Clip effect strictly to the Open Domain radius so outside stays normal!
      ctx.beginPath();
      ctx.rect(left, -400, width, canvasH + 500);
      ctx.clip();

      if (dom.config.type === 'malevolentShrine') {
        // Crimson tint over the Open Shrine radius
        const tint = ctx.createLinearGradient(0, -100, 0, groundY);
        tint.addColorStop(0, 'rgba(90, 8, 22, 0.45)');
        tint.addColorStop(1, 'rgba(136, 19, 55, 0.55)');
        ctx.fillStyle = tint;
        ctx.fillRect(left, -400, width, groundY + 400);

        // Massive Cursed Torii / Shrine at originX
        const cx = dom.originX;
        ctx.fillStyle = 'rgba(12, 3, 6, 0.88)';
        ctx.fillRect(cx - 175, 130, 30, groundY - 130);
        ctx.fillRect(cx + 145, 130, 30, groundY - 130);
        ctx.beginPath();
        ctx.moveTo(cx - 275, 126);
        ctx.quadraticCurveTo(cx, 82, cx + 275, 126);
        ctx.lineTo(cx + 240, 154);
        ctx.quadraticCurveTo(cx, 122, cx - 240, 154);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(cx - 210, 186, 420, 22);

        // Field of dark swords planted inside the open radius!
        for (const sw of SHRINE_SWORDS) {
          ctx.save();
          ctx.translate(cx + sw.offset, groundY + 4);
          ctx.rotate(sw.tilt);
          ctx.globalAlpha = sw.depth;
          ctx.fillStyle = '#11060a';
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.6)';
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

        // Flickering slash lines inside open radius
        const slashPhase = Math.floor(dom.elapsed / 6);
        for (let i = 0; i < 4; i++) {
          const seed = (slashPhase * 17 + i * 53) % 997;
          const sx = left + 40 + (seed * 13) % Math.max(100, width - 80);
          const sy = 90 + (seed * 7) % (groundY - 150);
          const ang = ((seed % 120) - 60) * (Math.PI / 180);
          const len = 58 + (seed % 60);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(sx - Math.cos(ang) * len, sy - Math.sin(ang) * len);
          ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
          ctx.stroke();
        }
      } else {
        // Megumi's Chimera Shadow Garden (Open shadow pool)
        ctx.fillStyle = 'rgba(4, 32, 26, 0.45)';
        ctx.fillRect(left, -400, width, groundY + 400);
        ctx.fillStyle = 'rgba(3, 14, 12, 0.78)';
        for (let i = 0; i < 10; i++) {
          const bx = left + 45 + i * ((width - 90) / 9);
          const sway = Math.sin(dom.elapsed * 0.05 + i) * 16;
          const h = 80 + (i % 4) * 32;
          ctx.beginPath();
          ctx.moveTo(bx - 20, groundY);
          ctx.quadraticCurveTo(bx + sway, groundY - h * 0.6, bx + sway * 1.3, groundY - h);
          ctx.quadraticCurveTo(bx + sway + 12, groundY - h * 0.5, bx + 20, groundY);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Glowing open-boundary markers on the ground so the player clearly sees where to escape!
      ctx.save();
      ctx.strokeStyle = dom.owner.accent;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(left, groundY - 160);
      ctx.lineTo(left, groundY + 12);
      ctx.moveTo(right, groundY - 160);
      ctx.lineTo(right, groundY + 12);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ground range line
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(left, groundY + 1);
      ctx.lineTo(right, groundY + 1);
      ctx.stroke();
      ctx.restore();
    }

    drawClashWorld(ctx, worldW, canvasH, groundY) {
      const leftEntry = this.entries[0];
      const rightEntry = this.entries[1];
      const midX = (leftEntry.owner.x + rightEntry.owner.x) * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.rect(-500, -500, midX + 500, canvasH + 1000);
      ctx.clip();
      this.drawSingleDomainBg(ctx, leftEntry, worldW, canvasH, groundY);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(midX, -500, worldW - midX + 500, canvasH + 1000);
      ctx.clip();
      this.drawSingleDomainBg(ctx, rightEntry, worldW, canvasH, groundY);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(midX, -300);
      for (let y = -200; y <= groundY; y += 36) {
        const jx = Math.sin(leftEntry.elapsed * 0.4 + y * 0.13) * 12;
        ctx.lineTo(midX + jx, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawSingleDomainBg(ctx, dom, worldW, canvasH, groundY) {
      const type = dom.config.type;
      const cx = dom.originX;
      const elapsed = dom.elapsed;

      if (type === 'infiniteVoid') {
        const cy = 220;
        const t = elapsed * 0.025;
        const sky = ctx.createRadialGradient(cx, cy, 40, cx, cy, 900);
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(0.45, '#070b1a');
        sky.addColorStop(1, '#020308');
        ctx.fillStyle = sky;
        ctx.fillRect(-500, -500, worldW + 1000, canvasH + 1000);

        ctx.save();
        for (const st of COSMOS_STARS) {
          const d = ((st.dist + elapsed * st.speed * 1.6) % 620) + 42;
          const sx = cx + Math.cos(st.angle + t * 0.08) * d;
          const sy = cy + Math.sin(st.angle + t * 0.08) * d * 0.65;
          if (sy > groundY) continue;
          ctx.globalAlpha = Math.min(1, (d - 42) / 140) * 0.9;
          ctx.fillStyle = st.hue;
          ctx.beginPath();
          ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Central Black Hole at domain originX
        ctx.save();
        const glow = ctx.createRadialGradient(cx, cy, 42, cx, cy, 175);
        glow.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
        glow.addColorStop(0.28, 'rgba(56, 189, 248, 0.55)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, 175, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(cx, cy);
        ctx.rotate(-0.18);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 134, 26, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#020308';
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = 'rgba(10, 22, 48, 0.92)';
        ctx.fillRect(-500, groundY, worldW + 1000, 400);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-500, groundY);
        ctx.lineTo(worldW + 500, groundY);
        ctx.stroke();
      } else if (type === 'soulSanctuary') {
        const sky = ctx.createLinearGradient(0, -300, 0, groundY);
        sky.addColorStop(0, '#1c1026');
        sky.addColorStop(0.6, '#431a2c');
        sky.addColorStop(1, '#9a3412');
        ctx.fillStyle = sky;
        ctx.fillRect(-500, -500, worldW + 1000, groundY + 500);

        const sun = ctx.createRadialGradient(cx, groundY - 40, 10, cx, groundY - 40, 240);
        sun.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
        sun.addColorStop(0.45, 'rgba(251, 146, 60, 0.35)');
        sun.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = sun;
        ctx.fillRect(cx - 260, groundY - 300, 520, 300);

        ctx.fillStyle = '#241116';
        ctx.fillRect(-500, groundY, worldW + 1000, 400);
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-500, groundY);
        ctx.lineTo(worldW + 500, groundY);
        ctx.stroke();
      } else {
        // Fallback crimson / shadow background during clash
        ctx.fillStyle = type === 'malevolentShrine' ? '#24050c' : '#041a16';
        ctx.fillRect(-500, -500, worldW + 1000, canvasH + 1000);
        ctx.fillStyle = type === 'malevolentShrine' ? '#360814' : '#04221d';
        ctx.fillRect(-500, groundY, worldW + 1000, 400);
      }
    }
  }

  SF.DomainManager = DomainManager;
})(window.StickFight);
