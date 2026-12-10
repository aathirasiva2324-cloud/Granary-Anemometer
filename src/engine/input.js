/**
 * Unified keyboard, mouse/pointer, and touch-button input manager.
 */
export class InputManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} logicalWidth
   * @param {number} logicalHeight
   * @param {HTMLElement | null} [touchRoot]
   */
  constructor(canvas, logicalWidth, logicalHeight, touchRoot = null) {
    this.canvas = canvas;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;

    this.keysDown = new Set();
    this.keysPressed = new Set();

    this.touchActions = {
      left: false,
      right: false,
      jump: false,
    };
    this.touchJumpQueued = false;

    this.pointer = {
      x: logicalWidth * 0.5,
      y: logicalHeight * 0.5,
      down: false,
      clicked: false,
    };

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    canvas.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);

    if (touchRoot) {
      this._bindTouchButtons(touchRoot);
    }
  }

  _bindTouchButtons(touchRoot) {
    const buttons = touchRoot.querySelectorAll("[data-action]");
    buttons.forEach((btn) => {
      const action = btn.dataset.action;
      if (!action) return;

      const setActive = (active) => {
        if (action === "jump" && active && !this.touchActions.jump) {
          this.touchJumpQueued = true;
        }
        this.touchActions[action] = active;
        btn.classList.toggle("active", active);
      };

      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        setActive(true);
      });
      btn.addEventListener("pointerup", (e) => {
        e.preventDefault();
        setActive(false);
      });
      btn.addEventListener("pointercancel", () => setActive(false));
      btn.addEventListener("pointerleave", () => setActive(false));
    });
  }

  _onKeyDown(event) {
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)
    ) {
      event.preventDefault();
    }
    if (!this.keysDown.has(event.code)) {
      this.keysPressed.add(event.code);
    }
    this.keysDown.add(event.code);
  }

  _onKeyUp(event) {
    this.keysDown.delete(event.code);
  }

  _updatePointerCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const scaleX = this.logicalWidth / rect.width;
    const scaleY = this.logicalHeight / rect.height;
    this.pointer.x = (event.clientX - rect.left) * scaleX;
    this.pointer.y = (event.clientY - rect.top) * scaleY;
  }

  _onPointerDown(event) {
    this._updatePointerCoords(event);
    this.pointer.down = true;
    this.pointer.clicked = true;
  }

  _onPointerMove(event) {
    this._updatePointerCoords(event);
  }

  _onPointerUp() {
    this.pointer.down = false;
  }

  /**
   * @returns {number} -1, 0, or 1
   */
  getHorizontalAxis() {
    const left =
      this.keysDown.has("ArrowLeft") ||
      this.keysDown.has("KeyA") ||
      this.touchActions.left;
    const right =
      this.keysDown.has("ArrowRight") ||
      this.keysDown.has("KeyD") ||
      this.touchActions.right;
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  /**
   * @returns {number} -1 (up), 0, or 1 (down)
   */
  getVerticalAxis() {
    const up = this.keysDown.has("ArrowUp") || this.keysDown.has("KeyW");
    const down = this.keysDown.has("ArrowDown") || this.keysDown.has("KeyS");
    return (down ? 1 : 0) - (up ? 1 : 0);
  }

  isJumpHeld() {
    return (
      this.keysDown.has("Space") ||
      this.keysDown.has("ArrowUp") ||
      this.keysDown.has("KeyW") ||
      this.touchActions.jump
    );
  }

  consumeJumpPress() {
    const keyJump =
      this.keysPressed.delete("Space") ||
      this.keysPressed.delete("ArrowUp") ||
      this.keysPressed.delete("KeyW");
    const touchJump = this.touchJumpQueued;
    this.touchJumpQueued = false;
    return keyJump || touchJump;
  }

  consumeInteractPress() {
    return this.keysPressed.delete("KeyE");
  }

  consumeHintPress() {
    return this.keysPressed.delete("KeyH");
  }

  consumePausePress() {
    return this.keysPressed.delete("KeyP") || this.keysPressed.delete("Escape");
  }

  consumeRestartPress() {
    return this.keysPressed.delete("KeyR");
  }

  consumePointerClick() {
    if (!this.pointer.clicked) return null;
    this.pointer.clicked = false;
    return { x: this.pointer.x, y: this.pointer.y };
  }

  endFrame() {
    this.keysPressed.clear();
    this.pointer.clicked = false;
    this.touchJumpQueued = false;
  }

  destroy() {
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
  }
}
