/**
 * 2D AABB & circle collision detection and axis-separated platform resolution.
 * Supports static, one-way, and moving platforms without tunneling.
 */

/**
 * @param {{ x: number, y: number, width: number, height: number }} a
 * @param {{ x: number, y: number, width: number, height: number }} b
 */
export function intersects(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * @param {number} px
 * @param {number} py
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 */
export function pointInCircle(px, py, cx, cy, radius) {
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * Moves an entity by (vx * dt, vy * dt), applies moving platform carry,
 * and resolves solid & one-way platforms accurately.
 * @param {{ x: number, y: number, width: number, height: number, vx: number, vy: number, grounded: boolean, standingPlatform?: any }} entity
 * @param {Array<{ x: number, y: number, width: number, height: number, oneWay?: boolean, dx?: number, dy?: number }>} platforms
 * @param {number} worldWidth
 * @param {number} dt
 */
export function resolvePlatformCollisions(entity, platforms, worldWidth, dt) {
  // Carry entity with the moving platform it stood on during the previous frame
  if (entity.grounded && entity.standingPlatform) {
    entity.x += entity.standingPlatform.dx || 0;
    entity.y += entity.standingPlatform.dy || 0;
  }

  // Horizontal pass
  entity.x += entity.vx * dt;

  if (entity.x < 0) {
    entity.x = 0;
    entity.vx = 0;
  } else if (entity.x + entity.width > worldWidth) {
    entity.x = worldWidth - entity.width;
    entity.vx = 0;
  }

  for (const plat of platforms) {
    if (plat.oneWay) continue;
    if (!intersects(entity, plat)) continue;

    if (entity.vx > 0) {
      entity.x = plat.x - entity.width;
      entity.vx = 0;
    } else if (entity.vx < 0) {
      entity.x = plat.x + plat.width;
      entity.vx = 0;
    }
  }

  // Vertical pass
  const prevBottom = entity.y + entity.height;
  entity.y += entity.vy * dt;
  entity.grounded = false;
  entity.standingPlatform = null;

  if (entity.y < 0) {
    entity.y = 0;
    if (entity.vy < 0) entity.vy = 0;
  }

  for (const plat of platforms) {
    if (!intersects(entity, plat)) continue;

    if (plat.oneWay) {
      const platDeltaY = Math.max(0, plat.dy || 0);
      if (entity.vy >= 0 && prevBottom <= plat.y + 8 + platDeltaY) {
        entity.y = plat.y - entity.height;
        entity.vy = 0;
        entity.grounded = true;
        entity.standingPlatform = plat;
      }
      continue;
    }

    if (entity.vy >= 0 && prevBottom <= plat.y + 14 + Math.max(0, plat.dy || 0)) {
      entity.y = plat.y - entity.height;
      entity.vy = 0;
      entity.grounded = true;
      entity.standingPlatform = plat;
    } else if (entity.vy < 0) {
      entity.y = plat.y + plat.height;
      entity.vy = 0;
    }
  }
}
