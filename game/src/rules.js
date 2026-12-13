// Pure tactics rules: terrain, movement ranges, line of sight and shot forecasts.
// No DOM here, so the same code runs in the browser and in the node simulator.
import { GRID_H, GRID_W, TERRAIN, classOf } from "./config.js";

export const key = (x, y) => x + "," + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  if (!inBounds(x, y)) return TERRAIN["#"];
  return TERRAIN[state.terrain[y][x]] || TERRAIN["."];
}

export function terrainChar(state, x, y) {
  return inBounds(x, y) ? state.terrain[y][x] : "#";
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function livingUnits(state, side) {
  return state.units.filter((u) => u.alive && (!side || u.side === side));
}

// Dijkstra over terrain costs. Returns a Map key -> {x, y, cost, path}.
export function reachableTiles(state, unit, budget) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terrain = terrainAt(state, x, y);
      if (!terrain.passable) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.id !== unit.id) continue;
      const cost = cur.cost + terrain.cost;
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x, y, cost, path: [...cur.path, { x, y }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  return best;
}

export function hasLineOfSight(state, from, to) {
  let x = from.x, y = from.y;
  const dx = Math.abs(to.x - x), dy = Math.abs(to.y - y);
  const sx = x < to.x ? 1 : -1, sy = y < to.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 40; guard++) {
    if (x === to.x && y === to.y) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === to.x && y === to.y) return true;
    if (terrainAt(state, x, y).blocksSight) return false;
  }
  return true;
}

export function inWeaponRange(state, attacker, target) {
  const def = classOf(attacker);
  const d = manhattan(attacker, target);
  if (d < def.minRange || d > def.range) return false;
  if (d > 1 && !hasLineOfSight(state, attacker, target)) return false;
  return true;
}

export function attackableTargets(state, unit, fromPos = null) {
  const probe = fromPos ? { ...unit, x: fromPos.x, y: fromPos.y } : unit;
  return livingUnits(state, unit.side === "player" ? "enemy" : "player")
    .filter((t) => inWeaponRange(state, probe, t));
}

function isFlanked(state, attacker, target) {
  // Flanked when an ally of the attacker stands on the opposite side of the target.
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  if (dx === 0 && dy === 0) return false;
  const beyond = unitAt(state, target.x + dx, target.y + dy);
  return Boolean(beyond && beyond.side === attacker.side && beyond.id !== attacker.id);
}

// The damage preview: every modifier is named, so a miss always has a reason.
export function forecastShot(state, attacker, target, opts = {}) {
  const def = classOf(attacker);
  const targetDef = classOf(target);
  const breakdown = [{ label: def.weapon + " base", value: def.hit }];
  let hit = def.hit;
  const cover = terrainAt(state, target.x, target.y).cover;
  if (cover > 0 && manhattan(attacker, target) > 1) {
    hit -= cover;
    breakdown.push({ label: terrainAt(state, target.x, target.y).name + " cover", value: -cover });
  }
  const heightDiff = terrainAt(state, attacker.x, attacker.y).height
    - terrainAt(state, target.x, target.y).height;
  if (heightDiff > 0) { hit += 10; breakdown.push({ label: "High ground", value: 10 }); }
  if (heightDiff < 0) { hit -= 10; breakdown.push({ label: "Shooting uphill", value: -10 }); }
  if (isFlanked(state, attacker, target)) {
    hit += 15;
    breakdown.push({ label: "Flanked", value: 15 });
  }
  if (target.marked > 0) {
    hit += 15;
    breakdown.push({ label: "Lantern Mark", value: 15 });
  }
  const dist = manhattan(attacker, target);
  if (dist >= 4) { hit -= 5; breakdown.push({ label: "Long shot", value: -5 }); }
  if (opts.overwatch) { hit -= 10; breakdown.push({ label: "Overwatch shot", value: -10 }); }
  if (opts.special) { hit += 5; breakdown.push({ label: classOf(attacker).special, value: 5 }); }
  hit = Math.max(15, Math.min(97, hit));

  let [dmgMin, dmgMax] = def.dmg;
  if (opts.special) { dmgMin += 1; dmgMax += 2; }
  if (attacker.empowered > 0) { dmgMin += 2; dmgMax += 2; }
  if (attacker.level > 1) { dmgMin += attacker.level - 1; dmgMax += attacker.level - 1; }
  const armor = targetDef.armor || 0;
  const crit = target.marked > 0 ? 30 : 10;
  const expected = (hit / 100) * Math.max(1, (dmgMin + dmgMax) / 2 - armor);
  return {
    hit, dmgMin, dmgMax, armor, crit, breakdown, expected,
    lethal: dmgMin - armor >= target.hp + target.shield,
    likelyKill: expected >= target.hp + target.shield,
  };
}

export function missReason(forecast, roll) {
  const penalties = forecast.breakdown.filter((b) => b.value < 0)
    .sort((a, b) => a.value - b.value);
  if (penalties.length) return "Missed — " + penalties[0].label.toLowerCase() + " (" + penalties[0].value + ")";
  return "Missed — rolled " + Math.round(roll) + " vs " + forecast.hit + "%";
}

export function tilesInRange(state, unit, minRange, maxRange) {
  const out = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= minRange && d <= maxRange && hasLineOfSight(state, unit, { x, y })) {
        out.push({ x, y });
      }
    }
  }
  return out;
}

export function splashTiles(center) {
  return [center, { x: center.x + 1, y: center.y }, { x: center.x - 1, y: center.y },
    { x: center.x, y: center.y + 1 }, { x: center.x, y: center.y - 1 }]
    .filter((t) => inBounds(t.x, t.y));
}
