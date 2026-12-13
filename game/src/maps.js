// Six hand-built campaign maps plus a seeded skirmish generator.
// Legend: . sand  , moss  ~ shallow tide  = bridge  T kelp cover  R ruin cover+height
//         ^ high rock  # wall  B powder barrel  L lantern shrine  * tide gate
import { makeRng } from "./rng.js";

export const MISSIONS = [
  {
    id: "first-lantern",
    name: "1 · First Lantern",
    place: "Gullspit Shoal",
    objective: "rout",
    objectiveText: "Defeat every automaton",
    intro: "The tide went out and left the Rust Choir standing on the shoal. Light the way through them.",
    unlock: "Scout's Lantern Mark",
    par: 5,
    terrain: [
      "....TT......",
      "..T....~~...",
      ".....~~..T..",
      ".R...==...R.",
      "....B==B....",
      ".T..==....T.",
      "...~~....R..",
      "..~~...TT...",
      "....T.......",
    ],
    squad: [[1, 7], [2, 8], [0, 8], [1, 8], [3, 7]],
    enemies: [
      ["husk", 9, 2], ["husk", 10, 4], ["spitter", 10, 6], ["husk", 8, 7],
    ],
  },
  {
    id: "kelp-ambush",
    name: "2 · Kelp Ambush",
    place: "The Green Narrows",
    objective: "rout",
    objectiveText: "Defeat every automaton",
    intro: "Kelp thickets hide the Choir here. Cover cuts their aim — and yours. Flank them.",
    unlock: "Mortar's Cluster Shell",
    par: 6,
    terrain: [
      "..TT....TT..",
      ".TTTT..TT...",
      "..TT..##....",
      "....T.##.T..",
      ".R....BB....",
      "....~~..T...",
      ".T.~~~~..R..",
      "...~~..TT...",
      "......T.....",
    ],
    squad: [[1, 8], [0, 7], [2, 8], [1, 7], [3, 8]],
    enemies: [
      ["husk", 8, 1], ["spitter", 10, 2], ["husk", 9, 4], ["spitter", 7, 5],
      ["husk", 10, 7],
    ],
  },
  {
    id: "drowned-bell",
    name: "3 · The Drowned Bell",
    place: "Bellwater Ruin",
    objective: "capture",
    objectiveText: "Hold the Lantern Shrine for a full round",
    intro: "Ring the drowned bell by holding its shrine. The Choir will try to push you off it.",
    unlock: "Tidecaller's Mending Tide",
    par: 7,
    terrain: [
      "....R..R....",
      ".T...##...T.",
      "...T....T...",
      "..R..LL..R..",
      ".....LL..B..",
      ".T...##...T.",
      "...~~..~~...",
      "..~..==..~..",
      ".....==.....",
    ],
    squad: [[4, 8], [3, 8], [5, 8], [6, 8], [7, 8]],
    enemies: [
      ["husk", 2, 1], ["spitter", 9, 1], ["bulwark", 6, 3], ["husk", 5, 4],
      ["spitter", 10, 5], ["husk", 9, 7], ["husk", 2, 5],
    ],
  },
  {
    id: "conductor",
    name: "4 · Silence the Conductor",
    place: "Choir Steps",
    objective: "boss",
    objectiveText: "Destroy the Choir Conductor",
    intro: "Every round the Conductor shields its choir. Cut the music at its source.",
    unlock: "Warden's Shield Slam",
    par: 7,
    terrain: [
      "....^^^^....",
      "...^....^...",
      "..T..RR..T..",
      ".....BB.....",
      ".R...~~...R.",
      "....~~~~....",
      ".T..====..T.",
      "....=..=....",
      "............",
    ],
    squad: [[4, 8], [3, 8], [5, 8], [6, 8], [7, 8]],
    enemies: [
      ["conductor", 6, 1], ["bulwark", 5, 2], ["bulwark", 7, 2], ["husk", 2, 3],
      ["spitter", 9, 3], ["husk", 4, 5], ["husk", 8, 5],
    ],
  },
  {
    id: "tide-gates",
    name: "5 · Tide Gates",
    place: "The Brass Narrows",
    objective: "survive",
    objectiveText: "Survive 6 rounds until the tide turns",
    intro: "Hold the narrows. Waves of rust will break on the gates — if your line holds.",
    unlock: "Lancer's Piercing Line",
    par: 6,
    surviveRounds: 6,
    terrain: [
      "~~...##...~~",
      "~~.T.##.T.~~",
      ".....*......",
      ".R..~~~..R..",
      "===~~~~~~===",
      ".T..~~~..T..",
      ".....*......",
      "..R.....R...",
      "............",
    ],
    squad: [[5, 7], [4, 8], [6, 8], [5, 8], [7, 7]],
    enemies: [
      ["husk", 2, 0], ["husk", 9, 0], ["spitter", 5, 1], ["husk", 1, 3],
      ["husk", 10, 3], ["bulwark", 6, 2],
    ],
    waves: [
      { round: 3, units: [["husk", 0, 2], ["husk", 11, 2], ["spitter", 6, 0]] },
      { round: 5, units: [["bulwark", 5, 0], ["husk", 2, 1], ["husk", 9, 1]] },
    ],
  },
  {
    id: "leviathan",
    name: "6 · The Leviathan Engine",
    place: "Furnace Harbour",
    objective: "boss",
    objectiveText: "Destroy the Leviathan Engine",
    intro: "The harbour engine woke with the tide. Watch the burning crosses it paints on the ground.",
    unlock: "Campaign complete",
    par: 9,
    terrain: [
      "...R....R...",
      ".T...##...T.",
      "....B##B....",
      "..^......^..",
      ".T..~~~~..T.",
      "....~~~~....",
      ".R..====..R.",
      "....=..=....",
      "............",
    ],
    squad: [[4, 8], [3, 8], [5, 8], [6, 8], [7, 8]],
    enemies: [
      ["leviathan", 6, 1], ["bulwark", 4, 2], ["bulwark", 8, 2], ["spitter", 1, 3],
      ["spitter", 10, 3], ["husk", 3, 4], ["husk", 9, 4],
    ],
  },
];

