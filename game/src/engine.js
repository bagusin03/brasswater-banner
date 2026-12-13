// Battle engine: turns, actions, abilities, objectives and win/lose.
// Every action mutates state and returns visual events for the renderer to play.
import { classOf } from "./config.js";
import { makeRng } from "./rng.js";
import {
  forecastShot, inBounds, livingUnits, manhattan, missReason, reachableTiles,
  splashTiles, terrainAt, terrainChar, unitAt,
} from "./rules.js";
import { isBoss, makeEnemyUnit, makePlayerUnit, resetUnitIds } from "./units.js";

export function createGame(mission, opts = {}) {
  resetUnitIds();
  const seed = opts.seed ?? 1234;
  const level = opts.level ?? 1;
  const state = {
    mission, missionIndex: opts.missionIndex ?? 0, mode: opts.mode ?? "campaign",
    seed, rng: makeRng(seed), terrain: mission.terrain.map((row) => row.split("")),
    units: [], round: 1, phase: "player", selectedId: null,
    log: [], telegraphs: [], captureArmed: false, wavesSpawned: [],
    stats: { shots: 0, hits: 0, kills: 0, damageTaken: 0, healed: 0, moves: 0 },
    banner: "", bannerSub: "",
  };
  mission.squad.forEach(([x, y], i) => state.units.push(makePlayerUnit(i, x, y, level)));
  mission.enemies.forEach(([kind, x, y], i) => {
    state.units.push(makeEnemyUnit(kind, x, y, i, opts.enemyScale ?? 1));
  });
  state.selectedId = state.units[0].id;
  addLog(state, mission.objectiveText + ".", "objective");
  addLog(state, "Round 1 — your move, Warden.", "turn");
  return state;
}

export function addLog(state, text, kind = "info") {
  state.log.push({ text, kind, round: state.round });
  if (state.log.length > 60) state.log.shift();
}

export function selectedUnit(state) {
  return state.units.find((u) => u.id === state.selectedId && u.alive)
    || livingUnits(state, "player")[0] || null;
}

function applyDamage(state, target, amount, events, sourceName) {
  let remaining = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) events.push({ type: "float", x: target.x, y: target.y, text: "shield -" + absorbed, color: "#9fd8ff" });
  }
  target.hp -= remaining;
  if (target.side === "player") state.stats.damageTaken += remaining;
  events.push({ type: "float", x: target.x, y: target.y, text: "-" + remaining, color: remaining > 0 ? "#ffdf6b" : "#cfd8e3" });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    target.overwatch = false;
    if (target.side === "enemy") state.stats.kills++;
    events.push({ type: "death", unitId: target.id, x: target.x, y: target.y, side: target.side });
    addLog(state, target.name + " is destroyed" + (sourceName ? " by " + sourceName : "") + ".", "kill");
  }
  return remaining;
}

export function explodeBarrel(state, x, y, events, depth = 0) {
  if (terrainChar(state, x, y) !== "B" || depth > 4) return;
  state.terrain[y][x] = ".";
  events.push({ type: "explosion", x, y });
  addLog(state, "A powder barrel detonates!", "boom");
  for (const tile of splashTiles({ x, y })) {
    const victim = unitAt(state, tile.x, tile.y);
    if (victim) applyDamage(state, victim, 6, events, "the barrel");
    if (terrainChar(state, tile.x, tile.y) === "B") explodeBarrel(state, tile.x, tile.y, events, depth + 1);
  }
}

function resolveShot(state, attacker, target, events, opts = {}) {
  const forecast = forecastShot(state, attacker, target, opts);
  const roll = state.rng.next() * 100;
  state.stats.shots++;
  const hit = roll < forecast.hit;
  const event = {
    type: "shot", fromX: attacker.x, fromY: attacker.y, toX: target.x, toY: target.y,
    side: attacker.side, hit, crit: false, dmg: 0, weapon: classOf(attacker).weapon,
  };
  events.push(event);
  if (!hit) {
    const reason = missReason(forecast, roll);
    events.push({ type: "float", x: target.x, y: target.y, text: "MISS", color: "#cfd8e3" });
    addLog(state, attacker.name + " fires at " + target.name + ": " + reason + ".", "miss");
    return { hit: false, forecast };
  }
  state.stats.hits++;
  let dmg = state.rng.range(forecast.dmgMin, forecast.dmgMax);
  const crit = state.rng.chance(forecast.crit);
  if (crit) dmg = Math.round(dmg * 1.5);
  dmg = Math.max(1, dmg - forecast.armor);
  event.crit = crit;
  event.dmg = dmg;
  addLog(state, attacker.name + " hits " + target.name + " for " + dmg
    + (crit ? " (critical!)" : "") + (forecast.armor ? " after armour" : "") + ".", "hit");
  applyDamage(state, target, dmg, events, attacker.name);
  return { hit: true, dmg, crit, forecast };
}

