import { GuestSession } from '../net/guest';
import { HostSession } from '../net/host';
import { createLoopbackPair } from '../net/loopbackTransport';
import { mountDebugPanel } from './debugPanel';
import { htmlEl } from './dom';
import { GameScreen } from './gameScreen';
import { TrollerPanel } from './trollerPanel';

/**
 * Development mode (#local): host and guest side by side in one page,
 * connected by the in-memory transport. Same code paths as a real game
 * except the network. Only the guest's screen plays sound.
 */
export function startLocal(root: HTMLElement): void {
  root.replaceChildren();
  const split = htmlEl('div', 'local-split', root);

  const host = new HostSession();
  const [hostEnd, guestEnd] = createLoopbackPair();
  host.attachGuest(hostEnd);
  const guest = new GuestSession(guestEnd);

  const hostPane = htmlEl('div', 'local-pane', split);
  htmlEl('h2', '', hostPane, 'Host (Black)');
  const hostScreen = new GameScreen(
    'b',
    {
      onMove: (m) => {
        if (!host.move(m)) hostScreen.render(host.viewFor('b'));
      },
      onResign: () => host.resign(),
    },
    { audio: false },
  );
  hostPane.appendChild(hostScreen.el);
  const panel = new TrollerPanel(host, hostScreen);
  host.onUpdate((u) => {
    hostScreen.push(u);
    panel.refresh();
  });
  host.onNarrate((clips) => hostScreen.narrate(clips));
  mountDebugPanel(host, panel);

  const guestPane = htmlEl('div', 'local-pane', split);
  htmlEl('h2', '', guestPane, 'Guest (White)');
  const guestScreen = new GameScreen('w', {
    onMove: (m) => guest.requestMove(m),
    onResign: () => guest.resign(),
    onPoke: (sq) => guest.poke(sq),
    onGolf: () => guest.golfSwing(),
  });
  guestPane.appendChild(guestScreen.el);
  guest.onUpdate((u) => guestScreen.push(u, u.cutscene ? () => guest.cutsceneDone(u.seq) : undefined));
  guest.onReject((_reason, clip) => {
    if (clip) guestScreen.narrate([clip]);
  });
  guest.onNarrate((clips) => guestScreen.narrate(clips));
}
