import { ART_ATLASES } from '../render/artManifest';

const NS = 'http://www.w3.org/2000/svg';

/** One SVG element. Text children are shown as text, never parsed. */
export function s(
  tag: string,
  attrs: Readonly<Record<string, string | number>> = {},
  ...kids: readonly (Node | string)[]
): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}

/** A small drawing from fixed markup in our own code; never pass anything a player typed. */
export function drawing(cls: string, viewBox: string, markup: string): SVGElement {
  const e = s('svg', { class: cls, viewBox, 'aria-hidden': 'true' });
  e.innerHTML = markup;
  return e;
}

export type Atlas = keyof typeof ART_ATLASES;
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const sheets = new Map<string, HTMLImageElement>();

/**
 * One painted frame of an atlas: a picture of its own for a button, or placed on a board when `box`
 * is given. `missing` runs when the sheet cannot load.
 */
export function sprite(
  atlas: Atlas,
  id: string,
  opts: { readonly box?: Box; readonly cls?: string; readonly missing?: () => void } = {},
): SVGElement {
  const { url, frames } = ART_ATLASES[atlas];
  const f = (frames as Readonly<Record<string, { x: number; y: number; w: number; h: number }>>)[
    id
  ];
  const image = s('image', { href: url });
  const el = s(
    'svg',
    {
      viewBox: `${f?.x ?? 0} ${f?.y ?? 0} ${f?.w ?? 1} ${f?.h ?? 1}`,
      ...(opts.cls ? { class: opts.cls } : {}),
      ...(opts.box ?? { 'aria-hidden': 'true' }),
    },
    image,
  );
  let sheet = sheets.get(url);
  if (!sheet) sheets.set(url, (sheet = Object.assign(new Image(), { src: url })));
  const size = () => {
    image.setAttribute('width', String(sheet.naturalWidth));
    image.setAttribute('height', String(sheet.naturalHeight));
  };
  if (sheet.complete && sheet.naturalWidth > 0) size();
  else {
    sheet.addEventListener('load', size);
    if (opts.missing) sheet.addEventListener('error', opts.missing);
  }
  return el;
}
