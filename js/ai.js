window.StickFight = window.StickFight || {};

(function (SF) {
  class AIController {
    constructor() {
      this.decisionTimer = 0;
      this.intent = 'idle'; // idle | approach | retreat | block | crouchBlock | attack
      this.comboStep = 0;
      this.reactionDelay = 0;
    }

    reset() {
      this.decisionTimer = 10;
      this.intent = 'idle';
      this.comboStep = 0;
      this.reactionDelay = 0;
    }

    getInput(me, foe, mode) {
      const out = {
        left: false,
        right: false,
        up: false,
        down: false,
        light: false,
        heavy: false,
        dash: false,
      };

      if (mode === 'training') {
        // Training dummy: stands neutral (auto-recovers)
        return out;
      }

      const dx = foe.x - me.x;
      const dist = Math.abs(dx);
      const fwdKey = dx >= 0 ? 'right' : 'left';
      const backKey = dx >= 0 ? 'left' : 'right';

      // Reactive blocking if opponent is attacking within range
      if (foe.state === 'ATTACK' && dist < 135 && me.canAct()) {
        if (this.reactionDelay <= 0) {
          if (Math.random() < 0.62) {
            const isLow = foe.currentMove && foe.currentMove.hitLevel === 'low';
            this.intent = isLow ? 'crouchBlock' : 'block';
            this.decisionTimer = 14;
          }
          this.reactionDelay = 12;
        }
      }
      if (this.reactionDelay > 0) this.reactionDelay--;

      // Combo follow-up if we just landed a hit!
      if (me.state === 'ATTACK' && me.moveHasHit && me.currentMove) {
        if (me.moveName === 'jab' && Math.random() < 0.7) {
          out.light = true;
          return out;
        }
        if (me.moveName === 'cross' && Math.random() < 0.65) {
          if (Math.random() < 0.5) out.light = true;
          else {
            out.heavy = true;
            if (Math.random() < 0.35) out.up = true;
          }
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

        case 'attackLight':
          out.light = true;
          this.intent = 'idle';
          this.decisionTimer = 12;
          break;

        case 'attackHeavy':
          out.heavy = true;
          this.intent = 'idle';
          this.decisionTimer = 18;
          break;

        case 'attackSweep':
          out.down = true;
          out.heavy = true;
          this.intent = 'idle';
          this.decisionTimer = 20;
          break;

        case 'attackUpper':
          out.up = true;
          out.heavy = true;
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
          if (!me.grounded && me.vy > -2 && dist < 130) {
            out.heavy = Math.random() < 0.5;
            out.light = !out.heavy;
            this.intent = 'idle';
          }
          break;

        default:
          break;
      }

      return out;
    }

    pickIntent(me, foe, dist) {
      // Anti-air if foe jumps close
      if (!foe.grounded && dist < 130 && me.grounded && Math.random() < 0.55) {
        this.intent = 'attackUpper';
        this.decisionTimer = 14;
        return;
      }

      if (dist > 220) {
        const r = Math.random();
        if (r < 0.72) {
          this.intent = 'approach';
          this.decisionTimer = 18 + Math.floor(Math.random() * 18);
        } else if (r < 0.88) {
          this.intent = 'jumpIn';
          this.decisionTimer = 14;
        } else {
          this.intent = 'idle';
          this.decisionTimer = 14;
        }
      } else if (dist > 115) {
        const r = Math.random();
        if (r < 0.42) {
          this.intent = 'approach';
          this.decisionTimer = 12 + Math.floor(Math.random() * 12);
        } else if (r < 0.62) {
          this.intent = 'attackHeavy';
          this.decisionTimer = 10;
        } else if (r < 0.76) {
          this.intent = 'attackSweep';
          this.decisionTimer = 10;
        } else if (r < 0.88) {
          this.intent = 'retreat';
          this.decisionTimer = 14;
        } else {
          this.intent = 'jumpIn';
          this.decisionTimer = 12;
        }
      } else {
        // Close range footsies
        const r = Math.random();
        if (r < 0.42) {
          this.intent = 'attackLight';
          this.decisionTimer = 8;
        } else if (r < 0.58) {
          this.intent = 'attackSweep';
          this.decisionTimer = 10;
        } else if (r < 0.72) {
          this.intent = 'attackHeavy';
          this.decisionTimer = 12;
        } else if (r < 0.86) {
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
