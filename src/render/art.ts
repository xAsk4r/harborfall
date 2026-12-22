import { Assets, Rectangle, Texture } from 'pixi.js';
import { ART_ATLASES, ART_IMAGES } from './artManifest';
import type { Baked } from './textures';

/**
 * Loads one atlas and returns its frames by element id, or null when the file cannot be loaded
 * (the caller then draws that art in code).
 */
export async function loadAtlas(
  name: keyof typeof ART_ATLASES,
): Promise<Record<string, Baked> | null> {
  const atlas = ART_ATLASES[name];
  try {
    const sheet = await Assets.load<Texture>(atlas.url);
    return Object.fromEntries(
      Object.entries(atlas.frames).map(([id, f]) => [
        id,
        {
          texture: new Texture({ source: sheet.source, frame: new Rectangle(f.x, f.y, f.w, f.h) }),
          anchor: { x: f.ax, y: f.ay },
          scale: f.scale,
        },
      ]),
    );
  } catch {
    return null;
  }
}

/**
 * Loads one whole-image asset, or null when it cannot be loaded. `resolution` rasterises an SVG
 * finer than its nominal size, for icons drawn large on the board.
 */
export async function loadIcon(
  id: keyof typeof ART_IMAGES,
  resolution = 1,
): Promise<Texture | null> {
  try {
    const src = ART_IMAGES[id];
    return await Assets.load<Texture>(resolution === 1 ? src : { src, data: { resolution } });
  } catch {
    return null;
  }
}
