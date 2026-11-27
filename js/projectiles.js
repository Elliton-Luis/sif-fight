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

    spawn(owner, type, sureHit = false) {
      const isBlue = type === 'blueOrb';
      const startX = owner.x + owner.facing * 46;
      const startY = owner.y - 84;

      this.list.push({
        owner,
        type, // 'scythe' | 'blueOrb'
        facing: owner.facing,
        x: startX,
        y: startY,
        vx: owner.facing * (isBlue ? 3.4 : 14.8),
        vy: 0,
        radius: isBlue ? 21 : 22,
        pullRadius: isBlue ? 170 : 0, // Pulls only when opponent is close!
        destructible: isBlue,         // Blue Orb can be destroyed by enemy attacks!
        damage: isBlue ? 14 : 11,
        hitstun: isBlue ? 22 : 17,
        blockstun: isBlue ? 13 : 11,
        hitstop: isBlue ? 8 : 6,
        knockbackX: isBlue ? 4.5 : 7.8,
        knockbackY: isBlue ? -6.4 : -2.2,
        heavy: isBlue,
        hitLevel: 'mid',
        isMagic: true,
        sureHit,
        colorMain: isBlue ? '#2563eb' : (owner.id === 'p1' ? '#38bdf8' : '#f43f5e'),
        colorCore: isBlue ? '#bfdbfe' : '#ffffff',
        life: 0,
        maxLife: isBlue ? 120 : 95,
        alive: true,
      });
    }

    update(p1, p2, fx, stageWidth) {
      const results = { hitstop: 0, shake: 0 };

      for (let i = this.list.length - 1; i >= 0; i--) {
        const pr = this.list[i];
        pr.life++;

        const target = pr.owner === p1 ? p2 : p1;

        if (pr.type === 'blueOrb') {
          // Gently drifts forward and slows down smoothly
          if (!pr.sureHit) {
            pr.vx *= 0.988;
            if (Math.abs(pr.vx) < 1.1) pr.vx = pr.facing * 1.1;
          }

          // Close-range gravitational pull on opponent (does NOT pull from far away!)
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

        // During Domain Expansion (Sure-Hit), magic spells lock straight onto the opponent!
        if (pr.sureHit && target.state !== 'KO') {
          const tx = target.x;
          const ty = target.y - 68;
          const dx = tx - pr.x;
          const dy = ty - pr.y;
          const dist = Math.hypot(dx, dy) || 1;
          const speed = pr.type === 'blueOrb' ? 6.5 : 16;
          pr.vx = (dx / dist) * speed;
          pr.vy = (dy / dist) * speed;
        }

        pr.x += pr.vx;
        pr.y += pr.vy;

        // Ambient visual particles
        if (pr.type === 'blueOrb' && pr.life % 2 === 0) {
          // Particles pulled INWARD into the Blue Orb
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
            size: 3,
            color: pr.colorMain,
            life: 0,
            maxLife: 8,
            gravity: 0,
            type: 'spark',
          });
        }

        const pBox = {
          x: pr.x - pr.radius,
          y: pr.y - pr.radius,
          w: pr.radius * 2,
          h: pr.radius * 2,
        };

        // Check if opponent destroys the Blue Orb with a melee attack!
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

        // Check collision against opponent hurtbox
        if (pr.alive) {
          const hurt = target.getHurtbox();
          if (boxesOverlap(pBox, hurt)) {
            const res = target.receiveHit(pr, pr.owner, fx, pr.sureHit);
            if (res) {
              results.hitstop = Math.max(results.hitstop, res.hitstop);
              results.shake = Math.max(results.shake, res.shake);
            }
            fx.spawnMagicExplosion(pr.x, pr.y, pr.colorMain, pr.colorCore);
            pr.alive = false;
          }
        }

        // Check projectile vs projectile clash
        if (pr.alive) {
          for (let j = i - 1; j >= 0; j--) {
            const other = this.list[j];
            if (!other.alive || other.owner === pr.owner) continue;
            const dist = Math.hypot(pr.x - other.x, pr.y - other.y);
            if (dist < pr.radius + other.radius) {
              fx.spawnMagicExplosion((pr.x + other.x) * 0.5, (pr.y + other.y) * 0.5, '#fde047', '#ffffff');
              SF.Sound.block();
              pr.alive = false;
              other.alive = false;
              break;
            }
          }
        }

        if (!pr.alive || pr.life >= pr.maxLife || pr.x < -60 || pr.x > stageWidth + 60) {
          // Magic projectile missed completely -> reset owner's Black Flash streak
          if (pr.alive) {
            pr.owner.blackFlashBonus = 0;
          }
          this.list.splice(i, 1);
        }
      }

      return results;
    }

    draw(ctx) {
      for (const pr of this.list) {
        if (pr.type === 'scythe') {
          this.drawScytheSlash(ctx, pr);
        } else {
          this.drawBlueOrb(ctx, pr);
        }
      }
    }

    drawScytheSlash(ctx, pr) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const angle = Math.atan2(pr.vy, pr.vx);
      ctx.rotate(angle);

      // Outer glowing crescent scythe blade
      ctx.shadowColor = pr.colorMain;
      ctx.shadowBlur = 18;
      ctx.fillStyle = pr.colorMain;
      ctx.beginPath();
      ctx.arc(-6, 0, 32, -Math.PI * 0.44, Math.PI * 0.44, false);
      ctx.arc(-18, 0, 34, Math.PI * 0.36, -Math.PI * 0.36, true);
      ctx.closePath();
      ctx.fill();

      // Razor-bright inner edge
      ctx.fillStyle = pr.colorCore;
      ctx.beginPath();
      ctx.arc(-4, 0, 29, -Math.PI * 0.38, Math.PI * 0.38, false);
      ctx.arc(-11, 0, 30, Math.PI * 0.32, -Math.PI * 0.32, true);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    drawBlueOrb(ctx, pr) {
      ctx.save();
      const pulse = 1 + Math.sin(pr.life * 0.35) * 0.1;
      const r = pr.radius * pulse;

      // Subtle gravitational pull field indicator (shows exact pull range!)
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.pullRadius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating inward vortex ring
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

      // Intense blue radial glow
      const grad = ctx.createRadialGradient(pr.x, pr.y, r * 0.15, pr.x, pr.y, r * 2.1);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, '#60a5fa');
      grad.addColorStop(0.68, '#1d4ed8');
      grad.addColorStop(1, 'rgba(29, 78, 216, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Bright core
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();

      if (pr.sureHit) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 1.7, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  SF.ProjectileManager = ProjectileManager;
})(window.StickFight);
