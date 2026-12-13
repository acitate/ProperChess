import { gsap } from 'gsap';
import { clipDurationMs } from '../audio/clips';
import { CLIP_GAP_MS } from '../shared/clips';
import type { CutsceneDescriptor, CutsceneEventId, CutsceneParamsMap } from '../shared/events';
import type { NarrationBar } from '../ui/narrationBar';
import { airStrike } from './scripts/airStrike';
import { bishopSchism } from './scripts/bishopSchism';
import { cardboardHit } from './scripts/cardboardHit';
import { cardboardKing } from './scripts/cardboardKing';
import { horseRunsAway } from './scripts/horseRunsAway';
import { spyReveal } from './scripts/spyReveal';
import { spySoldier } from './scripts/spySoldier';
import { wololo } from './scripts/wololo';
import { christmasTruce } from './scripts/christmasTruce';
import { finale } from './scripts/finale';
import { golfSwing } from './scripts/golfSwing';
import { megachessatron } from './scripts/megachessatron';
import { lightsOut } from './scripts/lightsOut';
import { pawnStrike } from './scripts/pawnStrike';
import { hrPromotion } from './scripts/hrPromotion';
import { queenInsurance } from './scripts/queenInsurance';
import { rookInversion } from './scripts/rookInversion';
import type { Stage } from './stage';

type Script<K extends CutsceneEventId> = (stage: Stage, params: CutsceneParamsMap[K]) => gsap.core.Timeline;

/** Animation per event. An event without one still plays its narration. */
const SCRIPTS: { [K in CutsceneEventId]?: Script<K> } = {
  rookInversion,
  spySoldier,
  spyReveal,
  bishopSchism,
  wololo,
  cardboardKing,
  cardboardHit,
  horseRunsAway,
  christmasTruce,
  megachessatron,
  golfSwing,
  finale,
  pawnStrike,
  lightsOut,
  airStrike,
  queenInsurance,
  hrPromotion,
};

/**
 * Play one event: its animation on the board, and its narration starting
 * with it. `onVisualEnd` runs when the animation is over (the new position
 * is shown then); the promise resolves when the narration is over too.
 */
export async function playCutscene(
  desc: CutsceneDescriptor,
  base: Omit<Stage, 'afterVisual' | 'clipStarts'>,
  narration: NarrationBar,
  onVisualEnd: () => void,
): Promise<void> {
  const cleanups: (() => void)[] = [];
  const clipStarts: number[] = [];
  let t = 0;
  for (const id of desc.clips) {
    clipStarts.push(t);
    t += clipDurationMs(id) / 1000 + CLIP_GAP_MS / 1000;
  }
  const stage: Stage = { ...base, clipStarts, afterVisual: (fn) => cleanups.push(fn) };
  const narrated = narration.say(desc.clips);
  let tl: gsap.core.Timeline;
  try {
    const script = SCRIPTS[desc.eventId] as Script<CutsceneEventId> | undefined;
    tl = script ? script(stage, desc.params) : gsap.timeline();
  } catch (err) {
    console.error('Cutscene failed', desc.eventId, err);
    tl = gsap.timeline();
  }
  await finished(tl);
  onVisualEnd();
  for (const fn of cleanups) fn();
  // Leave the effects up a moment so new pieces can fade in beneath them.
  const leftovers = [...stage.board.fx.children];
  setTimeout(() => leftovers.forEach((el) => el.remove()), 300);
  await narrated;
}

/**
 * Resolves when the timeline completes. Hidden tabs pause animation frames,
 * so a timer finishes the timeline if the frames don't.
 */
function finished(tl: gsap.core.Timeline): Promise<void> {
  return new Promise((resolve) => {
    if (tl.duration() === 0) return resolve();
    let done = false;
    const end = (): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      tl.progress(1);
      end();
    }, tl.duration() * 1000 + 1000);
    tl.eventCallback('onComplete', end);
  });
}
