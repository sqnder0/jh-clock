(function () {
  const { ServerClock, computeElapsedSeconds, computeVirtualSeconds, formatDigital } = window.ClockMath;

  const svg = document.getElementById("clock-svg");
  const ticksGroup = document.getElementById("ticks");
  const numeralsGroup = document.getElementById("numerals");
  const handHour = document.getElementById("hand-hour");
  const handMinute = document.getElementById("hand-minute");
  const handSecond = document.getElementById("hand-second");
  const digitalEl = document.getElementById("digital");
  const titleEl = document.getElementById("title");
  const badgeEl = document.getElementById("status-badge");
  const messageEl = document.getElementById("message");

  const serverClock = new ServerClock();
  let state = null;

  function buildFace() {
    ticksGroup.innerHTML = "";
    numeralsGroup.innerHTML = "";
    for (let i = 0; i < 60; i++) {
      const angle = (i / 60) * 360;
      const isHour = i % 5 === 0;
      const r1 = isHour ? 86 : 92;
      const r2 = 96;
      const rad = (angle * Math.PI) / 180;
      const x1 = 100 + r1 * Math.sin(rad);
      const y1 = 100 - r1 * Math.cos(rad);
      const x2 = 100 + r2 * Math.sin(rad);
      const y2 = 100 - r2 * Math.cos(rad);
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", x1.toFixed(2));
      line.setAttribute("y1", y1.toFixed(2));
      line.setAttribute("x2", x2.toFixed(2));
      line.setAttribute("y2", y2.toFixed(2));
      line.setAttribute("class", isHour ? "tick tick--hour" : "tick tick--minute");
      ticksGroup.appendChild(line);
    }
    for (let n = 1; n <= 12; n++) {
      const angle = (n / 12) * 360;
      const r = 74;
      const rad = (angle * Math.PI) / 180;
      const x = 100 + r * Math.sin(rad);
      const y = 100 - r * Math.cos(rad);
      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("x", x.toFixed(2));
      text.setAttribute("y", (y + 4).toFixed(2));
      text.setAttribute("class", "numeral");
      text.textContent = String(n);
      numeralsGroup.appendChild(text);
    }
  }

  function applyDisplay() {
    if (!state) return;
    titleEl.textContent = state.display.title || "Clock";
    document.title = state.display.title || "Clock";
    svg.style.setProperty("--accent", state.display.accentColor || "#2563eb");
    handSecond.style.display = state.display.showSeconds ? "" : "none";

    if (state.message.enabled && state.message.text) {
      messageEl.textContent = state.message.text;
      messageEl.hidden = false;
    } else {
      messageEl.hidden = true;
    }
  }

  function applyStatusBadge() {
    if (!state) return;
    badgeEl.textContent = state.status;
    badgeEl.className = `badge badge--${state.status}`;
  }

  function render() {
    if (!state) {
      requestAnimationFrame(render);
      return;
    }
    const elapsed = computeElapsedSeconds(state, serverClock);
    const virtualSeconds = computeVirtualSeconds(state, elapsed);

    const secOfMinute = virtualSeconds % 60;
    const minutesTotal = virtualSeconds / 60;
    const hoursTotal = virtualSeconds / 3600;

    const secondDeg = secOfMinute * 6;
    const minuteDeg = (minutesTotal % 60) * 6;
    const hourDeg = (hoursTotal % 12) * 30;

    handSecond.setAttribute("transform", `rotate(${secondDeg} 100 100)`);
    handMinute.setAttribute("transform", `rotate(${minuteDeg} 100 100)`);
    handHour.setAttribute("transform", `rotate(${hourDeg} 100 100)`);

    digitalEl.textContent = formatDigital(virtualSeconds, {
      hour24: state.display.hour24,
      showSeconds: state.display.showSeconds,
    });

    requestAnimationFrame(render);
  }

  buildFace();
  requestAnimationFrame(render);

  const socket = io();
  socket.on("state", (snapshot) => {
    serverClock.sync(snapshot.serverTime);
    state = snapshot;
    applyDisplay();
    applyStatusBadge();
  });
})();
