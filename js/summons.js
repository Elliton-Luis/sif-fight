window.StickFight = window.StickFight || {};

(function (SF) {
  function boxesOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  /**
   * Reusable Summon entity system (Megumi's Ten Shadows Shikigami).
   * Separate from conventional projectiles so summons have HP, hurtboxes,
   * independent movement, and clean removal rules.
   */
  class SummonManager {
    constructor() {
      this.list = [];
    }

    clear() {
      this.list.length = 0;
    }

    countByOwner(owner) {
      let c = 0;
      for (const s of this.list) {
        if (s.owner === owner && s.alive) c++;
      }
      return c;
    }

    spawn(owner, type, groundY, maxSummons = 2) {
      // Enforce max active summons per owner (removes oldest if at cap for rabbits, or blocks)
      if (type !== 'rabbits' && this.countByOwner(owner) >= maxSummons) {
        return false;
      }

      if (type === 'dog') {
        this.list.push({
          owner,
          type: 'dog',
          facing: owner.facing,
          x: owner.x + owner.facing * 42,
          y: groundY,
          vx: owner.facing * 7.8,
          vy: 0,
          w: 48,
          h: 34,
          hp: 10,
          maxHp: 10,
          damage: 9,
          hitstun: 16,
          blockstun: 10,
          hitstop: 5,
          knockbackX: 6.5,
          knockbackY: -2.5,
          hitLevel: 'mid',
          life: 0,
          maxLife: 180, // 3 seconds
          hasHit: false,
          alive: true,
        });
        return true;
      }

      if (type === 'nue') {
        this.list.push({
          owner,
          type: 'nue',
          facing: owner.facing,
          x: owner.x + owner.facing * 24,
          y: owner.y - 165,
          vx: owner.facing * 8.6,
          vy: 3.4,
          w: 54,
          h: 36,
          hp: 12,
          maxHp: 12,
          damage: 12,
          hitstun: 22, // Short electric stun
          blockstun: 12,
          hitstop: 6,
          knockbackX: 7.5,
          knockbackY: -3.5,
          hitLevel: 'overhead',
          life: 0,
          maxLife: 130,
          hasHit: false,
          alive: true,
        });
        return true;
      }

      if (type === 'toad') {
        this.list.push({
          owner,
          type: 'toad',
          facing: owner.facing,
          x: owner.x + owner.facing * 52,
          y: groundY,
          vx: 0,
          vy: 0,
          w: 44,
          h: 32,
          hp: 8,
          maxHp: 8,
          damage: 3,
          restrictFrames: 18, // Max 18f restriction (anti-infinite cooldown on victim)
          tongueReach: 165,
          life: 0,
          maxLife: 95,
          hasHit: false,
          alive: true,
        });
        return true;
      }

      if (type === 'rabbits') {
        // Brief spatial/visual distraction (does NOT hide arena or grant invulnerability)
        for (let i = 0; i < 6; i++) {
          this.list.push({
            owner,
            type: 'rabbit',
            facing: owner.facing,
            x: owner.x + (Math.random() - 0.5) * 64,
            y: groundY,
            vx: owner.facing * (2.5 + Math.random() * 4.5) + (Math.random() - 0.5) * 3,
            vy: -4 - Math.random() * 4,
            w: 18,
            h: 16,
            hp: 1,
            maxHp: 1,
            damage: 0,
            life: 0,
            maxLife: 55 + Math.floor(Math.random() * 20),
            hasHit: true, // Non-damaging distraction
            alive: true,
          });
        }
        return true;
      }

      return false;
    }

    update(p1, p2, fx, projectiles, groundY, stageLeft, stageRight) {
      const results = { hitstop: 0, shake: 0 };

      for (let i = this.list.length - 1; i >= 0; i--) {
        const s = this.list[i];
        s.life++;
        const target = s.owner === p1 ? p2 : p1;

        if (s.type === 'dog') {
          // Ground hound pursues opponent
          if (!s.hasHit && target.state !== 'KO') {
            const dir = target.x >= s.x ? 1 : -1;
            s.facing = dir;
            s.vx += dir * 0.45;
            s.vx = Math.max(-8.5, Math.min(8.5, s.vx));
          }
          s.x += s.vx;
          s.y = groundY;
        } else if (s.type === 'nue') {
          // Aerial swoop toward opponent
          if (!s.hasHit && target.state !== 'KO') {
            const dx = target.x - s.x;
            const dy = (target.y - 72) - s.y;
            const dist = Math.hypot(dx, dy) || 1;
            s.vx += (dx / dist) * 0.55;
            s.vy += (dy / dist) * 0.55;
            const spd = Math.hypot(s.vx, s.vy) || 1;
            if (spd > 9.5) {
              s.vx = (s.vx / spd) * 9.5;
              s.vy = (s.vy / spd) * 9.5;
            }
            s.facing = s.vx >= 0 ? 1 : -1;
          }
          s.x += s.vx;
          s.y = Math.min(groundY - 22, s.y + s.vy);
        } else if (s.type === 'toad') {
          s.y = groundY;
          s.facing = target.x >= s.x ? 1 : -1;
          // Tongue strike at frame 16..34
          if (!s.hasHit && s.life >= 16 && s.life <= 34 && target.state !== 'KO') {
            const tx = s.facing === 1 ? s.x : s.x - s.tongueReach;
            const tongueBox = { x: tx, y: s.y - 46, w: s.tongueReach, h: 38 };
            if (boxesOverlap(tongueBox, target.getHurtbox())) {
              s.hasHit = true;
              if (target.captureImmunity <= 0) {
                const res = target.receiveHit({
                  damage: s.damage,
                  hitstun: s.restrictFrames,
                  blockstun: 8,
                  hitstop: 4,
                  knockbackX: -s.facing * 5.5, // Pulls slightly toward Megumi/Toad!
                  knockbackY: 0,
                  heavy: false,
                  hitLevel: 'mid',
                  isSummon: true,
                }, s.owner, fx, false);
                if (res && !res.blocked) {
                  target.captureImmunity = 95; // Prevents infinite toad capture loops!
                  fx.spawnText(target.x, target.y - 134, 'PRESO!', '#10b981');
                }
                if (res) {
                  results.hitstop = Math.max(results.hitstop, res.hitstop);
                  results.shake = Math.max(results.shake, res.shake);
                }
              }
            }
          }
        } else if (s.type === 'rabbit') {
          s.vy += 0.45;
          s.x += s.vx;
          s.y += s.vy;
          if (s.y >= groundY) {
            s.y = groundY;
            s.vy = -4.5 - Math.random() * 2.5;
          }
        }

        const hurtbox = { x: s.x - s.w * 0.5, y: s.y - s.h, w: s.w, h: s.h };

        // Can be destroyed by enemy melee attacks!
        const enemyHit = target.getActiveHit();
        if (enemyHit && boxesOverlap(hurtbox, enemyHit.box)) {
          s.hp -= enemyHit.hitData.damage || 6;
          fx.spawnHitSpark(s.x, s.y - s.h * 0.5, target.facing, false);
          if (s.hp <= 0) {
            s.alive = false;
            fx.spawnMagicExplosion(s.x, s.y - s.h * 0.5, '#10b981', '#09090b');
            SF.Sound.shieldBreak();
          }
        }

        // Can be destroyed by enemy projectiles!
        if (s.alive && projectiles) {
          for (const pr of projectiles.list) {
            if (!pr.alive || pr.owner === s.owner) continue;
            const prBox = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
            if (boxesOverlap(hurtbox, prBox)) {
              s.hp -= pr.damage || 8;
              if (!pr.isUltimate) pr.alive = false;
              fx.spawnMagicExplosion(s.x, s.y - s.h * 0.5, '#10b981', '#ffffff');
              if (s.hp <= 0) s.alive = false;
              break;
            }
          }
        }

        // Summon offensive hit against opponent (Dog & Nue)
        if (s.alive && !s.hasHit && (s.type === 'dog' || s.type === 'nue') && target.state !== 'KO') {
          if (boxesOverlap(hurtbox, target.getHurtbox())) {
            s.hasHit = true;
            const res = target.receiveHit({
              damage: s.damage,
              hitstun: s.hitstun,
              blockstun: s.blockstun,
              hitstop: s.hitstop,
              knockbackX: s.knockbackX,
              knockbackY: s.knockbackY,
              heavy: s.type === 'nue',
              hitLevel: s.hitLevel,
              isSummon: true,
            }, s.owner, fx, false);
            if (res) {
              results.hitstop = Math.max(results.hitstop, res.hitstop);
              results.shake = Math.max(results.shake, res.shake);
            }
            if (s.type === 'nue') {
              fx.spawnMagicExplosion(s.x, s.y - 16, '#facc15', '#ffffff');
            }
            s.alive = false;
          }
        }

        if (!s.alive || s.life >= s.maxLife || s.x < stageLeft - 80 || s.x > stageRight + 80) {
          this.list.splice(i, 1);
        }
      }

      return results;
    }

    draw(ctx, showDebug = false) {
      for (const s of this.list) {
        ctx.save();
        if (s.type === 'dog') this.drawDog(ctx, s);
        else if (s.type === 'nue') this.drawNue(ctx, s);
        else if (s.type === 'toad') this.drawToad(ctx, s);
        else if (s.type === 'rabbit') this.drawRabbit(ctx, s);

        if (showDebug) {
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.9)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(s.x - s.w * 0.5, s.y - s.h, s.w, s.h);
        }
        ctx.restore();
      }
    }

    drawDog(ctx, s) {
      const f = s.facing;
      const run = Math.sin(s.life * 0.45) * 10;
      ctx.strokeStyle = '#09090b';
      ctx.fillStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';

      // Body
      ctx.beginPath();
      ctx.moveTo(s.x - 18 * f, s.y - 18);
      ctx.lineTo(s.x + 16 * f, s.y - 20);
      ctx.stroke();

      // Legs
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x - 14 * f, s.y - 18);
      ctx.lineTo(s.x - (18 + run) * f, s.y - 2);
      ctx.moveTo(s.x + 12 * f, s.y - 18);
      ctx.lineTo(s.x + (16 + run) * f, s.y - 2);
      ctx.stroke();

      // Wolf head + glowing emerald eye
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(s.x + 20 * f, s.y - 25, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(s.x + 23 * f, s.y - 26, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    drawNue(ctx, s) {
      const f = s.facing;
      const flap = Math.sin(s.life * 0.5) * 16;
      ctx.strokeStyle = '#facc15';
      ctx.fillStyle = '#1e1b4b';
      ctx.lineWidth = 3;

      // Wings
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 16);
      ctx.lineTo(s.x - 28 * f, s.y - 24 - flap);
      ctx.lineTo(s.x - 10 * f, s.y - 10);
      ctx.lineTo(s.x + 22 * f, s.y - 22 + flap * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // White skull mask
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(s.x + 12 * f, s.y - 16, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    drawToad(ctx, s) {
      const f = s.facing;
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - 14, 20, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tongue extending during active window
      if (s.life >= 14 && s.life <= 34) {
        const ext = s.life <= 24 ? (s.life - 14) / 10 : (34 - s.life) / 10;
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x + 12 * f, s.y - 16);
        ctx.lineTo(s.x + (12 + s.tongueReach * ext) * f, s.y - 24);
        ctx.stroke();
      }
    }

    drawRabbit(ctx, s) {
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - 7, 8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Ears
      ctx.beginPath();
      ctx.moveTo(s.x - 2, s.y - 12);
      ctx.lineTo(s.x - 4, s.y - 21);
      ctx.moveTo(s.x + 2, s.y - 12);
      ctx.lineTo(s.x + 4, s.y - 21);
      ctx.stroke();
    }
  }

  SF.SummonManager = SummonManager;
})(window.StickFight);
