window.StickFight = window.StickFight || {};

(function (SF) {
  const DIFFICULTIES = {
    easy: {
      reactDelay: 56,
      minStartupFrame: 7,
      blockChance: 0.08,
      parryChance: 0,
      sdChance: 0.14,
      comboChance: 0.24,
      healChance: 0.008,
      ultChance: 0.006,
      domainChance: 0.008,
      timerMult: 1.9,
    },
    medium: {
      reactDelay: 38,
      minStartupFrame: 5,
      blockChance: 0.18,
      parryChance: 0.02,
      sdChance: 0.25,
      comboChance: 0.45,
      healChance: 0.016,
      ultChance: 0.012,
      domainChance: 0.016,
      timerMult: 1.35,
    },
    hard: {
      reactDelay: 26,
      minStartupFrame: 4,
      blockChance: 0.28,
      parryChance: 0.12,
      sdChance: 0.36,
      comboChance: 0.70,
      healChance: 0.028,
      ultChance: 0.020,
      domainChance: 0.026,
      timerMult: 1.0,
    },
    insane: {
      reactDelay: 14,
      minStartupFrame: 2,
      blockChance: 0.44,
      parryChance: 0.24,
      sdChance: 0.55,
      comboChance: 0.88,
      healChance: 0.045,
      ultChance: 0.032,
      domainChance: 0.045,
      timerMult: 0.72,
    },
  };

  class AIController {
    constructor() {
      this.difficulty = 'medium';
      this.decisionTimer = 0;
      this.intent = 'idle';
      this.reactionDelay = 0;
      this.healHoldCounter = 0;
    }

    setDifficulty(level) {
      this.difficulty = DIFFICULTIES[level] ? level : 'medium';
    }

    getConfig() {
      return DIFFICULTIES[this.difficulty] || DIFFICULTIES.medium;
    }

    reset() {
      this.decisionTimer = 10;
      this.intent = 'idle';
      this.reactionDelay = 0;
      this.healHoldCounter = 0;
    }

    getJudgmentInput(me, judgment) {
      const out = SF.Input.createEmptyInput();
      if (!judgment || judgment.timer > 180) return out; // Give 3s for players to read the courtroom!
      const ev = judgment.ev || {};
      if (judgment.score >= 5) {
        out.kick = true; // Admit to avoid Death Penalty!
      } else if (ev.ultimatesUsed === 0 && ev.domainsUsed === 0) {
        out.punch = true; // Contest cleanly!
      } else {
        out.special = true; // Alternative defense
      }
      return out;
    }

    getInput(me, foe, mode, domains) {
      const out = SF.Input.createEmptyInput();
      if (mode === 'training') return out;

      // Disoriented by Boogie Woogie: AI cannot auto-turn or instant-block!
      if (me.facingLockFrames > 0) return out;

      const caps = me.charDef.capabilities;
      const style = me.charDef.aiStyle || 'rushdown';
      const dx = foe.x - me.x;
      const dist = Math.abs(dx);
      const fwdKey = dx >= 0 ? 'right' : 'left';
      const backKey = dx >= 0 ? 'left' : 'right';

      // Respect wakeup / knockdown so the bot doesn't glue the player in the corner forever
      if (foe.state === 'KNOCKDOWN' || foe.invulnFrames > 8) {
        if (dist < 135) out[backKey] = true;
        return out;
      }

      // Continue holding Reversa until heal triggers (respects 8-frame hold rule!)
      if (this.healHoldCounter > 0) {
        this.healHoldCounter--;
        if (caps.reversa && me.energy >= 40 && (me.hp < me.maxHp || me.techniqueBurnout || me.hasStatus('poison'))) {
          out.reversa = true;
          return out;
        }
        this.healHoldCounter = 0;
      }

      // Escape Gogo's Red Orb wall crush using Simple Domain / Cesto / Amplification or Dash
      const hasDomainShield = Boolean(caps.simpleDomain || caps.hollowWickerBasket || caps.domainAmplification);
      if (me.pinnedByRed) {
        if (hasDomainShield && !me.simpleDomainActive && !me.techniqueBurnout && me.energy >= 22 && Math.random() < 0.16) {
          out.domain = true;
        } else if (me.stamina >= 34 && Math.random() < 0.14) {
          out.dash = true;
        }
        return out;
      }

      // Smart survival: turn OFF Simple Domain toggle when CE gets low or no longer needed
      if (me.simpleDomainActive && (me.energy <= 20 || (this.intent !== 'simpleDomain' && Math.random() < 0.08))) {
        out.domain = true;
        return out;
      }

      // Smart survival: close own Domain Expansion before energy runs out!
      if (domains && domains.hasActiveDomain(me) && me.energy <= 18) {
        out[fwdKey] = true;
        out.domain = true;
        return out;
      }

      // Smart survival: pull Reserve Energy if main CE gets dangerously low
      if (me.energy <= 16 && me.reserveEnergy > 0) {
        out.reserve = true;
      }

      const cfg = this.getConfig();

      // Use Reversa (hold 10 frames) to heal burnout, poison, or low HP when safe (40 CE cost)
      if (caps.reversa && me.canAct() && me.healCooldown <= 0 && me.energy >= 44) {
        if (me.techniqueBurnout || ((me.hasStatus('poison') || me.hp < me.maxHp * 0.45) && dist > 150 && Math.random() < cfg.healChance)) {
          this.healHoldCounter = 11;
          out.reversa = true;
          return out;
        }
      }

      // Use 1-shot Ultimate (Down + Technique) when available & energy ready
      if (caps.ultimate && !me.ultimateUsed && !me.techniqueBurnout && me.canAct() && me.energy >= 65 && foe.hp <= foe.maxHp * 0.55 && dist > 140 && Math.random() < cfg.ultChance) {
        out.down = true;
        out.technique = true;
        return out;
      }

      // Domain Expansion or Counter-Expansion (Forward + Domain) — no domain spam!
      const foeHasDomain = domains && domains.hasUncontestedDomain(foe);
      const canSafeExpand = me.charId === 'hakari' ? !me.hasStatus('jackpot') : me.domainsUsed < 1;
      if (caps.expandDomain && !me.techniqueBurnout && me.domainCooldown <= 0 && canSafeExpand && (!domains || !domains.hasActiveDomain(me)) && me.energy >= 85 && me.canAct()) {
        const chance = foeHasDomain ? cfg.domainChance * 2.5 : cfg.domainChance * 0.5;
        if (Math.random() < chance) {
          out[fwdKey] = true;
          out.domain = true;
          return out;
        }
      }

      // Reactive blocking (scaled by difficulty)
      if ((foe.state === 'ATTACK' && foe.stateFrame >= cfg.minStartupFrame && dist < 150) || foeHasDomain) {
        if (me.canAct() && this.reactionDelay <= 0) {
          if (foeHasDomain && hasDomainShield && !me.techniqueBurnout && me.energy >= 30 && Math.random() < cfg.sdChance) {
            this.intent = 'simpleDomain';
            this.decisionTimer = 26;
          } else if (foe.state === 'ATTACK' && Math.random() < cfg.blockChance) {
            if (foe.currentMove && foe.currentMove.isMagic && hasDomainShield && !me.techniqueBurnout && me.energy >= 24) {
              this.intent = 'simpleDomain';
              this.decisionTimer = 20;
            } else {
              const isLow = foe.currentMove && foe.currentMove.hitLevel === 'low';
              if (!isLow && Math.random() < (cfg.parryChance || 0)) {
                this.intent = 'parry';
                this.decisionTimer = 8;
              } else {
                this.intent = isLow ? 'crouchBlock' : 'block';
                this.decisionTimer = 18;
              }
            }
          }
          this.reactionDelay = cfg.reactDelay;
        }
      }
      if (this.reactionDelay > 0) this.reactionDelay--;

      // Combo follow-ups on hit (scaled by difficulty, rich chains)
      if (me.state === 'ATTACK' && me.moveHasHit && me.currentMove && Math.random() < cfg.comboChance) {
        const r = Math.random();
        if (me.moveName === 'jab' || me.moveName === 'backfist') {
          if (r < 0.45) out.punch = true;
          else if (r < 0.8) { out[fwdKey] = true; out.kick = true; }
          else out.special = true;
          return out;
        }
        if (me.moveName === 'straight') {
          if (r < 0.35) out.punch = true;
          else if (r < 0.68) { out[fwdKey] = true; out.kick = true; }
          else if (r < 0.85) { out[backKey] = true; out.special = true; }
          else out.special = true;
          return out;
        }
        if (me.moveName === 'crouchJab') {
          out.down = true;
          out.kick = true;
          return out;
        }
        if (me.moveName === 'frontKick' || me.moveName === 'doubleKick') {
          if (r < 0.55) { out[backKey] = true; out.kick = true; }
          else out.special = true;
          return out;
        }
        if (me.moveName === 'hook' || me.moveName === 'axeKick') {
          if (r < 0.55) out.special = true;
          else { out.down = true; out.special = true; }
          return out;
        }
        if (me.moveName === 'sweep') {
          out.down = true;
          out.special = true;
          return out;
        }
      }

      this.decisionTimer--;
      if (this.decisionTimer <= 0) {
        this.pickIntent(me, foe, dist, style);
        this.decisionTimer = Math.max(4, Math.round(this.decisionTimer * cfg.timerMult));
      }

      switch (this.intent) {
        case 'approach':
          out[fwdKey] = true;
          if (dist > 250 && me.stamina > 55 && Math.random() < 0.06) out.dash = true;
          break;

        case 'retreat':
          out[backKey] = true;
          if (dist < 115 && me.stamina > 60 && Math.random() < 0.04) out.dash = true;
          break;

        case 'block':
          out.guard = true;
          break;

        case 'crouchBlock':
          out.guard = true;
          out.down = true;
          break;

        case 'parry':
          out[backKey] = true;
          break;

        case 'simpleDomain':
          if (hasDomainShield && !me.techniqueBurnout && me.energy > 22) {
            if (!me.simpleDomainActive) out.domain = true;
          } else {
            if (me.simpleDomainActive) out.domain = true;
            this.intent = 'idle';
          }
          break;

        case 'attackPunch':
          out.punch = true;
          this.intent = 'idle';
          this.decisionTimer = 11;
          break;

        case 'attackThrow':
          out.punch = true;
          out.kick = true;
          this.intent = 'idle';
          this.decisionTimer = 18;
          break;

        case 'attackDoubleKick':
          out[fwdKey] = true;
          out.kick = true;
          this.intent = 'idle';
          this.decisionTimer = 18;
          break;

        case 'attackSweep':
          out.down = true;
          out.kick = true;
          this.intent = 'idle';
          this.decisionTimer = 18;
          break;

        case 'attackUpper':
          out.special = true;
          this.intent = 'idle';
          this.decisionTimer = 20;
          break;

        case 'techNeutral':
          if (me.canAct()) {
            out.technique = true;
            this.intent = 'idle';
            this.decisionTimer = 20;
          }
          break;

        case 'techForward':
          if (me.canAct()) {
            out[fwdKey] = true;
            out.technique = true;
            this.intent = 'idle';
            this.decisionTimer = 24;
          }
          break;

        case 'techReversa':
          if (me.canAct()) {
            out.reversa = true;
            out.technique = true;
            this.intent = 'idle';
            this.decisionTimer = 24;
          }
          break;

        case 'techDown':
          if (me.canAct()) {
            out.down = true;
            out.technique = true;
            this.intent = 'idle';
            this.decisionTimer = 22;
          }
          break;

        case 'techBack':
          if (me.canAct()) {
            out[backKey] = true;
            out.technique = true;
            this.intent = 'idle';
            this.decisionTimer = 20;
          }
          break;

        case 'jumpTech':
          if (me.grounded) {
            out.up = true;
          } else {
            out.technique = true;
            this.intent = 'idle';
            this.decisionTimer = 22;
          }
          break;

        case 'jumpIn':
          out.up = true;
          out[fwdKey] = true;
          this.intent = 'airFollow';
          this.decisionTimer = 14;
          break;

        case 'airFollow':
          out[fwdKey] = true;
          if (!me.grounded && me.vy > -3 && dist < 160) {
            const r = Math.random();
            if (r < 0.45) out.kick = true;
            else if (r < 0.78) out.special = true;
            else out.punch = true;
            this.intent = 'idle';
          }
          break;

        default:
          break;
      }

      return out;
    }

    canUseMove(me, moveKey) {
      if (!moveKey) return false;
      const move = SF.MOVES && SF.MOVES[moveKey];
      if (!move) return false;
      if (me.techniqueBurnout || me.hasStatus('confiscation') || me.magicCooldown > 0) return false;
      if (move.isUltimate && me.ultimateUsed) return false;
      if (move.isTransformation && me.transformationUsed) return false;
      const hasCE = !me.hasCursedEnergy || me.hasCursedEnergy();
      if (hasCE) {
        if (me.hasStatus('jackpot')) return true;
        const req = move.minEnergyReq || move.energyCost || 0;
        return me.energy >= req;
      }
      const stamReq = move.minStaminaReq || move.staminaCost || 0;
      return me.stamina >= stamReq;
    }

    pickCharacterTech(me, foe, dist, style) {
      const techs = me.charDef.techniques || {};

      if (style === 'kashimo') {
        const ch = foe.getStatus('electricCharge');
        if (ch && ch.stacks >= 5 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        if (!me.transformationUsed && me.energy >= 60 && (me.hp < me.maxHp * 0.45 || foe.hp < foe.maxHp * 0.35) && Math.random() < 0.25) return 'techDown';
        if (dist > 120 && dist < 340 && this.canUseMove(me, techs.forward) && Math.random() < 0.55) return 'techForward';
        if (dist > 160 && this.canUseMove(me, techs.back) && Math.random() < 0.4) return 'techBack';
        return null;
      }

      if (style === 'higuruma') {
        if (me.hasStatus('executionerSword') && dist < 150 && this.canUseMove(me, techs.down)) return 'techDown';
        if (foe.state === 'ATTACK' && dist < 130 && this.canUseMove(me, techs.back) && Math.random() < 0.4) return 'techBack';
        if (dist > 130 && dist < 300 && this.canUseMove(me, techs.forward) && Math.random() < 0.55) return 'techForward';
        if (dist <= 160 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      if (style === 'hakari') {
        if (!me.hasStatus('roughEnergy') && dist > 130 && this.canUseMove(me, techs.back) && Math.random() < 0.45) return 'techBack';
        if (dist > 110 && dist < 290 && this.canUseMove(me, techs.forward) && Math.random() < 0.5) return 'techForward';
        if (dist > 140 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      if (style === 'choso') {
        if (!me.hasStatus('redScale') && dist < 180 && this.canUseMove(me, techs.back) && Math.random() < 0.4) return 'techBack';
        if (dist > 120 && dist < 300 && this.canUseMove(me, techs.down) && Math.random() < 0.35) return 'techDown';
        if (dist > 140 && this.canUseMove(me, techs.forward) && Math.random() < 0.5) return 'techForward';
        if (dist > 180 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      if (style === 'summoner') {
        const r = Math.random();
        if (dist > 180 && r < 0.32 && this.canUseMove(me, techs.down)) return 'techDown';
        if (dist > 130 && r < 0.65 && this.canUseMove(me, techs.air)) return 'jumpTech';
        if (this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      if (style === 'trickster') {
        if (dist > 160 && this.canUseMove(me, techs.forward) && Math.random() < 0.42) return 'techForward';
        if (dist > 130 && foe.hasCursedEnergy() && this.canUseMove(me, techs.neutral) && Math.random() < 0.45) return 'techNeutral';
        if (dist < 130 && this.canUseMove(me, techs.down) && Math.random() < 0.25) return 'techDown';
        if (dist > 140 && this.canUseMove(me, techs.back) && Math.random() < 0.2) return 'techBack';
        return null;
      }

      if (style === 'toji') {
        if (!me.ultimateUsed && dist < 120 && this.canUseMove(me, techs.down) && Math.random() < 0.45) return 'techDown';
        if (dist > 150 && dist < 340 && this.canUseMove(me, techs.back) && Math.random() < 0.5) return 'techBack';
        if (dist <= 155 && this.canUseMove(me, techs.forward) && (foe.charDef.capabilities.reversa || Math.random() < 0.5)) return 'techForward';
        if (dist <= 155 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      if (style === 'zoning') {
        if (dist > 160 && techs.reversa && this.canUseMove(me, techs.reversa) && Math.random() < 0.48) return 'techReversa';
        if (dist > 140 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      if (style === 'rushdown') {
        if (dist > 160 && this.canUseMove(me, techs.forward) && Math.random() < 0.45) return 'techForward';
        if (dist > 115 && this.canUseMove(me, techs.neutral)) return 'techNeutral';
        return null;
      }

      // brawler (Itadori) & fallback
      if (dist <= 170) {
        if (this.canUseMove(me, techs.forward) && Math.random() < 0.45) return 'techForward';
        if (this.canUseMove(me, techs.neutral)) return 'techNeutral';
      }
      return null;
    }

    pickIntent(me, foe, dist, style) {
      if (!foe.grounded && dist < 130 && me.grounded && Math.random() < 0.5) {
        this.intent = 'attackUpper';
        this.decisionTimer = 14;
        return;
      }

      // Try character-specific technique first based on range & resources
      const techChance = dist > 220 ? 0.45 : (dist > 115 ? 0.36 : 0.28);
      if (Math.random() < techChance) {
        const picked = this.pickCharacterTech(me, foe, dist, style);
        if (picked) {
          this.intent = picked;
          this.decisionTimer = picked === 'jumpTech' ? 24 : 16;
          return;
        }
      }

      // Movement & physical footsies by distance
      if (dist > 220) {
        const r = Math.random();
        this.intent = r < 0.78 ? 'approach' : (r < 0.92 ? 'jumpIn' : 'idle');
        this.decisionTimer = 14 + Math.floor(Math.random() * 12);
        return;
      }

      if (dist > 115) {
        const r = Math.random();
        if (r < 0.45) {
          this.intent = 'approach';
          this.decisionTimer = 11 + Math.floor(Math.random() * 9);
        } else if (r < 0.72) {
          this.intent = 'attackDoubleKick';
          this.decisionTimer = 10;
        } else if (r < 0.88) {
          this.intent = 'jumpIn';
          this.decisionTimer = 12;
        } else {
          this.intent = 'retreat';
          this.decisionTimer = 14;
        }
        return;
      }

      // Close range footsies
      const r = Math.random();
      if ((foe.state === 'BLOCK' || foe.state === 'CROUCH_BLOCK') && r < 0.35) {
        this.intent = 'attackThrow';
        this.decisionTimer = 10;
      } else if (r < 0.44) {
        this.intent = 'attackPunch';
        this.decisionTimer = 8;
      } else if (r < 0.62) {
        this.intent = 'attackSweep';
        this.decisionTimer = 10;
      } else if (r < 0.8) {
        this.intent = 'attackDoubleKick';
        this.decisionTimer = 12;
      } else if (r < 0.9) {
        this.intent = 'block';
        this.decisionTimer = 14;
      } else {
        this.intent = 'retreat';
        this.decisionTimer = 14;
      }
    }
  }

  SF.AIController = AIController;
})(window.StickFight);
