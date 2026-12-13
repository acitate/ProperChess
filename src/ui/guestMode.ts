import { GuestSession } from '../net/guest';
import { randomToken } from '../net/ids';
import { GuestPeerTransport, peerOptions } from '../net/peerTransport';
import { GUEST_ID_KEY } from '../shared/storageKeys';
import { GameScreen } from './gameScreen';
import { showCard } from './lobby';

/** The guest's browser (White). It never loads the rules engine. */
export async function startGuest(root: HTMLElement, hostId: string): Promise<void> {
  showCard(root, 'Connecting…', 'Looking for the game.');
  const transport = new GuestPeerTransport(hostId, await peerOptions());
  const session = new GuestSession(transport, guestId());

  let screen: GameScreen | null = null;
  session.onUpdate((u) => {
    if (!screen) {
      root.replaceChildren();
      screen = new GameScreen('w', {
        onMove: (m) => session.requestMove(m),
        onResign: () => session.resign(),
        onPoke: (sq) => session.poke(sq),
        onGolf: () => session.golfSwing(),
      });
      root.appendChild(screen.el);
    }
    screen.push(u, u.cutscene ? () => session.cutsceneDone(u.seq) : undefined);
  });
  session.onReject((_reason, clip) => {
    if (clip) screen?.narrate([clip]);
  });
  session.onNarrate((clips) => screen?.narrate(clips));

  session.onStatus((s) => {
    switch (s) {
      case 'open':
        screen?.setNotice(null);
        return;
      case 'connecting':
        if (screen) screen.setNotice('Connection lost. Reconnecting…', 'warn');
        else showCard(root, 'Connecting…', 'Waiting for the other player to come online.');
        return;
      case 'full':
        screen?.destroy();
        showCard(root, 'Game full', 'This game already has two players.');
        return;
      case 'outdated':
        screen?.destroy();
        showCard(root, 'Different version', 'The game was updated. Ask for a new link.');
        return;
      case 'closed':
      case 'error':
        return;
    }
  });
}

/** Same id across reloads of this tab, so the host gives the seat back. */
function guestId(): string {
  try {
    const existing = sessionStorage.getItem(GUEST_ID_KEY);
    if (existing) return existing;
    const id = randomToken(16);
    sessionStorage.setItem(GUEST_ID_KEY, id);
    return id;
  } catch {
    return randomToken(16);
  }
}
