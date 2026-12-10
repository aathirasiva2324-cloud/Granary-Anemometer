const STORAGE_KEY = "g0535_granary_progression_v1";

/**
 * Persists level unlock and completion status via localStorage.
 */
export class ProgressionStore {
  /**
   * @param {{ getItem: (k: string) => string | null, setItem: (k: string, v: string) => void } | null} [storage]
   */
  constructor(storage = null) {
    this.storage =
      storage ??
      (typeof window !== "undefined" && window.localStorage ? window.localStorage : null);
    this.data = this._load();
  }

  _defaultData() {
    return {
      unlockedLevelIndices: [0],
      completedLevels: {},
    };
  }

  _load() {
    if (!this.storage) return this._defaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultData();
      const parsed = JSON.parse(raw);
      const unlocked = Array.isArray(parsed.unlockedLevelIndices)
        ? Array.from(new Set([0, ...parsed.unlockedLevelIndices.filter((n) => Number.isInteger(n) && n >= 0)]))
        : [0];
      const completed =
        parsed.completedLevels && typeof parsed.completedLevels === "object"
          ? parsed.completedLevels
          : {};
      return {
        unlockedLevelIndices: unlocked,
        completedLevels: completed,
      };
    } catch {
      return this._defaultData();
    }
  }

  _save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-mode errors gracefully
    }
  }

  /**
   * @param {number} index
   */
  isLevelUnlocked(index) {
    return this.data.unlockedLevelIndices.includes(index);
  }

  /**
   * @param {string} levelId
   */
  isLevelCompleted(levelId) {
    return Boolean(this.data.completedLevels[levelId]?.completed);
  }

  /**
   * @param {string} levelId
   * @returns {{ completed: boolean, bestTime: number, bestMovesLeft: number } | null}
   */
  getLevelStats(levelId) {
    return this.data.completedLevels[levelId] ?? null;
  }

  /**
   * Records level completion, preserves best stats, and unlocks the next level.
   * Never clears previously completed levels.
   * @param {string} levelId
   * @param {number} levelIndex
   * @param {number} elapsedTime
   * @param {number} movesRemaining
   * @param {number} totalLevels
   */
  markLevelCompleted(levelId, levelIndex, elapsedTime, movesRemaining, totalLevels) {
    const prev = this.data.completedLevels[levelId];
    const bestTime = prev ? Math.min(prev.bestTime, elapsedTime) : elapsedTime;
    const bestMovesLeft = prev
      ? Math.max(prev.bestMovesLeft, movesRemaining)
      : movesRemaining;

    this.data.completedLevels[levelId] = {
      completed: true,
      bestTime: Math.round(bestTime * 10) / 10,
      bestMovesLeft,
    };

    const nextIndex = levelIndex + 1;
    if (nextIndex < totalLevels && !this.data.unlockedLevelIndices.includes(nextIndex)) {
      this.data.unlockedLevelIndices.push(nextIndex);
    }

    this._save();
  }
}
