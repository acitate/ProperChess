import { IMPLEMENTED_EVENTS } from '../engine/events';
import { toFen } from '../engine/fen';
import { parseSetupFlags, stateFromSetup } from '../engine/setup';
import type { HostSession } from '../net/host';
import { EVENT_NAMES } from '../shared/events';
import { htmlEl } from './dom';
import type { TrollerPanel } from './trollerPanel';

/**
 * Development only (never in a production build): load any position with
 * state flags, and force any event without its conditions.
 */
export function mountDebugPanel(session: HostSession, panel: TrollerPanel): void {
  const box = htmlEl('details', 'debug-panel', document.body);
  htmlEl('summary', '', box, 'Debug');

  htmlEl('label', '', box, 'FEN');
  const fen = htmlEl('input', 'debug-fen', box);
  htmlEl('label', '', box, 'Flags (JSON)');
  const flags = htmlEl('textarea', 'debug-flags', box);
  flags.rows = 3;
  flags.placeholder = '{"inverted":["a8"],"craters":["e4"],"usedEvents":{"airStrike":1},"originalQueenCaptured":true}';
  const row = htmlEl('div', 'debug-row', box);
  const load = htmlEl('button', 'btn', row, 'Load');
  const current = htmlEl('button', 'btn', row, 'Current');
  const status = htmlEl('div', 'debug-status', box);

  const fill = (): void => {
    fen.value = toFen(session.gameState);
  };
  box.addEventListener('toggle', fill);
  current.addEventListener('click', fill);
  load.addEventListener('click', () => {
    try {
      session.loadState(stateFromSetup(fen.value, parseSetupFlags(flags.value)));
      status.textContent = 'Loaded.';
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  htmlEl('label', '', box, 'Force an event (Black to move)');
  const list = htmlEl('div', 'debug-events', box);
  for (const id of IMPLEMENTED_EVENTS) {
    const b = htmlEl('button', 'btn', list, EVENT_NAMES[id]);
    b.addEventListener('click', () => panel.start(id, { force: true }));
  }
}
