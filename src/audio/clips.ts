import { CLIP_IDS, fallbackDurationMs } from '../shared/clips';
import type { ClipId } from '../shared/clips';
import { resumeMusic } from './music';

/**
 * Narration and sound-effect playback. A clip whose file is missing, empty
 * or not loaded yet plays silently for its fallback duration, so subtitles
 * and cutscene timing work before any recording exists.
 */

const BASE = import.meta.env.BASE_URL;

export type SfxName = 'siren' | 'whistle' | 'explosion' | 'engine' | 'stamp' | 'clank' | 'fore' | 'stream';

interface Sound {
  el: HTMLAudioElement;
  /** null while loading, then whether the file is playable. */
  ok: boolean | null;
}

const narration = new Map<ClipId, Sound>();
const sfx = new Map<SfxName, Sound>();
let unlocked = false;

function load(url: string): Sound {
  const el = new Audio();
  const sound: Sound = { el, ok: null };
  el.preload = 'auto';
  el.addEventListener('loadedmetadata', () => {
    sound.ok = Number.isFinite(el.duration) && el.duration > 0;
  });
  el.addEventListener('error', () => {
    sound.ok = false;
  });
  el.src = url;
  return sound;
}

function clip(id: ClipId): Sound {
  let s = narration.get(id);
  if (!s) {
    s = load(`${BASE}audio/narration/${id}.mp3`);
    narration.set(id, s);
  }
  return s;
}

/**
 * Call from a click or key press: browsers allow sound only after the
 * player has interacted with the page. Starts loading every clip.
 */
export function unlockAudio(): void {
  if (unlocked) return;
  unlocked = true;
  resumeMusic();
  for (const id of CLIP_IDS) clip(id);
}

/** How long the clip lasts: its recording's length, or the subtitle fallback. */
export function clipDurationMs(id: ClipId): number {
  const s = clip(id);
  return s.ok ? s.el.duration * 1000 : fallbackDurationMs(id);
}

export function playClip(id: ClipId): void {
  const s = clip(id);
  if (!s.ok) return;
  s.el.currentTime = 0;
  s.el.play().catch(() => {
    // Not allowed yet (no interaction) or interrupted: the subtitle still shows.
  });
}

export function stopClip(id: ClipId): void {
  const s = narration.get(id);
  if (s?.ok) s.el.pause();
}

export function playSfx(name: SfxName): void {
  let s = sfx.get(name);
  if (!s) {
    s = load(`${BASE}audio/sfx/${name}.mp3`);
    sfx.set(name, s);
  }
  if (s.ok === false) return;
  const el = s.el;
  el.currentTime = 0;
  el.play().catch(() => {});
}
