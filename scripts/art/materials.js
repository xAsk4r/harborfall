// In-page: the interface's materials (sea, parchment, timber) and the painted things it borrows.
// Uses `sheets` and `crop` from inpage.js and `canvas`, `ctx` from compose.js.

/** Clean patches of open painted water: no rocks, discs, ships or hex outlines. */
const WATER = [
  ['ui-barbarian-track', [196, 48, 110, 110]],
  ['ui-barbarian-track', [44, 250, 104, 170]],
  ['ui-barbarian-track', [440, 338, 150, 90]],
  ['ui-barbarian-track', [196, 580, 180, 80]],
  ['tiles-sea', [116, 384, 140, 56]],
  ['tiles-sea', [776, 384, 140, 60]],
  ['tiles-sea', [780, 566, 136, 70]],
  ['tiles-sea', [116, 908, 140, 54]],
];
/** Painted emblems of the city tracks, for card windows and the improvement chart. */
const EMBLEM = {
  coins: [52, 224, 72, 72],
  scales: [352, 220, 76, 76],
  sacks: [354, 480, 72, 72],
  roll: [346, 98, 76, 66],
  shield: [492, 98, 66, 66],
  crown: [788, 96, 68, 66],
  lily: [792, 224, 68, 68],
  scroll: [928, 98, 70, 66],
  gear: [1214, 98, 68, 66],
  glass: [920, 224, 66, 66],
  globe: [920, 352, 68, 68],
};
/** Things that stand on the sea or on a button, by their id in crops.mjs. */
const THING = {
  'ship-red': 'large-ship.red',
  'ship-blue': 'large-ship.blue',
  'ship-yellow': 'large-ship.yellow',
  beam: 'beam.blue',
  rose: 'icon.compass-rose',
  crates: 'icon.crates',
};

/**
 * A seamless texture grown from patches: each is flattened to its own average so no patch shows as
 * a blotch, recoloured to `base`, and laid down with a soft edge on a wrapping canvas.
 */
function growWater(size, base, count) {
  const patches = WATER;
  const o = { count, scale: 1, gain: 1, flip: true };
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = canvas(size, size);
  const g = out.getContext('2d');
  g.fillStyle = `rgb(${base.join()})`;
  g.fillRect(0, 0, size, size);
  const ready = patches.map(([f, [x, y, w, h]]) => {
    const W = Math.round(w * o.scale);
    const H = Math.round(h * o.scale);
    const c = canvas(W, H);
    const q = c.getContext('2d');
    // the blurred copy is the patch's own light and shade; what is left is brushwork
    const low = canvas(W, H);
    const lq = low.getContext('2d');
    lq.filter = `blur(${Math.round(Math.min(W, H) / 5)}px)`;
    lq.drawImage(sheets[f], x, y, w, h, -W * 0.1, -H * 0.1, W * 1.2, H * 1.2);
    q.drawImage(sheets[f], x, y, w, h, 0, 0, W, H);
    const d = q.getImageData(0, 0, W, H);
    const l = lq.getImageData(0, 0, W, H).data;
    const edge = Math.min(W, H) * 0.32;
    for (let i = 0; i < d.data.length; i += 4) {
      for (let k = 0; k < 3; k++) d.data[i + k] = base[k] + (d.data[i + k] - l[i + k]) * o.gain;
      const px = (i / 4) % W;
      const py = Math.floor(i / 4 / W);
      const m = Math.min(px, py, W - 1 - px, H - 1 - py) / edge;
      const a = Math.max(0, Math.min(1, m));
      d.data[i + 3] = 255 * a * a * (3 - 2 * a);
    }
    q.putImageData(d, 0, 0);
    return c;
  });
  for (let n = 0; n < o.count; n++) {
    const p = ready[n % ready.length];
    const x = rnd() * size;
    const y = rnd() * size;
    const f = o.flip && rnd() < 0.5 ? -1 : 1;
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        g.save();
        g.translate(x + dx, y + dy);
        g.scale(f, 1);
        g.drawImage(p, -p.width / 2, -p.height / 2);
        g.restore();
      }
  }
  return out;
}

