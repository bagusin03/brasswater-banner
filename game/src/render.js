// Canvas renderer: the drowned harbour board, units, HUD, forecast and menus.
// Everything is drawn in code; there are no image assets.
import {
  BOARD_X, BOARD_Y, CLASSES, ENEMIES, GRID_H, GRID_W, SQUAD_ROSTER, TILE,
  VIEW_H, VIEW_W, classOf,
} from "./config.js";
import { battleStars, selectedUnit, turnOrder } from "./engine.js";
import { MISSIONS } from "./maps.js";
import {
  attackableTargets, forecastShot, key, livingUnits, manhattan, reachableTiles,
  splashTiles, terrainAt, terrainChar, tilesInRange, unitAt,
} from "./rules.js";
import { isBoss, statusLabels } from "./units.js";

const INK = "#f6ecd7";
const MUTED = "#b9c9d4";
const BRASS = "#f2b544";
const PANEL = "rgba(10,34,48,0.92)";
const PANEL_EDGE = "rgba(242,181,68,0.55)";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PANEL) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size = 14, color = INK, align = "left", weight = 600, font = "Verdana, Geneva, sans-serif") {
  ctx.fillStyle = color;
  ctx.font = weight + " " + size + "px " + font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size = 13, color = MUTED, lineHeight = 17) {
  ctx.font = "600 " + size + "px Verdana, Geneva, sans-serif";
  const words = String(str).split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, color);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy + lineHeight;
}

function addButton(app, ctx, id, x, y, w, h, label, opts = {}) {
  const hover = app.hoverPoint && app.hoverPoint.x >= x && app.hoverPoint.x <= x + w
    && app.hoverPoint.y >= y && app.hoverPoint.y <= y + h;
  const disabled = Boolean(opts.disabled);
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = disabled ? "rgba(70,86,98,0.55)"
    : opts.primary ? (hover ? "#ffc95e" : BRASS)
    : opts.active ? "#2e7d9b" : hover ? "rgba(46,125,155,0.85)" : "rgba(22,58,78,0.95)";
  ctx.fill();
  ctx.strokeStyle = opts.primary ? "#ffe1a0" : PANEL_EDGE;
  ctx.lineWidth = opts.active ? 2.5 : 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 14,
    disabled ? "#8fa3b0" : opts.primary ? "#3a2703" : INK, "center", 800);
  if (!disabled) app.buttons.push({ id, x, y, w, h });
}

function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function tileCenter(x, y) {
  return { x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 };
}

