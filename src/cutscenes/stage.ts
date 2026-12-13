import type { Board } from '../ui/board';

/** What a cutscene script may touch: the board it plays on. */
export interface Stage {
  board: Board;
}

/** Center of a square in board coordinates. */
export function center(stage: Stage, sq: Parameters<Board['squareXY']>[0]): { x: number; y: number; cx: number; cy: number } {
  const { x, y } = stage.board.squareXY(sq);
  return { x, y, cx: x + 50, cy: y + 50 };
}
