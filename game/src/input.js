// Mouse and keyboard input, translated into board tiles and named commands.
import { BOARD_X, BOARD_Y, GRID_H, GRID_W, TILE, VIEW_H, VIEW_W } from "./config.js";

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

export function tileFromPoint(point) {
  const x = Math.floor((point.x - BOARD_X) / TILE);
  const y = Math.floor((point.y - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

export function buttonAt(buttons, point) {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
      return b;
    }
  }
  return null;
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener("mousemove", (event) => {
    handlers.onHover(canvasPoint(canvas, event));
  });
  canvas.addEventListener("click", (event) => {
    handlers.onClick(canvasPoint(canvas, event), event);
  });
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    handlers.onCancel();
  });
  window.addEventListener("keydown", (event) => {
    const key = event.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Tab"].includes(key)) {
      event.preventDefault();
    }
    handlers.onKey(key, event);
  });
}
