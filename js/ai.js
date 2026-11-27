window.StickFight = window.StickFight || {};

(function (SF) {
  class AIController {
    constructor() {
      this.decisionTimer = 0;
      this.intent = 'idle';
      this.reactionDelay = 0;
    }

    reset() {
      this.decisionTimer = 10;
      this.intent = 'idle';
      this.reactionDelay = 0;
    }

    getInput(me, foe, mode) {
      const out = {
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

      if (mode === 'training') {
        return out;
      }

      // Escape Gogo's Red Orb wall crush using Simple Domain or Dash!
      if (me.pinnedByRed) {
        if (!me.techniqueBurnout && me.energy >= 22 && Math.random() < 0.15) {
          out.domainShield = true;
        } else if (me.stamina >= 34 && Math.random() < 0.12) {
          out.dash = true;
        }
        return out;
      }

      // Smart survival: pull Reserve Energy if main energy gets dangerously low!
      if (me.energy <= 16 && me.reserveEnergy > 0) {
        out.useReserve = true;
      }

      // Use Reverse Cursed Technique (Cura) if burnt out or low HP with safe energy
      if (me.grounded && me.canAct() && me.healCooldown <= 0 && me.energy >= 36) {
        if (me.techniqueBurnout || (me.hp < 45 && Math.random() < 0.04)) {
          out.heal = true;
          return out;
        }
      }

      const dx = foe.x - me.x;
      const dist = Math.abs(dx);
      const fwdKey = dx >= 0 ? 'right' : 'left';
      const backKey = dx >= 0 ? 'left' : 'right';

      // Use 1-shot Ultimate (Corte do Mundo) when foe is low/mid HP and energy is ready!
      if (!me.ultimateUsed && !me.techniqueBurnout && me.canAct() && me.energy >= 65 && foe.hp <= 55 && Math.random() < 0.02) {
        out.ultimate = true;
        return out;
      }

      // Trigger Domain Expansion when energy >= 85, not burnt out, and haven't exceeded 2 safe domains!
      if (!me.techniqueBurnout && me.domainsUsed < 2 && me.energy >= 85 && me.grounded && me.canAct() && Math.random() < 0.03) {
        out.domainExpand = true;
        return out;
      }

      // Reactive blocking (or Simple Domain Shield if foe is casting / close heavy)
      if (foe.state === 'ATTACK' && dist < 145 && me.canAct()) {
        if (this.reactionDelay <= 0) {
          if (Math.random() < 0.6) {
            if (foe.currentMove && foe.currentMove.isMagic && me.energy >= 24 && Math.random() < 0.55) {
              this.intent = 'domainShield';
              this.decisionTimer = 18;
            } else {
              const isLow = foe.currentMove && foe.currentMove.hitLevel === 'low';
              this.intent = isLow ? 'crouchBlock' : 'block';
              this.decisionTimer = 14;
            }
          }
          this.reactionDelay = 12;
        }
      }
      if (this.reactionDelay > 0) this.reactionDelay--;

      // Combo follow-ups on hit!
      if (me.state === 'ATTACK' && me.moveHasHit && me.currentMove) {
        if (me.moveName === 'jab' && Math.random() < 0.72) {
          out.punch = true;
          return out;
        }
        if (me.moveName === 'straight' && Math.random() < 0.68) {
          const r = Math.random();
          if (r < 0.4) out.punch = true;       // Cruzado
          else if (r < 0.75) out.kick = true;  // Chute Duplo
          else out.special = true;             // Gancho
          return out;
        }
        if (me.moveName === 'frontKick' && Math.random() < 0.62) {
          out.kick = true; // Chute Duplo
          return out;
        }
        if (me.moveName === 'sweep' && Math.random() < 0.45) {
          out.down = true;
          out.kick = true; // Rasteira Dupla
          return out;
        }
      }

      this.decisionTimer--;
      if (this.decisionTimer <= 0) {
        this.pickIntent(me, foe, dist);
      }

      switch (this.intent) {
        case 'approach':
          out[fwdKey] = true;
          if (dist > 260 && me.stamina > 55 && Math.random() < 0.06) {
            out.dash = true;
          }
          break;

        case 'retreat':
          out[backKey] = true;
          if (dist < 110 && me.stamina > 60 && Math.random() < 0.04) {
            out.dash = true;
          }
          break;

        case 'block':
          out[backKey] = true;
          break;

        case 'crouchBlock':
          out[backKey] = true;
          out.down = true;
          break;

        case 'domainShield':
          if (me.energy > 14) out.domainShield = true;
          else this.intent = 'idle';
          break;

        case 'castMagic':
          out.magic = true;
          this.intent = 'idle';
          this.decisionTimer = 24;
          break;

        case 'castMagic2':
          out.magic2 = true;
          this.intent = 'idle';
          this.decisionTimer = 42;
          break;

        case 'attackPunch':
          out.punch = true;
          this.intent = 'idle';
          this.decisionTimer = 11;
          break;

        case 'attackStraight':
          out[fwdKey] = true;
          out.special = true;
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

        case 'attackDoubleSweep':
          out.down = true;
          out.special = true;
          this.intent = 'idle';
          this.decisionTimer = 22;
          break;

        case 'attackUpper':
          out.special = true;
          this.intent = 'idle';
          this.decisionTimer = 20;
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
            if (r < 0.45) out.kick = true;       // Voadora
            else if (r < 0.78) out.special = true; // Voadora Mergulho
            else out.punch = true;               // Joelhada
            this.intent = 'idle';
          }
          break;

        default:
          break;
      }

      return out;
    }

    pickIntent(me, foe, dist) {
      // Anti-air Uppercut if foe jumps close
      if (!foe.grounded && dist < 130 && me.grounded && Math.random() < 0.55) {
        this.intent = 'attackUpper';
        this.decisionTimer = 14;
        return;
      }

      if (dist > 220) {
        const r = Math.random();
        if (!me.techniqueBurnout && me.magicCooldown <= 0 && me.energy >= 42 && r < 0.28) {
          this.intent = Math.random() < 0.45 ? 'castMagic2' : 'castMagic';
          this.decisionTimer = 16;
        } else if (r < 0.68) {
          this.intent = 'approach';
          this.decisionTimer = 18 + Math.floor(Math.random() * 18);
        } else if (r < 0.90) {
          this.intent = 'jumpIn';
          this.decisionTimer = 14;
        } else {
          this.intent = 'idle';
          this.decisionTimer = 14;
        }
      } else if (dist > 115) {
        const r = Math.random();
        if (r < 0.34) {
          this.intent = 'approach';
          this.decisionTimer = 12 + Math.floor(Math.random() * 12);
        } else if (r < 0.52) {
          this.intent = 'attackDoubleKick';
          this.decisionTimer = 10;
        } else if (r < 0.66) {
          this.intent = 'attackStraight';
          this.decisionTimer = 10;
        } else if (r < 0.78) {
          this.intent = 'attackDoubleSweep';
          this.decisionTimer = 10;
        } else if (r < 0.90) {
          this.intent = 'jumpIn';
          this.decisionTimer = 12;
        } else {
          this.intent = 'retreat';
          this.decisionTimer = 14;
        }
      } else {
        const r = Math.random();
        if (r < 0.36) {
          this.intent = 'attackPunch';
          this.decisionTimer = 8;
        } else if (r < 0.52) {
          this.intent = 'attackSweep';
          this.decisionTimer = 10;
        } else if (r < 0.68) {
          this.intent = 'attackDoubleKick';
          this.decisionTimer = 12;
        } else if (r < 0.80) {
          this.intent = 'attackUpper';
          this.decisionTimer = 12;
        } else if (r < 0.90) {
          this.intent = 'block';
          this.decisionTimer = 14;
        } else {
          this.intent = 'retreat';
          this.decisionTimer = 14;
        }
      }
    }
  }

  SF.AIController = AIController;
})(window.StickFight);
