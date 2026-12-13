import { gsap } from 'gsap';

/** The board edge (in board x) nearest to a point: where pieces walk off and on. */
export function nearestEdge(x: number): number {
  return x < 400 ? -130 : 930;
}

/** Little hops on the body while the piece element travels: tiptoeing or galloping. */
export function hop(tl: gsap.core.Timeline, body: Element, at: number, seconds: number, height = 8, step = 0.18): void {
  const hops = Math.max(1, Math.round(seconds / (step * 2)));
  tl.to(body, { y: -height, duration: step, repeat: hops * 2 - 1, yoyo: true, ease: 'sine.inOut' }, at);
}
