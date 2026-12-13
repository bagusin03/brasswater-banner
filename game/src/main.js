// Brasswater Banner entry point: screens, action flow, enemy phase and Autopilot.
import { performOneAction, performSideTurn } from "./ai.js";
import { isMuted, playSound, setMuted, startAmbient } from "./audio.js";
import { classOf } from "./config.js";
import { spawnEffect } from "./effects.js";
import {
  battleStars, createGame, doAttack, doAttackBarrel, doMove, doOverwatch,
  doSpecial, doWait, endPlayerPhase, finishEnemyPhase, selectedUnit, undoMove,
} from "./engine.js";
import { attachInput, buttonAt, tileFromPoint } from "./input.js";
import { MISSIONS, makeEndless, makeSkirmish } from "./maps.js";
import { draw } from "./render.js";
import { hashSeed } from "./rng.js";
import {
  attackableTargets, hasLineOfSight, livingUnits, manhattan, reachableTiles,
  terrainChar, unitAt,
} from "./rules.js";
import { setupShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => (app.frozenTime !== null && app.frozenTime !== undefined ? app.frozenTime : performance.now());

function loadProgress() {
  try {
    const raw = localStorage.getItem("brasswater-progress-v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.stars)) return { unlocked: parsed.unlocked || 0, stars: parsed.stars };
    }
  } catch { /* storage unavailable: play session-only */ }
  return { unlocked: 0, stars: [0, 0, 0, 0, 0, 0] };
}

function saveProgress() {
  try {
    localStorage.setItem("brasswater-progress-v1", JSON.stringify(app.progress));
  } catch { /* session-only */ }
}

const app = {
  screen: "menu", state: null, buttons: [], effects: [], unitPos: new Map(),
  hover: null, hoverPoint: null, cursor: { x: 1, y: 7 }, mode: null,
  forecastTarget: null, busy: false, autopilot: false, help: false,
  muted: false, banner: null, frozenTime: null, menuMission: 0,
  progress: loadProgress(), squadLevel: 1, resultSaved: false,
  endlessWave: 1, runToken: 0,
};
app.menuMission = Math.min(app.progress.unlocked, MISSIONS.length - 1);
app.squadLevel = 1 + Math.min(2, Math.floor(app.progress.unlocked / 2));

function showBanner(text, sub) {
  app.banner = { text, sub, until: now() + 1600 };
}

function startBattle(mission, opts = {}) {
  app.runToken++;
  app.autopilot = Boolean(opts.autopilot);
  app.state = createGame(mission, {
    seed: opts.seed ?? hashSeed(mission.id + "-" + Date.now()),
    missionIndex: opts.missionIndex ?? 0,
    mode: opts.mode ?? "campaign",
    level: app.squadLevel,
    enemyScale: opts.enemyScale ?? 1,
  });
  app.screen = "battle";
  app.mode = null;
  app.forecastTarget = null;
  app.effects = [];
  app.unitPos = new Map();
  app.resultSaved = false;
  const first = selectedUnit(app.state);
  if (first) app.cursor = { x: first.x, y: first.y };
  showBanner(mission.name.split("· ")[1] || mission.name, mission.objectiveText);
  startAmbient();
  if (app.autopilot) runAutopilot(app.runToken);
}

function startMission(index, autopilot = false) {
  startBattle(MISSIONS[index], { missionIndex: index, seed: 1000 + index * 137, autopilot });
}

function recordResult() {
  const state = app.state;
  if (!state || app.resultSaved || state.phase !== "won") return;
  app.resultSaved = true;
  playSound("victory");
  if (state.mode === "campaign") {
    const i = state.missionIndex;
    app.progress.stars[i] = Math.max(app.progress.stars[i] || 0, battleStars(state));
    app.progress.unlocked = Math.max(app.progress.unlocked, Math.min(MISSIONS.length - 1, i + 1));
    app.squadLevel = 1 + Math.min(2, Math.floor(app.progress.unlocked / 2));
    saveProgress();
  }
}

async function animateMove(event) {
  const path = event.path;
  if (!path || path.length < 2) return;
  playSound("move");
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      app.unitPos.set(event.unitId, {
        x: from.x + (to.x - from.x) * (s / steps),
        y: from.y + (to.y - from.y) * (s / steps),
      });
      await sleep(24);
    }
  }
  app.unitPos.delete(event.unitId);
}

