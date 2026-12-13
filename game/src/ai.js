// Heuristic tactician: drives the Rust Choir, and the player's Autopilot.
// It scores every reachable tile paired with every shot, then takes the best plan.
import { classOf } from "./config.js";
import {
  doAttack, doMove, doOverwatch, doSpecial, doWait, endPlayerPhase, finishEnemyPhase,
} from "./engine.js";
import {
  attackableTargets, forecastShot, key, livingUnits, manhattan, reachableTiles,
  splashTiles, terrainAt, terrainChar, unitAt,
} from "./rules.js";
import { isBoss } from "./units.js";

function targetValue(state, unit, target) {
  let value = 0;
  if (isBoss(target)) value += 26;
  if (target.cls === "tidecaller" || target.cls === "conductor") value += 16;
  if (target.cls === "mortar") value += 10;
  if (target.hp <= 6) value += 14;
  if (state.mission.objective === "capture" && terrainAt(state, target.x, target.y).shrine) value += 30;
  return value;
}

function destinationScore(state, unit, dest) {
  const terrain = terrainAt(state, dest.x, dest.y);
  let score = terrain.cover * 0.55 + terrain.height * 9;
  if (terrain.wet) score -= 6;
  if (state.telegraphs.some((t) => t.x === dest.x && t.y === dest.y)) score -= 120;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (terrainChar(state, dest.x + dx, dest.y + dy) === "B") score -= 9;
  }
  const foes = livingUnits(state, unit.side === "player" ? "enemy" : "player");
  if (foes.length) {
    const nearest = Math.min(...foes.map((f) => manhattan(dest, f)));
    const def = classOf(unit);
    const ideal = def.range >= 3 ? def.range - 1 : 1;
    score -= Math.abs(nearest - ideal) * 3.2;
    // Threat: foes that could reach and shoot this tile next turn.
    for (const foe of foes) {
      const foeDef = classOf(foe);
      if (manhattan(dest, foe) <= foeDef.move + foeDef.range) {
        score -= ((foeDef.dmg[0] + foeDef.dmg[1]) / 2) * 0.55;
      }
    }
  }
  if (unit.side === "player" && state.mission.objective === "capture" && terrain.shrine) score += 85;
  if (unit.side === "enemy" && state.mission.objective === "capture") {
    const shrine = findShrine(state);
    if (shrine) score -= manhattan(dest, shrine) * 2.5;
  }
  if (unit.cls === "conductor") {
    const near = livingUnits(state, "enemy").filter((a) => manhattan(dest, a) <= 2).length;
    score += near * 7;
  }
  if (unit.cls === "tidecaller") {
    const hurt = livingUnits(state, "player").filter((a) => a.hp < a.maxHp * 0.7);
    if (hurt.length) score -= Math.min(...hurt.map((a) => manhattan(dest, a))) * 2;
  }
  return score;
}

function findShrine(state) {
  for (let y = 0; y < state.terrain.length; y++) {
    for (let x = 0; x < state.terrain[y].length; x++) {
      if (state.terrain[y][x] === "L") return { x, y };
    }
  }
  return null;
}

function shotScore(state, unit, dest, target, special) {
  const probe = { ...unit, x: dest.x, y: dest.y };
  const forecast = forecastShot(state, probe, target, { special });
  let score = forecast.expected * 11 + targetValue(state, unit, target);
  if (forecast.lethal) score += 70;
  else if (forecast.likelyKill) score += 34;
  if (unit.cls === "spitter" && target.poison === 0) score += 9;
  if (special && unit.cls === "lancer") {
    const dx = Math.sign(target.x - dest.x), dy = Math.sign(target.y - dest.y);
    const behind = unitAt(state, target.x + dx, target.y + dy);
    if (behind && behind.side !== unit.side) score += 42;
  }
  if (special && unit.cls === "warden") {
    const dx = Math.sign(target.x - dest.x), dy = Math.sign(target.y - dest.y);
    const nx = target.x + dx, ny = target.y + dy;
    if (terrainChar(state, nx, ny) === "B") score += 38;
    else if (terrainAt(state, nx, ny).wet) score += 20;
    else if (!terrainAt(state, nx, ny).passable || unitAt(state, nx, ny)) score += 16;
    if (terrainAt(state, target.x, target.y).shrine) score += 30;
  }
  return score;
}