function triggerOverwatch(state, mover, events) {
  if (!mover.alive) return;
  const watchers = livingUnits(state, mover.side === "player" ? "enemy" : "player")
    .filter((u) => u.overwatch);
  for (const watcher of watchers) {
    if (!mover.alive) break;
    const d = manhattan(watcher, mover);
    const def = classOf(watcher);
    if (d >= def.minRange && d <= def.range) {
      watcher.overwatch = false;
      addLog(state, watcher.name + "'s overwatch triggers!", "turn");
      resolveShot(state, watcher, mover, events, { overwatch: true });
    }
  }
}

export function doMove(state, unit, dest) {
  const events = [];
  if (!unit.alive || unit.ap <= 0) return events;
  const reach = reachableTiles(state, unit, classOf(unit).move);
  const node = reach.get(dest.x + "," + dest.y);
  if (!node || node.cost === 0) return events;
  if (!unit.movedFrom) unit.movedFrom = { x: unit.x, y: unit.y };
  unit.ap--;
  state.stats.moves++;
  unit.facing = dest.x >= unit.x ? 1 : -1;
  events.push({ type: "move", unitId: unit.id, path: node.path });
  unit.x = dest.x;
  unit.y = dest.y;
  addLog(state, unit.name + " moves to " + terrainAt(state, dest.x, dest.y).name.toLowerCase() + ".", "move");
  triggerOverwatch(state, unit, events);
  checkEnd(state, events);
  return events;
}

export function undoMove(state, unit) {
  const events = [];
  if (!unit.movedFrom || unit.ap >= 2) return events;
  if (unitAt(state, unit.movedFrom.x, unit.movedFrom.y)) return events;
  events.push({ type: "move", unitId: unit.id, path: [{ x: unit.x, y: unit.y }, { ...unit.movedFrom }] });
  unit.x = unit.movedFrom.x;
  unit.y = unit.movedFrom.y;
  unit.movedFrom = null;
  unit.ap = Math.min(2, unit.ap + 1);
  addLog(state, unit.name + " falls back (move undone).", "move");
  return events;
}

export function doAttack(state, unit, target) {
  const events = [];
  if (!unit.alive || unit.ap <= 0 || !target.alive) return events;
  unit.ap--;
  unit.facing = target.x >= unit.x ? 1 : -1;
  const result = resolveShot(state, unit, target, events);
  if (result.hit && unit.cls === "spitter" && target.alive) {
    target.poison = 2;
    addLog(state, target.name + " is poisoned by brine.", "status");
    events.push({ type: "float", x: target.x, y: target.y, text: "POISON", color: "#b7e26b" });
  }
  checkEnd(state, events);
  return events;
}

export function doAttackBarrel(state, unit, tile) {
  const events = [];
  if (!unit.alive || unit.ap <= 0) return events;
  unit.ap--;
  events.push({ type: "shot", fromX: unit.x, fromY: unit.y, toX: tile.x, toY: tile.y, side: unit.side, hit: true, dmg: 0 });
  addLog(state, unit.name + " shoots the powder barrel!", "boom");
  explodeBarrel(state, tile.x, tile.y, events);
  checkEnd(state, events);
  return events;
}

