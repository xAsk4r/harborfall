/** Wheel zoom and drag for the tabletop board, with the same gestures as the on-screen game. */
import { h } from '../dom';

/** `x`, `y`: how far the board's centre sits from the frame's centre, in pixels. */
export interface View {
  readonly k: number;
  readonly x: number;
  readonly y: number;
}
interface Size {
  readonly w: number;
  readonly h: number;
}
interface Point {
  readonly x: number;
  readonly y: number;
}

const MAX = 4;
const WHOLE: View = { k: 1, x: 0, y: 0 };
const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v)) + 0;

export function panBy(v: View, dx: number, dy: number, size: Size): View {
  return {
    k: v.k,
    x: clamp(v.x + dx, ((v.k - 1) * size.w) / 2),
    y: clamp(v.y + dy, ((v.k - 1) * size.h) / 2),
  };
}

/** Scales about `at` (from the frame's centre), which stays under the pointer. */
export function zoomAt(v: View, factor: number, at: Point, size: Size): View {
  const k = Math.min(MAX, Math.max(1, v.k * factor));
  const r = k / v.k;
  return panBy({ k, x: at.x - (at.x - v.x) * r, y: at.y - (at.y - v.y) * r }, 0, 0, size);
}

/** Frames the board; `changed` hears whether part of it may be out of sight now. */
export function zoomable(
  board: SVGElement,
  changed: (zoomed: boolean) => void,
): { readonly frame: HTMLElement; reset(): void } {
  const state = { view: WHOLE };
  const frame = h('div', { cls: 'tb-board' });
  frame.append(board);
  const size = (): Size => ({ w: frame.clientWidth, h: frame.clientHeight });
  const apply = (v: View) => {
    state.view = v;
    board.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
    frame.classList.toggle('zoomed', v.k > 1);
    changed(v.k > 1);
  };
  const fromCentre = (p: Point): Point => {
    const r = frame.getBoundingClientRect();
    return { x: p.x - r.left - r.width / 2, y: p.y - r.top - r.height / 2 };
  };
  frame.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const at = fromCentre({ x: e.clientX, y: e.clientY });
      apply(zoomAt(state.view, Math.exp(-e.deltaY * 0.0015), at, size()));
    },
    { passive: false },
  );
  // one finger or the mouse drags; two fingers pinch
  const held = new Map<number, Point>();
  frame.addEventListener('pointerdown', (e) => {
    held.set(e.pointerId, { x: e.clientX, y: e.clientY });
    frame.setPointerCapture(e.pointerId);
  });
  frame.addEventListener('pointermove', (e) => {
    const from = held.get(e.pointerId);
    if (!from) return;
    const to = { x: e.clientX, y: e.clientY };
    const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const mid = fromCentre({ x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 });
      const before = Math.hypot(from.x - other.x, from.y - other.y);
      const after = Math.hypot(to.x - other.x, to.y - other.y);
      const moved = panBy(state.view, (to.x - from.x) / 2, (to.y - from.y) / 2, size());
      apply(zoomAt(moved, before > 0 ? after / before : 1, mid, size()));
    } else apply(panBy(state.view, to.x - from.x, to.y - from.y, size()));
    held.set(e.pointerId, to);
  });
  const lift = (e: PointerEvent) => held.delete(e.pointerId);
  frame.addEventListener('pointerup', lift);
  frame.addEventListener('pointercancel', lift);
  const reset = () => apply(WHOLE);
  frame.addEventListener('dblclick', reset);
  return { frame, reset };
}
