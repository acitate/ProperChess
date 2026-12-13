import './ui/layout.css';
import { htmlEl } from './ui/dom';

const app = document.querySelector<HTMLDivElement>('#app')!;

function route(): void {
  if (import.meta.env.DEV && location.hash === '#local') {
    void import('./ui/localMode').then((m) => m.startLocal(app));
    return;
  }
  showLanding();
}

function showLanding(): void {
  app.replaceChildren();
  const box = htmlEl('div', 'landing', app);
  htmlEl('h1', '', box, 'ProperChess');
  htmlEl('p', '', box, 'Online play is coming soon.');
  if (import.meta.env.DEV) {
    const p = htmlEl('p', '', box);
    const a = htmlEl('a', '', p, 'Play locally (both sides on one page)');
    a.href = '#local';
  }
}

window.addEventListener('hashchange', () => location.reload());
route();