async function playEvents(events) {
  for (const event of events) {
    if (event.type === "move") {
      await animateMove(event);
    } else if (event.type === "shot") {
      spawnEffect(app, event, now());
      playSound("shot");
      await sleep(event.arc ? 520 : 300);
      playSound(event.hit ? "hit" : "miss");
    } else if (event.type === "explosion") {
      spawnEffect(app, event, now());
      playSound("boom");
      await sleep(360);
    } else if (event.type === "death") {
      spawnEffect(app, event, now());
      playSound("death");
      await sleep(320);
    } else if (event.type === "heal") {
      spawnEffect(app, event, now());
      playSound("heal");
      await sleep(320);
    } else if (event.type === "float") {
      spawnEffect(app, event, now());
      if (event.text === "MARKED") playSound("mark");
    } else {
      spawnEffect(app, event, now());
      if (event.type === "victory") playSound("victory");
      if (event.type === "defeat") playSound("defeat");
    }
  }
}

function selectNextReady() {
  const state = app.state;
  const ready = livingUnits(state, "player").filter((u) => u.ap > 0);
  if (ready.length && !ready.some((u) => u.id === state.selectedId)) {
    state.selectedId = ready[0].id;
    app.cursor = { x: ready[0].x, y: ready[0].y };
  }
}

async function afterAction(events) {
  app.busy = true;
  await playEvents(events);
  app.busy = false;
  app.mode = null;
  app.forecastTarget = null;
  selectNextReady();
  recordResult();
  if (app.state.phase === "lost") playSound("defeat");
}

async function runEnemyPhase(token) {
  const state = app.state;
  app.busy = true;
  await playEvents(endPlayerPhase(state));
  if (state.phase === "enemy") {
    showBanner("RUST CHOIR TURN", "Round " + state.round);
    playSound("turn");
    await sleep(650);
    for (const enemy of livingUnits(state, "enemy")) {
      if (token !== app.runToken || state.phase !== "enemy") break;
      for (let guard = 0; guard < 6 && enemy.alive && enemy.ap > 0; guard++) {
        state.selectedId = enemy.id;
        const { events } = performOneAction(state, enemy);
        await playEvents(events);
        await sleep(140);
        if (state.phase !== "enemy") break;
      }
      if (enemy.alive && enemy.ap > 0) doWait(state, enemy);
    }
  }
  if (token !== app.runToken) return;
  if (state.phase === "enemy") {
    await playEvents(finishEnemyPhase(state));
    if (state.phase === "player") {
      showBanner("YOUR TURN", "Round " + state.round + " · " + state.mission.objectiveText);
      playSound("turn");
    }
  }
  app.busy = false;
  app.mode = null;
  app.forecastTarget = null;
  selectNextReady();
  recordResult();
}

async function runAutopilot(token) {
  await sleep(500);
  while (app.autopilot && token === app.runToken && app.screen === "battle") {
    const state = app.state;
    if (!state || state.phase === "won" || state.phase === "lost") break;
    if (state.phase === "player") {
      const unit = livingUnits(state, "player").find((u) => u.ap > 0);
      if (!unit) {
        await runEnemyPhase(token);
        continue;
      }
      state.selectedId = unit.id;
      app.busy = true;
      const { events } = performOneAction(state, unit);
      await playEvents(events);
      app.busy = false;
      recordResult();
      await sleep(220);
    } else if (state.phase === "enemy") {
      await runEnemyPhase(token);
    } else break;
  }
  if (token === app.runToken) {
    app.autopilot = false;
    app.busy = false;
    recordResult();
  }
}

function toggleAutopilot() {
  if (app.screen !== "battle") return;
  app.autopilot = !app.autopilot;
  playSound("select");
  if (app.autopilot && !app.busy) runAutopilot(app.runToken);
}

function validSpecialTarget(unit, tile, occupant) {
  const d = manhattan(unit, tile);
  if (unit.cls === "warden" || unit.cls === "lancer") {
    return occupant && occupant.side === "enemy"
      && attackableTargets(app.state, unit).some((t) => t.id === occupant.id);
  }
  if (unit.cls === "scout") return occupant && occupant.side === "enemy" && d <= 4;
  if (unit.cls === "tidecaller") return occupant && occupant.side === "player" && d <= 3;
  if (unit.cls === "mortar") return d >= 3 && d <= 5 && hasLineOfSight(app.state, unit, tile);
  return false;
}