export function choosePlan(state, unit) {
  const def = classOf(unit);
  const canMoveThenAct = unit.ap >= 2;
  const reach = canMoveThenAct
    ? [...reachableTiles(state, unit, def.move).values()]
    : [{ x: unit.x, y: unit.y, cost: 0 }];
  const foes = livingUnits(state, unit.side === "player" ? "enemy" : "player");
  const allies = livingUnits(state, unit.side);
  let best = { kind: "wait", score: -Infinity, dest: { x: unit.x, y: unit.y } };

  const consider = (plan) => {
    // Deterministic tie-break so a seed always replays identically.
    const tie = plan.dest.x * 0.001 + plan.dest.y * 0.0001 + (plan.target?.id || 0) * 0.00001;
    if (plan.score + tie > best.score) best = { ...plan, score: plan.score + tie };
  };

  for (const dest of reach) {
    const destScore = destinationScore(state, unit, dest);
    const moved = dest.x !== unit.x || dest.y !== unit.y;
    // Move-only plan (uses the last AP, or sets up next round).
    consider({
      kind: moved ? "move" : "wait", dest,
      score: destScore + (unit.ap === 1 && moved ? -14 : 0),
    });
    if (moved && !canMoveThenAct) continue;
    const probe = { ...unit, x: dest.x, y: dest.y };
    for (const target of attackableTargets(state, probe)) {
      consider({
        kind: "attack", dest, target,
        score: destScore * 0.35 + shotScore(state, unit, dest, target, false),
      });
      if (unit.cooldown === 0 && ["warden", "lancer"].includes(unit.cls)) {
        consider({
          kind: "special", dest, target,
          score: destScore * 0.35 + shotScore(state, unit, dest, target, true) + 6,
        });
      }
    }
    if (unit.cooldown > 0) continue;
    if (unit.cls === "scout") {
      for (const target of foes) {
        if (target.marked === 0 && manhattan(probe, target) <= 4) {
          consider({
            kind: "special", dest, target,
            score: destScore * 0.35 + 30 + targetValue(state, unit, target) + target.hp * 0.5,
          });
        }
      }
    }
    if (unit.cls === "tidecaller") {
      for (const ally of allies) {
        const missing = ally.maxHp - ally.hp;
        if (missing >= 3 && manhattan(probe, ally) <= 3) {
          consider({
            kind: "special", dest, target: ally,
            score: destScore * 0.35 + missing * 9 + (ally.hp <= 6 ? 45 : 0),
          });
        }
      }
    }
    if (unit.cls === "mortar") {
      for (const target of foes) {
        const d = manhattan(probe, target);
        if (d < 3 || d > 5) continue;
        let splash = 0;
        for (const tile of splashTiles(target)) {
          const victim = unitAt(state, tile.x, tile.y);
          if (victim) splash += victim.side === unit.side ? -55 : 46 + targetValue(state, unit, victim);
          if (terrainChar(state, tile.x, tile.y) === "B") splash += 30;
        }
        consider({ kind: "special", dest, target, score: destScore * 0.35 + splash });
      }
    }
    if (unit.cls === "conductor") {
      const near = allies.filter((a) => manhattan(probe, a) <= 2 && a.empowered === 0).length;
      if (near >= 2) consider({ kind: "special", dest, target: null, score: destScore * 0.35 + near * 26 });
    }
    if (unit.cls === "leviathan") {
      for (const target of foes) {
        const d = manhattan(probe, target);
        if (d < 2 || d > 5) continue;
        let caught = 0;
        for (const tile of splashTiles(target)) {
          const victim = unitAt(state, tile.x, tile.y);
          if (victim && victim.side !== unit.side) caught += 52;
          if (victim && victim.side === unit.side) caught -= 40;
        }
        if (caught > 0) consider({ kind: "special", dest, target, score: destScore * 0.35 + caught });
      }
    }
  }

  // Overwatch when a ranged unit has cover and foes are closing in.
  if (def.range >= 3 && foes.some((f) => manhattan(unit, f) <= def.range + 3)) {
    consider({
      kind: "overwatch", dest: { x: unit.x, y: unit.y },
      score: destinationScore(state, unit, unit) + 18,
    });
  }
  return best;
}

// Executes one AP worth of the best plan. Returns {events, plan}.
export function performOneAction(state, unit) {
  if (!unit.alive || unit.ap <= 0) return { events: [], plan: { kind: "wait" } };
  const plan = choosePlan(state, unit);
  let events = [];
  const moved = plan.dest && (plan.dest.x !== unit.x || plan.dest.y !== unit.y);
  if (plan.kind === "move" || (moved && ["attack", "special"].includes(plan.kind))) {
    events = doMove(state, unit, plan.dest);
    if (plan.kind === "move") {
      // A pure move that leaves AP behind: keep acting next call.
      return { events, plan };
    }
    return { events, plan: { ...plan, kind: "move-then-" + plan.kind } };
  }
  if (plan.kind === "attack" && plan.target?.alive) events = doAttack(state, unit, plan.target);
  else if (plan.kind === "special") events = doSpecial(state, unit, plan.target);
  else if (plan.kind === "overwatch") events = doOverwatch(state, unit);
  else { doWait(state, unit); plan.kind = "wait"; }
  return { events, plan };
}

export function performUnitTurn(state, unit) {
  const all = [];
  for (let guard = 0; guard < 6 && unit.alive && unit.ap > 0; guard++) {
    if (state.phase === "won" || state.phase === "lost") break;
    const { events } = performOneAction(state, unit);
    all.push(...events);
  }
  if (unit.alive && unit.ap > 0) doWait(state, unit);
  return all;
}

// Whole side turn for the simulator and Autopilot fast-forward.
export function performSideTurn(state, side) {
  const all = [];
  for (const unit of livingUnits(state, side)) {
    if (state.phase === "won" || state.phase === "lost") break;
    all.push(...performUnitTurn(state, unit));
  }
  if (state.phase === "player" && side === "player") all.push(...endPlayerPhase(state));
  if (state.phase === "enemy" && side === "enemy") all.push(...finishEnemyPhase(state));
  return all;
}

export { key };
