import {
  applyGravity,
  applyHorizontalMovement,
  applyWindForces,
} from "../engine/physics.js";
import { intersects, resolvePlatformCollisions } from "../engine/collision.js";

const JUMP_VELOCITY = -525;
const CLIMB_SPEED = 165;
const COYOTE_DURATION = 0.11;
const JUMP_BUFFER_DURATION = 0.11;
const INK = "#0c1017";

export const PLAYER_ANIMS = Object.freeze({
  IDLE: "idle",
  RUN: "run",
  JUMP: "jump",
  FALL: "fall",
  CLIMB: "climb",
});

/**
 * 2D Playable Character: Industrial Grain Technician.
 * Supports idle, run, jump, and fall animations, coyote time, and jump buffering.
 */
export class Player {
  /**
   * @param {number} x
   * @param {number} y
   */
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 26;
    this.height = 40;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
    this.climbing = false;
    this.facing = 1;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    this.animState = PLAYER_ANIMS.IDLE;
    this.animTime = 0;
    this.startMoveTimer = 0;
    this.damageFlashTimer = 0;
    this.shadowDropY = 0;
    this.scarfPhase = 0;
    this.stepPuffTimer = 0;
    this.dustPuffs = [];

    // Move-budget stride tracking (prevents accidental per-frame move duplication)
    this._activeStrideDir = 0;
    this._strideIdleTimer = 0.25;
  }

  get centerX() {
    return this.x + this.width * 0.5;
  }

  get centerY() {
    return this.y + this.height * 0.5;
  }

  triggerDamageFlash() {
    this.damageFlashTimer = 0.45;
  }

  /**
   * @param {import("../engine/input.js").InputManager} input
   * @param {Array} platforms
   * @param {Array} windZones
   * @param {number} ambientWindX
   * @param {number} worldWidth
   * @param {number} dt
   * @param {Array} [ladders=[]]
   * @returns {number} Number of discrete moves consumed this frame
   */
  update(input, platforms, windZones, ambientWindX, worldWidth, dt, ladders = []) {
    let movesConsumed = 0;
    const wasGrounded = this.grounded;
    const moveDir = input.getHorizontalAxis();
    const verticalDir = input.getVerticalAxis ? input.getVerticalAxis() : 0;

    if (moveDir !== 0) {
      this.facing = moveDir;
      if (this._activeStrideDir !== moveDir && (this._activeStrideDir !== 0 || this._strideIdleTimer >= 0.18)) {
        movesConsumed += 1;
      }
      this._activeStrideDir = moveDir;
      this._strideIdleTimer = 0;
    } else {
      this._strideIdleTimer += dt;
      if (this._strideIdleTimer >= 0.18) {
        this._activeStrideDir = 0;
      }
    }

    const activeLadder = ladders.find((l) => intersects(this, l)) || null;
    if (activeLadder && verticalDir !== 0) {
      if (!this.climbing) movesConsumed += 1;
      this.climbing = true;
      this.standingPlatform = null;
    } else if (!activeLadder) {
      this.climbing = false;
    }

    const jumpPressed = input.consumeJumpPress();

    if (this.climbing) {
      this.vx = moveDir * 125;
      this.vy = verticalDir * CLIMB_SPEED;
      this.grounded = false;

      if (jumpPressed) {
        this.climbing = false;
        this.vy = JUMP_VELOCITY * 0.92;
        movesConsumed += 1;
      } else {
        this.x = Math.max(0, Math.min(worldWidth - this.width, this.x + this.vx * dt));
        this.y = Math.max(0, this.y + this.vy * dt);
        this._updateAnimationState(dt, ambientWindX);
        return movesConsumed;
      }
    }

    if (this.grounded) {
      this.coyoteTimer = COYOTE_DURATION;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_DURATION;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = JUMP_VELOCITY;
      this.grounded = false;
      this.standingPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      movesConsumed += 1;
      this._spawnDustPuff(this.centerX, this.y + this.height, 4);
    }

    // Variable jump height when releasing jump early
    if (!input.isJumpHeld() && this.vy < -180) {
      this.vy *= 0.92;
    }

    applyHorizontalMovement(this, moveDir, dt);
    applyGravity(this, dt);
    applyWindForces(this, windZones, ambientWindX, dt);
    resolvePlatformCollisions(this, platforms, worldWidth, dt);

    // Landing dust puff
    if (!wasGrounded && this.grounded) {
      this._spawnDustPuff(this.centerX, this.y + this.height, 3);
    }

    this.shadowDropY = this._computeShadowDrop(platforms);
    this._updateAnimationState(dt, ambientWindX);
    return movesConsumed;
  }

  _computeShadowDrop(platforms) {
    if (this.grounded) return 0;
    const footY = this.y + this.height;
    const cx = this.centerX;
    let best = 140;
    for (const plat of platforms) {
      if (cx >= plat.x - 6 && cx <= plat.x + plat.width + 6 && plat.y >= footY - 2) {
        const dist = plat.y - footY;
        if (dist < best) best = dist;
      }
    }
    return best >= 140 ? -1 : Math.max(0, best);
  }

  _updateAnimationState(dt, ambientWindX) {
    let nextAnim = PLAYER_ANIMS.IDLE;
    if (this.climbing) {
      nextAnim = PLAYER_ANIMS.CLIMB;
    } else if (!this.grounded) {
      nextAnim = this.vy < 0 ? PLAYER_ANIMS.JUMP : PLAYER_ANIMS.FALL;
    } else if (Math.abs(this.vx) > 22) {
      nextAnim = PLAYER_ANIMS.RUN;
    }

    if (nextAnim !== this.animState) {
      if (this.animState === PLAYER_ANIMS.IDLE && nextAnim === PLAYER_ANIMS.RUN) {
        this.startMoveTimer = 0.16;
        this._spawnDustPuff(this.centerX - this.facing * 4, this.y + this.height, 2);
      }
      this.animState = nextAnim;
      this.animTime = 0;
    } else {
      this.animTime += dt;
    }

    if (this.startMoveTimer > 0) {
      this.startMoveTimer = Math.max(0, this.startMoveTimer - dt);
    }
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }

    this.scarfPhase +=
      dt * (4.5 + Math.abs(ambientWindX) * 0.045 + Math.abs(this.vx) * 0.02);

    if (this.animState === PLAYER_ANIMS.RUN) {
      this.stepPuffTimer += dt;
      if (this.stepPuffTimer >= 0.22) {
        this.stepPuffTimer = 0;
        this._spawnDustPuff(this.centerX - this.facing * 5, this.y + this.height, 1);
      }
    } else {
      this.stepPuffTimer = 0.16;
    }

    // Update footstep dust puffs
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const p = this.dustPuffs[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 2.8;
      if (p.life <= 0) {
        this.dustPuffs.splice(i, 1);
      }
    }
  }

  _spawnDustPuff(x, y, count) {
    for (let i = 0; i < count; i++) {
      this.dustPuffs.push({
        x: x + (Math.random() * 10 - 5),
        y: y - 2,
        vx: (Math.random() * 34 - 17) - this.facing * 12,
        vy: -12 - Math.random() * 20,
        r: 2 + Math.random() * 2.2,
        life: 1,
      });
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} ambientWindX
   */
  render(ctx, ambientWindX) {
    this._renderDustPuffs(ctx);

    const cx = this.x + this.width * 0.5;
    const footY = this.y + this.height;

    // Animation pose parameters
    let bobY = 0;
    let torsoLean = 0;
    let leftLegX = -5;
    let rightLegX = 5;
    let leftLegY = 0;
    let rightLegY = 0;
    let armAngle = 0.1;
    let torsoScaleY = 1;
    let headOffsetY = 0;

    if (this.animState === PLAYER_ANIMS.IDLE) {
      const breath = Math.sin(this.animTime * 2.6);
      bobY = breath * 1.3;
      torsoScaleY = 1 + breath * 0.025;
      headOffsetY = Math.sin(this.animTime * 2.6 - 0.45) * 0.7;
      armAngle = 0.14 + Math.sin(this.animTime * 2.6 - 0.6) * 0.11;
    } else if (this.animState === PLAYER_ANIMS.RUN) {
      const stride = Math.sin(this.animTime * 15);
      bobY = -Math.abs(stride) * 2.2;
      torsoLean = 0.09;
      leftLegX = -4 + stride * 6.5;
      rightLegX = 4 - stride * 6.5;
      leftLegY = stride > 0 ? -2.5 : 0;
      rightLegY = stride < 0 ? -2.5 : 0;
      armAngle = -stride * 0.55;
    } else if (this.animState === PLAYER_ANIMS.JUMP) {
      bobY = -1.5;
      torsoLean = -0.04;
      leftLegX = -5;
      rightLegX = 6;
      leftLegY = -2;
      rightLegY = -5;
      armAngle = -0.85;
    } else if (this.animState === PLAYER_ANIMS.FALL) {
      bobY = 1;
      torsoLean = 0.06;
      leftLegX = -6;
      rightLegX = 6;
      leftLegY = -1;
      rightLegY = -2;
      armAngle = 0.72;
    } else if (this.animState === PLAYER_ANIMS.CLIMB) {
      const climbCycle = Math.sin(this.animTime * 11);
      bobY = climbCycle * 1.5;
      leftLegX = -4;
      rightLegX = 4;
      leftLegY = climbCycle > 0 ? -3 : 0;
      rightLegY = climbCycle < 0 ? -3 : 0;
      armAngle = -1.2 + climbCycle * 0.45;
    }

    const startPulse =
      this.startMoveTimer > 0
        ? Math.sin((this.startMoveTimer / 0.16) * Math.PI)
        : 0;
    torsoLean += startPulse * 0.08;

    ctx.save();
    ctx.translate(cx, footY);

    // Subtle ground contact shadow projected onto the platform below
    if (this.shadowDropY >= 0) {
      const heightRatio = Math.max(0, 1 - this.shadowDropY / 130);
      const shadowAlpha = 0.34 * heightRatio;
      const rx = 6 + 6.5 * heightRatio;
      const ry = 1.6 + 1.8 * heightRatio;
      if (shadowAlpha > 0.03) {
        ctx.fillStyle = `rgba(6, 10, 18, ${shadowAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, this.shadowDropY + 0.5, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crimson damage impact aura when hit
    if (this.damageFlashTimer > 0) {
      const hitAlpha = Math.min(0.65, (this.damageFlashTimer / 0.45) * 0.65);
      ctx.fillStyle = `rgba(248, 113, 113, ${hitAlpha})`;
      ctx.beginPath();
      ctx.arc(0, -20, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(
      this.facing * (1 + startPulse * 0.08),
      1 - startPulse * 0.07
    );

    // Wind-reactive scarf (drawn behind body)
    const scarfFlutter = Math.sin(this.scarfPhase) * 3;
    const scarfLagY = Math.max(-6, Math.min(7, -this.vy * 0.015));
    const windBias = ambientWindX * this.facing * 0.05;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2, -25 + bobY);
    ctx.quadraticCurveTo(
      -10 + windBias * 0.5,
      -25 + bobY + scarfFlutter + scarfLagY * 0.5,
      -19 + windBias,
      -21 + bobY - scarfFlutter * 0.6 + scarfLagY
    );
    ctx.stroke();
    ctx.strokeStyle = "#5eead4";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Boots / Legs
    this._drawBoot(ctx, leftLegX, leftLegY);
    this._drawBoot(ctx, rightLegX, rightLegY);

    // Upper body group (leans, bobs, and breathes)
    ctx.save();
    ctx.translate(0, -10 + bobY);
    ctx.rotate(torsoLean);
    ctx.scale(1, torsoScaleY);

    // Field-kit telemetry backpack with antenna
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-13, -15, 7, 13);
    ctx.strokeRect(-13, -15, 7, 13);
    ctx.beginPath();
    ctx.moveTo(-10, -15);
    ctx.lineTo(-10, -21);
    ctx.stroke();
    const antennaPulse = 0.65 + 0.35 * Math.sin(this.scarfPhase * 0.9);
    ctx.fillStyle = `rgba(94, 234, 212, ${antennaPulse})`;
    ctx.beginPath();
    ctx.arc(-10, -22, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Overalls / Maintenance coat
    ctx.fillStyle = "#d99b43";
    ctx.fillRect(-8, -16, 16, 17);
    ctx.strokeRect(-8, -16, 16, 17);

    // Dark overalls straps & tool belt
    ctx.fillStyle = "#334155";
    ctx.fillRect(-8, -6, 16, 3.5);
    ctx.fillStyle = "#f5d68a";
    ctx.fillRect(1, -6, 4, 3.5);

    // Head (with subtle breathing lag)
    ctx.save();
    ctx.translate(0, headOffsetY);
    ctx.fillStyle = "#f1c27d";
    ctx.fillRect(-6, -26, 13, 10);
    ctx.strokeRect(-6, -26, 13, 10);

    // Safety Hardhat with front brim & headlamp
    ctx.fillStyle = "#e2a442";
    ctx.fillRect(-8, -30, 17, 6);
    ctx.strokeRect(-8, -30, 17, 6);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(6, -29, 3, 3);

    // Cyan-tinted Brass Goggles + subtle idle lens glint
    ctx.fillStyle = "#5eead4";
    ctx.fillRect(1, -24, 7, 4);
    if (this.animState === PLAYER_ANIMS.IDLE) {
      const glintCycle = (this.animTime * 0.7) % 2.5;
      if (glintCycle < 0.45) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        ctx.fillRect(2 + glintCycle * 10, -23.5, 2, 3);
      }
    }
    ctx.strokeStyle = "#b77936";
    ctx.lineWidth = 1.3;
    ctx.strokeRect(1, -24, 7, 4);
    ctx.restore();

    // Articulated front arm + calibration wrench
    ctx.save();
    ctx.translate(1, -13);
    ctx.rotate(armAngle);
    ctx.fillStyle = "#c58638";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-2.5, 0, 5, 10);
    ctx.strokeRect(-2.5, 0, 5, 10);

    // Small steel wrench held in hand
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-1, 9, 7, 2.5);
    ctx.strokeRect(-1, 9, 7, 2.5);
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  _drawBoot(ctx, offsetX, offsetY) {
    ctx.fillStyle = "#1f2735";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(offsetX - 3.5, -10 + offsetY, 7, 10);
    ctx.strokeRect(offsetX - 3.5, -10 + offsetY, 7, 10);
    // Boot toe cap
    ctx.fillStyle = "#475569";
    ctx.fillRect(offsetX - 1.5, -3 + offsetY, 6, 3);
  }

  _renderDustPuffs(ctx) {
    if (this.dustPuffs.length === 0) return;
    ctx.save();
    for (const p of this.dustPuffs) {
      ctx.fillStyle = `rgba(244, 211, 130, ${Math.max(0, p.life * 0.45)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
