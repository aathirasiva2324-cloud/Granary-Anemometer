import { pointInCircle } from "../engine/collision.js";

const INTERACT_RANGE = 110;
const ANGLE_STEP_DEG = 45;
const WIND_TOLERANCE_MS = 0.2;
const INK = "#0c1017";

export const GAUGE_STATES = Object.freeze({
  LOW: "LOW",
  OK: "OK",
  HIGH: "HIGH",
});

/**
 * Deterministic wind-output calculation from rotor orientation.
 * @param {number} angleDeg
 * @param {number} peakAngleDeg
 * @param {number} minWindMs
 * @param {number} maxWindMs
 * @returns {number} Wind speed in m/s rounded to 0.1
 */
export function calculateWindOutput(angleDeg, peakAngleDeg, minWindMs, maxWindMs) {
  const deltaRad = ((angleDeg - peakAngleDeg) * Math.PI) / 180;
  const alignment = 0.5 + 0.5 * Math.cos(deltaRad);
  const raw = minWindMs + (maxWindMs - minWindMs) * alignment;
  return Math.round(raw * 10) / 10;
}

/**
 * Reusable 2D Silo-Chute Anemometer with deterministic wind calculation,
 * tower wind-speed dial gauge, and HIGH/LOW/OK equalization states.
 */
export class Anemometer {
  /**
   * @param {{
   *   id: string,
   *   towerLabel?: string,
   *   x: number,
   *   y: number,
   *   minWindMs?: number,
   *   maxWindMs?: number,
   *   targetWindMs?: number,
   *   peakAngleDeg?: number,
   *   initialAngleDeg?: number,
   *   unlocksWindZoneId?: string
   * }} cfg
   */
  constructor(cfg) {
    this.id = cfg.id;
    this.towerLabel = cfg.towerLabel ?? cfg.id.toUpperCase();
    this.x = cfg.x;
    this.y = cfg.y;
    this.width = 32;
    this.height = 46;

    this.minWindMs = cfg.minWindMs ?? 6.0;
    this.maxWindMs = cfg.maxWindMs ?? 14.0;
    this.targetWindMs = cfg.targetWindMs ?? 10.0;
    this.peakAngleDeg = ((cfg.peakAngleDeg ?? 0) % 360 + 360) % 360;
    this.angleDeg = ((cfg.initialAngleDeg ?? 180) % 360 + 360) % 360;
    this.unlocksWindZoneId = cfg.unlocksWindZoneId ?? null;
    this.couplings = cfg.couplings ?? [];

    this.localWindMs = 0;
    this.coupledOffsetMs = 0;
    this.outputWindMs = 0;
    this.gaugeState = GAUGE_STATES.LOW;
    this.calibrated = false;
    this.hasClaimedExactRefund = false;
    this._recomputeState();

    this.spinAngle = Math.random() * Math.PI * 2;
    this.pulsePhase = 0;
    this.adjustFlashTimer = 0;
    this.feedbackText = "";
    this.feedbackColor = "#5eead4";
    this.feedbackTimer = 0;
    this.rewardAnimTimer = 0;
  }

  get centerX() {
    return this.x + this.width * 0.5;
  }

  get centerY() {
    return this.y + 13;
  }

  _recomputeState() {
    this.localWindMs = calculateWindOutput(
      this.angleDeg,
      this.peakAngleDeg,
      this.minWindMs,
      this.maxWindMs
    );
    this.outputWindMs = Math.round((this.localWindMs + this.coupledOffsetMs) * 10) / 10;

    const diff = this.outputWindMs - this.targetWindMs;
    if (Math.abs(diff) <= WIND_TOLERANCE_MS) {
      this.gaugeState = GAUGE_STATES.OK;
      this.calibrated = true;
    } else if (diff < 0) {
      this.gaugeState = GAUGE_STATES.LOW;
      this.calibrated = false;
    } else {
      this.gaugeState = GAUGE_STATES.HIGH;
      this.calibrated = false;
    }
  }

  /**
   * Applies external cross-duct wind pressure from coupled upstream towers.
   * @param {number} offsetMs
   */
  applyCouplingOffset(offsetMs) {
    this.coupledOffsetMs = offsetMs;
    this._recomputeState();
  }

