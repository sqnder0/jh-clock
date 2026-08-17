const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { ClockStore } = require("./src/store");

const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const store = new ClockStore();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/state", (req, res) => {
  res.json(store.getSnapshot());
});

app.post("/api/settings", (req, res) => {
  const result = store.updateSettings(req.body || {});
  if (!result.ok) {
    return res.status(400).json({ ok: false, errors: result.errors });
  }
  res.json({ ok: true, state: result.snapshot });
});

app.post("/api/elapsed", (req, res) => {
  const { elapsedSeconds } = req.body || {};
  if (typeof elapsedSeconds !== "number" || !Number.isFinite(elapsedSeconds)) {
    return res.status(400).json({ ok: false, error: "elapsedSeconds must be a number" });
  }
  const snapshot = store.setElapsed(elapsedSeconds);
  res.json({ ok: true, state: snapshot });
});

const VALID_ACTIONS = ["start", "resume", "pause", "restart", "stop"];
app.post("/api/control/:action", (req, res) => {
  const { action } = req.params;
  if (!VALID_ACTIONS.includes(action)) {
    return res.status(400).json({ ok: false, error: "Unknown action" });
  }
  const snapshot = store[action]();
  res.json({ ok: true, state: snapshot });
});

io.on("connection", (socket) => {
  socket.emit("state", store.getSnapshot());
});

store.on("change", (snapshot) => {
  io.emit("state", snapshot);
});

server.listen(PORT, () => {
  console.log(`jh-clock listening on port ${PORT}`);
});
