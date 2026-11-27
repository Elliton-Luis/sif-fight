window.StickFight = window.StickFight || {};

(function (SF) {
  class ProjectileManager {
    constructor() {
      this.list = [];
    }

    clear() {
      this.list.length = 0;
    }

    spawn(owner, type, sureHit = false) {
      const isFire = type === 'fire';
      const startX = owner.x + owner.facing * 42;
      const startY = owner.y - 84;

      this.list.push({
        owner,
        type, // 'energy' | 'fire'
        x: startX,
        y: startY,
        vx: owner.facing * (isFire ? 9.5 : 13.5),
        vy: 0,
        radius: isFire ? 20 : 14,
        damage: isFire ? 15 : 10,
        hitstun: isFire ? 22 : 16,
        blockstun: isFire ? 14 : 10,
        hitstop: isFire ? 7 : 5,
        knockbackX: isFire ? 10.5 : 6.8,
        knockbackY: isFire ? -4.5 : -1.5,
        heavy: isFire,
        hitLevel: 'mid',
        isMagic: true,
        sureHit,
        colorMain: isFire ? '#f97316' : (owner.id === 'p1' ? '#38bdf8' : '#a855f7'),
        colorCore: isFire ? '#fef08a' : '#f0f9ff',
        life: 0,
        maxLife: 130,
        alive: true,
      });
    }

    update(p1, p2, fx, stageWidth) {
      const results = { hitstop: 0, shake: 0 };

      for (let i = this.list.length - 1; i >= 0; i--) {
        const pr = this.list[i];
        pr.life++;

        const target = pr.owner === p1 ? p2 : p1;

        // During Domain Expansion (Sure-Hit), magic spells lock straight onto the opponent!
        if (pr.sureHit && target.state !== 'KO') {
          const tx = target.x;
          const ty = target.y - 68;
          const dx = tx - pr.x;
          const dy = ty - pr.y;
          const dist = Math.hypot(dx, dy) || 1;
          const speed = Math.max(15, Math.hypot(pr.vx, pr.vy));
          pr.vx = (dx / dist) * speed;
          pr.vy = (dy / dist) * speed;
        }

        pr.x += pr.vx;
        pr.y += pr.vy;

        // Ambient trail particles
        if (pr.life % 2 === 0) {
          fx.particles.push({
            x: pr.x - pr.vx * 0.4 + (Math.random() - 0.5) * 8,
            y: pr.y + (Math.random() - 0.5) * 8,
            vx: -pr.vx * 0.15 + (Math.random() - 0.5) * 1.2,
            vy: (pr.type === 'fire' ? -1.1 : 0) + (Math.random() - 0.5) * 1.2,
            size: pr.type === 'fire' ? 5 : 3.5,
            color: Math.random() < 0.4 ? pr.colorCore : pr.colorMain,
            life: 0,
            maxLife: 10,
            gravity: 0,
            type: 'dust',
          });
        }

        // Check collision against opponent
        const hurt = target.getHurtbox();
        const pBox = {
          x: pr.x - pr.radius,
          y: pr.y - pr.radius,
          w: pr.radius * 2,
          h: pr.radius * 2,
        };

        if (
          pBox.x < hurt.x + hurt.w &&
          pBox.x + pBox.w > hurt.x &&
          pBox.y < hurt.y + hurt.h &&
          pBox.y + pBox.h > hurt.y
        ) {
          const res = target.receiveHit(pr, pr.owner, fx, pr.sureHit);
          if (res) {
            results.hitstop = Math.max(results.hitstop, res.hitstop);
            results.shake = Math.max(results.shake, res.shake);
          }
          fx.spawnMagicExplosion(pr.x, pr.y, pr.colorMain, pr.colorCore);
          pr.alive = false;
        }

        // Check projectile vs projectile clash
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
        ctx.save();
        const pulse = 1 + Math.sin(pr.life * 0.45) * 0.14;
        const r = pr.radius * pulse;

        // Outer glow
        const grad = ctx.createRadialGradient(pr.x, pr.y, r * 0.2, pr.x, pr.y, r * 1.9);
        grad.addColorStop(0, pr.colorCore);
        grad.addColorStop(0.45, pr.colorMain);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 1.9, 0, Math.PI * 2);
        ctx.fill();

        // Core orb
        ctx.fillStyle = pr.colorCore;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 0.65, 0, Math.PI * 2);
        ctx.fill();

        // Sure-hit aura ring
        if (pr.sureHit) {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, r * 1.25, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }
    }
  }

  SF.ProjectileManager = ProjectileManager;
})(window.StickFight);
