/** How cards behave in both modes: they turn over when they come, and rise and fade when they go. */
import { h } from './dom';
import { GO, curve, motionMs } from './motion';

/** The back of a card, the same in every deck: it only says that there is a card. */
export const cardBack = (): HTMLElement =>
  h('i', { cls: 'card-back', attrs: { 'aria-hidden': 'true' } });

/** `el` lies face down and turns over. Its face is covered from the first frame on. */
export function turnOver(el: HTMLElement): void {
  const duration = motionMs('flip');
  if (duration === 0) return;
  const back = cardBack();
  el.append(back);
  const o = { duration, easing: curve('glide') };
  el.animate([{ rotate: 'y 180deg' }, { rotate: 'y 0deg' }], o);
  // on its edge nobody sees either side: that is when the back makes way for the face
  back.animate(
    [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }],
    o,
  ).onfinish = () => back.remove();
}

/** A copy of something that is about to go: nothing in it can be reached, named or pressed. */
export function picture(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  for (const e of [copy, ...copy.querySelectorAll<HTMLElement>('*')])
    for (const name of ['id', 'role', 'data-act', 'data-tab', 'data-res', 'aria-label', 'name'])
      e.removeAttribute(name);
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.classList.add('leaving');
  return copy;
}

/**
 * Takes a picture of a card where it lies. The function it returns lets that picture rise and fade,
 * once the card itself has gone.
 */
export function letGo(el: HTMLElement): () => void {
  const duration = motionMs('line');
  const host = el.offsetParent;
  if (duration === 0 || !host) return () => undefined;
  const copy = picture(el);
  Object.assign(copy.style, {
    position: 'absolute',
    left: `${el.offsetLeft}px`,
    top: `${el.offsetTop}px`,
    width: `${el.offsetWidth}px`,
    height: `${el.offsetHeight}px`,
    zIndex: '3',
  });
  return () => {
    host.append(copy);
    copy.animate(
      [
        { opacity: 1, translate: '0 0' },
        { opacity: 1, offset: 0.3 },
        { opacity: 0, translate: `0 ${-2 * GO.tile}px` },
      ],
      { duration, easing: curve('leave') },
    ).onfinish = () => copy.remove();
  };
}