async function activateTile(tile) {
  const state = app.state;
  if (!state || state.phase !== "player" || app.busy || app.autopilot) return;
  const unit = selectedUnit(state);
  const occupant = unitAt(state, tile.x, tile.y);
  app.cursor = { ...tile };

  if (app.mode === "special" && unit && unit.ap > 0) {
    if (validSpecialTarget(unit, tile, occupant)) {
      const target = unit.cls === "mortar" ? tile : occupant;
      await afterAction(doSpecial(state, unit, target));
    } else playSound("error");
    return;
  }
  if (app.mode === "attack" && unit && unit.ap > 0) {
    if (occupant && occupant.side === "enemy"
        && attackableTargets(state, unit).some((t) => t.id === occupant.id)) {
      await afterAction(doAttack(state, unit, occupant));
    } else if (terrainChar(state, tile.x, tile.y) === "B"
        && manhattan(unit, tile) <= classOf(unit).range
        && hasLineOfSight(state, unit, tile)) {
      await afterAction(doAttackBarrel(state, unit, tile));
    } else playSound("error");
    return;
  }
  if (occupant && occupant.side === "player") {
    state.selectedId = occupant.id;
    app.mode = null;
    app.forecastTarget = null;
    playSound("select");
    return;
  }
  if (!unit || unit.ap <= 0) return;
  if (occupant && occupant.side === "enemy") {
    if (attackableTargets(state, unit).some((t) => t.id === occupant.id)) {
      await afterAction(doAttack(state, unit, occupant));
    } else {
      app.forecastTarget = occupant;
      playSound("error");
    }
    return;
  }
  if (terrainChar(state, tile.x, tile.y) === "B"
      && manhattan(unit, tile) <= classOf(unit).range
      && manhattan(unit, tile) >= classOf(unit).minRange
      && hasLineOfSight(state, unit, tile)) {
    await afterAction(doAttackBarrel(state, unit, tile));
    return;
  }
  const reach = reachableTiles(state, unit, classOf(unit).move);
  if (reach.has(tile.x + "," + tile.y) && reach.get(tile.x + "," + tile.y).cost > 0) {
    await afterAction(doMove(state, unit, tile));
  } else {
    playSound("error");
  }
}

async function handleButton(id) {
  playSound("select");
  startAmbient();
  if (id === "help") { app.help = true; return; }
  if (id === "help-close") { app.help = false; return; }
  if (id === "mute") {
    app.muted = !app.muted;
    setMuted(app.muted);
    return;
  }
  if (id === "menu") {
    app.runToken++;
    app.autopilot = false;
    app.busy = false;
    app.screen = "menu";
    app.help = false;
    if (app.state && app.state.mode === "campaign") app.menuMission = app.state.missionIndex;
    return;
  }
  if (id.startsWith("mission-")) {
    app.menuMission = Number(id.split("-")[1]);
    return;
  }
  if (id === "start") { startMission(app.menuMission); return; }
  if (id === "demo") { startMission(0, true); return; }
  if (id === "skirmish") {
    const seed = Math.floor(Math.random() * 900000) + 1000;
    startBattle(makeSkirmish(seed), { seed, mode: "skirmish" });
    return;
  }
  if (id === "daily") {
    const today = new Date().toISOString().slice(0, 10);
    const seed = hashSeed("brasswater-" + today) % 900000 + 1000;
    startBattle(makeSkirmish(seed), { seed, mode: "daily" });
    return;
  }
  if (id === "endless") {
    app.endlessWave = 1;
    startBattle(makeEndless(1, 4242), { seed: 4242, mode: "endless" });
    return;
  }
  if (id === "next") {
    if (app.state.mode === "endless") {
      app.endlessWave++;
      const wave = app.endlessWave;
      startBattle(makeEndless(wave, 4242), {
        seed: 4242 + wave * 131, mode: "endless", enemyScale: 1 + (wave - 1) * 0.08,
      });
    } else {
      startMission(Math.min(MISSIONS.length - 1, app.state.missionIndex + 1));
    }
    return;
  }
  if (id === "replay") {
    const state = app.state;
    if (state.mode === "campaign") startMission(state.missionIndex);
    else if (state.mode === "endless") {
      startBattle(makeEndless(app.endlessWave, 4242), { seed: state.seed, mode: "endless" });
    } else startBattle(makeSkirmish(state.seed), { seed: state.seed, mode: state.mode });
    return;
  }
  if (app.screen !== "battle" || !app.state) return;
  const state = app.state;
  const unit = selectedUnit(state);
  if (id === "autopilot") { toggleAutopilot(); return; }
  if (state.phase !== "player" || app.busy || app.autopilot) return;
  if (id === "attack") app.mode = app.mode === "attack" ? null : "attack";
  else if (id === "special") app.mode = app.mode === "special" ? null : "special";
  else if (id === "overwatch" && unit) await afterAction(doOverwatch(state, unit));
  else if (id === "wait" && unit) await afterAction(doWait(state, unit));
  else if (id === "undo" && unit) await afterAction(undoMove(state, unit));
  else if (id === "end") {
    app.mode = null;
    await runEnemyPhase(app.runToken);
  }
}

