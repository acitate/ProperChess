import './ui/layout.css';
import { unlockAudio } from './audio/clips';
import { isHostPeerId } from './net/ids';
import { HOST_SAVE_KEY } from './shared/storageKeys';
import { finaleSetting, showCard } from './ui/lobby';

const app = document.querySelector<HTMLDivElement>('#app')!;

/**
 * The URL hash picks the role: `#join=<id>` is the guest; the bare site is
 * the host, who creates a game. The host's code (and the rules engine) is
 * loaded only on the host's side.
 */
function route(): void {
  const hash = location.hash;
  if (import.meta.env.DEV && hash === '#local') {
    void import('./ui/localMode').then((m) => m.startLocal(app));
    return;
  }
  const join = /^#join=(.*)$/.exec(hash);
  if (join) {
    const hostId = decodeURIComponent(join[1] ?? '');
    if (!isHostPeerId(hostId)) {
      showCard(app, 'Broken link', 'This invite link is not valid. Ask for a new one.');
      return;
    }
    showCard(app, 'ProperChess', 'You have been invited to a game of chess. You play White.', {
      label: 'Join game',
      onClick: () => void import('./ui/guestMode').then((m) => m.startGuest(app, hostId)),
    });
    return;
  }
  if (hasSavedHostGame()) {
    void startHost();
    return;
  }
  const card = showCard(app, 'ProperChess', 'Play chess online with a friend. No account needed.', {
    label: 'Create game',
    onClick: (btn) => {
      btn.disabled = true;
      void startHost(threshold());
    },
  });
  const threshold = finaleSetting(card);
  if (import.meta.env.DEV) {
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = '#local';
    a.textContent = 'Play locally (both sides on one page)';
    p.appendChild(a);
    app.querySelector('.lobby-card')?.appendChild(p);
  }
}

function hasSavedHostGame(): boolean {
  try {
    return sessionStorage.getItem(HOST_SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

async function startHost(finaleThreshold?: number): Promise<void> {
  const m = await import('./ui/hostMode');
  await m.startHost(app, finaleThreshold);
}

// Sound may only start after the player interacts with the page: the
// Create and Join buttons count, and so does the first click after a reload.
for (const type of ['pointerdown', 'keydown'] as const) {
  document.addEventListener(type, unlockAudio, { once: true, capture: true });
}

window.addEventListener('hashchange', () => location.reload());
route();
