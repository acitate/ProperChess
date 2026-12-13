import { gsap } from 'gsap';
import { playSfx } from '../../audio/clips';
import type { CutsceneParamsMap } from '../../shared/events';
import type { Stage } from '../stage';

/**
 * 1. The music stops. 2. A yellow stream comes down from the top of the
 * screen onto the center of the board. 3. The board fills, pieces float,
 * White's king sinks. 4. (When this ends) the result modal opens.
 * Each step starts with its narration line.
 */
export function finale(stage: Stage, _p: CutsceneParamsMap['finale']): gsap.core.Timeline {
  const tl = gsap.timeline();
  stage.effects.stopAll();
  const [, streamAt = 4, floodAt = 9, modalAt = 15] = stage.clipStarts;

  const stream = document.createElement('div');
  stream.className = 'stream';
  document.body.appendChild(stream);
  const place = (): { x: number; y: number } => {
    const r = stage.board.el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  tl.call(
    () => {
      const c = place();
      stream.style.left = `${c.x - 8}px`;
      playSfx('stream');
    },
    [],
    streamAt,
  );
  tl.to(stream, { height: () => place().y, duration: 0.8, ease: 'power1.in' }, streamAt);
  // A little wobble while it pours.
  tl.to(stream, { x: 6, duration: 0.3, repeat: Math.max(1, Math.round(((floodAt - streamAt) / 0.3) | 0)), yoyo: true, ease: 'sine.inOut' }, streamAt + 0.8);
  tl.call(() => stage.board.flood(true), [], floodAt);
  tl.to(stream, { height: 0, top: () => place().y, duration: 0.8, ease: 'power1.in' }, floodAt + 2.5);
  tl.to({}, { duration: Math.max(0.5, modalAt - floodAt - 3.3) }, floodAt + 3.3);
  stage.afterVisual(() => stream.remove());
  return tl;
}
