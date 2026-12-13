/**
 * Music-box versions of two public-domain tunes, synthesized with the Web
 * Audio API (no recordings): "Silent Night" (Gruber, 1818) for the Christmas
 * Truce and "The Internationale" (Degeyter, 1888) for the Pawn Strike.
 */

export type Tune = 'carol' | 'internationale';

/** [note, beats]; null is a rest. */
type Note = [string | null, number];

const SILENT_NIGHT: Note[] = [
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['B4', 3],
  ['C5', 2], ['C5', 1], ['G4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
  ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1],
  ['C5', 3], ['E5', 3],
  ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1],
  ['C4', 6],
];

const INTERNATIONALE: Note[] = [
  ['G4', 1],
  ['C5', 1.5], ['B4', 0.5], ['D5', 1], ['C5', 1],
  ['G4', 1], ['E4', 1], ['A4', 2],
  ['F4', 2], [null, 1], ['A4', 1],
  ['D5', 1.5], ['C5', 0.5], ['B4', 1], ['A4', 1],
  ['G4', 1], ['F4', 1], ['E4', 2],
  [null, 1], ['G4', 1],
  ['C5', 1.5], ['B4', 0.5], ['D5', 1], ['C5', 1],
  ['G4', 1], ['E4', 1], ['A4', 2],
  ['F4', 1.5], ['A4', 0.5], ['D5', 1], ['C5', 1],
  ['B4', 1], ['D5', 1], ['F5', 1], ['E5', 1],
  ['C5', 3], [null, 1],
];

const TUNES: Record<Tune, { notes: Note[]; bpm: number }> = {
  carol: { notes: SILENT_NIGHT, bpm: 100 },
  internationale: { notes: INTERNATIONALE, bpm: 112 },
};

const SEMITONES: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

function frequency(note: string): number {
  const m = /^([A-G])(#|b)?(\d)$/.exec(note);
  if (!m) throw new Error(`Bad note ${note}`);
  const semis = SEMITONES[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
}

let ctx: AudioContext | null = null;
let current: { tune: Tune; timer: number; master: GainNode } | null = null;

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

/** Call on the player's first interaction: browsers start audio suspended. */
export function resumeMusic(): void {
  void context()?.resume();
}

/** One music-box note: a sine with a quiet octave partial and a quick decay. */
function pling(ac: AudioContext, out: AudioNode, freq: number, at: number): void {
  for (const [mult, level] of [[1, 0.22], [2, 0.06], [3, 0.025]] as const) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.4 / mult);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + 1.5);
  }
}

/** Loop a tune until stopMusic() or another tune. Playing the same tune again does nothing. */
export function playMusic(tune: Tune): void {
  if (current?.tune === tune) return;
  stopMusic();
  const ac = context();
  if (!ac) return;
  const { notes, bpm } = TUNES[tune];
  const beat = 60 / bpm;
  const master = ac.createGain();
  master.gain.value = 0.7;
  master.connect(ac.destination);

  let index = 0;
  let next = ac.currentTime + 0.1;
  // Schedule well ahead: background tabs run timers only about once a second.
  const schedule = (): void => {
    while (next < ac.currentTime + 1.5) {
      const [name, beats] = notes[index]!;
      if (name) pling(ac, master, frequency(name), next);
      next += beats * beat;
      index = (index + 1) % notes.length;
      if (index === 0) next += beat; // a breath before the tune repeats
    }
  };
  schedule();
  current = { tune, timer: window.setInterval(schedule, 250), master };
}

export function stopMusic(): void {
  if (!current) return;
  window.clearInterval(current.timer);
  const { master } = current;
  current = null;
  const ac = context();
  if (!ac) return;
  // Fade out instead of cutting off notes mid-ring.
  master.gain.setTargetAtTime(0, ac.currentTime, 0.3);
  setTimeout(() => master.disconnect(), 2000);
}
