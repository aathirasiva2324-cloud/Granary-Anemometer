import { intersects } from "./collision.js";

export const PHYSICS = Object.freeze({
  GRAVITY: 1380,
  MAX_FALL_SPEED: 760,
  MOVE_SPEED: 255,
  GROUND_ACCEL: 2200,
  AIR_ACCEL: 1350,
  GROUND_FRICTION: 2400,
  AIR_DRAG: 320,
});

/**
 * Integrates gravity onto a dynamic 2D body.
 * @param {{ vy: number, grounded?: boolean }} body
 * @param {number} dt
 */
export function applyGravity(body, dt) {
  body.vy = Math.min(body.vy + PHYSICS.GRAVITY * dt, PHYSICS.MAX_FALL_SPEED);
}

/**
 * Smoothly accelerates or decelerates horizontal velocity based on input direction.
 * @param {{ vx: number, grounded: boolean }} body
 * @param {number} moveDir -1, 0, or 1
 * @param {number} dt
 */
export function applyHorizontalMovement(body, moveDir, dt) {
  const targetVx = moveDir * PHYSICS.MOVE_SPEED;
  const accel = body.grounded ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
  const decel = body.grounded ? PHYSICS.GROUND_FRICTION : PHYSICS.AIR_DRAG;

  if (moveDir !== 0) {
    if (body.vx < targetVx) {
      body.vx = Math.min(body.vx + accel * dt, targetVx);
    } else if (body.vx > targetVx) {
      body.vx = Math.max(body.vx - accel * dt, targetVx);
    }
  } else {
    if (body.vx > 0) {
      body.vx = Math.max(0, body.vx - decel * dt);
    } else if (body.vx < 0) {
      body.vx = Math.min(0, body.vx + decel * dt);
    }
  }
}

/**
 * Applies ambient crosswind and localized updraft/gust wind zones to the body.
 * @param {{ x: number, y: number, width: number, height: number, vx: number, vy: number, grounded: boolean }} body
 * @param {Array<{ x: number, y: number, width: number, height: number, forceX: number, forceY: number, active?: boolean }>} windZones
 * @param {number} ambientWindX
 * @param {number} dt
 */
export function applyWindForces(body, windZones, ambientWindX, dt) {
  // Subtle ambient crosswind affects airborne movement more noticeably than grounded stance
  const ambientFactor = body.grounded ? 0.12 : 0.45;
  body.vx += ambientWindX * ambientFactor * dt;

  for (const zone of windZones) {
    if (zone.active === false) continue;
    if (intersects(body, zone)) {
      body.vx += zone.forceX * dt;
      body.vy += zone.forceY * dt;
      if (zone.forceY < -900) {
        body.grounded = false;
      }
    }
  }
}
