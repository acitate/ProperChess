import { htmlEl } from './dom';

/**
 * A centered card with a title, text and an optional button. Used for the
 * start page, the join page and connection messages.
 */
export function showCard(
  root: HTMLElement,
  title: string,
  text: string,
  button?: { label: string; onClick: (btn: HTMLButtonElement) => void },
): HTMLDivElement {
  root.replaceChildren();
  const card = htmlEl('div', 'lobby-card', root);
  htmlEl('div', 'lobby-logo', card, '♞');
  htmlEl('h1', '', card, title);
  htmlEl('p', '', card, text);
  if (button) {
    const btn = htmlEl('button', 'btn primary lobby-btn', card, button.label);
    btn.addEventListener('click', () => button.onClick(btn), { once: true });
  }
  return card;
}

/** The join link with a copy button, shown to the host until the guest arrives. */
export function invitePanel(link: string): HTMLDivElement {
  const box = htmlEl('div', 'invite');
  htmlEl('div', 'invite-title', box, 'Invite your opponent');
  htmlEl('div', 'invite-text', box, 'Send this link. The game starts when they open it.');
  const row = htmlEl('div', 'invite-row', box);
  const input = htmlEl('input', 'invite-link', row);
  input.readOnly = true;
  input.value = link;
  input.addEventListener('focus', () => input.select());
  const copy = htmlEl('button', 'btn primary invite-copy', row, 'Copy');
  copy.addEventListener('click', () => {
    void copyText(input).then((ok) => {
      copy.textContent = ok ? 'Copied!' : 'Select and copy';
      window.setTimeout(() => (copy.textContent = 'Copy'), 2000);
    });
  });
  return box;
}

async function copyText(input: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(input.value);
    return true;
  } catch {
    // The clipboard API needs a secure page (not plain http on a LAN address).
    input.focus();
    input.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

/**
 * The game settings on the create page, folded away under "Settings".
 * Returns a function that reads the chosen finale threshold.
 */
export function finaleSetting(card: HTMLElement, initial = 3): () => number {
  const box = htmlEl('details', 'lobby-settings');
  htmlEl('summary', '', box, 'Settings');
  const row = htmlEl('label', 'lobby-setting', box);
  htmlEl('span', '', row, 'Finale threshold');
  const input = htmlEl('input', 'lobby-number', row);
  input.type = 'number';
  input.min = '0';
  input.max = '13';
  input.step = '1';
  input.value = String(initial);
  htmlEl('div', 'lobby-hint', box, 'Distinct event types needed before the finale unlocks (0–13).');
  const button = card.querySelector('.lobby-btn');
  card.insertBefore(box, button);
  return () => {
    const n = Math.round(Number(input.value));
    return Number.isFinite(n) ? Math.min(13, Math.max(0, n)) : initial;
  };
}