export function doSpecial(state, unit, target) {
  const events = [];
  if (!unit.alive || unit.ap <= 0 || unit.cooldown > 0) return events;
  const def = classOf(unit);
  unit.ap--;
  unit.cooldown = 3;
  if (target) unit.facing = target.x >= unit.x ? 1 : -1;
  addLog(state, unit.name + " uses " + def.special + "!", "special");

  if (unit.cls === "warden" && target) {
    const result = resolveShot(state, unit, target, events, { special: true });
    if (result.hit && target.alive) {
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      const nx = target.x + dx, ny = target.y + dy;
      const blocker = inBounds(nx, ny) ? unitAt(state, nx, ny) : null;
      if (!inBounds(nx, ny) || blocker || !terrainAt(state, nx, ny).passable) {
        addLog(state, target.name + " slams into an obstacle (+2).", "hit");
        applyDamage(state, target, 2, events, unit.name);
        if (terrainChar(state, nx, ny) === "B") explodeBarrel(state, nx, ny, events);
      } else {
        events.push({ type: "move", unitId: target.id, path: [{ x: target.x, y: target.y }, { x: nx, y: ny }] });
        target.x = nx; target.y = ny;
        if (terrainAt(state, nx, ny).wet) {
          addLog(state, target.name + " is shoved into the tide (+2).", "hit");
          applyDamage(state, target, 2, events, unit.name);
        }
      }
    }
  } else if (unit.cls === "lancer" && target) {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    resolveShot(state, unit, target, events, { special: true });
    const behind = unitAt(state, target.x + dx, target.y + dy);
    if (behind && behind.side !== unit.side) {
      addLog(state, "The lance pierces through to " + behind.name + "!", "special");
      resolveShot(state, unit, behind, events, { special: true });
    }
  } else if (unit.cls === "mortar" && target) {
    events.push({ type: "shot", fromX: unit.x, fromY: unit.y, toX: target.x, toY: target.y, side: unit.side, hit: true, dmg: 0, arc: true });
    events.push({ type: "explosion", x: target.x, y: target.y });
    for (const tile of splashTiles(target)) {
      const victim = unitAt(state, tile.x, tile.y);
      if (victim) applyDamage(state, victim, state.rng.range(4, 6), events, unit.name);
      if (terrainChar(state, tile.x, tile.y) === "B") explodeBarrel(state, tile.x, tile.y, events);
    }
  } else if (unit.cls === "tidecaller" && target) {
    const healed = Math.min(7, target.maxHp - target.hp);
    target.hp += healed;
    target.poison = 0;
    target.shield += 4;
    state.stats.healed += healed;
    events.push({ type: "heal", x: target.x, y: target.y });
    events.push({ type: "float", x: target.x, y: target.y, text: "+" + healed + " HP", color: "#7ee0a3" });
    addLog(state, target.name + " mends " + healed + " HP and gains a tide shield.", "heal");
  } else if (unit.cls === "scout" && target) {
    target.marked = 2;
    events.push({ type: "float", x: target.x, y: target.y, text: "MARKED", color: "#ffd166" });
    addLog(state, target.name + " is marked: allies gain +15 hit, +20 crit.", "status");
  } else if (unit.cls === "conductor") {
    for (const ally of livingUnits(state, "enemy")) {
      if (manhattan(unit, ally) <= 2) {
        ally.shield += 4;
        ally.empowered = 2;
        events.push({ type: "float", x: ally.x, y: ally.y, text: "CRESCENDO", color: "#ffd166" });
      }
    }
    addLog(state, "The Conductor's crescendo shields the choir (+4 shield, +2 damage).", "special");
  } else if (unit.cls === "leviathan" && target) {
    for (const tile of splashTiles(target)) {
      state.telegraphs.push({ x: tile.x, y: tile.y, dmg: 8 });
    }
    events.push({ type: "telegraph", x: target.x, y: target.y });
    addLog(state, "The Leviathan paints a burning cross — move out before its next turn!", "special");
  } else if (target) {
    resolveShot(state, unit, target, events, { special: true });
  }
  checkEnd(state, events);
  return events;
}

export function doOverwatch(state, unit) {
  const events = [];
  if (!unit.alive || unit.ap <= 0) return events;
  unit.ap = 0;
  unit.overwatch = true;
  events.push({ type: "float", x: unit.x, y: unit.y, text: "OVERWATCH", color: "#9fd8ff" });
  addLog(state, unit.name + " sets overwatch.", "turn");
  return events;
}

export function doWait(state, unit) {
  if (unit.alive) unit.ap = 0;
  return [];
}

function tickStatuses(state, side, events) {
  for (const unit of livingUnits(state, side)) {
    unit.ap = 2;
    unit.movedFrom = null;
    unit.overwatch = false;
    if (unit.cooldown > 0) unit.cooldown--;
    if (unit.marked > 0) unit.marked--;
    if (unit.empowered > 0) unit.empowered--;
    if (unit.poison > 0) {
      unit.poison--;
      addLog(state, unit.name + " suffers 2 brine poison damage.", "status");
      applyDamage(state, unit, 2, events, "brine poison");
    }
  }
}

