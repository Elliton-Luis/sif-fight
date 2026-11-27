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

  class Fighter {
    constructor(config) {
      this.id = config.id;
      this.name = config.name;
      this.color = config.color;
      this.accent = config.accent;
      this.spawnX = config.x;
      this.groundY = config.groundY;
      this.stageLeft = config.stageLeft;
      this.stageRight = config.stageRight;

      this.maxHp = 100;
      this.maxStamina = 100;
      this.roundsWon = 0;

      // Headband ribbon points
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
      this.state = 'IDLE';
      this.stateFrame = 0;

      // Combat
      this.currentMove = null;
      this.moveName = null;
      this.moveHasHit = false;
      this.moveWasBlocked = false;
      this.hitstunFrames = 0;
      this.blockstunFrames = 0;
      this.knockdownFrames = 0;
      this.invulnFrames = 0;
      this.comboTaken = 0;
      this.comboDone = 0;
      this.comboTimer = 0;

      // Dash direction (+1 forward, -1 backward)
      this.dashDir = 1;
      this.walkCycle = 0;
      this.idleTime = 0;

      // Input state & edge detection + buffer
      this.input = {
        left: false,
        right: false,
        up: false,
        down: false,
        light: false,
        heavy: false,
        dash: false,
      };
      this.prevInput = Object.assign({}, this.input);
      this.buffer = {
        light: 0,
        heavy: 0,
        dash: 0,
        jump: 0,
      };

      // Pose interpolation state
      this.pose = SF.Poses.clonePose(SF.Poses.LIBRARY.idle);
      this.joints = SF.Poses.computeJoints(this.pose, this.x, this.y, this.facing);
      this.prevTrailPos = null;

      // Init headband ribbon
      this.ribbon = [];
      for (let i = 0; i < 5; i++) {
        this.ribbon.push({ x: this.joints.head.x - i * 6 * this.facing, y: this.joints.head.y - 2 });
      }
    }

    setInput(nextInput) {
      this.prevInput = Object.assign({}, this.input);
      Object.assign(this.input, nextInput);

      // Edge-triggered input buffering
      if (this.input.light && !this.prevInput.light) this.buffer.light = BUFFER_WINDOW;
      if (this.input.heavy && !this.prevInput.heavy) this.buffer.heavy = BUFFER_WINDOW;
      if (this.input.dash && !this.prevInput.dash) this.buffer.dash = BUFFER_WINDOW;
      if (this.input.up && !this.prevInput.up) this.buffer.jump = BUFFER_WINDOW;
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
      return this.grounded && (this.state === 'IDLE' || this.state === 'WALK' || this.state === 'CROUCH');
    }

    isBlocking(hitLevel) {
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

    startMove(moveKey, fx) {
      const move = SF.MOVES[moveKey];
      if (!move) return false;

      this.state = 'ATTACK';
      this.stateFrame = 0;
      this.currentMove = move;
      this.moveName = moveKey;
      this.moveHasHit = false;
      this.moveWasBlocked = false;
      this.prevTrailPos = null;

      if (move.selfJumpY) {
        this.vy = move.selfJumpY;
        this.grounded = false;
        fx.spawnDust(this.x, this.groundY, this.facing, 6);
      }
      if (move.selfLungeX) {
        this.vx = this.facing * move.selfLungeX;
      }

      SF.Sound.whiff(move.heavy);
      return true;
    }

    startDash(fx) {
      if (this.stamina < DASH_COST) return false;
      this.stamina -= DASH_COST;

      this.dashDir = this.isHoldingBack() ? -1 : 1;
      this.state = 'DASH';
      this.stateFrame = 0;
      this.vx = this.facing * this.dashDir * (this.dashDir === 1 ? DASH_FWD_SPEED : DASH_BACK_SPEED);
      // Brief backstep invulnerability on startup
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

    update(opponent, fx, allowControl) {
      // Tick input buffers
      for (const k in this.buffer) {
        if (this.buffer[k] > 0) this.buffer[k]--;
      }

      if (this.invulnFrames > 0) this.invulnFrames--;
      if (this.comboTimer > 0) {
        this.comboTimer--;
        if (this.comboTimer === 0) this.comboDone = 0;
      }

      // Passive stamina regen when not dashing
      if (this.state !== 'DASH' && this.stamina < this.maxStamina) {
        this.stamina = Math.min(this.maxStamina, this.stamina + 0.45);
      }

      this.stateFrame++;
      this.idleTime++;

      // Auto-face opponent in neutral states
      if (opponent && this.canAutoFace()) {
        if (opponent.x > this.x + 4) this.facing = 1;
        else if (opponent.x < this.x - 4) this.facing = -1;
      }

      // State Machine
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
            this.invulnFrames = 14; // Wake-up invulnerability
            this.comboTaken = 0;
          }
          break;

        case 'HITSTUN':
          this.hitstunFrames--;
          if (this.grounded) this.vx *= 0.84;
          if (this.hitstunFrames <= 0 && this.grounded) {
            this.state = 'IDLE';
            this.stateFrame = 0;
            this.comboTaken = 0;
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
          // Allow dash-cancel into attack after frame 5 when dashing forward
          if (allowControl && this.dashDir === 1 && this.stateFrame >= 5) {
            this.tryBufferedAttack(fx);
          }
          break;

        case 'ATTACK':
          this.updateAttack(fx, allowControl);
          break;

        default:
          // Neutral states: IDLE, WALK, CROUCH, JUMP
          if (allowControl) {
            this.updateNeutral(fx);
          } else {
            this.vx *= 0.78;
            if (this.grounded) this.state = 'IDLE';
          }
          break;
      }

      // Physics integration
      if (!this.grounded) {
        this.vy += GRAVITY;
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
            // Landing cancels air attack cleanly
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

      // Update pose & world joints
      this.updatePose(fx);
    }

    updateNeutral(fx) {
      // Check buffered actions in priority order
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
        // Air movement drift
        if (this.input.right) this.vx = Math.min(MAX_AIR_SPEED, this.vx + AIR_DRIFT_ACCEL);
        else if (this.input.left) this.vx = Math.max(-MAX_AIR_SPEED, this.vx - AIR_DRIFT_ACCEL);
        else this.vx *= 0.98;
      }
    }

    tryBufferedAttack(fx) {
      if (this.grounded) {
        if (this.buffer.heavy > 0) {
          this.buffer.heavy = 0;
          if (this.input.up) return this.startMove('uppercut', fx);
          if (this.input.down) return this.startMove('sweep', fx);
          return this.startMove('heavyKick', fx);
        }
        if (this.buffer.light > 0) {
          this.buffer.light = 0;
          if (this.input.down) return this.startMove('crouchJab', fx);
          return this.startMove('jab', fx);
        }
      } else {
        if (this.buffer.heavy > 0) {
          this.buffer.heavy = 0;
          return this.startMove('airHeavy', fx);
        }
        if (this.buffer.light > 0) {
          this.buffer.light = 0;
          return this.startMove('airLight', fx);
        }
      }
      return false;
    }

    updateAttack(fx, allowControl) {
      const m = this.currentMove;
      if (!m) {
        this.state = this.grounded ? 'IDLE' : 'JUMP';
        return;
      }

      if (this.grounded) {
        this.vx *= 0.78;
      }

      // Check combo / hit-cancel windows
      const pastStartup = this.stateFrame >= m.startup;
      if (allowControl && pastStartup && (this.moveHasHit || this.moveWasBlocked)) {
        if (this.buffer.heavy > 0) {
          let desired = this.input.up ? 'uppercut' : (this.input.down ? 'sweep' : 'heavyKick');
          if (!this.grounded) desired = 'airHeavy';
          if (m.cancelOnHit.includes(desired)) {
            this.buffer.heavy = 0;
            this.startMove(desired, fx);
            return;
          }
        }
        if (this.buffer.light > 0 && m.nextCombo && m.cancelOnHit.includes(m.nextCombo)) {
          this.buffer.light = 0;
          this.startMove(m.nextCombo, fx);
          return;
        }
      }

      const totalFrames = m.startup + m.active + m.recovery;
      if (this.stateFrame >= totalFrames) {
        this.currentMove = null;
        this.moveName = null;
        this.state = this.grounded ? (this.input.down ? 'CROUCH' : 'IDLE') : 'JUMP';
        this.stateFrame = 0;
      }
    }

    getActiveHitbox() {
      if (this.state !== 'ATTACK' || !this.currentMove || this.moveHasHit || this.moveWasBlocked) {
        return null;
      }
      const m = this.currentMove;
      if (this.stateFrame >= m.startup && this.stateFrame < m.startup + m.active) {
        const hb = m.hitbox;
        const x = this.facing === 1 ? this.x + hb.x : this.x - hb.x - hb.w;
        return {
          x,
          y: this.y + hb.y,
          w: hb.w,
          h: hb.h,
        };
      }
      return null;
    }

    getHurtbox() {
      if (this.state === 'KO' || this.state === 'KNOCKDOWN') {
        return { x: this.x - 42, y: this.y - 26, w: 84, h: 26 };
      }
      if (this.state === 'CROUCH' || this.state === 'CROUCH_BLOCK' || (this.moveName === 'crouchJab' || this.moveName === 'sweep')) {
        return { x: this.x - 24, y: this.y - 82, w: 48, h: 82 };
      }
      return { x: this.x - 23, y: this.y - 122, w: 46, h: 122 };
    }

    getPushbox() {
      const h = this.state === 'CROUCH' ? 76 : 112;
      return { x: this.x - 19, y: this.y - h, w: 38, h };
    }

    receiveHit(move, attacker, fx) {
      if (this.invulnFrames > 0 || this.state === 'KO') return null;

      const blocked = this.isBlocking(move.hitLevel);
      const hitX = (this.x + attacker.x) * 0.5;
      const hitY = this.y + (move.hitLevel === 'low' ? -28 : -84);

      if (blocked) {
        const chip = Math.max(1, Math.round(move.damage * 0.15));
        // Chip damage never KOs
        this.hp = Math.max(1, this.hp - chip);
        this.state = this.input.down ? 'CROUCH_BLOCK' : 'BLOCK';
        this.stateFrame = 0;
        this.blockstunFrames = move.blockstun;
        this.vx = attacker.facing * (move.knockbackX * 0.65);

        SF.Sound.block();
        fx.spawnBlockSpark(hitX, hitY, attacker.facing);
        fx.spawnText(this.x, this.y - 134, 'GUARD', '#38bdf8');
        return { blocked: true, hitstop: Math.max(3, move.hitstop - 2), shake: 3 };
      }

      // Clean hit!
      const isCounter = this.state === 'ATTACK' && this.currentMove && this.stateFrame < this.currentMove.startup;
      const dmg = isCounter ? Math.round(move.damage * 1.2) : move.damage;

      this.hp = Math.max(0, this.hp - dmg);
      this.currentMove = null;
      this.moveName = null;
      this.comboTaken++;
      attacker.comboDone++;
      attacker.comboTimer = 55;

      // Damage scaling / knockback
      this.vx = attacker.facing * move.knockbackX;
      if (move.knockbackY < 0) {
        this.vy = move.knockbackY;
        this.grounded = false;
      }

      if (this.hp <= 0) {
        this.state = 'KO';
        this.stateFrame = 0;
        this.vx = attacker.facing * Math.max(9, move.knockbackX);
        this.vy = Math.min(-7.5, move.knockbackY || -7.5);
        this.grounded = false;
        SF.Sound.ko();
      } else if (move.knockdown) {
        this.state = 'KNOCKDOWN';
        this.stateFrame = 0;
        this.knockdownFrames = 34;
        SF.Sound.hit(true);
      } else {
        this.state = 'HITSTUN';
        this.stateFrame = 0;
        this.hitstunFrames = move.hitstun + (isCounter ? 4 : 0);
        SF.Sound.hit(move.heavy);
      }

      fx.spawnHitSpark(hitX, hitY, attacker.facing, move.heavy || this.hp <= 0);
      if (isCounter) {
        fx.spawnText(this.x, this.y - 138, 'COUNTER!', '#fb923c');
      }

      return {
        blocked: false,
        hitstop: this.hp <= 0 ? 18 : move.hitstop + (isCounter ? 3 : 0),
        shake: this.hp <= 0 ? 14 : (move.heavy ? 9 : 4),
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
        if (this.stateFrame < m.startup) {
          return L[m.windupPose] || L.idle;
        }
        if (this.stateFrame < m.startup + m.active + 2) {
          return L[m.activePose] || L.idle;
        }
        return this.grounded ? (this.input.down ? L.crouch : L.idle) : L.jumpFall;
      }

      if (!this.grounded) {
        return this.vy < 1 ? L.jumpRise : L.jumpFall;
      }

      if (this.state === 'WALK') {
        const blend = (Math.sin(this.walkCycle) + 1) * 0.5;
        return SF.Poses.lerpPose(L.walkA, L.walkB, blend);
      }

      // Idle with subtle fighting bounce
      const idle = SF.Poses.clonePose(L.idle);
      const bob = Math.sin(this.idleTime * 0.14);
      idle.hipY += bob * 2.2;
      idle.fUpper += bob * 3.5;
      idle.bUpper -= bob * 2.5;
      return idle;
    }

    updatePose(fx) {
      const target = this.getTargetPose();
      // Fast snap on attack active frames, smooth interpolation otherwise
      let speed = 0.32;
      if (this.state === 'ATTACK' && this.currentMove) {
        const m = this.currentMove;
        if (this.stateFrame >= m.startup && this.stateFrame <= m.startup + m.active) {
          speed = 0.72;
        }
      } else if (this.state === 'HITSTUN' || this.state === 'DASH') {
        speed = 0.55;
      }

      this.pose = SF.Poses.lerpPose(this.pose, target, speed);
      this.joints = SF.Poses.computeJoints(this.pose, this.x, this.y, this.facing);

      // Motion trail on active attack limb
      if (this.state === 'ATTACK' && this.currentMove && this.currentMove.trailJoint) {
        const m = this.currentMove;
        if (this.stateFrame >= m.startup - 1 && this.stateFrame <= m.startup + m.active + 1) {
          const tip = this.joints[m.trailJoint];
          if (this.prevTrailPos) {
            fx.spawnTrail(this.prevTrailPos, tip, this.accent);
          }
          this.prevTrailPos = { x: tip.x, y: tip.y };
        } else {
          this.prevTrailPos = null;
        }
      } else {
        this.prevTrailPos = null;
      }

      // Headband ribbon physics
      const anchorX = this.joints.head.x - this.facing * 10;
      const anchorY = this.joints.head.y - 3;
      this.ribbon[0].x = anchorX;
      this.ribbon[0].y = anchorY;

      for (let i = 1; i < this.ribbon.length; i++) {
        const prev = this.ribbon[i - 1];
        const curr = this.ribbon[i];
        // Slight breeze behind the fighter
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
      // Ground shadow
      const airHeight = Math.max(0, this.groundY - this.y);
      const shadowScale = Math.max(0.35, 1 - airHeight / 260);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(this.x, this.groundY + 3, 32 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Blink slightly during wake-up invulnerability
      ctx.save();
      if (this.invulnFrames > 0 && Math.floor(this.invulnFrames / 2) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }
      SF.Poses.drawSkeleton(ctx, this.joints, this.color, 6.5, false, this.accent, this.ribbon);
      ctx.restore();

      if (showDebug) {
        this.drawDebugBoxes(ctx);
      }
    }

    drawDebugBoxes(ctx) {
      ctx.save();
      // Pushbox (yellow)
      const pb = this.getPushbox();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pb.x, pb.y, pb.w, pb.h);

      // Hurtbox (green)
      const hurt = this.getHurtbox();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.9)';
      ctx.fillRect(hurt.x, hurt.y, hurt.w, hurt.h);
      ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);

      // Active Hitbox (red)
      const hit = this.getActiveHitbox();
      if (hit) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.strokeStyle = 'rgba(239, 68, 68, 1)';
        ctx.lineWidth = 2;
        ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
        ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      }

      // Frame state label
      let label = `${this.state} f${this.stateFrame}`;
      if (this.currentMove) {
        const m = this.currentMove;
        const phase =
          this.stateFrame < m.startup ? 'START' :
          this.stateFrame < m.startup + m.active ? 'ACTV' : 'RECV';
        label = `${m.name} [${phase} ${this.stateFrame}/${m.startup + m.active + m.recovery}]`;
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
