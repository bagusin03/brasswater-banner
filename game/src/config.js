// Brasswater Banner: shared balance tables for classes, enemies, terrain and abilities.
export const GRID_W = 12;
export const GRID_H = 9;
export const TILE = 60;
export const BOARD_X = 24;
export const BOARD_Y = 96;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const TERRAIN = {
  ".": { name: "Wet sand", cost: 1, cover: 0, height: 0, passable: true },
  ",": { name: "Moss stone", cost: 1, cover: 0, height: 0, passable: true },
  "~": { name: "Shallow tide", cost: 2, cover: 0, height: 0, passable: true, wet: true },
  "=": { name: "Brass bridge", cost: 1, cover: 0, height: 0, passable: true },
  T: { name: "Kelp thicket", cost: 2, cover: 20, height: 0, passable: true },
  R: { name: "Broken ruin", cost: 2, cover: 25, height: 1, passable: true },
  "^": { name: "High rock", cost: 2, cover: 10, height: 1, passable: true },
  "#": { name: "Clockwork wall", cost: 99, cover: 0, height: 2, passable: false, blocksSight: true },
  B: { name: "Powder barrel", cost: 99, cover: 0, height: 0, passable: false, barrel: true },
  L: { name: "Lantern shrine", cost: 1, cover: 15, height: 1, passable: true, shrine: true },
  "*": { name: "Tide gate", cost: 1, cover: 10, height: 0, passable: true, gate: true },
};

export const CLASSES = {
  warden: {
    title: "Warden", icon: "W", hp: 22, move: 4, range: 1, minRange: 1, dmg: [6, 8], hit: 90,
    armor: 1, color: "#f2b544", dark: "#8a5a12", weapon: "Lantern maul",
    special: "Shield Slam", specialText: "Hit and push 1 tile. Walls and deep tide hurt.",
    blurb: "Armoured front line. Holds bridges, shoves rust into the sea.",
  },
  lancer: {
    title: "Lancer", icon: "L", hp: 17, move: 5, range: 2, minRange: 1, dmg: [5, 7], hit: 88,
    armor: 0, color: "#57c7d4", dark: "#1d6d7a", weapon: "Harpoon lance",
    special: "Piercing Line", specialText: "Strike a foe and the unit directly behind it.",
    blurb: "Fast striker. Lines up two enemies and skewers both.",
  },
  mortar: {
    title: "Mortar", icon: "M", hp: 15, move: 3, range: 5, minRange: 3, dmg: [6, 9], hit: 82,
    armor: 0, color: "#e86a5e", dark: "#8f2f26", weapon: "Bell mortar",
    special: "Cluster Shell", specialText: "Splash damage in a plus shape. Friendly fire is real.",
    blurb: "Long-range artillery. Cannot fire at anything close.",
  },
  tidecaller: {
    title: "Tidecaller", icon: "T", hp: 16, move: 4, range: 3, minRange: 1, dmg: [4, 6], hit: 86,
    armor: 0, color: "#7ee0a3", dark: "#247a45", weapon: "Tide staff",
    special: "Mending Tide", specialText: "Heal an ally 7 HP, cleanse poison, grant a shield.",
    blurb: "Healer and shielder. Keeps the banner standing.",
  },
  scout: {
    title: "Scout", icon: "S", hp: 15, move: 6, range: 4, minRange: 1, dmg: [4, 6], hit: 90,
    armor: 0, color: "#c792ea", dark: "#6d3f96", weapon: "Gullwing bow",
    special: "Lantern Mark", specialText: "Mark a foe: allies gain +15 hit and +20 crit on it.",
    blurb: "Mobile marksman. Marks targets for the whole squad.",
  },
};

export const ENEMIES = {
  husk: {
    title: "Rust Husk", icon: "H", hp: 13, move: 4, range: 1, minRange: 1, dmg: [4, 6], hit: 82,
    armor: 0, color: "#b0563a", dark: "#5e2a1c", weapon: "Rivet claw",
    special: "Rivet Claw", specialText: "A heavy melee swipe.",
    blurb: "Scrap automaton that walks straight at the nearest lantern.",
  },
  spitter: {
    title: "Brine Spitter", icon: "P", hp: 11, move: 4, range: 3, minRange: 1, dmg: [3, 5], hit: 80,
    armor: 0, color: "#8fae3f", dark: "#4c621f", weapon: "Brine jet",
    special: "Brine Jet", specialText: "Poisons the target for 2 damage next round.",
    blurb: "Sprays corrosive brine from behind cover.",
  },
  bulwark: {
    title: "Bulwark", icon: "B", hp: 24, move: 3, range: 1, minRange: 1, dmg: [5, 7], hit: 84,
    armor: 2, color: "#7d8aa0", dark: "#3d4657", weapon: "Gate ram",
    special: "Gate Ram", specialText: "Armour 2 shrugs off small hits. Push it or pierce it.",
    blurb: "A walking harbour gate. Armour blunts every blow.",
  },
  conductor: {
    title: "Choir Conductor", icon: "C", hp: 21, move: 4, range: 3, minRange: 1, dmg: [4, 6], hit: 84,
    armor: 0, color: "#d4a017", dark: "#7a5a08", weapon: "Static baton",
    special: "Crescendo", specialText: "Shields and empowers nearby automatons.",
    blurb: "Conducts the Rust Choir. Kill it before the chorus swells.",
  },
  leviathan: {
    title: "Leviathan Engine", icon: "Ω", hp: 46, move: 3, range: 4, minRange: 2, dmg: [7, 10], hit: 84,
    armor: 1, color: "#e04f7a", dark: "#7c1f3d", weapon: "Furnace cannon",
    special: "Furnace Salvo", specialText: "Telegraphs a burning cross, then fires next round.",
    blurb: "The drowned harbour engine, awake and furious.",
  },
};

export const SQUAD_ROSTER = [
  { cls: "warden", name: "Mara Vane" },
  { cls: "lancer", name: "Ilya Quill" },
  { cls: "mortar", name: "Boro Fen" },
  { cls: "tidecaller", name: "Sefina Rho" },
  { cls: "scout", name: "Pip Aldane" },
];

export const ENEMY_NAMES = [
  "Husk-3", "Husk-7", "Husk-9", "Husk-12", "Spitter-2", "Spitter-5", "Bulwark-1",
  "Bulwark-4", "Conductor", "Husk-15", "Spitter-8", "Husk-18", "Bulwark-6",
];

export function classOf(unit) {
  return unit.side === "player" ? CLASSES[unit.cls] : ENEMIES[unit.cls];
}
