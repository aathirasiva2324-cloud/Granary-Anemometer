import { GAME_STATES } from "../state/gameState.js";

/**
 * Manages DOM HUD telemetry, Main Menu & sub-screens, and in-game overlays.
 */
export class UIManager {
  /**
   * @param {Array} levels
   * @param {{
   *   onStartLevel: (index: number) => void,
   *   onResume: () => void,
   *   onNextLevel: () => void,
   *   onRestartLevel: () => void,
   *   onRestartCampaign: () => void,
   *   onTogglePause: () => void,
   *   onReturnToMenu: () => void,
   *   onToggleSound: () => boolean,
   *   onButtonSound?: () => void
   * }} handlers
   */
  constructor(levels, progression, handlers) {
    this.levels = levels;
    this.progression = progression;
    this.handlers = handlers;
    this.touchMode = "AUTO";

    this.appShell = document.getElementById("app");
    this.hudBar = document.getElementById("hud-bar");
    this.hudLevel = document.getElementById("hud-level");
    this.hudStatus = document.getElementById("hud-status");
    this.hudAnemometers = document.getElementById("hud-anemometers");
    this.hudWind = document.getElementById("hud-wind");
    this.hudRotorChip = document.getElementById("hud-rotor-chip");
    this.hudRotorAngle = document.getElementById("hud-rotor-angle");
    this.hudHatchStatus = document.getElementById("hud-hatch-status");
    this.hudMovesBox = document.getElementById("hud-moves-box");
    this.hudMoves = document.getElementById("hud-moves");
    this.hudMovesWarn = document.getElementById("hud-moves-warn");
    this._lastMoveChangeSeq = -1;
    this.towerGaugeBar = document.getElementById("tower-gauge-bar");
    this.gaugeTargetValue = document.getElementById("gauge-target-value");
    this.towerGaugesList = document.getElementById("tower-gauges-list");
    this.puzzleTrendBadge = document.getElementById("puzzle-trend-badge");
    this.puzzleProgressPct = document.getElementById("puzzle-progress-pct");
    this.puzzleProgressFill = document.getElementById("puzzle-progress-fill");
    this.btnHudSound = document.getElementById("btn-hud-sound");
    this.btnHint = document.getElementById("btn-hint");
    this.btnRestart = document.getElementById("btn-restart");
    this.btnPause = document.getElementById("btn-pause");
    this.objectivePill = document.getElementById("objective-pill");
    this.toastBanner = document.getElementById("toast-banner");
    this.damageVignette = document.getElementById("damage-vignette");
    this.levelCompleteFlash = document.getElementById("level-complete-flash");
    this.levelTransition = document.getElementById("level-transition");
    this.transitionKicker = document.getElementById("transition-kicker");
    this.transitionTitle = document.getElementById("transition-title");
    this._toastTimer = null;
    this._damageTimer = null;
    this._completeFlashTimer = null;
    this._transitioning = false;

    // Main Menu elements
    this.mainMenu = document.getElementById("main-menu");
    this.menuViews = {
      home: document.getElementById("menu-view-home"),
      levels: document.getElementById("menu-view-levels"),
      howto: document.getElementById("menu-view-howto"),
      settings: document.getElementById("menu-view-settings"),
    };
    this.btnMenuPlay = document.getElementById("menu-btn-play");
    this.btnMenuLevels = document.getElementById("menu-btn-levels");
    this.btnMenuHowto = document.getElementById("menu-btn-howto");
    this.btnMenuSettings = document.getElementById("menu-btn-settings");
    this.btnMenuSound = document.getElementById("menu-btn-sound");
    this.menuSoundBadge = document.getElementById("menu-sound-badge");
    this.settingsSoundToggle = document.getElementById("settings-sound-toggle");
    this.settingsSfxVolume = document.getElementById("settings-sfx-volume");
    this.settingsSfxVal = document.getElementById("settings-sfx-val");
    this.settingsMusicVolume = document.getElementById("settings-music-volume");
    this.settingsMusicVal = document.getElementById("settings-music-val");
    this.settingsTouchMode = document.getElementById("settings-touch-mode");
    this.levelSelectList = document.getElementById("level-select-list");

    // In-game overlay elements
    this.overlay = document.getElementById("overlay-screen");
    this.overlayCard = this.overlay.querySelector(".overlay-card");
    this.overlayKicker = document.getElementById("overlay-kicker");
    this.overlayTitle = document.getElementById("overlay-title");
    this.overlaySubtitle = document.getElementById("overlay-subtitle");
    this.overlayStats = document.getElementById("overlay-stats");
    this.btnPrimary = document.getElementById("btn-primary");
    this.btnSecondary = document.getElementById("btn-secondary");
    this.btnMenuReturn = document.getElementById("btn-menu-return");

    this._primaryAction = () => {};
    this._secondaryAction = () => {};

    this._bindEvents();
    this._populateLevelSelect();
  }

