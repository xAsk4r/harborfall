import { css, type BuildMode, type Theme } from '../render';
import './hud.css';

export interface PlayerPanel {
  readonly name: string;
  readonly vp: number;
  readonly cards: number;
  readonly devCards: number;
  readonly knights: number;
  readonly longestRoad: boolean;
  readonly largestArmy: boolean;
  readonly active: boolean;
  readonly you: boolean;
}

export interface HudModel {
  readonly players: readonly PlayerPanel[];
  readonly status: string;
  /** Your hand, as resource label + count; empty to hide. */
  readonly hand: readonly {
    readonly label: string;
    readonly color: number;
    readonly count: number;
  }[];
  readonly can: {
    readonly roll: boolean;
    readonly road: boolean;
    readonly settlement: boolean;
    readonly city: boolean;
    readonly buyDev: boolean;
    readonly endTurn: boolean;
  };
  readonly mode: BuildMode;
  readonly dev: string | null;
}

export interface HudHandlers {
  roll(): void;
  mode(m: BuildMode): void;
  buyDev(): void;
  endTurn(): void;
}

const PATTERN_CSS: Record<Theme['players'][number]['pattern'], string> = {
  plain: 'none',
  stripes: 'repeating-linear-gradient(45deg, rgba(255,255,255,.55) 0 2px, transparent 2px 6px)',
  dots: 'radial-gradient(rgba(255,255,255,.7) 1.2px, transparent 1.6px) 0 0/6px 6px',
  hatch:
    'repeating-linear-gradient(45deg, rgba(255,255,255,.5) 0 1.5px, transparent 1.5px 6px), repeating-linear-gradient(-45deg, rgba(255,255,255,.5) 0 1.5px, transparent 1.5px 6px)',
};

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text = '',
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** Plain-DOM heads-up display around the canvas. It only shows the model it is given. */
export class Hud {
  private readonly top = el('div', 'hud-top');
  private readonly bottom = el('div', 'hud-bottom');
  private readonly status = el('div', 'hud-status');
  private readonly hand = el('div', 'hud-hand');
  private readonly devBox = el('pre', 'hud-dev');
  private readonly bank = el('div', 'hud-bank', 'Bank');
  private readonly panels: HTMLElement[] = [];
  private readonly buttons: Record<string, HTMLButtonElement> = {};

  constructor(root: HTMLElement, theme: Theme, on: HudHandlers) {
    theme.players.forEach((p, i) => {
      const panel = el('div', 'hud-player');
      panel.style.setProperty('--pc', css(p.color));
      const sw = el('span', 'hud-swatch');
      sw.style.background = `${PATTERN_CSS[p.pattern]}, ${css(p.color)}`;
      if (p.pattern === 'plain') sw.style.background = css(p.color);
      panel.append(sw, el('span', 'hud-pinfo'));
      panel.dataset['seat'] = String(i);
      this.panels.push(panel);
      this.top.append(panel);
    });
    const actions = el('div', 'hud-actions');
    const button = (id: string, label: string, fn: () => void) => {
      const b = el('button', 'hud-btn', label);
      b.addEventListener('click', fn);
      this.buttons[id] = b;
      actions.append(b);
    };
    button('roll', 'Roll', () => on.roll());
    button('road', 'Road', () => on.mode('road'));
    button('settlement', 'Settlement', () => on.mode('settlement'));
    button('city', 'City', () => on.mode('city'));
    button('buyDev', 'Dev card', () => on.buyDev());
    button('endTurn', 'End turn', () => on.endTurn());
    this.bottom.append(this.status, this.hand, actions);
    root.append(this.top, this.bank, this.bottom, this.devBox);
  }

  update(m: HudModel): void {
    m.players.forEach((p, i) => {
      const panel = this.panels[i];
      if (!panel) return;
      panel.classList.toggle('active', p.active);
      const info = panel.querySelector('.hud-pinfo') as HTMLElement;
      const awards = `${p.longestRoad ? ' 🛤' : ''}${p.largestArmy ? ' ⚔' : ''}`;
      info.innerHTML = '';
      info.append(
        el('b', '', `${p.name}${p.you ? ' (you)' : ''}`),
        el('span', 'hud-vp', `${p.vp} VP${awards}`),
        el('span', 'hud-sub', `🂠 ${p.cards} · ✦ ${p.devCards} · ♞ ${p.knights}`),
      );
    });
    this.status.textContent = m.status;
    this.hand.innerHTML = '';
    for (const h of m.hand) {
      const chip = el('span', 'hud-card', `${h.count}`);
      chip.title = h.label;
      chip.style.setProperty('--rc', css(h.color));
      this.hand.append(chip);
    }
    for (const [id, b] of Object.entries(this.buttons)) {
      b.disabled = !m.can[id as keyof HudModel['can']];
      b.classList.toggle('on', id === m.mode);
    }
    this.devBox.hidden = m.dev === null;
    this.devBox.textContent = m.dev ?? '';
  }

  /** Canvas-space point where cards for `who` should land. */
  anchorFor = (who: number | 'bank'): { x: number; y: number } | null => {
    const target = who === 'bank' ? this.bank : this.panels[who];
    if (!target) return null;
    const r = target.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  insets = (): { top: number; right: number; bottom: number; left: number } => ({
    top: this.top.getBoundingClientRect().bottom + 4,
    right: 0,
    bottom: window.innerHeight - this.bottom.getBoundingClientRect().top + 4,
    left: 0,
  });
}
