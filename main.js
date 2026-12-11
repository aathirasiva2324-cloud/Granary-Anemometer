import { GameLoop } from "./engine/gameLoop.js";
import { InputManager } from "./engine/input.js";
import { SoundManager } from "./engine/audio.js";
import { GameState, GAME_STATES } from "./state/gameState.js";
import { ProgressionStore } from "./state/progressionStore.js";
import { LEVELS } from "./levels/levelData.js";
import { LevelManager } from "./levels/levelManager.js";
import { UIManager } from "./ui/uiManager.js";

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const touchRoot = document.getElementById("touch-controls");

const input = new InputManager(canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT, touchRoot);
const sound = new SoundManager();
const progression = new ProgressionStore();
const levelManager = new LevelManager(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const gameState = new GameState(levelManager.totalLevels);

let lastOverlayState = null;
let lowMovesNotified = false;

function configureCanvasDPR() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = LOGICAL_WIDTH * dpr;
  canvas.height = LOGICAL_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function loadCurrentLevel() {
  const meta = levelManager.loadLevel(gameState.levelIndex);
  gameState.resetForLevel(
    gameState.levelIndex,
    meta.name,
    meta.requiredAnemometers,
    meta.targetWindMs,
    meta.moveBudget
  );
  gameState.towerGauges = meta.towerGauges;
  gameState.puzzleProgress = meta.puzzleProgress;
  gameState.windSpeedMs = meta.targetWindMs;
  lowMovesNotified = false;

  if (gameState.levelIndex === 0) {
    ui.showNotification(
      "Calibration Room: Move with A/D, Jump with Space, Adjust rotors with E.",
      "info",
      4200
    );
  }
}

function syncUI() {
  ui.syncHUD(gameState);
  if (lastOverlayState !== gameState.current) {
    ui.syncOverlay(gameState);
    lastOverlayState = gameState.current;
  }
}

const ui = new UIManager(LEVELS, progression, {
  onStartLevel: (index) => {
    if (!progression.isLevelUnlocked(index)) return;
    const lvl = LEVELS[index];
    ui.runLevelTransition(
      () => {
        gameState.resetCampaign();
        gameState.levelIndex = index;
        loadCurrentLevel();
        gameState.setState(GAME_STATES.PLAYING);
        syncUI();
      },
      { kicker: "ENTERING SECTOR", title: lvl ? lvl.name : `Level ${index + 1}` }
    );
  },
  onResume: () => {
    gameState.setState(GAME_STATES.PLAYING);
    syncUI();
  },
  onNextLevel: () => {
    const nextIdx = gameState.levelIndex + 1;
    const nextLvl = LEVELS[nextIdx];
    ui.runLevelTransition(
      () => {
        gameState.levelIndex = nextIdx;
        loadCurrentLevel();
        gameState.setState(GAME_STATES.PLAYING);
        syncUI();
      },
      { kicker: "NEXT SECTOR", title: nextLvl ? nextLvl.name : `Level ${nextIdx + 1}` }
    );
  },
  onRestartLevel: () => {
    const curLvl = LEVELS[gameState.levelIndex];
    ui.runLevelTransition(
      () => {
        loadCurrentLevel();
        gameState.setState(GAME_STATES.PLAYING);
        syncUI();
      },
      { kicker: "RESETTING SECTOR", title: curLvl ? curLvl.name : "Restarting..." }
    );
  },
  onRequestRestart: () => {
    gameState.requestRestartConfirm();
    syncUI();
  },
  onCancelRestart: () => {
    gameState.cancelRestartConfirm();
    syncUI();
  },
  onRestartCampaign: () => {
    ui.runLevelTransition(
      () => {
        gameState.resetCampaign();
        loadCurrentLevel();
        gameState.setState(GAME_STATES.PLAYING);
        syncUI();
      },
      { kicker: "NEW SHIFT", title: LEVELS[0].name }
    );
  },
  onTogglePause: () => {
    if (gameState.current === GAME_STATES.PLAYING) {
      gameState.setState(GAME_STATES.PAUSED);
    } else if (gameState.current === GAME_STATES.PAUSED) {
      gameState.setState(GAME_STATES.PLAYING);
    }
    syncUI();
  },
  onReturnToMenu: () => {
    ui.runLevelTransition(
      () => {
        ui.refreshLevelSelect();
        gameState.setState(GAME_STATES.MENU);
        syncUI();
      },
      { kicker: "GRANARY G0535", title: "Main Menu" }
    );
  },
  onToggleSound: () => {
    sound.setEnabled(!sound.enabled);
    return sound.enabled;
  },
  onSfxVolumeChange: (val) => {
    sound.setSfxVolume(val);
  },
  onMusicVolumeChange: (val) => {
    sound.setMusicVolume(val);
  },
  onButtonSound: () => {
    sound.playClick();
  },
  onRequestHint: () => {
    if (gameState.current === GAME_STATES.PLAYING) {
      ui.showNotification(levelManager.getPuzzleHint(), "info", 3800);
    }
  },
});

function update(dt) {
  if (input.consumePausePress()) {
    if (gameState.current === GAME_STATES.PLAYING) {
      gameState.setState(GAME_STATES.PAUSED);
    } else if (gameState.current === GAME_STATES.PAUSED) {
      gameState.setState(GAME_STATES.PLAYING);
    } else if (gameState.current === GAME_STATES.RESTART_CONFIRM) {
      gameState.cancelRestartConfirm();
    }
  }

  if (input.consumeRestartPress()) {
    if (
      gameState.current === GAME_STATES.PLAYING ||
      gameState.current === GAME_STATES.PAUSED
    ) {
      gameState.requestRestartConfirm();
    } else if (gameState.current === GAME_STATES.GAME_OVER) {
      loadCurrentLevel();
      gameState.setState(GAME_STATES.PLAYING);
    }
  }

  if (gameState.current === GAME_STATES.MENU) {
    levelManager.environment.update(dt, 38);
    sound.updateWindAmbience(0.18);
  } else if (gameState.current === GAME_STATES.PLAYING) {
    const prevGrounded = levelManager.player ? levelManager.player.grounded : false;

    gameState.tick(dt);
    const events = levelManager.update(input, gameState, dt);

    if (input.consumeHintPress()) {
      sound.playClick();
      ui.showNotification(levelManager.getPuzzleHint(), "info", 3800);
    }

    if (levelManager.player) {
      if (prevGrounded && !levelManager.player.grounded && levelManager.player.vy < -150) {
        sound.playJump();
      } else if (!prevGrounded && levelManager.player.grounded) {
        sound.playLand();
      } else if (levelManager.player.grounded && Math.abs(levelManager.player.vx) > 45) {
        sound.playFootstep();
      }
    }

    sound.updateWindAmbience(Math.min(1, gameState.windSpeedMs / 18));

    if (events.switchToggled) {
      sound.playSwitchToggle();
      ui.showNotification(`Control: ${events.switchLabel}`, "info", 1800);
    }

    if (events.rotorAdjusted) {
      if (events.gaugeEqualized) {
        sound.playGaugeEqualized();
        const bonusTxt =
          events.refundedMoves > 0 ? ` (+${events.refundedMoves} Moves)` : "";
        ui.showNotification(`${events.equalizedLabel} Equalized!${bonusTxt}`, "success");
      } else {
        sound.playRotorTurn(events.rotorImproved);
      }
    }

    if (events.hopperWarning) {
      sound.playHopperWarning();
    }
    if (events.hopperActivated) {
      sound.playHopperActivate();
    }

    if (events.objectiveCompleted) {
      sound.playObjectiveComplete();
      ui.showNotification("All Towers Equalized! Crown Exit Hatch Unlocked.", "success", 3400);
    }

    if (gameState.isLowMoves() && !lowMovesNotified) {
      lowMovesNotified = true;
      sound.playLowMovesWarning();
      ui.showNotification(`Low Move Budget: ${gameState.movesRemaining} remaining!`, "warn", 2800);
    }

    if (gameState.current === GAME_STATES.GAME_OVER) {
      sound.playHazard();
      ui.flashDamageVignette();
      ui.showNotification(gameState.lastFailureReason || "Shift interrupted!", "danger", 3000);
    } else if (
      gameState.current === GAME_STATES.LEVEL_COMPLETE ||
      gameState.current === GAME_STATES.VICTORY
    ) {
      const currentLvl = LEVELS[gameState.levelIndex];
      if (currentLvl) {
        progression.markLevelCompleted(
          currentLvl.id,
          gameState.levelIndex,
          gameState.levelTime,
          gameState.movesRemaining,
          LEVELS.length
        );
        ui.refreshLevelSelect();
      }
      sound.playVictory();
      ui.flashLevelComplete();
      ui.showNotification("Sector Cleared!", "success", 3000);
    }
  } else {
    sound.updateWindAmbience(0);
  }

  input.endFrame();
  syncUI();
}

function render() {
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  if (gameState.current === GAME_STATES.MENU) {
    levelManager.environment.renderMenuShowcase(ctx);
  } else {
    levelManager.render(ctx, gameState.isAllCalibrated());
  }
}

configureCanvasDPR();
window.addEventListener("resize", configureCanvasDPR);

loadCurrentLevel();
ui.syncSoundState(sound.enabled, sound.sfxVolume, sound.musicVolume);
syncUI();

const loop = new GameLoop(update, render);
loop.start();

window.addEventListener("pagehide", () => {
  loop.stop();
  input.destroy();
  sound.destroy();
  window.removeEventListener("resize", configureCanvasDPR);
});
