import { pointInCircle } from "../engine/collision.js";

const INTERACT_RANGE = 96;
const INK = "#0c1017";

/**
 * Reusable 2D mechanical switches and elevator control consoles.
 */
export class Interactable {
  /**
   * @param {{
   *   id: string,
   *   type: "switch" | "elevator_control",
   *   x: number,
   *   y: number,
   *   label?: string,
   *   active?: boolean,
   *   targetWindZoneId?: string,
   *   targetPlatformId?: string
   * }} cfg
   */
  constructor(cfg) {
    this.id = cfg.id;
    this.type = cfg.type;
    this.x = cfg.x;
    this.y = cfg.y;
    this.width = 28;
    this.height = 36;
    this.label = cfg.label ?? (cfg.type === "elevator_control" ? "LIFT" : "DUCT");
    this.active = cfg.active ?? false;
    this.targetWindZoneId = cfg.targetWindZoneId ?? null;
    this.targetPlatformId = cfg.targetPlatformId ?? null;

    this.animProgress = this.active ? 1 : 0;
    this.flashTimer = 0;
    this.glowPhase = 0;
  }

  get centerX() {
    return this.x + this.width * 0.5;
  }

  get centerY() {
    return this.y + this.height * 0.5;
  }

  /**
   * @param {{ centerX: number, centerY: number }} player
   */
  isPlayerInRange(player) {
    const dx = player.centerX - this.centerX;
    const dy = player.centerY - this.centerY;
    return dx * dx + dy * dy <= INTERACT_RANGE * INTERACT_RANGE;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    const target = this.active ? 1 : 0;
    this.animProgress += (target - this.animProgress) * Math.min(1, dt * 14);
    this.glowPhase += dt * 4;
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }
  }

  /**
   * @param {{ centerX: number, centerY: number }} player
   * @param {{ x: number, y: number } | null} clickPoint
   * @param {boolean} interactPressed
   * @returns {boolean}
   */
  tryInteract(player, clickPoint, interactPressed) {
    if (!this.isPlayerInRange(player)) return false;

    const clicked = clickPoint
      ? pointInCircle(clickPoint.x, clickPoint.y, this.centerX, this.centerY, 28)
      : false;

    if (interactPressed || clicked) {
      this.active = !this.active;
      this.flashTimer = 0.32;
      return true;
    }
    return false;
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ centerX: number, centerY: number }} player
   */
  render(ctx, player) {
    const cx = this.centerX;
    const cy = this.centerY;
    const inRange = this.isPlayerInRange(player);

    ctx.save();

    // Soft ambient glow when player is nearby
    if (inRange) {
      const glowAlpha = 0.14 + 0.08 * Math.sin(this.glowPhase);
      ctx.fillStyle = this.active ? "#5eead4" : "#f5d68a";
      ctx.globalAlpha = glowAlpha;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (this.flashTimer > 0) {
      const p = 1 - this.flashTimer / 0.32;
      ctx.strokeStyle = this.active ? "#5eead4" : "#fbbf24";
      ctx.globalAlpha = 1 - p;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 16 + p * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (this.type === "switch") {
      // Breaker box housing
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(this.x + 4, this.y + 8, 20, 28);
      ctx.strokeRect(this.x + 4, this.y + 8, 20, 28);

      // Animated lever arm
      const leverAngle = -0.6 + this.animProgress * 1.2;
      ctx.save();
      ctx.translate(cx, this.y + 22);
      ctx.rotate(leverAngle);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -16);
      ctx.stroke();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = this.active ? "#5eead4" : "#e2a442";
      ctx.beginPath();
      ctx.arc(0, -17, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Elevator control console pedestal
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(this.x + 3, this.y + 6, 22, 30);
      ctx.strokeRect(this.x + 3, this.y + 6, 22, 30);

      // Up / Down status LEDs
      ctx.fillStyle = this.active ? "#5eead4" : "#475569";
      ctx.fillRect(cx - 5, this.y + 11, 10, 5);
      ctx.fillStyle = !this.active ? "#fbbf24" : "#475569";
      ctx.fillRect(cx - 5, this.y + 19, 10, 5);
    }

    if (inRange) {
      const prompt =
        this.type === "elevator_control"
          ? `[E] ${this.label} ${this.active ? "PAUSE" : "RUN"}`
          : `[E] ${this.label} ${this.active ? "OFF" : "ON"}`;
      ctx.font = "bold 9px Consolas, monospace";
      const boxW = Math.max(74, ctx.measureText(prompt).width + 10);
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.strokeStyle = "#5eead4";
      ctx.lineWidth = 1.2;
      ctx.fillRect(cx - boxW * 0.5, this.y - 19, boxW, 14);
      ctx.strokeRect(cx - boxW * 0.5, this.y - 19, boxW, 14);
      ctx.fillStyle = "#5eead4";
      ctx.textAlign = "center";
      ctx.fillText(prompt, cx, this.y - 9);
    }

    ctx.restore();
  }
}
