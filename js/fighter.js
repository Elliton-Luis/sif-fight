window.StickFight = window.StickFight || {};

(function (SF) {
  const GRAVITY = 0.82;
  const AIR_DRIFT_ACCEL = 0.48;
  const MAX_AIR_SPEED = 6.2;
  const JUMP_VELOCITY = -15.8;
  const DASH_FWD_SPEED = 13.8;
  const DASH_BACK_SPEED = 11.4;
  const DASH_FRAMES = 11;
  const DASH_COST = 34;
  const BUFFER_WINDOW = 9;

  // Combat & Jujutsu constants (preserving existing balanced values)
  const ENERGY_SURVIVAL_REGEN = 0.095; // ~5.7 CE/s
  const ENERGY_DOMAIN_REGEN = 0.24;    // Boosted CE/s inside uncontested own Domain
  const DOMAIN_SHIELD_DRAIN = 0.22;    // ~13.2 CE/s (much cheaper than Domain Expansion!)
  const DOMAIN_SHIELD_HIT_COST = 8;
  const DOMAIN_SHIELD_ULT_COST = 55;
  const SIMPLE_DOMAIN_RADIUS = 115;
  const DOMAIN_EXPANSION_REQ = 55;     // Needs >=55 CE; high upfront creation cost, free maintenance!
  const DOMAIN_EXPANSION_COST = 50;    // Heavy upfront burst cost to expand Domain
  const MAX_SAFE_DOMAINS = 1;
  const BURNOUT_DAMAGE = 18;
  const HEAL_ENERGY_COST = 40;
  const HEAL_HP_AMOUNT = 16;
  const HEAL_COOLDOWN = 48;
  const RESERVE_CHUNK = 25;
  const REVERSA_HEAL_DELAY = 8;        // 8 frames hold window before Heal activates
  const PARRY_WINDOW = 4;              // 4 frames directional guard precision window
  const PARRY_COOLDOWN = 34;           // Prevents parry spam across multi-hit strings
  const REINFORCE_COST = 5;            // 5 CE for +25% physical damage
  const BODY_REINFORCE_DRAIN = 0.08;   // ~4.8 CE/s continuous drain while Body Reinforcement is active
  const BODY_REINFORCE_DMG_MULT = 1.35; // +35% physical damage
  const BODY_REINFORCE_DEF_MULT = 0.65; // -35% incoming damage

  class Fighter {
    constructor(config) {
      this.id = config.id; // 'p1' or 'p2'
      this.spawnX = config.x;
      this.groundY = config.groundY;
      this.stageLeft = config.stageLeft;
      this.stageRight = config.stageRight;

      this.maxHp = 250;
      this.maxStamina = 100;
      this.maxEnergy = 100;
      this.maxReserve = 50;
      this.roundsWon = 0;

      this.ribbon = [];
      this.setCharacter(config.charId || (config.id === 'p1' ? 'gogo' : 'subuxa'), Boolean(config.useAltPalette));
      this.reset(config.facing);
    }

    hasCursedEnergy() {
      return !this.charDef || !this.charDef.capabilities || this.charDef.capabilities.hasCursedEnergy !== false;
    }

    setCharacter(charId, useAltPalette = false) {
      const def = SF.Characters.getCharacter(charId);
      this.charId = def.id;
      this.charDef = def;
      this.name = def.name;
      this.color = useAltPalette ? def.altColor : def.color;
      this.accent = useAltPalette ? def.altAccent : def.accent;
      this.domainName = def.domain ? def.domain.name : '';
      this.maxHp = (def.stats && def.stats.maxHp) || 250;
      this.maxStamina = (def.stats && def.stats.maxStamina) || 100;
      this.maxEnergy = this.hasCursedEnergy() ? 100 : 0;
      this.maxReserve = this.hasCursedEnergy() ? 50 : 0;
    }

    reset(facing) {
      this.x = this.spawnX;
      this.y = this.groundY;
      this.vx = 0;
      this.vy = 0;
      this.facing = facing;
      this.grounded = true;

      this.hp = this.maxHp;
      this.tookDamageThisRound = false;
      this.stamina = this.maxStamina;
      this.energy = this.hasCursedEnergy() ? 35 : 0;
      this.reserveEnergy = this.maxReserve;
      this.exhausted = false;
      this.magicCooldown = 0;
      this.healCooldown = 0;
      this.domainsUsed = 0;
      this.techniqueBurnout = false;
      this.burnoutTimer = 0;
      this.ultimateUsed = false;
      this.simpleDomainActive = false;
      this.pinnedByRed = false;
      this.inOwnDomain = false;

      // Status effects
      this.statusEffects = [];
      this.soulDebuffFrames = 0;   // Itadori's Soul Strike (-50% heal efficiency)
      this.captureImmunity = 0;    // Anti-infinite Megumi Toad capture cooldown
      this.delayedImpacts = [];    // Itadori's Divergent Fist delayed 2nd hit

      // Black Flash state
      this.blackFlashBonus = 0;
      this.kokusenHits = 0;

      // Body Reinforcement (pure physical CE mode) & Boogie Woogie facing lock
      this.bodyReinforceActive = false;
      this.facingLockFrames = 0;
      this.transformationUsed = false;
      this.moveAppliedCharge = false;
      this.domainCooldown = 0;
      this.judgmentUsed = false;
      this.judgeStanceFrames = 0;
      this.evidence = { ultimatesUsed: 0, domainsUsed: 0, techsUsed: 0, hitsLanded: 0, damageDealt: 0 };

      // Reversa & Domain edge-intent locks (prevents accidental triggers)
      this.reversaHoldFrames = 0;
      this.reversaConsumed = false;
      this.domainConsumedForExpansion = false;

      // Parry tracking
      this.parryWindowFrames = 0;
      this.parryCooldownFrames = 0;

      this.state = 'IDLE';
      this.stateFrame = 0;
      this.currentMove = null;
      this.moveName = null;
      this.moveReinforced = false;
      this.moveHasHit = false;
      this.moveWasBlocked = false;
      this.moveAppliedCharge = false;
      this.magicSpawned = false;
      this.usedHitIndices = new Set();
      this.lungedHitIndices = new Set();
      this.hitstunFrames = 0;
      this.blockstunFrames = 0;
      this.knockdownFrames = 0;
      this.invulnFrames = 0;
      this.comboTaken = 0;
      this.comboDone = 0;
      this.comboTimer = 0;

      this.dashDir = 1;
      this.walkCycle = 0;
      this.idleTime = 0;
      this.wantsDomainExpansion = false;

      this.input = SF.Input.createEmptyInput();
      this.prevInput = SF.Input.createEmptyInput();
      this.buffer = {
        punch: 0,
        kick: 0,
        special: 0,
        technique: 0,
        domain: 0,
        reserve: 0,
        dash: 0,
        jump: 0,
        bodyReinforce: 0,
      };
      this.pressAge = {
        punch: 99,
        kick: 99,
        technique: 99,
      };

      this.pose = SF.Poses.clonePose(SF.Poses.LIBRARY.idle);
      this.joints = SF.Poses.computeJoints(this.pose, this.x, this.y, this.facing);
      this.prevTrailPos = null;

      this.ribbon = [];
      for (let i = 0; i < 5; i++) {
        this.ribbon.push({ x: this.joints.head.x - i * 6 * this.facing, y: this.joints.head.y - 2 });
      }
    }

    setInput(nextInput) {
      this.prevInput = Object.assign({}, this.input);
      Object.assign(this.input, nextInput);

      // Edge-triggered buffers
      if (this.input.punch && !this.prevInput.punch) { this.buffer.punch = BUFFER_WINDOW; this.pressAge.punch = 0; }
      if (this.input.kick && !this.prevInput.kick) { this.buffer.kick = BUFFER_WINDOW; this.pressAge.kick = 0; }
      if (this.input.special && !this.prevInput.special) this.buffer.special = BUFFER_WINDOW;
      if (this.input.technique && !this.prevInput.technique) { this.buffer.technique = BUFFER_WINDOW; this.pressAge.technique = 0; }
      if (this.input.domain && !this.prevInput.domain) {
        this.buffer.domain = BUFFER_WINDOW;
        this.domainConsumedForExpansion = false;
      }
      if (this.input.reserve && !this.prevInput.reserve) this.buffer.reserve = BUFFER_WINDOW;
      if (this.input.dash && !this.prevInput.dash) this.buffer.dash = BUFFER_WINDOW;
      if (this.input.up && !this.prevInput.up) this.buffer.jump = BUFFER_WINDOW;
      if (this.input.bodyReinforce && !this.prevInput.bodyReinforce) this.buffer.bodyReinforce = BUFFER_WINDOW;

      // Reset Reversa hold tracking on release
      if (!this.input.reversa) {
        this.reversaHoldFrames = 0;
        this.reversaConsumed = false;
      }

      // Directional Parry window: triggered on the exact edge of pressing Back
      const holdingBackNow = this.isHoldingBack();
      const heldBackPrev = (this.facing === 1 && this.prevInput.left) || (this.facing === -1 && this.prevInput.right);
      if (holdingBackNow && !heldBackPrev && this.parryCooldownFrames <= 0) {
        this.parryWindowFrames = PARRY_WINDOW;
        this.parryCooldownFrames = PARRY_COOLDOWN;
      }
    }

    getBlackFlashChance(heavy = false) {
      if (!this.hasCursedEnergy() || (this.charDef.capabilities && this.charDef.capabilities.blackFlash === false)) {
        return 0;
      }
      const bf = this.charDef.blackFlash;
      const heavyBoost = heavy ? 0.05 : 0;
      return Math.min(bf.max, bf.base + this.blackFlashBonus + heavyBoost);
    }

    resetBlackFlash() {
      this.blackFlashBonus = 0;
      this.kokusenHits = 0;
    }

    getEnergyCostMultiplier() {
      if (this.kokusenHits <= 0) return 1.0;
      return Math.max(0.4, 1 - this.kokusenHits * 0.1);
    }

    scaleEnergyCost(cost) {
      if (cost <= 0) return 0;
      return Math.max(1, Math.round(cost * this.getEnergyCostMultiplier()));
    }

    getComboMultiplier() {
      if (this.comboDone <= 1) return 1.0;
      return Math.min(1.85, 1 + (this.comboDone - 1) * 0.14);
    }

    isHoldingForward() {
      return (this.facing === 1 && this.input.right) || (this.facing === -1 && this.input.left);
    }

    isHoldingBack() {
      return (this.facing === 1 && this.input.left) || (this.facing === -1 && this.input.right);
    }

    canAct() {
      return (
        this.state === 'IDLE' ||
        this.state === 'WALK' ||
        this.state === 'CROUCH' ||
        this.state === 'JUMP'
      );
    }

    canAutoFace() {
      if (this.facingLockFrames > 0) return false;
      return this.grounded && (this.state === 'IDLE' || this.state === 'WALK' || this.state === 'CROUCH' || this.state === 'BLOCK' || this.state === 'CROUCH_BLOCK');
    }

    isDomainShielding() {
      return this.simpleDomainActive && this.energy > 0 && this.state !== 'KO';
    }

    /** Returns true when the fighter ends a round at full HP without having taken any damage. */
    isFlawlessVictory() {
      return this.hp >= this.maxHp && !this.tookDamageThisRound;
    }

    isBlocking(hitLevel, sureHit = false, attacker = null) {
      if (sureHit || hitLevel === 'throw') return false;
      if (!this.grounded) return false;

      const usingGuardBtn = Boolean(this.input.guard);
      const isBackAttack = attacker && ((this.facing === 1 && attacker.x < this.x - 10) || (this.facing === -1 && attacker.x > this.x + 10));

      if (this.state === 'BLOCK' || this.state === 'CROUCH_BLOCK') {
        if (!usingGuardBtn && isBackAttack) return false;
        if (hitLevel === 'low' && this.state !== 'CROUCH_BLOCK') return false;
        if (hitLevel === 'overhead' && this.state !== 'BLOCK') return false;
        return true;
      }
      if (!this.canAct()) return false;
      if (!usingGuardBtn && (!this.isHoldingBack() || isBackAttack)) return false;

      if (hitLevel === 'low') return this.input.down;
      if (hitLevel === 'overhead') return !this.input.down;
      return true;
    }

    triggerReserveEnergy(fx) {
      if (!this.hasCursedEnergy()) {
        fx.spawnText(this.x, this.y - 134, 'SEM ENERGIA AMALDIÇOADA!', '#94a3b8');
        return false;
      }
      if (this.reserveEnergy <= 0 || this.energy >= this.maxEnergy || this.state === 'KO') return false;
      const needed = this.maxEnergy - this.energy;
      const transfer = Math.min(RESERVE_CHUNK, this.reserveEnergy, needed);
      if (transfer <= 0) return false;

      this.reserveEnergy -= transfer;
      this.energy = Math.min(this.maxEnergy, this.energy + transfer);
      SF.Sound.castEnergy();
      fx.spawnMagicExplosion(this.x, this.y - 68, '#eab308', '#fef08a');
      fx.spawnText(this.x, this.y - 138, `+${Math.round(transfer)} RESERVA!`, '#fde047');
      return true;
    }

    triggerHeal(fx) {
      if (this.bodyReinforceActive) {
        fx.spawnText(this.x, this.y - 134, 'MODO REFORÇO: SÓ KOKUSEN!', '#f59e0b');
        return false;
      }
      if (!this.charDef.capabilities.reversa) return false;
      if (this.healCooldown > 0 || this.state === 'KO') return false;
      if (this.hp >= this.maxHp && !this.techniqueBurnout && !this.hasStatus('poison')) return false;
      const healCost = this.scaleEnergyCost(HEAL_ENERGY_COST);
      if (this.energy < healCost) {
        fx.spawnText(this.x, this.y - 134, `SEM CE (${healCost})`, '#4ade80');
        return false;
      }

      this.energy = Math.max(0, this.energy - healCost);
      this.healCooldown = HEAL_COOLDOWN;

      if (this.energy <= 0) {
        this.triggerExhaustionKO(fx);
        return true;
      }

      const healMult = this.soulDebuffFrames > 0 ? (this.soulHealMult || 0.5) : 1.0;
      const oldHp = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + HEAL_HP_AMOUNT * healMult);
      const healed = Math.round(this.hp - oldHp);

      SF.Sound.heal();
      fx.spawnMagicExplosion(this.x, this.y - 68, '#22c55e', '#bbf7d0');

      if (this.hasStatus('poison')) {
        this.removeStatus('poison');
        fx.spawnText(this.x, this.y - 154, 'VENENO CURADO!', '#4ade80');
      }
      if (this.techniqueBurnout) {
        this.techniqueBurnout = false;
        this.domainsUsed = 0;
        fx.spawnText(this.x, this.y - 142, 'TÉCNICA CURADA!', '#4ade80');
      } else {
        const tag = this.soulDebuffFrames > 0 ? `+${healed} CURA (-50%)` : `+${healed} CURA`;
        fx.spawnText(this.x, this.y - 138, tag, '#4ade80');
      }
      return true;
    }

    triggerDomainBurnout(fx) {
      this.techniqueBurnout = true;
      this.hp = Math.max(0, this.hp - BURNOUT_DAMAGE);
      this.currentMove = null;
      this.moveName = null;
      this.vx = -this.facing * 4.5;
      SF.Sound.shieldBreak();
      fx.spawnMagicExplosion(this.x, this.y - 96, '#dc2626', '#09090b');
      fx.spawnText(this.x, this.y - 144, 'SOBRECARGA! SÓ CURA!', '#ef4444');

      if (this.hp <= 0) {
        this.state = 'KO';
        this.stateFrame = 0;
        this.vy = -6.5;
        this.grounded = false;
        SF.Sound.ko();
      } else {
        this.state = 'HITSTUN';
        this.stateFrame = 0;
        this.hitstunFrames = 26;
      }
    }

    triggerBurnoutCooldown(fx, frames = 360) {
      this.techniqueBurnout = true;
      this.burnoutTimer = Math.max(this.burnoutTimer || 0, frames);
      if (fx) fx.spawnText(this.x, this.y - 134, 'CÉREBRO CANSADO (SEM TÉCNICA)!', '#ef4444');
    }

    triggerExhaustionKO(fx) {
      if (!this.hasCursedEnergy() || this.state === 'KO') return;
      this.energy = 0;
      this.exhausted = true;
      this.simpleDomainActive = false;
      this.currentMove = null;
      this.moveName = null;
      this.state = 'KO';
      this.stateFrame = 0;
      this.vx = -this.facing * 4.5;
      this.vy = -6.0;
      this.grounded = false;
      SF.Sound.ko();
      fx.spawnMagicExplosion(this.x, this.y - 64, '#a855f7', '#09090b');
      fx.spawnText(this.x, this.y - 140, 'SEM ENERGIA!', '#f43f5e');
    }

    getMoveTotalFrames(move) {
      if (move.totalFrames) return move.totalFrames;
      return move.startup + move.active + move.recovery;
    }

    startMove(moveKey, fx, ctx = {}) {
      const move = SF.MOVES[moveKey];
      if (!move) return false;

      const domains = ctx.domains;
      const projectiles = ctx.projectiles;
      const summons = ctx.summons;
      const opponent = ctx.opponent;

      const isTechMove = Boolean(move.isMagic || move.isCursedMelee || move.isUtility || move.isSummonMove);

      if (isTechMove) {
              if (this.bodyReinforceActive) {
          fx.spawnText(this.x, this.y - 134, 'MODO REFORÇO: SÓ KOKUSEN!', '#f59e0b');
          return false;
        }
        if (this.hasStatus('confiscation')) {
          fx.spawnText(this.x, this.y - 134, 'CONFISCADO!', '#eab308');
          return false;
        }
        if (this.isDomainShielding()) {
          fx.spawnText(this.x, this.y - 134, 'SEM TÉCNICA NO DOM. SIMPLES!', '#c084fc');
          return false;
        }
        if (this.hasStatus('poison')) {
        this.removeStatus('poison');
        fx.spawnText(this.x, this.y - 154, 'VENENO CURADO!', '#4ade80');
      }
      if (this.techniqueBurnout) {
          fx.spawnText(this.x, this.y - 134, 'TÉCNICA QUEIMADA!', '#ef4444');
          return false;
        }
        if (move.isExecutioner && !this.hasStatus('executionerSword')) {
          fx.spawnText(this.x, this.y - 134, 'SEM PENA DE MORTE!', '#eab308');
          return false;
        }
        if (move.isUltimate) {
          if (!this.charDef.capabilities.ultimate) return false;
          if (this.ultimateUsed) {
            fx.spawnText(this.x, this.y - 134, 'ULTIMATO JÁ USADO!', '#a855f7');
            return false;
          }
          const req = this.scaleEnergyCost(this.inOwnDomain ? 40 : 60);
          if (this.energy < req) {
            fx.spawnText(this.x, this.y - 134, `PRECISA ${req} CE!`, '#a855f7');
            return false;
          }
          this.ultimateUsed = true;
          this.evidence.ultimatesUsed++;
          this.energy = Math.min(this.energy, 6);
          this.magicCooldown = move.cooldown;
          fx.spawnText(this.x, this.y - 146, `${move.name}!`, move.magicType === 'hollowPurple' ? '#c084fc' : '#ffffff');
        } else {
          const entities = ctx.entities;

          // Special pre-checks so unavailable commands never consume energy or cooldown!
          if (move.utilityType === 'boogieSwapEnemy' && opponent && !opponent.hasCursedEnergy()) {
            fx.spawnText(opponent.x, opponent.y - 134, 'IMUNE (SEM CE)!', '#94a3b8');
            return false;
          }
          if (move.utilityType === 'boogieSwapStone') {
            if (!projectiles || !projectiles.getActiveStone(this)) {
              fx.spawnText(this.x, this.y - 134, 'SEM PEDRA ATIVA!', '#a78bfa');
              return false;
            }
          }
          if (move.utilityType === 'lightningDischarge') {
            const ch = opponent ? opponent.getStatus('electricCharge') : null;
            if (!ch || ch.stacks < 5) {
              fx.spawnText(this.x, this.y - 134, `PRECISA 5 CARGAS (${ch ? ch.stacks : 0}/5)!`, '#22d3ee');
              return false;
            }
            const maxR = (this.stageRight - this.stageLeft) * 0.65;
            if (Math.abs(opponent.x - this.x) > maxR) {
              fx.spawnText(this.x, this.y - 134, 'FORA DE ALCANCE!', '#22d3ee');
              return false;
            }
          }
          if (move.utilityType === 'mythicalBeastAmber') {
            if (this.transformationUsed || this.hasStatus('transformation')) {
              fx.spawnText(this.x, this.y - 134, 'JÁ UTILIZADA!', '#22d3ee');
              return false;
            }
            const req = this.scaleEnergyCost(60);
            if (this.energy < req) {
              fx.spawnText(this.x, this.y - 134, `PRECISA ${req} CE!`, '#22d3ee');
              return false;
            }
          }
          if (move.utilityType === 'convergence') {
            if (entities && entities.countByType(this, 'bloodOrb') >= 3) {
              fx.spawnText(this.x, this.y - 134, 'LIMITE (3) ESFERAS!', '#dc2626');
              return false;
            }
          }
          if (move.utilityType === 'supernova') {
            if (!entities || !entities.getByType(this, 'bloodOrb').some((o) => !o.detonating)) {
              fx.spawnText(this.x, this.y - 134, 'SEM ESFERAS!', '#dc2626');
              return false;
            }
          }
          if (move.utilityType === 'flowingRedScale' || move.utilityType === 'roughEnergy') {
            if (this.hasStatus('bodyBuff')) {
              fx.spawnText(this.x, this.y - 134, 'FORTALECIMENTO JÁ ATIVO!', '#dc2626');
              return false;
            }
          }
          if (move.isSummonMove && summons && domains) {
            const maxS = domains.getMaxSummons(this);
            if (move.summonType !== 'rabbits' && summons.countByOwner(this) >= maxS) {
              fx.spawnText(this.x, this.y - 134, `LIMITE (${maxS}) INVOCAÇÕES!`, '#10b981');
              return false;
            }
          }

          if (move.isSorcererKiller) {
            if (this.ultimateUsed) {
              fx.spawnText(this.x, this.y - 134, 'CAÇADOR JÁ USADO!', '#94a3b8');
              return false;
            }
            const stmReq = this.maxStamina * (move.staminaPctReq || 0.8);
            if (this.magicCooldown > 0 || this.stamina < stmReq) {
              fx.spawnText(this.x, this.y - 134, 'SEM STAMINA (80%)!', '#94a3b8');
              return false;
            }
            this.ultimateUsed = true;
            this.stamina = Math.max(0, this.stamina - this.maxStamina * (move.staminaPctCost || 0.7));
            this.magicCooldown = move.cooldown || 40;
          } else if (move.staminaPctCost) {
            const stmCost = this.maxStamina * move.staminaPctCost;
            if (this.magicCooldown > 0 || this.stamina < stmCost) {
              fx.spawnText(this.x, this.y - 134, 'SEM STAMINA!', '#94a3b8');
              return false;
            }
            this.stamina = Math.max(0, this.stamina - stmCost);
            this.magicCooldown = move.cooldown || 25;
          } else {
            let cost = move.energyCost || 0;
            if (move.utilityType === 'staffControl') {
              cost = (entities && entities.countByType(this, 'kashimoStaff') > 0) ? 16 : 10;
            } else if (move.utilityType === 'mythicalBeastAmber') {
              cost = 45;
            }
            if (move.isSummonMove && domains) {
              cost = Math.round(cost * domains.getSummonCostMultiplier(this));
            }
            cost = this.hasStatus('jackpot') ? 0 : this.scaleEnergyCost(cost);
            if (this.magicCooldown > 0 || (cost > 0 && this.energy < cost)) {
              return false;
            }
            if (cost > 0) {
              this.energy = Math.max(0, this.energy - cost);
            }
            if (move.isExecutioner) {
              this.removeStatus('executionerSword');
            }
            this.evidence.techsUsed++;
            this.magicCooldown = move.cooldown || 20;
            if (cost > 0 && this.energy <= 0) {
              this.triggerExhaustionKO(fx);
              return true;
            }
          }
        }
      }

      // Optional Cursed Reinforcement (+25% damage on physical move for 5 CE, reduced by Kokusen)
      let reinforced = false;
      const reinforceCost = this.scaleEnergyCost(REINFORCE_COST);
      if (this.hasCursedEnergy() && ctx.reinforced && !isTechMove && !move.isThrow && !this.techniqueBurnout && this.energy >= reinforceCost) {
        this.energy = Math.max(0, this.energy - reinforceCost);
        reinforced = true;
        if (this.energy <= 0) {
          this.triggerExhaustionKO(fx);
          return true;
        }
      }

      this.state = 'ATTACK';
      this.stateFrame = 0;
      this.currentMove = move;
      this.moveName = moveKey;
      this.moveReinforced = reinforced;
      this.moveHasHit = false;
      this.moveWasBlocked = false;
      this.moveAppliedCharge = false;
      this.magicSpawned = false;
      this.usedHitIndices.clear();
      this.lungedHitIndices.clear();
      this.prevTrailPos = null;

      if (move.air && opponent && opponent.state !== 'KO') {
        this.facing = opponent.x >= this.x ? 1 : -1;
        const dx = opponent.x - this.x;
        const dy = (opponent.y - 66) - (this.y - 54);
        const dist = Math.hypot(dx, dy) || 1;
        const speed = Math.max(9.5, move.selfLungeX || 9.5);
        this.vx = (dx / dist) * speed;
        this.vy = Math.max(-4.0, Math.min(11.5, (dy / dist) * speed));
      } else {
        if (move.selfJumpY) {
          this.vy = move.selfJumpY;
          this.grounded = false;
          if (this.y >= this.groundY - 2) {
            fx.spawnDust(this.x, this.groundY, this.facing, 6);
          }
        }
        if (move.selfDiveY) {
          this.vy = move.selfDiveY;
        }
        if (move.selfLungeX) {
          this.vx = this.facing * move.selfLungeX;
        }
      }

      if (!move.isMagic && !move.isUtility && !move.isSummonMove) {
        SF.Sound.whiff(Boolean(move.heavy));
      }
      return true;
    }

    startDash(fx) {
      if (this.stamina < DASH_COST) return false;
      this.stamina -= DASH_COST;

      this.dashDir = this.isHoldingBack() ? -1 : 1;
      this.state = 'DASH';
      this.stateFrame = 0;
      const dashMult = (this.charDef.stats && this.charDef.stats.dashMult) || 1.0;
      this.vx = this.facing * this.dashDir * (this.dashDir === 1 ? DASH_FWD_SPEED : DASH_BACK_SPEED) * dashMult;
      this.invulnFrames = this.dashDir === -1 ? 6 : 0;

      SF.Sound.dash();
      fx.spawnDust(this.x, this.groundY, this.facing * this.dashDir, 8);
      return true;
    }

    startJump(fx) {
      this.grounded = false;
      this.vy = JUMP_VELOCITY;
      const fwdSpd = this.charDef.stats.walkFwd;
      const backSpd = this.charDef.stats.walkBack;
      if (this.isHoldingForward()) this.vx = this.facing * fwdSpd;
      else if (this.isHoldingBack()) this.vx = -this.facing * backSpd;
      this.state = 'JUMP';
      this.stateFrame = 0;
      SF.Sound.jump();
      fx.spawnDust(this.x, this.groundY, 0, 6);
    }

    addStatus(cfg) {
      return SF.StatusManager ? SF.StatusManager.apply(this, cfg) : null;
    }

    getStatus(id) {
      return SF.StatusManager ? SF.StatusManager.get(this, id) : null;
    }

    hasStatus(id) {
      return SF.StatusManager ? SF.StatusManager.has(this, id) : false;
    }

    removeStatus(id) {
      return SF.StatusManager ? SF.StatusManager.remove(this, id) : false;
    }

    activateJackpot(fx, showBanner = null) {
      if (this.hasStatus('jackpot') || this.state === 'KO') return false;
      this.energy = this.maxEnergy;
      SF.Sound.jackpot();
      if (fx) {
        fx.screenFlash = { color: 'rgba(34, 197, 94, 0.36)', life: 0, maxLife: 18 };
        fx.spawnMagicExplosion(this.x, this.y - 68, '#22c55e', '#fef08a');
        fx.spawnText(this.x, this.y - 150, 'JACKPOT!!', '#4ade80');
      }
      if (showBanner) showBanner('JACKPOT! 10s', 65);
      this.addStatus({
        id: 'jackpot',
        source: 'hakari',
        duration: 600, // 10 seconds
        tickInterval: 2, // +1 HP every 2f = 30 HP/s (ER infinita!)
        intensity: 0.10,
        policy: 'ignore',
        color: '#22c55e',
        onTick: (f, eff, fxObj) => {
          if (f.state === 'KO' || f.hp >= f.maxHp) return;
          const healMult = f.soulDebuffFrames > 0 ? (f.soulHealMult || 0.5) : 1.0;
          f.hp = Math.min(f.maxHp, f.hp + 1 * healMult);
          if (fxObj && eff.duration % 12 === 0) {
            fxObj.spawnMagicExplosion(f.x, f.y - 68, '#22c55e', '#bbf7d0');
          }
        },
        onExpire: (f, _eff, fxObj) => {
          f.energy = Math.min(f.maxEnergy, 65);
          f.domainCooldown = 240; // 4s cooldown before next expansion
          if (fxObj) fxObj.spawnText(f.x, f.y - 140, 'FIM DO JACKPOT', '#94a3b8');
        },
      });
      return true;
    }

    update(opponent, fx, projectiles, summons, domains, allowControl, entities = null) {
      if (SF.StatusManager) {
        SF.StatusManager.update(this, fx, allowControl);
      }
      const hasActiveDomain = domains.hasActiveDomain(this);
      const hasUncontestedDomain = domains.hasUncontestedDomain(this);
      const isClashing = domains.isClashing();
      this.inOwnDomain = hasActiveDomain;

      // Tick buffers & press ages
      for (const k in this.buffer) {
        if (this.buffer[k] > 0) this.buffer[k]--;
      }
      this.pressAge.punch = Math.min(99, this.pressAge.punch + 1);
      this.pressAge.kick = Math.min(99, this.pressAge.kick + 1);
      this.pressAge.technique = Math.min(99, this.pressAge.technique + 1);

      if (this.invulnFrames > 0) this.invulnFrames--;
      if (this.facingLockFrames > 0) this.facingLockFrames--;
      if (this.magicCooldown > 0) this.magicCooldown--;
      if (this.healCooldown > 0) this.healCooldown--;
      if (this.domainCooldown > 0) this.domainCooldown--;
      if (this.burnoutTimer > 0) {
        this.burnoutTimer--;
        if (this.burnoutTimer === 0) this.techniqueBurnout = false;
      }
      if (this.judgeStanceFrames > 0) this.judgeStanceFrames--;
      if (this.soulDebuffFrames > 0) this.soulDebuffFrames--;
      if (this.captureImmunity > 0) this.captureImmunity--;
      if (this.parryWindowFrames > 0) this.parryWindowFrames--;
      if (this.parryCooldownFrames > 0) this.parryCooldownFrames--;

      if (this.comboTimer > 0) {
        this.comboTimer--;
        if (this.comboTimer === 0) this.comboDone = 0;
      }

      if (this.state !== 'DASH' && this.stamina < this.maxStamina) {
        this.stamina = Math.min(this.maxStamina, this.stamina + this.charDef.stats.staminaRegen);
      }

      // Process delayed impacts (Itadori's Divergent Fist 2nd hit!)
      for (let i = this.delayedImpacts.length - 1; i >= 0; i--) {
        const di = this.delayedImpacts[i];
        di.timer--;
        if (di.timer <= 0) {
          this.delayedImpacts.splice(i, 1);
          if (di.target && di.target.state !== 'KO') {
            const res = di.target.receiveHit({
              damage: di.damage,
              hitstun: 14,
              blockstun: 8,
              hitstop: 5,
              knockbackX: 5.5,
              knockbackY: -2.0,
              heavy: false,
              hitLevel: 'mid',
              noBlackFlash: true, // Prevents independent 2nd Black Flash chain!
              isDelayedFollowup: true,
            }, this, fx, true);
            fx.spawnMagicExplosion(di.target.x, di.target.y - 76, '#fb923c', '#38bdf8');
            fx.spawnText(di.target.x, di.target.y - 134, 'IMPACTO DIVERGENTE!', '#38bdf8');
            if (res && domains.isClashing()) {
              domains.onFighterDamaged(di.target, res.damageDealt || 0, fx);
            }
          }
        }
      }

      // Unified Domain key handling (Section 6):
      // Forward + Domain edge = Expansion (or Counter-Expansion).
      // Holding Domain without Forward on press edge = Simple Domain (walking forward later won't expand!).
      // Unified Domain key handling (Toggle for Simple Domain!):
      // - If you already have your own uncontested Domain active, pressing Domain closes it.
      // - If Simple Domain is ON, pressing Domain toggles it OFF.
      // - Forward + Domain = Expand Domain.
      // - Neutral Domain press = Toggle Simple Domain ON.
      if (allowControl && this.buffer.bodyReinforce > 0 && this.state !== 'KO') {
        this.buffer.bodyReinforce = 0;
        if (!this.hasCursedEnergy()) {
          fx.spawnText(this.x, this.y - 134, 'SEM ENERGIA AMALDIÇOADA!', '#94a3b8');
        } else if (this.bodyReinforceActive) {
          this.bodyReinforceActive = false;
          fx.spawnText(this.x, this.y - 134, 'REFORÇO OFF', '#94a3b8');
        } else if (this.energy > 6 && !hasActiveDomain) {
          this.bodyReinforceActive = true;
          this.simpleDomainActive = false;
          fx.spawnText(this.x, this.y - 134, 'REFORÇO CORPORAL ON!', '#f59e0b');
        } else if (hasActiveDomain) {
          fx.spawnText(this.x, this.y - 134, 'ENCERRE O DOMÍNIO ANTES!', '#f59e0b');
        } else {
          fx.spawnText(this.x, this.y - 134, 'SEM ENERGIA!', '#f43f5e');
        }
      }

      if (allowControl && this.buffer.domain > 0) {
        if (hasActiveDomain && (!isClashing || this.isHoldingForward() || this.input.down)) {
          this.buffer.domain = 0;
          domains.deactivate(this, fx);
        } else if (this.bodyReinforceActive) {
          this.buffer.domain = 0;
          fx.spawnText(this.x, this.y - 134, 'MODO REFORÇO: SÓ KOKUSEN!', '#f59e0b');
        } else if (this.simpleDomainActive) {
          this.buffer.domain = 0;
          this.simpleDomainActive = false;
          const offTag = this.charDef.capabilities.hollowWickerBasket ? 'CESTO DE VIME OFF' : (this.charDef.capabilities.domainAmplification ? 'AMPLIFICAÇÃO OFF' : 'DOM. SIMPLES OFF');
          fx.spawnText(this.x, this.y - 134, offTag, '#94a3b8');
        } else if (this.isHoldingForward() && this.charDef.capabilities.expandDomain && this.canAct()) {
          this.buffer.domain = 0;
          this.tryRequestDomainExpansion(fx);
        } else if (
          (this.charDef.capabilities.simpleDomain || this.charDef.capabilities.hollowWickerBasket || this.charDef.capabilities.domainAmplification) &&
          !this.techniqueBurnout &&
          this.energy > 0 &&
          this.state !== 'KO' &&
          (this.canAct() || this.pinnedByRed)
        ) {
          this.buffer.domain = 0;
          this.simpleDomainActive = true;
          const onTag = this.charDef.capabilities.hollowWickerBasket ? 'CESTO DE VIME ON' : (this.charDef.capabilities.domainAmplification ? 'AMPLIFICAÇÃO ON' : 'DOM. SIMPLES ON');
          fx.spawnText(this.x, this.y - 134, onTag, this.charDef.capabilities.hollowWickerBasket ? '#22d3ee' : '#c084fc');
        } else {
          this.buffer.domain = 0;
        }
      }

      // Auto-disable Simple Domain / Body Reinforcement on KO / Knockdown / Burnout / round freeze
      if (!allowControl || this.techniqueBurnout || this.state === 'KO' || this.state === 'KNOCKDOWN' || this.energy <= 0) {
        this.simpleDomainActive = false;
      }
      if (!allowControl || this.state === 'KO') {
        this.bodyReinforceActive = false;
      }

      if (!this.hasCursedEnergy()) {
        this.energy = 0;
        this.reserveEnergy = 0;
      } else if (this.hasStatus('jackpot')) {
        this.energy = this.maxEnergy;
      } else if (this.bodyReinforceActive) {
        this.energy = Math.max(0, this.energy - BODY_REINFORCE_DRAIN * this.getEnergyCostMultiplier());
        if (this.energy <= 1) {
          this.bodyReinforceActive = false;
          fx.spawnText(this.x, this.y - 134, 'REFORÇO ENCERRADO', '#94a3b8');
        }
      } else if (this.simpleDomainActive) {
        this.energy = Math.max(0, this.energy - DOMAIN_SHIELD_DRAIN * this.getEnergyCostMultiplier());
        if (this.energy <= 0) {
          this.simpleDomainActive = false;
          this.triggerExhaustionKO(fx);
        }
      } else if (allowControl && this.state !== 'KO') {
        // Recover CE naturally; boosted recovery inside your own active Domain!
        const regen = (hasActiveDomain && this.inOwnDomain) ? ENERGY_DOMAIN_REGEN : ENERGY_SURVIVAL_REGEN;
        this.energy = Math.min(this.maxEnergy, this.energy + regen);
      }

      // Black Flash concentration growth while untouched
      if (allowControl && this.state !== 'KO' && this.state !== 'HITSTUN' && this.state !== 'KNOCKDOWN') {
        const bf = this.charDef.blackFlash;
        this.blackFlashBonus = Math.min(bf.max - bf.base, this.blackFlashBonus + bf.growth);
      }

      // Reserve Energy pull
      if (allowControl && this.state !== 'KO' && this.buffer.reserve > 0) {
        this.buffer.reserve = 0;
        this.triggerReserveEnergy(fx);
      }

      // Contextual Reversa (Section 5):
      // Hold Reversa >= 8 frames (without pressing Technique) -> Heal!
      if (allowControl && this.input.reversa && this.charDef.capabilities.reversa && !this.reversaConsumed) {
        this.reversaHoldFrames++;
        if (this.reversaHoldFrames >= REVERSA_HEAL_DELAY && this.canAct() && !this.input.technique) {
          if (this.triggerHeal(fx)) {
            this.reversaConsumed = true;
          }
        }
      }

      this.stateFrame++;
      this.idleTime++;

      if (opponent && this.canAutoFace()) {
        if (opponent.x > this.x + 4) this.facing = 1;
        else if (opponent.x < this.x - 4) this.facing = -1;
      }

      let speedMult = domains.getSpeedMultiplier(this);
      if (this.hasStatus('transformation')) speedMult *= 1.2;
      const bodyBuff = this.getStatus('bodyBuff');
      if (bodyBuff && bodyBuff.source === 'choso') speedMult *= 1.15;
      const moveCtx = { opponent, projectiles, summons, domains, entities };

      switch (this.state) {
        case 'KO':
          this.vx *= 0.88;
          break;

        case 'KNOCKDOWN':
          this.vx *= 0.86;
          this.knockdownFrames--;
          if (this.knockdownFrames <= 0 && this.grounded) {
            this.state = 'IDLE';
            this.stateFrame = 0;
            this.invulnFrames = 22;
            this.comboTaken = 0;
          }
          break;

        case 'HITSTUN':
          if (allowControl && this.pinnedByRed && this.buffer.dash > 0 && this.startDash(fx)) {
            this.buffer.dash = 0;
            this.pinnedByRed = false;
            break;
          }
          this.hitstunFrames--;
          if (this.grounded) this.vx *= 0.84;
          if (this.hitstunFrames <= 0 && this.grounded) {
            this.state = 'IDLE';
            this.stateFrame = 0;
            this.comboTaken = 0;
            this.pinnedByRed = false;
          }
          break;

        case 'BLOCK':
        case 'CROUCH_BLOCK':
          this.blockstunFrames--;
          this.vx *= 0.82;
          if (this.blockstunFrames <= 0) {
            if (allowControl && this.input.guard) {
              this.state = this.input.down ? 'CROUCH_BLOCK' : 'BLOCK';
              if (this.tryBufferedAttack(fx, moveCtx)) break;
              if (this.buffer.dash > 0 && this.startDash(fx)) {
                this.buffer.dash = 0;
              }
            } else {
              this.state = this.input.down ? 'CROUCH' : 'IDLE';
              this.stateFrame = 0;
            }
          }
          break;

        case 'DASH':
          if (this.stateFrame % 3 === 0) {
            fx.spawnAfterimage(this.joints, this.accent);
          }
          if (this.stateFrame >= DASH_FRAMES) {
            this.vx *= 0.35;
            this.state = this.grounded ? 'IDLE' : 'JUMP';
            this.stateFrame = 0;
          } else {
            this.vx *= 0.93;
          }
          if (allowControl && this.dashDir === 1 && this.stateFrame >= 5) {
            this.tryBufferedAttack(fx, moveCtx);
          }
          break;

        case 'ATTACK':
          this.updateAttack(fx, moveCtx, allowControl, domains.hasSureHit(this, opponent));
          break;

        default:
          if (allowControl) {
            this.updateNeutral(fx, moveCtx, speedMult);
          } else {
            this.vx *= 0.78;
            if (this.grounded) this.state = 'IDLE';
          }
          break;
      }

      // Never allow grounded=true while floating above the floor
      if (this.y < this.groundY - 1) {
        this.grounded = false;
      }

      if (!this.grounded) {
        if (this.state === 'ATTACK' && this.currentMove && (this.currentMove.isMagic || this.currentMove.isSummonMove)) {
          this.vy = Math.min(this.vy + GRAVITY * 0.22, 2.2);
          this.vx *= 0.9;
        } else {
          this.vy += GRAVITY;
        }
      }

      this.x += this.vx;
      this.y += this.vy;

      // Ceiling clamp so fighters can never fly off-screen or get stuck at the top
      const STAGE_TOP = 110;
      if (this.y < STAGE_TOP) {
        this.y = STAGE_TOP;
        if (this.vy < 0) this.vy = 0;
      }

      // Ground collision
      if (this.y >= this.groundY) {
        const wasAir = !this.grounded;
        this.y = this.groundY;
        this.vy = 0;
        this.grounded = true;

        if (wasAir) {
          fx.spawnDust(this.x, this.groundY, 0, 5);
          if (this.state === 'JUMP') {
            this.state = 'IDLE';
            this.stateFrame = 0;
            this.vx *= 0.5;
          } else if (this.state === 'ATTACK' && this.currentMove && this.currentMove.air) {
            if (!this.moveHasHit && !this.moveWasBlocked) {
              this.resetBlackFlash();
            }
            this.currentMove = null;
            this.moveName = null;
            this.state = 'IDLE';
            this.stateFrame = 0;
            this.vx *= 0.4;
          } else if (this.state === 'HITSTUN' && this.hitstunFrames <= 0) {
            this.state = 'IDLE';
            this.stateFrame = 0;
            this.comboTaken = 0;
          }
        }
      }

      if (this.x < this.stageLeft) {
        this.x = this.stageLeft;
        if (this.vx < 0) this.vx = 0;
      } else if (this.x > this.stageRight) {
        this.x = this.stageRight;
        if (this.vx > 0) this.vx = 0;
      }

      this.updatePose(fx);
    }

    tryRequestDomainExpansion(fx) {
      if (this.bodyReinforceActive) {
        fx.spawnText(this.x, this.y - 134, 'MODO REFORÇO: SEM DOMÍNIO!', '#f59e0b');
        return false;
      }
      if (!this.charDef.capabilities.expandDomain || !this.charDef.domain) return false;
      if (this.hasStatus('jackpot')) {
        fx.spawnText(this.x, this.y - 134, 'JÁ EM JACKPOT!', '#22c55e');
        return false;
      }
      if (this.domainCooldown > 0) {
        fx.spawnText(this.x, this.y - 134, `RECARGA (${Math.ceil(this.domainCooldown / 60)}s)`, '#22c55e');
        return false;
      }
      if (this.charDef.domain.type === 'deadlySentence' && this.judgmentUsed) {
        fx.spawnText(this.x, this.y - 134, 'JULGAMENTO JÁ USADO!', '#eab308');
        return false;
      }
      if (this.hasStatus('poison')) {
        this.removeStatus('poison');
        fx.spawnText(this.x, this.y - 154, 'VENENO CURADO!', '#4ade80');
      }
      if (this.techniqueBurnout) {
        fx.spawnText(this.x, this.y - 134, 'TÉCNICA QUEIMADA!', '#ef4444');
        return false;
      }
      const isGamble = this.charDef.domain.category === 'gamble';
      if (!isGamble && this.domainsUsed >= MAX_SAFE_DOMAINS) {
        this.triggerDomainBurnout(fx);
        return false;
      }
      const baseReq = this.charDef.domain.reqEnergy || DOMAIN_EXPANSION_REQ;
      const baseCost = this.charDef.domain.costEnergy || DOMAIN_EXPANSION_COST;
      const req = this.scaleEnergyCost(baseReq);
      if (this.energy < req) {
        fx.spawnText(this.x, this.y - 134, `SEM ENERGIA (${req})`, '#a855f7');
        return false;
      }
      const cost = this.scaleEnergyCost(baseCost);
      this.energy = Math.max(0, this.energy - cost);
      if (!isGamble) this.domainsUsed++;
      if (this.charDef.domain.type === 'deadlySentence') this.judgmentUsed = true;
      this.evidence.domainsUsed++;
      this.wantsDomainExpansion = true;
      return true;
    }

    updateNeutral(fx, moveCtx, speedMult) {
      if (this.tryBufferedAttack(fx, moveCtx)) return;

      if (this.grounded) {
        if (this.buffer.dash > 0 && this.startDash(fx)) {
          this.buffer.dash = 0;
          return;
        }
        if (this.buffer.jump > 0) {
          this.buffer.jump = 0;
          this.startJump(fx);
          return;
        }

        const fwdSpd = this.charDef.stats.walkFwd * speedMult;
        const backSpd = this.charDef.stats.walkBack * speedMult;

        if (this.input.guard) {
          this.state = this.input.down ? 'CROUCH_BLOCK' : 'BLOCK';
          this.vx *= 0.65;
        } else if (this.input.down) {
          this.state = 'CROUCH';
          this.vx *= 0.65;
        } else if (this.isHoldingForward()) {
          this.state = 'WALK';
          this.vx = this.facing * fwdSpd;
          this.walkCycle += 0.24 * speedMult;
        } else if (this.isHoldingBack()) {
          this.state = 'WALK';
          this.vx = -this.facing * backSpd;
          this.walkCycle -= 0.19 * speedMult;
        } else {
          this.state = 'IDLE';
          this.vx *= 0.6;
          if (Math.abs(this.vx) < 0.2) this.vx = 0;
        }
      } else {
        if (this.input.right) this.vx = Math.min(MAX_AIR_SPEED, this.vx + AIR_DRIFT_ACCEL);
        else if (this.input.left) this.vx = Math.max(-MAX_AIR_SPEED, this.vx - AIR_DRIFT_ACCEL);
        else this.vx *= 0.98;
      }
    }

    /**
     * Resolves contextual commands cleanly:
     * 1. Throw (Punch + Kick within 4-frame chord window)
     * 2. Cursed Reinforcement (Technique + Punch / Kick within 3-frame chord window)
     * 3. Character Techniques (Reversa+Tech, Down+Tech, Forward+Tech, Back+Tech, Neutral Tech)
     * 4. Standard physical moves (Special, Kick, Punch)
     */
    tryBufferedAttack(fx, moveCtx) {
      // 1. Universal Throw (Punch + Kick) — grounded only, consumes both buttons
      if (this.grounded && this.buffer.punch > 0 && this.buffer.kick > 0 && Math.abs(this.pressAge.punch - this.pressAge.kick) <= 4) {
        this.buffer.punch = 0;
        this.buffer.kick = 0;
        return this.startMove('throw', fx, moveCtx);
      }

      // 2. Cursed Reinforcement (Technique + Punch or Technique + Kick within 3f chord)
      if (this.buffer.technique > 0 && this.buffer.punch > 0 && Math.abs(this.pressAge.technique - this.pressAge.punch) <= 3) {
        this.buffer.technique = 0;
        this.buffer.punch = 0;
        const moveKey = this.grounded
          ? (this.input.down ? 'crouchJab' : (this.isHoldingForward() ? 'straight' : (this.isHoldingBack() ? 'backfist' : 'jab')))
          : 'airLight';
        return this.startMove(moveKey, fx, Object.assign({ reinforced: true }, moveCtx));
      }
      if (this.buffer.technique > 0 && this.buffer.kick > 0 && Math.abs(this.pressAge.technique - this.pressAge.kick) <= 3) {
        this.buffer.technique = 0;
        this.buffer.kick = 0;
        const moveKey = this.grounded
          ? (this.input.down ? 'sweep' : (this.isHoldingForward() ? 'doubleKick' : (this.isHoldingBack() ? 'heavyKick' : 'frontKick')))
          : (this.input.down ? 'flyingKick' : (this.isHoldingForward() ? 'doubleFlyingKick' : 'faceFlyingKick'));
        return this.startMove(moveKey, fx, Object.assign({ reinforced: true }, moveCtx));
      }

      // 3. Contextual Cursed Technique (works on ground and in mid-air!)
      if (this.buffer.technique > 0) {
        const techs = this.charDef.techniques || {};
        let chosen = null;

        if (this.input.reversa && techs.reversa) {
          chosen = techs.reversa;
          this.reversaConsumed = true; // Never accidentally heal during Reversal!
        } else if (!this.grounded && techs.air) {
          chosen = techs.air;
        } else if (this.input.down && techs.down) {
          chosen = techs.down;
        } else if (this.isHoldingForward() && techs.forward) {
          chosen = techs.forward;
        } else if (this.isHoldingBack() && techs.back) {
          chosen = techs.back;
        } else if (techs.neutral) {
          chosen = techs.neutral;
        }

        this.buffer.technique = 0;
        if (chosen) {
          return this.startMove(chosen, fx, moveCtx);
        }
        return false;
      }

      // 4. Standard Physical Attacks (preserved 100%, expanded with Back+F/G/H)
      if (this.grounded) {
        if (this.buffer.special > 0) {
          this.buffer.special = 0;
          if (this.input.down) return this.startMove('doubleSweep', fx, moveCtx);
          if (this.isHoldingForward()) return this.startMove('heavyStraight', fx, moveCtx);
          if (this.isHoldingBack()) return this.startMove('axeKick', fx, moveCtx);
          return this.startMove('uppercut', fx, moveCtx);
        }
        if (this.buffer.kick > 0) {
          this.buffer.kick = 0;
          if (this.input.down) return this.startMove('sweep', fx, moveCtx);
          if (this.isHoldingForward()) return this.startMove('doubleKick', fx, moveCtx);
          if (this.isHoldingBack()) return this.startMove('heavyKick', fx, moveCtx);
          return this.startMove('frontKick', fx, moveCtx);
        }
        if (this.buffer.punch > 0) {
          this.buffer.punch = 0;
          if (this.input.down) return this.startMove('crouchJab', fx, moveCtx);
          if (this.isHoldingForward()) return this.startMove('straight', fx, moveCtx);
          if (this.isHoldingBack()) return this.startMove('backfist', fx, moveCtx);
          return this.startMove('jab', fx, moveCtx);
        }
      } else {
        if (this.buffer.special > 0) {
          this.buffer.special = 0;
          return this.startMove('diveKick', fx, moveCtx);
        }
        if (this.buffer.kick > 0) {
          this.buffer.kick = 0;
          if (this.input.down) return this.startMove('flyingKick', fx, moveCtx);
          if (this.isHoldingForward()) return this.startMove('doubleFlyingKick', fx, moveCtx);
          return this.startMove('faceFlyingKick', fx, moveCtx);
        }
        if (this.buffer.punch > 0) {
          this.buffer.punch = 0;
          return this.startMove('airLight', fx, moveCtx);
        }
      }
      return false;
    }

    executeUtility(move, fx, moveCtx) {
      const opponent = moveCtx.opponent;
      const projectiles = moveCtx.projectiles;

      if (move.utilityType === 'fakeClap') {
        SF.Sound.clap();
        fx.spawnBlockSpark(this.x + this.facing * 14, this.y - 84, this.facing);
        fx.spawnText(this.x, this.y - 134, 'PALMA FALSA!', '#a78bfa');
        return;
      }

      if (move.utilityType === 'boogieSwapEnemy' && opponent) {
        if (!opponent.hasCursedEnergy()) {
          fx.spawnText(opponent.x, opponent.y - 134, 'IMUNE (SEM CE)!', '#94a3b8');
          return;
        }
        SF.Sound.clap();
        fx.spawnMagicExplosion(this.x, this.y - 68, '#a78bfa', '#ffffff');
        fx.spawnMagicExplosion(opponent.x, opponent.y - 68, '#a78bfa', '#ffffff');

        // Swap positions safely, clamping within arena height and syncing grounded/vy
        const STAGE_TOP = 110;
        const tmpX = this.x;
        const tmpY = Math.max(STAGE_TOP, Math.min(this.groundY, this.y));
        const oppY = Math.max(STAGE_TOP, Math.min(opponent.groundY, opponent.y));
        this.x = Math.max(this.stageLeft, Math.min(this.stageRight, opponent.x));
        this.y = oppY;
        this.grounded = this.y >= this.groundY - 1;
        this.vy = this.grounded ? 0 : Math.max(0, this.vy);
        opponent.x = Math.max(opponent.stageLeft, Math.min(opponent.stageRight, tmpX));
        opponent.y = tmpY;
        opponent.grounded = opponent.y >= opponent.groundY - 1;
        opponent.vy = opponent.grounded ? 0 : Math.max(0, opponent.vy);

        // Update Todo's facing, but lock opponent's facing so Boogie Woogie truly disorients them!
        this.facing = opponent.x >= this.x ? 1 : -1;
        opponent.facingLockFrames = 40;
        if (projectiles) projectiles.enableFriendlyFire();
        fx.spawnText(this.x, this.y - 138, 'BOOGIE WOOGIE!', '#c4b5fd');
        return;
      }

      if (move.utilityType === 'boogieSwapStone' && projectiles) {
        const stone = projectiles.getActiveStone(this);
        if (!stone) return;
        SF.Sound.clap();
        fx.spawnMagicExplosion(this.x, this.y - 68, '#a78bfa', '#ffffff');
        fx.spawnMagicExplosion(stone.x, stone.y, '#a78bfa', '#ffffff');

        const oldX = this.x;
        const oldY = this.y - 64;
        const prevSide = opponent ? Math.sign(this.x - opponent.x) : 0;
        const STAGE_TOP = 110;
        this.x = Math.max(this.stageLeft, Math.min(this.stageRight, stone.x));
        this.y = Math.max(STAGE_TOP, Math.min(this.groundY, stone.y + 10));
        this.grounded = this.y >= this.groundY - 1;
        this.vy = this.grounded ? 0 : Math.max(0, this.vy);
        stone.x = oldX;
        stone.y = oldY;
        if (opponent) {
          this.facing = opponent.x >= this.x ? 1 : -1;
          const newSide = Math.sign(this.x - opponent.x);
          if (newSide !== 0 && newSide !== prevSide) {
            opponent.facingLockFrames = 36;
          }
        }
        fx.spawnText(this.x, this.y - 138, 'TROCA!', '#c4b5fd');
        return;
      }

      if (move.utilityType === 'lightningDischarge' && opponent) {
        const ch = opponent.getStatus('electricCharge');
        const maxR = (this.stageRight - this.stageLeft) * 0.65;
        if (!ch || ch.stacks < 5 || Math.abs(opponent.x - this.x) > maxR || opponent.state === 'KO') {
          return;
        }
        opponent.removeStatus('electricCharge');
        SF.Sound.kokusen();
        fx.spawnMagicExplosion(opponent.x, opponent.y - 68, '#22d3ee', '#ffffff');
        fx.spawnText(opponent.x, opponent.y - 144, 'DESCARGA!', '#67e8f9');
        opponent.receiveHit({
          damage: 24,
          hitstun: 26,
          blockstun: 14,
          hitstop: 10,
          knockbackX: 12,
          knockbackY: -5,
          heavy: true,
          hitLevel: 'mid',
          isMagic: true,
        }, this, fx, true);
        return;
      }

      if (move.utilityType === 'staffControl' && moveCtx.entities) {
        const staffs = moveCtx.entities.getByType(this, 'kashimoStaff');
        if (staffs.length > 0) {
          const staff = staffs[0];
          staff.arcVisualFrames = 14;
          SF.Sound.castEnergy();
          if (opponent && opponent.state !== 'KO') {
            const minX = Math.min(this.x, staff.x) - 26;
            const maxX = Math.max(this.x, staff.x) + 26;
            if (opponent.x >= minX && opponent.x <= maxX) {
              opponent.receiveHit({
                damage: 12,
                hitstun: 18,
                blockstun: 10,
                hitstop: 6,
                knockbackX: 6,
                knockbackY: -3,
                heavy: false,
                hitLevel: 'mid',
                isMagic: true,
              }, this, fx, false);
              fx.spawnMagicExplosion(opponent.x, opponent.y - 58, '#22d3ee', '#ffffff');
            }
          }
          fx.spawnText(this.x, this.y - 134, 'ARCO ELÉTRICO!', '#22d3ee');
        } else {
          moveCtx.entities.spawnStaff(this, this.x + this.facing * 95, this.groundY);
          SF.Sound.summon();
          fx.spawnText(this.x, this.y - 134, 'BASTÃO!', '#22d3ee');
        }
        return;
      }

      if (move.utilityType === 'mythicalBeastAmber') {
        this.transformationUsed = true;
        SF.Sound.domainExpand();
        fx.screenFlash = { color: 'rgba(34, 211, 238, 0.35)', life: 0, maxLife: 16 };
        fx.spawnText(this.x, this.y - 148, 'BESTA MÍTICA ÂMBAR!', '#22d3ee');
        this.addStatus({
          id: 'transformation',
          source: 'kashimo',
          duration: 900, // 15 seconds
          tickInterval: 30,
          intensity: 0.25,
          policy: 'ignore',
          color: '#22d3ee',
          onTick: (f) => {
            f.hp = Math.max(0, f.hp - 1); // 2 HP/s
            if (f.hp <= 0) {
              f.state = 'KO';
              f.stateFrame = 0;
              SF.Sound.ko();
            }
          },
          onExpire: (f, _eff, fxObj) => {
            if (f.state !== 'KO') {
              f.hp = 0;
              f.state = 'KO';
              f.stateFrame = 0;
              SF.Sound.ko();
              if (fxObj) fxObj.spawnText(f.x, f.y - 144, 'COLAPSO!', '#ef4444');
            }
          },
        });
        return;
      }

      if (move.utilityType === 'convergence' && moveCtx.entities) {
        if (moveCtx.entities.spawnBloodOrb(this, this.x + this.facing * 72, this.y - 54, opponent)) {
          SF.Sound.castEnergy();
          fx.spawnText(this.x, this.y - 134, 'CONVERGÊNCIA!', '#dc2626');
        }
        return;
      }

      if (move.utilityType === 'supernova' && moveCtx.entities) {
        if (moveCtx.entities.triggerSupernova(this, fx)) {
          SF.Sound.castFire();
        }
        return;
      }

      if (move.utilityType === 'flowingRedScale') {
        SF.Sound.castEnergy();
        fx.spawnText(this.x, this.y - 134, 'ESCAMA VERMELHA!', '#dc2626');
        this.addStatus({
          id: 'bodyBuff',
          source: 'choso',
          duration: 300, // 5 seconds
          intensity: 0.15,
          policy: 'ignore',
          color: '#dc2626',
        });
        return;
      }

      if (move.utilityType === 'judgeStance') {
        this.judgeStanceFrames = 24;
        SF.Sound.block();
        fx.spawnText(this.x, this.y - 134, 'POSTURA DO JUIZ!', '#eab308');
        return;
      }

      if (move.utilityType === 'trainDoors' && moveCtx.entities) {
        moveCtx.entities.spawnTrainDoors(this, this.x + this.facing * 125, this.groundY);
        SF.Sound.summon();
        fx.spawnText(this.x, this.y - 134, 'PORTAS DO TREM!', '#22c55e');
        return;
      }

      if (move.utilityType === 'roughEnergy') {
        SF.Sound.castEnergy();
        fx.spawnText(this.x, this.y - 134, 'ENERGIA ÁSPERA!', '#22c55e');
        this.addStatus({
          id: 'bodyBuff',
          source: 'hakari',
          duration: 240, // 4 seconds
          intensity: 0.15,
          policy: 'ignore',
          color: '#22c55e',
        });
      }
    }

    updateAttack(fx, moveCtx, allowControl, hasSureHit) {
      const m = this.currentMove;
      if (!m) {
        this.state = this.grounded ? 'IDLE' : 'JUMP';
        return;
      }

      if (this.grounded) {
        if (m.allowWalk && allowControl) {
          const walkSpd = (this.charDef.stats.walkFwd || 5.5) * 0.85;
          if (this.input.right) {
            this.vx = walkSpd;
            this.walkCycle += 0.22;
          } else if (this.input.left) {
            this.vx = -walkSpd;
            this.walkCycle -= 0.22;
          } else {
            this.vx *= 0.72;
          }
        } else {
          this.vx *= 0.78;
        }
      } else if (m.air && !this.moveHasHit && !this.moveWasBlocked && moveCtx.opponent && moveCtx.opponent.state !== 'KO') {
        const dx = moveCtx.opponent.x - this.x;
        this.vx += Math.sign(dx) * 0.45;
        this.vx = Math.max(-11, Math.min(11, this.vx));
      }

      // Spawn magic / utility / summon at startup frame
      if (!this.magicSpawned && this.stateFrame >= m.startup) {
        if (m.isMagic) {
          this.magicSpawned = true;
          moveCtx.projectiles.spawn(this, m.magicType, hasSureHit, moveCtx.opponent);
          if (m.isUltimate) {
            SF.Sound.ultimate();
            fx.screenFlash = {
              color: m.magicType === 'hollowPurple' ? 'rgba(168, 85, 247, 0.35)' : 'rgba(255, 255, 255, 0.35)',
              life: 0,
              maxLife: 14,
            };
          } else if (m.magicType === 'fireArrow') SF.Sound.castFire();
          else if (m.magicType === 'blueOrb' || m.magicType === 'redOrb' || m.magicType === 'cursedStone') SF.Sound.castEnergy();
          else SF.Sound.whiff(true);
        } else if (m.isUtility) {
          this.magicSpawned = true;
          this.executeUtility(m, fx, moveCtx);
        } else if (m.isSummonMove && moveCtx.summons) {
          this.magicSpawned = true;
          const maxS = moveCtx.domains.getMaxSummons(this);
          moveCtx.summons.spawn(this, m.summonType, this.groundY, maxS);
          SF.Sound.summon();
          fx.spawnMagicExplosion(this.x + this.facing * 36, this.y - 44, '#10b981', '#09090b');
        }
      }

      if (m.hits) {
        for (let i = 0; i < m.hits.length; i++) {
          const h = m.hits[i];
          if (this.stateFrame === h.start && !this.lungedHitIndices.has(i)) {
            this.lungedHitIndices.add(i);
            if (h.selfLungeX) this.vx = this.facing * h.selfLungeX;
            if (i > 0) SF.Sound.whiff(Boolean(h.heavy));
          }
        }
      }

      const pastStartup = this.stateFrame >= m.startup;
      if (m.autoChainOnHit && this.moveHasHit && this.stateFrame >= m.startup + m.active) {
        this.startMove(m.autoChainOnHit, fx, moveCtx);
        return;
      }
      const canCancelMulti = !m.hits || this.stateFrame >= m.hits[m.hits.length - 1].start;
      if (allowControl && !m.isMagic && !m.isUtility && !m.isSummonMove && !m.isThrow && pastStartup && canCancelMulti && (this.moveHasHit || this.moveWasBlocked)) {
        const cancels = m.cancelOnHit || [];

        if (this.buffer.special > 0) {
          let desired = this.grounded
            ? (this.input.down ? 'doubleSweep' : (this.isHoldingForward() ? 'heavyStraight' : (this.isHoldingBack() ? 'axeKick' : 'uppercut')))
            : 'diveKick';
          if (cancels.includes(desired)) {
            this.buffer.special = 0;
            this.startMove(desired, fx, moveCtx);
            return;
          }
        }
        if (this.buffer.kick > 0) {
          let desired = this.grounded
            ? (this.input.down ? (m.nextKick === 'doubleSweep' ? 'doubleSweep' : 'sweep') : (this.isHoldingBack() ? 'heavyKick' : (m.nextKick || 'doubleKick')))
            : (this.input.down ? 'flyingKick' : (this.isHoldingForward() ? 'doubleFlyingKick' : 'faceFlyingKick'));
          if (cancels.includes(desired)) {
            this.buffer.kick = 0;
            this.startMove(desired, fx, moveCtx);
            return;
          }
        }
        if (this.buffer.punch > 0) {
          let desired = this.grounded
            ? (this.input.down ? 'crouchJab' : (this.isHoldingBack() ? 'backfist' : (m.nextPunch || 'straight')))
            : 'airLight';
          if (cancels.includes(desired)) {
            this.buffer.punch = 0;
            this.startMove(desired, fx, moveCtx);
            return;
          }
        }
      }

      // Multi-spin / continuous hit reset (e.g. Toji's spinning chain hits repeatedly while active)
      if (m.repeatHitInterval && this.stateFrame >= m.startup && this.stateFrame < m.startup + m.active) {
        if ((this.stateFrame - m.startup) % m.repeatHitInterval === 0) {
          this.usedHitIndices.delete(0);
        }
      }

      const totalFrames = this.getMoveTotalFrames(m);
      if (this.stateFrame >= totalFrames) {
        if (!m.isMagic && !m.isUtility && !m.isSummonMove && !this.moveHasHit && !this.moveWasBlocked) {
          this.resetBlackFlash();
        }
        this.currentMove = null;
        this.moveName = null;
        this.moveReinforced = false;
        this.state = this.grounded ? (this.input.down ? 'CROUCH' : 'IDLE') : 'JUMP';
        this.stateFrame = 0;
      }
    }

    getActiveHit() {
      if (this.state !== 'ATTACK' || !this.currentMove || this.currentMove.isMagic || this.currentMove.isUtility || this.currentMove.isSummonMove) {
        return null;
      }
      const m = this.currentMove;

      const makeBox = (hb) => {
        // Extend melee hitbox inward to x=0 so point-blank attacks never whiff!
        const hbX = Math.min(hb.x, 0);
        const hbW = hb.w + (hb.x - hbX);
        const x = this.facing === 1 ? this.x + hbX : this.x - hbX - hbW;
        return { x, y: this.y + hb.y, w: hbW, h: hb.h };
      };

      if (m.hits) {
        for (let i = 0; i < m.hits.length; i++) {
          if (this.usedHitIndices.has(i)) continue;
          const h = m.hits[i];
          if (this.stateFrame >= h.start && this.stateFrame < h.end) {
            return {
              box: makeBox(h.hitbox),
              hitData: h,
              hitIndex: i,
              reinforced: this.moveReinforced,
            };
          }
        }
        return null;
      }

      if (this.usedHitIndices.has(0)) return null;
      if (this.stateFrame >= m.startup && this.stateFrame < m.startup + m.active) {
        return {
          box: makeBox(m.hitbox),
          hitData: m,
          hitIndex: 0,
          reinforced: this.moveReinforced,
        };
      }
      return null;
    }

    markHitResolved(hitIndex, blocked) {
      this.usedHitIndices.add(hitIndex);
      if (blocked) this.moveWasBlocked = true;
      else this.moveHasHit = true;
    }

    getHurtbox() {
      if (this.state === 'KO' || this.state === 'KNOCKDOWN') {
        return { x: this.x - 42, y: this.y - 26, w: 84, h: 26 };
      }
      const isLow =
        this.state === 'CROUCH' ||
        this.state === 'CROUCH_BLOCK' ||
        this.moveName === 'crouchJab' ||
        (this.currentMove && this.currentMove.crouchMove);
      if (isLow) {
        return { x: this.x - 24, y: this.y - 82, w: 48, h: 82 };
      }
      return { x: this.x - 23, y: this.y - 122, w: 46, h: 122 };
    }

    getPushbox() {
      const h = this.state === 'CROUCH' ? 76 : 112;
      return { x: this.x - 19, y: this.y - h, w: 38, h };
    }

    receiveHit(hitData, attacker, fx, sureHit = false, reinforced = false) {
      if (this.invulnFrames > 0 || this.state === 'KO') return null;

      // Throw rules (Section 10.1): cannot grab airborne or hitstunned/knocked-down opponents!
      if (hitData.isThrow) {
        if (!this.grounded || this.state === 'HITSTUN' || this.state === 'KNOCKDOWN') {
          return null;
        }
      }

      const hitX = (this.x + attacker.x) * 0.5;
      const hitY = this.y + (hitData.hitLevel === 'low' ? -28 : -84);

      // 1. Simple Domain: nullifies ranged magic & Ultimates (-55 CE); does NOT block throws or melee inside!
      if (this.isDomainShielding() && !hitData.isThrow) {
        const attackerInside = Math.abs(attacker.x - this.x) < SIMPLE_DOMAIN_RADIUS;
        const blocksThisHit =
          Boolean(hitData.isUltimate) ||
          Boolean(hitData.isDomainStrike) ||
          (Boolean(hitData.isMagic) && !attackerInside);

        if (blocksThisHit) {
          const baseDrain = hitData.isUltimate ? DOMAIN_SHIELD_ULT_COST : DOMAIN_SHIELD_HIT_COST;
          const drain = this.scaleEnergyCost(baseDrain);
          this.energy = Math.max(0, this.energy - drain);
          SF.Sound.block();
          fx.spawnBlockSpark(hitX, hitY, attacker.facing);

          if (this.energy <= 0) {
            this.triggerExhaustionKO(fx);
          } else if (hitData.isUltimate) {
            fx.spawnText(this.x, this.y - 138, `DOMÍNIO RESISTIU! (-${drain} CE)`, '#c084fc');
          } else {
            fx.spawnText(this.x, this.y - 134, 'DOMÍNIO SIMPLES!', '#c084fc');
          }
          return { blocked: true, damageDealt: 0, hitstop: hitData.isUltimate ? 12 : 4, shake: hitData.isUltimate ? 10 : 3 };
        }
      }

      // 1b. Higuruma Judge Stance: counters 1 conventional physical attack (not throws/ultimates/magic)
      if (this.judgeStanceFrames > 0 && !hitData.isThrow && !hitData.isUltimate && !hitData.isMagic && !hitData.isDomainStrike) {
        this.judgeStanceFrames = 0;
        this.currentMove = null;
        this.moveName = null;
        this.state = 'IDLE';
        this.stateFrame = 0;
        SF.Sound.parry();
        fx.spawnHitSpark(hitX, hitY, -attacker.facing, true);
        fx.spawnText(this.x, this.y - 138, 'POSTURA DO JUIZ!', '#eab308');
        return { blocked: true, parried: true, damageDealt: 0, hitstop: 8, shake: 5 };
      }

      // 2. Guard Button / Directional Block + Precision Parry (Section 10.2)
      const blocked = this.isBlocking(hitData.hitLevel, sureHit, attacker);
      if (blocked) {
        const isParry =
          this.parryWindowFrames > 0 &&
          !hitData.isUltimate &&
          !hitData.isThrow &&
          !sureHit;

        if (isParry) {
          this.parryWindowFrames = 0;
          this.state = this.input.down ? 'CROUCH_BLOCK' : 'BLOCK';
          this.stateFrame = 0;
          this.blockstunFrames = 4; // Crisp counter-attack opportunity!
          this.vx = attacker.facing * (hitData.knockbackX * 0.3);
          SF.Sound.parry();
          fx.spawnHitSpark(hitX, hitY, -attacker.facing, false);
          fx.spawnText(this.x, this.y - 138, 'PARRY!', '#fde047');
          return { blocked: true, parried: true, damageDealt: 0, hitstop: 7, shake: 4 };
        }

        let chip = Math.max(1, Math.round(hitData.damage * 0.15));
        if (this.bodyReinforceActive) chip = Math.max(1, Math.round(chip * BODY_REINFORCE_DEF_MULT));
        this.hp = Math.max(1, this.hp - chip);
        if (chip > 0) this.tookDamageThisRound = true;
        this.state = this.input.down ? 'CROUCH_BLOCK' : 'BLOCK';
        this.stateFrame = 0;
        this.blockstunFrames = hitData.blockstun;

        // Corner pushback: if defender is against the wall, push the attacker back to prevent infinite corner glue!
        const atCorner = this.x <= this.stageLeft + 26 || this.x >= this.stageRight - 26;
        if (atCorner && attacker) {
          attacker.vx = -attacker.facing * Math.max(4.5, hitData.knockbackX * 0.85);
          this.vx = 0;
        } else {
          this.vx = attacker.facing * (hitData.knockbackX * 0.65);
        }

        SF.Sound.block();
        fx.spawnBlockSpark(hitX, hitY, attacker.facing);
        fx.spawnText(this.x, this.y - 134, 'GUARD', '#38bdf8');
        return { blocked: true, damageDealt: chip, hitstop: Math.max(3, hitData.hitstop - 2), shake: 3 };
      }

      // 3. Clean Hit!
      this.resetBlackFlash();
      const isCounter = !hitData.isThrow && this.state === 'ATTACK' && this.currentMove && this.stateFrame < this.currentMove.startup;

      this.comboTaken++;
      attacker.comboDone++;
      attacker.comboTimer = 60;
      const comboMult = attacker.getComboMultiplier();

      const isPhysical = !hitData.isMagic && !hitData.isDomainStrike && !hitData.isSummon && !hitData.isDelayedFollowup;

      // Black Flash check (disabled for throws, magic, summons, and Divergent Fist 2nd hit)
      let isKokusen = false;
      if (isPhysical && !hitData.noBlackFlash) {
        const chance = attacker.getBlackFlashChance(Boolean(hitData.heavy));
        if (Math.random() < chance) {
          isKokusen = true;
          attacker.kokusenHits++;
        }
        const bf = attacker.charDef.blackFlash;
        attacker.blackFlashBonus = Math.min(bf.max - bf.base, attacker.blackFlashBonus + bf.hitBonus);
      }

      let baseDmg = hitData.damage;
      if (isPhysical) {
        baseDmg *= attacker.charDef.stats.meleeMult;
        if (reinforced) baseDmg *= 1.25;
        if (attacker.bodyReinforceActive) baseDmg *= BODY_REINFORCE_DMG_MULT;
        if (attacker.hasStatus('transformation')) baseDmg *= 1.25;
        if (attacker.hasStatus('jackpot')) baseDmg *= 1.10;
        const atkBuff = attacker.getStatus('bodyBuff');
        if (atkBuff) baseDmg *= (1 + (atkBuff.intensity || 0.15));
      }

      // Kashimo Passive: apply electric charges on clean physical/cursedMelee hits (max 1 per move, 2 on Kokusen/Transformation)
      if ((isPhysical || hitData.appliesElectricCharge) && (attacker.charId === 'kashimo' || hitData.appliesElectricCharge) && !attacker.moveAppliedCharge) {
        attacker.moveAppliedCharge = true;
        const addStacks = (isKokusen || attacker.hasStatus('transformation')) ? 2 : 1;
        this.addStatus({
          id: 'electricCharge',
          source: 'kashimo',
          duration: 480, // 8 seconds
          stacks: addStacks,
          maxStacks: 5,
          policy: 'stack',
          color: '#22d3ee',
        });
      }

      // Choso Passive: Blood Poison stacks per hit and persists until round end or RCT (Energia Reversa)
      if (hitData.appliesPoison) {
        this.addStatus({
          id: 'poison',
          source: 'choso',
          duration: 999999, // Persists until round ends or cured with Reversa (RCT)
          tickInterval: 60,
          intensity: 1,
          stacks: 1,
          maxStacks: 6,
          policy: 'stack',
          color: '#dc2626',
          onTick: (f, eff, fxObj) => {
            const poisonDmg = eff.stacks || 1;
            f.hp = Math.max(0, f.hp - poisonDmg);
            if (fxObj) fxObj.spawnText(f.x, f.y - 122, `-${poisonDmg} VENENO`, '#dc2626');
            if (f.hp <= 0) {
              f.state = 'KO';
              f.stateFrame = 0;
              SF.Sound.ko();
            }
          },
        });
      }

      // Techniques are +20% stronger while attacker's Domain Expansion is active!
      const isTechniqueHit = Boolean(hitData.isMagic || hitData.isCursedMelee || hitData.isSummon || hitData.isDelayedFollowup);
      if (isTechniqueHit && attacker.inOwnDomain) {
        baseDmg *= 1.2;
      }

      // Toji's Spinning Chain: the closer to the outer tip, the higher the damage (8 -> 20 HP per hit)!
      if (hitData.chainTipScale && attacker) {
        const radius = hitData.chainRadius || 260;
        const frac = Math.min(1, Math.abs(this.x - attacker.x) / radius);
        baseDmg = Math.round(8 + 12 * frac);
        if (frac >= 0.72) {
          fx.spawnText(this.x, this.y - 148, 'PONTA DA CORRENTE!', '#facc15');
        }
      }

      // Itadori's Soul Sanctuary domain intensifies soul impact on physical hits!
      if (isPhysical && attacker.inOwnDomain && attacker.charDef.domain && attacker.charDef.domain.type === 'soulSanctuary') {
        baseDmg += attacker.charDef.domain.soulBonusDmg || 2;
        this.soulDebuffFrames = Math.max(this.soulDebuffFrames, 180);
      }

      let dmg = baseDmg * comboMult;
      if (isCounter) dmg *= 1.15;
      if (isKokusen) dmg *= 2.5;
      if (this.bodyReinforceActive) dmg *= BODY_REINFORCE_DEF_MULT;
      dmg = Math.round(dmg);

      if (hitData.leaveOneHp) {
        dmg = Math.max(0, this.maxHp - 1);
      }
      this.hp = Math.max(0, this.hp - dmg);
      if (dmg > 0) this.tookDamageThisRound = true;
      if (attacker && attacker.evidence) {
        attacker.evidence.hitsLanded++;
        attacker.evidence.damageDealt += dmg;
      }
      this.currentMove = null;
      this.moveName = null;

      // Itadori's Divergent Fist: schedule delayed 2nd cursed impact!
      if (hitData.divergentFollowup) {
        attacker.delayedImpacts.push({
          target: this,
          timer: hitData.divergentFollowup.delay,
          damage: hitData.divergentFollowup.damage,
        });
      }

      // Itadori's Soul Strike (-50% heal) or Toji's Soul Split Katana (-60% heal):
      if (hitData.appliesSoulDebuff) {
        this.soulDebuffFrames = Math.max(this.soulDebuffFrames, hitData.appliesSoulDebuff);
        this.soulHealMult = hitData.soulHealMult || 0.5;
        const pctOff = Math.round((1 - this.soulHealMult) * 100);
        fx.spawnText(this.x, this.y - 148, `ALMA FERIDA (-${pctOff}% CURA)`, '#fb923c');
      }

      this.vx = attacker.facing * (isKokusen ? hitData.knockbackX * 1.35 : hitData.knockbackX);
      if (hitData.knockbackY < 0) {
        this.vy = hitData.knockbackY;
        this.grounded = false;
      }

      if (this.hp <= 0) {
        this.state = 'KO';
        this.stateFrame = 0;
        this.vx = attacker.facing * Math.max(9, hitData.knockbackX);
        this.vy = Math.min(-7.5, hitData.knockbackY || -7.5);
        this.grounded = false;
        SF.Sound.ko();
      } else if (hitData.knockdown) {
        this.state = 'KNOCKDOWN';
        this.stateFrame = 0;
        this.knockdownFrames = 34;
        if (isKokusen) SF.Sound.kokusen();
        else SF.Sound.hit(true);
      } else {
        this.state = 'HITSTUN';
        this.stateFrame = 0;
        this.hitstunFrames = hitData.hitstun + (isCounter ? 4 : 0) + (isKokusen ? 6 : 0);
        if (isKokusen) SF.Sound.kokusen();
        else SF.Sound.hit(Boolean(hitData.heavy));
      }

      if (isKokusen) {
        fx.spawnKokusen(hitX, hitY);
      } else {
        fx.spawnHitSpark(hitX, hitY, attacker.facing, Boolean(hitData.heavy) || this.hp <= 0);
        if (hitData.heavy && this.grounded) {
          fx.spawnDust(this.x, this.y, attacker.facing);
        }
        if (hitData.isThrow) {
          fx.spawnText(this.x, this.y - 138, 'AGARRADO!', '#facc15');
        } else if (sureHit && hitData.isMagic) {
          fx.spawnText(this.x, this.y - 138, 'ACERTO CERTO!', '#c084fc');
        } else if (isCounter) {
          fx.spawnText(this.x, this.y - 138, 'COUNTER!', '#fb923c');
        }
      }

      return {
        blocked: false,
        kokusen: isKokusen,
        damageDealt: dmg,
        hitstop: this.hp <= 0 ? 18 : (isKokusen ? 16 : hitData.hitstop + (hitData.heavy ? 2 : 0) + (isCounter ? 3 : 0)),
        shake: this.hp <= 0 ? 15 : (isKokusen ? 17 : (hitData.heavy ? 11.5 : 5)),
      };
    }

    getTargetPose() {
      const L = SF.Poses.LIBRARY;

      if (this.state === 'KO' || this.state === 'KNOCKDOWN') {
        return this.grounded ? L.knockdown : L.hitstunHeavy;
      }
      if (this.state === 'HITSTUN') {
        return this.hitstunFrames > 14 ? L.hitstunHeavy : L.hitstun;
      }
      if (this.state === 'BLOCK') return L.blockStand;
      if (this.state === 'CROUCH_BLOCK') return L.blockCrouch;
      if (this.state === 'DASH') return this.dashDir === 1 ? L.dashFwd : L.dashBack;
      if (this.state === 'CROUCH') return L.crouch;

      if (this.state === 'ATTACK' && this.currentMove) {
        const m = this.currentMove;
        if (m.hits) {
          if (this.stateFrame < m.hits[0].start) {
            const t = Math.min(1, this.stateFrame / Math.max(1, m.hits[0].start));
            return SF.Poses.lerpPose(L.idle, L[m.windupPose] || L.idle, t);
          }
          for (let i = 0; i < m.hits.length; i++) {
            const h = m.hits[i];
            if (this.stateFrame >= h.start && this.stateFrame <= h.end + 2) return L[h.pose] || L.idle;
            const next = m.hits[i + 1];
            if (next && this.stateFrame > h.end + 2 && this.stateFrame < next.start) {
              const span = Math.max(1, next.start - (h.end + 2));
              const t = (this.stateFrame - (h.end + 2)) / span;
              return SF.Poses.lerpPose(L[h.pose] || L.idle, L[next.pose] || L.idle, t);
            }
          }
          return m.crouchMove ? L.crouch : L.idle;
        }
        if (this.stateFrame < m.startup) {
          const base = this.grounded ? (m.crouchMove ? L.crouch : L.idle) : L.jumpRise;
          const t = Math.min(1, this.stateFrame / Math.max(1, m.startup));
          return SF.Poses.lerpPose(base, L[m.windupPose] || L.idle, t);
        }
        if (this.stateFrame < m.startup + m.active + 2) return L[m.activePose] || L.idle;
        return this.grounded ? (this.input.down || m.crouchMove ? L.crouch : L.idle) : L.jumpFall;
      }

      if (!this.grounded) return this.vy < 1 ? L.jumpRise : L.jumpFall;

      if (this.state === 'WALK') {
        const blend = (Math.sin(this.walkCycle) + 1) * 0.5;
        const walk = SF.Poses.lerpPose(L.walkA, L.walkB, blend);
        walk.hipY -= Math.abs(Math.cos(this.walkCycle)) * 2.4;
        return walk;
      }

      const idle = SF.Poses.clonePose(L.idle);
      const bob = Math.sin(this.idleTime * 0.14);
      idle.hipY += bob * 2.2;
      idle.fUpper += bob * 3.5;
      idle.bUpper -= bob * 2.5;
      return idle;
    }

    getActiveTrailJoint() {
      if (this.state !== 'ATTACK' || !this.currentMove) return null;
      const m = this.currentMove;
      if (m.hits) {
        for (const h of m.hits) {
          if (this.stateFrame >= h.start - 1 && this.stateFrame <= h.end + 1) return h.trailJoint || null;
        }
        return null;
      }
      if (m.trailJoint && this.stateFrame >= m.startup - 1 && this.stateFrame <= m.startup + m.active + 1) {
        return m.trailJoint;
      }
      return null;
    }

    updatePose(fx) {
      const target = this.getTargetPose();
      let speed = 0.28;
      if (this.state === 'ATTACK' && this.currentMove) {
        const m = this.currentMove;
        if (m.hits) {
          for (const h of m.hits) {
            if (this.stateFrame >= h.start && this.stateFrame <= h.end) { speed = 0.62; break; }
          }
        } else if (this.stateFrame >= m.startup && this.stateFrame <= m.startup + m.active) {
          speed = 0.62;
        } else if (this.stateFrame > (m.startup || 0) + (m.active || 0)) {
          speed = 0.22; // Smooth follow-through recovery
        }
      } else if (this.state === 'HITSTUN' || this.state === 'DASH') {
        speed = 0.52;
      } else if (this.state === 'WALK') {
        speed = 0.42;
      }

      this.pose = SF.Poses.lerpPose(this.pose, target, speed);
      this.joints = SF.Poses.computeJoints(this.pose, this.x, this.y, this.facing);

      const trailJoint = this.getActiveTrailJoint();
      if (trailJoint && this.joints[trailJoint]) {
        const tip = this.joints[trailJoint];
        const trailColor = this.moveReinforced ? '#c084fc' : this.accent;
        if (this.prevTrailPos) {
          fx.spawnTrail(this.prevTrailPos, tip, trailColor);
        }
        this.prevTrailPos = { x: tip.x, y: tip.y };
      } else {
        this.prevTrailPos = null;
      }

      const anchorX = this.joints.head.x - this.facing * 10;
      const anchorY = this.joints.head.y - 3;
      this.ribbon[0].x = anchorX;
      this.ribbon[0].y = anchorY;

      for (let i = 1; i < this.ribbon.length; i++) {
        const prev = this.ribbon[i - 1];
        const curr = this.ribbon[i];
        curr.x -= this.facing * 1.4;
        curr.y += 0.35 + Math.sin(this.idleTime * 0.2 + i) * 0.4;

        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy) || 1;
        const segLen = 6.5;
        if (dist > segLen) {
          curr.x = prev.x + (dx / dist) * segLen;
          curr.y = prev.y + (dy / dist) * segLen;
        }
      }
    }

    draw(ctx, showDebug = false) {
      const airHeight = Math.max(0, this.groundY - this.y);
      const shadowScale = Math.max(0.35, 1 - airHeight / 260);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(this.x, this.groundY + 3, 32 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      if (this.invulnFrames > 0 && Math.floor(this.invulnFrames / 2) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }
      if (this.moveReinforced) {
        ctx.shadowColor = '#c084fc';
        ctx.shadowBlur = 14;
      }
      SF.Poses.drawSkeleton(ctx, this.joints, this.color, 6.5, false, this.accent, this.ribbon, this.charId, this.facing);
      ctx.restore();

      if (this.state === 'ATTACK' && this.moveName === 'thousandMileChain' && this.currentMove) {
        this.drawSpinningChain(ctx);
      }
      if (this.state === 'ATTACK' && this.moveName === 'castFireArrow' && this.currentMove && this.stateFrame < this.currentMove.startup) {
        this.drawChargingFireArrow(ctx);
      }
      if (this.state === 'ATTACK' && this.currentMove && this.currentMove.isUltimate && this.stateFrame < this.currentMove.startup) {
        this.drawChargingUltimate(ctx);
      }
      const transEff = this.getStatus('transformation');
      if (transEff) {
        ctx.save();
        const cx = this.x;
        const cy = this.y - 64;
        ctx.strokeStyle = '#22d3ee';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 34 + Math.sin(this.idleTime * 0.4) * 5, 56, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`ÂMBAR ${Math.ceil(transEff.duration / 60)}s`, cx, this.y - 134);
        ctx.restore();
      }

      const buffEff = this.getStatus('bodyBuff');
      if (buffEff) {
        ctx.save();
        ctx.strokeStyle = buffEff.color || '#dc2626';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(this.x, this.y - 62, 30, 50, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const chargeEff = this.getStatus('electricCharge');
      if (chargeEff && chargeEff.stacks > 0) {
        ctx.save();
        for (let i = 0; i < chargeEff.stacks; i++) {
          const px = this.x + (i - (chargeEff.stacks - 1) * 0.5) * 11;
          const py = this.y - 128 + Math.sin(this.idleTime * 0.25 + i) * 2;
          ctx.fillStyle = chargeEff.stacks >= 5 ? '#facc15' : '#22d3ee';
          ctx.beginPath();
          ctx.arc(px, py, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

            if (this.bodyReinforceActive) {
        ctx.save();
        const cx = this.x;
        const cy = this.y - 62;
        const pulse = 36 + Math.sin(this.idleTime * 0.25) * 4;
        const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, pulse + 16);
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
        grad.addColorStop(0.7, 'rgba(245, 158, 11, 0.28)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, pulse, pulse * 1.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, pulse * 0.88, pulse * 1.32, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (this.isDomainShielding()) {
        this.drawDomainShield(ctx);
      }
      if (showDebug) {
        this.drawDebugBoxes(ctx);
      }
    }

    drawChargingUltimate(ctx) {
      const m = this.currentMove;
      const t = Math.min(1, this.stateFrame / m.startup);
      const cx = this.x + this.facing * 48;
      const cy = this.y - 84;

      ctx.save();
      if (m.magicType === 'hollowPurple') {
        const sep = (1 - t) * 54;
        if (sep > 6) {
          ctx.fillStyle = '#3b82f6';
          ctx.shadowColor = '#3b82f6';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(cx, cy - sep, 16, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ef4444';
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(cx, cy + sep, 16, 0, Math.PI * 2);
          ctx.fill();
        }
        const pr = 10 + t * 34;
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, pr * 1.5);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, '#c084fc');
        grad.addColorStop(1, 'rgba(126, 34, 206, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, pr * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 + t * 2.5;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 14;
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6 + t * 2.2;
          const r1 = 14 + (1 - t) * 44;
          const r2 = r1 + 26 + t * 22;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawSpinningChain(ctx) {
      const m = this.currentMove;
      const total = this.getMoveTotalFrames(m);
      const t = this.stateFrame;
      const cx = this.x;
      const cy = this.y - 72; // Centered directly on Toji's 520px hitbox
      const maxR = m.chainRadius || 260;
      const windingUp = t < m.startup;
      let r = maxR;
      if (windingUp) {
        // Coil tightly near Toji during 1s preparation so visual matches non-active startup
        r = 28 + Math.sin(t * 0.35) * 8;
      } else if (t > m.startup + m.active) {
        const recP = (t - (m.startup + m.active)) / Math.max(1, total - (m.startup + m.active));
        r = maxR * Math.max(0.12, 1 - recP);
      }
      const speed = windingUp ? 0.38 : 0.72;
      const angle = t * speed * this.facing;

      ctx.save();
      ctx.translate(cx, cy);

      // Telegraph danger perimeter ring during 1s startup (exact 520px diameter)
      if (windingUp) {
        const pct = t / Math.max(1, m.startup);
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.25 + pct * 0.55})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.ellipse(0, 0, maxR, 82, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Outer motion-blur slash arcs
      ctx.shadowColor = windingUp ? '#cbd5e1' : '#f8fafc';
      ctx.shadowBlur = windingUp ? 8 : 16;
      for (let ring = 0; ring < 2; ring++) {
        const rr = r * (ring === 0 ? 1 : 0.72);
        const ry = rr * (windingUp ? 0.55 : 0.34);
        ctx.strokeStyle = ring === 0
          ? (windingUp ? 'rgba(226, 232, 240, 0.65)' : 'rgba(248, 250, 252, 0.9)')
          : 'rgba(148, 163, 184, 0.5)';
        ctx.lineWidth = ring === 0 ? (windingUp ? 3 : 5.5) : 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr, ry, 0, angle - 2.3, angle + 0.35);
        ctx.stroke();
      }

      // Spiral metallic chain links from Toji to spinning blade tip
      const links = windingUp ? 8 : 18;
      const ryScale = windingUp ? 0.55 : 0.34;
      for (let i = 1; i <= links; i++) {
        const frac = i / links;
        const la = angle - (1 - frac) * 1.0 * this.facing;
        const lr = r * frac;
        const lx = Math.cos(la) * lr;
        const ly = Math.sin(la) * lr * ryScale;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(la + Math.PI * 0.5);
        ctx.strokeStyle = i % 2 === 0 ? '#e2e8f0' : '#94a3b8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.2, 3.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Spinning Spear/Dagger tip at outer edge
      const tipX = Math.cos(angle) * r;
      const tipY = Math.sin(angle) * r * ryScale;
      ctx.translate(tipX, tipY);
      ctx.rotate(angle + (this.facing >= 0 ? 0.35 : -0.35));
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawChargingFireArrow(ctx) {
      const m = this.currentMove;
      const charge = Math.min(1, this.stateFrame / m.startup);
      const back = this.joints.bHand;
      const front = this.joints.fHand;
      const tipX = front.x + this.facing * (16 + charge * 26);
      const tipY = front.y;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 12 + charge * 18;
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 5 + charge * 5;
      ctx.beginPath();
      ctx.moveTo(back.x, back.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2 + charge * 2.5;
      ctx.beginPath();
      ctx.moveTo(back.x, back.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      const headR = 5 + charge * 8;
      const grad = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, headR * 1.8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#fb923c');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tipX, tipY, headR * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawDomainShield(ctx) {
      ctx.save();
      const cx = this.x;
      const cy = this.y - 62;
      const radius = SIMPLE_DOMAIN_RADIUS;
      const energyRatio = Math.max(0.2, this.energy / this.maxEnergy);

      const grad = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius);
      grad.addColorStop(0, 'rgba(168, 85, 247, 0.02)');
      grad.addColorStop(0.85, 'rgba(168, 85, 247, 0.14)');
      grad.addColorStop(1, 'rgba(192, 132, 252, 0.38)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(cx, cy);
      ctx.rotate(this.idleTime * 0.03);
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.35 + energyRatio * 0.5})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.ellipse(this.x, this.groundY + 1, radius, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawDebugBoxes(ctx) {
      ctx.save();
      const pb = this.getPushbox();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pb.x, pb.y, pb.w, pb.h);

      const hurt = this.getHurtbox();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.9)';
      ctx.fillRect(hurt.x, hurt.y, hurt.w, hurt.h);
      ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);

      const activeHit = this.getActiveHit();
      if (activeHit) {
        const hit = activeHit.box;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.strokeStyle = 'rgba(239, 68, 68, 1)';
        ctx.lineWidth = 2;
        ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
        ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      }

      let label = `${this.state} f${this.stateFrame}`;
      if (this.currentMove) {
        const m = this.currentMove;
        const total = this.getMoveTotalFrames(m);
        const phase = activeHit ? 'ACTV' : (this.stateFrame < m.startup ? 'START' : 'RECV');
        label = `${m.name} [${phase} ${this.stateFrame}/${total}]`;
      }
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(label, this.x, this.y - 134);
      ctx.restore();
    }
  }

  SF.Fighter = Fighter;
})(window.StickFight);
