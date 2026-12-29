/**
 * Pixel art for the backdrop. Every scene draws itself around (0, 0) = its
 * centre, in art pixels, and builds up as `build` goes from 0 to 1.
 */
export type Scene = {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, build: number, time: number) => void;
};

const COLORS = {
  outline: "#0c1330",
  body: "#1a2750",
  bodyLight: "#2b3d70",
  metal: "#8ea6cc",
  metalDark: "#5a719e",
  cyan: "#5fe3e6",
  amber: "#ffc66d",
  dim: "#33477c",
};

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** Progress of step `i` of `count` when the whole build is at `build`. */
const step = (build: number, i: number, count: number) =>
  clamp(build * (count + 1) - i);

/** Stable pseudo-random number in [0, 1) for an integer. */
export function hash(n: number) {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Server rack: the units switch on one after another. */
const rack: Scene = {
  width: 62,
  height: 104,
  draw(ctx, build, time) {
    const units = 8;
    ctx.fillStyle = COLORS.outline;
    ctx.fillRect(-31, -52, 62, 104);
    ctx.fillStyle = COLORS.metalDark;
    ctx.fillRect(-29, -50, 58, 98);
    ctx.fillStyle = COLORS.metal;
    ctx.fillRect(-29, -50, 58, 2);
    ctx.fillStyle = COLORS.outline;
    ctx.fillRect(-26, -46, 52, 92);

    for (let i = 0; i < units; i++) {
      const y = -45 + i * 11.375;
      const top = Math.round(y);
      const on = step(build, i, units) >= 1;
      ctx.fillStyle = on ? COLORS.bodyLight : COLORS.body;
      ctx.fillRect(-25, top, 50, 10);
      ctx.fillStyle = COLORS.outline;
      for (let v = 0; v < 7; v++) ctx.fillRect(-21 + v * 4, top + 3, 2, 4);
      for (let led = 0; led < 3; led++) {
        // Each light holds its state for a while, so the rack blinks unevenly
        const seed = i * 7 + led;
        const lit = on && hash(seed + Math.floor(time * 1.6 + hash(seed)) * 31) > 0.3;
        ctx.fillStyle = lit ? (led === 2 ? COLORS.amber : COLORS.cyan) : COLORS.dim;
        ctx.fillRect(11 + led * 4, top + 4, 2, 2);
      }
    }
  },
};

/** Shipping containers: dropped into a stack one at a time. */
const containers: Scene = {
  width: 100,
  height: 74,
  draw(ctx, build) {
    const boxes: [number, number, string, string][] = [
      [-49, 15, "#3f78a8", "#2f5c86"],
      [1, 15, "#4bb3b8", "#36888f"],
      [-46, -7, "#8ea6cc", "#6d86b0"],
      [3, -7, "#3f78a8", "#2f5c86"],
      [-26, -29, "#d9a558", "#ad7f3d"],
    ];
    boxes.forEach(([x, y, color, shade], i) => {
      const p = step(build, i, boxes.length);
      if (p <= 0) return;
      const top = Math.round(y - (1 - p) * (1 - p) * 70);
      ctx.globalAlpha = Math.min(1, p * 3);
      ctx.fillStyle = COLORS.outline;
      ctx.fillRect(x, top, 48, 22);
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, top + 1, 46, 20);
      ctx.fillStyle = shade;
      for (let r = 0; r < 10; r++) ctx.fillRect(x + 5 + r * 4, top + 4, 2, 14);
      ctx.fillRect(x + 1, top + 19, 46, 2);
      ctx.globalAlpha = 1;
    });
  },
};

const TILE = 8;

function block(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  [top, left, right]: string[]
) {
  // One isometric block, drawn row by row so its edges stay on the pixel grid
  for (let r = 0; r < TILE; r++) {
    const half = r < TILE / 2 ? (r + 1) * 2 : (TILE - r) * 2;
    ctx.fillStyle = top;
    ctx.fillRect(x - half, y + r, half * 2, 1);
  }
  for (let c = 0; c < TILE; c++) {
    const drop = Math.floor(c / 2);
    ctx.fillStyle = left;
    ctx.fillRect(x - TILE + c, y + TILE / 2 + drop, 1, TILE);
    ctx.fillStyle = right;
    ctx.fillRect(x + c, y + TILE - 1 - drop, 1, TILE);
  }
}

const GRASS = ["#6fb98f", "#4a5a78", "#3a4866"];
const WATER = ["#5fc4e0", "#3f86b8", "#336f9e"];
const STONE = ["#8ea6cc", "#5a719e", "#46598a"];
const TRUNK = ["#a58259", "#84643f", "#6b5033"];
const LEAF = ["#4f9f7c", "#397a62", "#2d6353"];

