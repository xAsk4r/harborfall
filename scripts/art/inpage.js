window.load = async (url) => {
  const i = new Image();
  i.src = url;
  await i.decode();
  const c = document.createElement('canvas');
  c.width = i.width;
  c.height = i.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(i, 0, 0);
  return { w: c.width, h: c.height, c, d: x.getImageData(0, 0, c.width, c.height) };
};
// flood the near-white background from the border; returns mask 1=background
window.flood = (im, thr = 236, chroma = 14) => {
  const { w, h } = im,
    p = im.d.data,
    m = new Uint8Array(w * h),
    q = [];
  const ok = (i) => {
    const r = p[i * 4],
      g = p[i * 4 + 1],
      b = p[i * 4 + 2];
    return Math.min(r, g, b) >= thr && Math.max(r, g, b) - Math.min(r, g, b) <= chroma;
  };
  const push = (i) => {
    if (!m[i] && ok(i)) {
      m[i] = 1;
      q.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (q.length) {
    const i = q.pop(),
      x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  return m;
};
window.comps = (m, w, h, val, min) => {
  const s = new Uint8Array(w * h),
    out = [];
  for (let i = 0; i < w * h; i++) {
    if (s[i] || m[i] !== val) continue;
    let q = [i],
      n = 0,
      x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    s[i] = 1;
    while (q.length) {
      const j = q.pop(),
        x = j % w,
        y = (j / w) | 0;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx,
            Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const k = Y * w + X;
          if (!s[k] && m[k] === val) {
            s[k] = 1;
            q.push(k);
          }
        }
    }
    if (n >= min) out.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1, n]);
  }
  return out;
};
const KEEP = {
  'pieces-sea': [
    [345, 665, 40, 22],
    [377, 740, 32, 42],
  ],
};
const EXTRA = {
  'pieces-sea': [
    [314, 747],
    [313, 762],
    [427, 767],
    [330, 733],
    [378, 734],
    [368, 791],
    [836, 197],
    [427, 415],
  ],
};
window.sheets = {};
window.cutSheet = async (name, url) => {
  const im = await load(url),
    { w, h } = im,
    p = im.d.data,
    m = flood(im);
  const mn = (i) => Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
  const keep = (i) =>
    (KEEP[name] || []).some(([x, y, W, H]) => {
      const X = i % w,
        Y = (i / w) | 0;
      return X >= x && X < x + W && Y >= y && Y < y + H;
    });
  // enclosed gaps: seeds >=228 (components of 10+ px), grown to >=212
  const k = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) k[i] = !m[i] && !keep(i) && mn(i) >= 228 ? 1 : 0;
  const s = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (s[i] || !k[i]) continue;
    const q = [i],
      a = [];
    s[i] = 1;
    while (q.length) {
      const j = q.pop();
      a.push(j);
      for (const d of [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]) {
        const t = j + d;
        if (t >= 0 && t < w * h && !s[t] && k[t]) {
          s[t] = 1;
          q.push(t);
        }
      }
    }
    if (a.length >= 3 && a.some((j) => mn(j) >= 238)) a.forEach((j) => (m[j] = 1));
  }
  // hand-checked gaps: clear light pixels within 7 px of each marked point
  for (const [X, Y] of EXTRA[name] || [])
    for (let y = Y - 7; y <= Y + 7; y++)
      for (let x = X - 7; x <= X + 7; x++) {
        const i = y * w + x;
        if (
          !keep(i) &&
          mn(i) >= 175 &&
          Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) - mn(i) <= 25
        )
          m[i] = 1;
      }
  // grow the background 2 px into remaining near-white, neutral halo pixels
  const ch = (i) => Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) - mn(i);
  for (let r = 0; r < 2; r++) {
    const add = [];
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (
          !m[i] &&
          !keep(i) &&
          mn(i) >= 205 &&
          ch(i) <= 22 &&
          (m[i + 1] || m[i - 1] || m[i + w] || m[i - w])
        )
          add.push(i);
      }
    add.forEach((i) => (m[i] = 1));
  }
  // un-matte a 2 px band: solve C = a*F + (1-a)*white with F = darkest solid neighbour
  const o = new Uint8ClampedArray(p);
  const dist = new Uint8Array(w * h).fill(9);
  for (let i = 0; i < w * h; i++) if (m[i]) dist[i] = 0;
  for (let r = 1; r <= 3; r++)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (dist[i] === 9) {
          for (const d of [1, -1, w, -w])
            if (dist[i + d] === r - 1) {
              dist[i] = r;
              break;
            }
        }
      }
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = y * w + x;
      if (m[i]) {
        o[i * 4 + 3] = 0;
        continue;
      }
      if (dist[i] > 2) continue;
      let b = -1,
        bl = 1e9;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const j = i + dy * w + dx;
          if (m[j] || dist[j] < dist[i]) continue;
          const l = p[j * 4] + p[j * 4 + 1] + p[j * 4 + 2];
          if (l < bl) {
            bl = l;
            b = j;
          }
        }
      if (b < 0) continue;
      let n = 0,
        dn = 0;
      for (let c = 0; c < 3; c++) {
        const f = p[b * 4 + c];
        n += (255 - p[i * 4 + c]) * (255 - f);
        dn += (255 - f) * (255 - f);
      }
      const a = Math.max(0, Math.min(1, n / dn));
      if (dist[i] === 2 && a > 0.55) continue;
      for (let c = 0; c < 3; c++) o[i * 4 + c] = p[b * 4 + c];
      o[i * 4 + 3] = Math.round(a * 255);
    }
  for (let i = 0; i < w * h; i++) if (m[i]) o[i * 4 + 3] = 0;
  // drop detached specks
  {
    const s2 = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (s2[i] || o[i * 4 + 3] < 8) continue;
      const q = [i],
        a = [];
      s2[i] = 1;
      while (q.length) {
        const j = q.pop();
        a.push(j);
        for (const d of [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]) {
          const t = j + d;
          if (t >= 0 && t < w * h && !s2[t] && o[t * 4 + 3] >= 8) {
            s2[t] = 1;
            q.push(t);
          }
        }
      }
      if (a.length < 60) a.forEach((j) => (o[j * 4 + 3] = 0));
    }
  }
  // report leftovers: bright neutral opaque pixels touching transparency
  let left = 0;
  for (let i = w; i < w * (h - 1); i++)
    if (
      o[i * 4 + 3] > 128 &&
      !keep(i) &&
      Math.min(o[i * 4], o[i * 4 + 1], o[i * 4 + 2]) >= 205 &&
      [1, -1, w, -w].some((d) => o[(i + d) * 4 + 3] < 16)
    )
      left++;
  (window.left ??= {})[name] = left;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').putImageData(new ImageData(o, w, h), 0, 0);
  sheets[name] = c;
};
window.crop = (c) => {
  let [x, y, w, h] = c.box;
  const src = sheets[c.sheet];
  const o = document.createElement('canvas'),
    g = o.getContext('2d');
  if (c.kind === 'land' || c.kind === 'sea') {
    const cx = x + w / 2,
      cy = y + h / 2;
    const R = c.kind === 'land' ? (h / 2) * 0.845 : w / 2 - 5.5;
    o.width = Math.ceil(R * 2);
    o.height = Math.ceil(R * Math.sqrt(3));
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.lineTo(o.width / 2 + R * Math.cos(a), o.height / 2 + R * Math.sin(a));
    }
    g.closePath();
    g.clip();
    g.drawImage(src, o.width / 2 - cx, o.height / 2 - cy);
  } else {
    const pad = c.kind === 'cut' ? 2 : 0;
    o.width = w + 2 * pad;
    o.height = h + 2 * pad;
    g.drawImage(src, -x + pad, -y + pad);
  }
  return o;
};
