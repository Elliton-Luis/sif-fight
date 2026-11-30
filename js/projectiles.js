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

  class ProjectileManager {
    constructor() {
      this.list = [];
    }

    clear() {
      this.list.length = 0;
    }

    spawn(owner, type, sureHit = false, target = null) {
      const startX = owner.x + owner.facing * 46;
      const startY = owner.y - 84;

      if (type === 'hollowPurple') {
        this.list.push({
          owner,
          type: 'hollowPurple',
          facing: owner.facing,
          x: startX + owner.facing * 26,
          y: startY - 6,
          vx: owner.facing * 18.5,
          vy: 0,
          radius: 52,
          priority: 3,
          resistance: 3,
          piercesLower: true,
          isUltimate: true,
          leaveOneHp: true,
          hitTargets: new Set(),
          damage: 62,
          hitstun: 38,
          blockstun: 22,
          hitstop: 18,
          knockbackX: 17,
          knockbackY: -8.5,
          knockdown: true,
          heavy: true,
          hitLevel: 'mid',
          isMagic: true,
          sureHit: true,
          colorMain: '#9333ea',
          colorCore: '#f5d0fe',
          life: 0,
          maxLife: 9999,
          alive: true,
        });
        return;
      }

      if (type === 'worldSlash') {
        const spawnX = target
          ? (owner.facing === 1 ? Math.max(owner.x + 20, target.x - 130) : Math.min(owner.x - 20, target.x + 130))
          : startX + owner.facing * 24;
        const endX = target ? target.x + owner.facing * 140 : spawnX + owner.facing * 260;
        const travelDist = Math.max(220, Math.abs(endX - spawnX));
        this.list.push({
          owner,
          type: 'worldSlash',
          facing: owner.facing,
          x: spawnX,
          y: startY - 10,
          vx: owner.facing * 24.0,
          vy: 0,
          radius: 36,
          priority: 3,
          resistance: 3,
          piercesLower: true,
          isUltimate: true,
          leaveOneHp: true,
          damage: 62,
          hitstun: 38,
          blockstun: 22,
          hitstop: 18,
          knockbackX: 16,
          knockbackY: -7.5,
          knockdown: true,
          heavy: true,
          hitLevel: 'mid',
          isMagic: true,
          sureHit: true,
          colorMain: '#09090b',
          colorCore: '#ffffff',
          life: 0,
          maxLife: Math.ceil(travelDist / 24),
          alive: true,
        });
        return;
      }

      if (type === 'cursedStone') {
        // Limit to 1 active stone per Todo
        for (const existing of this.list) {
          if (existing.owner === owner && existing.type === 'cursedStone') {
            existing.alive = false;
          }
        }
        this.list.push({
          owner,
          type: 'cursedStone',
          facing: owner.facing,
          x: startX,
          y: startY + 8,
          vx: owner.facing * 9.5,
          vy: -4.2,
          radius: 11,
          priority: 0,
          resistance: 1,
          destructible: true,
          damage: 3,
          hitstun: 8,
          blockstun: 4,
          hitstop: 2,
          knockbackX: 2.0,
          knockbackY: 0,
          heavy: false,
          hitLevel: 'mid',
          isMagic: true,
          sureHit: false,
          colorMain: '#a78bfa',
          colorCore: '#f5f3ff',
          life: 0,
          maxLife: 240, // Stays on stage up to 4s as Boogie Woogie swap target
          alive: true,
        });
        return;
      }

      if (type === 'redOrb') {
        this.list.push({
          owner,
          type: 'redOrb',
          facing: owner.facing,
          x: startX,
          y: startY,
          vx: owner.facing * 16.0,
          vy: 0,
          radius: 22,
          priority: 2,
          resistance: 2,
          pushRadius: 46,
          damage: 14,
          crushDamage: 8,
          crushTick: 0,
          pushingTarget: false,
          hitstun: 16,
          blockstun: 12,
          hitstop: 6,
          knockbackX: 12,
          knockbackY: -1.5,
          heavy: true,
          hitLevel: 'mid',
          isMagic: true,
          sureHit,
          colorMain: '#ef4444',
          colorCore: '#fecaca',
          life: 0,
          maxLife: 9999,
          alive: true,
        });
        return;
      }

      if (type === 'piercingBlood') {
        const arenaW = owner.stageRight - owner.stageLeft;
        this.list.push({
          owner,
          type: 'piercingBlood',
          facing: owner.facing,
          x: startX + owner.facing * 14,
          y: startY + 2,
          spawnX: startX + owner.facing * 14,
          vx: owner.facing * 36.0,
          vy: 0,
          radius: 10, // Narrow vertical hitbox — avoidable by jumping!
          priority: 2,
          resistance: 2,
          maxTravel: arenaW * 0.8,
          damage: 15,
          hitstun: 22,
          blockstun: 14,
          hitstop: 8,
          knockbackX: 11.5,
          knockbackY: -2.5,
          heavy: true,
          hitLevel: 'mid',
          isMagic: true,
          appliesPoison: true,
          sureHit,
          colorMain: '#dc2626',
          colorCore: '#fecaca',
          life: 0,
          maxLife: 110,
          alive: true,
        });
        return;
      }

      if (type === 'pachinkoBall') {
        const arenaW = owner.stageRight - owner.stageLeft;
        this.list.push({
          owner,
          type: 'pachinkoBall',
          facing: owner.facing,
          x: startX + owner.facing * 8,
          y: startY + 4,
          spawnX: startX + owner.facing * 8,
          vx: owner.facing * 17.5,
          vy: 0,
          radius: 12,
          priority: 1,
          resistance: 1,
          destructible: true,
          maxTravel: arenaW * 0.52,
          damage: 6,
          hitstun: 14,
          blockstun: 8,
          hitstop: 4,
          knockbackX: 5.0,
          knockbackY: 0,
          heavy: false,
          hitLevel: 'mid',
          isMagic: true,
          sureHit: false,
          colorMain: '#22c55e',
          colorCore: '#fef08a',
          life: 0,
          maxLife: 80,
          alive: true,
        });
        return;
      }

      if (type === 'fireArrow') {
        this.list.push({
          owner,
          type: 'fireArrow',
          facing: owner.facing,
          x: startX + owner.facing * 12,
          y: startY - 4,
          vx: owner.facing * 25.5,
          vy: 0,
          radius: 18,
          priority: 2,
          resistance: 2,
          damage: 20,
          hitstun: 26,
          blockstun: 16,
          hitstop: 10,
          knockbackX: 14.5,
          knockbackY: -5.5,
          heavy: true,
          hitLevel: 'mid',
          isMagic: true,
          sureHit,
          colorMain: '#f97316',
          colorCore: '#fef08a',
          life: 0,
          maxLife: 70,
          alive: true,
        });
        return;
      }

      const isBlue = type === 'blueOrb';
      this.list.push({
        owner,
        type, // 'scythe' | 'blueOrb'
        facing: owner.facing,
        x: startX,
        y: startY,
        spawnX: startX,
        vx: owner.facing * (isBlue ? 5.8 : 14.8),
        vy: 0,
        radius: isBlue ? 21 : 22,
        priority: 1,
        resistance: 1,
        pullRadius: isBlue ? 170 : 0,
        maxTravel: isBlue ? Infinity : 1200,
        destructible: isBlue,
        damage: isBlue ? 24 : 11,
        hitstun: isBlue ? 22 : 17,
        blockstun: isBlue ? 13 : 11,
        hitstop: isBlue ? 8 : 6,
        knockbackX: isBlue ? 4.5 : 7.8,
        knockbackY: isBlue ? -6.4 : -2.2,
        heavy: isBlue,
        hitLevel: 'mid',
        isMagic: true,
        sureHit,
        colorMain: isBlue ? '#2563eb' : '#09090b',
        colorCore: isBlue ? '#bfdbfe' : '#ffffff',
        life: 0,
        maxLife: isBlue ? 9999 : 95,
        alive: true,
      });
    }

    update(p1, p2, fx, stageWidth, obstacles = null, domains = null) {
      const results = { hitstop: 0, shake: 0 };

      for (let i = this.list.length - 1; i >= 0; i--) {
        const pr = this.list[i];
        pr.life++;

        const target = pr.owner === p1 ? p2 : p1;

        // ===== GOGO's RED ORB (Push & Wall/Obstacle/Barrier Crush!) =====
        if (pr.type === 'redOrb') {
          this.updateRedOrb(pr, target, fx, stageWidth, results, obstacles, domains);
          if (!pr.alive || pr.life >= pr.maxLife || pr.x < -60 || pr.x > stageWidth + 60) {
            if (pr.alive && !pr.pushingTarget) {
              pr.owner.resetBlackFlash();
            }
            this.list.splice(i, 1);
          }
          continue;
        }

        if (pr.type === 'cursedStone') {
          pr.vy += 0.36;
          pr.x += pr.vx;
          pr.y += pr.vy;
          if (pr.y >= target.groundY - 10) {
            pr.y = target.groundY - 10;
            pr.vy = 0;
            pr.vx *= 0.82;
          }
          if (pr.x < 72) { pr.x = 72; pr.vx = 0; }
          if (pr.x > stageWidth - 72) { pr.x = stageWidth - 72; pr.vx = 0; }
        } else {
          if (pr.type === 'blueOrb') {
            if (!pr.sureHit) {
              pr.vx *= 0.988;
              if (Math.abs(pr.vx) < 1.1) pr.vx = pr.facing * 1.1;
            }
            if (pr.maxTravel && Math.abs(pr.x - pr.spawnX) >= pr.maxTravel) {
              pr.alive = false;
            }

            if (target.state !== 'KO' && !target.isDomainShielding()) {
              const tx = target.x;
              const ty = target.y - 68;
              const dx = pr.x - tx;
              const dy = pr.y - ty;
              const dist = Math.hypot(dx, dy);
              if (dist > pr.radius && dist < pr.pullRadius) {
                const strength = (1 - dist / pr.pullRadius) * 2.8 + 0.8;
                target.x += (dx / dist) * strength;
                if (!target.grounded) {
                  target.y += (dy / dist) * (strength * 0.45);
                }
              }
            }
          }

          // During Domain Expansion (Sure-Hit), magic spells lock straight onto targets WITH Cursed Energy!
          if (pr.sureHit && !pr.isUltimate && target.state !== 'KO' && (!target.hasCursedEnergy || target.hasCursedEnergy())) {
            const tx = target.x;
            const ty = target.y - 68;
            const dx = tx - pr.x;
            const dy = ty - pr.y;
            const dist = Math.hypot(dx, dy) || 1;
            const speed = pr.type === 'fireArrow' ? 27 : (pr.type === 'blueOrb' ? 6.5 : 16);
            pr.vx = (dx / dist) * speed;
            pr.vy = (dy / dist) * speed;
          }

          pr.x += pr.vx;
          pr.y += pr.vy;
          if (pr.maxTravel && pr.spawnX !== undefined && Math.abs(pr.x - pr.spawnX) >= pr.maxTravel) {
            pr.alive = false;
          }
        }

        // Ambient visual particles
        if (pr.type === 'blueOrb' && pr.life % 2 === 0) {
          const a = Math.random() * Math.PI * 2;
          const r = 45 + Math.random() * 65;
          fx.particles.push({
            x: pr.x + Math.cos(a) * r,
            y: pr.y + Math.sin(a) * r,
            vx: -Math.cos(a) * 5.2,
            vy: -Math.sin(a) * 5.2,
            size: 3.2,
            color: Math.random() < 0.4 ? '#93c5fd' : '#3b82f6',
            life: 0,
            maxLife: 10,
            gravity: 0,
            type: 'spark',
          });
        } else if (pr.type === 'scythe' && pr.life % 2 === 0) {
          fx.particles.push({
            x: pr.x - pr.vx * 0.35 + (Math.random() - 0.5) * 10,
            y: pr.y + (Math.random() - 0.5) * 24,
            vx: -pr.vx * 0.15,
            vy: (Math.random() - 0.5) * 1.4,
            size: 3.2,
            color: Math.random() < 0.5 ? '#ffffff' : '#09090b',
            life: 0,
            maxLife: 8,
            gravity: 0,
            type: 'spark',
          });
        } else if (pr.type === 'hollowPurple') {
          for (let k = 0; k < 3; k++) {
            const a = Math.random() * Math.PI * 2;
            fx.particles.push({
              x: pr.x + Math.cos(a) * (24 + Math.random() * 34),
              y: pr.y + Math.sin(a) * (24 + Math.random() * 34),
              vx: -pr.vx * 0.25 + (Math.random() - 0.5) * 4,
              vy: (Math.random() - 0.5) * 4,
              size: 5 + Math.random() * 4,
              color: Math.random() < 0.35 ? '#f5d0fe' : '#a855f7',
              life: 0,
              maxLife: 14,
              gravity: 0,
              type: 'spark',
            });
          }
        } else if (pr.type === 'worldSlash') {
          for (let k = 0; k < 3; k++) {
            fx.particles.push({
              x: pr.x - pr.vx * 0.3 + (Math.random() - 0.5) * 20,
              y: pr.y + (Math.random() - 0.5) * 110,
              vx: -pr.vx * 0.15,
              vy: (Math.random() - 0.5) * 3,
              size: 4,
              color: Math.random() < 0.5 ? '#ffffff' : '#09090b',
              life: 0,
              maxLife: 10,
              gravity: 0,
              type: 'spark',
            });
          }
        } else if (pr.type === 'fireArrow') {
          for (let k = 0; k < 2; k++) {
            fx.particles.push({
              x: pr.x - pr.vx * 0.4 + (Math.random() - 0.5) * 10,
              y: pr.y + (Math.random() - 0.5) * 14,
              vx: -pr.vx * 0.18 + (Math.random() - 0.5) * 2,
              vy: -0.8 + (Math.random() - 0.5) * 2,
              size: 4.5 + Math.random() * 3,
              color: Math.random() < 0.35 ? '#fef08a' : '#f97316',
              life: 0,
              maxLife: 11,
              gravity: -0.05,
              type: 'spark',
            });
          }
        }

        const pBox = {
          x: pr.x - pr.radius,
          y: pr.y - pr.radius,
          w: pr.radius * 2,
          h: pr.radius * 2,
        };

        // Inverted Spear of Heaven / Spinning Chain neutralizes non-ultimate projectiles on valid contact!
        if (!pr.isUltimate && target.state === 'ATTACK' && target.currentMove && (target.currentMove.neutralizesProjectiles || target.currentMove.cancelsProjectiles)) {
          const enemyAttack = target.getActiveHit();
          if (enemyAttack && boxesOverlap(pBox, enemyAttack.box)) {
            fx.spawnMagicExplosion(pr.x, pr.y, '#94a3b8', '#ffffff');
            fx.spawnText(pr.x, pr.y - 28, 'ANULADO!', '#cbd5e1');
            SF.Sound.parry();
            results.hitstop = Math.max(results.hitstop, 5);
            pr.alive = false;
          }
        }

        if (pr.destructible) {
          const enemyAttack = target.getActiveHit();
          if (enemyAttack && boxesOverlap(pBox, enemyAttack.box)) {
            fx.spawnMagicExplosion(pr.x, pr.y, '#60a5fa', '#ffffff');
            fx.spawnText(pr.x, pr.y - 28, 'DESTRUÍDO!', '#60a5fa');
            SF.Sound.shieldBreak();
            results.hitstop = Math.max(results.hitstop, 5);
            results.shake = Math.max(results.shake, 5);
            pr.alive = false;
          }
        }

        // Check collision against target (and against owner if Boogie Woogie swapped them into their own projectile!)
        if (pr.alive && !(pr.type === 'cursedStone' && Math.abs(pr.vx) < 1.5)) {
          const candidates = pr.friendlyFireEnabled ? [target, pr.owner] : [target];
          for (const victim of candidates) {
            if (!pr.alive || victim.state === 'KO') continue;
            if (pr.hitTargets && pr.hitTargets.has(victim.id)) continue;
            const hurt = victim.getHurtbox();
            if (boxesOverlap(pBox, hurt)) {
              const res = victim.receiveHit(pr, pr.owner, fx, pr.sureHit && victim !== pr.owner);
              if (res) {
                results.hitstop = Math.max(results.hitstop, res.hitstop);
                results.shake = Math.max(results.shake, res.shake);
              }
              fx.spawnMagicExplosion(pr.x, pr.y, pr.colorMain, pr.colorCore);
              if (pr.hitTargets) {
                pr.hitTargets.add(victim.id);
              } else {
                pr.alive = false;
                break;
              }
            }
          }
        }

        // Blue Orb obliterates obstacles (cars & rocks) in its gravitational wake!
        if (pr.alive && pr.type === 'blueOrb' && obstacles) {
          const obHitBox = { x: pr.x - pr.radius - 10, y: pr.y - pr.radius, w: (pr.radius + 10) * 2, h: pr.radius * 2 + 44 };
          for (const ob of obstacles.list) {
            if (!ob.alive) continue;
            const obBox = { x: ob.x - ob.w * 0.5, y: ob.y - ob.h, w: ob.w, h: ob.h };
            if (boxesOverlap(obHitBox, obBox)) {
              obstacles.damageObstacle(ob, ob.hp + 99, fx);
              fx.spawnMagicExplosion(ob.x, ob.y - ob.h * 0.5, pr.colorMain, pr.colorCore);
              results.shake = Math.max(results.shake, 7);
              break;
            }
          }
        }

        // Hollow Purple erases all obstacles (cars & rocks) in its path!
        if (pr.alive && pr.type === 'hollowPurple' && obstacles) {
          for (const ob of obstacles.list) {
            if (!ob.alive) continue;
            const obBox = { x: ob.x - ob.w * 0.5, y: ob.y - ob.h, w: ob.w, h: ob.h };
            if (boxesOverlap(pBox, obBox)) {
              obstacles.damageObstacle(ob, ob.hp + 99, fx);
              results.shake = Math.max(results.shake, 8);
            }
          }
        }

        // Outside projectiles can hit & break a closed domain barrier!
        if (pr.alive && domains && domains.tryHitClosedBarrier(pr.owner, pBox, pr, fx)) {
          fx.spawnMagicExplosion(pr.x, pr.y, pr.colorMain, pr.colorCore);
          if (!pr.piercesLower) {
            pr.alive = false;
          }
        }

        // Centralized projectile-vs-projectile priority collision (processed once per pair per frame)
        if (pr.alive) {
          for (let j = i - 1; j >= 0; j--) {
            const other = this.list[j];
            if (!other.alive || other.owner === pr.owner) continue;
            const dist = Math.hypot(pr.x - other.x, pr.y - other.y);
            if (dist < pr.radius + other.radius) {
              const cx = (pr.x + other.x) * 0.5;
              const cy = (pr.y + other.y) * 0.5;
              const pA = pr.priority !== undefined ? pr.priority : 1;
              const pB = other.priority !== undefined ? other.priority : 1;

              if (pA === pB) {
                // Equal priority (including Ultimate vs Ultimate!) neutralize each other cleanly
                const big = pr.isUltimate || other.isUltimate;
                fx.spawnMagicExplosion(cx, cy, big ? '#f43f5e' : '#fde047', '#ffffff');
                if (big) {
                  fx.spawnText(cx, cy - 42, 'ANULAÇÃO!', '#fde047');
                  SF.Sound.ultimate();
                  results.hitstop = Math.max(results.hitstop, 14);
                  results.shake = Math.max(results.shake, 14);
                } else {
                  SF.Sound.block();
                }
                pr.alive = false;
                other.alive = false;
              } else if (pA > pB) {
                fx.spawnMagicExplosion(other.x, other.y, other.colorMain, '#ffffff');
                SF.Sound.block();
                other.alive = false;
                if (!pr.piercesLower) {
                  pr.resistance = (pr.resistance || 1) - 1;
                  if (pr.resistance <= 0) pr.alive = false;
                }
              } else {
                fx.spawnMagicExplosion(pr.x, pr.y, pr.colorMain, '#ffffff');
                SF.Sound.block();
                pr.alive = false;
                if (!other.piercesLower) {
                  other.resistance = (other.resistance || 1) - 1;
                  if (other.resistance <= 0) other.alive = false;
                }
              }
              break;
            }
          }
        }

        if (!pr.alive || pr.life >= pr.maxLife || pr.x < -60 || pr.x > stageWidth + 60) {
          if (pr.alive) {
            pr.owner.resetBlackFlash();
          }
          this.list.splice(i, 1);
        }
      }

      return results;
    }

    updateRedOrb(pr, target, fx, stageWidth, results, obstacles = null, domains = null) {
      // Inside Gogo's Domain Expansion (sureHit), Red Orb tracks the target just like Blue Orb!
      // Outside Domain, it travels straight horizontally so jumping can dodge it cleanly.
      if (!pr.pushingTarget && pr.sureHit && target.state !== 'KO') {
        const dx = target.x - pr.x;
        const dy = (target.y - 68) - pr.y;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = 17.0;
        pr.vx = (dx / dist) * speed;
        pr.vy = (dy / dist) * speed;
        pr.facing = pr.vx >= 0 ? 1 : -1;
      }

      // Repulsive particles flying outward
      if (pr.life % 2 === 0) {
        const a = Math.random() * Math.PI * 2;
        fx.particles.push({
          x: pr.x + Math.cos(a) * 10,
          y: pr.y + Math.sin(a) * 10,
          vx: Math.cos(a) * 5.5,
          vy: Math.sin(a) * 5.5,
          size: 3.5,
          color: Math.random() < 0.35 ? '#fecaca' : '#ef4444',
          life: 0,
          maxLife: 9,
          gravity: 0,
          type: 'spark',
        });
      }

      if (!pr.pushingTarget) {
        pr.x += pr.vx;
        pr.y += pr.vy;

        const pBox = {
          x: pr.x - pr.radius,
          y: pr.y - pr.radius,
          w: pr.radius * 2,
          h: pr.radius * 2,
        };

        // Can be neutralized by Inverted Spear / Spinning Chain or shattered by heavy melee attacks!
        if (target.state === 'ATTACK' && target.currentMove) {
          const enemyAttack = target.getActiveHit();
          if (enemyAttack && boxesOverlap(pBox, enemyAttack.box)) {
            if (target.currentMove.neutralizesProjectiles || target.currentMove.cancelsProjectiles || enemyAttack.hitData.heavy) {
              fx.spawnMagicExplosion(pr.x, pr.y, '#94a3b8', '#ffffff');
              fx.spawnText(pr.x, pr.y - 28, 'ANULADO!', '#cbd5e1');
              SF.Sound.parry();
              results.hitstop = Math.max(results.hitstop, 5);
              pr.alive = false;
              return;
            }
          }
        }

        // Projectile-vs-Projectile clash against enemy projectiles!
        for (const other of this.list) {
          if (!other.alive || other === pr || other.owner === pr.owner) continue;
          const oBox = { x: other.x - other.radius, y: other.y - other.radius, w: other.radius * 2, h: other.radius * 2 };
          if (boxesOverlap(pBox, oBox)) {
            if (other.piercesLower || (other.priority || 1) >= (pr.priority || 2)) {
              pr.resistance = (pr.resistance || 2) - (other.priority || 1);
              if (!other.piercesLower) {
                other.resistance = (other.resistance || 1) - 1;
                if (other.resistance <= 0) other.alive = false;
              }
              fx.spawnMagicExplosion((pr.x + other.x) * 0.5, (pr.y + other.y) * 0.5, '#ef4444', '#ffffff');
              if (pr.resistance <= 0) {
                pr.alive = false;
                return;
              }
            }
          }
        }

        const hurt = target.getHurtbox();

        if (target.state !== 'KO' && boxesOverlap(pBox, hurt)) {
          // Simple Domain, Judge Stance, or (outside Domain) Blocking stops Red Orb cleanly!
          if (target.isDomainShielding() || target.judgeStanceFrames > 0 || target.isBlocking('mid', pr.sureHit, pr.owner)) {
            const res = target.receiveHit(pr, pr.owner, fx, pr.sureHit);
            if (res) {
              results.hitstop = Math.max(results.hitstop, res.hitstop);
              results.shake = Math.max(results.shake, res.shake);
            }
            fx.spawnMagicExplosion(pr.x, pr.y, '#ef4444', '#ffffff');
            pr.alive = false;
            return;
          }
          // Apply initial Red blast damage + latch & begin violent repulsive push toward wall!
          const initRes = target.receiveHit(pr, pr.owner, fx, pr.sureHit);
          if (initRes) {
            results.hitstop = Math.max(results.hitstop, initRes.hitstop);
            results.shake = Math.max(results.shake, initRes.shake);
          }
          pr.pushingTarget = true;
          target.pinnedByRed = target.state !== 'KO';
          pr.crushTick = 6;
          target.vx = pr.facing * 12;
          fx.spawnMagicExplosion(pr.x, pr.y, '#ef4444', '#fecaca');
          return;
        }

        // Red Orb obliterates obstacles (cars/rocks) in its repulsive blast wake!
        if (obstacles) {
          const obHitBox = { x: pr.x - pr.radius - 12, y: pr.y - pr.radius, w: (pr.radius + 12) * 2, h: pr.radius * 2 + 44 };
          for (const ob of obstacles.list) {
            if (!ob.alive) continue;
            const obBox = { x: ob.x - ob.w * 0.5, y: ob.y - ob.h, w: ob.w, h: ob.h };
            if (boxesOverlap(obHitBox, obBox)) {
              obstacles.damageObstacle(ob, ob.hp + 99, fx);
              fx.spawnMagicExplosion(ob.x, ob.y - ob.h * 0.5, '#ef4444', '#fecaca');
              results.shake = Math.max(results.shake, 8);
              break;
            }
          }
        }

        // Red Orb flying into an enemy's closed domain barrier from outside damages & detonates on it!
        if (domains && domains.tryHitClosedBarrier(pr.owner, pBox, { damage: 14, heavy: true }, fx)) {
          fx.spawnMagicExplosion(pr.x, pr.y, '#ef4444', '#fecaca');
          results.shake = Math.max(results.shake, 7);
          pr.alive = false;
          return;
        }

        // Detonate when hitting the arena boundary wall
        if (pr.x <= 80 || pr.x >= stageWidth - 80) {
          fx.spawnMagicExplosion(pr.x, pr.y, '#ef4444', '#fecaca');
          pr.alive = false;
        }
        return;
      }

      // ===== PUSHING & CRUSHING TARGET AGAINST THE WALL =====
      // Escape conditions: Simple Domain OR Dash / Dodge!
      if (target.state === 'KO') {
        target.pinnedByRed = false;
        pr.alive = false;
        return;
      }
      if (target.isDomainShielding()) {
        target.pinnedByRed = false;
        fx.spawnMagicExplosion(pr.x, pr.y, '#c084fc', '#ffffff');
        fx.spawnText(target.x, target.y - 136, 'DOMÍNIO SIMPLES!', '#c084fc');
        SF.Sound.block();
        pr.alive = false;
        return;
      }
      if (target.state === 'DASH') {
        target.pinnedByRed = false;
        fx.spawnMagicExplosion(pr.x, pr.y, '#38bdf8', '#ffffff');
        fx.spawnText(target.x, target.y - 136, 'ESQUIVOU!', '#38bdf8');
        pr.alive = false;
        return;
      }
      target.pinnedByRed = true;

      // Keep shoving target toward the wall
      target.x += pr.facing * 11.5;
      if (target.x < target.stageLeft) target.x = target.stageLeft;
      if (target.x > target.stageRight) target.x = target.stageRight;

      // Keep Red Orb pressed horizontally in front of the pushed target (never follow jumps vertically)
      pr.x = target.x - pr.facing * 24;
      if (Math.abs((target.y - 68) - pr.y) > 58) {
        target.pinnedByRed = false;
        pr.pushingTarget = false;
        return;
      }

      const hitOb = obstacles ? obstacles.findHitObstacle(target.x, target.y, 16) : null;
      const hitBarrier = domains ? domains.getClosedBarrierWall(target, 16) : null;
      const atWall =
        Boolean(hitOb) ||
        Boolean(hitBarrier) ||
        (pr.facing === 1 && target.x >= target.stageRight - 6) ||
        (pr.facing === -1 && target.x <= target.stageLeft + 6);

      // Pin against obstacle if slamming into a Car or Rock!
      if (hitOb) {
        target.x = pr.facing === 1
          ? Math.min(target.x, hitOb.x - hitOb.w * 0.5 - 6)
          : Math.max(target.x, hitOb.x + hitOb.w * 0.5 + 6);
      }

      if (atWall) {
        pr.crushTick--;
        if (pr.crushTick <= 0) {
          pr.crushTick = 14;
          const crushData = {
            damage: pr.crushDamage,
            hitstun: 10,
            blockstun: 8,
            hitstop: 3,
            knockbackX: 0,
            knockbackY: 0,
            heavy: true,
            hitLevel: 'mid',
            isMagic: true,
          };
          const res = target.receiveHit(crushData, pr.owner, fx, true);
          if (hitOb && obstacles) {
            obstacles.damageObstacle(hitOb, 6, fx);
          }
          if (hitBarrier && domains) {
            domains.damageClosedBarrier(hitBarrier.entry, 4, hitBarrier.wallX, target.y - 72, pr.facing, fx, true);
          }
          const crushLabel = hitOb ? 'ESMAGADO NO OBSTÁCULO!' : (hitBarrier ? 'ESMAGADO NA BARREIRA!' : 'ESMAGAMENTO!');
          fx.spawnText(target.x, target.y - 144, crushLabel, '#ef4444');
          fx.spawnHitSpark(target.x, target.y - 72, pr.facing, true);
          if (res) {
            results.shake = Math.max(results.shake, 7);
          }
        }
      }
    }

    draw(ctx) {
      for (const pr of this.list) {
        if (pr.type === 'scythe') {
          this.drawScytheSlash(ctx, pr);
        } else if (pr.type === 'blueOrb') {
          this.drawBlueOrb(ctx, pr);
        } else if (pr.type === 'redOrb') {
          this.drawRedOrb(ctx, pr);
        } else if (pr.type === 'fireArrow') {
          this.drawFireArrow(ctx, pr);
        } else if (pr.type === 'piercingBlood') {
          ctx.save();
          ctx.strokeStyle = '#dc2626';
          ctx.shadowColor = '#ef4444';
          ctx.shadowBlur = 12;
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pr.x - pr.facing * 56, pr.y);
          ctx.lineTo(pr.x + pr.facing * 12, pr.y);
          ctx.stroke();
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 3.5;
          ctx.stroke();
          ctx.restore();
        } else if (pr.type === 'hollowPurple') {
          this.drawHollowPurple(ctx, pr);
        } else if (pr.type === 'worldSlash') {
          this.drawWorldSlash(ctx, pr);
        } else if (pr.type === 'pachinkoBall') {
          ctx.save();
          ctx.fillStyle = '#fef08a';
          ctx.strokeStyle = '#22c55e';
          ctx.shadowColor = '#22c55e';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (pr.type === 'cursedStone') {
          this.drawCursedStone(ctx, pr);
        }
      }
    }

    getActiveStone(owner) {
      return this.list.find((p) => p.alive && p.owner === owner && p.type === 'cursedStone') || null;
    }

    enableFriendlyFire() {
      for (const pr of this.list) {
        if (pr.alive && pr.type !== 'cursedStone') pr.friendlyFireEnabled = true;
      }
    }

    drawCursedStone(ctx, pr) {
      ctx.save();
      ctx.fillStyle = '#4c1d95';
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#a78bfa';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawHollowPurple(ctx, pr) {
      ctx.save();
      const pulse = 1 + Math.sin(pr.life * 0.6) * 0.08;
      const r = pr.radius * pulse;

      // Massive purple void aura
      const grad = ctx.createRadialGradient(pr.x, pr.y, r * 0.15, pr.x, pr.y, r * 2.1);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, '#e879f9');
      grad.addColorStop(0.58, '#7e22ce');
      grad.addColorStop(0.82, 'rgba(59, 7, 100, 0.65)');
      grad.addColorStop(1, 'rgba(59, 7, 100, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Rotating spatial distortion rings
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.life * 0.25);
      ctx.strokeStyle = 'rgba(245, 208, 254, 0.85)';
      ctx.lineWidth = 4;
      ctx.setLineDash([22, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Blinding white-violet core
      ctx.fillStyle = '#fdf4ff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawWorldSlash(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.rotate(angle);

      // Colossal pitch-black spatial tear with intense white outline
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#050507';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.arc(-14, 0, 96, -Math.PI * 0.47, Math.PI * 0.47, false);
      ctx.arc(-44, 0, 102, Math.PI * 0.38, -Math.PI * 0.38, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner razor reality-cut line
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-18, 0, 92, -Math.PI * 0.4, Math.PI * 0.4, false);
      ctx.stroke();

      ctx.restore();
    }

    drawScytheSlash(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.rotate(angle);

      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.arc(-6, 0, 34, -Math.PI * 0.45, Math.PI * 0.45, false);
      ctx.arc(-19, 0, 36, Math.PI * 0.36, -Math.PI * 0.36, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    drawBlueOrb(ctx, pr) {
      ctx.save();
      const pulse = 1 + Math.sin(pr.life * 0.35) * 0.1;
      const r = pr.radius * pulse;

      ctx.strokeStyle = 'rgba(96, 165, 250, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.pullRadius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(-pr.life * 0.18);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.78)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const grad = ctx.createRadialGradient(pr.x, pr.y, r * 0.15, pr.x, pr.y, r * 2.1);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, '#60a5fa');
      grad.addColorStop(0.68, '#1d4ed8');
      grad.addColorStop(1, 'rgba(29, 78, 216, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawRedOrb(ctx, pr) {
      ctx.save();
      const pulse = 1 + Math.sin(pr.life * 0.55) * 0.14;
      const r = pr.radius * pulse;

      // Outward repulsive shockwave ring
      const wave = ((pr.life * 4) % 44) + r;
      ctx.strokeStyle = `rgba(248, 113, 113, ${1 - (wave - r) / 44})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, wave, 0, Math.PI * 2);
      ctx.stroke();

      // Intense crimson glow
      const grad = ctx.createRadialGradient(pr.x, pr.y, r * 0.15, pr.x, pr.y, r * 2.2);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.3, '#f87171');
      grad.addColorStop(0.68, '#dc2626');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fee2e2';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawFireArrow(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.rotate(angle);

      // Blazing elongated fire trail
      const trailGrad = ctx.createLinearGradient(-95, 0, 22, 0);
      trailGrad.addColorStop(0, 'rgba(234, 88, 12, 0)');
      trailGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.85)');
      trailGrad.addColorStop(1, '#fef08a');
      ctx.fillStyle = trailGrad;
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(-92, -14);
      ctx.lineTo(-70, 0);
      ctx.lineTo(-92, 14);
      ctx.closePath();
      ctx.fill();

      // White-hot flaming arrow shaft & arrowhead
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-46, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(10, -10);
      ctx.lineTo(15, 0);
      ctx.lineTo(10, 10);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  SF.ProjectileManager = ProjectileManager;
})(window.StickFight);
