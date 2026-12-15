import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import type { PieceId } from '../../shared/types';
import { SQ } from '../../ui/board';
import { Puddle } from '../../ui/liquid';
import { center } from '../stage';
import type { Stage } from '../stage';

const SIZE = SQ * 8;

/** The stream, in CSS pixels and seconds. */
const GRAVITY = 2600;
const DROPS_PER_SECOND = 140;
const DROP_SPEED = 420;
/** Share of each drop that splashes back up instead of joining the puddle. */
const SPLASH_SHARE = 0.3;
const SPLASH_GRAVITY = 1700;
/** Depth (in units of the final depth) at which a piece starts to float. */
const FLOAT_DEPTH = 0.45;
/** How far a floating piece may drift from its square, in board units. */
const MAX_DRIFT = 24;
/** How close a piece's center may come to the board's edge, in board units. */
const EDGE = 42;

/**
 * Push back on a piece (offset `o` from its square's center `c`, one axis)
 * that has drifted too far from its square or too close to the board's edge.
 */
function soft(o: number, c: number): number {
  const lo = Math.max(-MAX_DRIFT, EDGE - c);
  const hi = Math.min(MAX_DRIFT, SIZE - EDGE - c);
  if (o < lo) return (lo - o) * 30;
  if (o > hi) return (hi - o) * 30;
  return 0;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Screen y where it meets the board. */
  landY: number;
  r: number;
}

/** A splash droplet: a hop over the board, with z its height above it. */
interface Splash {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  amount: number;
}

interface Floater {
  id: PieceId;
  body: SVGGElement;
  /** Center of its square, in board units. */
  cx: number;
  cy: number;
  base: number;
  king: boolean;
  floating: boolean;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  phase: number;
}

/**
 * 1. The music stops. 2. A yellow stream pours down from the top of the
 * screen onto the board, wandering a little, splashing. 3. The puddle
 * spreads from where it lands until the board is covered; ripples run from
 * every drop, pieces float up and drift where the flow takes them, and
 * White's king sinks. 4. (When this ends) the result modal opens.
 * Each step starts with its narration line.
 */
