import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyEvent, IMPLEMENTED_EVENTS, validInputs } from '../../src/engine/events';
import { stateFromSetup } from '../../src/engine/setup';
import { CLIP_IDS, CLIPS, fallbackDurationMs, sequenceFallbackMs } from '../../src/shared/clips';

describe('clip manifest', () => {
  it('has the 53 narration clips, each with a recording file', () => {
    expect(CLIP_IDS).toHaveLength(53);
    expect(new Set(CLIP_IDS).size).toBe(53);
    for (const id of CLIP_IDS) {
      expect(CLIPS[id].length).toBeGreaterThan(0);
      expect(existsSync(`public/audio/narration/${id}.mp3`), `${id}.mp3`).toBe(true);
    }
  });

  it('times a missing recording at 3 s or 60 ms per character', () => {
    expect(fallbackDurationMs('air_1')).toBe(3000);
    expect(fallbackDurationMs('start')).toBe(60 * CLIPS.start.length);
    expect(sequenceFallbackMs(['air_1', 'air_3'])).toBe(3000 + 1500 + 3000);
  });

  it('every event refers only to existing clips', () => {
    // A position where every implemented event is available.
    const s = stateFromSetup('r1b1kb1r/p5pp/8/3p4/1P1P4/1pN5/P6P/4K2R b - - 0 12', { originalQueenCaptured: true });
    for (const id of IMPLEMENTED_EVENTS) {
      const [input] = validInputs(s, id);
      expect(input, id).toBeDefined();
      const out = applyEvent(s, id, input!, 0)!;
      expect(out.clips.length).toBeGreaterThan(0);
      for (const c of out.clips) expect(CLIP_IDS).toContain(c);
      expect(out.cutscene('w').clips).toEqual(out.clips);
    }
  });
});