  /**
   * Returns true only when wind output matches targetWindMs within exact precision (<= 0.05).
   */
  isExactMatch() {
    return Math.abs(this.outputWindMs - this.targetWindMs) <= 0.05;
  }

  /**
   * Claims a one-time exact-match move refund. Returns 0 if already claimed or not exact.
   * @param {number} [bonus=2]
   * @returns {number}
   */
  claimExactMatchRefund(bonus = 2) {
    if (this.hasClaimedExactRefund || !this.isExactMatch()) {
      return 0;
    }
    this.hasClaimedExactRefund = true;
    this.feedbackText = `+${bonus} MOVES!`;
    this.feedbackColor = "#86fae7";
    this.feedbackTimer = 1.4;
    this.rewardAnimTimer = 0.65;
    return bonus;
  }

  /**
   * Shows world-space feedback indicating whether this adjustment improved the puzzle.
   * @param {"IMPROVED" | "DRIFTED" | "STEADY"} trend
   */
  setAdjustmentFeedback(trend) {
    if (trend === "IMPROVED") {
      this.feedbackText = "▲ IMPROVED";
      this.feedbackColor = "#5eead4";
    } else if (trend === "DRIFTED") {
      this.feedbackText = "▼ DRIFTED";
      this.feedbackColor = "#f87171";
    } else {
      this.feedbackText = "• STEADY";
      this.feedbackColor = "#fbbf24";
    }
    this.feedbackTimer = 1.25;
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
   * Rotates the anemometer orientation by +45 degrees and recalculates gauge output.
   */
  rotateOrientation() {
    this.angleDeg = (this.angleDeg + ANGLE_STEP_DEG) % 360;
    this._recomputeState();
    this.adjustFlashTimer = 0.35;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    const angularSpeed = Math.max(1.5, this.outputWindMs * 0.72);
    this.spinAngle = (this.spinAngle + angularSpeed * dt) % (Math.PI * 2);

    this.pulsePhase += dt * 4;
    if (this.adjustFlashTimer > 0) {
      this.adjustFlashTimer = Math.max(0, this.adjustFlashTimer - dt);
    }
    if (this.feedbackTimer > 0) {
      this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
    }
    if (this.rewardAnimTimer > 0) {
      this.rewardAnimTimer = Math.max(0, this.rewardAnimTimer - dt);
    }
  }

  /**
   * Handles player interaction via E key or mouse click/tap when within range.
   * @param {{ centerX: number, centerY: number }} player
   * @param {{ x: number, y: number } | null} clickPoint
   * @param {boolean} [interactPressed=false]
   * @returns {boolean} true if orientation was adjusted on this frame
   */
  tryInteract(player, clickPoint, interactPressed = false) {
    if (!this.isPlayerInRange(player)) return false;

    let clickedGauge = false;
    if (clickPoint) {
      clickedGauge = pointInCircle(
        clickPoint.x,
        clickPoint.y,
        this.centerX,
        this.centerY,
        32
      );
    }

    if (interactPressed || clickedGauge) {
      this.rotateOrientation();
      return true;
    }
    return false;
  }

  _getStateColor() {
    if (this.gaugeState === GAUGE_STATES.OK) return "#5eead4";
    if (this.gaugeState === GAUGE_STATES.HIGH) return "#f87171";
    return "#fbbf24";
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ centerX: number, centerY: number }} player
   */
  render(ctx, player) {
    const cx = this.centerX;
    const cy = this.centerY;
    const inRange = this.isPlayerInRange(player);
    const stateColor = this._getStateColor();

    ctx.save();

    // Adjustment shockwave ring feedback
    if (this.adjustFlashTimer > 0) {
      const progress = 1 - this.adjustFlashTimer / 0.35;
      const ringRadius = 18 + progress * 22;
      ctx.strokeStyle = stateColor;
      ctx.globalAlpha = 1 - progress;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Soft ambient proximity glow + dashed interaction ring
    if (inRange) {
      const glowPulse = 0.14 + 0.08 * Math.sin(this.pulsePhase);
      ctx.fillStyle = stateColor;
      ctx.globalAlpha = glowPulse;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 30, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = stateColor;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Riveted iron base & mast
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 3, cy, 6, this.y + this.height - cy);
    ctx.strokeRect(cx - 3, cy, 6, this.y + this.height - cy);

    ctx.fillStyle = "#334155";
    ctx.fillRect(cx - 11, this.y + this.height - 6, 22, 6);
    ctx.strokeRect(cx - 11, this.y + this.height - 6, 22, 6);

    // Connected Tower Wind-Speed Dial mounted on mast
    this._renderMastDial(ctx, cx, cy + 19, stateColor);

    // Status beacon glow behind rotor
    const glowAlpha = this.calibrated ? 0.42 + Math.sin(this.pulsePhase) * 0.18 : 0.16;
    ctx.fillStyle = this.calibrated
      ? `rgba(94, 234, 212, ${glowAlpha})`
      : this.gaugeState === GAUGE_STATES.HIGH
      ? "rgba(248, 113, 113, 0.2)"
      : "rgba(251, 191, 36, 0.18)";
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();

    // 3 spinning cup-shaped wind rotors + subtle motion-blur arc
    ctx.strokeStyle = this.calibrated
      ? "rgba(94, 234, 212, 0.25)"
      : "rgba(226, 164, 66, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, this.spinAngle - 0.8, this.spinAngle);
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const angle = this.spinAngle + (i * Math.PI * 2) / 3;
      const armX = cx + Math.cos(angle) * 14;
      const armY = cy + Math.sin(angle) * 14;

      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(armX, armY);
      ctx.stroke();

      ctx.strokeStyle = this.calibrated ? "#99f6e4" : "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(armX, armY);
      ctx.rotate(angle + Math.PI * 0.5);
      ctx.fillStyle = stateColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 4.6, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Brass center hub
    ctx.fillStyle = "#b77936";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Live numerical readout + state tag
    const label = `${this.towerLabel} ${this.outputWindMs.toFixed(1)} (${this.gaugeState})`;
    ctx.font = "bold 10px Consolas, monospace";
    const boxW = Math.max(96, ctx.measureText(label).width + 10);
    const boxY = inRange ? cy - 42 : cy - 32;

    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = stateColor;
    ctx.lineWidth = 1.3;
    ctx.fillRect(cx - boxW * 0.5, boxY, boxW, 15);
    ctx.strokeRect(cx - boxW * 0.5, boxY, boxW, 15);

    ctx.fillStyle = stateColor;
    ctx.textAlign = "center";
    ctx.fillText(label, cx, boxY + 11);

    if (inRange) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.strokeStyle = "#94a3b8";
      ctx.fillRect(cx - 42, cy - 58, 84, 13);
      ctx.strokeRect(cx - 42, cy - 58, 84, 13);
      ctx.fillStyle = "#edf2f7";
      ctx.fillText(`[E] ${this.angleDeg}° TURN`, cx, cy - 48);
    }

    if (this.feedbackTimer > 0 && this.feedbackText) {
      const floatProgress = 1 - Math.min(1, this.feedbackTimer / 1.4);
      const riseY = floatProgress * 16;
      const popScale =
        this.rewardAnimTimer > 0
          ? 1 + 0.2 * Math.sin((this.rewardAnimTimer / 0.65) * Math.PI)
          : 1;

      ctx.save();
      ctx.translate(cx, cy - (inRange ? 66 : 44) - riseY);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.min(1, this.feedbackTimer * 1.6);
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = this.feedbackColor;
      ctx.fillText(this.feedbackText, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderMastDial(ctx, cx, dialCy, stateColor) {
    // Semicircular analog gauge housing
    ctx.fillStyle = "#111827";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, dialCy, 11, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Normalized needle angle from -PI (minWind) to 0 (maxWind)
    const span = Math.max(0.1, this.maxWindMs - this.minWindMs);
    const norm = Math.max(0, Math.min(1, (this.outputWindMs - this.minWindMs) / span));
    const needleAngle = Math.PI + norm * Math.PI;

    ctx.strokeStyle = stateColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, dialCy - 1);
    ctx.lineTo(cx + Math.cos(needleAngle) * 8.5, dialCy - 1 + Math.sin(needleAngle) * 8.5);
    ctx.stroke();
  }
}
