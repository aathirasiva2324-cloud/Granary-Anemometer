/**
 * Performance-optimized, strictly 2D particle & visual effects system.
 * Uses a bounded particle cap to keep frame times smooth on desktop and mobile.
 */

const MAX_PARTICLES = 180;

export class VFXManager {
  constructor() {
    this.particles = [];
    this.rings = [];
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
  }

  _pushParticle(p) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  /**
   * Emits a small upward-and-outward dust/lift burst when the player jumps.
   * @param {number} x
   * @param {number} y
   * @param {number} [count=6]
   */
  emitJumpBurst(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this._pushParticle({
        kind: "dust",
        x: x + (Math.random() * 10 - 5),
        y: y - 1,
        vx: side * (18 + Math.random() * 34),
        vy: -24 - Math.random() * 34,
        gravity: 95,
        size: 1.8 + Math.random() * 1.8,
        color: i < 2 ? "#86fae7" : "#f5d68a",
        alpha: 0.72,
        life: 0.32 + Math.random() * 0.16,
        maxLife: 0.48,
      });
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} [count=7]
   */
  emitLandingDust(x, y, count = 7) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this._pushParticle({
        kind: "dust",
        x: x + (Math.random() * 14 - 7),
        y: y - 2,
        vx: side * (22 + Math.random() * 48),
        vy: -14 - Math.random() * 26,
        gravity: 45,
        size: 2.2 + Math.random() * 2.4,
        color: "#e6c785",
        alpha: 0.65,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} [count=9]
   * @param {string} [color="#fde047"]
   */
  emitSparks(x, y, count = 9, color = "#fde047") {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 65 + Math.random() * 115;
      this._pushParticle({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        gravity: 340,
        size: 2.2,
        color,
        alpha: 1,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
      });
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} [count=4]
   */
  emitSteam(x, y, count = 4) {
    for (let i = 0; i < count; i++) {
      this._pushParticle({
        kind: "steam",
        x: x + (Math.random() * 12 - 6),
        y,
        vx: Math.random() * 18 - 9,
        vy: -26 - Math.random() * 22,
        gravity: -12,
        size: 5 + Math.random() * 4,
        color: "#cbd5e1",
        alpha: 0.34,
        life: 0.75 + Math.random() * 0.4,
        maxLife: 1.15,
      });
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} [count=6]
   */
  emitGrainBurst(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      this._pushParticle({
        kind: "grain",
        x: x + (Math.random() * 24 - 12),
        y,
        vx: Math.random() * 70 - 35,
        vy: -55 - Math.random() * 65,
        gravity: 260,
        size: 2.4 + Math.random() * 1.4,
        color: "#f5d68a",
        alpha: 0.9,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
      });
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} vx
   * @param {number} vy
   */
  emitWindStreak(x, y, vx, vy) {
    this._pushParticle({
      kind: "wind",
      x,
      y,
      vx,
      vy,
      gravity: 0,
      size: 10 + Math.random() * 10,
      color: "#5eead4",
      alpha: 0.42,
      life: 0.45,
      maxLife: 0.45,
    });
  }

  /**
   * Emits a subtle floating reward-collection animation (golden motes + soft ring).
   * @param {number} x
   * @param {number} y
   */
  emitRewardCollect(x, y) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius: 34,
      color: "#f5d68a",
      life: 0.38,
      maxLife: 0.38,
    });
    for (let i = 0; i < 8; i++) {
      this._pushParticle({
        kind: "dust",
        x: x + (Math.random() * 18 - 9),
        y: y + (Math.random() * 8 - 4),
        vx: Math.random() * 26 - 13,
        vy: -42 - Math.random() * 32,
        gravity: -8,
        size: 2 + Math.random() * 1.6,
        color: i % 2 === 0 ? "#f5d68a" : "#86fae7",
        alpha: 0.9,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65,
      });
    }
  }

  /**
   * Emits a sharp crimson shockwave and sparks when the player takes damage.
   * @param {number} x
   * @param {number} y
   */
  emitDamageImpact(x, y) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius: 48,
      color: "#f87171",
      life: 0.36,
      maxLife: 0.36,
    });
    this.emitSparks(x, y, 14, "#f87171");
    this.emitSparks(x, y, 6, "#fde047");
  }

  /**
   * Emits a celebratory double-ring and rising spark burst when completing a level.
   * @param {number} x
   * @param {number} y
   */
  emitLevelComplete(x, y) {
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius: 68,
      color: "#86fae7",
      life: 0.55,
      maxLife: 0.55,
    });
    this.rings.push({
      x,
      y,
      radius: 6,
      maxRadius: 46,
      color: "#f5d68a",
      life: 0.42,
      maxLife: 0.42,
    });
    this.emitSparks(x, y, 18, "#86fae7");
    this.emitSparks(x, y, 12, "#f5d68a");
  }

  /**
   * @param {number} x
   * @param {number} y
   */
  emitPuzzleSuccess(x, y) {
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius: 56,
      color: "#5eead4",
      life: 0.48,
      maxLife: 0.48,
    });
    this.emitSparks(x, y, 16, "#5eead4");
    this.emitSparks(x, y, 8, "#f5d68a");
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "steam") {
        p.size += dt * 7;
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = 10 + (r.maxRadius - 10) * progress;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.alpha * ratio;

      if (p.kind === "wind") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        const len = Math.hypot(p.vx, p.vy) || 1;
        ctx.lineTo(p.x - (p.vx / len) * p.size, p.y - (p.vy / len) * p.size);
        ctx.stroke();
      } else if (p.kind === "spark") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.kind === "steam" || p.kind === "dust") {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.75);
      }
    }

    for (const r of this.rings) {
      const ratio = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
