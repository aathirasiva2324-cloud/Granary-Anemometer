import { LEVELS } from "./levelData.js";
import { EnvironmentRenderer } from "./environmentRenderer.js";
import { Camera2D } from "../engine/camera.js";
import { VFXManager } from "../engine/vfx.js";
import { Anemometer } from "../entities/anemometer.js";
import { Interactable } from "../entities/interactable.js";
import { Obstacle, WindZone, HOPPER_STATES } from "../entities/obstacle.js";
import { Player } from "../entities/player.js";
import { intersects } from "../engine/collision.js";

/**
 * Loads, updates, and renders granary levels, moving platforms, ladders, and 2D camera.
 */
export class LevelManager {
  /**
   * @param {number} viewWidth
   * @param {number} viewHeight
   */
  constructor(viewWidth, viewHeight) {
    this.viewWidth = viewWidth;
    this.viewHeight = viewHeight;
    this.worldWidth = viewWidth;
    this.worldHeight = viewHeight;
    this.camera = new Camera2D(viewWidth, viewHeight);
    this.vfx = new VFXManager();
    this.environment = new EnvironmentRenderer(viewWidth, viewHeight);
    this.currentLevel = null;
    this.player = null;
    this.platforms = [];
    this.ladders = [];
    this.interactables = [];
    this.windZones = [];
    this.anemometers = [];
    this.obstacles = [];
    this.goal = null;
    this.ambientWindX = 0;
  }

  get totalLevels() {
    return LEVELS.length;
  }

  /**
   * @param {number} index
   */
  loadLevel(index) {
    const data = LEVELS[index];
    if (!data) {
      throw new Error(`Invalid level index: ${index}`);
    }
    this.currentLevel = data;
    this.worldWidth = data.worldWidth ?? this.viewWidth;
    this.worldHeight = data.worldHeight ?? this.viewHeight;
    this.ambientWindX = data.ambientWindX;

    this.platforms = data.platforms.map((p) => ({
      ...p,
      originX: p.x,
      originY: p.y,
      phase: 0,
      dx: 0,
      dy: 0,
    }));
    this.ladders = (data.ladders ?? []).map((l) => ({ ...l }));
    this.interactables = (data.interactables ?? []).map((i) => new Interactable(i));
    this.windZones = data.windZones.map((z) => new WindZone(z));
    this.anemometers = data.anemometers.map((a) => new Anemometer(a));
    this.obstacles = data.obstacles.map((o) => new Obstacle(o));
    this.goal = { ...data.goal };
    this.player = new Player(data.spawn.x, data.spawn.y);
    this.vfx.clear();

    this._applyCouplings();
    this.initialPuzzleError = Math.max(1, this._computePuzzleError());

    this.camera.setWorldSize(this.worldWidth, this.worldHeight);
    this.camera.snapTo(this.player);

    return {
      name: data.name,
      requiredAnemometers: this.anemometers.length,
      targetWindMs: data.targetWindMs ?? 10.0,
      moveBudget: data.moveBudget ?? 30,
      towerGauges: this._buildGaugeSnapshots(),
      puzzleProgress: this._computePuzzleProgress(),
    };
  }

  _applyCouplings() {
    const byId = new Map(this.anemometers.map((a) => [a.id, a]));
    for (const a of this.anemometers) {
      let offset = 0;
      for (const link of a.couplings) {
        const src = byId.get(link.sourceId);
        if (src) {
          offset += (src.localWindMs - src.targetWindMs) * link.weight;
        }
      }
      a.applyCouplingOffset(offset);
    }
  }

  _computePuzzleError() {
    let total = 0;
    for (const a of this.anemometers) {
      total += Math.abs(a.outputWindMs - a.targetWindMs);
    }
    return total;
  }

  _computePuzzleProgress() {
    if (this.anemometers.length === 0) return 100;
    const currentError = this._computePuzzleError();
    const errorRatio = Math.max(0, 1 - currentError / (this.initialPuzzleError || 1));
    const calibratedCount = this.anemometers.filter((a) => a.calibrated).length;
    const countRatio = calibratedCount / this.anemometers.length;
    return Math.round((errorRatio * 0.55 + countRatio * 0.45) * 100);
  }

