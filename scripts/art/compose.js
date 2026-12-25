// In-page: packs the approved crops into atlases and builds the HUD images.
const canvas = (w, h) =>
  Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
const ctx = (c) => c.getContext('2d');

/** Light rim around a cutout, so a green piece stands out on a green tile. */
function halo(img, r = 3) {
  const sil = canvas(img.width + 2 * r, img.height + 2 * r);
  ctx(sil).drawImage(img, r, r);
  ctx(sil).globalCompositeOperation = 'source-in';
  ctx(sil).fillStyle = '#fbf3dc';
  ctx(sil).fillRect(0, 0, sil.width, sil.height);
  const o = canvas(sil.width, sil.height);
  for (let i = 0; i < 16; i++)
    ctx(o).drawImage(sil, Math.cos((i * Math.PI) / 8) * r, Math.sin((i * Math.PI) / 8) * r);
  ctx(o).drawImage(img, r, r);
  return o;
}

function dim(img) {
  const o = canvas(img.width, img.height);
  ctx(o).filter = 'grayscale(0.92) brightness(0.72)';
  ctx(o).drawImage(img, 0, 0);
  return o;
}

function pack(items, maxW = 1024) {
  const PAD = 4;
  let x = 0,
    y = 0,
    rowH = 0,
    W = 0;
  const frames = {};
  for (const it of items) {
    if (x + it.img.width + PAD > maxW) {
      x = 0;
      y += rowH;
      rowH = 0;
    }
    frames[it.id] = {
      x,
      y,
      w: it.img.width,
      h: it.img.height,
      ax: it.ax,
      ay: it.ay,
      scale: it.scale,
      fallback: it.fallback,
    };
    x += it.img.width + PAD;
    W = Math.max(W, x);
    rowH = Math.max(rowH, it.img.height + PAD);
  }
  const sheet = canvas(W, y + rowH);
  for (const it of items) ctx(sheet).drawImage(it.img, frames[it.id].x, frames[it.id].y);
  return { sheet, frames };
}

/** The colours of the seats, from src/render/theme.ts. */
let SEAT = [];

/**
 * Seats five and six are the blue pieces in another cloth: only what is painted blue changes, by hue,
 * and it keeps its own light and shade. `pattern` is woven into it in screen space.
 */
const DYES = {
  violet: { hue: 273, sat: 0.92, lift: 1.02, gain: 1, pattern: 'waves', mark: 0.34 },
  ivory: { hue: 42, sat: 0.55, lift: 0.52, gain: 0.62, pattern: 'bands', mark: -0.3 },
};

function hsl(r, g, b) {
  const [max, min] = [Math.max(r, g, b) / 255, Math.min(r, g, b) / 255];
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    max * 255 === r
      ? ((g - b) / 255 / d) % 6
      : max * 255 === g
        ? (b - r) / 255 / d + 2
        : (r - g) / 255 / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function rgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

function dye(img, d) {
  const o = canvas(img.width, img.height);
  ctx(o).drawImage(img, 0, 0);
  const data = ctx(o).getImageData(0, 0, o.width, o.height);
  const p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue;
    const [h, s, l] = hsl(p[i], p[i + 1], p[i + 2]);
    // how blue the paint is: 1 on the cloth, 0 on stone, wood and outlines
    const near = Math.max(0, 1 - Math.max(0, Math.abs(h - 212) - 22) / 18);
    const part = near * Math.max(0, Math.min(1, (s - 0.16) / 0.14));
    if (part === 0) continue;
    const [x, y] = [(i / 4) % o.width, Math.floor(i / 4 / o.width)];
    const at = d.pattern === 'waves' ? y + 2.2 * Math.sin(x / 2.6) : y;
    const on = ((at % 9) + 9) % 9 < 2.4 && l > 0.2;
    const light = d === DYES.ivory ? d.lift + l * d.gain : l * d.lift;
    const lit = Math.max(0, Math.min(0.97, light + (on ? d.mark * (0.4 + 0.6 * l) : 0)));
    const to = rgb(d.hue, Math.min(1, s * d.sat), lit);
    for (let c = 0; c < 3; c++) p[i + c] = p[i + c] * (1 - part) + to[c] * part;
  }
  ctx(o).putImageData(data, 0, 0);
  return o;
}