attachInput(canvas, {
  onHover(point) {
    app.hoverPoint = point;
    if (app.screen !== "battle" || !app.state) return;
    app.hover = tileFromPoint(point);
    if (app.hover && app.state.phase === "player") {
      const occupant = unitAt(app.state, app.hover.x, app.hover.y);
      const unit = selectedUnit(app.state);
      if (occupant && occupant.side === "enemy" && unit) app.forecastTarget = occupant;
      else if (app.mode !== "special") app.forecastTarget = null;
    }
  },
  onClick(point) {
    startAmbient();
    const button = buttonAt(app.buttons, point);
    if (button) {
      handleButton(button.id);
      return;
    }
    if (app.help) { app.help = false; return; }
    if (app.screen === "battle") {
      const tile = tileFromPoint(point);
      if (tile) activateTile(tile);
    }
  },
  onCancel() {
    app.mode = null;
    app.help = false;
  },
  onKey(key) {
    startAmbient();
    if (key === "m" || key === "M") { handleButton("mute"); return; }
    if (key === "h" || key === "H" || key === "?") { app.help = !app.help; return; }
    if (key === "Escape") { app.mode = null; app.help = false; return; }
    if (app.screen !== "battle" || !app.state) {
      if (key === "Enter") startMission(app.menuMission);
      return;
    }
    const state = app.state;
    if (key === "f" || key === "F") { toggleAutopilot(); return; }
    if (state.phase !== "player" || app.busy || app.autopilot) return;
    if (key === "Tab") {
      const ready = livingUnits(state, "player").filter((u) => u.ap > 0);
      if (ready.length) {
        const idx = ready.findIndex((u) => u.id === state.selectedId);
        const next = ready[(idx + 1) % ready.length];
        state.selectedId = next.id;
        app.cursor = { x: next.x, y: next.y };
        app.mode = null;
        playSound("select");
      }
    } else if (key === "1") app.mode = "attack";
    else if (key === "2") app.mode = "special";
    else if (key === "3") handleButton("overwatch");
    else if (key === "4" || key === " ") handleButton("wait");
    else if (key === "e" || key === "E") handleButton("end");
    else if (key.startsWith("Arrow")) {
      const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key];
      app.cursor = {
        x: Math.max(0, Math.min(11, app.cursor.x + delta[0])),
        y: Math.max(0, Math.min(8, app.cursor.y + delta[1])),
      };
      app.hover = { ...app.cursor };
      const occupant = unitAt(state, app.cursor.x, app.cursor.y);
      if (occupant && occupant.side === "enemy") app.forecastTarget = occupant;
    } else if (key === "Enter") {
      activateTile(app.cursor);
    }
  },
});

// Headless self-test: ?autotest=1 plays mission 1 with Autopilot vs the Choir.
if (params.has("autotest")) {
  const state = createGame(MISSIONS[0], { seed: 1234 });
  for (let guard = 0; guard < 80 && state.phase !== "won" && state.phase !== "lost"; guard++) {
    performSideTurn(state, state.phase);
  }
  document.title = "AUTOTEST " + state.phase + " rounds=" + state.round;
  app.state = state;
  app.screen = "battle";
  app.frozenTime = 4200;
} else if (params.has("shot")) {
  setupShot(app, Number(params.get("shot")) || 1);
} else if (params.has("demo")) {
  startMission(0, true);
}

function frame() {
  draw(ctx, app, now());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export { app, isMuted };