  _buildGaugeSnapshots() {
    return this.anemometers.map((a) => ({
      id: a.id,
      label: a.towerLabel,
      windMs: a.outputWindMs,
      minWindMs: a.minWindMs,
      maxWindMs: a.maxWindMs,
      targetWindMs: a.targetWindMs,
      angleDeg: a.angleDeg,
      state: a.gaugeState,
    }));
  }

  /**
   * @param {import("../engine/input.js").InputManager} input
   * @param {import("../state/gameState.js").GameState} gameState
   * @param {number} dt
   */
  update(input, gameState, dt) {
    const events = {
      rotorAdjusted: false,
      rotorImproved: false,
      gaugeEqualized: false,
      equalizedLabel: "",
      refundedMoves: 0,
      switchToggled: false,
      switchLabel: "",
      hopperWarning: false,
      hopperActivated: false,
      objectiveCompleted: false,
    };

    if (!this.player) return events;

    this._updateMovingPlatforms(dt);

    const prevGrounded = this.player.grounded;
    const playerMoves = this.player.update(
      input,
      this.platforms,
      this.windZones,
      this.ambientWindX,
      this.worldWidth,
      dt,
      this.ladders
    );
    if (!prevGrounded && this.player.grounded) {
      this.vfx.emitLandingDust(this.player.centerX, this.player.y + this.player.height);
    } else if (prevGrounded && !this.player.grounded && this.player.vy < -150) {
      this.vfx.emitJumpBurst(this.player.centerX, this.player.y + this.player.height);
    }
    if (playerMoves > 0) {
      gameState.consumeMove(playerMoves);
    }

    this.camera.follow(this.player, dt);
    this.environment.update(dt, this.ambientWindX);
    this.vfx.update(dt);

    const screenClick = input.consumePointerClick();
    const worldClick = screenClick
      ? this.camera.screenToWorld(screenClick.x, screenClick.y)
      : null;
    const interactPressed = input.consumeInteractPress();
    const ambientWindMs = this.ambientWindX * 0.1;

    // 1. Update interactables & anemometers, then dispatch interaction to the closest target in range
    for (const item of this.interactables) {
      item.update(dt);
    }
    for (const anemometer of this.anemometers) {
      anemometer.update(dt);
    }

    const prevAllCalibrated = gameState.isAllCalibrated();
    let adjustedAnemometer = null;
    const prevError = this._computePuzzleError();

    if (interactPressed || worldClick) {
      const candidates = [
        ...this.interactables.map((obj) => ({ kind: "interactable", obj })),
        ...this.anemometers.map((obj) => ({ kind: "anemometer", obj })),
      ]
        .filter((c) => c.obj.isPlayerInRange(this.player))
        .sort((a, b) => {
          const da =
            (a.obj.centerX - this.player.centerX) ** 2 +
            (a.obj.centerY - this.player.centerY) ** 2;
          const db =
            (b.obj.centerX - this.player.centerX) ** 2 +
            (b.obj.centerY - this.player.centerY) ** 2;
          return da - db;
        });

      for (const c of candidates) {
        if (c.obj.tryInteract(this.player, worldClick, interactPressed)) {
          if (c.kind === "interactable") {
            const item = c.obj;
            this.vfx.emitSparks(item.centerX, item.centerY, 8, "#5eead4");
            this.vfx.emitSteam(item.centerX, item.y, 3);
            this.camera.shake(1.6, 0.1);
            events.switchToggled = true;
            events.switchLabel = `${item.label} ${item.active ? "ON" : "OFF"}`;
            if (item.targetWindZoneId) {
              const z = this.windZones.find((wz) => wz.id === item.targetWindZoneId);
              if (z) z.active = item.active;
            }
            if (item.targetPlatformId) {
              const p = this.platforms.find((pl) => pl.id === item.targetPlatformId);
              if (p) p.active = item.active;
            }
          } else {
            adjustedAnemometer = c.obj;
          }
          break;
        }
      }
    }

    let calibratedCount = 0;
    let totalWindOutput = 0;

    if (adjustedAnemometer) {
      gameState.consumeMove(1);
      this._applyCouplings();
      const nextError = this._computePuzzleError();
      const trend =
        nextError < prevError - 0.05
          ? "IMPROVED"
          : nextError > prevError + 0.05
          ? "DRIFTED"
          : "STEADY";

      events.rotorAdjusted = true;
      events.rotorImproved = trend === "IMPROVED";

      const refund = adjustedAnemometer.claimExactMatchRefund(2);
      if (refund > 0) {
        gameState.refundMoves(refund);
        events.refundedMoves = refund;
        this.vfx.emitRewardCollect(adjustedAnemometer.centerX, adjustedAnemometer.centerY);
      } else {
        adjustedAnemometer.setAdjustmentFeedback(trend);
      }
      if (adjustedAnemometer.calibrated) {
        this.vfx.emitPuzzleSuccess(adjustedAnemometer.centerX, adjustedAnemometer.centerY);
        this.camera.shake(2.2, 0.14);
        events.gaugeEqualized = true;
        events.equalizedLabel = adjustedAnemometer.towerLabel;
      } else {
        this.vfx.emitSparks(adjustedAnemometer.centerX, adjustedAnemometer.centerY, 7, "#fde047");
      }
      gameState.lastAdjustmentTrend = trend;
    }

    for (const anemometer of this.anemometers) {
      if (anemometer.unlocksWindZoneId) {
        const targetZone = this.windZones.find(
          (z) => z.id === anemometer.unlocksWindZoneId
        );
        if (targetZone) targetZone.active = anemometer.calibrated;
      }
      if (anemometer.calibrated) calibratedCount += 1;
      totalWindOutput += anemometer.outputWindMs;
    }

    gameState.calibratedCount = calibratedCount;
    gameState.towerGauges = this._buildGaugeSnapshots();
    gameState.puzzleProgress = this._computePuzzleProgress();
    gameState.windSpeedMs =
      this.anemometers.length > 0
        ? totalWindOutput / this.anemometers.length
        : Math.abs(ambientWindMs);

    // Track player status and nearest in-range rotor angle for HUD
    if (this.player.climbing) {
      gameState.playerStatus = "CLIMBING";
    } else if (!this.player.grounded) {
      gameState.playerStatus = "AIRBORNE";
    } else if (gameState.isLowMoves()) {
      gameState.playerStatus = "LOW MOVES";
    } else {
      gameState.playerStatus = "ACTIVE";
    }

    const nearbyRotor = this.anemometers
      .filter((a) => a.isPlayerInRange(this.player))
      .sort((a, b) => {
        const da = (a.centerX - this.player.centerX) ** 2 + (a.centerY - this.player.centerY) ** 2;
        const db = (b.centerX - this.player.centerX) ** 2 + (b.centerY - this.player.centerY) ** 2;
        return da - db;
      })[0];

    gameState.activeRotorInfo = nearbyRotor
      ? {
          label: nearbyRotor.towerLabel,
          angleDeg: nearbyRotor.angleDeg,
          windMs: nearbyRotor.outputWindMs,
          calibrated: nearbyRotor.calibrated,
        }
      : null;

    if (!prevAllCalibrated && gameState.isAllCalibrated()) {
      events.objectiveCompleted = true;
      this.vfx.emitPuzzleSuccess(this.goal.x + this.goal.width * 0.5, this.goal.y + 20);
      this.camera.shake(3.5, 0.22);
    }

    for (const zone of this.windZones) {
      zone.update(dt);
      if (zone.active && Math.random() < dt * 8) {
        const sx = zone.x + Math.random() * zone.width;
        const sy = zone.y + Math.random() * zone.height;
        const vx = zone.forceX !== 0 ? Math.sign(zone.forceX) * 140 : 0;
        const vy = zone.forceY < 0 ? -150 : 0;
        this.vfx.emitWindStreak(sx, sy, vx, vy);
      }
    }

    for (const obstacle of this.obstacles) {
      const prevHopperState = obstacle.hopperState;
      obstacle.update(dt);
      if (obstacle.type === "auger_hopper") {
        if (obstacle.hopperState === HOPPER_STATES.ACTIVE && Math.random() < dt * 7) {
          this.vfx.emitGrainBurst(obstacle.x + obstacle.width * 0.5, obstacle.y + 4, 2);
        }
        const dx = Math.abs(obstacle.x - this.player.x);
        if (dx < 520) {
          if (
            prevHopperState !== HOPPER_STATES.WARNING &&
            obstacle.hopperState === HOPPER_STATES.WARNING
          ) {
            this.vfx.emitSteam(obstacle.x + obstacle.width * 0.5, obstacle.y, 4);
            events.hopperWarning = true;
          } else if (
            prevHopperState !== HOPPER_STATES.ACTIVE &&
            obstacle.hopperState === HOPPER_STATES.ACTIVE
          ) {
            this.vfx.emitGrainBurst(obstacle.x + obstacle.width * 0.5, obstacle.y, 6);
            this.camera.shake(2.4, 0.14);
            events.hopperActivated = true;
          }
        }
      }
      if (obstacle.hits(this.player)) {
        this.player.triggerDamageFlash();
        this.vfx.emitDamageImpact(this.player.centerX, this.player.centerY);
        this.camera.shake(7, 0.28);
        const msg =
          obstacle.type === "auger_hopper"
            ? "Pulled into an active clogged auger hopper."
            : "Struck a granary hazard.";
        gameState.failLevel(msg);
        return events;
      }
    }

    if (this.player.y > this.worldHeight + 40) {
      this.player.triggerDamageFlash();
      this.camera.shake(5, 0.22);
      gameState.failLevel("Fell into the lower grain hopper.");
      return events;
    }

    if (gameState.isAllCalibrated() && intersects(this.player, this.goal)) {
      this.vfx.emitLevelComplete(
        this.goal.x + this.goal.width * 0.5,
        this.goal.y + this.goal.height * 0.5
      );
      this.camera.shake(4.0, 0.24);
      if (gameState.levelIndex + 1 >= this.totalLevels) {
        gameState.setState("VICTORY");
      } else {
        gameState.setState("LEVEL_COMPLETE");
      }
      return events;
    }

    if (gameState.movesRemaining <= 0) {
      gameState.failLevel("Move budget exhausted before completing the sector.");
    }

    return events;
  }

