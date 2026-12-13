// Visual effects spawned from engine events: projectiles, bursts, floaters.
import { tileCenter } from "./render.js";

function burstParticles(colors, count = 22) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.37;
    const speed = 0.45 + ((i * 37) % 10) / 14;
    particles.push({
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.35,
      r: 2.4 + (i % 4), color: colors[i % colors.length],
    });
  }
  return particles;
}

export function spawnEffect(app, event, time) {
  if (event.type === "shot") {
    const from = tileCenter(event.fromX, event.fromY);
    const to = tileCenter(event.toX, event.toY);
    app.effects.push({
      kind: "projectile", x1: from.x, y1: from.y - 14, x2: to.x, y2: to.y - 10,
      arc: Boolean(event.arc), color: event.side === "player" ? "#ffe1a0" : "#ff9d8a",
      t0: time, dur: event.arc ? 520 : 300,
    });
  } else if (event.type === "explosion") {
    const c = tileCenter(event.x, event.y);
    app.effects.push({
      kind: "burst", x: c.x, y: c.y, big: Boolean(event.big), t0: time, dur: 650,
      particles: burstParticles(["#ffd166", "#ff8a3d", "#ff5a3c", "#f6ecd7"], event.big ? 34 : 24),
    });
  } else if (event.type === "death") {
    const c = tileCenter(event.x, event.y);
    app.effects.push({
      kind: "burst", x: c.x, y: c.y, t0: time, dur: 700,
      particles: burstParticles(event.side === "enemy"
        ? ["#b0563a", "#7d8aa0", "#ffd166", "#46536b"]
        : ["#f2b544", "#57c7d4", "#f6ecd7"], 26),
    });
  } else if (event.type === "float") {
    const c = tileCenter(event.x, event.y);
    app.effects.push({
      kind: "floater", x: c.x, y: c.y - 34, text: event.text, color: event.color,
      size: event.text === "MISS" ? 20 : 19, t0: time, dur: 1150,
    });
  } else if (event.type === "heal") {
    const c = tileCenter(event.x, event.y);
    app.effects.push({ kind: "heal", x: c.x, y: c.y, t0: time, dur: 800 });
  } else if (event.type === "telegraph" || event.type === "wave" || event.type === "victory") {
    const c = event.x !== undefined ? tileCenter(event.x, event.y) : { x: 470, y: 360 };
    app.effects.push({ kind: "ring", x: c.x, y: c.y, t0: time, dur: 800 });
  }
}

export function presetFloater(app, tileX, tileY, text, color, time) {
  const c = tileCenter(tileX, tileY);
  app.effects.push({
    kind: "floater", x: c.x, y: c.y - 40, text, color, size: 20, t0: time - 260, dur: 4000,
  });
}
