import type { Square } from '../shared/types';
import type { PlayerView, ViewPiece } from '../shared/view';
import type { Board } from '../ui/board';
import type { Effects } from '../ui/effects';

/** What a cutscene script may touch. */
export interface Stage {
  board: Board;
  effects: Effects;
  /** The view shown when the animation ends: how pieces will look afterwards. */
  nextView: PlayerView;
  /** When each narration clip of the cutscene starts, in seconds from its beginning. */
  clipStarts: number[];
  /** Run `fn` once the new position is shown (after the animation). */
  afterVisual(fn: () => void): void;
}

/** A piece as it will look after the cutscene, if the viewer will see it. */
export function after(stage: Stage, id: string): ViewPiece | undefined {
  return stage.nextView.pieces.find((p) => p.id === id);
}

/** Corner and center of a square in board coordinates. */
export function center(stage: Stage, sq: Square): { x: number; y: number; cx: number; cy: number } {
  const { x, y } = stage.board.squareXY(sq);
  return { x, y, cx: x + 50, cy: y + 50 };
}