const SIZE = 5;
/** Block island, listed back to front so nearer blocks cover farther ones. */
const island: Scene = (() => {
  const blocks: { x: number; y: number; z: number; colors: string[] }[] = [];
  const add = (x: number, y: number, z: number, colors: string[]) =>
    blocks.push({ x, y, z, colors });
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      if (x > 0 && y > 0 && x < SIZE - 1 && y < SIZE - 1) add(x, y, -1, STONE);
      const water = x >= 3 && y >= 1 && y <= 3;
      add(x, y, 0, water ? WATER : GRASS);
    }
  add(0, 0, 1, STONE);
  add(1, 0, 1, GRASS);
  add(0, 0, 2, GRASS);
  add(1, 3, 1, TRUNK);
  add(1, 3, 2, TRUNK);
  for (const [x, y] of [[0, 3], [1, 2], [1, 3], [2, 3], [1, 4]]) add(x, y, 3, LEAF);
  add(1, 3, 4, LEAF);
  blocks.sort((a, b) => a.z - b.z || a.x + a.y - (b.x + b.y));

  return {
    width: SIZE * TILE * 2,
    height: 84,
    draw(ctx, build, time) {
      const bob = Math.round(Math.sin(time * 0.9) * 1.5);
      blocks.forEach((b, i) => {
        // Blocks overlap in time so the island grows quickly
        const p = clamp(build * 2.2 - (i / blocks.length) * 1.2);
        if (p <= 0) return;
        ctx.globalAlpha = p;
        block(
          ctx,
          (b.x - b.y) * TILE,
          Math.round(
            (b.x + b.y) * (TILE / 2) - b.z * TILE - 6 + bob + (1 - p) * (1 - p) * 30
          ),
          b.colors
        );
      });
      ctx.globalAlpha = 1;
    },
  };
})();

/** Small version of the computer at the top, typing out some code. */
const terminal: Scene = {
  width: 78,
  height: 78,
  draw(ctx, build, time) {
    ctx.fillStyle = COLORS.outline;
    ctx.fillRect(-37, -39, 74, 54);
    ctx.fillRect(-39, -37, 78, 50);
    ctx.fillStyle = COLORS.metal;
    ctx.fillRect(-37, -37, 74, 50);
    ctx.fillStyle = COLORS.metalDark;
    ctx.fillRect(-37, 9, 74, 4);
    ctx.fillStyle = COLORS.outline;
    ctx.fillRect(-31, -32, 62, 38);

    // Neck, base and keyboard
    ctx.fillRect(-12, 15, 24, 4);
    ctx.fillRect(-39, 19, 78, 20);
    ctx.fillStyle = COLORS.metal;
    ctx.fillRect(-37, 20, 74, 4);
    ctx.fillStyle = COLORS.metalDark;
    ctx.fillRect(-37, 24, 74, 13);
    ctx.fillStyle = COLORS.outline;
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 11; k++) ctx.fillRect(-33 + k * 6, 26 + row * 4, 5, 3);

    // Lines as [indent, length], typed one character (3px) at a time
    const lines = [[0, 10], [2, 13], [2, 8], [4, 11], [2, 6], [0, 3]];
    const total = lines.reduce((sum, l) => sum + l[1], 0);
    let left = Math.floor(clamp(build * 1.1) * total);
    let cursor = [-27, -28];
    lines.forEach(([indent, length], i) => {
      const typed = Math.min(length, left);
      left -= typed;
      const x = -27 + indent * 3;
      const y = -28 + i * 5;
      ctx.fillStyle = i % 3 === 1 ? COLORS.amber : COLORS.cyan;
      for (let c = 0; c < typed; c++)
        if (c !== 4 && c !== 8) ctx.fillRect(x + c * 3, y, 3, 2);
      if (typed > 0) cursor = [x + typed * 3 + 1, y];
    });
    if (time % 1 < 0.6) {
      ctx.fillStyle = COLORS.cyan;
      ctx.fillRect(cursor[0], cursor[1] - 1, 3, 4);
    }
  },
};

/** Data center at the bottom of the page, where the cable ends. */
const datacenter: Scene = {
  width: 112,
  height: 56,
  draw(ctx, build, time) {
    ctx.fillStyle = COLORS.outline;
    ctx.fillRect(-56, -14, 112, 80);
    ctx.fillRect(-30, -28, 50, 14);
    ctx.fillRect(34, -26, 3, 12);
    ctx.fillStyle = COLORS.body;
    ctx.fillRect(-54, -12, 108, 78);
    ctx.fillRect(-28, -26, 46, 12);
    ctx.fillStyle = COLORS.bodyLight;
    ctx.fillRect(-54, -12, 108, 2);
    ctx.fillRect(-28, -26, 46, 2);
    if (time % 2 < 1.2) {
      ctx.fillStyle = COLORS.amber;
      ctx.fillRect(34, -28, 3, 2);
    }
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 12; col++) {
        const n = row * 12 + col;
        const lit = hash(n + 90) < build * 0.75;
        ctx.fillStyle = lit
          ? hash(n + 5) > 0.7
            ? COLORS.cyan
            : COLORS.amber
          : COLORS.outline;
        ctx.fillRect(-49 + col * 8.5, -5 + row * 10, 4, 5);
      }
  },
};

export const scenes: Record<string, Scene> = {
  rack,
  containers,
  island,
  terminal,
  datacenter,
};
