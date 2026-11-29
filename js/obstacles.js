window.StickFight = window.StickFight || {};

(function (SF) {
  /**
   * Destructible arena obstacles (Cars & Rocks) across the 2600px map.
   * Players can move past them freely in neutral, but getting slammed into them
   * (knockback or Gogo's Red Orb) deals crushing impact damage and shatters them!
   */
  class ObstacleManager {
    constructor(worldW, groundY) {
      this.worldW = worldW;
      this.groundY = groundY;
      this.list = [];
      this.reset();
    }

    reset() {
      const g = this.groundY;
      this.list = [
        { id: 'rock1', type: 'rock', x: 520, y: g, w: 78, h: 58, hp: 22, maxHp: 22, hitCooldown: 0, alive: true },
        { id: 'car1', type: 'car', x: 1080, y: g, w: 196, h: 86, hp: 36, maxHp: 36, color: '#3b82f6', hitCooldown: 0, alive: true },
        { id: 'rock2', type: 'rock', x: 1580, y: g, w: 72, h: 52, hp: 20, maxHp: 20, hitCooldown: 0, alive: true },
        { id: 'car2', type: 'car', x: 2000, y: g, w: 196, h: 86, hp: 36, maxHp: 36, color: '#10b981', hitCooldown: 0, alive: true },
        { id: 'rock3', type: 'rock', x: 2420, y: g, w: 72, h: 52, hp: 20, maxHp: 20, hitCooldown: 0, alive: true },
        { id: 'car3', type: 'car', x: 2920, y: g, w: 196, h: 86, hp: 36, maxHp: 36, color: '#ef4444', hitCooldown: 0, alive: true },
        { id: 'rock4', type: 'rock', x: 3480, y: g, w: 78, h: 58, hp: 22, maxHp: 22, hitCooldown: 0, alive: true },
      ];
    }

    /**
     * Checks if a fighter is touching an intact obstacle (used for Red Orb crushing & knockback slams).
     */
    findHitObstacle(x, y, margin = 22) {
      for (const ob of this.list) {
        if (!ob.alive) continue;
        const left = ob.x - ob.w * 0.5 - margin;
        const right = ob.x + ob.w * 0.5 + margin;
        if (x >= left && x <= right && y >= ob.y - ob.h - 24) {
          return ob;
        }
      }
      return null;
    }

    damageObstaclesInBox(box, dmg, fx) {
      if (!box) return;
      for (const ob of this.list) {
        if (!ob.alive || ob.hitCooldown > 0) continue;
        const left = ob.x - ob.w * 0.5;
        const right = ob.x + ob.w * 0.5;
        const top = ob.y - ob.h;
        if (box.x < right && box.x + box.w > left && box.y < ob.y && box.y + box.h > top) {
          this.damageObstacle(ob, dmg, fx);
        }
      }
    }

    damageObstacle(ob, dmg, fx) {
      if (!ob || !ob.alive) return;
      ob.hp -= dmg;
      ob.hitCooldown = 14;

      const color = ob.type === 'car' ? ob.color : '#94a3b8';
      for (let i = 0; i < 8; i++) {
        fx.particles.push({
          x: ob.x + (Math.random() - 0.5) * ob.w * 0.7,
          y: ob.y - Math.random() * ob.h,
          vx: (Math.random() - 0.5) * 9,
          vy: -3 - Math.random() * 6,
          size: 4 + Math.random() * 4,
          color: i % 2 === 0 ? color : '#cbd5e1',
          life: 0,
          maxLife: 22,
          gravity: 0.32,
          type: 'dust',
        });
      }

      if (ob.hp <= 0) {
        ob.alive = false;
        SF.Sound.shieldBreak();
        fx.spawnMagicExplosion(ob.x, ob.y - ob.h * 0.5, ob.type === 'car' ? '#f97316' : '#94a3b8', '#ffffff');
        fx.spawnText(ob.x, ob.y - ob.h - 16, ob.type === 'car' ? 'CARRO DESTRUÍDO!' : 'PEDRA QUEBRADA!', '#fb923c');
      }
    }

    update(p1, p2, fx, domains) {
      const results = { shake: 0, hitstop: 0 };

      for (const ob of this.list) {
        if (ob.hitCooldown > 0) ob.hitCooldown--;
      }

      // Check knockback slams for both fighters
      for (const fighter of [p1, p2]) {
        if (fighter.state !== 'HITSTUN' && fighter.state !== 'KNOCKDOWN') continue;
        if (Math.abs(fighter.vx) < 7.2) continue;

        const ob = this.findHitObstacle(fighter.x, fighter.y, 14);
        if (ob && ob.hitCooldown <= 0) {
          const slamDmg = ob.type === 'car' ? 10 : 8;
          fighter.hp = Math.max(0, fighter.hp - slamDmg);
          fighter.vx *= -0.38; // Bounce slightly off the car/rock
          fighter.vy = Math.min(fighter.vy, -4.5);
          fighter.grounded = false;

          this.damageObstacle(ob, 12, fx);
          SF.Sound.hit(true);
          fx.spawnHitSpark(fighter.x, fighter.y - 54, fighter.vx >= 0 ? 1 : -1, true);
          fx.spawnText(fighter.x, fighter.y - 134, `ESMAGADO! -${slamDmg}`, '#f97316');

          if (domains && domains.isClashing()) {
            domains.onFighterDamaged(fighter, slamDmg, fx);
          }

          if (fighter.hp <= 0) {
            fighter.state = 'KO';
            fighter.stateFrame = 0;
            SF.Sound.ko();
          }

          results.shake = Math.max(results.shake, 9);
          results.hitstop = Math.max(results.hitstop, 6);
        }
      }

      return results;
    }

    draw(ctx) {
      for (const ob of this.list) {
        if (!ob.alive) continue;
        ctx.save();
        if (ob.type === 'car') {
          this.drawCar(ctx, ob);
        } else {
          this.drawRock(ctx, ob);
        }
        ctx.restore();
      }
    }

    drawCar(ctx, ob) {
      const left = ob.x - ob.w * 0.5;
      const top = ob.y - ob.h;
      const dmgPct = ob.hp / ob.maxHp;
      const bodyTop = top + ob.h * 0.36;
      const bodyH = ob.h * 0.48;

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath();
      ctx.ellipse(ob.x, ob.y + 4, ob.w * 0.52, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Car lower chassis
      ctx.fillStyle = ob.color;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(left, bodyTop, ob.w, bodyH, 8);
      ctx.fill();
      ctx.stroke();

      // Metallic bumper & door seam
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ob.x, bodyTop + 3);
      ctx.lineTo(ob.x, bodyTop + bodyH - 4);
      ctx.stroke();

      // Cabin / roof
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(left + ob.w * 0.18, bodyTop + 2);
      ctx.lineTo(left + ob.w * 0.31, top + 2);
      ctx.lineTo(left + ob.w * 0.72, top + 2);
      ctx.lineTo(left + ob.w * 0.86, bodyTop + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Windows
      ctx.fillStyle = 'rgba(186, 230, 253, 0.6)';
      ctx.beginPath();
      ctx.moveTo(left + ob.w * 0.23, bodyTop - 1);
      ctx.lineTo(left + ob.w * 0.34, top + 7);
      ctx.lineTo(left + ob.w * 0.69, top + 7);
      ctx.lineTo(left + ob.w * 0.80, bodyTop - 1);
      ctx.closePath();
      ctx.fill();

      // Headlight & taillight
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(left + ob.w - 9, bodyTop + 8, 7, 10);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(left + 2, bodyTop + 8, 7, 10);

      // Wheels & rims
      for (const wx of [left + ob.w * 0.21, left + ob.w * 0.79]) {
        ctx.fillStyle = '#09090b';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(wx, ob.y - 14, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(wx, ob.y - 14, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cracks when damaged
      if (dmgPct < 0.7) {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ob.x - 16, top + 24);
        ctx.lineTo(ob.x, top + 34);
        ctx.lineTo(ob.x + 14, top + 26);
        ctx.stroke();
      }
    }

    drawRock(ctx, ob) {
      const left = ob.x - ob.w * 0.5;
      const dmgPct = ob.hp / ob.maxHp;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(ob.x, ob.y + 3, ob.w * 0.52, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(left, ob.y);
      ctx.lineTo(left + 8, ob.y - ob.h * 0.68);
      ctx.lineTo(ob.x - 6, ob.y - ob.h);
      ctx.lineTo(ob.x + ob.w * 0.34, ob.y - ob.h * 0.8);
      ctx.lineTo(left + ob.w, ob.y - ob.h * 0.35);
      ctx.lineTo(left + ob.w - 4, ob.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Highlight facet
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath();
      ctx.moveTo(left + 10, ob.y - ob.h * 0.62);
      ctx.lineTo(ob.x - 6, ob.y - ob.h + 3);
      ctx.lineTo(ob.x + 6, ob.y - ob.h * 0.45);
      ctx.closePath();
      ctx.fill();

      if (dmgPct < 0.7) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ob.x - 8, ob.y - ob.h * 0.7);
        ctx.lineTo(ob.x + 2, ob.y - ob.h * 0.35);
        ctx.lineTo(ob.x - 10, ob.y - ob.h * 0.15);
        ctx.stroke();
      }
    }
  }

  SF.ObstacleManager = ObstacleManager;
})(window.StickFight);