  _playClick() {
    if (this.handlers.onButtonSound) {
      this.handlers.onButtonSound();
    }
  }

  _bindEvents() {
    this.btnMenuPlay.addEventListener("click", () => {
      this._playClick();
      this.handlers.onStartLevel(0);
    });

    this.btnMenuLevels.addEventListener("click", () => {
      this._playClick();
      this.refreshLevelSelect();
      this.showMenuView("levels");
    });

    this.btnMenuHowto.addEventListener("click", () => {
      this._playClick();
      this.showMenuView("howto");
    });

    this.btnMenuSettings.addEventListener("click", () => {
      this._playClick();
      this.showMenuView("settings");
    });

    document.querySelectorAll("[data-menu-back]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._playClick();
        this.showMenuView("home");
      });
    });

    const handleSoundToggle = () => {
      const nextEnabled = this.handlers.onToggleSound();
      this.syncSoundState(nextEnabled);
      if (nextEnabled) this._playClick();
    };

    this.btnMenuSound.addEventListener("click", handleSoundToggle);
    this.settingsSoundToggle.addEventListener("click", handleSoundToggle);
    if (this.btnHudSound) {
      this.btnHudSound.addEventListener("click", handleSoundToggle);
    }

    this.settingsTouchMode.addEventListener("click", () => {
      this._playClick();
      this._cycleTouchMode();
    });

    if (this.settingsSfxVolume) {
      this.settingsSfxVolume.addEventListener("input", (e) => {
        const val = Number(e.target.value) / 100;
        if (this.settingsSfxVal) this.settingsSfxVal.textContent = `${e.target.value}%`;
        if (this.handlers.onSfxVolumeChange) this.handlers.onSfxVolumeChange(val);
      });
    }

    if (this.settingsMusicVolume) {
      this.settingsMusicVolume.addEventListener("input", (e) => {
        const val = Number(e.target.value) / 100;
        if (this.settingsMusicVal) this.settingsMusicVal.textContent = `${e.target.value}%`;
        if (this.handlers.onMusicVolumeChange) this.handlers.onMusicVolumeChange(val);
      });
    }

    this.btnPrimary.addEventListener("click", () => {
      this._playClick();
      this._primaryAction();
    });
    this.btnSecondary.addEventListener("click", () => {
      this._playClick();
      this._secondaryAction();
    });
    this.btnMenuReturn.addEventListener("click", () => {
      this._playClick();
      this.showMenuView("home");
      this.handlers.onReturnToMenu();
    });
    this.btnHint.addEventListener("click", () => {
      this._playClick();
      if (this.handlers.onRequestHint) this.handlers.onRequestHint();
    });
    this.btnRestart.addEventListener("click", () => {
      this._playClick();
      if (this.handlers.onRequestRestart) {
        this.handlers.onRequestRestart();
      } else {
        this.handlers.onRestartLevel();
      }
    });
    this.btnPause.addEventListener("click", () => {
      this._playClick();
      this.handlers.onTogglePause();
    });
  }

  refreshLevelSelect() {
    this._populateLevelSelect();
  }

  flashDamageVignette() {
    if (!this.damageVignette) return;
    this.damageVignette.classList.add("active");
    if (this._damageTimer) clearTimeout(this._damageTimer);
    this._damageTimer = setTimeout(() => {
      this.damageVignette.classList.remove("active");
    }, 360);
  }

  flashLevelComplete() {
    if (!this.levelCompleteFlash) return;
    this.levelCompleteFlash.classList.add("active");
    if (this._completeFlashTimer) clearTimeout(this._completeFlashTimer);
    this._completeFlashTimer = setTimeout(() => {
      this.levelCompleteFlash.classList.remove("active");
    }, 420);
  }

  /**
   * Smoothly transitions between levels or screens with an industrial airlock banner.
   * @param {() => void} onMidpoint
   * @param {{ kicker?: string, title?: string }} [meta={}]
   */
  runLevelTransition(onMidpoint, meta = {}) {
    if (!this.levelTransition) {
      onMidpoint();
      return;
    }
    if (this._transitioning) return;
    this._transitioning = true;

    if (this.transitionKicker) {
      this.transitionKicker.textContent = meta.kicker ?? "SECTOR G0535";
    }
    if (this.transitionTitle) {
      this.transitionTitle.textContent = meta.title ?? "Loading...";
    }

    this.levelTransition.classList.add("active");
    setTimeout(() => {
      onMidpoint();
      setTimeout(() => {
        this.levelTransition.classList.remove("active");
        this._transitioning = false;
      }, 150);
    }, 240);
  }

  _populateLevelSelect() {
    this.levelSelectList.innerHTML = "";
    this.levels.forEach((lvl, index) => {
      const unlocked = this.progression.isLevelUnlocked(index);
      const stats = this.progression.getLevelStats(lvl.id);
      const completed = Boolean(stats?.completed);

      const row = document.createElement("div");
      row.className = "level-item";
      if (!unlocked) row.classList.add("locked");
      if (completed) row.classList.add("completed");

      const info = document.createElement("div");
      const header = document.createElement("div");
      header.className = "level-item-header";

      const title = document.createElement("div");
      title.className = "level-item-title";
      title.textContent = lvl.name;

      const badge = document.createElement("span");
      badge.className = `level-status-badge ${
        completed ? "completed" : unlocked ? "unlocked" : "locked"
      }`;
      badge.textContent = completed ? "COMPLETED" : unlocked ? "UNLOCKED" : "LOCKED";

      header.appendChild(title);
      header.appendChild(badge);

      const meta = document.createElement("div");
      meta.className = "level-item-meta";
      if (!unlocked) {
        meta.textContent = "Complete previous level to unlock";
      } else if (completed && stats) {
        meta.textContent = `${lvl.anemometers.length} Towers • Best ${stats.bestTime.toFixed(1)}s (${stats.bestMovesLeft} moves left)`;
      } else {
        meta.textContent = `${lvl.anemometers.length} Towers • Target ${lvl.targetWindMs.toFixed(1)} m/s • ${lvl.moveBudget} Moves`;
      }

      info.appendChild(header);
      info.appendChild(meta);

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "level-play-btn";
      playBtn.textContent = unlocked ? (completed ? "Replay" : "Play") : "Locked";
      playBtn.disabled = !unlocked;
      if (unlocked) {
        playBtn.addEventListener("click", () => {
          this._playClick();
          this.handlers.onStartLevel(index);
        });
      }

      row.appendChild(info);
      row.appendChild(playBtn);
      this.levelSelectList.appendChild(row);
    });
  }

  /**
   * @param {"home" | "levels" | "howto" | "settings"} viewName
   */
  showMenuView(viewName) {
    Object.entries(this.menuViews).forEach(([key, el]) => {
      el.classList.toggle("active", key === viewName);
    });
  }

  /**
   * @param {boolean} enabled
   * @param {number} [sfxVolume]
   * @param {number} [musicVolume]
   */
  syncSoundState(enabled, sfxVolume, musicVolume) {
    const label = enabled ? "ON" : "OFF";
    this.menuSoundBadge.textContent = label;
    this.menuSoundBadge.classList.toggle("on", enabled);
    this.btnMenuSound.setAttribute("aria-pressed", String(enabled));

    this.settingsSoundToggle.textContent = label;
    this.settingsSoundToggle.classList.toggle("on", enabled);
    this.settingsSoundToggle.setAttribute("aria-pressed", String(enabled));

    if (this.btnHudSound) {
      this.btnHudSound.textContent = `Sound: ${label}`;
      this.btnHudSound.setAttribute("aria-pressed", String(enabled));
    }

    if (typeof sfxVolume === "number" && this.settingsSfxVolume) {
      const pct = Math.round(sfxVolume * 100);
      this.settingsSfxVolume.value = String(pct);
      if (this.settingsSfxVal) this.settingsSfxVal.textContent = `${pct}%`;
    }
    if (typeof musicVolume === "number" && this.settingsMusicVolume) {
      const pct = Math.round(musicVolume * 100);
      this.settingsMusicVolume.value = String(pct);
      if (this.settingsMusicVal) this.settingsMusicVal.textContent = `${pct}%`;
    }
  }

  _cycleTouchMode() {
    const order = ["AUTO", "ON", "OFF"];
    const next = order[(order.indexOf(this.touchMode) + 1) % order.length];
    this.touchMode = next;
    this.settingsTouchMode.textContent = next;
    this.settingsTouchMode.classList.toggle("on", next === "ON");

    this.appShell.classList.remove("touch-force-on", "touch-force-off");
    if (next === "ON") this.appShell.classList.add("touch-force-on");
    if (next === "OFF") this.appShell.classList.add("touch-force-off");
  }

  /**
   * Displays a temporary notification toast on the stage.
   * @param {string} message
   * @param {"success" | "warn" | "danger" | "info"} [kind="success"]
   * @param {number} [durationMs=2600]
   */
  showNotification(message, kind = "success", durationMs = 2600) {
    if (!this.toastBanner) return;
    this.toastBanner.textContent = message;
    this.toastBanner.className = `toast-banner ${kind}`;
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastBanner.classList.add("hidden");
    }, durationMs);
  }

  /**
   * @param {import("../state/gameState.js").GameState} state
   */
  syncHUD(state) {
    const isMenu = state.current === GAME_STATES.MENU;
    this.hudBar.classList.toggle("is-menu", isMenu);
    this.towerGaugeBar.classList.toggle("is-menu", isMenu);
    this.objectivePill.classList.toggle("is-menu", isMenu);

    const allDone = state.isAllCalibrated();
    this.objectivePill.classList.toggle("complete", allDone);
    this.objectivePill.textContent = allDone
      ? "Objective: All gauges equalized! Reach the Crown Exit Hatch."
      : `Objective: Equalize all towers to ${state.targetWindMs.toFixed(1)} m/s (${state.calibratedCount}/${state.requiredAnemometers})`;

    this.hudLevel.textContent = state.levelName || `Level ${state.levelIndex + 1}`;
    this.hudAnemometers.textContent = `${state.calibratedCount} / ${state.requiredAnemometers}`;
    this.hudWind.textContent = `${state.targetWindMs.toFixed(1)} m/s`;
    this.hudMoves.textContent = String(state.movesRemaining);

    // Player status chip
    const statusText =
      state.current === GAME_STATES.GAME_OVER
        ? "HAZARD"
        : state.current === GAME_STATES.LEVEL_COMPLETE || state.current === GAME_STATES.VICTORY
        ? "CLEARED"
        : state.playerStatus || "ACTIVE";
    this.hudStatus.textContent = statusText;
    this.hudStatus.classList.remove("warn", "danger");
    if (statusText === "LOW MOVES") this.hudStatus.classList.add("warn");
    if (statusText === "HAZARD") this.hudStatus.classList.add("danger");

    // Active rotor angle chip
    if (state.activeRotorInfo) {
      this.hudRotorChip.classList.add("active");
      this.hudRotorAngle.textContent = `${state.activeRotorInfo.label}: ${state.activeRotorInfo.angleDeg}°`;
    } else {
      this.hudRotorChip.classList.remove("active");
      this.hudRotorAngle.textContent = "--°";
    }

    // Level completion / hatch status indicator
    this.hudHatchStatus.classList.toggle("open", allDone);
    this.hudHatchStatus.textContent =
      state.current === GAME_STATES.LEVEL_COMPLETE || state.current === GAME_STATES.VICTORY
        ? "CLEARED"
        : allDone
        ? "HATCH OPEN"
        : "HATCH LOCKED";

    const lowMoves = state.isLowMoves();
    this.hudMovesBox.classList.toggle("low-moves", lowMoves && !isMenu);
    this.hudMovesWarn.classList.toggle("hidden", !lowMoves || isMenu);

    if (this._lastMoveChangeSeq !== state.moveChangeSeq) {
      this._lastMoveChangeSeq = state.moveChangeSeq;
      this.hudMoves.classList.remove("pop-spend", "pop-refund");
      if (state.lastMoveDelta > 0) {
        void this.hudMoves.offsetWidth;
        this.hudMoves.classList.add("pop-refund");
      } else if (state.lastMoveDelta < 0) {
        void this.hudMoves.offsetWidth;
        this.hudMoves.classList.add("pop-spend");
      }
    }
    this.gaugeTargetValue.textContent = `${state.targetWindMs.toFixed(1)} m/s`;
    this.btnPause.textContent = state.current === GAME_STATES.PAUSED ? "Resume" : "Pause";

    const pct = Math.max(0, Math.min(100, state.puzzleProgress ?? 0));
    this.puzzleProgressPct.textContent = `${pct}%`;
    this.puzzleProgressFill.style.width = `${pct}%`;

    const trend = state.lastAdjustmentTrend || "READY";
    this.puzzleTrendBadge.textContent = trend;
    this.puzzleTrendBadge.classList.remove("improved", "drifted");
    if (trend === "IMPROVED") this.puzzleTrendBadge.classList.add("improved");
    if (trend === "DRIFTED") this.puzzleTrendBadge.classList.add("drifted");

    this._syncTowerGauges(state.towerGauges);
  }

  /**
   * @param {Array<{ id: string, label: string, windMs: number, minWindMs: number, maxWindMs: number, state: string }>} gauges
   */
  _syncTowerGauges(gauges) {
    if (!gauges || gauges.length === 0) return;

    const signature = gauges
      .map((g) => `${g.id}:${g.windMs.toFixed(1)}:${g.state}`)
      .join("|");
    if (this._lastGaugeSignature === signature) return;
    this._lastGaugeSignature = signature;

    this.towerGaugesList.innerHTML = gauges
      .map((g) => {
        const span = Math.max(0.1, g.maxWindMs - g.minWindMs);
        const norm = Math.max(0, Math.min(1, (g.windMs - g.minWindMs) / span));
        const angleRad = Math.PI + norm * Math.PI;
        const nx = (17 + Math.cos(angleRad) * 11).toFixed(1);
        const ny = (17 + Math.sin(angleRad) * 11).toFixed(1);
        const stateClass = `state-${g.state.toLowerCase()}`;
        const needleColor =
          g.state === "OK" ? "#5eead4" : g.state === "HIGH" ? "#f87171" : "#fbbf24";

        return `
          <div class="tower-gauge-card ${stateClass}">
            <svg class="tower-dial-svg" viewBox="0 0 34 20" aria-hidden="true">
              <path d="M 4 17 A 13 13 0 0 1 12 5" fill="none" stroke="#fbbf24" stroke-width="2.5" opacity="0.45"/>
              <path d="M 12 5 A 13 13 0 0 1 22 5" fill="none" stroke="#5eead4" stroke-width="2.5" opacity="0.65"/>
              <path d="M 22 5 A 13 13 0 0 1 30 17" fill="none" stroke="#f87171" stroke-width="2.5" opacity="0.45"/>
              <line x1="17" y1="17" x2="${nx}" y2="${ny}" stroke="${needleColor}" stroke-width="2.2" stroke-linecap="round"/>
              <circle cx="17" cy="17" r="2.2" fill="#e2a442"/>
            </svg>
            <div class="tower-gauge-info">
              <div class="tower-gauge-top">
                <span class="tower-name">${g.label}</span>
                <span class="tower-state-badge">${g.state}</span>
              </div>
              <span class="tower-speed">${g.windMs.toFixed(1)} m/s</span>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /**
   * @param {import("../state/gameState.js").GameState} state
   */
  syncOverlay(state) {
    if (state.current === GAME_STATES.MENU) {
      this.mainMenu.classList.remove("hidden");
      this.overlay.classList.add("hidden");
      return;
    }

    this.mainMenu.classList.add("hidden");

    if (state.current === GAME_STATES.PLAYING) {
      this.overlay.classList.add("hidden");
      return;
    }

    this.overlay.classList.remove("hidden", "paused");
    this.overlayStats.classList.add("hidden");
    this.btnSecondary.classList.add("hidden");
    this.btnMenuReturn.classList.remove("hidden");
    if (this.overlayCard) {
      this.overlayCard.classList.remove("victory", "danger", "paused");
    }

    switch (state.current) {
      case GAME_STATES.PAUSED: {
        this.overlay.classList.add("paused");
        if (this.overlayCard) this.overlayCard.classList.add("paused");
        this.overlayKicker.textContent = "SHIFT PAUSED";
        this.overlayTitle.textContent = state.levelName;
        this.overlaySubtitle.textContent = "Timers and granary machinery are paused.";
        this._showStats([
          `Towers: ${state.calibratedCount} / ${state.requiredAnemometers}`,
          `Moves Left: ${state.movesRemaining}`,
          `Time: ${state.levelTime.toFixed(1)}s`,
          `Target: ${state.targetWindMs.toFixed(1)} m/s`,
        ]);
        this.btnPrimary.textContent = "Resume";
        this.btnSecondary.textContent = "Restart Level";
        this.btnSecondary.classList.remove("hidden");
        this._primaryAction = this.handlers.onResume;
        this._secondaryAction = this.handlers.onRequestRestart ?? this.handlers.onRestartLevel;
        break;
      }
      case GAME_STATES.RESTART_CONFIRM: {
        this.overlayKicker.textContent = "CONFIRM ACTION";
        this.overlayTitle.textContent = "Restart Level?";
        this.overlaySubtitle.textContent =
          "Current rotor adjustments and remaining moves for this level will reset.";
        this.btnPrimary.textContent = "Confirm Restart";
        this.btnSecondary.textContent = "Cancel";
        this.btnSecondary.classList.remove("hidden");
        this.btnMenuReturn.classList.add("hidden");
        this._primaryAction = this.handlers.onRestartLevel;
        this._secondaryAction = this.handlers.onCancelRestart;
        break;
      }
      case GAME_STATES.LEVEL_COMPLETE: {
        this.overlayKicker.textContent = "CALIBRATION COMPLETE";
        this.overlayTitle.textContent = "Level Completed";
        this.overlaySubtitle.textContent =
          "All tower wind-speed gauges are equalized and Level 2 is unlocked.";
        this._showStats([
          `Towers: ${state.calibratedCount} / ${state.requiredAnemometers}`,
          `Moves Left: ${state.movesRemaining}`,
          `Level Time: ${state.levelTime.toFixed(1)}s`,
          `Target: ${state.targetWindMs.toFixed(1)} m/s`,
        ]);
        this.btnPrimary.textContent = "Next Level";
        this.btnSecondary.textContent = "Replay Level";
        this.btnSecondary.classList.remove("hidden");
        this._primaryAction = this.handlers.onNextLevel;
        this._secondaryAction = this.handlers.onRestartLevel;
        break;
      }
      case GAME_STATES.GAME_OVER: {
        if (this.overlayCard) this.overlayCard.classList.add("danger");
        this.overlayKicker.textContent = "SHIFT INTERRUPTED";
        this.overlayTitle.textContent = "Game Over";
        this.overlaySubtitle.textContent =
          state.lastFailureReason || "Watch your footing in the crosswinds.";
        this._showStats([
          `Towers: ${state.calibratedCount} / ${state.requiredAnemometers}`,
          `Moves Left: ${state.movesRemaining}`,
        ]);
        this.btnPrimary.textContent = "Retry Level";
        this._primaryAction = this.handlers.onRestartLevel;
        break;
      }
      case GAME_STATES.VICTORY: {
        if (this.overlayCard) this.overlayCard.classList.add("victory");
        this.overlayKicker.textContent = "ALL SECTORS STABILIZED";
        this.overlayTitle.textContent = "Final Victory!";
        this.overlaySubtitle.textContent =
          "Sector G0535 is balanced and all granary anemometers are transmitting steady telemetry.";
        this._showStats([
          `Final Towers: ${state.calibratedCount} / ${state.requiredAnemometers}`,
          `Moves Left: ${state.movesRemaining}`,
          `Total Time: ${state.totalTime.toFixed(1)}s`,
          `Incidents: ${state.deaths}`,
        ]);
        this.btnPrimary.textContent = "Play Again";
        this.btnSecondary.textContent = "Replay Finale";
        this.btnSecondary.classList.remove("hidden");
        this._primaryAction = this.handlers.onRestartCampaign;
        this._secondaryAction = this.handlers.onRestartLevel;
        break;
      }
      default:
        break;
    }
  }

  _showStats(lines) {
    this.overlayStats.innerHTML = lines
      .map((text) => `<div>${text}</div>`)
      .join("");
    this.overlayStats.classList.remove("hidden");
  }
}
