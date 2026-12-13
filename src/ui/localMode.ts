import { GuestSession } from '../net/guest';
import { HostSession } from '../net/host';
import { createLoopbackPair } from '../net/loopbackTransport';
import { htmlEl } from './dom';
import { GameScreen } from './gameScreen';

/**
 * Development mode (#local): host and guest side by side in one page,
 * connected by the in-memory transport. Same code paths as a real game
 * except the network.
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
  const hostScreen = new GameScreen('b', {
    onMove: (m) => {
      if (!host.move(m)) hostScreen.render(host.viewFor('b'));
    },
    onResign: () => host.resign(),
  });
  hostPane.appendChild(hostScreen.el);
  host.onView((v) => hostScreen.render(v));

  const guestPane = htmlEl('div', 'local-pane', split);
  htmlEl('h2', '', guestPane, 'Guest (White)');
  const guestScreen = new GameScreen('w', {
    onMove: (m) => guest.requestMove(m),
    onResign: () => guest.resign(),
  });
  guestPane.appendChild(guestScreen.el);
  guest.onView((v) => guestScreen.render(v));
}