function drawTerrain(ctx, state, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = terrainChar(state, x, y);
  const h = tileHash(x, y);
  const bases = {
    ".": "#c9ab72", ",": "#7fa065", "~": "#2f7f9e", "=": "#9a6b43", T: "#4d7d4c",
    R: "#98928a", "^": "#b29468", "#": "#46536b", B: "#c9ab72", L: "#a98f5c", "*": "#6f9890",
  };
  ctx.fillStyle = bases[ch] || "#c9ab72";
  ctx.fillRect(px, py, TILE, TILE);
  if ((x + y) % 2 === 0) {
    ctx.fillStyle = "rgba(30,45,35,0.07)";
    ctx.fillRect(px, py, TILE, TILE);
  }
  ctx.fillStyle = "rgba(255,255,255," + (0.03 + h * 0.05) + ")";
  ctx.fillRect(px, py, TILE, TILE / 2);
  // Speckle so no two tiles look stamped from one mould.
  ctx.fillStyle = "rgba(60,45,20,0.18)";
  for (let i = 0; i < 3; i++) {
    const sx = px + 8 + tileHash(x * 3 + i, y) * 44;
    const sy = py + 8 + tileHash(x, y * 3 + i) * 44;
    ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (ch === "~") {
    ctx.strokeStyle = "rgba(210,245,255,0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 24 + Math.sin(time / 700 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 22, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 46, wy + 5, px + 54, wy);
      ctx.stroke();
    }
  } else if (ch === "=") {
    ctx.fillStyle = "rgba(70,42,18,0.55)";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4, py + 8 + i * 14, TILE - 8, 3);
    ctx.fillStyle = "#f2b544";
    ctx.fillRect(px, py + 2, TILE, 3); ctx.fillRect(px, py + TILE - 5, TILE, 3);
  } else if (ch === "T") {
    for (let i = 0; i < 5; i++) {
      const kx = px + 10 + tileHash(x + i * 7, y) * 40;
      const ky = py + 14 + tileHash(x, y + i * 7) * 34;
      ctx.strokeStyle = i % 2 ? "#2e6b3e" : "#3f8a4f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(kx, ky + 12);
      ctx.quadraticCurveTo(kx + Math.sin(time / 900 + i) * 4, ky, kx + 3, ky - 12);
      ctx.stroke();
      ctx.fillStyle = "#57b06a";
      ctx.beginPath(); ctx.ellipse(kx + 4, ky - 8, 7, 4, 0.7, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === "R") {
    ctx.fillStyle = "#8d877d";
    ctx.fillRect(px + 8, py + 26, 20, 24); ctx.fillRect(px + 32, py + 16, 18, 34);
    ctx.fillStyle = "#c9c2b4";
    ctx.fillRect(px + 8, py + 26, 20, 5); ctx.fillRect(px + 32, py + 16, 18, 5);
    ctx.strokeStyle = "rgba(50,45,40,0.5)"; ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 8, py + 26, 20, 24); ctx.strokeRect(px + 32, py + 16, 18, 34);
  } else if (ch === "^") {
    ctx.fillStyle = "#a98d5f";
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 50); ctx.lineTo(px + 30, py + 12); ctx.lineTo(px + 54, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8dcc0";
    ctx.beginPath();
    ctx.moveTo(px + 23, py + 23); ctx.lineTo(px + 30, py + 12); ctx.lineTo(px + 37, py + 23);
    ctx.closePath(); ctx.fill();
  } else if (ch === "#") {
    ctx.fillStyle = "#39465e"; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = "#7d8aa0"; ctx.lineWidth = 2;
    ctx.strokeRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.strokeStyle = "#f2b544";
    ctx.beginPath(); ctx.arc(px + 30, py + 30, 11, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + time / 4000;
      ctx.beginPath();
      ctx.moveTo(px + 30 + Math.cos(a) * 8, py + 30 + Math.sin(a) * 8);
      ctx.lineTo(px + 30 + Math.cos(a) * 15, py + 30 + Math.sin(a) * 15);
      ctx.stroke();
    }
  } else if (ch === "B") {
    ctx.fillStyle = "#8a4b2a";
    rr(ctx, px + 17, py + 12, 26, 38, 7); ctx.fill();
    ctx.fillStyle = "#b0563a"; ctx.fillRect(px + 17, py + 20, 26, 6); ctx.fillRect(px + 17, py + 38, 26, 6);
    text(ctx, "!", px + 30, py + 32, 20, "#ffe1a0", "center", 900);
  } else if (ch === "L") {
    const glow = 0.55 + Math.sin(time / 500) * 0.18;
    const grad = ctx.createRadialGradient(px + 30, py + 28, 4, px + 30, py + 28, 34);
    grad.addColorStop(0, "rgba(255,220,130," + glow + ")");
    grad.addColorStop(1, "rgba(255,220,130,0)");
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#6b5433"; ctx.fillRect(px + 26, py + 26, 8, 26);
    ctx.fillStyle = "#ffd166"; rr(ctx, px + 19, py + 8, 22, 22, 5); ctx.fill();
    ctx.strokeStyle = "#6b5433"; ctx.lineWidth = 2; rr(ctx, px + 19, py + 8, 22, 22, 5); ctx.stroke();
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(px + 30, py + 19, 6, 0, Math.PI * 2); ctx.fill();
  } else if (ch === "*") {
    ctx.strokeStyle = "#f2b544"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px + 30, py + 34, 19, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = "#2e7d9b"; ctx.fillRect(px + 9, py + 32, 6, 20); ctx.fillRect(px + 45, py + 32, 6, 20);
  }
  ctx.strokeStyle = "rgba(20,40,55,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

export function drawUnitShape(ctx, unit, cx, cy, scale = 1, time = 0) {
  const def = classOf(unit);
  const s = scale * (unit.cls === "leviathan" ? 1.3 : unit.cls === "bulwark" ? 1.12 : 1);
  const bob = Math.sin(time / 600 + unit.id * 1.7) * 1.4 * s;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s * (unit.facing || 1), s);
  // Shadow
  ctx.fillStyle = "rgba(10,25,35,0.35)";
  ctx.beginPath(); ctx.ellipse(0, 22, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (unit.side === "player") {
    // Cloak body, distinct per class by weapon and headgear.
    ctx.fillStyle = def.dark;
    ctx.beginPath();
    ctx.moveTo(-13, 22); ctx.lineTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(14, 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-10, 21); ctx.lineTo(-7, -4); ctx.lineTo(7, -4); ctx.lineTo(11, 21);
    ctx.closePath(); ctx.fill();
    // Sash, belt and boots so the cloak reads as a person, not a bell.
    ctx.strokeStyle = "rgba(255,243,196,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(8, 13); ctx.stroke();
    ctx.fillStyle = "#4a3220"; ctx.fillRect(-8, 15, 17, 4);
    ctx.fillRect(-9, 21, 7, 4); ctx.fillRect(3, 21, 7, 4);
    ctx.fillStyle = "#f0c8a0";
    ctx.beginPath(); ctx.arc(0, -13, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = def.dark;
    if (unit.cls === "warden") { ctx.fillRect(-9, -22, 18, 8); ctx.fillStyle = "#ffd166"; ctx.fillRect(-2, -25, 4, 5); }
    if (unit.cls === "scout") { ctx.beginPath(); ctx.moveTo(-9, -16); ctx.lineTo(0, -27); ctx.lineTo(10, -15); ctx.closePath(); ctx.fill(); }
    if (unit.cls === "tidecaller") { ctx.beginPath(); ctx.arc(0, -17, 9, Math.PI, 0); ctx.fill(); }
    if (unit.cls === "mortar") { ctx.fillRect(-10, -20, 20, 6); }
    if (unit.cls === "lancer") { ctx.fillRect(-8, -21, 16, 6); ctx.fillStyle = "#57c7d4"; ctx.fillRect(6, -26, 3, 8); }
    // Weapons: maul, harpoon, mortar tube, tide staff, bow.
    ctx.strokeStyle = "#4a3220"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    if (unit.cls === "warden") {
      ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(19, -8); ctx.stroke();
      ctx.fillStyle = "#ffd166"; rr(ctx, 14, -17, 11, 12, 3); ctx.fill();
      ctx.fillStyle = "#8a5a12"; ctx.fillRect(-19, -4, 9, 20);
      ctx.fillStyle = "#f2b544"; ctx.fillRect(-17, -2, 5, 16);
    } else if (unit.cls === "lancer") {
      ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(24, -14); ctx.stroke();
      ctx.fillStyle = "#d9f4ff";
      ctx.beginPath(); ctx.moveTo(24, -14); ctx.lineTo(17, -13); ctx.lineTo(22, -7); ctx.closePath(); ctx.fill();
    } else if (unit.cls === "mortar") {
      ctx.fillStyle = "#5e2a1c";
      ctx.save(); ctx.translate(11, 2); ctx.rotate(-0.7); ctx.fillRect(-5, -20, 10, 24); ctx.restore();
      ctx.fillStyle = "#2b2b2b"; ctx.beginPath(); ctx.arc(18, -13, 5, 0, Math.PI * 2); ctx.fill();
    } else if (unit.cls === "tidecaller") {
      ctx.beginPath(); ctx.moveTo(10, 20); ctx.lineTo(13, -20); ctx.stroke();
      ctx.fillStyle = "#7ee0a3"; ctx.beginPath(); ctx.arc(13, -23, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#eafff1"; ctx.beginPath(); ctx.arc(13, -23, 2.6, 0, Math.PI * 2); ctx.fill();
    } else if (unit.cls === "scout") {
      ctx.strokeStyle = "#6d3f96"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(13, 0, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = "#e8ddff"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(17, -14); ctx.lineTo(17, 14); ctx.stroke();
    }
  } else {
    // Rust Choir: riveted plates, one glowing eye, class-specific machinery.
    ctx.fillStyle = def.dark;
    rr(ctx, -14, -8, 28, 30, 6); ctx.fill();
    ctx.fillStyle = def.color;
    rr(ctx, -11, -5, 22, 24, 5); ctx.fill();
    ctx.fillStyle = "rgba(60,30,15,0.55)";
    ctx.fillRect(-11, 6, 22, 3); ctx.fillRect(-11, 14, 22, 3);
    ctx.fillStyle = "#2b2b2b";
    ctx.beginPath(); ctx.arc(0, -15, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffcf4d";
    ctx.beginPath(); ctx.arc(3, -15, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath(); ctx.arc(3, -15, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.dark; ctx.lineWidth = 4; ctx.lineCap = "round";
    if (unit.cls === "husk") {
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(21, 12); ctx.stroke();
      ctx.lineWidth = 2.4;
      for (const dy of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(21, 12); ctx.lineTo(27, 12 + dy); ctx.stroke(); }
    } else if (unit.cls === "spitter") {
      ctx.fillStyle = "#4c621f"; ctx.beginPath(); ctx.arc(-13, 2, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#8fae3f"; ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(22, -12); ctx.stroke();
      ctx.fillStyle = "#b7e26b"; ctx.beginPath(); ctx.arc(24, -12, 3, 0, Math.PI * 2); ctx.fill();
    } else if (unit.cls === "bulwark") {
      ctx.fillStyle = "#5d6b82"; rr(ctx, 8, -16, 15, 38, 4); ctx.fill();
      ctx.strokeStyle = "#f2b544"; ctx.lineWidth = 2; rr(ctx, 8, -16, 15, 38, 4); ctx.stroke();
      ctx.fillStyle = "#f2b544"; ctx.beginPath(); ctx.arc(15, 3, 4, 0, Math.PI * 2); ctx.fill();
    } else if (unit.cls === "conductor") {
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, -27, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(23, -14); ctx.stroke();
      ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(23, -14, 3.4, 0, Math.PI * 2); ctx.fill();
    } else if (unit.cls === "leviathan") {
      ctx.fillStyle = "#ff8a3d"; ctx.beginPath(); ctx.arc(0, 5, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffe1a0"; ctx.beginPath(); ctx.arc(0, 5, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#7c1f3d"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(10, -4); ctx.lineTo(26, -12); ctx.stroke();
      ctx.fillStyle = "#3d4657"; ctx.fillRect(-20, -24, 7, 18);
      ctx.fillStyle = "rgba(220,220,220,0.7)";
      ctx.beginPath(); ctx.arc(-17, -30 - (time / 90 % 8), 5, 0, Math.PI * 2); ctx.fill();
    }
    // Rivets
    ctx.fillStyle = "#e8dcc0";
    for (const [rx, ry] of [[-8, -2], [8, -2], [-8, 17], [8, 17]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, app, unit, time) {
  const pos = app.unitPos.get(unit.id) || unit;
  const c = tileCenter(pos.x, pos.y);
  const selected = app.state.selectedId === unit.id && unit.side === "player";
  if (selected) {
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 20, 24 + Math.sin(time / 220) * 2, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (unit.side === "player" && unit.ap === 0 && app.state.phase === "player") ctx.globalAlpha = 0.55;
  drawUnitShape(ctx, unit, c.x, c.y - 2, 1, time);
  ctx.globalAlpha = 1;
  // Name plate, HP bar and AP pips: readable at contact-sheet size.
  const def = classOf(unit);
  rr(ctx, c.x - 34, c.y - 40, 68, 15, 6);
  ctx.fillStyle = unit.side === "player" ? "rgba(8,48,64,0.88)" : "rgba(74,26,18,0.88)";
  ctx.fill();
  text(ctx, def.icon + " " + unit.name.split(" ")[0], c.x, c.y - 32, 10, INK, "center", 800);
  rr(ctx, c.x - 24, c.y + 24, 48, 7, 3);
  ctx.fillStyle = "rgba(10,25,35,0.8)"; ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.55 ? "#57d977" : frac > 0.28 ? "#ffd166" : "#ff6b5e";
  if (frac > 0) { rr(ctx, c.x - 23, c.y + 25, 46 * frac, 5, 2); ctx.fill(); }
  rr(ctx, c.x - 21, c.y + 30, 42, 14, 6);
  ctx.fillStyle = "rgba(8,28,40,0.88)"; ctx.fill();
  text(ctx, unit.hp + "/" + unit.maxHp, c.x, c.y + 37, 10.5, "#ffffff", "center", 800);
  if (unit.side === "player") {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < unit.ap ? "#ffd166" : "rgba(255,255,255,0.3)";
      ctx.beginPath(); ctx.arc(c.x - 6 + i * 12, c.y + 47, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (unit.shield > 0) {
    ctx.strokeStyle = "rgba(140,210,255,0.9)"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(c.x, c.y, 27, Math.PI * 0.85, Math.PI * 2.05); ctx.stroke();
  }
  if (unit.marked > 0) text(ctx, "◆ MARKED", c.x, c.y - 50, 10, "#ffd166", "center", 900);
  if (unit.overwatch) text(ctx, "◎ OVERWATCH", c.x, c.y - 50, 10, "#9fd8ff", "center", 900);
  if (unit.poison > 0) text(ctx, "☠", c.x + 24, c.y - 18, 15, "#b7e26b", "center", 900);
}

function specialTargets(state, unit) {
  const foes = livingUnits(state, "enemy");
  const allies = livingUnits(state, "player");
  if (unit.cls === "warden" || unit.cls === "lancer") {
    return attackableTargets(state, unit).map((u) => ({ x: u.x, y: u.y, unit: u }));
  }
  if (unit.cls === "scout") return foes.filter((u) => manhattan(unit, u) <= 4).map((u) => ({ x: u.x, y: u.y, unit: u }));
  if (unit.cls === "tidecaller") return allies.filter((u) => manhattan(unit, u) <= 3).map((u) => ({ x: u.x, y: u.y, unit: u }));
  if (unit.cls === "mortar") return tilesInRange(state, unit, 3, 5).map((t) => ({ ...t, unit: unitAt(state, t.x, t.y) }));
  return [];
}

function drawOverlays(ctx, app, time) {
  const state = app.state;
  // Telegraphs first: burning crosses the player must vacate.
  for (const tile of state.telegraphs) {
    const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
    ctx.fillStyle = "rgba(255,70,40," + (0.32 + Math.sin(time / 180) * 0.12) + ")";
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = "#ff5a3c"; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 12); ctx.lineTo(px + 48, py + 48);
    ctx.moveTo(px + 48, py + 12); ctx.lineTo(px + 12, py + 48);
    ctx.stroke();
  }
  if (state.phase !== "player" || app.busy) return;
  const unit = selectedUnit(state);
  if (!unit || unit.ap <= 0) return;
  if (!app.mode || app.mode === "move") {
    const reach = reachableTiles(state, unit, classOf(unit).move);
    for (const node of reach.values()) {
      if (node.cost === 0) continue;
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = "rgba(28,118,235,0.55)";
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = "rgba(190,235,255,0.95)"; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    if (app.hover && reach.has(key(app.hover.x, app.hover.y))) {
      const path = reach.get(key(app.hover.x, app.hover.y)).path;
      ctx.fillStyle = "#ffffff";
      for (const step of path.slice(1)) {
        const c = tileCenter(step.x, step.y);
        ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const target of attackableTargets(state, unit)) {
      const c = tileCenter(target.x, target.y);
      ctx.strokeStyle = "#ff5a3c"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(c.x, c.y, 27, 0, Math.PI * 2); ctx.stroke();
      text(ctx, "⚔", c.x + 22, c.y - 22, 16, "#ff8a70", "center", 900);
    }
  }
  if (app.mode === "attack") {
    for (const target of attackableTargets(state, unit)) {
      const px = BOARD_X + target.x * TILE, py = BOARD_Y + target.y * TILE;
      ctx.fillStyle = "rgba(255,70,40,0.28)"; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "#ff5a3c"; ctx.lineWidth = 3; ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  if (app.mode === "special") {
    for (const target of specialTargets(state, unit)) {
      const px = BOARD_X + target.x * TILE, py = BOARD_Y + target.y * TILE;
      ctx.fillStyle = unit.cls === "tidecaller" ? "rgba(90,230,150,0.30)" : "rgba(255,190,60,0.17)";
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
    if (unit.cls === "mortar" && app.hover) {
      for (const tile of splashTiles(app.hover)) {
        const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
        ctx.fillStyle = "rgba(255,90,40,0.45)"; ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      }
      const c = tileCenter(app.hover.x, app.hover.y);
      text(ctx, "SPLASH", c.x, c.y - 34, 12, "#ffffff", "center", 900);
    }
  }
  if (app.hover) {
    const px = BOARD_X + app.hover.x * TILE, py = BOARD_Y + app.hover.y * TILE;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.6;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
  if (app.cursor) {
    const px = BOARD_X + app.cursor.x * TILE, py = BOARD_Y + app.cursor.y * TILE;
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]); ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10); ctx.setLineDash([]);
  }
}

function drawEffects(ctx, app, time) {
  app.effects = app.effects.filter((e) => time - e.t0 < e.dur);
  for (const e of app.effects) {
    const t = Math.min(1, (time - e.t0) / e.dur);
    if (e.kind === "projectile") {
      const x = e.x1 + (e.x2 - e.x1) * t;
      const y = e.y1 + (e.y2 - e.y1) * t - (e.arc ? Math.sin(t * Math.PI) * 90 : 0);
      ctx.strokeStyle = e.color || "#ffe1a0"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x - (e.x2 - e.x1) * 0.06, y - (e.y2 - e.y1) * 0.06); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === "burst") {
      for (const p of e.particles) {
        const x = e.x + p.vx * t * 70;
        const y = e.y + p.vy * t * 70 + t * t * 46;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(x, y, p.r * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(255,170,60," + (1 - t) + ")"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(e.x, e.y, 12 + t * (e.big ? 74 : 46), 0, Math.PI * 2); ctx.stroke();
    } else if (e.kind === "floater") {
      ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) * 4;
      text(ctx, e.text, e.x, e.y - t * 42, e.size || 19, e.color || "#ffffff", "center", 900);
      ctx.globalAlpha = 1;
    } else if (e.kind === "heal") {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + t * 2.4;
        const x = e.x + Math.cos(a) * 22;
        const y = e.y + 16 - t * 52 + Math.sin(a) * 6;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = "#7ee0a3";
        ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (e.kind === "ring") {
      ctx.strokeStyle = "rgba(255,209,102," + (1 - t) + ")"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(e.x, e.y, 14 + t * 52, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

function objectiveProgress(state) {
  const enemies = livingUnits(state, "enemy");
  if (state.mission.objective === "rout") return enemies.length + " automatons remain";
  if (state.mission.objective === "boss") {
    const boss = enemies.find((u) => isBoss(u));
    return boss ? boss.name + ": " + boss.hp + "/" + boss.maxHp + " HP" : "Boss destroyed";
  }
  if (state.mission.objective === "capture") {
    return state.captureArmed ? "Shrine held — survive the enemy turn!" : "Stand on the glowing shrine, then end turn";
  }
  if (state.mission.objective === "survive") {
    return "Round " + Math.min(state.round, state.mission.surviveRounds) + " of " + state.mission.surviveRounds;
  }
  return "";
}

function drawTopBar(ctx, app, time) {
  const state = app.state;
  panel(ctx, 16, 12, VIEW_W - 32, 72);
  text(ctx, "⚓ BRASSWATER BANNER", 34, 34, 21, BRASS, "left", 900, "Georgia, serif");
  text(ctx, state.mission.name + " · " + state.mission.place, 34, 62, 13, MUTED);
  // Turn order strip: the whole field, active side first.
  const order = turnOrder(state);
  const startX = 470;
  text(ctx, "TURN ORDER", startX, 26, 10.5, MUTED, "left", 800);
  order.slice(0, 12).forEach((unit, i) => {
    const x = startX + i * 38, y = 44;
    const active = unit.side === (state.phase === "enemy" ? "enemy" : "player");
    rr(ctx, x, y, 33, 32, 7);
    ctx.fillStyle = unit.side === "player" ? "rgba(20,90,110,0.95)" : "rgba(110,44,30,0.95)";
    ctx.fill();
    ctx.strokeStyle = active ? "#ffd166" : "rgba(255,255,255,0.25)";
    ctx.lineWidth = active ? 2.4 : 1;
    ctx.stroke();
    text(ctx, classOf(unit).icon, x + 16, y + 12, 14, INK, "center", 900);
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(x + 4, y + 24, 25, 4);
    ctx.fillStyle = "#57d977"; ctx.fillRect(x + 4, y + 24, 25 * Math.max(0, unit.hp / unit.maxHp), 4);
  });
  const phaseLabel = state.phase === "player" ? "YOUR TURN"
    : state.phase === "enemy" ? "RUST CHOIR TURN"
    : state.phase === "won" ? "VICTORY" : "DEFEAT";
  rr(ctx, 962, 22, 150, 34, 9);
  ctx.fillStyle = state.phase === "enemy" ? "#8f2f26" : "#1d6d7a";
  ctx.fill();
  text(ctx, phaseLabel, 1037, 40, 15, "#ffffff", "center", 900);
  text(ctx, "Round " + state.round, 1037, 68, 13, MUTED, "center", 800);
  addButton(app, ctx, "help", 1124, 22, 42, 34, "?", { size: 17 });
  addButton(app, ctx, "mute", 1172, 22, 42, 34, app.muted ? "✕♪" : "♪", { size: 15 });
  addButton(app, ctx, "menu", 1124, 60, 90, 20, "MENU", { size: 11 });
  void time;
}

function drawForecast(ctx, app, x, y, w) {
  const state = app.state;
  const unit = selectedUnit(state);
  const target = app.forecastTarget;
  if (!unit || !target || !target.alive || target.side === unit.side) return y;
  const special = app.mode === "special" && ["warden", "lancer"].includes(unit.cls);
  const f = forecastShot(state, unit, target, { special });
  panel(ctx, x, y, w, 150, "rgba(64,24,18,0.94)");
  text(ctx, "⚔ SHOT FORECAST", x + 14, y + 20, 13, "#ffb59d", "left", 900);
  text(ctx, unit.name + " → " + target.name, x + 14, y + 42, 14, INK, "left", 800);
  text(ctx, f.hit + "%", x + w - 16, y + 34, 34, f.hit >= 75 ? "#7ee0a3" : f.hit >= 55 ? "#ffd166" : "#ff8a70", "right", 900);
  text(ctx, "to hit", x + w - 16, y + 58, 11, MUTED, "right", 700);
  text(ctx, "Damage " + f.dmgMin + "–" + f.dmgMax
    + (f.armor ? "  ·  armour −" + f.armor : "")
    + "  ·  crit " + f.crit + "%", x + 14, y + 66, 13.5, INK, "left", 800);
  if (f.lethal) text(ctx, "☠ LETHAL — this shot can finish it", x + 14, y + 86, 13, "#ffd166", "left", 900);
  let yy = y + (f.lethal ? 106 : 90);
  for (const part of f.breakdown.slice(1, 5)) {
    text(ctx, part.label, x + 14, yy, 12, MUTED);
    text(ctx, (part.value > 0 ? "+" : "") + part.value, x + w - 16, yy, 12,
      part.value > 0 ? "#7ee0a3" : "#ff8a70", "right", 800);
    yy += 16;
  }
  return y + 158;
}

function drawSidePanel(ctx, app, time) {
  const state = app.state;
  const x = 768, w = 488;
  let y = 96;
  const unit = selectedUnit(state);
  panel(ctx, x, y, w, 168);
  if (unit) {
    const def = classOf(unit);
    // Portrait medallion
    ctx.fillStyle = "rgba(255,220,150,0.14)";
    ctx.beginPath(); ctx.arc(x + 58, y + 62, 44, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + 58, y + 62, 44, 0, Math.PI * 2); ctx.stroke();
    drawUnitShape(ctx, unit, x + 58, y + 66, 1.25, time);
    text(ctx, unit.name, x + 118, y + 28, 21, INK, "left", 900, "Georgia, serif");
    text(ctx, def.title + " · Lv " + unit.level + " · " + def.weapon, x + 118, y + 52, 13.5, BRASS, "left", 800);
    // HP bar
    rr(ctx, x + 118, y + 66, 250, 17, 6);
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.55 ? "#57d977" : frac > 0.28 ? "#ffd166" : "#ff6b5e";
    if (frac > 0) { rr(ctx, x + 119, y + 67, 248 * frac, 15, 5); ctx.fill(); }
    text(ctx, "HP " + unit.hp + "/" + unit.maxHp + (unit.shield ? "  +shield " + unit.shield : ""),
      x + 243, y + 75, 12.5, "#ffffff", "center", 900);
    text(ctx, "AP " + "●".repeat(unit.ap) + "○".repeat(2 - unit.ap)
      + "   Move " + def.move + "   Range " + (def.minRange > 1 ? def.minRange + "–" : "") + def.range
      + "   Dmg " + def.dmg[0] + "–" + def.dmg[1] + (def.armor ? "   Armour " + def.armor : ""),
      x + 118, y + 100, 13.5, INK, "left", 800);
    const statuses = statusLabels(unit);
    wrapText(ctx, def.blurb + (statuses.length ? "  [" + statuses.join(", ") + "]" : ""),
      x + 118, y + 122, 352, 12, MUTED, 15);
    text(ctx, "★ " + def.special + (unit.cooldown > 0 ? " (ready in " + unit.cooldown + ")" : " — ready"),
      x + 16, y + 150, 13.5, unit.cooldown > 0 ? MUTED : "#ffd166", "left", 900);
  }
  y += 176;

  const forecastEnd = drawForecast(ctx, app, x, y, w);
  if (forecastEnd > y) {
    y = forecastEnd;
  } else {
    panel(ctx, x, y, w, 92);
    text(ctx, "◎ OBJECTIVE", x + 14, y + 20, 13, BRASS, "left", 900);
    text(ctx, state.mission.objectiveText, x + 14, y + 44, 15.5, INK, "left", 800);
    text(ctx, objectiveProgress(state), x + 14, y + 68, 13, MUTED, "left", 700);
    if (app.hover) {
      const terrain = terrainAt(state, app.hover.x, app.hover.y);
      const bits = [terrain.name];
      if (terrain.cover) bits.push("cover −" + terrain.cover + " hit");
      if (terrain.height) bits.push("height " + terrain.height);
      if (terrain.cost < 99 && terrain.cost > 1) bits.push("move cost " + terrain.cost);
      text(ctx, bits.join(" · "), x + w - 14, y + 20, 12, "#9fd8ff", "right", 800);
    }
    y += 100;
  }

  // Ability buttons
  const canAct = state.phase === "player" && unit && unit.ap > 0 && !app.busy && !app.autopilot;
  const bw = (w - 24) / 3;
  addButton(app, ctx, "attack", x, y, bw, 46, "⚔ Attack [1]", { disabled: !canAct, active: app.mode === "attack", size: 14 });
  addButton(app, ctx, "special", x + bw + 12, y, bw, 46,
    "★ " + (unit ? classOf(unit).special : "Special") + " [2]",
    { disabled: !canAct || !unit || unit.cooldown > 0, active: app.mode === "special", size: 13 });
  addButton(app, ctx, "overwatch", x + (bw + 12) * 2, y, bw, 46, "◎ Overwatch [3]", { disabled: !canAct, size: 14 });
  y += 54;
  addButton(app, ctx, "undo", x, y, bw, 40, "↩ Undo move", { disabled: !canAct || !unit || !unit.movedFrom, size: 13.5 });
  addButton(app, ctx, "wait", x + bw + 12, y, bw, 40, "Wait [4]", { disabled: !canAct, size: 14 });
  addButton(app, ctx, "autopilot", x + (bw + 12) * 2, y, bw, 40,
    app.autopilot ? "■ Stop Auto [F]" : "▶ Autopilot [F]", { active: app.autopilot, size: 13.5 });
  y += 48;
  addButton(app, ctx, "end", x, y, w, 50, "END TURN  ⏎  — hand the tide to the Rust Choir",
    { primary: true, disabled: state.phase !== "player" || app.busy || app.autopilot, size: 16 });
  y += 58;

  // Battle log
  const logH = VIEW_H - y - 14;
  panel(ctx, x, y, w, logH);
  text(ctx, "CAPTAIN'S LOG", x + 14, y + 17, 11.5, BRASS, "left", 900);
  const lines = state.log.slice(-Math.max(3, Math.floor((logH - 34) / 17)));
  lines.forEach((entry, i) => {
    const colors = { hit: "#ffd9a0", miss: "#a9bfd0", kill: "#ff9d8a", heal: "#a5e8bb", objective: "#ffd166", turn: "#9fd8ff", boom: "#ffb59d", special: "#e3c8ff" };
    text(ctx, "• " + entry.text, x + 14, y + 38 + i * 17, 12, colors[entry.kind] || MUTED, "left", 600);
  });
}

function drawBattle(ctx, app, time) {
  const state = app.state;
  // Sea backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#0d2f45");
  grad.addColorStop(1, "#071c2b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawTopBar(ctx, app, time);
  // Board frame
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 14);
  ctx.fillStyle = "#5e4326"; ctx.fill();
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2.4; ctx.stroke();
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTerrain(ctx, state, x, y, time);
  }
  drawOverlays(ctx, app, time);
  const sorted = livingUnits(state).sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnitOnBoard(ctx, app, unit, time);
  drawEffects(ctx, app, time);
  // Bottom hint strip
  panel(ctx, 16, 652, 736, 54);
  const hint = app.mode === "attack" ? "Choose a target in the red ring — the forecast shows every modifier. Right-click cancels."
    : app.mode === "special" ? "Choose where the special lands. Orange tiles are splash. Right-click cancels."
    : app.autopilot ? "Autopilot is commanding your squad. Press F to take back the helm."
    : "Click a Warden, then a blue tile to move or a ringed foe to shoot. Tab cycles units, E ends turn.";
  wrapText(ctx, hint, 32, 670, 700, 13.5, INK, 18);
  drawSidePanel(ctx, app, time);
  // Banner
  if (app.banner && time < app.banner.until) {
    const remain = (app.banner.until - time) / 1600;
    ctx.globalAlpha = Math.min(1, remain * 2.4);
    panel(ctx, 190, 300, 560, 104, "rgba(8,30,44,0.9)");
    text(ctx, app.banner.text, 470, 338, 38, BRASS, "center", 900, "Georgia, serif");
    text(ctx, app.banner.sub || "", 470, 376, 15, INK, "center", 700);
    ctx.globalAlpha = 1;
  }
  if (state.phase === "won" || state.phase === "lost") drawEndOverlay(ctx, app, time);
  if (app.help) drawHelp(ctx, app);
}

function drawEndOverlay(ctx, app, time) {
  const state = app.state;
  const won = state.phase === "won";
  ctx.fillStyle = "rgba(4,16,24,0.34)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 300, 150, 680, 420, "rgba(10,34,48,0.97)");
  text(ctx, won ? "⚓ VICTORY" : "☠ THE LANTERNS GO DARK", 640, 205, 42,
    won ? BRASS : "#ff8a70", "center", 900, "Georgia, serif");
  wrapText(ctx, state.bannerSub, 440, 248, 400, 15, INK, 20);
  if (won) {
    const stars = battleStars(state);
    for (let i = 0; i < 3; i++) {
      text(ctx, "★", 580 + i * 60, 312, 46, i < stars ? "#ffd166" : "rgba(255,255,255,0.22)", "center", 900);
    }
    if (state.mission.unlock) {
      text(ctx, "Unlocked: " + state.mission.unlock, 640, 356, 15, "#7ee0a3", "center", 800);
    }
  }
  const acc = state.stats.shots ? Math.round(100 * state.stats.hits / state.stats.shots) : 0;
  const alive = livingUnits(state, "player").length;
  text(ctx, "Rounds " + state.round + "   ·   Accuracy " + acc + "% (" + state.stats.hits + "/" + state.stats.shots + ")"
    + "   ·   Kills " + state.stats.kills + "   ·   Wardens standing " + alive + "/5",
    640, 398, 15, MUTED, "center", 800);
  text(ctx, "Damage taken " + state.stats.damageTaken + "   ·   Healed " + state.stats.healed
    + "   ·   Seed " + state.seed, 640, 426, 13.5, MUTED, "center", 700);
  const hasNext = won && app.state.mode === "campaign" && app.state.missionIndex < MISSIONS.length - 1;
  const endlessNext = won && app.state.mode === "endless";
  if (hasNext || endlessNext) {
    addButton(app, ctx, "next", 400, 462, 220, 52, endlessNext ? "▶ Next wave" : "▶ Next mission", { primary: true, size: 16 });
    addButton(app, ctx, "replay", 640, 462, 150, 52, "↻ Replay", { size: 15 });
    addButton(app, ctx, "menu", 806, 462, 130, 52, "Menu", { size: 15 });
  } else {
    addButton(app, ctx, "replay", 450, 462, 180, 52, "↻ Play again", { primary: true, size: 16 });
    addButton(app, ctx, "menu", 650, 462, 180, 52, "Campaign map", { size: 15 });
  }
  void time;
}

function drawHelp(ctx, app) {
  ctx.fillStyle = "rgba(4,16,24,0.72)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 70, 800, 580, "rgba(10,34,48,0.98)");
  text(ctx, "HOW TO COMMAND THE BANNER", 640, 112, 28, BRASS, "center", 900, "Georgia, serif");
  const lines = [
    "Each Warden has 2 AP per round: move, shoot, use a special, set overwatch, or wait — in any order.",
    "Blue tiles are movement. Red rings are foes in range. Hover any foe for a shot forecast that",
    "names every modifier: kelp and ruin cover, high ground, flanks, and the Scout's Lantern Mark.",
    "",
    "COMBOS THAT WIN:  Scout marks → Mortar clusters the marked pack.  Warden shoves rust into",
    "the tide or onto a powder barrel.  Lancer pierces two in a line.  Tidecaller mends and shields.",
    "Overwatch punishes anything that moves through a ranged Warden's sights (−10 hit).",
    "",
    "TERRAIN:  kelp/ruin = cover · high rock/ruin = +10 hit shooting down · shallow tide slows",
    "and hurts when you are shoved in · barrels explode for 6 in a plus shape, chains included.",
    "Walls block sight and movement. The Leviathan paints a burning cross — vacate it that round.",
    "",
    "KEYS:  Tab next Warden · 1 attack · 2 special · 3 overwatch · 4 wait · E end turn",
    "Arrows + Enter move the cursor · F autopilot · M mute · Esc cancel · right-click cancels.",
    "",
    "Six campaign missions, a seeded skirmish, a daily seed and Endless Tide. Same seed, same battle.",
  ];
  lines.forEach((line, i) => text(ctx, line, 300, 152 + i * 24, 14.5, i === 4 || i === 9 || i === 13 ? BRASS : INK, "left", 650));
  addButton(app, ctx, "help-close", 540, 588, 200, 44, "Back to battle", { primary: true, size: 15 });
}

function drawMenu(ctx, app, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#123d57");
  grad.addColorStop(0.6, "#0d2f45");
  grad.addColorStop(1, "#071c2b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Stylised sea: drifting wave arcs and a low sun.
  ctx.fillStyle = "rgba(255,209,102,0.9)";
  ctx.beginPath(); ctx.arc(1140, 92, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,209,102,0.18)";
  ctx.beginPath(); ctx.arc(1140, 92, 72, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(160,220,255,0.28)"; ctx.lineWidth = 2.4;
  for (let row = 0; row < 9; row++) {
    for (let i = 0; i < 7; i++) {
      const x = 40 + i * 185 + Math.sin(time / 1400 + row) * 12;
      const y = 190 + row * 58;
      ctx.beginPath(); ctx.arc(x, y, 26, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
  }
  text(ctx, "⚓ BRASSWATER BANNER", 44, 58, 46, BRASS, "left", 900, "Georgia, serif");
  text(ctx, "Turn-based tactics on the drowned clockwork isles — five Lantern Wardens against the Rust Choir.",
    46, 100, 16, INK, "left", 700);
  text(ctx, "Cover, flanks, marks, powder barrels and a furnace Leviathan. Every shot forecast shows its maths.",
    46, 126, 14, MUTED, "left", 600);

  // Campaign route
  const nodes = [[120, 330], [250, 250], [390, 340], [520, 240], [650, 335], [790, 235]];
  ctx.strokeStyle = "rgba(255,209,102,0.65)"; ctx.lineWidth = 3; ctx.setLineDash([9, 8]);
  ctx.beginPath();
  nodes.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke(); ctx.setLineDash([]);
  nodes.forEach(([x, y], i) => {
    const mission = MISSIONS[i];
    const unlocked = i <= app.progress.unlocked;
    const stars = app.progress.stars[i] || 0;
    // Island
    ctx.fillStyle = unlocked ? "#d9c08a" : "#7d8a94";
    ctx.beginPath(); ctx.ellipse(x, y + 16, 58, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = unlocked ? "#93ad74" : "#5d6b73";
    ctx.beginPath(); ctx.ellipse(x, y + 8, 46, 17, 0, 0, Math.PI * 2); ctx.fill();
    const selected = app.menuMission === i;
    ctx.fillStyle = selected ? "#ffd166" : unlocked ? "#1d6d7a" : "#46536b";
    ctx.beginPath(); ctx.arc(x, y - 18, selected ? 27 : 23, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffe1a0"; ctx.lineWidth = selected ? 3.4 : 2; ctx.stroke();
    text(ctx, unlocked ? String(i + 1) : "🔒", x, y - 17, 19, selected ? "#3a2703" : "#ffffff", "center", 900);
    text(ctx, mission.name.split("· ")[1], x, y + 48, 13, INK, "center", 800);
    text(ctx, "★".repeat(stars) + "☆".repeat(3 - stars), x, y + 68, 14, "#ffd166", "center", 900);
    if (unlocked) app.buttons.push({ id: "mission-" + i, x: x - 52, y: y - 52, w: 104, h: 112 });
  });

  // Mission detail + modes, right panel
  const mission = MISSIONS[app.menuMission];
  panel(ctx, 880, 150, 372, 330);
  text(ctx, mission.name, 902, 182, 21, BRASS, "left", 900, "Georgia, serif");
  text(ctx, mission.place + " · par " + mission.par + " rounds", 902, 210, 13, MUTED, "left", 700);
  let yy = wrapText(ctx, mission.intro, 902, 238, 328, 13.5, INK, 18);
  text(ctx, "◎ " + mission.objectiveText, 902, yy + 8, 14, "#ffd166", "left", 900);
  text(ctx, mission.enemies.length + " automatons · squad level " + app.squadLevel, 902, yy + 32, 13, MUTED, "left", 700);
  addButton(app, ctx, "start", 902, 392, 328, 52, "▶  START MISSION", { primary: true, size: 17 });
  panel(ctx, 880, 492, 372, 198);
  text(ctx, "OTHER TIDES", 902, 518, 13, BRASS, "left", 900);
  addButton(app, ctx, "skirmish", 902, 548, 158, 44, "⚔ Skirmish", { size: 14 });
  addButton(app, ctx, "daily", 1072, 548, 158, 44, "☀ Daily seed", { size: 14 });
  addButton(app, ctx, "endless", 902, 602, 158, 44, "🌊 Endless Tide", { size: 14 });
  addButton(app, ctx, "demo", 1072, 602, 158, 44, "▶ Autopilot demo", { size: 13.5 });
  addButton(app, ctx, "help", 902, 654, 328, 28, "?  How to play", { size: 13 });

  // Squad cards
  text(ctx, "THE LANTERN WARDENS", 46, 478, 13, BRASS, "left", 900);
  SQUAD_ROSTER.forEach((roster, i) => {
    const def = CLASSES[roster.cls];
    const x = 40 + i * 168, y = 490, w = 158, h = 202;
    panel(ctx, x, y, w, h, "rgba(10,34,48,0.9)");
    ctx.fillStyle = def.color;
    ctx.fillRect(x, y, w, 7);
    const fake = { side: "player", cls: roster.cls, name: roster.name, id: i + 1, facing: 1 };
    drawUnitShape(ctx, fake, x + w / 2, y + 58, 1.15, time);
    text(ctx, roster.name, x + w / 2, y + 104, 14.5, INK, "center", 900);
    text(ctx, def.title.toUpperCase(), x + w / 2, y + 124, 11.5, def.color, "center", 900);
    text(ctx, "HP " + def.hp + " · Move " + def.move + " · Rng " + def.range, x + w / 2, y + 144, 11.5, MUTED, "center", 700);
    text(ctx, "★ " + def.special, x + w / 2, y + 164, 12, "#ffd166", "center", 800);
    wrapText(ctx, def.specialText, x + 12, y + 182, w - 24, 10.5, MUTED, 13);
  });
  if (app.help) drawHelp(ctx, app);
}

export function draw(ctx, app, time) {
  app.buttons = [];
  if (app.screen === "menu") drawMenu(ctx, app, time);
  else drawBattle(ctx, app, time);
}

export { ENEMIES };
