/**
 * Fixed-cap requestAnimationFrame loop with tab-visibility stabilization.
 */
export class GameLoop {
  /**
   * @param {(dt: number) => void} update
   * @param {() => void} render
   * @param {number} [maxDeltaSeconds=0.05]
   */
  constructor(update, render, maxDeltaSeconds = 0.05) {
    this.update = update;
    this.render = render;
    this.maxDeltaSeconds = maxDeltaSeconds;
    this.rafId = null;
    this.lastTimestamp = 0;
    this.running = false;
    this._tick = this._tick.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }
  }

  _onVisibilityChange() {
    if (!this.running) return;
    if (document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (this.rafId === null) {
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this._tick);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this._onVisibilityChange);
    }
  }

  /**
   * @param {number} timestamp
   */
  _tick(timestamp) {
    if (!this.running) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), this.maxDeltaSeconds);

    this.update(dt);
    this.render();

    if (this.running) {
      this.rafId = requestAnimationFrame(this._tick);
    }
  }
}
