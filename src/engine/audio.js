const AUDIO_STORAGE_KEY = "g0535_audio_prefs_v1";

/**
 * Complete procedural Web Audio API sound & music system for G0535: Granary Anemometer.
 * Features independent SFX/Music volume, mute toggle, anti-overlap cooldowns,
 * master compressor, browser autoplay unlock, and localStorage persistence.
 */
export class SoundManager {
  /**
   * @param {{ getItem: (k: string) => string | null, setItem: (k: string, v: string) => void } | null} [storage]
   */
  constructor(storage = null) {
    this.storage =
      storage ??
      (typeof window !== "undefined" && window.localStorage ? window.localStorage : null);

    const prefs = this._loadPrefs();
    this.enabled = prefs.enabled;
    this.sfxVolume = prefs.sfxVolume;
    this.musicVolume = prefs.musicVolume;

    this.ctx = null;
    this.compressor = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.unlocked = false;

    this._lastPlayed = new Map();

    if (typeof window !== "undefined") {
      const unlockHandler = () => {
        this.unlock();
        window.removeEventListener("pointerdown", unlockHandler);
        window.removeEventListener("keydown", unlockHandler);
      };
      window.addEventListener("pointerdown", unlockHandler, { passive: true });
      window.addEventListener("keydown", unlockHandler, { passive: true });
    }
  }

  _loadPrefs() {
    const defaults = { enabled: true, sfxVolume: 0.75, musicVolume: 0.45 };
    if (!this.storage) return defaults;
    try {
      const raw = this.storage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return defaults;
      const p = JSON.parse(raw);
      return {
        enabled: typeof p.enabled === "boolean" ? p.enabled : defaults.enabled,
        sfxVolume:
          typeof p.sfxVolume === "number"
            ? Math.max(0, Math.min(1, p.sfxVolume))
            : defaults.sfxVolume,
        musicVolume:
          typeof p.musicVolume === "number"
            ? Math.max(0, Math.min(1, p.musicVolume))
            : defaults.musicVolume,
      };
    } catch {
      return defaults;
    }
  }

  _savePrefs() {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        AUDIO_STORAGE_KEY,
        JSON.stringify({
          enabled: this.enabled,
          sfxVolume: this.sfxVolume,
          musicVolume: this.musicVolume,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Unlocks Web Audio on first user gesture to respect browser autoplay policies.
   */
  unlock() {
    this.unlocked = true;
    const ctx = this._ensureContext();
    if (ctx && !this.musicTimer) {
      this._startMusicLoop();
    }
  }

  _ensureContext() {
    if (!this.unlocked && typeof window !== "undefined") return null;
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.ratio.value = 6;
      this.compressor.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.compressor);

      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.compressor);

      this._initWindBed();
      this._syncGains();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _syncGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterSfx = this.enabled ? this.sfxVolume : 0;
    const masterMusic = this.enabled ? this.musicVolume : 0;
    this.sfxGain.gain.setTargetAtTime(masterSfx, now, 0.03);
    this.musicGain.gain.setTargetAtTime(masterMusic * 0.35, now, 0.08);
  }

  _initWindBed() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.8;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    noise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    noise.start();
  }

  /**
   * Smoothly modulates continuous wind-blowing ambience with gameplay wind intensity.
   * @param {number} intensity 0..1
   */
  updateWindAmbience(intensity) {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const clamped = Math.max(0, Math.min(1, intensity));
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(clamped * 0.11, now, 0.15);
    this.windFilter.frequency.setTargetAtTime(260 + clamped * 420, now, 0.2);
  }

