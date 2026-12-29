import { hash, scenes, Scene } from "./sprites";

/**
 * Pixel-art backdrop behind the page sections. It takes over as the 3D
 * computer fades out: the sky goes from day to night on the way down, and one
 * cable links a scene for every element marked data-backdrop="<scene name>".
 */

// How fast each layer moves compared to the page (1 = moves with the text)
const DEPTH = { stars: 0.08, clouds: 0.25, farRidge: 0.35, midRidge: 0.55, scenes: 0.8 };

// Same range over which src/webgl fades the 3D computer out, in view heights
const FADE = [1.25, 1.75];

const SKY = [
  [70, 130, 180], // --bg, so the hand-over from the 3D scene is seamless
  [50, 98, 155],
  [40, 68, 126],
  [25, 40, 84],
  [14, 22, 54],
];

const TEXT_WIDTH = 680;
const PACKET_GAP = 44;

const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const mod = (x: number, n: number) => ((x % n) + n) % n;

function skyColor(progress: number) {
  const at = clamp(progress) * (SKY.length - 1);
  const i = Math.min(SKY.length - 2, Math.floor(at));
  return SKY[i].map((c, k) => Math.round(c + (SKY[i + 1][k] - c) * (at - i)));
}

type Point = [number, number];

export default function Backdrop() {
  const canvas = document.querySelector<HTMLCanvasElement>("canvas.backdrop");
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;

  const anchors = Array.from(
    document.querySelectorAll<HTMLElement>("[data-backdrop]")
  ).filter((el) => scenes[el.dataset.backdrop!]);
  // The cable crosses the page just above each of these, clear of the text
  const crossings = [
    ...anchors.slice(1),
    document.querySelector<HTMLElement>("main > section:last-of-type"),
  ];
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Screen pixels per art pixel, and the canvas size in art pixels
  let px = 3;
  let W = 0;
  let H = 0;

  function resize() {
    const width = canvas!.clientWidth;
    const height = canvas!.clientHeight;
    px = width < 700 ? 2 : width < 1800 ? 3 : 4;
    W = canvas!.width = Math.ceil(width / px);
    H = canvas!.height = Math.ceil(height / px);
  }

  function drawStars(offset: number, alpha: number, time: number) {
    if (alpha <= 0) return;
    ctx!.fillStyle = "#dfe6ed";
    const count = Math.round((W * H) / 900);
    for (let i = 0; i < count; i++) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.5 + i * 2.4);
      ctx!.globalAlpha = alpha * twinkle;
      const size = i % 9 === 0 ? 2 : 1;
      ctx!.fillRect(
        Math.floor(hash(i) * W),
        Math.floor(mod(hash(i + 500) * H - offset * DEPTH.stars, H)),
        size,
        size
      );
    }
    ctx!.globalAlpha = 1;
  }

  function drawClouds(offset: number, alpha: number, time: number) {
    if (alpha <= 0) return;
    ctx!.fillStyle = "#b0c4de";
    ctx!.globalAlpha = alpha * 0.45;
    const span = H * 1.4;
    const count = Math.max(4, Math.round(W / 60));
    for (let i = 0; i < count; i++) {
      const w = 34 + Math.floor(hash(i + 40) * 36);
      const wrap = W + 160;
      const x = Math.floor(
        mod((i / count) * wrap + hash(i + 8) * 30 + time * (1.5 + hash(i) * 2), wrap) - 80
      );
      const y = Math.floor(
        mod(hash(i + 21) * span - offset * DEPTH.clouds, span) - 20
      );
      // Rows never overlap, so the see-through colour stays even
      ctx!.fillRect(x + Math.floor(w * 0.3), y, Math.floor(w * 0.35), 4);
      ctx!.fillRect(x + Math.floor(w * 0.12), y + 4, Math.floor(w * 0.68), 4);
      ctx!.fillRect(x, y + 8, w, 5);
    }
    ctx!.globalAlpha = 1;
  }

  /** Rolling ridge line, in 2px steps, standing on the bottom of the page. */
  function drawRidge(base: number, height: number, seed: number, color: string) {
    if (base - height > H) return;
    ctx!.fillStyle = color;
    for (let x = 0; x < W; x += 2) {
      const t = (x - W / 2) / 60 + seed;
      const wave =
        0.6 + 0.22 * Math.sin(t) + 0.12 * Math.sin(t * 2.3 + seed) + 0.04 * Math.sin(t * 7.1);
      const top = Math.round((base - height * wave) / 2) * 2;
      ctx!.fillRect(x, top, 2, H - top + 2);
    }
  }

  function drawCable(points: Point[], flow: number, moving: boolean) {
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const length = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      const left = Math.min(x0, x1);
      const top = Math.min(y0, y1);
      if (top < H + 4 && Math.max(y0, y1) > -4) {
        const w = Math.abs(x1 - x0) + 3;
        const h = Math.abs(y1 - y0) + 3;
        ctx!.fillStyle = "#0c1330";
        ctx!.fillRect(left - 1, top - 1, w, h);
        ctx!.fillStyle = "#5a719e";
        ctx!.fillRect(left, top, w - 2, h - 2);
        if (moving) {
          const dx = Math.sign(x1 - x0);
          const dy = Math.sign(y1 - y0);
          ctx!.fillStyle = "#5fe3e6";
          for (let d = mod(flow - travelled, PACKET_GAP); d < length; d += PACKET_GAP) {
            const x = Math.round(x0 + dx * d);
            const y = Math.round(y0 + dy * d);
            ctx!.fillRect(x - (dx ? 3 : 1), y - (dy ? 3 : 1), dx ? 7 : 3, dy ? 7 : 3);
          }
        }
      }
      travelled += length;
    }
  }

  let flow = 0;

  function draw(time: number) {
    const still = calm.matches;
    const view = document.documentElement.clientHeight;
    const max = document.documentElement.scrollHeight - view;
    const offset = (window.scrollY - FADE[0] * view) / px;
    const progress = clamp((window.scrollY - FADE[0] * view) / (max - FADE[0] * view));
    // Distance still to scroll, which keeps the ground at the end of the page
    const remaining = Math.max(0, max - window.scrollY) / px;
    if (still) time = 0;

    const sky = skyColor(progress);
    ctx!.fillStyle = `rgb(${sky})`;
    ctx!.fillRect(0, 0, W, H);

    const farOffset = still ? 0 : offset;
    drawStars(farOffset, clamp((progress - 0.35) * 2.2), time);
    drawClouds(farOffset, clamp(1 - progress * 1.9), time);

    const depth = still ? 1 : DEPTH.scenes;
    drawRidge(H + remaining * (still ? 1 : DEPTH.farRidge), 120, 1.3, "#2a3c78");
    drawRidge(H + remaining * (still ? 1 : DEPTH.midRidge), 84, 4.1, "#1c2a5a");

    // Scenes alternate sides, in the margins when there is room for them
    const margin = (W - TEXT_WIDTH / px) / 2;
    const place = (scene: Scene, i: number, y: number) => {
      const inset = Math.max(margin / 2, scene.width / 2 + 4);
      return { scene, x: Math.round(i % 2 ? W - inset : inset), y: Math.round(y) };
    };
    const placed = anchors.map((el, i) => {
      const scene = scenes[el.dataset.backdrop!];
      const y = (el.getBoundingClientRect().top + 130) / px;
      return place(scene, i, H / 2 + (y - H / 2) * depth);
    });
    placed.push(
      place(scenes.datacenter, anchors.length, H - 24 + remaining * depth)
    );

    const points: Point[] = [[placed[0].x, Math.min(-20, placed[0].y - H * 2)]];
    placed.forEach(({ x, y }, i) => {
      if (i > 0) {
        const prev = placed[i - 1];
        const below = crossings[i - 1];
        const turn = below
          ? Math.round((below.getBoundingClientRect().top - 24) / px)
          : Math.round((prev.y + y) / 2);
        points.push([prev.x, turn], [x, turn]);
      }
      points.push([x, y]);
    });
    // Packets are measured from the first scene so that they never jump
    const start = points[1][1] - points[0][1];
    drawCable(points, flow + start, !still);

    drawRidge(H + remaining * depth, 34, 7.7, "#0c1330");

    for (const { scene, x, y } of placed) {
      if (y + scene.height < 0 || y - scene.height > H) continue;
      const build = still ? 1 : clamp((H * 1.02 - y) / (H * 0.5));
      // The page can't scroll far enough to raise the last scene any higher
      const last = scene === scenes.datacenter;
      ctx!.save();
      ctx!.translate(x, y);
      scene.draw(ctx!, last && !still ? clamp(1 - remaining / (H * 0.6)) : build, time);
      ctx!.restore();
    }

    // Veil in the sky colour so the text column stays easy to read
    const inner = Math.max(0, margin - 4);
    const veil = (a: number) => `rgba(${sky}, ${a})`;
    if (margin > 24) {
      const fade = ctx!.createLinearGradient(inner - 20, 0, W - inner + 20, 0);
      const edge = 20 / (W - 2 * inner + 40);
      fade.addColorStop(0, veil(0));
      fade.addColorStop(edge, veil(0.82));
      fade.addColorStop(1 - edge, veil(0.82));
      fade.addColorStop(1, veil(0));
      ctx!.fillStyle = fade;
    } else ctx!.fillStyle = veil(0.74);
    ctx!.fillRect(0, 0, W, H);
  }

  let frame = 0;
  let lastTime = 0;
  let lastScroll = window.scrollY;

  function tick(now: number) {
    frame = 0;
    const view = document.documentElement.clientHeight;
    const opacity = clamp((window.scrollY / view - FADE[0]) / (FADE[1] - FADE[0]));
    canvas!.style.opacity = `${opacity}`;
    // Nothing to see: sleep until the next scroll
    if (opacity === 0) return;

    const scrolled = window.scrollY - lastScroll;
    // Follow scrolling at full speed, but idle at about 30 frames a second
    if (scrolled !== 0 || now - lastTime > 30 || calm.matches) {
      const delta = Math.min(0.1, (now - lastTime) / 1000);
      // Scrolling pushes data along the cable
      flow += delta * 14 + Math.min(12, Math.abs(scrolled / px) * 0.5);
      lastTime = now;
      lastScroll = window.scrollY;
      draw(now / 1000);
    }
    if (!calm.matches) wake();
  }

  function wake() {
    if (!frame) frame = window.requestAnimationFrame(tick);
  }

  resize();
  wake();
  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("resize", () => { resize(); wake(); }, { passive: true });
  // Images and fonts that load late move the sections the scenes belong to
  new ResizeObserver(wake).observe(document.body);
  calm.addEventListener("change", wake);
}
