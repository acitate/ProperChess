import { PROTOCOL_VERSION } from '../shared/protocol';
import { HOST_SAVE_KEY } from '../shared/storageKeys';
import type { Color } from '../shared/types';
import type { PlayerInfo } from '../shared/view';
import type { GameState } from './state';

/** Everything the host needs to pick a game up again after reloading its tab. */
export interface SavedHostGame {
  v: number;
  peerId: string;
  players: Record<Color, PlayerInfo>;
  state: GameState;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function saveHostGame(store: Store, game: Omit<SavedHostGame, 'v'>): void {
  try {
    store.setItem(HOST_SAVE_KEY, JSON.stringify({ v: PROTOCOL_VERSION, ...game }));
  } catch {
    // Storage full or disabled: the game goes on, it just can't survive a reload.
  }
}

/** The saved game, or null if there is none or it came from another version. */
export function loadHostGame(store: Store): SavedHostGame | null {
  let raw: string | null;
  try {
    raw = store.getItem(HOST_SAVE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<SavedHostGame>;
    if (
      saved.v !== PROTOCOL_VERSION ||
      typeof saved.peerId !== 'string' ||
      !saved.players ||
      !saved.state ||
      typeof saved.state.pieces !== 'object' ||
      saved.state.pieces === null
    ) {
      return null;
    }
    return saved as SavedHostGame;
  } catch {
    return null;
  }
}

export function clearHostGame(store: Store): void {
  try {
    store.removeItem(HOST_SAVE_KEY);
  } catch {
    // Nothing to clear.
  }
}
