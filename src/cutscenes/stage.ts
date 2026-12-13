import type { Square } from '../shared/types';
import type { Board } from '../ui/board';
import type { Effects } from '../ui/effects';

/** What a cutscene script may touch. */
export interface Stage {
  board: Board;
  effects: Effects;
  /** Run `fn` once the new position is shown (after the animation). */
  afterVisual(fn: () => void): void;
}

/** Corner and center of a square in board coordinates. */
export function center(stage: Stage, sq: Square): { x: number; y: number; cx: number; cy: number } {
  const { x, y } = stage.board.squareXY(sq);
  return { x, y, cx: x + 50, cy: y + 50 };
}
