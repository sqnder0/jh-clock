(function () {
  const { ServerClock, computeElapsedSeconds, computeVirtualSeconds, formatDigital, formatDuration } =
    window.ClockMath;

  const el = {
    liveStatus: document.getElementById("live-status"),
    liveVirtual: document.getElementById("live-virtual"),
    liveElapsed: document.getElementById("live-elapsed"),
    progressBar: document.getElementById("progress-bar"),
    btnStart: document.getElementById("btn-start"),
    btnResume: document.getElementById("btn-resume"),
    btnPause: document.getElementById("btn-pause"),
    btnRestart: document.getElementById("btn-restart"),
    btnStop: document.getElementById("btn-stop"),
    form: document.getElementById("settings-form"),
    startTime: document.getElementById("startTime"),
    endTime: document.getElementById("endTime"),
    duration: document.getElementById("duration"),
    loop: document.getElementById("loop"),
    elapsed: document.getElementById("elapsed"),
    elapsedSlider: document.getElementById("elapsed-slider"),
    messageEnabled: document.getElementById("messageEnabled"),
    messageText: document.getElementById("messageText"),
    accentColor: document.getElementById("accentColor"),
    showSeconds: document.getElementById("showSeconds"),
    showAnalog: document.getElementById("showAnalog"),
    showDigital: document.getElementById("showDigital"),
    saveStatus: document.getElementById("save-status"),
  };

  const serverClock = new ServerClock();
  let state = null;
  let editingForm = false;
  let editingSlider = false;

  function parseDurationText(text) {
    const parts = String(text || "").trim().split(":");
    if (parts.length < 2 || parts.length > 3) return null;
    const nums = parts.map((p) => Number(p));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
    let seconds = 0;
    if (nums.length === 2) {
      seconds = nums[0] * 60 + nums[1];
    } else {
      seconds = nums[0] * 3600 + nums[1] * 60 + nums[2];
    }
    return seconds > 0 || parts.every((p) => Number(p) === 0) ? seconds : null;
  }

  function populateForm(s) {
    if (editingForm) return;
    el.startTime.value = s.startTime;
    el.endTime.value = s.endTime;
    el.duration.value = formatDuration(s.durationSeconds);
    el.loop.checked = Boolean(s.loop);
    el.messageEnabled.checked = Boolean(s.message.enabled);
    el.messageText.value = s.message.text || "";
    el.accentColor.value = s.display.accentColor || "#2563eb";
    el.showSeconds.checked = Boolean(s.display.showSeconds);
    el.showAnalog.checked = Boolean(s.display.showAnalog);
    el.showDigital.checked = Boolean(s.display.showDigital);
    el.elapsedSlider.max = String(Math.max(1, Math.round(s.durationSeconds)));
  }

  function updateButtons(s) {
    const status = s.status;
    el.btnStart.disabled = status === "running";
    el.btnResume.disabled = status !== "paused";
    el.btnPause.disabled = status !== "running";
    el.btnRestart.disabled = status === "stopped";
    el.btnStop.disabled = status === "stopped";
  }

  function renderLive() {
    if (state) {
      const elapsed = computeElapsedSeconds(state, serverClock);
      const virtualSeconds = computeVirtualSeconds(state, elapsed);

      el.liveStatus.textContent = state.status;
      el.liveStatus.className = `badge badge--${state.status}`;
      el.liveVirtual.textContent = formatDigital(virtualSeconds, {
        showSeconds: true,
      });
      el.liveElapsed.textContent = `${formatDuration(elapsed)} / ${formatDuration(state.durationSeconds)}`;

      const pct = state.durationSeconds > 0 ? (elapsed / state.durationSeconds) * 100 : 0;
      el.progressBar.style.width = `${Math.min(100, pct)}%`;

      if (!editingSlider) {
        el.elapsedSlider.value = String(Math.round(elapsed));
      }
      if (!editingForm && document.activeElement !== el.elapsed) {
        el.elapsed.value = formatDuration(elapsed);
      }
    }
    requestAnimationFrame(renderLive);
  }

  async function callControl(action) {
    await fetch(`/api/control/${action}`, { method: "POST" });
  }

  el.btnStart.addEventListener("click", () => callControl("start"));
  el.btnResume.addEventListener("click", () => callControl("resume"));
  el.btnPause.addEventListener("click", () => callControl("pause"));
  el.btnRestart.addEventListener("click", () => callControl("restart"));
  el.btnStop.addEventListener("click", () => callControl("stop"));

  [el.startTime, el.endTime, el.duration, el.loop, el.messageEnabled, el.messageText,
   el.accentColor, el.showSeconds, el.showAnalog, el.showDigital].forEach((input) => {
    input.addEventListener("focus", () => { editingForm = true; });
    input.addEventListener("blur", () => { editingForm = false; });
  });

  el.elapsedSlider.addEventListener("mousedown", () => { editingSlider = true; });
  el.elapsedSlider.addEventListener("touchstart", () => { editingSlider = true; });
  el.elapsedSlider.addEventListener("input", () => {
    el.elapsed.value = formatDuration(Number(el.elapsedSlider.value));
  });
  el.elapsedSlider.addEventListener("change", async () => {
    await fetch("/api/elapsed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ elapsedSeconds: Number(el.elapsedSlider.value) }),
    });
    editingSlider = false;
  });

  el.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const durationSeconds = parseDurationText(el.duration.value);
    if (durationSeconds === null || durationSeconds <= 0) {
      el.saveStatus.textContent = "Invalid duration format";
      return;
    }

    const payload = {
      startTime: el.startTime.value,
      endTime: el.endTime.value,
      durationSeconds,
      loop: el.loop.checked,
      message: {
        enabled: el.messageEnabled.checked,
        text: el.messageText.value,
      },
      display: {
        accentColor: el.accentColor.value,
        showSeconds: el.showSeconds.checked,
        showAnalog: el.showAnalog.checked,
        showDigital: el.showDigital.checked,
      },
    };

    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.ok) {
      el.saveStatus.textContent = "Saved.";
      editingForm = false;
    } else {
      el.saveStatus.textContent = `Error: ${(data.errors || []).join(", ")}`;
    }
    setTimeout(() => { el.saveStatus.textContent = ""; }, 3000);

    const elapsedSeconds = parseDurationText(el.elapsed.value);
    if (elapsedSeconds !== null) {
      await fetch("/api/elapsed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ elapsedSeconds }),
      });
    }
  });

  requestAnimationFrame(renderLive);

  const socket = io();
  socket.on("state", (snapshot) => {
    serverClock.sync(snapshot.serverTime);
    state = snapshot;
    populateForm(snapshot);
    updateButtons(snapshot);
  });
})();