/** Seat emblem (circle, triangle, square, diamond, star, chevrons): colour is not the only cue. */
function badge(g, seat, x, y, r) {
  g.fillStyle = '#fbf3dc';
  g.strokeStyle = '#2b2118';
  g.lineWidth = Math.max(1.5, r * 0.18);
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.stroke();
  const k = r * 0.62;
  g.fillStyle = SEAT[seat];
  g.beginPath();
  if (seat === 0) g.arc(x, y, k * 0.95, 0, 7);
  else if (seat === 1) {
    g.moveTo(x, y - k);
    g.lineTo(x + k, y + k * 0.75);
    g.lineTo(x - k, y + k * 0.75);
  } else if (seat === 2) g.rect(x - k * 0.8, y - k * 0.8, k * 1.6, k * 1.6);
  else if (seat === 4)
    for (let i = 0; i < 10; i++) {
      const [a, q] = [(i * Math.PI) / 5 - Math.PI / 2, i % 2 ? k * 0.52 : k * 1.2];
      g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
    }
  else if (seat === 5)
    for (const dy of [-0.72, 0.3]) {
      g.moveTo(x - k, y + k * (dy + 0.5));
      for (const [dx, h] of [
        [0, 0],
        [1, 0.5],
        [1, 1],
        [0, 0.5],
        [-1, 1],
      ])
        g.lineTo(x + k * dx, y + k * (dy + h));
      g.closePath();
    }
  else {
    g.moveTo(x, y - k * 1.1);
    g.lineTo(x + k, y);
    g.lineTo(x, y + k * 1.1);
    g.lineTo(x - k, y);
  }
  g.closePath();
  g.fill();
  g.stroke();
}

/** Crescent moon: marks an inactive knight without relying on colour. */
function moon(g, x, y, r) {
  g.fillStyle = '#2b2118';
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.fillStyle = '#fbf3dc';
  g.beginPath();
  g.arc(x, y, r * 0.66, 0, 7);
  g.fill();
  g.fillStyle = '#2b2118';
  g.beginPath();
  g.arc(x + r * 0.34, y - r * 0.22, r * 0.56, 0, 7);
  g.fill();
}

/** Puts a soft contact shadow under a rimmed piece. */
function grounded(img) {
  const o = canvas(img.width + 14, img.height + 6);
  const g = ctx(o);
  g.filter = 'blur(3px)';
  g.fillStyle = 'rgba(26,15,8,0.45)';
  g.beginPath();
  g.ellipse(img.width * 0.56, img.height * 0.9, img.width * 0.46, img.height * 0.09, 0, 0, 7);
  g.fill();
  g.filter = 'none';
  g.drawImage(img, 0, 0);
  return o;
}

