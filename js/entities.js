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
   * Persistent Arena Entity system:
   * - Kashimo's Lightning Staff (kashimoStaff)
   * - Choso's Compressed Blood Orbs (bloodOrb) & Supernova detonations
   * - Hakari's Train Doors (trainDoors)
   */
  class EntityManager {
    constructor() {
      this.list = [];
    }

    clear() {
      this.list.length = 0;
    }

    countByType(owner, type) {
      let c = 0;
      for (const e of this.list) {
        if (e.owner === owner && e.type === type && e.alive) c++;
      }
      return c;
    }

    getByType(owner, type) {
      return this.list.filter((e) => e.owner === owner && e.type === type && e.alive);
    }

    spawnStaff(owner, targetX, groundY) {
      // Max 1 active staff per owner
      for (const e of this.list) {
        if (e.owner === owner && e.type === 'kashimoStaff') {
          e.alive = false;
        }
      }
      const x = Math.max(owner.stageLeft + 24, Math.min(owner.stageRight - 24, targetX));
      this.list.push({
        owner,
        type: 'kashimoStaff',
        x,
        y: groundY,
        w: 22,
        h: 82,
        hp: 16,
        maxHp: 16,
        life: 0,
        maxLife: 480, // 8 seconds
        arcCooldown: 0,
        arcVisualFrames: 0,
        alive: true,
      });
      return true;
    }

    spawnBloodOrb(owner, x, y, opponent = null) {
      const orbs = this.getByType(owner, 'bloodOrb');
      if (orbs.length >= 3) return false;

      let safeX = Math.max(owner.stageLeft + 28, Math.min(owner.stageRight - 28, x));
      // Prevent placing blood orb directly inside opponent's hurtbox
      if (opponent) {
        const hurt = opponent.getHurtbox();
        if (safeX >= hurt.x - 16 && safeX <= hurt.x + hurt.w + 16) {
          safeX = safeX <= opponent.x ? hurt.x - 24 : hurt.x + hurt.w + 24;
          safeX = Math.max(owner.stageLeft + 28, Math.min(owner.stageRight - 28, safeX));
        }
      }

      this.list.push({
        owner,
        type: 'bloodOrb',
        x: safeX,
        y,
        w: 28,
        h: 28,
        hp: 10,
        maxHp: 10,
        life: 0,
        maxLife: 600, // 10 seconds
        detonating: false,
        detonateTimer: 0,
        alive: true,
      });
      return true;
    }

    triggerSupernova(owner, fx) {
      const orbs = this.getByType(owner, 'bloodOrb').filter((o) => !o.detonating);
      if (orbs.length === 0) return false;
      for (const o of orbs) {
        o.detonating = true;
        o.detonateTimer = 12; // 12-frame visual warning before explosion!
        if (fx) fx.spawnText(o.x, o.y - 26, 'SUPERNOVA!', '#dc2626');
      }
      return true;
    }

    spawnTrainDoors(owner, x, groundY) {
      this.list.push({
        owner,
        type: 'trainDoors',
        x: Math.max(owner.stageLeft + 40, Math.min(owner.stageRight - 40, x)),
        y: groundY,
        w: 76,
        h: 112,
        hp: 999,
        maxHp: 999,
        life: 0,
        maxLife: 34,
        hasHit: false,
        alive: true,
      });
      return true;
    }

    update(p1, p2, fx, projectiles, domains) {
      const results = { hitstop: 0, shake: 0 };
      // Track Supernova hits per target this frame for progressive damage scaling (100%, 60%, 35%)
      const supernovaHits = new Map();

      for (let i = this.list.length - 1; i >= 0; i--) {
        const e = this.list[i];
        e.life++;
        const target = e.owner === p1 ? p2 : p1;

        if (e.type === 'kashimoStaff') {
          if (e.arcCooldown > 0) e.arcCooldown--;
          if (e.arcVisualFrames > 0) e.arcVisualFrames--;
        }

        // Choso Supernova countdown & detonation
        if (e.type === 'bloodOrb' && e.detonating) {
          e.detonateTimer--;
          if (e.detonateTimer <= 0) {
            e.alive = false;
            const radius = 85;
            if (fx) {
              fx.spawnMagicExplosion(e.x, e.y, '#dc2626', '#450a0a');
              fx.rings.push({ x: e.x, y: e.y, r: 10, maxR: radius, alpha: 1, color: '#ef4444', lineWidth: 5, life: 0, maxLife: 14 });
            }
            SF.Sound.hit(true);
            results.shake = Math.max(results.shake, 7);

            if (target.state !== 'KO') {
              const hurt = target.getHurtbox();
              const cx = hurt.x + hurt.w * 0.5;
              const cy = hurt.y + hurt.h * 0.5;
              if (Math.hypot(cx - e.x, cy - e.y) <= radius + 18) {
                const count = supernovaHits.get(target.id) || 0;
                supernovaHits.set(target.id, count + 1);
                const mult = count === 0 ? 1.0 : (count === 1 ? 0.6 : 0.35);
                const dmg = Math.max(1, Math.round(10 * mult));
                const res = target.receiveHit({
                  damage: dmg,
                  hitstun: count === 0 ? 20 : 8,
                  blockstun: 10,
                  hitstop: 5,
                  knockbackX: (cx >= e.x ? 1 : -1) * 7.5,
                  knockbackY: -3.5,
                  heavy: count === 0,
                  hitLevel: 'mid',
                  isMagic: true,
                  appliesPoison: true,
                }, e.owner, fx, false);
                if (res) {
                  results.hitstop = Math.max(results.hitstop, res.hitstop);
                  results.shake = Math.max(results.shake, res.shake);
                }
              }
            }
            if (domains) {
              const expBox = { x: e.x - radius, y: e.y - radius, w: radius * 2, h: radius * 2 };
              domains.tryHitClosedBarrier(e.owner, expBox, { damage: 10, heavy: true }, fx);
            }
          }
        }

        // Hakari Train Doors active clamp at frame 6..18
        if (e.type === 'trainDoors' && !e.hasHit && e.life >= 6 && e.life <= 18 && target.state !== 'KO') {
          const doorBox = { x: e.x - e.w * 0.5, y: e.y - e.h, w: e.w, h: e.h };
          if (boxesOverlap(doorBox, target.getHurtbox())) {
            e.hasHit = true;
            const res = target.receiveHit({
              damage: 8,
              hitstun: 18,
              blockstun: 10,
              hitstop: 6,
              knockbackX: 0,
              knockbackY: 0,
              heavy: false,
              hitLevel: 'mid',
              isMagic: true,
            }, e.owner, fx, false);
            if (res) {
              results.hitstop = Math.max(results.hitstop, res.hitstop);
              results.shake = Math.max(results.shake, res.shake);
            }
            SF.Sound.block();
          }
        }

        // Destructible entities (Kashimo Staff, Choso Blood Orbs)
        if (e.alive && (e.type === 'kashimoStaff' || (e.type === 'bloodOrb' && !e.detonating))) {
          const hurtbox = e.type === 'kashimoStaff'
            ? { x: e.x - e.w * 0.5, y: e.y - e.h, w: e.w, h: e.h }
            : { x: e.x - e.w * 0.5, y: e.y - e.h * 0.5, w: e.w, h: e.h };

          const enemyHit = target.getActiveHit();
          if (enemyHit && boxesOverlap(hurtbox, enemyHit.box)) {
            e.hp -= enemyHit.hitData.damage || 6;
            if (fx) fx.spawnHitSpark(e.x, hurtbox.y + hurtbox.h * 0.5, target.facing, false);
            if (e.hp <= 0) {
              e.alive = false;
              SF.Sound.shieldBreak();
              if (fx) fx.spawnMagicExplosion(e.x, hurtbox.y + hurtbox.h * 0.5, e.type === 'kashimoStaff' ? '#22d3ee' : '#dc2626', '#09090b');
            }
          }

          if (e.alive && projectiles) {
            for (const pr of projectiles.list) {
              if (!pr.alive || pr.owner === e.owner) continue;
              const prBox = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
              if (boxesOverlap(hurtbox, prBox)) {
                e.hp -= pr.damage || 8;
                if (!pr.piercesLower && !pr.isUltimate) pr.alive = false;
                if (e.hp <= 0) {
                  e.alive = false;
                  SF.Sound.shieldBreak();
                  if (fx) fx.spawnMagicExplosion(e.x, hurtbox.y + hurtbox.h * 0.5, e.type === 'kashimoStaff' ? '#22d3ee' : '#dc2626', '#ffffff');
                }
                break;
              }
            }
          }
        }

        if (!e.alive || e.life >= e.maxLife) {
          this.list.splice(i, 1);
        }
      }

      return results;
    }

    draw(ctx, showDebug = false) {
      for (const e of this.list) {
        ctx.save();
        if (e.type === 'kashimoStaff') {
          // Draw Lightning Staff planted vertically
          ctx.strokeStyle = '#67e8f9';
          ctx.shadowColor = '#22d3ee';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x, e.y - e.h);
          ctx.stroke();

          ctx.fillStyle = '#083344';
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(e.x, e.y - e.h, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Arc discharge line between Kashimo and Staff
          if (e.arcVisualFrames > 0) {
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(e.owner.x, e.owner.y - 62);
            const steps = 6;
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              const px = e.owner.x + (e.x - e.owner.x) * t;
              const py = (e.owner.y - 62) + ((e.y - 46) - (e.owner.y - 62)) * t + (Math.random() - 0.5) * 20;
              ctx.lineTo(px, py);
            }
            ctx.lineTo(e.x, e.y - 46);
            ctx.stroke();
          }
        } else if (e.type === 'bloodOrb') {
          const pulse = e.detonating ? (1 + Math.sin(e.life * 1.1) * 0.28) : (1 + Math.sin(e.life * 0.18) * 0.08);
          const r = 13 * pulse;
          if (e.detonating) {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, 85, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          const g = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, r + 6);
          g.addColorStop(0, '#fca5a5');
          g.addColorStop(0.5, '#b91c1c');
          g.addColorStop(1, 'rgba(69, 10, 10, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(e.x, e.y, r + 6, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.type === 'trainDoors') {
          const closePct = e.life < 10 ? e.life / 10 : (e.life > 24 ? (34 - e.life) / 10 : 1);
          const gap = (1 - closePct) * 32;
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2.5;
          // Left door
          ctx.fillRect(e.x - e.w * 0.5 - gap, e.y - e.h, e.w * 0.48, e.h);
          ctx.strokeRect(e.x - e.w * 0.5 - gap, e.y - e.h, e.w * 0.48, e.h);
          // Right door
          ctx.fillRect(e.x + e.w * 0.02 + gap, e.y - e.h, e.w * 0.48, e.h);
          ctx.strokeRect(e.x + e.w * 0.02 + gap, e.y - e.h, e.w * 0.48, e.h);
        }

        if (showDebug) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(e.x - e.w * 0.5, e.y - e.h, e.w, e.h);
        }
        ctx.restore();
      }
    }
  }

  SF.EntityManager = EntityManager;
})(window.StickFight);
