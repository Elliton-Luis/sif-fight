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
      if (!judgment || judgment.timer > 195) return out; // Wait ~0.75s before picking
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
        if (caps.reversa && me.energy >= 24 && (me.hp < me.maxHp || me.techniqueBurnout)) {
          out.reversa = true;
          return out;
        }
        this.healHoldCounter = 0;
      }

      // Escape Gogo's Red Orb wall crush using Simple Domain (toggle) or Dash
      if (me.pinnedByRed) {
        if (caps.simpleDomain && !me.simpleDomainActive && !me.techniqueBurnout && me.energy >= 22 && Math.random() < 0.16) {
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

      // Use Reversa (hold 10 frames) to heal burnout or low HP when safe
      if (caps.reversa && me.canAct() && me.healCooldown <= 0 && me.energy >= 38) {
        if (me.techniqueBurnout || (me.hp < me.maxHp * 0.45 && dist > 150 && Math.random() < cfg.healChance)) {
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
          if (foeHasDomain && caps.simpleDomain && !me.techniqueBurnout && me.energy >= 30 && Math.random() < cfg.sdChance) {
            this.intent = 'simpleDomain';
            this.decisionTimer = 26;
          } else if (foe.state === 'ATTACK' && Math.random() < cfg.blockChance) {
            if (foe.currentMove && foe.currentMove.isMagic && caps.simpleDomain && !me.techniqueBurnout && me.energy >= 24) {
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

      // Combo follow-ups on hit (scaled by difficulty)
      if (me.state === 'ATTACK' && me.moveHasHit && me.currentMove) {
        if (me.moveName === 'jab' && Math.random() < cfg.comboChance) {
          out.punch = true;
          return out;
        }
        if (me.moveName === 'straight' && Math.random() < cfg.comboChance * 0.95) {
          const r = Math.random();
          if (r < 0.4) out.punch = true;
          else if (r < 0.75) out.kick = true;
          else out.special = true;
          return out;
        }
        if (me.moveName === 'frontKick' && Math.random() < cfg.comboChance * 0.88) {
          out.kick = true;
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
          if (caps.simpleDomain && !me.techniqueBurnout && me.energy > 22) {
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
          out.technique = true;
          this.intent = 'idle';
          this.decisionTimer = 24;
          break;

        case 'techForward':
          out[fwdKey] = true;
          out.technique = true;
          this.intent = 'idle';
          this.decisionTimer = 28;
          break;

        case 'techReversa':
          out.reversa = true;
          out.technique = true;
          this.intent = 'idle';
          this.decisionTimer = 28;
          break;

        case 'techDown':
          out.down = true;
          out.technique = true;
          this.intent = 'idle';
          this.decisionTimer = 24;
          break;

        case 'techBack':
          out[backKey] = true;
          out.technique = true;
          this.intent = 'idle';
          this.decisionTimer = 22;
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

    pickIntent(me, foe, dist, style) {
      if (!foe.grounded && dist < 130 && me.grounded && Math.random() < 0.5) {
        this.intent = 'attackUpper';
        this.decisionTimer = 14;
        return;
      }

      const hasCE = !me.hasCursedEnergy || me.hasCursedEnergy();
      const canCast = !me.techniqueBurnout && !me.hasStatus('confiscation') && me.magicCooldown <= 0 && (hasCE ? (me.energy >= 24 || me.hasStatus('jackpot')) : me.stamina >= 35);
      const techs = me.charDef.techniques || {};

      // Character-specific tactical priorities
      if (style === 'kashimo') {
        const ch = foe.getStatus('electricCharge');
        if (canCast && ch && ch.stacks >= 5 && dist <= 1800 && Math.random() < 0.75) {
          this.intent = 'techNeutral';
          this.decisionTimer = 14;
          return;
        }
        if (canCast && !me.transformationUsed && me.energy >= 60 && (me.hp < me.maxHp * 0.45 || foe.hp < foe.maxHp * 0.35) && Math.random() < 0.08) {
          this.intent = 'techDown';
          this.decisionTimer = 16;
          return;
        }
      } else if (style === 'higuruma') {
        if (canCast && me.hasStatus('executionerSword') && dist < 130 && Math.random() < 0.65) {
          this.intent = 'techDown';
          this.decisionTimer = 16;
          return;
        }
      } else if (style === 'toji') {
        if (canCast && !me.ultimateUsed && me.stamina >= me.maxStamina * 0.8 && dist < 110 && Math.random() < 0.35) {
          this.intent = 'techDown';
          this.decisionTimer = 16;
          return;
        }
        if (canCast && foe.charDef.capabilities.reversa && dist < 140 && Math.random() < 0.35) {
          this.intent = 'techForward'; // Soul Split Katana vs healers
          this.decisionTimer = 14;
          return;
        }
      }

      // Style-specific range & technique choices
      if (dist > 220) {
        const r = Math.random();
        if (canCast && r < (style === 'summoner' || style === 'zoning' || style === 'choso' ? 0.38 : 0.24)) {
          if (style === 'zoning' && techs.reversa && me.energy >= 44 && Math.random() < 0.45) {
            this.intent = 'techReversa';
          } else if (style === 'summoner') {
            const sr = Math.random();
            this.intent = sr < 0.45 ? 'techNeutral' : (sr < 0.8 ? 'techForward' : 'techDown');
          } else if (style === 'choso') {
            const cr = Math.random();
            this.intent = cr < 0.4 ? 'techForward' : (cr < 0.75 ? 'techNeutral' : 'techDown');
          } else if (style === 'trickster' || style === 'toji' || style === 'kashimo') {
            this.intent = Math.random() < 0.5 ? 'techForward' : 'techBack';
          } else if (techs.forward && Math.random() < 0.4) {
            this.intent = 'techForward';
          } else {
            this.intent = 'techNeutral';
          }
          this.decisionTimer = 16;
          return;
        }
        this.intent = r < 0.76 ? 'approach' : (r < 0.9 ? 'jumpIn' : 'idle');
        this.decisionTimer = 16 + Math.floor(Math.random() * 14);
        return;
      }

      if (dist > 115) {
        const r = Math.random();
        if (style === 'summoner' && r < 0.28) {
          this.intent = canCast ? 'techBack' : 'retreat';
          this.decisionTimer = 14;
        } else if (canCast && style === 'brawler' && r < 0.32) {
          this.intent = Math.random() < 0.5 ? 'techNeutral' : 'techForward';
          this.decisionTimer = 12;
        } else if (r < 0.42) {
          this.intent = 'approach';
          this.decisionTimer = 12 + Math.floor(Math.random() * 10);
        } else if (r < 0.65) {
          this.intent = 'attackDoubleKick';
          this.decisionTimer = 10;
        } else if (r < 0.82) {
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
      } else if (canCast && style === 'brawler' && r < 0.35) {
        this.intent = Math.random() < 0.6 ? 'techNeutral' : 'techForward';
        this.decisionTimer = 10;
      } else if (r < 0.42) {
        this.intent = 'attackPunch';
        this.decisionTimer = 8;
      } else if (r < 0.6) {
        this.intent = 'attackSweep';
        this.decisionTimer = 10;
      } else if (r < 0.76) {
        this.intent = 'attackDoubleKick';
        this.decisionTimer = 12;
      } else if (r < 0.88) {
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
