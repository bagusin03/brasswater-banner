// Deterministic screenshot scenes (?shot=1..4): real battle states, posed mid-action
// so the contact sheet shows the grid, ranges, forecast, campaign and victory.
import { addLog, createGame } from "./engine.js";
import { MISSIONS } from "./maps.js";

function place(state, name, x, y, hp, ap = 2) {
  const unit = state.units.find((u) => u.name === name)
    || state.units.find((u) => u.cls === name);
  if (!unit) return null;
  unit.x = x; unit.y = y;
  if (hp !== undefined) unit.hp = Math.min(unit.maxHp, hp);
  unit.ap = ap;
  return unit;
}

function shotOne(app) {
  // The Drowned Bell, round 4: Mortar forecasts a marked Bulwark on the shrine.
  const state = createGame(MISSIONS[2], { seed: 2026, missionIndex: 2, level: 2 });
  state.round = 4;
  place(state, "Mara Vane", 4, 4, 17, 1);
  place(state, "Ilya Quill", 7, 4, 13, 2);
  const mortar = place(state, "Boro Fen", 2, 3, 15, 2);
  place(state, "Sefina Rho", 3, 6, 14, 2);
  place(state, "Pip Aldane", 9, 6, 12, 1);
  const bulwark = place(state, "bulwark", 6, 3, 15, 2);
  bulwark.marked = 2;
  place(state, "husk", 5, 4, 8, 2);
  const spitter = state.units.find((u) => u.cls === "spitter");
  spitter.x = 9; spitter.y = 2; spitter.hp = 9;
  state.selectedId = mortar.id;
  app.state = state;
  app.screen = "battle";
  app.mode = null;
  app.hover = { x: 6, y: 3 };
  app.cursor = { x: 6, y: 3 };
  app.forecastTarget = bulwark;
  state.log = [];
  addLog(state, "Pip Aldane marks the Bulwark: +15 hit, +20 crit.", "status");
  addLog(state, "Mara Vane holds the bridge approach.", "move");
  addLog(state, "Brine Spitter fires at Ilya Quill: Missed — broken ruin cover (−25).", "miss");
  addLog(state, "Round 4 — hold the shrine to ring the bell.", "turn");
}

function shotTwo(app) {
  app.screen = "menu";
  app.menuMission = 2;
  app.progress = { unlocked: 3, stars: [3, 2, 0, 0, 0, 0] };
  app.squadLevel = 2;
}

function shotThree(app) {
  // Leviathan finale: telegraphed salvo, Mortar cluster splash preview.
  const state = createGame(MISSIONS[5], { seed: 777, missionIndex: 5, level: 3 });
  state.round = 5;
  place(state, "Mara Vane", 6, 7, 19, 2);
  place(state, "Ilya Quill", 4, 6, 12, 2);
  const mortar = place(state, "Boro Fen", 5, 6, 13, 2);
  place(state, "Sefina Rho", 7, 6, 15, 2);
  place(state, "Pip Aldane", 8, 7, 11, 1);
  const boss = place(state, "leviathan", 6, 1, 27, 2);
  place(state, "bulwark", 4, 2, 18, 2);
  place(state, "bulwark", 8, 2, 21, 2);
  const husks = state.units.filter((u) => u.cls === "husk");
  husks[0].x = 3; husks[0].y = 4; husks[0].hp = 9;
  husks[1].x = 9; husks[1].y = 4; husks[1].hp = 11;
  for (const tile of [{ x: 6, y: 7 }, { x: 7, y: 7 }, { x: 5, y: 7 }, { x: 6, y: 6 }, { x: 6, y: 8 }]) {
    state.telegraphs.push({ ...tile, dmg: 8 });
  }
  state.selectedId = mortar.id;
  app.state = state;
  app.screen = "battle";
  app.mode = "special";
  app.hover = { x: 3, y: 4 };
  app.cursor = { x: 3, y: 4 };
  app.forecastTarget = null;
  state.log = [];
  addLog(state, "The Leviathan paints a burning cross — move out before its next turn!", "special");
  addLog(state, "Pip Aldane hits Leviathan Engine for 7 (critical!).", "hit");
  addLog(state, "Sefina Rho mends 6 HP and gains a tide shield.", "heal");
  addLog(state, "Round 5 — destroy the Leviathan Engine (" + boss.hp + "/" + boss.maxHp + " HP).", "turn");
}

function shotFour(app) {
  const state = createGame(MISSIONS[5], { seed: 777, missionIndex: 5, level: 3 });
  state.round = 7;
  state.phase = "won";
  state.bannerSub = "The great engine falls silent. Furnace Harbour breathes again.";
  place(state, "Mara Vane", 5, 4, 16, 0);
  place(state, "Ilya Quill", 7, 4, 11, 0);
  place(state, "Boro Fen", 5, 6, 12, 0);
  place(state, "Sefina Rho", 7, 6, 14, 0);
  place(state, "Pip Aldane", 8, 5, 10, 0);
  for (const enemy of state.units.filter((u) => u.side === "enemy")) {
    enemy.alive = false; enemy.hp = 0;
  }
  state.stats = { shots: 31, hits: 26, kills: 7, damageTaken: 34, healed: 19, moves: 42 };
  state.log = [];
  addLog(state, "Boro Fen's cluster shell cracks the furnace core.", "boom");
  addLog(state, "Pip Aldane hits Leviathan Engine for 8 (critical!).", "hit");
  addLog(state, "The great engine falls silent.", "objective");
  app.state = state;
  app.screen = "battle";
  app.mode = null;
  app.hover = null;
  app.forecastTarget = null;
}

export function setupShot(app, shot) {
  app.frozenTime = 4200;
  app.effects = [];
  app.busy = false;
  app.autopilot = false;
  app.help = false;
  if (shot === 1) shotOne(app);
  else if (shot === 2) shotTwo(app);
  else if (shot === 3) shotThree(app);
  else if (shot === 4) shotFour(app);
  return app;
}
