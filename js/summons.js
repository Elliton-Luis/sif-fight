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

    hasActiveBull() {
      return this.list.some((s) => s.alive && s.type === 'bull');
    }

    spawn(owner, type, groundY, maxSummons = 2) {
      if (type === 'random') {
        const pool = ['dog', 'nue', 'bull'];
        type = pool[Math.floor(Math.random() * pool.length)];
      }

      // Enforce max active summons per owner
      if (type !== 'rabbits' && this.countByOwner(owner) >= maxSummons) {
        return false;
      }

      if (type === 'dog') {
        // Wolf spawns behind Megumi and leaps OVER his head to attack!
        this.list.push({
          owner,
          type: 'dog',
          facing: owner.facing,
          x: owner.x - owner.facing * 48,
          y: groundY,
          vx: owner.facing * 10.2,
          vy: -14.2,
          grounded: false,
          w: 64,
          h: 40,
          hp: 16,
          maxHp: 16,
          damage: 22,
          hitstun: 20,
          blockstun: 12,
          hitstop: 7,
          knockbackX: 9.0,
          knockbackY: -4.5,
          hitLevel: 'mid',
          life: 0,
          maxLife: 170,
          hasHit: false,
          alive: true,
        });
        return true;
      }

      if (type === 'nue') {
        // Red Owl flies overhead and drops a lightning bolt on the opponent's position!
        this.list.push({
          owner,
          type: 'nue',
          facing: owner.facing,
          x: owner.x - owner.facing * 30,
          y: groundY - 220,
          vx: owner.facing * 10.5,
          vy: 0,
          w: 72,
          h: 44,
          hp: 18,
          maxHp: 18,
          damage: 26,
          hitstun: 26,
          blockstun: 14,
          hitstop: 8,
          knockbackX: 8.5,
          knockbackY: -5.5,
          hitLevel: 'overhead',
          strikeX: null,
          lightningFired: false,
          life: 0,
          maxLife: 85,
          hasHit: false,
          alive: true,
        });
        return true;
      }

      if (type === 'bull') {
        // Piercing Ox warns 1 second (60 frames) before charging straight across the stage!
        this.list.push({
          owner,
          type: 'bull',
          facing: owner.facing,
          x: owner.x - owner.facing * 170,
          y: groundY,
          vx: owner.facing * 14.8,
          vy: 0,
          w: 88,
          h: 58,
          hp: 40,
          maxHp: 40,
          damage: 999,
          hitstun: 36,
          blockstun: 20,
          hitstop: 14,
          knockbackX: 16,
          knockbackY: -9,
          hitLevel: 'mid',
          warnFrames: 60,
          announced: false,
          hitTargets: new Set(),
          hitBarrierSet: new Set(),
          life: 0,
          maxLife: 170,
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

    update(p1, p2, fx, projectiles, groundY, stageLeft, stageRight, domains = null) {
      const results = { hitstop: 0, shake: 0 };

      for (let i = this.list.length - 1; i >= 0; i--) {
        const s = this.list[i];
        s.life++;
        const target = s.owner === p1 ? p2 : p1;

        if (s.type === 'dog') {
          // Wolf leaps in a high arc OVER Megumi's head, then chases/pounces!
          if (!s.grounded) {
            s.vy += 0.62;
            s.x += s.vx;
            s.y += s.vy;
            if (s.y >= groundY) {
              s.y = groundY;
              s.vy = 0;
              s.grounded = true;
              fx.spawnDust(s.x, groundY, 0, 5);
            }
          } else {
            if (!s.hasHit && target.state !== 'KO') {
              const dir = target.x >= s.x ? 1 : -1;
              s.facing = dir;
              s.vx += dir * 0.75;
              s.vx = Math.max(-11.0, Math.min(11.0, s.vx));
            }
            s.x += s.vx;
            s.y = groundY;
          }
        } else if (s.type === 'nue') {
          // Red Owl flies overhead toward opponent's X, locks onto where they are, and drops a lightning bolt!
          const aimX = s.strikeX !== null ? s.strikeX : target.x;
          const dx = aimX - s.x;
          if (s.life < 22) {
            s.vx = Math.max(-13, Math.min(13, dx * 0.14));
            s.facing = dx >= 0 ? 1 : -1;
            s.x += s.vx;
          } else if (s.life === 22) {
            // Lock lightning strike position where the opponent is!
            s.strikeX = target.x;
            s.vx *= 0.25;
          } else {
            s.x += s.vx * 0.4;
          }
          s.y = groundY - 220 + Math.sin(s.life * 0.35) * 6;

          if (s.life === 32 && !s.lightningFired && s.strikeX !== null) {
            s.lightningFired = true;
            SF.Sound.kokusen();
            fx.spawnMagicExplosion(s.strikeX, groundY - 12, '#facc15', '#ef4444');
            results.shake = Math.max(results.shake, 9);

            const boltBox = { x: s.strikeX - 38, y: s.y, w: 76, h: groundY - s.y + 10 };
            if (target.state !== 'KO' && boxesOverlap(boltBox, target.getHurtbox())) {
              s.hasHit = true;
              const res = target.receiveHit({
                damage: s.damage,
                hitstun: s.hitstun,
                blockstun: s.blockstun,
                hitstop: s.hitstop,
                knockbackX: s.knockbackX,
                knockbackY: s.knockbackY,
                heavy: true,
                hitLevel: 'overhead',
                isSummon: true,
              }, s.owner, fx, false);
              if (res) {
                results.hitstop = Math.max(results.hitstop, res.hitstop);
                results.shake = Math.max(results.shake, res.shake);
              }
            }
            if (domains) {
              domains.tryHitClosedBarrier(s.owner, boltBox, { damage: 18, heavy: true }, fx);
            }
          }
        } else if (s.type === 'bull') {
          if (!s.announced) {
            s.announced = true;
            results.banner = 'O touro celestial está vindo!';
            fx.spawnText(s.owner.x, s.owner.y - 148, 'O TOURO CELESTIAL ESTÁ VINDO!', '#ef4444');
          }
          if (s.warnFrames > 0) {
            s.warnFrames--;
            s.y = groundY;
          } else {
            // Piercing Ox charges straight across the stage with massive momentum!
            s.x += s.vx;
            s.y = groundY;
            if (s.life % 3 === 0) {
              fx.spawnDust(s.x - s.facing * 24, groundY, -s.facing * 2, 3);
            }
          }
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

        // Wolf offensive hit & closed barrier impact
        if (s.alive && !s.hasHit && s.type === 'dog') {
          if (target.state !== 'KO' && boxesOverlap(hurtbox, target.getHurtbox())) {
            s.hasHit = true;
            const res = target.receiveHit({
              damage: s.damage,
              hitstun: s.hitstun,
              blockstun: s.blockstun,
              hitstop: s.hitstop,
              knockbackX: s.knockbackX,
              knockbackY: s.knockbackY,
              heavy: true,
              hitLevel: s.hitLevel,
              isSummon: true,
            }, s.owner, fx, false);
            if (res) {
              results.hitstop = Math.max(results.hitstop, res.hitstop);
              results.shake = Math.max(results.shake, res.shake);
            }
            fx.spawnMagicExplosion(s.x, s.y - 24, '#10b981', '#09090b');
            s.alive = false;
          } else if (domains && domains.tryHitClosedBarrier(s.owner, hurtbox, { damage: 16, heavy: true }, fx)) {
            s.hasHit = true;
            fx.spawnMagicExplosion(s.x, s.y - 24, '#10b981', '#09090b');
            s.alive = false;
          }
        }

        // Piercing Ox (Bull): HITKILL to ANYONE in its path (both opponent AND Megumi!) + smashes closed barriers!
        if (s.alive && s.type === 'bull' && s.warnFrames <= 0) {
          for (const victim of [p1, p2]) {
            if (victim.state === 'KO' || s.hitTargets.has(victim.id)) continue;
            if (boxesOverlap(hurtbox, victim.getHurtbox())) {
              s.hitTargets.add(victim.id);
              const res = victim.receiveHit({
                damage: s.damage,
                hitstun: s.hitstun,
                blockstun: s.blockstun,
                hitstop: s.hitstop,
                knockbackX: s.knockbackX,
                knockbackY: s.knockbackY,
                heavy: true,
                hitLevel: 'mid',
                isSummon: true,
                noBlackFlash: true,
              }, s.owner, fx, true);
              fx.spawnMagicExplosion(victim.x, victim.y - 64, '#dc2626', '#09090b');
              fx.spawnText(victim.x, victim.y - 148, 'TOURO HITKILL!', '#ef4444');
              if (res) {
                results.hitstop = Math.max(results.hitstop, res.hitstop);
                results.shake = Math.max(results.shake, 14);
              }
            }
          }
          if (domains) {
            const wall = domains.getClosedBarrierWall({ x: s.x, stageLeft, stageRight }, 34);
            if (wall && !s.hitBarrierSet.has(wall.entry)) {
              s.hitBarrierSet.add(wall.entry);
              domains.damageClosedBarrier(wall.entry, 24, wall.wallX, s.y - 40, s.facing, fx, true);
              results.shake = Math.max(results.shake, 12);
            }
          }
        }

        const outMargin = s.type === 'bull' ? 220 : 80;
        if (!s.alive || s.life >= s.maxLife || s.x < stageLeft - outMargin || s.x > stageRight + outMargin) {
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
        else if (s.type === 'bull') this.drawBull(ctx, s);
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
      const run = s.grounded ? Math.sin(s.life * 0.55) * 11 : 10;
      const tilt = s.grounded ? 0 : Math.max(-0.45, Math.min(0.45, s.vy * 0.032)) * f;

      ctx.save();
      ctx.translate(s.x, s.y - 20);
      ctx.rotate(tilt);

      // Shadow aura
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 10;

      // Bushy tail
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(-22 * f, -2);
      ctx.quadraticCurveTo(-38 * f, -14, -44 * f, -4);
      ctx.quadraticCurveTo(-34 * f, 6, -20 * f, 4);
      ctx.closePath();
      ctx.fill();

      // Muscular wolf torso
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Four legs
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16 * f, 6);
      ctx.lineTo((-22 - run) * f, 20);
      ctx.moveTo(-10 * f, 7);
      ctx.lineTo((-14 + run * 0.7) * f, 20);
      ctx.moveTo(14 * f, 6);
      ctx.lineTo((22 + run) * f, 20);
      ctx.moveTo(10 * f, 7);
      ctx.lineTo((14 - run * 0.7) * f, 20);
      ctx.stroke();

      // Wolf head, snout & pointed ears
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(16 * f, -8);
      ctx.lineTo(22 * f, -22); // Back ear
      ctx.lineTo(27 * f, -11);
      ctx.lineTo(31 * f, -21); // Front ear
      ctx.lineTo(33 * f, -8);
      ctx.lineTo(42 * f, -2); // Snout
      ctx.lineTo(32 * f, 4);
      ctx.lineTo(18 * f, 4);
      ctx.closePath();
      ctx.fill();

      // Glowing emerald eye & fangs
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(29 * f, -6, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawNue(ctx, s) {
      const f = s.facing;
      const flap = Math.sin(s.life * 0.55) * 18;
      const groundY = s.owner.groundY;

      // Telegraph laser & lightning bolt strike!
      if (s.strikeX !== null) {
        if (s.life >= 22 && s.life < 32) {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
          ctx.setLineDash([6, 6]);
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(s.strikeX, s.y + 10);
          ctx.lineTo(s.strikeX, groundY);
          ctx.stroke();
          ctx.restore();
        } else if (s.life >= 32 && s.life <= 44) {
          ctx.save();
          ctx.strokeStyle = '#facc15';
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 18;
          ctx.lineWidth = 8 - (s.life - 32) * 0.5;
          ctx.beginPath();
          ctx.moveTo(s.strikeX, s.y + 10);
          let curY = s.y + 10;
          let step = 0;
          while (curY < groundY) {
            curY = Math.min(groundY, curY + 32);
            const zig = (step % 2 === 0 ? 1 : -1) * 14;
            ctx.lineTo(s.strikeX + (curY >= groundY ? 0 : zig), curY);
            step++;
          }
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Crimson Red Owl body & feathered wings
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 12;

      // Left & right crimson wings
      ctx.fillStyle = '#b91c1c';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-24 * f, -22 - flap, -42 * f, -6 - flap);
      ctx.lineTo(-16 * f, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(22 * f, -20 - flap * 0.7, 38 * f, -4 - flap * 0.7);
      ctx.lineTo(14 * f, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Owl torso & horned head
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(0, 2, 13, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Owl horns / ear tufts
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(-8, -12);
      ctx.lineTo(-14, -24);
      ctx.lineTo(-2, -16);
      ctx.moveTo(8, -12);
      ctx.lineTo(14, -24);
      ctx.lineTo(2, -16);
      ctx.fill();

      // Glowing yellow owl eyes
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-5, -6, 3, 0, Math.PI * 2);
      ctx.arc(5, -6, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawBull(ctx, s) {
      const f = s.facing;
      if (s.warnFrames > 0) {
        ctx.save();
        const alpha = 0.35 + 0.45 * Math.abs(Math.sin(s.life * 0.25));
        ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
        ctx.setLineDash([12, 8]);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 28);
        ctx.lineTo(s.x + f * 950, s.y - 28);
        ctx.stroke();
        ctx.restore();
        return;
      }
      const gallop = Math.sin(s.life * 0.65) * 12;

      ctx.save();
      ctx.translate(s.x, s.y - 28);
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;

      // Red charge speed streaks behind bull
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
      ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-36 * f, i * 12);
        ctx.lineTo(-78 * f, i * 12);
        ctx.stroke();
      }

      // Massive muscular bull torso
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 36, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Heavy legs
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22 * f, 12);
      ctx.lineTo((-28 - gallop) * f, 28);
      ctx.moveTo(20 * f, 12);
      ctx.lineTo((28 + gallop) * f, 28);
      ctx.stroke();

      // Bull head & giant curved ivory horns
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(32 * f, -4, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(32 * f, -14);
      ctx.quadraticCurveTo(48 * f, -32, 58 * f, -16);
      ctx.stroke();

      // Glowing red eye
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(38 * f, -6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