  /**
   * Generates a context-sensitive puzzle hint for the next misaligned tower.
   */
  getPuzzleHint() {
    const misaligned = this.anemometers.find((a) => !a.calibrated);
    if (!misaligned) {
      return "All towers are equalized! Head to the Crown Exit Hatch.";
    }
    const dir = misaligned.outputWindMs < misaligned.targetWindMs ? "raise" : "lower";
    return `Hint: Adjust ${misaligned.towerLabel} (${misaligned.angleDeg}°) to ${dir} ${misaligned.outputWindMs.toFixed(1)} → ${misaligned.targetWindMs.toFixed(1)} m/s.`;
  }

  _updateMovingPlatforms(dt) {
    for (const plat of this.platforms) {
      if ((!plat.moveX && !plat.moveY) || plat.active === false) {
        plat.dx = 0;
        plat.dy = 0;
        continue;
      }
      const prevX = plat.x;
      const prevY = plat.y;
      plat.phase += dt * (plat.speed ?? 1.2);
      const t = (Math.sin(plat.phase - Math.PI * 0.5) + 1) * 0.5;
      plat.x = plat.originX + (plat.moveX ?? 0) * t;
      plat.y = plat.originY + (plat.moveY ?? 0) * t;
      plat.dx = plat.x - prevX;
      plat.dy = plat.y - prevY;
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean} goalUnlocked
   */
  render(ctx, goalUnlocked) {
    const levelId = this.currentLevel ? this.currentLevel.id : "sector-01";
    this.environment.renderBackdrop(ctx, levelId, this.ambientWindX, this.camera);

    ctx.save();
    ctx.translate(
      -Math.round(this.camera.x + (this.camera.shakeOffsetX || 0)),
      -Math.round(this.camera.y + (this.camera.shakeOffsetY || 0))
    );

    for (const zone of this.windZones) {
      zone.render(ctx);
    }

    this.environment.renderPlatforms(ctx, this.platforms);
    this.environment.renderLadders(ctx, this.ladders);
    if (this.currentLevel && this.currentLevel.isTutorial) {
      this.environment.renderTutorialStencils(ctx);
    }
    this.environment.renderGoalHatch(ctx, this.goal, goalUnlocked);

    for (const item of this.interactables) {
      item.render(ctx, this.player);
    }

    for (const obstacle of this.obstacles) {
      obstacle.render(ctx);
    }

    for (const anemometer of this.anemometers) {
      anemometer.render(ctx, this.player);
    }

    if (this.player) {
      this.player.render(ctx, this.ambientWindX);
    }

    this.vfx.render(ctx);

    ctx.restore();
  }
}
