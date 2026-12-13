/**
 * Looping background music: public/audio/music/<tune>.wav. "Silent Night"
 * plays during the Christmas Truce and "The Internationale" during the Pawn
 * Strike. Both are public-domain compositions; the files are music-box
 * renderings made by scripts/render-music.mjs and can be replaced by any
 * recording with the same name. A file that fails to load plays as silence.
 */

export type Tune = 'carol' | 'internationale';

const TUNES: readonly Tune[] = ['carol', 'internationale'];
const BASE = import.meta.env.BASE_URL;
const VOLUME = 0.5;

let ctx: AudioContext | null = null;
const buffers = new Map<Tune, Promise<AudioBuffer | null>>();
/** The tune that should be playing now, whether or not its file has loaded. */
let wanted: Tune | null = null;
let current: { tune: Tune; source: AudioBufferSourceNode; gain: GainNode } | null = null;

function context(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  return ctx;
}

function load(tune: Tune): Promise<AudioBuffer | null> {
  let p = buffers.get(tune);
  if (!p) {
    const ac = context();
    p = !ac
      ? Promise.resolve(null)
      : fetch(`${BASE}audio/music/${tune}.wav`)
          .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.statusText))))
          .then((data) => ac.decodeAudioData(data))
          .catch((err: unknown) => {
            console.warn(`Music ${tune} unavailable`, err);
            return null;
          });
    buffers.set(tune, p);
  }
  return p;
}

/** Call on the player's first interaction: browsers start audio suspended. Starts loading the music. */
export function resumeMusic(): void {
  void context()?.resume();
  for (const tune of TUNES) void load(tune);
}

/** Loop a tune until stopMusic() or another tune. Playing the same tune again does nothing. */
export function playMusic(tune: Tune): void {
  if (wanted === tune) return;
  stopMusic();
  wanted = tune;
  void load(tune).then((buffer) => {
    const ac = context();
    if (!buffer || !ac || wanted !== tune || current) return;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, ac.currentTime);
    gain.gain.linearRampToValueAtTime(VOLUME, ac.currentTime + 0.5);
    gain.connect(ac.destination);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    current = { tune, source, gain };
  });
}

export function stopMusic(): void {
  wanted = null;
  if (!current) return;
  const { source, gain } = current;
  current = null;
  const ac = context();
  if (!ac) return;
  // Fade out instead of cutting off a note mid-ring.
  gain.gain.setTargetAtTime(0, ac.currentTime, 0.3);
  source.stop(ac.currentTime + 2);
}
