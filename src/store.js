const fs = require("fs");
const path = require("path");
const EventEmitter = require("events");

const DATA_DIR = path.join(__dirname, "..", "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");

const DEFAULT_STATE = {
  startTime: "06:00",
  endTime: "12:00",
  durationSeconds: 20 * 60,
  elapsedSeconds: 0,
  status: "stopped", // running | paused | stopped | finished
  startedAt: null, // ms epoch when the current run segment began (for running status)
  loop: false,
  message: {
    enabled: false,
    text: "",
  },
  display: {
    accentColor: "#2563eb",
    showSeconds: true,
    showAnalog: true,
    showDigital: true,
  },
};

function nowMs() {
  return Date.now();
}

function clamp(n, min, max) {
  return Math.min(Math.max(n, min), max);
}

function timeStrToSeconds(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 3600 + min * 60;
}

function isValidHexColor(str) {
  return /^#[0-9a-fA-F]{6}$/.test(String(str || ""));
}

class ClockStore extends EventEmitter {
  constructor() {
    super();
    this.state = this._load();
    // If we restarted mid-run, don't silently keep advancing time offline.
    if (this.state.status === "running") {
      const elapsedSinceStart = this.state.startedAt
        ? (nowMs() - this.state.startedAt) / 1000
        : 0;
      this.state.elapsedSeconds = clamp(
        this.state.elapsedSeconds + elapsedSinceStart,
        0,
        this.state.durationSeconds
      );
      this.state.status = "paused";
      this.state.startedAt = null;
      this._save();
    }

    this._tickTimer = setInterval(() => this._tick(), 500);
  }

  _load() {
    try {
      const raw = fs.readFileSync(STATE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      return this._mergeDefaults(parsed);
    } catch (err) {
      return { ...DEFAULT_STATE };
    }
  }

  _mergeDefaults(partial) {
    return {
      ...DEFAULT_STATE,
      ...partial,
      message: { ...DEFAULT_STATE.message, ...(partial.message || {}) },
      display: { ...DEFAULT_STATE.display, ...(partial.display || {}) },
    };
  }

  _save() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2));
    } catch (err) {
      console.error("Failed to persist state:", err.message);
    }
  }

  _currentElapsedSeconds() {
    if (this.state.status === "running" && this.state.startedAt) {
      const delta = (nowMs() - this.state.startedAt) / 1000;
      return clamp(this.state.elapsedSeconds + delta, 0, this.state.durationSeconds);
    }
    return clamp(this.state.elapsedSeconds, 0, this.state.durationSeconds);
  }

  _tick() {
    if (this.state.status !== "running") return;
    const elapsed = this._currentElapsedSeconds();
    if (elapsed >= this.state.durationSeconds) {
      if (this.state.loop) {
        this.state.elapsedSeconds = 0;
        this.state.startedAt = nowMs();
      } else {
        this.state.elapsedSeconds = this.state.durationSeconds;
        this.state.status = "finished";
        this.state.startedAt = null;
      }
      this._save();
      this.emit("change", this.getSnapshot());
      return;
    }
    // Periodic re-broadcast so every client (esp. admin readouts) stays synced.
    this.emit("change", this.getSnapshot());
  }

  getSnapshot() {
    return {
      ...this.state,
      elapsedSeconds: this._currentElapsedSeconds(),
      serverTime: nowMs(),
    };
  }

  start() {
    this.state.elapsedSeconds = 0;
    this.state.status = "running";
    this.state.startedAt = nowMs();
    this._save();
    this.emit("change", this.getSnapshot());
    return this.getSnapshot();
  }

  resume() {
    if (this.state.status !== "paused") return this.getSnapshot();
    this.state.status = "running";
    this.state.startedAt = nowMs();
    this._save();
    this.emit("change", this.getSnapshot());
    return this.getSnapshot();
  }

  pause() {
    if (this.state.status !== "running") return this.getSnapshot();
    this.state.elapsedSeconds = this._currentElapsedSeconds();
    this.state.status = "paused";
    this.state.startedAt = null;
    this._save();
    this.emit("change", this.getSnapshot());
    return this.getSnapshot();
  }

  restart() {
    this.state.elapsedSeconds = 0;
    this.state.status = "running";
    this.state.startedAt = nowMs();
    this._save();
    this.emit("change", this.getSnapshot());
    return this.getSnapshot();
  }

  stop() {
    this.state.elapsedSeconds = 0;
    this.state.status = "stopped";
    this.state.startedAt = null;
    this._save();
    this.emit("change", this.getSnapshot());
    return this.getSnapshot();
  }

  setElapsed(seconds) {
    const clamped = clamp(Number(seconds) || 0, 0, this.state.durationSeconds);
    this.state.elapsedSeconds = clamped;
    if (this.state.status === "running") {
      this.state.startedAt = nowMs();
    }
    this._save();
    this.emit("change", this.getSnapshot());
    return this.getSnapshot();
  }

  updateSettings(partial) {
    const next = { ...this.state };
    const errors = [];

    if (partial.startTime !== undefined) {
      const s = timeStrToSeconds(partial.startTime);
      if (s === null) errors.push("Invalid startTime");
      else next.startTime = partial.startTime;
    }
    if (partial.endTime !== undefined) {
      const s = timeStrToSeconds(partial.endTime);
      if (s === null) errors.push("Invalid endTime");
      else next.endTime = partial.endTime;
    }
    if (partial.durationSeconds !== undefined) {
      const d = Number(partial.durationSeconds);
      if (!Number.isFinite(d) || d <= 0) errors.push("Invalid durationSeconds");
      else next.durationSeconds = Math.round(d);
    }
    if (partial.loop !== undefined) {
      next.loop = Boolean(partial.loop);
    }
    if (partial.message !== undefined) {
      const msg = partial.message;
      next.message = {
        enabled:
          msg.enabled !== undefined ? Boolean(msg.enabled) : this.state.message.enabled,
        text: msg.text !== undefined ? String(msg.text).slice(0, 2000) : this.state.message.text,
      };
    }
    if (partial.display !== undefined) {
      const d = partial.display;
      const nextDisplay = { ...this.state.display };
      if (d.accentColor !== undefined) {
        if (isValidHexColor(d.accentColor)) nextDisplay.accentColor = d.accentColor;
        else errors.push("Invalid accentColor");
      }
      if (d.showSeconds !== undefined) nextDisplay.showSeconds = Boolean(d.showSeconds);
      if (d.showAnalog !== undefined) nextDisplay.showAnalog = Boolean(d.showAnalog);
      if (d.showDigital !== undefined) nextDisplay.showDigital = Boolean(d.showDigital);
      if (!nextDisplay.showAnalog && !nextDisplay.showDigital) {
        errors.push("At least one of analog/digital clock must be shown");
      }
      next.display = nextDisplay;
    }

    if (errors.length) {
      return { ok: false, errors };
    }

    // Keep elapsed within the (possibly new) duration bound.
    next.elapsedSeconds = clamp(this._currentElapsedSeconds(), 0, next.durationSeconds);
    this.state = next;
    this._save();
    this.emit("change", this.getSnapshot());
    return { ok: true, snapshot: this.getSnapshot() };
  }
}

module.exports = { ClockStore, timeStrToSeconds };
