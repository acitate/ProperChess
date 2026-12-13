import { gsap } from 'gsap';
import type { CutsceneParamsMap } from '../../shared/events';
import { htmlEl } from '../../ui/dom';
import type { Stage } from '../stage';

/** Victim only: the whole page flickers twice, then goes dark. */
export function lightsOut(stage: Stage, p: CutsceneParamsMap['lightsOut']): gsap.core.Timeline {
  const tl = gsap.timeline();
  if (!p.dark) return tl;
  const shade = htmlEl('div', 'blackout', document.body);
  gsap.set(shade, { opacity: 0 });
  tl.to(shade, { opacity: 0.92, duration: 0.06 }, 0.3)
    .to(shade, { opacity: 0, duration: 0.06 }, 0.45)
    .to(shade, { opacity: 0.92, duration: 0.06 }, 0.75)
    .to(shade, { opacity: 0.1, duration: 0.08 }, 0.85)
    .to(shade, { opacity: 0.95, duration: 0.15 }, 1.2)
    .to({}, { duration: 0.8 });
  // Lift the shade once the board itself is dark.
  stage.afterVisual(() => gsap.to(shade, { opacity: 0, duration: 0.8, onComplete: () => shade.remove() }));
  return tl;
}
