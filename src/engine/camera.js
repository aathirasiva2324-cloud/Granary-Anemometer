/**
 * Smooth 2D follow camera with lookahead, jump visibility margin, and world-bounds clamping.
 */
export class Camera2D {
  /**
   * @param {number} viewWidth
   * @param {number} viewHeight
   * @param {number} [worldWidth]
   * @param {number} [worldHeight]
   */
  constructor(viewWidth, viewHeight, worldWidth = viewWidth, worldHeight = viewHeight) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.x = 0;
    this.y = 0;
    this.shakeTime = 0;
    this.shakeDuration = 0;
    this.shakeIntensity = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  /**
   * Triggers a brief 2D camera micro-shake.
   * @param {number} [intensity=4]
   * @param {number} [duration=0.18]
   */
  shake(intensity = 4, duration = 0.18) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeTime = this.shakeDuration;
  }

  /**
   * @param {number} worldWidth
   * @param {number} worldHeight
   */
  setWorldSize(worldWidth, worldHeight) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this._clamp();
  }

  /**
   * Snaps camera immediately onto target (used on level load/reset).
   * @param {{ centerX: number, centerY: number }} target
   */
  snapTo(target) {
    this.x = target.centerX - this.viewWidth * 0.5;
    this.y = target.centerY - this.viewHeight * 0.55;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
    this._clamp();
  }

  /**
   * Smoothly tracks target while keeping it inside comfortable vertical jump bounds.
   * @param {{ centerX: number, centerY: number, facing?: number }} target
   * @param {number} dt
   */
  follow(target, dt) {
    const lookAheadX = (target.facing ?? 1) * 65;
    const desiredX = target.centerX + lookAheadX - this.viewWidth * 0.5;
    const desiredY = target.centerY - this.viewHeight * 0.54;

    const smoothX = 1 - Math.exp(-7.5 * dt);
    const smoothY = 1 - Math.exp(-6.5 * dt);

    this.x += (desiredX - this.x) * smoothX;
    this.y += (desiredY - this.y) * smoothY;

    // Keep player safely within vertical visible band during high jumps/falls
    const topMargin = 110;
    const bottomMargin = 115;
    if (target.centerY - this.y < topMargin) {
      this.y = target.centerY - topMargin;
    } else if (target.centerY - this.y > this.viewHeight - bottomMargin) {
      this.y = target.centerY - (this.viewHeight - bottomMargin);
    }

    this._clamp();

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      const mag = this.shakeIntensity * decay;
      this.shakeOffsetX = (Math.random() * 2 - 1) * mag;
      this.shakeOffsetY = (Math.random() * 2 - 1) * mag;
      if (this.shakeTime === 0) {
        this.shakeIntensity = 0;
        this.shakeOffsetX = 0;
        this.shakeOffsetY = 0;
      }
    }
  }

  _clamp() {
    const maxX = Math.max(0, this.worldWidth - this.viewWidth);
    const maxY = Math.max(0, this.worldHeight - this.viewHeight);
    this.x = Math.max(0, Math.min(this.x, maxX));
    this.y = Math.max(0, Math.min(this.y, maxY));
  }

  /**
   * Converts screen/logical-canvas coordinates into world coordinates.
   * @param {number} sx
   * @param {number} sy
   */
  screenToWorld(sx, sy) {
    return {
      x: sx + this.x,
      y: sy + this.y,
    };
  }
}