window.build = async (crops, seats) => {
  SEAT = seats;
  const by = Object.fromEntries(crops.map((c) => [c.id, c]));
  const get = (id) => {
    const [, of, dyed] = /^(.*)\.(violet|ivory)$/.exec(id) ?? [];
    return dyed ? dye(crop(by[`${of}.blue`]), DYES[dyed]) : crop(by[id]);
  };
  const COLORS = ['blue', 'yellow', 'green', 'red']; // seat order
  const piece = (id, src, worldW, { seat, off, ...extra } = {}) => {
    const rimmed = halo(off ? dim(get(src)) : get(src));
    const img = grounded(rimmed);
    const r = Math.max(9, rimmed.width * 0.11);
    if (seat !== undefined) badge(ctx(img), seat, r + 2, rimmed.height - r - 1, r);
    if (off) moon(ctx(img), rimmed.width - r, r + 2, r);
    const scale = +(worldW / rimmed.width).toFixed(4);
    const ax = +(rimmed.width / 2 / img.width).toFixed(4);
    const ay = +((rimmed.height * 0.9) / img.height).toFixed(4);
    return { id, img, ax, ay, scale, fallback: 'code', ...extra };
  };
  const hex = (id, src, worldW) => {
    const img = get(src);
    return { id, img, ax: 0.5, ay: 0.5, scale: +(worldW / img.width).toFixed(4), fallback: 'code' };
  };

  const buildings = (c, seat) => [
    piece(`settlement.${seat}`, `settlement.${c}`, 74, { seat }),
    piece(`city.${seat}`, `city.${c}`, 100, { seat }),
  ];
  const knights = (c, seat) =>
    [1, 2, 3].flatMap((level) => {
      const [id, src, w] = [
        `knight.${seat}.${level}`,
        `knight${level}.${c}`,
        [52, 66, 82][level - 1],
      ];
      return [piece(id, src, w, { seat }), piece(`${id}.off`, src, w, { seat, off: true })];
    });
  const hulls = (c, seat) => piece(`ship.${seat}`, `ship.${c}`, 70, { seat });

  const core = [];
  for (const t of ['forest', 'fields', 'pasture', 'hills', 'mountains', 'desert'])
    core.push(hex(`tile.${t}`, `tile.${t}`, 200));
  core.push(...COLORS.flatMap(buildings));
  core.push(piece('robber', 'robber', 68));

  const exp = COLORS.flatMap(knights);
  exp.push(piece('merchant', 'merchant', 68));

  const sea = [];
  for (const t of ['shipwreck', 'serpent', 'lighthouse', 'fog'])
    sea.push(hex(`sea.${t}`, `tile.${t}`, 200));
  sea.push(...COLORS.map(hulls));
  sea.push(piece('pirate', 'pirate', 80));

  // a file of their own: games of four never load it
  const guests = ['violet', 'ivory'].flatMap((c, i) => [
    ...buildings(c, i + 4),
    ...knights(c, i + 4),
    hulls(c, i + 4),
  ]);

  const files = {};
  const atlases = {};
  for (const [name, items] of [
    ['core', core],
    ['expansion', exp],
    ['sea', sea],
    ['guests', guests],
  ]) {
    const { sheet, frames } = pack(items);
    files[`${name}.webp`] = sheet.toDataURL('image/webp', 0.9);
    atlases[name] = frames;
  }

  // improvement columns: five equal cells, level 5 on top, painted side icons left out
  for (const track of ['commerce', 'council', 'academy']) {
    const cell = { w: 256, h: 134 };
    const o = canvas(cell.w, cell.h * 5);
    [5, 4, 3, 2, 1].forEach((level, row) => {
      const img = get(`improve.${track}.${level}`);
      // the background colour fills the margin of crops narrower than the cell
      const d = ctx(img).getImageData(1, Math.floor(img.height / 2), 1, 1).data;
      ctx(o).fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`;
      ctx(o).fillRect(0, row * cell.h, cell.w, cell.h);
      ctx(o).drawImage(img, (cell.w - img.width) / 2, row * cell.h + cell.h - img.height);
      // cover the painted goods in the side arches: they are not the game's costs
      const g = ctx(o);
      const niche = g.getImageData(cell.w / 2, row * cell.h + 62, 1, 1).data;
      g.fillStyle = `rgb(${niche[0]},${niche[1]},${niche[2]})`;
      for (const [x, w] of [
        [42, 42],
        [172, 46],
      ]) {
        g.beginPath();
        g.roundRect(x, row * cell.h + 45, w, 53, [w / 2, w / 2, 3, 3]);
        g.fill();
      }
    });
    files[`improve-${track}.webp`] = o.toDataURL('image/webp', 0.85);
  }

  // raider sea: the longship is masked by hand, then the water behind it is repainted
  const scene = sheets['ui-barbarian-track'];
  const SHIP = [
    [108, 428],
    [125, 423],
    [135, 420],
    [141, 421],
    [142, 438],
    [152, 445],
    [173, 453],
    [172, 458],
    [168, 460],
    [174, 475],
    [175, 495],
    [168, 509],
    [169, 514],
    [182, 509],
    [187, 498],
    [186, 488],
    [183, 480],
    [186, 467],
    [190, 460],
    [196, 467],
    [202, 469],
    [209, 473],
    [217, 478],
    [216, 486],
    [210, 489],
    [211, 493],
    [205, 497],
    [201, 494],
    [201, 505],
    [208, 516],
    [207, 529],
    [203, 538],
    [200, 541],
    [216, 546],
    [196, 550],
    [170, 551],
    [140, 553],
    [100, 550],
    [76, 543],
    [66, 537],
    [74, 531],
    [71, 515],
    [73, 500],
    [68, 494],
    [70, 484],
    [79, 480],
    [88, 488],
    [86, 503],
    [90, 509],
    [99, 515],
    [103, 509],
    [111, 490],
    [112, 465],
    [106, 449],
    [95, 440],
    [95, 432],
    [104, 431],
    [116, 435],
    [119, 431],
  ];
  const path = (g, dx = 0, dy = 0) => {
    g.beginPath();
    SHIP.forEach(([x, y]) => g.lineTo(x + dx, y + dy));
    g.closePath();
  };
  const ship = canvas(156, 138);
  path(ctx(ship), -64, -418);
  ctx(ship).clip();
  ctx(ship).drawImage(scene, -64, -418);
  files['longship.webp'] = ship.toDataURL('image/webp', 0.92);

  const patch = canvas(scene.width, scene.height);
  const pg = ctx(patch);
  pg.filter = 'blur(5px)';
  path(pg);
  pg.lineWidth = 22;
  pg.lineJoin = 'round';
  pg.stroke();
  pg.fill();
  pg.filter = 'none';
  pg.globalCompositeOperation = 'source-in';
  pg.drawImage(scene, 0, -142);
  const clean = canvas(scene.width, scene.height);
  ctx(clean).drawImage(scene, 0, 0);
  ctx(clean).drawImage(patch, 0, 0);
  const small = canvas(896, 504);
  ctx(small).drawImage(clean, 0, 0, 896, 504);
  files['track-scene.webp'] = small.toDataURL('image/webp', 0.82);

  // sea panel: a 9-slice frame made of the four corners and a clean run of rope per side
  const p = sheets['ui-sea-panel'];
  const [W, H, C] = [p.width, p.height, 100];
  const f = canvas(3 * C, 3 * C);
  const put = (sx, sy, dx, dy) => ctx(f).drawImage(p, sx, sy, C, C, dx, dy, C, C);
  put(0, 0, 0, 0);
  put(W - C, 0, 2 * C, 0);
  put(0, H - C, 0, 2 * C);
  put(W - C, H - C, 2 * C, 2 * C);
  ctx(f).fillStyle = '#f3e8cc';
  ctx(f).fillRect(C, 0, C, 3 * C);
  ctx(f).fillRect(0, C, 3 * C, C);
  // only the outer rope band of each side: further in, the panel has medallions and waves
  const B = 44;
  ctx(f).drawImage(p, 170, 0, C, B, C, 0, C, B);
  ctx(f).drawImage(p, 170, H - B, C, B, C, 3 * C - B, C, B);
  ctx(f).drawImage(p, 0, 330, B, C, 0, C, B, C);
  ctx(f).drawImage(p, W - B, 330, B, C, 3 * C - B, C, B, C);
  files['panel-frame.webp'] = f.toDataURL('image/webp', 0.9);
  for (const k of ['explore', 'trade'])
    files[`card-${k}.webp`] = get(`panel.card-${k}`).toDataURL('image/webp', 0.85);
  for (const k of ['anchor', 'compass-rose', 'compass', 'crates'])
    files[`icon-${k}.webp`] = halo(get(`icon.${k}`), 1).toDataURL('image/webp', 0.9);
  return { files, atlases };
};
