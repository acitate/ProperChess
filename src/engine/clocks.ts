import type { ClockState, Color } from '../shared/types';

export const DEFAULT_CLOCK_MS = 10 * 60 * 1000;

export function createClocks(ms: number = DEFAULT_CLOCK_MS): ClockState {
  return { remaining: { w: ms, b: ms }, running: null, since: 0 };
}

/** Charge the running side for the time elapsed since the last update. Clocks stop at 0. */
export function tick(c: ClockState, now: number): ClockState {
  if (c.running === null) return { ...c, remaining: { ...c.remaining }, since: now };
  const elapsed = Math.max(0, now - c.since);
  const remaining = { ...c.remaining };
  remaining[c.running] = Math.max(0, remaining[c.running] - elapsed);
  return { remaining, running: c.running, since: now };
}

/** Stop the current clock and start `side`'s (or stop all with null). */
export function switchTo(c: ClockState, side: Color | null, now: number): ClockState {
  return { ...tick(c, now), running: side };
}

/** Time left for `side` at `now`, without changing the state. */
export function remainingAt(c: ClockState, side: Color, now: number): number {
  if (c.running !== side) return c.remaining[side];
  return Math.max(0, c.remaining[side] - Math.max(0, now - c.since));
}
