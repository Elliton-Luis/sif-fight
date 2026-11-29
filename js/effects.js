window.StickFight = window.StickFight || {};

(function (SF) {
  class EffectsManager {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.afterimages = [];
      this.texts = [];
      this.trails = [];
      this.bolts = [];
      this.screenFlash = null;
    }

    clear() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.afterimages.length = 0;
      this.texts.length = 0;
      this.trails.length = 0;
      this.bolts.length = 0;
      this.screenFlash = null;
    }

    spawnKokusen(x, y) {
      // Iconic Jujutsu Kaisen Black Flash: black core + crimson jagged lightning + screen flash
      this.screenFlash = { color: 'rgba(220, 38, 38, 0.34)', life: 0, maxLife: 10 };

      this.rings.push({
        x,
        y,
        r: 10,
        maxR: 135,
        alpha: 1,
        color: '#ef4444',
        lineWidth: 10,
        life: 0,
        maxLife: 18,
      });
      this.rings.push({
        x,
        y,
        r: 6,
        maxR: 95,
        alpha: 1,
        color: '#09090b',
        lineWidth: 12,
        life: 0,
        maxLife: 14,
      });

      // Jagged black-and-red lightning bolts radiating outward
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
        const pts = [{ x, y }];
        let cx = x;
        let cy = y;
        const segs = 5;
        for (let s = 1; s <= segs; s++) {
          const step = 18 + Math.random() * 18;
          const jitter = (Math.random() - 0.5) * 0.85;
          cx += Math.cos(angle + jitter) * step;
          cy += Math.sin(angle + jitter) * step;
          pts.push({ x: cx, y: cy });
        }
        this.bolts.push({
          points: pts,
          life: 0,
          maxLife: 14 + Math.floor(Math.random() * 6),
        });
      }

      // Dark & crimson sparks
      for (let i = 0; i < 24; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 6 + Math.random() * 14;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 4,
          color: i % 2 === 0 ? '#dc2626' : '#09090b',
          life: 0,
          maxLife: 14 + Math.floor(Math.random() * 10),
          gravity: 0.14,
          type: 'spark',
        });
      }

      this.spawnText(x, y - 56, '⚡ KOKUSEN! 2.5x', '#ef4444');
    }

    spawnMagicExplosion(x, y, colorMain, colorCore) {
      this.rings.push({
        x,
        y,
        r: 8,
        maxR: 68,
        alpha: 1,
        color: colorMain,
        lineWidth: 6,
        life: 0,
        maxLife: 14,
      });
      for (let i = 0; i < 18; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 9;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 4,
          color: i % 3 === 0 ? colorCore : colorMain,
          life: 0,
          maxLife: 12 + Math.floor(Math.random() * 10),
          gravity: 0.08,
          type: 'spark',
        });
      }
    }

    spawnHitSpark(x, y, dir, heavy = false) {
      const count = heavy ? 24 : 13;
      const colorMain = heavy ? '#fb923c' : '#fde047';
      const colorHot = '#ffffff';

      this.rings.push({
        x,
        y,
        r: 6,
        maxR: heavy ? 76 : 44,
        alpha: 1,
        color: colorMain,
        lineWidth: heavy ? 5.5 : 3.2,
        life: 0,
        maxLife: heavy ? 14 : 9,
      });

      if (heavy) {
        // Secondary crisp white inner shockwave ring for weighty impact
        this.rings.push({
          x,
          y,
          r: 4,
          maxR: 46,
          alpha: 0.95,
          color: colorHot,
          lineWidth: 3.5,
          life: 0,
          maxLife: 8,
        });
      }

      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * (heavy ? 2.2 : 1.9);
        const baseAngle = dir >= 0 ? 0 : Math.PI;
        const angle = baseAngle + spread;
        const speed = (heavy ? 8.5 : 5.2) + Math.random() * (heavy ? 13 : 8);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - Math.random() * 2,
          size: (heavy ? 4.4 : 3.0) + Math.random() * 2.5,
          len: (heavy ? 22 : 13) + Math.random() * 12,
          color: i % 3 === 0 ? colorHot : colorMain,
          life: 0,
          maxLife: (heavy ? 12 : 10) + Math.floor(Math.random() * 8),
          gravity: 0.2,
          type: 'spark',
        });
      }
    }

    spawnBlockSpark(x, y, dir) {
      this.rings.push({
        x,
        y,
        r: 8,
        maxR: 42,
        alpha: 1,
        color: '#60a5fa',
        lineWidth: 4,
        life: 0,
        maxLife: 10,
      });

      for (let i = 0; i < 8; i++) {
        const angle = (Math.random() - 0.5) * Math.PI * 1.3 + (dir >= 0 ? 0 : Math.PI);
        const speed = 3 + Math.random() * 5;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3,
          len: 9,
          color: i % 2 === 0 ? '#e0f2fe' : '#38bdf8',
          life: 0,
          maxLife: 9 + Math.floor(Math.random() * 5),
          gravity: 0.1,
          type: 'spark',
        });
      }
    }

    spawnDust(x, y, dir = 0, count = 6) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y - Math.random() * 6,
          vx: -dir * (1.2 + Math.random() * 2.6) + (Math.random() - 0.5) * 1.8,
          vy: -0.6 - Math.random() * 1.8,
          size: 4 + Math.random() * 5,
          color: 'rgba(203, 213, 225, 0.55)',
          life: 0,
          maxLife: 16 + Math.floor(Math.random() * 10),
          gravity: -0.02,
          type: 'dust',
        });
      }
    }

    spawnAfterimage(joints, color) {
      // Shallow copy of joint points
      const copy = {};
      for (const k in joints) {
        copy[k] = { x: joints[k].x, y: joints[k].y };
      }
      this.afterimages.push({
        joints: copy,
        color,
        life: 0,
        maxLife: 10,
      });
    }

    spawnTrail(p1, p2, color) {
      this.trails.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        color,
        life: 0,
        maxLife: 7,
      });
    }

    spawnText(x, y, text, color = '#fde047') {
      this.texts.push({
        x,
        y,
        vy: -1.4,
        text,
        color,
        life: 0,
        maxLife: 34,
      });
    }

    update() {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.94;
        if (p.life >= p.maxLife) this.particles.splice(i, 1);
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life++;
        const t = r.life / r.maxLife;
        r.r = r.maxR * (1 - Math.pow(1 - t, 3));
        r.alpha = 1 - t;
        if (r.life >= r.maxLife) this.rings.splice(i, 1);
      }

      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        const a = this.afterimages[i];
        a.life++;
        if (a.life >= a.maxLife) this.afterimages.splice(i, 1);
      }

      for (let i = this.trails.length - 1; i >= 0; i--) {
        const tr = this.trails[i];
        tr.life++;
        if (tr.life >= tr.maxLife) this.trails.splice(i, 1);
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const tx = this.texts[i];
        tx.life++;
        tx.y += tx.vy;
        tx.vy *= 0.92;
        if (tx.life >= tx.maxLife) this.texts.splice(i, 1);
      }

      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].life++;
        if (this.bolts[i].life >= this.bolts[i].maxLife) this.bolts.splice(i, 1);
      }

      if (this.screenFlash) {
        this.screenFlash.life++;
        if (this.screenFlash.life >= this.screenFlash.maxLife) this.screenFlash = null;
      }
    }

    draw(ctx) {
      // Kokusen / Domain screen flash
      if (this.screenFlash) {
        const t = 1 - this.screenFlash.life / this.screenFlash.maxLife;
        ctx.save();
        ctx.globalAlpha = t;
        ctx.fillStyle = this.screenFlash.color;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      }

      // Black Flash jagged lightning bolts
      for (const b of this.bolts) {
        const t = 1 - b.life / b.maxLife;
        ctx.save();
        ctx.globalAlpha = t;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Outer crimson glow
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 8 * t;
        ctx.beginPath();
        ctx.moveTo(b.points[0].x, b.points[0].y);
        for (let i = 1; i < b.points.length; i++) ctx.lineTo(b.points[i].x, b.points[i].y);
        ctx.stroke();
        // Inner pitch-black core
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 3.5 * t;
        ctx.stroke();
        ctx.restore();
      }
      // Dash afterimages
      for (const a of this.afterimages) {
        const alpha = (1 - a.life / a.maxLife) * 0.34;
        ctx.save();
        ctx.globalAlpha = alpha;
        SF.Poses.drawSkeleton(ctx, a.joints, a.color, 6, true);
        ctx.restore();
      }

      // Limb motion trails
      for (const tr of this.trails) {
        const t = 1 - tr.life / tr.maxLife;
        ctx.save();
        ctx.globalAlpha = t * 0.55;
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = 8 * t;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Shockwave rings
      for (const r of this.rings) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.alpha);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * r.alpha;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Sparks & dust
      for (const p of this.particles) {
        const t = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, t);
        if (p.type === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * t;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 1.4, p.y - p.vy * 1.4);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.2 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Floating combat callouts (COUNTER!, GUARD!, etc.)
      for (const tx of this.texts) {
        const t = 1 - tx.life / tx.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.font = 'italic 900 16px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#000';
        ctx.fillText(tx.text, tx.x + 2, tx.y + 2);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }
    }
  }

  SF.EffectsManager = EffectsManager;
})(window.StickFight);