export function endPlayerPhase(state) {
  const events = [];
  if (state.phase !== "player") return events;
  state.captureArmed = livingUnits(state, "player")
    .some((u) => terrainAt(state, u.x, u.y).shrine);
  if (state.captureArmed && state.mission.objective === "capture") {
    addLog(state, "The shrine is held — survive the Choir's turn to ring the bell!", "objective");
  }
  state.phase = "enemy";
  state.banner = "RUST CHOIR TURN";
  state.bannerSub = "Round " + state.round;
  addLog(state, "— Rust Choir turn, round " + state.round + " —", "turn");
  // Telegraphs painted last enemy phase fire now: the player had a full turn to move.
  if (state.telegraphs.length) {
    const tiles = state.telegraphs;
    state.telegraphs = [];
    events.push({ type: "explosion", x: tiles[0].x, y: tiles[0].y, big: true });
    addLog(state, "The furnace salvo lands!", "boom");
    for (const tile of tiles) {
      const victim = unitAt(state, tile.x, tile.y);
      if (victim) applyDamage(state, victim, tile.dmg, events, "the salvo");
      if (terrainChar(state, tile.x, tile.y) === "B") explodeBarrel(state, tile.x, tile.y, events);
    }
  }
  tickStatuses(state, "enemy", events);
  checkEnd(state, events);
  return events;
}

export function finishEnemyPhase(state) {
  const events = [];
  if (state.phase !== "enemy") return events;
  if (state.mission.objective === "capture" && state.captureArmed
      && livingUnits(state, "player").some((u) => terrainAt(state, u.x, u.y).shrine)) {
    return winBattle(state, events, "The drowned bell rings across Bellwater!");
  }
  state.round++;
  if (state.mission.objective === "survive" && state.round > (state.mission.surviveRounds || 6)) {
    return winBattle(state, events, "The tide turns. The narrows hold!");
  }
  for (const wave of state.mission.waves || []) {
    if (wave.round === state.round && !state.wavesSpawned.includes(wave.round)) {
      state.wavesSpawned.push(wave.round);
      wave.units.forEach(([kind, x, y], i) => {
        if (!unitAt(state, x, y)) state.units.push(makeEnemyUnit(kind, x, y, i + state.round));
      });
      state.banner = "REINFORCEMENTS";
      state.bannerSub = "More rust on the tide";
      addLog(state, "Reinforcements clank ashore!", "objective");
      events.push({ type: "wave" });
    }
  }
  state.phase = "player";
  state.banner = "YOUR TURN";
  state.bannerSub = "Round " + state.round + " · " + state.mission.objectiveText;
  addLog(state, "— Your turn, round " + state.round + " —", "turn");
  tickStatuses(state, "player", events);
  const first = livingUnits(state, "player").find((u) => u.ap > 0);
  if (first) state.selectedId = first.id;
  checkEnd(state, events);
  return events;
}

function winBattle(state, events, message) {
  state.phase = "won";
  state.banner = "VICTORY";
  state.bannerSub = message;
  addLog(state, message, "objective");
  events.push({ type: "victory" });
  return events;
}

export function checkEnd(state, events = []) {
  if (state.phase === "won" || state.phase === "lost") return events;
  if (livingUnits(state, "player").length === 0) {
    state.phase = "lost";
    state.banner = "THE LANTERNS GO DARK";
    state.bannerSub = "Your squad has fallen. Rewind the tide and try again.";
    addLog(state, "The squad has fallen.", "objective");
    events.push({ type: "defeat" });
    return events;
  }
  const enemies = livingUnits(state, "enemy");
  if (state.mission.objective === "rout" && enemies.length === 0) {
    return winBattle(state, events, "Every automaton is scrap. The shoal is yours.");
  }
  if (state.mission.objective === "boss") {
    const bossAlive = enemies.some((u) => isBoss(u));
    const bossExisted = state.units.some((u) => isBoss(u));
    if (bossExisted && !bossAlive) {
      return winBattle(state, events, "The great engine falls silent.");
    }
  }
  return events;
}

export function battleStars(state) {
  if (state.phase !== "won") return 0;
  let stars = 1;
  if (state.round <= state.mission.par) stars++;
  const squadHp = livingUnits(state, "player").reduce((s, u) => s + u.hp, 0);
  const squadMax = state.units.filter((u) => u.side === "player").reduce((s, u) => s + u.maxHp, 0);
  if (squadHp >= squadMax * 0.6) stars++;
  return stars;
}

export function turnOrder(state) {
  const players = livingUnits(state, "player");
  const enemies = livingUnits(state, "enemy");
  return state.phase === "enemy" ? [...enemies, ...players] : [...players, ...enemies];
}
