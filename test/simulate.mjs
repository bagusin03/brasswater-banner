// Headless balance simulator: Autopilot (player AI) vs Rust Choir AI, seeded.
// Run: node test/simulate.mjs
import { performSideTurn } from "../game/src/ai.js";
import { createGame } from "../game/src/engine.js";
import { MISSIONS, makeSkirmish } from "../game/src/maps.js";

export function simulateBattle(mission, seed, level = 1) {
  const state = createGame(mission, { seed, level });
  for (let guard = 0; guard < 80; guard++) {
    if (state.phase === "won" || state.phase === "lost") break;
    if (state.phase === "player") performSideTurn(state, "player");
    else if (state.phase === "enemy") performSideTurn(state, "enemy");
  }
  return {
    result: state.phase, rounds: state.round,
    squadAlive: state.units.filter((u) => u.side === "player" && u.alive).length,
    squadHp: state.units.filter((u) => u.side === "player").reduce((s, u) => s + u.hp, 0),
    enemiesAlive: state.units.filter((u) => u.side === "enemy" && u.alive).length,
    stats: state.stats,
  };
}

const seeds = [1, 7, 42, 1234, 2026, 99, 555, 31337];
let failures = 0;
MISSIONS.forEach((mission, index) => {
  const level = 1 + Math.floor(index / 2);
  const results = seeds.map((seed) => simulateBattle(mission, seed, level));
  const wins = results.filter((r) => r.result === "won").length;
  const avgRounds = (results.reduce((s, r) => s + r.rounds, 0) / results.length).toFixed(1);
  console.log(mission.name + ": autopilot wins " + wins + "/" + seeds.length
    + ", avg rounds " + avgRounds
    + ", squad alive " + results.map((r) => r.squadAlive).join("/"));
  if (index === 0 && wins < seeds.length) failures++;
});
const skirmish = seeds.map((seed) => simulateBattle(makeSkirmish(seed), seed));
console.log("Skirmish: autopilot wins " + skirmish.filter((r) => r.result === "won").length + "/" + seeds.length);
if (failures) {
  console.error("FAIL: autopilot must win mission 1 on every seed");
  process.exit(1);
}
console.log("OK: autopilot wins mission 1 on all " + seeds.length + " seeds");