/** Parchment: a warm sheet with soft stains, fibres and specks, and no ornament. */
function parchment() {
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const N = 512;
  const c = Object.assign(document.createElement('canvas'), { width: N, height: N });
  const g = c.getContext('2d');
  g.fillStyle = '#f1e4c6';
  g.fillRect(0, 0, N, N);
  const wrap = (x, y, draw) => {
    for (const dx of [-N, 0, N])
      for (const dy of [-N, 0, N]) {
        g.save();
        g.translate(x + dx, y + dy);
        draw();
        g.restore();
      }
  };
  for (let i = 0; i < 46; i++) {
    const r = 50 + rnd() * 110;
    const tint = rnd() < 0.55 ? '255,250,232' : '190,150,92';
    const a = tint.startsWith('255') ? 0.2 : 0.075;
    wrap(rnd() * N, rnd() * N, () => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, `rgba(${tint},${a})`);
      f.addColorStop(1, `rgba(${tint},0)`);
      g.fillStyle = f;
      g.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 520; i++) {
    const l = 5 + rnd() * 20;
    const t = rnd() * 6.3;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(120,84,44,.06)' : 'rgba(255,252,240,.22)';
    g.lineWidth = 0.7;
    wrap(rnd() * N, rnd() * N, () => {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(
        Math.cos(t) * l,
        Math.sin(t) * l,
        Math.cos(t + 0.5) * l * 1.8,
        Math.sin(t + 0.5) * l * 1.8,
      );
      g.stroke();
    });
  }
  const d = g.getImageData(0, 0, N, N);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (rnd() - 0.5) * 7;
    for (let k = 0; k < 3; k++) d.data[i + k] = d.data[i + k] + n;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** Timber in the paintings' manner: ink edge, wash, grain. */
function timber() {
  let s = 21;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const [W, H, ROWS] = [1024, 384, 6];
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d');
  const ph = H / ROWS;
  for (let r = 0; r < ROWS; r++) {
    const y = r * ph;
    const joint = (r * 389 + 140) % W;
    for (const [x0, w] of [
      [joint - W, W * 0.56],
      [joint - W * 0.44, W * 0.44],
      [joint, W * 0.56],
      [joint + W * 0.56, W * 0.44],
    ]) {
      s = 1000 + r * 97 + (Math.round(x0 + 2 * W) % W);
      const tone = rnd() * 12 - 6;
      g.save();
      g.beginPath();
      g.rect(x0, y, w, ph);
      g.clip();
      const wash = g.createLinearGradient(0, y, 0, y + ph);
      wash.addColorStop(0, `rgb(${150 + tone},${104 + tone},${64 + tone})`);
      wash.addColorStop(0.16, `rgb(${134 + tone},${90 + tone},${54 + tone})`);
      wash.addColorStop(0.85, `rgb(${116 + tone},${76 + tone},${45 + tone})`);
      wash.addColorStop(1, `rgb(${88 + tone},${56 + tone},${33 + tone})`);
      g.fillStyle = wash;
      g.fillRect(x0, y, w, ph);
      for (let i = 0; i < 9; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(255,214,150,.05)' : 'rgba(40,18,6,.06)';
        g.beginPath();
        g.ellipse(x0 + rnd() * w, y + rnd() * ph, 40 + rnd() * 120, 5 + rnd() * 12, 0, 0, 7);
        g.fill();
      }
      const knot = { x: x0 + w * (0.2 + rnd() * 0.6), y: y + ph * (0.35 + rnd() * 0.3) };
      for (let i = 0; i < 13; i++) {
        const gy = y + 5 + ((ph - 10) * i) / 12;
        g.strokeStyle = `rgba(48,24,10,${0.14 + rnd() * 0.22})`;
        g.lineWidth = 0.7 + rnd() * 1;
        g.beginPath();
        const a = rnd() * w * 0.3;
        const b = w - rnd() * w * 0.3;
        for (let x = a; x <= b; x += 9) {
          const near = Math.exp(-(((x0 + x - knot.x) / 34) ** 2));
          const push = near * 9 * Math.sign(gy - knot.y || 1);
          const yy = gy + Math.sin((x + i * 60) / 70) * 1.6 + push;
          if (x === a) g.moveTo(x0 + x, yy);
          else g.lineTo(x0 + x, yy);
        }
        g.stroke();
      }
      g.strokeStyle = 'rgba(48,24,10,.5)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(knot.x, knot.y, 8, 5, 0, 0, 7);
      g.stroke();
      g.fillStyle = 'rgba(48,24,10,.35)';
      g.beginPath();
      g.ellipse(knot.x, knot.y, 4, 2.4, 0, 0, 7);
      g.fill();
      g.restore();
      g.strokeStyle = '#2f190b';
      g.lineWidth = 2.6;
      g.strokeRect(x0, y, w, ph);
      g.strokeStyle = 'rgba(255,222,170,.2)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x0 + 3, y + 3);
      g.lineTo(x0 + w - 3, y + 3);
      g.stroke();
      for (const nx of [x0 + 13, x0 + w - 13]) {
        for (const ny of [y + 15, y + ph - 15]) {
          g.fillStyle = '#2f190b';
          g.beginPath();
          g.arc(nx, ny, 3.4, 0, 7);
          g.fill();
          g.fillStyle = 'rgba(255,226,180,.45)';
          g.beginPath();
          g.arc(nx - 1, ny - 1, 1.2, 0, 7);
          g.fill();
        }
      }
    }
  }
  return c;
}

window.materials = (crops) => {
  const webp = (c, q) => c.toDataURL('image/webp', q);
  const files = {
    'ui-sea.webp': webp(growWater(768, [47, 112, 146], 260), 0.8),
    'ui-paper.webp': webp(parchment(), 0.8),
    'ui-planks.webp': webp(timber(), 0.82),
  };
  for (const [name, id] of Object.entries(THING))
    files[`ui-${name}.webp`] = webp(crop(crops.find((c) => c.id === id)), 0.86);
  for (const [name, [x, y, w, h]] of Object.entries(EMBLEM)) {
    const c = canvas(w, h);
    ctx(c).drawImage(sheets['ui-improvements'], x, y, w, h, 0, 0, w, h);
    files[`ui-track-${name}.webp`] = webp(c, 0.84);
  }
  return files;
};
