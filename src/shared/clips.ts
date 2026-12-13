/**
 * Every narration clip: id → subtitle text. Each id has a recording at
 * public/audio/narration/<id>.mp3; when it is missing or empty the subtitle
 * is shown alone for fallbackDurationMs().
 */
export const CLIPS = {
  // Normal moves
  start:
    "e4. The king\u2019s pawn steps forward, as it has done for centuries, and as it will continue to do long after all of us are gone.",
  start_alt: 'An unusual first move. The opening is sharpening early.',
  first_capture: 'First blood. The piece is removed from the board. Its family has been notified.',
  first_check:
    'Check. The king is now in some degree of danger. He appears unbothered, which is concerning in itself.',
  castle: 'The king retreats to the corner, where kings have always felt safest.',
  queen_lost: 'The queen has fallen. A difficult moment for the whole family.',
  mate_troller: 'Checkmate. A clean, traditional finish. Nothing unusual happened here.',
  mate_victim: 'Checkmate. Well played. Genuinely.',

  // Rook Inversion
  rook_1: 'Black has inverted the rook. A classical maneuver, rarely seen at club level.',
  rook_2: 'The rook is still a rook. It simply wishes to be seen differently now.',
  rook_3: 'The opponent appears confused. This is the intended effect.',

  // Spy Soldier
  spy_1:
    'A new recruit has joined White’s army. He has a mustache. He has glasses. He has absolutely no paperwork.',
  spy_2: 'White’s soldiers have chosen not to ask questions.',
  spy_reveal:
    'The recruit has removed his mustache. It was never real. Neither was his loyalty.',

  // Bishop Schism
  schism_1:
    'A doctrinal disagreement has broken out among Black’s clergy. Neither side is willing to compromise.',
  schism_2:
    'One bishop has left to found his own church. Black is now a bishop down, but spiritually, Black has never been richer.',

  // Wololo
  wololo_chant: 'Wololo... wololooo...',
  wololo_1: 'Black’s bishop has begun preaching. The pawn is listening.',
  wololo_2:
    'The pawn has converted. He says he feels at peace. White has lost a soldier, and gained only grief.',

  // Christmas Truce
  truce_1:
    'It is Christmas on the board. The soldiers have laid down their weapons. Someone has brought a ball.',
  truce_2: 'For a brief moment, there is peace.',
  truce_blocked: 'It’s Christmas, White. Have some decency.',
  truce_betrayal:
    'Black has broken the truce. Black was, in fact, waiting for this the entire time. Merry Christmas.',
  truce_end: 'The truce is over. The ball has been confiscated.',

  // Megachessatron and the Golf Swing
  mech_1: 'Black’s soldiers have stopped fighting. They are... assembling.',
  mech_2: 'Ladies and gentlemen. The MEGACHESSATRON.',
  mech_3:
    'A rare sight. The last one was seen in a club tournament in 1974. Nobody from that tournament will talk about it.',
  mech_queen_hint:
    'White’s queen is watching the Megachessatron closely. She has a golf club. Nobody knows why she has a golf club.',
  golf_1: 'A beautiful swing. Textbook form. Excellent follow-through.',
  golf_2: 'The Megachessatron has left the board, and possibly the country.',

  // Cardboard King
  cardboard_1:
    'Black has deployed the second king. A well-known defensive setup. White may wish to think carefully about which one is real.',
  cardboard_hit:
    'It was cardboard. It was always cardboard. White has spent an entire move attacking a cutout.',

  // Horse Runs Away
  horse_1: 'Black has released a mouse. White’s horse has seen the mouse.',
  horse_2: 'White’s knight is now just a man. A man with a sword, and nowhere to be.',

  // Pawn Strike
  strike_1:
    'Black has been distributing literature among White’s working class. White’s pawns have read it.',
  strike_2:
    'They have formed a union. They are demanding fair wages, the abolition of the monarchy, and an explanation for why they can only move forward.',
  strike_3: 'Production on White’s side of the board has stopped.',
  strike_click: 'The pawn refuses. Solidarity, comrade.',
  strike_end:
    'The strike is over. Management has offered the pawns a pizza party. The revolution has been postponed indefinitely.',

  // Lights Out
  lights_1:
    'There has been a power outage on White’s side of the board. Black’s side is unaffected. Black’s side always pays its bills.',
  lights_2: 'White will have to play this move by candlelight, like our ancestors did.',
  lights_back: 'Power has been restored. White may now see what he has done.',

  // Air Strike
  air_1: 'Black has called in air support.',
  air_2: 'A bold choice this early. The old masters would approve.',
  air_3: 'The square will be remembered.',

  // Queen Insurance
  insurance_1:
    'It appears Black had insurance on the queen. Premium coverage. Full replacement value.',
  insurance_2: 'White is advised to read the fine print next time.',

  // HR Promotion
  hr_1:
    'HR has decided to promote this pawn because of outstanding service, a positive attitude, and an excellent quarterly review.',
  hr_2: 'The pawn’s dedication was noticed early. The pawn also knew people.',

  // Finale
  finale_1: 'Black has one final move. Black is standing up.',
  finale_2: 'Oh! The opponent is pissing all over the board!',
  finale_3:
    'A devastating finish. White’s position is no longer playable. White’s position is no longer dry.',
  finale_4: 'Black wins. A brilliant game. One for the books.',
} as const;

export type ClipId = keyof typeof CLIPS;

export const CLIP_IDS = Object.keys(CLIPS) as ClipId[];

export function isClipId(x: unknown): x is ClipId {
  return typeof x === 'string' && Object.hasOwn(CLIPS, x);
}

/** Gap between the end of one clip and the start of the next. */
export const CLIP_GAP_MS = 1500;

/** How long a clip's subtitle stays up when its recording is missing. */
export function fallbackDurationMs(id: ClipId): number {
  return Math.max(3000, 60 * CLIPS[id].length);
}

/** Length of a clip sequence using fallback durations, gaps included. */
export function sequenceFallbackMs(ids: readonly ClipId[]): number {
  if (ids.length === 0) return 0;
  return ids.reduce((sum, id) => sum + fallbackDurationMs(id), 0) + CLIP_GAP_MS * (ids.length - 1);
}
