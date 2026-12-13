// Unit creation: the five Lantern Wardens and the Rust Choir automatons.
import { CLASSES, ENEMIES, SQUAD_ROSTER } from "./config.js";

let nextId = 1;

export function resetUnitIds() {
  nextId = 1;
}

export function makePlayerUnit(rosterIndex, x, y, level = 1) {
  const roster = SQUAD_ROSTER[rosterIndex];
  const def = CLASSES[roster.cls];
  const bonusHp = (level - 1) * 2;
  return {
    id: nextId++, side: "player", cls: roster.cls, name: roster.name,
    x, y, hp: def.hp + bonusHp, maxHp: def.hp + bonusHp, level,
    ap: 2, cooldown: 0, shield: 0, poison: 0, marked: 0, empowered: 0,
    overwatch: false, movedFrom: null, alive: true, facing: 1,
  };
}

export function makeEnemyUnit(kind, x, y, nameIndex = 0, scale = 1) {
  const def = ENEMIES[kind];
  const hp = Math.round(def.hp * scale);
  const serial = 2 + ((nameIndex * 5 + kind.length) % 17);
  const named = kind === "conductor" ? "The Conductor"
    : kind === "leviathan" ? "Leviathan Engine"
    : kind === "husk" ? "Husk-" + serial
    : kind === "spitter" ? "Spitter-" + serial
    : "Bulwark-" + serial;
  return {
    id: nextId++, side: "enemy", cls: kind, name: named,
    x, y, hp, maxHp: hp, level: 1,
    ap: 2, cooldown: 0, shield: 0, poison: 0, marked: 0, empowered: 0,
    overwatch: false, movedFrom: null, alive: true, facing: -1,
  };
}

export function isBoss(unit) {
  return unit.cls === "leviathan" || unit.cls === "conductor";
}

export function statusLabels(unit) {
  const out = [];
  if (unit.shield > 0) out.push("shield " + unit.shield);
  if (unit.poison > 0) out.push("poisoned");
  if (unit.marked > 0) out.push("marked");
  if (unit.empowered > 0) out.push("crescendo");
  if (unit.overwatch) out.push("overwatch");
  return out;
}