export function makeSkirmish(seed) {
  const rng = makeRng(seed);
  const rows = [];
  for (let y = 0; y < 9; y++) {
    let row = "";
    for (let x = 0; x < 12; x++) {
      const r = rng.next();
      if (x < 3 || x > 8) row += r < 0.12 ? "T" : r < 0.18 ? "~" : ".";
      else if (r < 0.1) row += "T";
      else if (r < 0.16) row += "R";
      else if (r < 0.21) row += "^";
      else if (r < 0.26) row += "~";
      else if (r < 0.29) row += "B";
      else if (r < 0.32) row += "#";
      else row += rng.next() < 0.5 ? "." : ",";
    }
    rows.push(row);
  }
  const kinds = ["husk", "husk", "spitter", "husk", "spitter", "bulwark", "conductor"];
  const spots = [[9, 1], [10, 3], [9, 5], [10, 7], [8, 2], [11, 4], [8, 6]];
  return {
    id: "skirmish",
    name: "Skirmish · seed " + seed,
    place: "Uncharted shoal",
    objective: "rout",
    objectiveText: "Defeat every automaton",
    intro: "A seeded shoal. Same seed, same battle, every time.",
    unlock: "",
    par: 7,
    terrain: rows,
    squad: [[1, 7], [2, 8], [0, 8], [1, 8], [3, 7]],
    enemies: spots.map(([x, y], i) => [kinds[i], x, y]),
  };
}

export function makeEndless(wave, seed) {
  const base = makeSkirmish(seed + wave * 7919);
  const kinds = ["husk", "spitter", "husk", "bulwark", "spitter", "husk", "conductor", "husk"];
  const count = Math.min(4 + wave, 8);
  base.id = "endless";
  base.name = "Endless Tide · wave " + wave;
  base.objectiveText = "Clear wave " + wave + " — the tide keeps coming";
  base.enemies = base.enemies.slice(0, count).map((e, i) => [kinds[(i + wave) % kinds.length], e[1], e[2]]);
  return base;
}
