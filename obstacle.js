import { intersects } from "../engine/collision.js";

const INK = "#0c1017";

export const HOPPER_STATES = Object.freeze({
  IDLE: "IDLE",
  WARNING: "WARNING",
  ACTIVE: "ACTIVE",
});

/**
 * Granary hazards: static & periodic clogged auger hoppers, shredder troughs, and patrolling mill blades.
 */
export class Obstacle {
  /**
   * @param {{
   *   type: "spikes" | "blade" | "auger_hopper",
   *   x: number,
   *   y: number,
   *   width: number,
   *   height: number,
   *   mode?: "static" | "periodic",
   *   idleDuration?: number,
   *   warningDuration?: number,
   *   activeDuration?: number,
   *   initialOffset?: number,
   *   rangeX?: number,
   *   rangeY?: number,
   *   speed?: number
   * }} cfg
   */
  constructor(cfg) {
    this.type = cfg.type;
    this.originX = cfg.x;
    this.originY = cfg.y;
    this.x = cfg.x;
    this.y = cfg.y;
    this.width = cfg.width;
    this.height = cfg.height;

    // Patrolling blade properties
    this.rangeX = cfg.rangeX ?? 0;
    this.rangeY = cfg.rangeY ?? 0;
    this.speed = cfg.speed ?? 1.8;
    this.phase = 0;
    this.spin = 0;
    this.idlePhase = Math.random() * Math.PI * 2;

    // Clogged auger hopper properties
    this.mode = cfg.mode ?? "static";
    this.idleDuration = cfg.idleDuration ?? 2.2;
    this.warningDuration = cfg.warningDuration ?? 1.0;
    this.activeDuration = cfg.activeDuration ?? 1.6;
    this.cycleTime = cfg.initialOffset ?? 0;
    this.hopperState =
      this.mode === "static" ? HOPPER_STATES.ACTIVE : HOPPER_STATES.IDLE;
    this.augerScroll = 0;
    this.grainParticles = this._createGrainParticles(10);
    if (this.mode === "periodic") {
      this._syncPeriodicState();
    }
  }

