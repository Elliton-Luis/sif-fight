window.StickFight = window.StickFight || {};

(function (SF) {
  const GRAVITY = 0.82;
  const WALK_FWD_SPEED = 5.4;
  const WALK_BACK_SPEED = 4.2;
  const AIR_DRIFT_ACCEL = 0.48;
  const MAX_AIR_SPEED = 6.2;
  const JUMP_VELOCITY = -15.8;
  const DASH_FWD_SPEED = 13.8;
  const DASH_BACK_SPEED = 11.4;
  const DASH_FRAMES = 11;
  const DASH_COST = 34;
  const BUFFER_WINDOW = 7;

  // Jujutsu / Cursed Energy tuning
  const ENERGY_SURVIVAL_REGEN = 0.095; // ~5.7 energy/sec just by surviving
  const ENERGY_DOMAIN_REGEN = 0.24;    // Faster CE regen inside your own Domain Expansion so you can cast sure-hit spells
  const DOMAIN_SHIELD_DRAIN = 0.26;    // Moderate drain (~15.6/sec) for Simple Domain
  const DOMAIN_SHIELD_HIT_COST = 8;    // Energy consumed when nullifying a sure-hit / ranged spell
  const SIMPLE_DOMAIN_RADIUS = 115;    // Visual & functional radius of Simple Domain
  const DOMAIN_EXPANSION_REQ = 85;     // Minimum CE required to expand domain
  const DOMAIN_EXPANSION_COST = 80;    // Leaves 5 CE at minimum (high risk of exhaustion!)
  const MAX_SAFE_DOMAINS = 2;          // Using more than 2 domains causes Brain Burnout!
  const BURNOUT_DAMAGE = 18;           // Self-damage on 3rd+ domain overload
  const HEAL_ENERGY_COST = 20;         // Reverse Cursed Technique (Cura) CE cost
  const HEAL_HP_AMOUNT = 16;           // HP restored per Cura
  const HEAL_COOLDOWN = 48;            // Cooldown frames for Cura
  const RESERVE_CHUNK = 25;            // Amount pulled per Reserve Energy activation
  const KOKUSEN_BASE_CHANCE = 0.08;    // 8% base chance; increases continuously while untouched!
  const KOKUSEN_MAX_CHANCE = 0.65;     // Cap at 65%

  class Fighter {
    constructor(config) {
      this.id = config.id;
      this.name = config.name;
      this.domainName = config.domainName || 'EXPANSÃO DE DOMÍNIO';
      this.signatureSpell = config.signatureSpell || 'castBlueOrb';
      this.secondarySpell = config.secondarySpell || 'castRedOrb';
      this.ultimateSpell = config.ultimateSpell || 'castHollowPurple';
      this.color = config.color;
      this.accent = config.accent;
      this.spawnX = config.x;
      this.groundY = config.groundY;
      this.stageLeft = config.stageLeft;
      this.stageRight = config.stageRight;

      this.maxHp = 100;
      this.maxStamina = 100;
      this.maxEnergy = 100;
      this.maxReserve = 50;
      this.roundsWon = 0;

      this.ribbon = [];
      this.reset(config.facing);
    }

    reset(facing) {
      this.x = this.spawnX;
      this.y = this.groundY;
      this.vx = 0;
      this.vy = 0;
      this.facing = facing;
      this.grounded = true;

      this.hp = this.maxHp;
      this.stamina = this.maxStamina;
      this.energy = 35;
      this.reserveEnergy = this.maxReserve;
      this.exhausted = false;
      this.magicCooldown = 0;
      this.healCooldown = 0;
      this.shieldBreakStun = 0;
      this.domainsUsed = 0;
      this.techniqueBurnout = false;
      this.ultimateUsed = false;
      this.simpleDomainActive = false;
      this.pinnedByRed = false;
      this.blackFlashBonus = 0; // Grows continuously while not taking a hit!

      this.state = 'IDLE';
      this.stateFrame = 0;

      // Combat
      this.currentMove = null;
      this.moveName = null;
      this.moveHasHit = false;
      this.moveWasBlocked = false;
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

      // Pending domain expansion request (consumed by main.js)
      this.wantsDomainExpansion = false;

      this.input = {
        left: false,
        right: false,
        up: false,
        down: false,
        punch: false,
        kick: false,
        special: false,
        dash: false,
        magic: false,
        magic2: false,
        ultimate: false,
        domainShield: false,
        domainExpand: false,
        useReserve: false,
        heal: false,
      };
      this.prevInput = Object.assign({}, this.input);
      this.buffer = {
        punch: 0,
        kick: 0,
        special: 0,
        dash: 0,
        jump: 0,
        magic: 0,
        magic2: 0,
        ultimate: 0,
        domainExpand: 0,
        useReserve: 0,
        heal: 0,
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

      if (this.input.punch && !this.prevInput.punch) this.buffer.punch = BUFFER_WINDOW;
      if (this.input.kick && !this.prevInput.kick) this.buffer.kick = BUFFER_WINDOW;
      if (this.input.special && !this.prevInput.special) this.buffer.special = BUFFER_WINDOW;
      if (this.input.dash && !this.prevInput.dash) this.buffer.dash = BUFFER_WINDOW;
      if (this.input.up && !this.prevInput.up) this.buffer.jump = BUFFER_WINDOW;
      if (this.input.magic && !this.prevInput.magic) this.buffer.magic = BUFFER_WINDOW;
      if (this.input.magic2 && !this.prevInput.magic2) this.buffer.magic2 = BUFFER_WINDOW;
      if (this.input.ultimate && !this.prevInput.ultimate) this.buffer.ultimate = BUFFER_WINDOW;
      if (this.input.domainExpand && !this.prevInput.domainExpand) this.buffer.domainExpand = BUFFER_WINDOW;
      if (this.input.useReserve && !this.prevInput.useReserve) this.buffer.useReserve = BUFFER_WINDOW;
      if (this.input.heal && !this.prevInput.heal) this.buffer.heal = BUFFER_WINDOW;
    }

    getBlackFlashChance(heavy = false) {
      const heavyBoost = heavy ? 0.05 : 0;
      return Math.min(KOKUSEN_MAX_CHANCE, KOKUSEN_BASE_CHANCE + this.blackFlashBonus + heavyBoost);
    }

    triggerHeal(fx) {
      if (this.healCooldown > 0 || this.state === 'KO') return false;
      if (this.energy < HEAL_ENERGY_COST) {
        fx.spawnText(this.x, this.y - 134, `SEM CE (${HEAL_ENERGY_COST})`, '#4ade80');
        return false;
      }
      if (this.hp >= this.maxHp && !this.techniqueBurnout) return false;

      this.energy = Math.max(0, this.energy - HEAL_ENERGY_COST);
      this.healCooldown = HEAL_COOLDOWN;

      if (this.energy <= 0) {
        this.triggerExhaustionKO(fx);
        return true;
      }

      const oldHp = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + HEAL_HP_AMOUNT);
      const healed = Math.round(this.hp - oldHp);

      SF.Sound.heal();
      fx.spawnMagicExplosion(this.x, this.y - 68, '#22c55e', '#bbf7d0');

      if (this.techniqueBurnout) {
        this.techniqueBurnout = false;
        this.domainsUsed = 0;
        fx.spawnText(this.x, this.y - 142, 'TÉCNICA CURADA!', '#4ade80');
      } else {
        fx.spawnText(this.x, this.y - 138, `+${healed} CURA`, '#4ade80');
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

    triggerReserveEnergy(fx) {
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

    triggerExhaustionKO(fx) {
      if (this.state === 'KO') return;
      this.energy = 0;
      this.exhausted = true;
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

    getComboMultiplier() {
      // Escalating combo damage: each consecutive hit deals MORE damage!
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
      return (
        this.grounded &&
        (this.state === 'IDLE' || this.state === 'WALK' || this.state === 'CROUCH' || this.state === 'DOMAIN_SHIELD')
      );
    }

    isDomainShielding() {
      return this.simpleDomainActive && this.energy > 0 && this.state !== 'KO';
    }

    isBlocking(hitLevel, sureHit = false) {
      // Domain Expansion Sure-Hit bypasses normal guard! Only Simple Domain Shield stops it.
      if (sureHit) return false;
      if (!this.grounded) return false;
      if (this.state === 'BLOCK' || this.state === 'CROUCH_BLOCK') {
        if (hitLevel === 'low' && this.state !== 'CROUCH_BLOCK') return false;
        if (hitLevel === 'overhead' && this.state !== 'BLOCK') return false;
        return true;
      }
      if (!this.canAct()) return false;
      if (!this.isHoldingBack()) return false;

      if (hitLevel === 'low') return this.input.down;
      if (hitLevel === 'overhead') return !this.input.down;
      return true;
    }

    getMoveTotalFrames(move) {
      if (move.totalFrames) return move.totalFrames;
      return move.startup + move.active + move.recovery;
    }

    startMove(moveKey, fx) {
      const move = SF.MOVES[moveKey];
      if (!move) return false;

      if (move.isMagic) {
        if (this.techniqueBurnout) {
          fx.spawnText(this.x, this.y - 134, 'TÉCNICA QUEIMADA!', '#ef4444');
          return false;
        }
        if (move.isUltimate) {
          if (this.ultimateUsed) {
            fx.spawnText(this.x, this.y - 134, 'ULTIMATO JÁ USADO!', '#a855f7');
            return false;
          }
          const req = this.inOwnDomain ? 40 : 60;
          if (this.energy < req) {
            fx.spawnText(this.x, this.y - 134, `PRECISA ${req} CE!`, '#a855f7');
            return false;
          }
          // 1-shot ultimate: drains energy down to very low (6 CE) — huge risk!
          this.ultimateUsed = true;
          this.energy = Math.min(this.energy, 6);
          this.magicCooldown = move.cooldown;
          fx.spawnText(this.x, this.y - 146, `${move.name}!`, move.magicType === 'hollowPurple' ? '#c084fc' : '#ffffff');
        } else {
          if (this.magicCooldown > 0 || this.energy < move.energyCost) {
            return false;
          }
          this.energy = Math.max(0, this.energy - move.energyCost);
          this.magicCooldown = move.cooldown;
          if (this.energy <= 0) {
            this.triggerExhaustionKO(fx);
            return true;
          }
        }
      }

      this.state = 'ATTACK';
      this.stateFrame = 0;
      this.currentMove = move;
      this.moveName = moveKey;
      this.moveHasHit = false;
      this.moveWasBlocked = false;
      this.magicSpawned = false;
      this.usedHitIndices.clear();
      this.lungedHitIndices.clear();
      this.prevTrailPos = null;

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

      if (!move.isMagic) {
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
      this.vx = this.facing * this.dashDir * (this.dashDir === 1 ? DASH_FWD_SPEED : DASH_BACK_SPEED);
      this.invulnFrames = this.dashDir === -1 ? 6 : 0;

      SF.Sound.dash();
      fx.spawnDust(this.x, this.groundY, this.facing * this.dashDir, 8);
      return true;
    }

    startJump(fx) {
      this.grounded = false;
      this.vy = JUMP_VELOCITY;
      if (this.isHoldingForward()) this.vx = this.facing * WALK_FWD_SPEED;
      else if (this.isHoldingBack()) this.vx = -this.facing * WALK_BACK_SPEED;
      this.state = 'JUMP';
      this.stateFrame = 0;
      SF.Sound.jump();
      fx.spawnDust(this.x, this.groundY, 0, 6);
    }

    update(opponent, fx, projectiles, allowControl, hasActiveDomain) {
      this.inOwnDomain = Boolean(hasActiveDomain);
      for (const k in this.buffer) {
        if (this.buffer[k] > 0) this.buffer[k]--;
      }

      if (this.invulnFrames > 0) this.invulnFrames--;
      if (this.magicCooldown > 0) this.magicCooldown--;
      if (this.healCooldown > 0) this.healCooldown--;
      if (this.comboTimer > 0) {
        this.comboTimer--;
        if (this.comboTimer === 0) this.comboDone = 0;
      }

      if (this.state !== 'DASH' && this.stamina < this.maxStamina) {
        this.stamina = Math.min(this.maxStamina, this.stamina + 0.45);
      }

      // Simple Domain can be held while walking/moving/fighting — AND to escape Gogo's Red Orb wall crush!
      const canHoldSimpleDomain =
        allowControl &&
        this.input.domainShield &&
        !this.techniqueBurnout &&
        this.state !== 'KO' &&
        (this.pinnedByRed || (this.state !== 'HITSTUN' && this.state !== 'KNOCKDOWN')) &&
        this.energy > 0;

      this.simpleDomainActive = canHoldSimpleDomain;

      if (this.simpleDomainActive) {
        this.energy = Math.max(0, this.energy - DOMAIN_SHIELD_DRAIN);
        if (this.energy <= 0) {
          this.simpleDomainActive = false;
          this.triggerExhaustionKO(fx);
        }
      } else if (allowControl && this.state !== 'KO') {
        // Passive Cursed Energy regeneration from survival time (boosted inside own Domain)
        const regen = hasActiveDomain ? ENERGY_DOMAIN_REGEN : ENERGY_SURVIVAL_REGEN;
        this.energy = Math.min(this.maxEnergy, this.energy + regen);
      }

      // Black Flash chance rises steadily while untouched!
      if (allowControl && this.state !== 'KO' && this.state !== 'HITSTUN' && this.state !== 'KNOCKDOWN') {
        this.blackFlashBonus = Math.min(KOKUSEN_MAX_CHANCE - KOKUSEN_BASE_CHANCE, this.blackFlashBonus + 0.00028);
      }

      // Allow pulling from Reserve Energy at any alive moment
      if (allowControl && this.state !== 'KO' && this.buffer.useReserve > 0) {
        this.buffer.useReserve = 0;
        this.triggerReserveEnergy(fx);
      }

      // Allow Reverse Cursed Technique (Cura) when able to act (ground or air, even during Technique Burnout!)
      if (allowControl && this.canAct() && this.buffer.heal > 0) {
        this.buffer.heal = 0;
        this.triggerHeal(fx);
      }

      this.stateFrame++;
      this.idleTime++;

      if (opponent && this.canAutoFace()) {
        if (opponent.x > this.x + 4) this.facing = 1;
        else if (opponent.x < this.x - 4) this.facing = -1;
      }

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
            this.invulnFrames = 14;
            this.comboTaken = 0;
          }
          break;

        case 'HITSTUN':
          // Allow escaping Gogo's Red Orb wall crush by Dashing!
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
            this.state = this.input.down ? 'CROUCH' : 'IDLE';
            this.stateFrame = 0;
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
            this.tryBufferedAttack(fx);
          }
          break;

        case 'ATTACK':
          this.updateAttack(fx, projectiles, allowControl, hasActiveDomain);
          break;

        default:
          if (allowControl) {
            this.updateNeutral(fx);
          } else {
            this.vx *= 0.78;
            if (this.grounded) this.state = 'IDLE';
          }
          break;
      }

      if (!this.grounded) {
        // Brief hang-time while casting magic in mid-air so aerial techniques feel smooth & cinematic!
        if (this.state === 'ATTACK' && this.currentMove && this.currentMove.isMagic) {
          this.vy = Math.min(this.vy + GRAVITY * 0.22, 2.2);
          this.vx *= 0.9;
        } else {
          this.vy += GRAVITY;
        }
      }

      this.x += this.vx;
      this.y += this.vy;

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
              this.blackFlashBonus = 0;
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

      // Stage bounds
      if (this.x < this.stageLeft) {
        this.x = this.stageLeft;
        if (this.vx < 0) this.vx = 0;
      } else if (this.x > this.stageRight) {
        this.x = this.stageRight;
        if (this.vx > 0) this.vx = 0;
      }

      this.updatePose(fx);
    }

    updateNeutral(fx) {
      // Domain Expansion check (works on ground or mid-air!)
      if (this.buffer.domainExpand > 0) {
        this.buffer.domainExpand = 0;
        if (this.techniqueBurnout) {
          fx.spawnText(this.x, this.y - 134, 'TÉCNICA QUEIMADA!', '#ef4444');
        } else if (this.domainsUsed >= MAX_SAFE_DOMAINS) {
          // Using more than 2 domains causes Brain Burnout: takes damage & disables all cursed techniques until healed!
          this.triggerDomainBurnout(fx);
          return;
        } else if (this.energy >= DOMAIN_EXPANSION_REQ) {
          this.energy = Math.max(0, this.energy - DOMAIN_EXPANSION_COST);
          this.domainsUsed++;
          this.wantsDomainExpansion = true;
          return;
        } else {
          fx.spawnText(this.x, this.y - 134, `SEM ENERGIA (${DOMAIN_EXPANSION_REQ})`, '#a855f7');
        }
      }

      if (this.tryBufferedAttack(fx)) return;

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

        if (this.input.down) {
          this.state = 'CROUCH';
          this.vx *= 0.65;
        } else if (this.isHoldingForward()) {
          this.state = 'WALK';
          this.vx = this.facing * WALK_FWD_SPEED;
          this.walkCycle += 0.24;
        } else if (this.isHoldingBack()) {
          this.state = 'WALK';
          this.vx = -this.facing * WALK_BACK_SPEED;
          this.walkCycle -= 0.19;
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

    tryBufferedAttack(fx) {
      // Character's exclusive Ultimate (1x per round, works on ground, air & inside Domain!)
      if (this.buffer.ultimate > 0) {
        this.buffer.ultimate = 0;
        return this.startMove(this.ultimateSpell, fx);
      }

      // Character's exclusive cursed techniques work BOTH on ground and in mid-air!
      if (this.buffer.magic2 > 0) {
        this.buffer.magic2 = 0;
        return this.startMove(this.secondarySpell, fx);
      }
      if (this.buffer.magic > 0) {
        this.buffer.magic = 0;
        return this.startMove(this.signatureSpell, fx);
      }

      if (this.grounded) {
        if (this.buffer.special > 0) {
          this.buffer.special = 0;
          if (this.input.down) return this.startMove('doubleSweep', fx);
          if (this.isHoldingForward()) return this.startMove('heavyStraight', fx);
          return this.startMove('uppercut', fx);
        }
        if (this.buffer.kick > 0) {
          this.buffer.kick = 0;
          if (this.input.down) return this.startMove('sweep', fx);
          if (this.isHoldingForward()) return this.startMove('doubleKick', fx);
          return this.startMove('frontKick', fx);
        }
        if (this.buffer.punch > 0) {
          this.buffer.punch = 0;
          if (this.input.down) return this.startMove('crouchJab', fx);
          if (this.isHoldingForward()) return this.startMove('straight', fx);
          return this.startMove('jab', fx);
        }
      } else {
        // Rich aerial moveset: Face-level Flying Kick, Low Flying Kick, Dive Kick, Air Knee!
        if (this.buffer.special > 0) {
          this.buffer.special = 0;
          return this.startMove('diveKick', fx);
        }
        if (this.buffer.kick > 0) {
          this.buffer.kick = 0;
          if (this.input.down) return this.startMove('flyingKick', fx);
          return this.startMove('faceFlyingKick', fx);
        }
        if (this.buffer.punch > 0) {
          this.buffer.punch = 0;
          return this.startMove('airLight', fx);
        }
      }
      return false;
    }

    updateAttack(fx, projectiles, allowControl, hasActiveDomain) {
      const m = this.currentMove;
      if (!m) {
        this.state = this.grounded ? 'IDLE' : 'JUMP';
        return;
      }

      if (this.grounded) {
        this.vx *= 0.78;
      }

      // Spawn magic projectile at startup frame
      if (m.isMagic && !this.magicSpawned && this.stateFrame >= m.startup) {
        this.magicSpawned = true;
        projectiles.spawn(this, m.magicType, hasActiveDomain);
        if (m.isUltimate) {
          SF.Sound.ultimate();
          fx.screenFlash = {
            color: m.magicType === 'hollowPurple' ? 'rgba(168, 85, 247, 0.35)' : 'rgba(255, 255, 255, 0.35)',
            life: 0,
            maxLife: 14,
          };
        } else if (m.magicType === 'fireArrow') SF.Sound.castFire();
        else if (m.magicType === 'blueOrb' || m.magicType === 'redOrb') SF.Sound.castEnergy();
        else SF.Sound.whiff(true);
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
      const canCancelMulti = !m.hits || this.stateFrame >= m.hits[m.hits.length - 1].start;
      if (allowControl && !m.isMagic && pastStartup && canCancelMulti && (this.moveHasHit || this.moveWasBlocked)) {
        const cancels = m.cancelOnHit || [];

        if (this.buffer.special > 0) {
          let desired = this.grounded
            ? (this.input.down ? 'doubleSweep' : (this.isHoldingForward() ? 'heavyStraight' : 'uppercut'))
            : 'diveKick';
          if (cancels.includes(desired)) {
            this.buffer.special = 0;
            this.startMove(desired, fx);
            return;
          }
        }
        if (this.buffer.kick > 0) {
          let desired = this.grounded
            ? (this.input.down ? (m.nextKick === 'doubleSweep' ? 'doubleSweep' : 'sweep') : (m.nextKick || 'doubleKick'))
            : (this.input.down ? 'flyingKick' : 'faceFlyingKick');
          if (cancels.includes(desired)) {
            this.buffer.kick = 0;
            this.startMove(desired, fx);
            return;
          }
        }
        if (this.buffer.punch > 0 && m.nextPunch && cancels.includes(m.nextPunch)) {
          this.buffer.punch = 0;
          this.startMove(m.nextPunch, fx);
          return;
        }
      }

      const totalFrames = this.getMoveTotalFrames(m);
      if (this.stateFrame >= totalFrames) {
        // Whiffing a melee attack resets Black Flash focus streak!
        if (!m.isMagic && !this.moveHasHit && !this.moveWasBlocked) {
          this.blackFlashBonus = 0;
        }
        this.currentMove = null;
        this.moveName = null;
        this.state = this.grounded ? (this.input.down ? 'CROUCH' : 'IDLE') : 'JUMP';
        this.stateFrame = 0;
      }
    }

    getActiveHit() {
      if (this.state !== 'ATTACK' || !this.currentMove || this.currentMove.isMagic) return null;
      const m = this.currentMove;

      if (m.hits) {
        for (let i = 0; i < m.hits.length; i++) {
          if (this.usedHitIndices.has(i)) continue;
          const h = m.hits[i];
          if (this.stateFrame >= h.start && this.stateFrame < h.end) {
            const hb = h.hitbox;
            const x = this.facing === 1 ? this.x + hb.x : this.x - hb.x - hb.w;
            return {
              box: { x, y: this.y + hb.y, w: hb.w, h: hb.h },
              hitData: h,
              hitIndex: i,
            };
          }
        }
        return null;
      }

      if (this.usedHitIndices.has(0)) return null;
      if (this.stateFrame >= m.startup && this.stateFrame < m.startup + m.active) {
        const hb = m.hitbox;
        const x = this.facing === 1 ? this.x + hb.x : this.x - hb.x - hb.w;
        return {
          box: { x, y: this.y + hb.y, w: hb.w, h: hb.h },
          hitData: m,
          hitIndex: 0,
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

    receiveHit(hitData, attacker, fx, sureHit = false) {
      if (this.invulnFrames > 0 || this.state === 'KO') return null;

      const hitX = (this.x + attacker.x) * 0.5;
      const hitY = this.y + (hitData.hitLevel === 'low' ? -28 : -84);

      // 1. Simple Domain: passable barrier that nullifies Domain Sure-Hits & ranged magic from outside.
      //    Blocking an Ultimate (Vazio Roxo / Corte do Mundo) drains a MASSIVE 55 CE!
      if (this.isDomainShielding()) {
        const attackerInside = Math.abs(attacker.x - this.x) < SIMPLE_DOMAIN_RADIUS;
        const blocksThisHit =
          Boolean(hitData.isUltimate) ||
          Boolean(hitData.isDomainStrike) ||
          (Boolean(hitData.isMagic) && !attackerInside);

        if (blocksThisHit) {
          const drain = hitData.isUltimate ? 55 : DOMAIN_SHIELD_HIT_COST;
          this.energy = Math.max(0, this.energy - drain);
          SF.Sound.block();
          fx.spawnBlockSpark(hitX, hitY, attacker.facing);

          if (this.energy <= 0) {
            this.triggerExhaustionKO(fx);
          } else if (hitData.isUltimate) {
            fx.spawnText(this.x, this.y - 138, 'DOMÍNIO RESISTIU! (-55 CE)', '#c084fc');
          } else {
            fx.spawnText(this.x, this.y - 134, 'DOMÍNIO SIMPLES!', '#c084fc');
          }
          return { blocked: true, hitstop: hitData.isUltimate ? 12 : 4, shake: hitData.isUltimate ? 10 : 3 };
        }
      }

      // 2. Normal directional block (bypassed by Domain Expansion Sure-Hit!)
      const blocked = this.isBlocking(hitData.hitLevel, sureHit);
      if (blocked) {
        const chip = Math.max(1, Math.round(hitData.damage * 0.15));
        this.hp = Math.max(1, this.hp - chip);
        this.state = this.input.down ? 'CROUCH_BLOCK' : 'BLOCK';
        this.stateFrame = 0;
        this.blockstunFrames = hitData.blockstun;
        this.vx = attacker.facing * (hitData.knockbackX * 0.65);

        SF.Sound.block();
        fx.spawnBlockSpark(hitX, hitY, attacker.facing);
        fx.spawnText(this.x, this.y - 134, 'GUARD', '#38bdf8');
        return { blocked: true, hitstop: Math.max(3, hitData.hitstop - 2), shake: 3 };
      }

      // 3. Clean Hit! Taking a hit resets the victim's Black Flash focus streak!
      this.blackFlashBonus = 0;
      const isCounter = this.state === 'ATTACK' && this.currentMove && this.stateFrame < this.currentMove.startup;

      // Increment combo FIRST so escalating combo multiplier scales each consecutive hit UP!
      this.comboTaken++;
      attacker.comboDone++;
      attacker.comboTimer = 60;
      const comboMult = attacker.getComboMultiplier();

      // Lucky Kokusen (Black Flash) on melee hits -> 2.5x damage!
      // Chance grows continuously while attacker hasn't taken a hit (+ bonus per clean melee hit).
      let isKokusen = false;
      if (!hitData.isMagic && !hitData.isDomainStrike) {
        const chance = attacker.getBlackFlashChance(Boolean(hitData.heavy));
        if (Math.random() < chance) {
          isKokusen = true;
        }
        attacker.blackFlashBonus = Math.min(KOKUSEN_MAX_CHANCE - KOKUSEN_BASE_CHANCE, attacker.blackFlashBonus + 0.04);
      }

      let dmg = hitData.damage * comboMult;
      if (isCounter) dmg *= 1.15;
      if (isKokusen) dmg *= 2.5;
      dmg = Math.round(dmg);

      this.hp = Math.max(0, this.hp - dmg);
      this.currentMove = null;
      this.moveName = null;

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
        if (sureHit) {
          fx.spawnText(this.x, this.y - 138, 'ACERTO CERTO!', '#c084fc');
        } else if (isCounter) {
          fx.spawnText(this.x, this.y - 138, 'COUNTER!', '#fb923c');
        }
      }

      return {
        blocked: false,
        kokusen: isKokusen,
        hitstop: this.hp <= 0 ? 18 : (isKokusen ? 16 : hitData.hitstop + (isCounter ? 3 : 0)),
        shake: this.hp <= 0 ? 14 : (isKokusen ? 16 : (hitData.heavy ? 9 : 4)),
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
      if (this.state === 'DOMAIN_SHIELD') return L.domainSign;
      if (this.state === 'BLOCK') return L.blockStand;
      if (this.state === 'CROUCH_BLOCK') return L.blockCrouch;
      if (this.state === 'DASH') return this.dashDir === 1 ? L.dashFwd : L.dashBack;
      if (this.state === 'CROUCH') return L.crouch;

      if (this.state === 'ATTACK' && this.currentMove) {
        const m = this.currentMove;
        if (m.hits) {
          if (this.stateFrame < m.hits[0].start) {
            return L[m.windupPose] || L.idle;
          }
          for (let i = 0; i < m.hits.length; i++) {
            const h = m.hits[i];
            if (this.stateFrame >= h.start && this.stateFrame < h.end + 3) {
              return L[h.pose] || L.idle;
            }
          }
          if (this.stateFrame < m.hits[m.hits.length - 1].start) {
            return L[m.windupPose] || L.idle;
          }
          return m.crouchMove ? L.crouch : L.idle;
        }

        if (this.stateFrame < m.startup) {
          return L[m.windupPose] || L.idle;
        }
        if (this.stateFrame < m.startup + m.active + 2) {
          return L[m.activePose] || L.idle;
        }
        return this.grounded ? (this.input.down || m.crouchMove ? L.crouch : L.idle) : L.jumpFall;
      }

      if (!this.grounded) {
        return this.vy < 1 ? L.jumpRise : L.jumpFall;
      }

      if (this.state === 'WALK') {
        const blend = (Math.sin(this.walkCycle) + 1) * 0.5;
        return SF.Poses.lerpPose(L.walkA, L.walkB, blend);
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
          if (this.stateFrame >= h.start - 1 && this.stateFrame <= h.end + 1) {
            return h.trailJoint || null;
          }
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
      let speed = 0.32;
      if (this.state === 'ATTACK' && this.currentMove) {
        const m = this.currentMove;
        if (m.hits) {
          for (const h of m.hits) {
            if (this.stateFrame >= h.start && this.stateFrame <= h.end) {
              speed = 0.72;
              break;
            }
          }
        } else if (this.stateFrame >= m.startup && this.stateFrame <= m.startup + m.active) {
          speed = 0.72;
        }
      } else if (this.state === 'HITSTUN' || this.state === 'DASH') {
        speed = 0.55;
      }

      this.pose = SF.Poses.lerpPose(this.pose, target, speed);
      this.joints = SF.Poses.computeJoints(this.pose, this.x, this.y, this.facing);

      const trailJoint = this.getActiveTrailJoint();
      if (trailJoint && this.joints[trailJoint]) {
        const tip = this.joints[trailJoint];
        if (this.prevTrailPos) {
          fx.spawnTrail(this.prevTrailPos, tip, this.accent);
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
      SF.Poses.drawSkeleton(ctx, this.joints, this.color, 6.5, false, this.accent, this.ribbon);
      ctx.restore();

      // Subuxa's charging flame arrow between hands during invisible bow draw!
      if (this.state === 'ATTACK' && this.moveName === 'castFireArrow' && this.currentMove && this.stateFrame < this.currentMove.startup) {
        this.drawChargingFireArrow(ctx);
      }

      // Ultimate charging visuals (Gogo: Blue + Red converging into Purple | Subuxa: World Slash spatial cracks)
      if (this.state === 'ATTACK' && this.currentMove && this.currentMove.isUltimate && this.stateFrame < this.currentMove.startup) {
        this.drawChargingUltimate(ctx);
      }

      // Simple Domain Shield visual barrier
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
        // Blue & Red spheres converging into Hollow Purple!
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
        // Emerging purple core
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
        // World Slash: gathering black-and-white reality cracks around Subuxa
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

    drawChargingFireArrow(ctx) {
      const m = this.currentMove;
      const charge = Math.min(1, this.stateFrame / m.startup);
      const back = this.joints.bHand;
      const front = this.joints.fHand;
      const tipX = front.x + this.facing * (16 + charge * 26);
      const tipY = front.y;

      ctx.save();
      ctx.lineCap = 'round';
      // Fiery glow around the arrow being drawn between the two hands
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

      // Blazing arrowhead growing at the tip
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

      // Subtle passable aura ring (open/translucent so it clearly reads as enterable)
      const grad = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius);
      grad.addColorStop(0, 'rgba(168, 85, 247, 0.02)');
      grad.addColorStop(0.85, 'rgba(168, 85, 247, 0.14)');
      grad.addColorStop(1, 'rgba(192, 132, 252, 0.38)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed Simple Domain boundary
      ctx.translate(cx, cy);
      ctx.rotate(this.idleTime * 0.03);
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.35 + energyRatio * 0.5})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Ground Simple Domain circle showing the exact enterable boundary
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
