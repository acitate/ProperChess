import { clearHostGame, loadHostGame, saveHostGame } from '../engine/persistence';
import { createInitialState } from '../engine/state';
import { HOST_COLOR, HostSession } from '../net/host';
import { newHostPeerId } from '../net/ids';
import { HostPeer, peerOptions } from '../net/peerTransport';
import type { HostPeerStatus } from '../net/peerTransport';
import { GameScreen } from './gameScreen';
import { invitePanel } from './lobby';
import { TrollerPanel } from './trollerPanel';

/**
 * The host's browser (Black). Loaded with a dynamic import, so the rules
 * engine is a separate chunk the guest never downloads.
 */

/** @param finaleThreshold for a new game (a resumed game keeps its own). */
export async function startHost(root: HTMLElement, finaleThreshold = 3): Promise<void> {
  const saved = loadHostGame(sessionStorage);
  const session = new HostSession({
    state: saved?.state ?? createInitialState({ settings: { finaleThreshold } }),
    players: saved?.players,
    onChange: (state) => save(state),
  });
  const peerId = saved?.peerId ?? newHostPeerId();
  const save = (state = session.gameState): void =>
    saveHostGame(sessionStorage, { peerId, players: session.players, state });
  save();

  root.replaceChildren();
  const screen = new GameScreen(HOST_COLOR, {
    onMove: (m) => {
      if (!session.move(m)) screen.render(session.viewFor(HOST_COLOR));
    },
    onResign: () => session.resign(),
    onNewGame: () => {
      clearHostGame(sessionStorage);
      location.reload();
    },
  });
  root.appendChild(screen.el);
  const panel = new TrollerPanel(session, screen);
  session.onUpdate((u) => {
    screen.push(u);
    panel.refresh();
  });
  session.onNarrate((clips) => screen.narrate(clips));
  if (import.meta.env.DEV) {
    void import('./debugPanel').then((m) => m.mountDebugPanel(session, panel));
  }

  const link = `${location.origin}${import.meta.env.BASE_URL}#join=${peerId}`;
  const invite = invitePanel(link);
  let peerStatus: HostPeerStatus = 'connecting';
  const updateNotice = (): void => {
    if (peerStatus === 'offline') {
      screen.setNotice('Lost the connection server. Reconnecting…', 'warn');
    } else if (!session.hasStarted) {
      screen.setNotice(invite);
    } else if (!session.guestConnected) {
      screen.setNotice('Your opponent disconnected. Waiting for them to come back…', 'warn');
    } else {
      screen.setNotice(null);
    }
  };
  session.onGuestStatus(updateNotice);
  updateNotice();

  const peer = new HostPeer(peerId, await peerOptions(), (t) => session.attachGuest(t));
  peer.onStatus((s) => {
    peerStatus = s;
    updateNotice();
  });
}