  _createGrainParticles(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        rx: (i + 0.5) / count,
        ry: Math.random(),
        size: 2 + Math.random() * 1.8,
        speed: 0.7 + Math.random() * 0.8,
      });
    }
    return list;
  }

  _syncPeriodicState() {
    const total = this.idleDuration + this.warningDuration + this.activeDuration;
    const t = ((this.cycleTime % total) + total) % total;
    if (t < this.idleDuration) {
      this.hopperState = HOPPER_STATES.IDLE;
    } else if (t < this.idleDuration + this.warningDuration) {
      this.hopperState = HOPPER_STATES.WARNING;
    } else {
      this.hopperState = HOPPER_STATES.ACTIVE;
    }
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    this.idlePhase += dt * 3.0;

    if (this.type === "blade") {
      this.phase += dt * this.speed;
      this.spin += dt * (6.2 + 1.4 * Math.cos(this.phase));
      const t = (Math.sin(this.phase) + 1) * 0.5;
      this.x = this.originX + this.rangeX * t;
      this.y = this.originY + this.rangeY * t + Math.sin(this.idlePhase * 1.5) * 0.8;
    } else if (this.type === "auger_hopper") {
      if (this.rangeX > 0 || this.rangeY > 0) {
        this.phase += dt * this.speed;
        const t = (Math.sin(this.phase) + 1) * 0.5;
        this.x = this.originX + this.rangeX * t;
        this.y = this.originY + this.rangeY * t;
      }

      if (this.mode === "periodic") {
        this.cycleTime += dt;
        this._syncPeriodicState();
      }

      if (this.hopperState === HOPPER_STATES.ACTIVE) {
        this.augerScroll = (this.augerScroll + dt * 52) % 18;
        for (const g of this.grainParticles) {
          g.ry -= dt * g.speed * 1.4;
          if (g.ry < 0) g.ry = 1;
        }
      } else if (this.hopperState === HOPPER_STATES.WARNING) {
        this.augerScroll = (this.augerScroll + dt * 10) % 18;
        for (const g of this.grainParticles) {
          g.ry -= dt * g.speed * 0.35;
          if (g.ry < 0) g.ry = 1;
        }
      } else {
        // Gentle mechanical creep & settling grain during IDLE
        this.augerScroll = (this.augerScroll + dt * 3.5) % 18;
        for (let i = 0; i < this.grainParticles.length; i++) {
          const g = this.grainParticles[i];
          g.ry = 0.45 + 0.25 * Math.sin(this.idlePhase + i * 0.9);
        }
      }
    }
  }

  /**
   * Returns true if the obstacle is currently hazardous and intersects the player.
   * @param {{ x: number, y: number, width: number, height: number }} player
   */
  hits(player) {
    if (this.type === "auger_hopper" && this.hopperState !== HOPPER_STATES.ACTIVE) {
      return false;
    }

    const hitbox = {
      x: this.x + 3,
      y: this.y + 3,
      width: Math.max(4, this.width - 6),
      height: Math.max(4, this.height - 6),
    };
    return intersects(player, hitbox);
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();
    if (this.type === "auger_hopper") {
      this._renderAugerHopper(ctx);
    } else if (this.type === "spikes") {
      this._renderSpikes(ctx);
    } else if (this.type === "blade") {
      this._renderBlade(ctx);
    }
    ctx.restore();
  }

  _renderAugerHopper(ctx) {
    const { x, y, width, height } = this;
    const isActive = this.hopperState === HOPPER_STATES.ACTIVE;
    const isWarning = this.hopperState === HOPPER_STATES.WARNING;

    // Guide rail if this is a moving auger hopper
    if (this.rangeX > 0 || this.rangeY > 0) {
      const railY = this.originY + height - 2;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(this.originX, railY);
      ctx.lineTo(this.originX + this.rangeX + width, railY);
      ctx.stroke();
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Subtle mechanical vibration during warning/active
    const jitterX = isWarning ? Math.sin(this.cycleTime * 45) * 1.3 : 0;
    const hx = x + jitterX;

    // Subtle ground contact shadow beneath moving/patrolling hoppers
    if (this.rangeX > 0 || this.rangeY > 0) {
      ctx.fillStyle = "rgba(6, 10, 18, 0.28)";
      ctx.beginPath();
      ctx.ellipse(hx + width * 0.5, y + height + 1, width * 0.48, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Steel hopper funnel body
    ctx.fillStyle = "#263144";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(hx, y + 6, width, height - 6);
    ctx.strokeRect(hx, y + 6, width, height - 6);

    // Hazard chevron stripe along bottom housing
    ctx.fillStyle = "#111827";
    ctx.fillRect(hx + 2, y + height - 7, width - 4, 5);
    ctx.fillStyle = isActive ? "#ef4444" : "#eab308";
    for (let sx = hx + 4; sx < hx + width - 8; sx += 14) {
      ctx.fillRect(sx, y + height - 6, 7, 3);
    }

    // Rotating helical auger screw inside the trough
    const screwY = y + height * 0.52;
    ctx.fillStyle = "#161d29";
    ctx.fillRect(hx + 4, screwY - 5, width - 8, 10);

    ctx.strokeStyle = isActive ? "#fca5a5" : "#94a3b8";
    ctx.lineWidth = 2.5;
    for (let ax = hx + 4 + this.augerScroll; ax < hx + width - 6; ax += 18) {
      ctx.beginPath();
      ctx.moveTo(ax, screwY + 5);
      ctx.lineTo(ax + 9, screwY - 5);
      ctx.stroke();
    }

    // Churning grain mound & flying kernels when warning/active
    ctx.fillStyle = isActive ? "#f5d68a" : "#b77936";
    for (const g of this.grainParticles) {
      const gx = hx + 6 + g.rx * (width - 12);
      const gy = isActive
        ? y - 6 + g.ry * (height * 0.75)
        : y + 7 + g.ry * 6;
      ctx.fillRect(gx, gy, g.size, g.size);
    }

    // Exposed auger teeth when ACTIVE vs closed safety grate when IDLE
    if (isActive) {
      const toothW = 14;
      const count = Math.max(2, Math.floor(width / toothW));
      const actualW = width / count;
      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < count; i++) {
        const tx = hx + i * actualW;
        ctx.beginPath();
        ctx.moveTo(tx, y + 8);
        ctx.lineTo(tx + actualW * 0.5, y);
        ctx.lineTo(tx + actualW, y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Closed safety shutter grate
      ctx.fillStyle = isWarning ? "#78350f" : "#334155";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(hx + 2, y + 4, width - 4, 5);
      ctx.strokeRect(hx + 2, y + 4, width - 4, 5);
    }

    // Periodic warning/status beacon on left flange
    if (this.mode === "periodic") {
      const blinkOn = isWarning && Math.floor(this.cycleTime * 10) % 2 === 0;
      const idleGlow = 0.65 + 0.35 * Math.sin(this.idlePhase * 1.6);
      ctx.fillStyle = isActive
        ? "#ef4444"
        : isWarning
        ? blinkOn
          ? "#fbbf24"
          : "#78350f"
        : `rgba(34, 197, 94, ${idleGlow})`;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx + 8, y + 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isWarning) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "bold 9px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText("JAM!", hx + width * 0.5, y - 5);
      }
    }
  }

  _renderSpikes(ctx) {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(this.x, this.y + this.height - 5, this.width, 5);
    ctx.fillStyle = "#eab308";
    for (let sx = this.x + 2; sx < this.x + this.width - 6; sx += 12) {
      ctx.fillRect(sx, this.y + this.height - 4, 6, 3);
    }

    const toothWidth = 14;
    const count = Math.max(1, Math.floor(this.width / toothWidth));
    const actualToothW = this.width / count;

    for (let i = 0; i < count; i++) {
      const tx = this.x + i * actualToothW;
      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tx, this.y + this.height - 4);
      ctx.lineTo(tx + actualToothW * 0.5, this.y);
      ctx.lineTo(tx + actualToothW, this.y + this.height - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  _renderBlade(ctx) {
    if (this.rangeX > 0 || this.rangeY > 0) {
      const rStartX = this.originX + this.width * 0.5;
      const rStartY = this.originY + this.height * 0.5;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(rStartX, rStartY);
      ctx.lineTo(rStartX + this.rangeX, rStartY + this.rangeY);
      ctx.stroke();
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const cx = this.x + this.width * 0.5;
    const cy = this.y + this.height * 0.5;
    const r = Math.min(this.width, this.height) * 0.5;

    // Subtle shadow beneath moving rotary blade
    ctx.fillStyle = "rgba(6, 10, 18, 0.28)";
    ctx.beginPath();
    ctx.ellipse(cx, this.y + this.height + 6, r * 0.85, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, cy);
    ctx.rotate(this.spin);

    ctx.fillStyle = "#e11d48";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-3, -r * 0.4);
      ctx.lineTo(0, -r - 2);
      ctx.lineTo(3, -r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e2a442";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Directional wind-duct / updraft zone.
 */
export class WindZone {
  /**
   * @param {{ id?: string, x: number, y: number, width: number, height: number, forceX?: number, forceY?: number, active?: boolean }} cfg
   */
  constructor(cfg) {
    this.id = cfg.id ?? null;
    this.x = cfg.x;
    this.y = cfg.y;
    this.width = cfg.width;
    this.height = cfg.height;
    this.forceX = cfg.forceX ?? 0;
    this.forceY = cfg.forceY ?? 0;
    this.active = cfg.active ?? true;
    this.streamPhase = 0;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    if (this.active) {
      this.streamPhase = (this.streamPhase + dt * 110) % 40;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();
    if (!this.active) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(this.x, this.y, this.width, this.height);
      ctx.restore();
      return;
    }

    ctx.fillStyle = "rgba(94, 234, 212, 0.08)";
    ctx.fillRect(this.x, this.y, this.width, this.height);

    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 1.5;

    if (this.forceY < 0) {
      const cols = Math.max(2, Math.floor(this.width / 22));
      for (let i = 0; i < cols; i++) {
        const sx = this.x + ((i + 0.5) * this.width) / cols;
        for (let sy = this.y + this.height - this.streamPhase; sy > this.y; sy -= 40) {
          const topY = Math.max(this.y, sy - 16);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, topY);
          ctx.stroke();
        }
      }
    } else if (this.forceX !== 0) {
      const dir = Math.sign(this.forceX);
      const rows = Math.max(2, Math.floor(this.height / 24));
      for (let i = 0; i < rows; i++) {
        const sy = this.y + ((i + 0.5) * this.height) / rows;
        const offset = dir > 0 ? this.streamPhase : 40 - this.streamPhase;
        for (let sx = this.x + offset; sx < this.x + this.width - 10; sx += 40) {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 16, sy);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }
}
