(function (global) {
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

  // Tracks the offset between the server's clock and the browser's clock so
  // that requestAnimationFrame-driven rendering can extrapolate smoothly
  // between socket updates without drifting.
  class ServerClock {
    constructor() {
      this.offsetMs = 0;
    }
    sync(serverTimeMs) {
      this.offsetMs = serverTimeMs - Date.now();
    }
    now() {
      return Date.now() + this.offsetMs;
    }
  }

  function computeElapsedSeconds(state, serverClock) {
    if (state.status === "running" && state.startedAt) {
      const delta = (serverClock.now() - state.startedAt) / 1000;
      return clamp(state.elapsedSeconds + delta, 0, state.durationSeconds);
    }
    return clamp(state.elapsedSeconds, 0, state.durationSeconds);
  }

  function computeVirtualSeconds(state, elapsedSeconds) {
    const startSec = timeStrToSeconds(state.startTime) ?? 0;
    const endSec = timeStrToSeconds(state.endTime) ?? 0;
    const duration = state.durationSeconds || 1;
    const fraction = clamp(elapsedSeconds / duration, 0, 1);
    return startSec + fraction * (endSec - startSec);
  }

  function formatDigital(virtualSeconds, opts) {
    opts = opts || {};
    const hour24 = Boolean(opts.hour24);
    const showSeconds = opts.showSeconds !== false;

    let total = Math.floor(((virtualSeconds % 86400) + 86400) % 86400);
    let h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = Math.floor(total % 60);

    let suffix = "";
    if (!hour24) {
      suffix = h >= 12 ? " PM" : " AM";
      h = h % 12;
      if (h === 0) h = 12;
    }

    const hh = hour24 ? String(h).padStart(2, "0") : String(h);
    const mm = String(m).padStart(2, "0");
    const ss = String(s).padStart(2, "0");

    return showSeconds ? `${hh}:${mm}:${ss}${suffix}` : `${hh}:${mm}${suffix}`;
  }

  function formatDuration(totalSeconds) {
    totalSeconds = Math.max(0, Math.round(totalSeconds));
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  global.ClockMath = {
    clamp,
    timeStrToSeconds,
    ServerClock,
    computeElapsedSeconds,
    computeVirtualSeconds,
    formatDigital,
    formatDuration,
  };
})(window);
