# jh-clock

A scaled analog + digital clock with an admin panel. The clock doesn't just
show the current time of day — it sweeps a *virtual* time range (by default
6:00 AM → 12:00 PM) over a *real-world* duration you control, so you can, for
example, make the clock run from 6 AM to 12 PM in 20 real minutes. Every
connected clock page updates live (via WebSockets) whenever the admin changes
anything.

## Pages

- `/` — the clock display: analog clock face, digital readout, and an
  optional message underneath.
- `/admin.html` — the admin panel. **Not password-protected** — anyone with
  the URL can control the clock, so keep the link private or put it behind
  your own auth/proxy if that matters for your deployment.

## What the admin panel controls

- **Schedule**: virtual start time, virtual end time, and the real-world
  duration the run takes (accepts `mm:ss` or `hh:mm:ss`, e.g. `20:00` for 20
  minutes).
- **Loop**: automatically restart from the beginning when the run reaches
  the end time.
- **Actual amount passed**: manually set/scrub the elapsed time within the
  current run, either by typing a duration or dragging the slider — works
  whether the clock is running, paused, or stopped.
- **Controls**: Start (from the beginning), Resume (continue from where it's
  paused), Pause, Restart (jump back to the beginning and keep running), and
  Stop (reset to the beginning and halt).
- **Message**: enable/disable and edit the text shown under the clock.
- **Display**: accent color, show/hide the seconds hand & seconds digits, and
  independently toggle the analog and digital clock on or off (at least one
  must stay visible). The digital readout always uses 24-hour ("military")
  time.

All of this is broadcast live over Socket.IO, so the clock page (and any
other open admin tabs) update within a fraction of a second of a change,
without a page refresh.

## How the "virtual time" math works

The server is the source of truth. It stores:

- `startTime` / `endTime` — the virtual clock face range.
- `durationSeconds` — how long (in real seconds) the run takes to cross
  that range.
- `elapsedSeconds` / `status` — how far into the run it is, and whether
  it's running, paused, stopped, or finished.

At any real moment, `fraction = elapsed / duration`, and the virtual time
shown is `startTime + fraction * (endTime - startTime)`. Clients don't poll
for smoothness — they get the state snapshot over a socket and then
extrapolate locally with `requestAnimationFrame`, using the server's
clock offset so the hands sweep smoothly even when heavily sped up. The
server also re-broadcasts periodically and whenever the run reaches its end
(to stop or loop it), so every open tab — including the admin's "elapsed"
readout — stays in sync.

State is persisted to `data/state.json` so it survives a server restart. If
the process restarts mid-run, the clock resumes **paused** at wherever it
left off, rather than silently continuing to advance while the process was
down.

## Running locally

```bash
npm install
npm start
```

Then open `http://localhost:3000` for the clock and
`http://localhost:3000/admin.html` for the admin panel. The port can be
overridden with the `PORT` environment variable.

## Deploying with Nixpacks

No extra configuration is needed — Nixpacks auto-detects this as a Node app
from `package.json` and runs `npm install` followed by `npm start`. Point
your Nixpacks-based platform (Railway, Coolify, Northflank, etc.) at this
repo and deploy; it will bind to the `PORT` the platform provides.

If your platform's filesystem is ephemeral (wiped on every deploy), the
clock's saved state will reset to the defaults on redeploy — the clock
itself keeps running fine between deploys since the process doesn't
restart on its own, but plan around that if you rely on persisted settings
surviving a redeploy.

## Project structure

```
server.js            Express + Socket.IO server, REST API
src/store.js          Server-authoritative clock state & persistence
public/index.html      Clock display page
public/admin.html       Admin panel
public/js/clock-math.js Shared virtual-time math (used by both pages)
public/js/clock.js      Clock page logic
public/js/admin.js      Admin page logic
public/css/            Stylesheets
data/state.json         Persisted state (created on first run)
```
