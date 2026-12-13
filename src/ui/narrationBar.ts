import { clipDurationMs, playClip, stopClip } from '../audio/clips';
import { CLIP_GAP_MS, CLIPS } from '../shared/clips';
import type { ClipId } from '../shared/clips';
import { htmlEl } from './dom';

/**
 * The subtitle bar under the board. It plays a sequence of clips: each
 * starts 1.5 s after the previous one ends. A new sequence cuts off the
 * one still playing.
 */
export class NarrationBar {
  readonly el: HTMLDivElement;
  private readonly text: HTMLDivElement;
  private run = 0;
  private current: ClipId | null = null;

  /** @param withAudio false for a second screen in the same page (local mode). */
  constructor(private readonly withAudio = true) {
    this.el = htmlEl('div', 'narration');
    this.text = htmlEl('div', 'narration-text', this.el);
  }

  /** Play clips in order. Resolves when the last one ends, or at once if cut off. */
  async say(clips: readonly ClipId[]): Promise<void> {
    const run = ++this.run;
    this.stopCurrent();
    for (let i = 0; i < clips.length; i++) {
      if (i > 0) {
        await sleep(CLIP_GAP_MS);
        if (run !== this.run) return;
      }
      const id = clips[i]!;
      this.current = id;
      this.show(CLIPS[id]);
      if (this.withAudio) playClip(id);
      await sleep(clipDurationMs(id));
      if (run !== this.run) return;
      this.current = null;
      this.hide();
    }
  }

  stop(): void {
    this.run++;
    this.stopCurrent();
    this.hide();
  }

  private stopCurrent(): void {
    if (this.current && this.withAudio) stopClip(this.current);
    this.current = null;
  }

  private show(text: string): void {
    this.text.textContent = text;
    this.el.classList.add('visible');
  }

  private hide(): void {
    this.el.classList.remove('visible');
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