export function finale(stage: Stage, _p: CutsceneParamsMap['finale']): gsap.core.Timeline {
  const tl = gsap.timeline();
  const board = stage.board;
  stage.effects.stopAll();
  const [, streamAt = 4, floodAt = 9, modalAt = 15] = stage.clipStarts;
  const pourEnd = floodAt + 2.5;
  const end = Math.max(pourEnd + 2, modalAt);

  const puddle = new Puddle(board.liquidLayer, SIZE);
  const canvas = document.createElement('canvas');
  canvas.className = 'stream-canvas';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;

  // Enough water to cover the board at its final depth, poured evenly.
  const firstLanding = streamAt + 0.35;
  const perDrop = 1.05 / (DROPS_PER_SECOND * Math.max(1, pourEnd - firstLanding));

  const floaters: Floater[] = stage.nextView.pieces.flatMap((p, i) => {
    const body = board.pieceBody(p.id);
    if (!body) return [];
    const c = center(stage, p.square);
    return [
      {
        id: p.id,
        body,
        cx: c.cx,
        cy: c.cy,
        base: p.inverted ? 180 : 0,
        king: p.type === 'k' && p.color === 'w',
        floating: false,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        phase: i * 1.7,
      },
    ];
  });

  const drops: Drop[] = [];
  const splashes: Splash[] = [];
  let pouring = false;
  let pourTime = 0;
  let emitDebt = 0;
  let stopped = false;

  /** The board's place on the screen: CSS pixels → board units. */
  const toBoard = (x: number, y: number): { x: number; y: number; on: boolean } => {
    const { rect, unitsPerPx } = board.screenMetrics();
    const bx = (x - rect.left) * unitsPerPx;
    const by = (y - rect.top) * unitsPerPx;
    return { x: bx, y: by, on: bx >= 0 && by >= 0 && bx < SIZE && by < SIZE };
  };

  /** Where the stream aims: around the middle of the board, wandering like a hose. */
  const aim = (t: number): { x: number; y: number } => {
    const { rect } = board.screenMetrics();
    const w = rect.width;
    return {
      x: rect.left + w / 2 + w * (0.07 * Math.sin(t * 1.3) + 0.03 * Math.sin(t * 3.7 + 1)),
      y: rect.top + w / 2 + w * (0.06 * Math.sin(t * 0.9 + 2) + 0.025 * Math.sin(t * 2.9)),
    };
  };

  const emit = (dt: number): void => {
    emitDebt += dt * DROPS_PER_SECOND;
    while (emitDebt >= 1) {
      emitDebt -= 1;
      const target = aim(pourTime);
      drops.push({
        x: target.x + (Math.random() - 0.5) * 3,
        y: -20,
        vx: (Math.random() - 0.5) * 12,
        vy: DROP_SPEED + Math.random() * 40,
        landY: target.y + (Math.random() - 0.5) * 8,
        r: 5 + Math.random() * 2.5,
      });
    }
  };

  const land = (x: number, y: number, amount: number, strength: number): void => {
    const p = toBoard(x, y);
    if (!p.on) return; // spilled off the board
    puddle.pour(p.x, p.y, amount);
    puddle.disturb(p.x, p.y, strength);
  };

  const stepDrops = (dt: number): void => {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]!;
      d.vy += GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y < d.landY) continue;
      drops.splice(i, 1);
      land(d.x, d.landY, perDrop * (1 - SPLASH_SHARE), 0.35);
      const count = Math.random() < 0.7 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 60 + Math.random() * 190;
        splashes.push({
          x: d.x,
          y: d.landY,
          z: 0,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.6,
          vz: 150 + Math.random() * 260,
          r: 1.8 + Math.random() * 2.2,
          amount: (perDrop * SPLASH_SHARE) / count,
        });
      }
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i]!;
      s.vz -= SPLASH_GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.z > 0) continue;
      splashes.splice(i, 1);
      land(s.x, s.y, s.amount, 0.12);
    }
  };

  const stepFloaters = (dt: number, time: number): void => {
    for (const f of floaters) {
      const x = f.cx + f.ox;
      const y = f.cy + f.oy;
      if (!f.floating) {
        if (puddle.depthAt(x, y) < FLOAT_DEPTH) continue;
        f.floating = true;
        if (f.king) {
          // Too heavy with self-importance: it goes under.
          gsap.to(f.body, { y: 34, opacity: 0.3, rotation: f.base + 18, transformOrigin: '50% 50%', duration: 4, ease: 'sine.in' });
        }
      }
      if (f.king) continue;
      // Dragged along by the flow, slowed by the water; where the current
      // leaves a piece, it stays. Soft limits keep it near its square and
      // on the board.
      const flow = puddle.flowAt(x, y);
      f.vx += ((flow.u - f.vx) * 2.2 + soft(f.ox, f.cx)) * dt;
      f.vy += ((flow.v - f.vy) * 2.2 + soft(f.oy, f.cy)) * dt;
      f.vx *= 1 - 0.8 * dt;
      f.vy *= 1 - 0.8 * dt;
      f.ox = Math.max(-MAX_DRIFT - 6, Math.min(MAX_DRIFT + 6, f.ox + f.vx * dt));
      f.oy = Math.max(-MAX_DRIFT - 6, Math.min(MAX_DRIFT + 6, f.oy + f.vy * dt));
      // Bob with the waves under it and tilt with the slope of the surface.
      const lift = puddle.surfaceAt(x, y) * 9;
      const slope = puddle.slopeAt(x, y);
      const tilt = Math.max(-12, Math.min(12, (slope.x - slope.y) * 30)) + 3 * Math.sin(time * 1.1 + f.phase);
      gsap.set(f.body, {
        x: f.ox,
        y: f.oy - 4 + lift + 1.5 * Math.sin(time * 1.7 + f.phase),
        rotation: f.base + tilt,
        transformOrigin: '50% 50%',
      });
    }
  };

  const draw = (): void => {
    puddle.render();
    if (!ctx) return;
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.lineCap = 'round';
    // Each drop as a streak along its motion: together they read as one stream.
    for (const pass of [
      { color: '#d9b52c', scale: 1, dx: 0 },
      { color: '#f7e27a', scale: 0.45, dx: -1.5 },
    ]) {
      ctx.strokeStyle = pass.color;
      for (const d of drops) {
        ctx.lineWidth = d.r * 2 * pass.scale;
        ctx.beginPath();
        ctx.moveTo(d.x + pass.dx, Math.min(d.y, d.landY));
        ctx.lineTo(d.x - d.vx * 0.03 + pass.dx, Math.min(d.y, d.landY) - d.vy * 0.03);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#efcf45';
    for (const s of splashes) {
      ctx.beginPath();
      ctx.arc(s.x, s.y - s.z, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  let last = performance.now();
  let time = 0;
  const tick = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (pouring) {
      pourTime += dt;
      emit(dt);
    }
    stepDrops(dt);
    puddle.update(dt);
    stepFloaters(dt, time);
    draw();
  };
  gsap.ticker.add(tick);

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    gsap.ticker.remove(tick);
    canvas.remove();
  };

  tl.call(
    () => {
      pouring = true;
      playSfx('stream');
    },
    [],
    streamAt,
  );
  tl.call(() => (pouring = false), [], pourEnd);

  // Hand over to the board's lasting flood: the even sheet and the gently
  // bobbing pieces, faded in over the settled puddle.
  tl.call(
    () => {
      stop();
      board.flood(false);
      const water = board.liquidLayer.querySelector('.flood-water');
      if (water) gsap.from(water, { opacity: 0, duration: 0.6, clearProps: 'opacity' });
      gsap.to(puddle.el, { opacity: 0, duration: 0.6, delay: 0.3, onComplete: () => puddle.destroy() });
    },
    [],
    end - 0.6,
  );
  tl.to({}, { duration: 0.6 }, end - 0.6);
  stage.afterVisual(() => {
    stop();
    // If the timeline was skipped to its end, don't leave the puddle behind.
    if (!board.liquidLayer.querySelector('.flood-water')) board.flood(false);
    window.setTimeout(() => puddle.destroy(), 1000);
  });
  return tl;
}
