export const GAME_STATES = Object.freeze({
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  RESTART_CONFIRM: "RESTART_CONFIRM",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  VICTORY: "VICTORY",
});

/**
 * Centralized state container for game flow and telemetry.
 */
export class GameState {
  /**
   * @param {number} totalLevels
   */
  constructor(totalLevels) {
    this.totalLevels = totalLevels;
    this.current = GAME_STATES.MENU;
    this.previousState = GAME_STATES.MENU;
    this.levelIndex = 0;
    this.levelName = "";
    this.calibratedCount = 0;
    this.requiredAnemometers = 0;
    this.levelTime = 0;
    this.totalTime = 0;
    this.deaths = 0;
    this.windSpeedMs = 0;
    this.targetWindMs = 10.0;
    this.towerGauges = [];
    this.puzzleProgress = 0;
    this.lastAdjustmentTrend = "";
    this.playerStatus = "READY";
    this.activeRotorInfo = null;
    this.moveBudget = 30;
    this.movesRemaining = 30;
    this.moveChangeSeq = 0;
    this.lastMoveDelta = 0;
    this.lastFailureReason = "";
  }

  /**
   * @param {number} index
   * @param {string} name
   * @param {number} requiredAnemometers
   * @param {number} [targetWindMs=10.0]
   * @param {number} [moveBudget=30]
   */
  resetForLevel(index, name, requiredAnemometers, targetWindMs = 10.0, moveBudget = 30) {
    this.levelIndex = index;
    this.levelName = name;
    this.calibratedCount = 0;
    this.requiredAnemometers = requiredAnemometers;
    this.targetWindMs = targetWindMs;
    this.towerGauges = [];
    this.puzzleProgress = 0;
    this.lastAdjustmentTrend = "";
    this.playerStatus = "ACTIVE";
    this.activeRotorInfo = null;
    this.moveBudget = Math.max(1, moveBudget);
    this.movesRemaining = this.moveBudget;
    this.moveChangeSeq = 0;
    this.lastMoveDelta = 0;
    this.levelTime = 0;
    this.lastFailureReason = "";
  }

  /**
   * Consumes moves strictly, clamping at 0 so the budget never becomes negative.
   * @param {number} [amount=1]
   * @returns {boolean} true if moves were available and consumed
   */
  consumeMove(amount = 1) {
    const cost = Math.max(0, Math.floor(amount));
    if (cost === 0) return true;
    if (this.movesRemaining <= 0) {
      this.movesRemaining = 0;
      return false;
    }
    this.movesRemaining = Math.max(0, this.movesRemaining - cost);
    this.lastMoveDelta = -cost;
    this.moveChangeSeq += 1;
    return true;
  }

  /**
   * Refunds moves for exact-match achievements.
   * @param {number} amount
   */
  refundMoves(amount) {
    const bonus = Math.max(0, Math.floor(amount));
    if (bonus === 0) return;
    this.movesRemaining += bonus;
    this.lastMoveDelta = bonus;
    this.moveChangeSeq += 1;
  }

  isLowMoves() {
    return this.movesRemaining > 0 && this.movesRemaining <= 5;
  }

  resetCampaign() {
    this.totalTime = 0;
    this.deaths = 0;
    this.levelIndex = 0;
  }

  /**
   * @param {string} nextState
   */
  setState(nextState) {
    if (!Object.values(GAME_STATES).includes(nextState)) {
      throw new Error(`Invalid game state: ${nextState}`);
    }
    if (this.current !== nextState) {
      this.previousState = this.current;
      this.current = nextState;
    }
  }

  requestRestartConfirm() {
    if (
      this.current === GAME_STATES.PLAYING ||
      this.current === GAME_STATES.PAUSED
    ) {
      this.setState(GAME_STATES.RESTART_CONFIRM);
    }
  }

  cancelRestartConfirm() {
    if (this.current === GAME_STATES.RESTART_CONFIRM) {
      const returnTo =
        this.previousState === GAME_STATES.PAUSED
          ? GAME_STATES.PAUSED
          : GAME_STATES.PLAYING;
      this.current = returnTo;
    }
  }

  isAllCalibrated() {
    return this.calibratedCount >= this.requiredAnemometers;
  }

  /**
   * @param {number} dt
   */
  tick(dt) {
    if (this.current === GAME_STATES.PLAYING) {
      this.levelTime += dt;
      this.totalTime += dt;
    }
  }

  /**
   * @param {string} reason
   */
  failLevel(reason) {
    this.deaths += 1;
    this.lastFailureReason = reason;
    this.current = GAME_STATES.GAME_OVER;
  }
}