  _startMusicLoop() {
    if (this.musicTimer || typeof window === "undefined") return;
    const bassNotes = [110, 110, 130.81, 98, 110, 110, 146.83, 130.81];
    const padNotes = [220, 261.63, 329.63, 293.66];

    this.musicTimer = window.setInterval(() => {
      if (!this.enabled || this.musicVolume <= 0.01) return;
      const ctx = this._ensureContext();
      if (!ctx || ctx.state !== "running") return;

      const step = this.musicStep++;
      const bassFreq = bassNotes[step % bassNotes.length];
      this._musicTone(bassFreq, 0.36, "triangle", 0.16, 420);

      if (step % 2 === 0) {
        const padFreq = padNotes[Math.floor(step / 2) % padNotes.length];
        this._musicTone(padFreq, 0.72, "sine", 0.09, 900);
      }
    }, 450);
  }

  _musicTone(freq, duration, type, volume, cutoff) {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Anti-overlap cooldown gate to keep simultaneous audio clean.
   * @param {string} key
   * @param {number} minGapMs
   */
  canPlay(key, minGapMs) {
    const now = Date.now();
    const prev = this._lastPlayed.get(key) ?? 0;
    if (now - prev < minGapMs) return false;
    this._lastPlayed.set(key, now);
    return true;
  }

  /**
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this._syncGains();
    this._savePrefs();
  }

  /**
   * @param {number} volume 0..1
   */
  setSfxVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(volume) || 0));
    this._syncGains();
    this._savePrefs();
  }

  /**
   * @param {number} volume 0..1
   */
  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, Number(volume) || 0));
    this._syncGains();
    this._savePrefs();
  }

  playClick() {
    if (!this.canPlay("click", 60)) return;
    this._tone(540, 680, 0.055, "triangle", 0.14);
  }

  playFootstep() {
    if (!this.canPlay("step", 160)) return;
    this._tone(130, 75, 0.045, "triangle", 0.09);
  }

  playJump() {
    if (!this.canPlay("jump", 110)) return;
    this._tone(210, 420, 0.12, "sine", 0.16);
  }

  playLand() {
    if (!this.canPlay("land", 110)) return;
    this._tone(145, 65, 0.075, "triangle", 0.15);
  }

  playRotorTurn(improved = true) {
    if (!this.canPlay("rotor", 80)) return;
    if (improved) {
      this._tone(360, 490, 0.075, "triangle", 0.16);
    } else {
      this._tone(310, 230, 0.085, "triangle", 0.14);
    }
  }

  playGaugeEqualized() {
    if (!this.canPlay("equalized", 120)) return;
    this._tone(520, 780, 0.09, "sine", 0.18);
    setTimeout(() => this._tone(780, 1040, 0.12, "triangle", 0.16), 55);
  }

  playSwitchToggle() {
    if (!this.canPlay("switch", 90)) return;
    this._tone(180, 310, 0.07, "square", 0.1);
  }

  playLowMovesWarning() {
    if (!this.canPlay("lowmoves", 600)) return;
    this._tone(330, 260, 0.12, "sawtooth", 0.12);
    setTimeout(() => this._tone(330, 240, 0.14, "sawtooth", 0.12), 130);
  }

  playHopperWarning() {
    if (!this.canPlay("hopperWarn", 320)) return;
    this._tone(440, 520, 0.06, "square", 0.08);
  }

  playHopperActivate() {
    if (!this.canPlay("hopperAct", 320)) return;
    this._tone(160, 95, 0.15, "sawtooth", 0.12);
  }

  playObjectiveComplete() {
    if (!this.canPlay("obj", 300)) return;
    this._tone(587.33, 880, 0.14, "triangle", 0.18);
    setTimeout(() => this._tone(880, 1174.66, 0.18, "sine", 0.16), 90);
  }

  playHazard() {
    if (!this.canPlay("hazard", 250)) return;
    this._tone(220, 80, 0.24, "sawtooth", 0.18);
  }

  playVictory() {
    if (!this.canPlay("victory", 400)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      setTimeout(() => this._tone(freq, freq * 1.02, 0.16, "triangle", 0.16), i * 85);
    });
  }

  _tone(startFreq, endFreq, duration, type, volume) {
    if (!this.enabled || this.sfxVolume <= 0.01) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  destroy() {
    if (this.musicTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx && typeof this.ctx.close === "function") {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
