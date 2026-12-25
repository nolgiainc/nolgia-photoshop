---
slug: photoshop-portrait-retouch
name: Retouch a portrait in Photoshop
category: Film assistant
app: photoshop
min_app_version: "25.0"
beta: true
starter_prompt: "Use NOLGIA to retouch the portrait I have open in Photoshop: remove the blemishes and stray hairs, calm the redness and shine, and brighten the eyes a little. Keep the moles, the pores and the shape of the face. Put every fix on its own layer."
---

# Retouch a portrait in Photoshop

Take one portrait, or a set from one shoot, to a finished retouch that still
looks like the person. Blemishes, stray hairs, shine and redness come down,
the eyes lift a little, and the pores stay. Every fix is a layer of its own in
a group called `NOLGIA Retouch`, over the untouched photo.

## What never changes

- The shape of the face, the body, the nose, the lips, the eyes, the hair or
  the clothes. Never use Liquify, and never offer to reshape anything.
- Moles, freckles, scars and lines, unless the person names one to remove. If
  you can't tell a mole from a blemish, ask. The same mark in every photo of a
  set is part of the person; a red or raised one is usually a blemish.
- Skin tone. Redness goes toward the skin around it, never lighter or darker
  overall.

## Ask

1. Which photo or photos (default: the open document).
2. How far: natural (default), lighter, or stronger. Lighter and stronger
   change only the layer opacities at the end.
3. Any mark to keep or remove that they already know about.
4. Color: leave it (default), or a light correction in a group of its own.

## Look before you touch anything

1. Preview the whole photo, then the face as an area, then each part at full
   size: forehead, each cheek, nose, chin and jaw, neck, the hair edge, the
   background. A preview is smaller than the document: turn every position you
   read into document pixels before you use it (area left + x × area width ÷
   preview width, and the same for y).
2. Measure `e`, the distance between the two pupils in document pixels. Every
   size below is a share of it, so the same steps fit a close portrait and a
   full length photo.
3. Run the measuring step below. It returns `spots`, up to 16 places that stand
   out from the skin on every side of them, strongest first, as `[x, y, radius,
   strength]`, and `shine`, the bright patches, in the form the retouch takes.
   The photo is not changed. It also opens a sheet called `NOLGIA spots` that
   shows each place close up, 8 to a row in the order of the list.
4. Preview the sheet once and give every tile an answer: blemish, mole or
   freckle, or the shape of the face (the side of the nose, a corner of the
   mouth, the jaw line, an ear). The list has all three on purpose. A soft pink
   bump is easy to miss in a preview of the whole cheek, and clear on the sheet.
   Then close the sheet, which also brings the photo back to the front:
   `for (const d of [...app.documents]) if (d.name.startsWith("NOLGIA spots")) await d.closeWithoutSaving();`
   Add the marks you saw yourself that are not on the list, most often close to
   the hair.
   The last row of the sheet is larger: both sides of the forehead, both cheeks
   and the chin. Answer two questions for each of the five: is there a bright
   patch, and is the skin redder than the neck? Every yes goes in `shine` or in
   `red`.
5. List the rest, with positions: red patches, stray hairs, marks on the
   background, and any bright glint right at the hairline, which the measuring
   step leaves out: add it to `shine`. Compare the cheeks, the chin and the forehead with the neck:
   where they are redder, they belong in `red`. Tell the person the list in two
   or three lines, with the moles you'll keep, then start.

```js
const IN = {
  e: 0,             // pupil to pupil
  face: [0, 0, 0, 0], // the whole face, hairline to chin: center x, center y, half width, half height
  keepOut: [],      // polygons: each eye with its brow, the lips, the nostrils
};
const ps = require("photoshop"), D = app.activeDocument, k = 160 / IN.e, [fx, fy, fa, fb] = IN.face;
if (!(IN.e > 20)) throw new Error("Measure e first.");
const B = { left: Math.max(0, Math.round(fx - fa * 1.2)), top: Math.max(0, Math.round(fy - fb * 1.2)), right: Math.min(D.width, Math.round(fx + fa * 1.2)), bottom: Math.min(D.height, Math.round(fy + fb * 1.2)) };
const shot = await ps.imaging.getPixels({ documentID: D.id, sourceBounds: B, targetSize: { width: Math.round((B.right - B.left) * k), height: Math.round((B.bottom - B.top) * k) }, componentSize: 8, colorSpace: "RGB" });
const w = shot.imageData.width, h = shot.imageData.height, n = shot.imageData.components, d = await shot.imageData.getData(); shot.imageData.dispose();
const s = w / (B.right - B.left), N = w * h, red = new Float32Array(N), lum = new Float32Array(N), ok = new Uint8Array(N), V = new Float32Array(N), e = IN.e * s;
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const skip = IN.keepOut.map((P) => { const X = P.reduce((t, p) => t + p[0], 0) / P.length, Y = P.reduce((t, p) => t + p[1], 0) / P.length; return P.map(([x, y]) => { const g = 1 + (0.07 * IN.e) / (Math.hypot(x - X, y - Y) || 1); return [(X + (x - X) * g - B.left) * s, (Y + (y - Y) * g - B.top) * s]; }); });
const light = [], bad = [];
for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
  const r = d[i * n], g = d[i * n + 1]; lum[i] = 0.3 * r + 0.59 * g + 0.11 * d[i * n + 2]; red[i] = (r - g) * 100 / (lum[i] + 20);
  if (Math.hypot((x / s + B.left - fx) / fa, (y / s + B.top - fy) / fb) < 1.2 && !skip.some((P) => inside(P, x, y))) { ok[i] = 1; if (i % 7 === 0) light.push(lum[i]); }
}
light.sort((p, q) => p - q); const mid = light[light.length >> 1], c = Math.round(e * 0.025), m = Math.round(e * 0.03);
for (let y = c + 1; y < h - c; y++) for (let x = c + 1; x < w - c; x++) { // hair and deep shadow are not skin
  const i = y * w + x; if (!ok[i]) continue; let g = 0; for (let j = -c; j <= c; j++) g += Math.abs(lum[i + j] - lum[i + j - 1]) + Math.abs(lum[i + j * w] - lum[i + j * w - w]);
  if (lum[i] < mid * 0.55 || g / (4 * c + 2) > mid * 0.085) bad.push([x, y]);
}
for (const [x, y] of bad) for (let j = Math.max(0, y - m); j <= Math.min(h - 1, y + m); j++) ok.fill(0, j * w + Math.max(0, x - m), j * w + Math.min(w, x + m + 1));
const sums = (v) => { const S = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) { r += ok[y * w + x] * (v ? v[y * w + x] : 1); S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r; } return S; };
const box = (S, x, y, r) => { const l = Math.max(0, x - r), t = Math.max(0, y - r), R = Math.min(w, x + r + 1), b = Math.min(h, y + r + 1); return S[b * (w + 1) + R] - S[t * (w + 1) + R] - S[b * (w + 1) + l] + S[t * (w + 1) + l]; };
const SR = sums(red), SL = sums(lum), SK = sums(null), hits = [];
for (const f of [0.012, 0.018, 0.027, 0.04, 0.058]) { // a mark stands out from the skin on every side of it
  const r = Math.max(1, Math.round(e * f)), q = Math.max(3, Math.round(r * 2.5)), g = Math.round(q * 0.71), full = (2 * r + 1) ** 2; V.fill(0);
  for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
    const i = y * w + x, a = ok[i] ? box(SK, x, y, r) : 0; if (a < 0.8 * full) continue; const r0 = box(SR, x, y, r) / a, l0 = box(SL, x, y, r) / a, v = [];
    for (const [dx, dy] of [[q, 0], [g, g], [0, q], [-g, g], [-q, 0], [-g, -g], [0, -q], [g, -g]]) { const X = x + dx, Y = y + dy, z = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : box(SK, X, Y, r); if (z >= 0.5 * full) v.push(r0 - box(SR, X, Y, r) / z + 45 * (box(SL, X, Y, r) / z - l0) / (l0 + 20)); }
    if (v.length < (f > 0.03 ? 8 : 6)) continue; v.sort((p, q) => p - q); if (v[0] > 0) V[i] = v[0] * 0.85 + v[v.length >> 1] * 0.15;
  }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const v = V[y * w + x]; if (v < 0.4) continue; let peak = true; for (let j = -2; j <= 2; j++) for (let l = -2; l <= 2; l++) if (V[(y + j) * w + x + l] > v) peak = false; if (peak) hits.push({ x, y, r: r * 1.6, score: v * Math.sqrt(r / e) * 10 }); }
}
hits.sort((p, q) => q.score - p.score); const list = [];
for (const t of hits) if (list.length < 16 && list.every((o) => Math.hypot(o.x - t.x, o.y - t.y) > Math.max(o.r, t.r) * 1.3)) list.push(t);
const out = (x, y) => [Math.round(x / s + B.left), Math.round(y / s + B.top)], z = Math.max(4, Math.round(e * 0.07)), cells = [];
for (let y = z; y < h - z; y += z) for (let x = z; x < w - z; x += z) { const a = box(SK, x, y, z >> 1); if (a > 0.6 * (2 * (z >> 1) + 1) ** 2 && Math.hypot((x / s + B.left - fx) / fa, (y / s + B.top - fy) / fb) < 1.05) cells.push({ x, y, l: box(SL, x, y, z >> 1) / a}); }
const ml = cells.map((q) => q.l).sort((p, q) => p - q)[cells.length >> 1] || 0;
const patches = (test, least) => { const left = new Set(cells.filter(test)), groups = []; while (left.size) { const q = [left.values().next().value]; left.delete(q[0]); for (let i = 0; i < q.length; i++) for (const t of left) if (Math.abs(t.x - q[i].x) <= z && Math.abs(t.y - q[i].y) <= z) { left.delete(t); q.push(t); } if (q.length >= least) groups.push(q); } return groups.sort((p, q) => q.length - p.length).slice(0, 6).map((q) => { const X = q.reduce((t, p) => t + p.x, 0) / q.length, Y = q.reduce((t, p) => t + p.y, 0) / q.length, dev = (key, c) => Math.sqrt(q.reduce((t, p) => t + (p[key] - c) ** 2, 0) / q.length) * 1.9 + z * 0.6; return { x: X, y: Y, a: dev("x", X), b: dev("y", Y) }; }); };
const shine = patches((q) => q.l > ml * 1.15, 3).map((p) => { const near = cells.filter((q) => Math.abs(q.l - ml) < ml * 0.07 && Math.hypot((q.x - p.x) / p.a, (q.y - p.y) / p.b) > 1.3).sort((q, t) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(t.x - p.x, t.y - p.y))[0]; return near && [...out(p.x, p.y), Math.round(p.a / s), Math.round(p.b / s), ...out(near.x, near.y)]; }).filter(Boolean);
const spots = list.map((t) => [...out(t.x, t.y), Math.round(t.r / s), Math.round(t.score * 10) / 10]);
// a sheet of the places close up, 8 to a row in the order of the list, in a document of its own
const q = Math.round(Math.min(IN.e * 0.18, D.width / 2, D.height / 2)), tiles = [];
for (const [x, y] of spots) { const l = Math.min(Math.max(0, x - q), D.width - 2 * q), u = Math.min(Math.max(0, y - q), D.height - 2 * q); tiles.push(await ps.imaging.getPixels({ documentID: D.id, sourceBounds: { left: l, top: u, right: l + 2 * q, bottom: u + 2 * q }, targetSize: { width: 236, height: 236 }, componentSize: 8, colorSpace: "RGB" })); }
const rows = Math.ceil(tiles.length / 8), H = Math.round(Math.min(Math.max(fa, fb * 0.6) * 0.62, D.width / 2, D.height / 2)); // then both sides of the forehead, both cheeks and the chin, larger
for (const [X, Y] of [[fx - fa * 0.45, fy - fb * 0.62], [fx + fa * 0.45, fy - fb * 0.62], [fx - fa * 0.5, fy + fb * 0.15], [fx + fa * 0.5, fy + fb * 0.15], [fx, fy + fb * 0.85]]) { const l = Math.round(Math.min(Math.max(0, X - H), D.width - 2 * H)), u = Math.round(Math.min(Math.max(0, Y - H), D.height - 2 * H)); tiles.push(await ps.imaging.getPixels({ documentID: D.id, sourceBounds: { left: l, top: u, right: l + 2 * H, bottom: u + 2 * H }, targetSize: { width: 380, height: 380 }, componentSize: 8, colorSpace: "RGB" })); }
await app.documents.add({ name: "NOLGIA spots", width: 1920, height: 240 * rows + 384, resolution: 72, mode: "RGBColorMode", fill: "white" });
const S = app.activeDocument; if (S.id === D.id) throw new Error("The sheet did not open.");
for (let a = 0; a < tiles.length; a++) { const b = a - spots.length; await ps.imaging.putPixels({ documentID: S.id, layerID: S.layers[0].id, imageData: tiles[a].imageData, replace: false, targetBounds: b < 0 ? { left: (a % 8) * 240 + 2, top: Math.floor(a / 8) * 240 + 2 } : { left: b * 384 + 2, top: rows * 240 + 2 } }); tiles[a].imageData.dispose(); }
result = { spots, shine };
```

## Build

Fill in `IN` and run it once per photo. Leave a list empty to skip that fix.
Points are `[x, y]` in document pixels.

```js
const IN = {
  e: 0,             // pupil to pupil
  face: [0, 0, 0, 0], // an ellipse inside the hairline: center x, center y, half width, half height
  keepOut: [],      // the same polygons as in the measuring step
  spots: [],        // the blemishes you chose, as the list gives them: [x, y, radius]. The step finds the middle and the edge of each mark itself
  shine: [],        // the measured patches, without any that is only the light side of the nose: [x, y, half width, half height, fromX, fromY]; "from" is normal skin close by
  red: [],          // polygons around red patches, never the lips
  eyes: [],         // a polygon inside the lids of each eye
  features: [],     // polygons around the eyes, brows and lips, to sharpen
  hair: true,       // stray hairs against a plain background
  background: [],   // polygons around marks on the background, a little larger than the mark
};
const ps = require("photoshop"), C = constants, D = app.activeDocument, e = IN.e;
if (!(e > 20)) throw new Error("Measure e first.");
const px = (v) => ({ _unit: "pixelsUnit", _value: v }), pct = (v) => ({ _unit: "percentUnit", _value: v });
const poly = (P) => ({ _obj: "polygon", points: P.map(([x, y]) => ({ _obj: "paint", horizontal: px(x), vertical: px(y) })) });
const sel = { _ref: "channel", _property: "selection" };
const pick = (l) => play([{ _obj: "select", _target: [{ _ref: "layer", _id: l.id }], makeVisible: false }]);
const none = () => play([{ _obj: "set", _target: [sel], to: { _enum: "ordinal", _value: "none" } }]);
const polys = async (list) => { for (let i = 0; i < list.length; i++) await play([{ _obj: i ? "addTo" : "set", _target: [sel], to: poly(list[i]), antiAlias: true }]); };
const oval = (x, y, a, b, add) => D.selection.selectEllipse({ left: x - a, top: y - b, right: x + a, bottom: y + b }, add ? C.SelectionType.EXTEND : C.SelectionType.REPLACE);
const soft = (r) => play([{ _obj: "feather", radius: px(Math.max(1, r)), selectionModifyEffectAtCanvasBounds: false }]);
const mask = async () => { await play([{ _obj: "make", new: { _class: "channel" }, at: { _ref: "channel", _enum: "channel", _value: "mask" }, using: { _enum: "userMaskEnabled", _value: "revealSelection" } }]); await none(); };
const fill = (using, color) => play([{ _obj: "fill", using: { _enum: "fillContents", _value: using }, ...(color ? { color: { _obj: "RGBColor", red: color[0], grain: color[1], blue: color[2] } } : { contentAwareColorAdaptationFill: true }), opacity: pct(100), mode: { _enum: "blendMode", _value: "normal" } }]);
const skin = async () => { const [x, y, a, b] = IN.face; await oval(x, y, a, b); for (const P of IN.keepOut) await play([{ _obj: "subtractFrom", _target: [sel], to: poly(P), antiAlias: true }]); };
const base = D.backgroundLayer || D.layers[D.layers.length - 1], made = [];
await none(); await pick(D.layers[0]);
const G = await D.createLayerGroup({ name: "NOLGIA Retouch" });
let top = null; // the highest pixel layer so far
// a copy of the photo with the pixel fixes so far, placed above them
const copy = async (name) => {
  let L;
  if (!top) L = await base.duplicate(G, C.ElementPlacement.PLACEINSIDE, name);
  else { const off = D.layers.filter((l) => l.id !== G.id && l.id !== base.id && l.visible); for (const l of off) l.visible = false; await pick(top); await play([{ _obj: "mergeVisible", duplicate: true }]); L = D.activeLayers[0]; L.name = name; for (const l of off) l.visible = true; }
  await pick(L); top = L; made.push(name); return L;
};
const near = async (x, y) => { // the average color of a small patch of the photo
  const r = Math.max(3, Math.round(e * 0.03)), i = await ps.imaging.getPixels({ documentID: D.id, layerID: base.id, sourceBounds: { left: Math.round(x - r), top: Math.round(y - r), right: Math.round(x + r), bottom: Math.round(y + r) }, componentSize: 8, colorSpace: "RGB" });
  const d = await i.imageData.getData(), n = i.imageData.components, s = [0, 0, 0]; for (let k = 0; k < d.length; k += n) for (let c = 0; c < 3; c++) s[c] += d[k + c]; i.imageData.dispose(); return s.map((v) => v / (d.length / n));
};
if (IN.background.length) { await copy("Background clean up"); for (const P of IN.background) { await polys([P]); await fill("contentAware"); } await polys(IN.background); await soft(e * 0.005); await mask(); }
// where a mark ends: pixels d (n parts each, w wide, h high), a point inside the mark (cx, cy), the size it was given (r) and e
const edge = (d, n, w, h, cx, cy, r, e) => {
  const st = Math.max(1, e * 0.006), far = Math.round((e * 0.15) / st), med = (v) => [...v].sort((p, q) => p - q)[v.length >> 1];
  const at = (x, y) => { const i = (Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))) * n, l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; return [((d[i] - d[i + 1]) * 100) / (l + 20), l]; };
  const read = (x0, y0) => { // rings around the point, 16 directions each; the median lets a neighbor or a hair pass
    const g = Array.from({ length: far + 1 }, (_, k) => Array.from({ length: 16 }, (_, a) => { let p = 0, q = 0; for (let t = 0; t < 4; t++) for (let u = 0; u < 3; u++) { const an = ((a + t / 4) * Math.PI) / 8, z = Math.max(0, k + u / 3 - 0.33) * st, v = at(x0 + z * Math.cos(an), y0 + z * Math.sin(an)); p += v[0] / 12; q += v[1] / 12; } return [p, q]; }));
    const from = Math.min(far - 3, Math.round((r * 1.8) / st)), l1 = med(g.slice(from, from + 4).flat().map((v) => v[1])), skin = (v) => v[1] > l1 * 0.75 && v[1] < l1 * 1.3;
    let wall = far + 1; for (let k = far; k > r / st; k--) if (g[k].filter((v) => !skin(v)).length >= 3) wall = k; // hair, or the end of the face
    const b = g.slice(Math.max(1, Math.min(wall - 3, Math.round(far * 0.66))), Math.max(4, wall)).flat().filter(skin), r0 = med(b.map((v) => v[0])), l0 = med(b.map((v) => v[1]));
    return { r0, l0, wall, v: g.map((R) => med(R.map(([p, q]) => p - r0 + (45 * (l0 - q)) / (l0 + 20)))) }; };
  let x = cx, y = cy, m = read(x, y); const top = (v) => Math.max(...v.slice(0, Math.max(1, Math.round((r * 1.5) / st)) + 1));
  const c0 = top(m.v), R = Math.min(m.wall * st, e * 0.06, Math.max(r * 1.6, e * 0.035)); let X = 0, Y = 0, W = 0; // the middle of the mark, not the point read off a preview
  if (c0 > 0) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j < R * R) { const [p, q] = at(cx + i, cy + j), v = p - m.r0 + (45 * (m.l0 - q)) / (m.l0 + 20); if (v > c0 * 0.4) { X += i * v; Y += j * v; W += v; } }
  if (W) { x += X / W; y += Y / W; m = read(x, y); }
  const c = top(m.v), end = Math.min(m.wall, Math.round(far * 0.66)); let k = m.v.indexOf(c); while (k < end && m.v[k] > Math.max(0.4, c * 0.15)) k++;
  const g = k < end ? k * st * 1.15 + e * 0.008 : r * 1.5; // no clear end: a little more than it was given
  return [Math.round(x), Math.round(y), Math.round(Math.max(Math.min(r, m.wall * st), Math.min(g, (m.wall - 1) * st, e * 0.09)))];
};
const patch = async (L, x, y) => { // the pixels around a point, at full size
  const q = Math.round(e * 0.2), l = Math.max(0, Math.round(x - q)), u = Math.max(0, Math.round(y - q)), i = await ps.imaging.getPixels({ documentID: D.id, layerID: L.id, sourceBounds: { left: l, top: u, right: Math.min(D.width, Math.round(x + q)), bottom: Math.min(D.height, Math.round(y + q)) }, componentSize: 8, colorSpace: "RGB" });
  const o = { l, u, d: await i.imageData.getData(), n: i.imageData.components, w: i.imageData.width, h: i.imageData.height }; i.imageData.dispose(); return o;
};
const stands = (o, x, y, r) => { // how far the middle is from the skin around it, 16 directions and their median, so hair or the jaw line on one side does not count
  const S = Array.from({ length: 17 }, () => [0, 0, 0, 0]), med = (v) => v.sort((p, q) => p - q)[v.length >> 1];
  for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const X = i + o.l - x, Y = j + o.u - y, z = Math.hypot(X, Y) / r, t = z < 0.55 ? S[16] : z > 1.15 && z < 1.6 ? S[Math.floor(((Math.atan2(Y, X) / Math.PI + 1) * 8) % 16)] : null; if (t) { const k = (j * o.w + i) * o.n; t[0] += o.d[k]; t[1] += o.d[k + 1]; t[2] += o.d[k + 2]; t[3]++; } }
  return Math.hypot(...[0, 1, 2].map((c) => S[16][c] / (S[16][3] || 1) - med(S.slice(0, 16).filter((t) => t[3]).map((t) => t[c] / t[3]))));
};
let spots = [];
if (IN.spots.length) {
  for (const [x, y, r] of IN.spots) { const o = await patch(base, x, y), [X, Y, R] = edge(o.d, o.n, o.w, o.h, x - o.l, y - o.u, r, e); spots.push({ x: X + o.l, y: Y + o.u, r: Math.max(R, Math.round(e * 0.012)) }); }
  for (const t of spots) t.r0 = t.r;
  const L = await copy("Blemish removal"), ovals = async (list) => { for (let i = 0; i < list.length; i++) await oval(list[i].x, list[i].y, list[i].r, list[i].r, i > 0); await soft(e * 0.004); };
  for (const t of spots) t.was = stands(await patch(base, t.x, t.y), t.x, t.y, t.r0);
  let todo = spots; for (let go = 0; todo.length && go < 3; go++) { // fill, look at what is left of each mark, and go a little wider where one still shows
    if (go) for (const t of todo) t.r = Math.round(t.r * 1.2); await ovals(todo); await fill("contentAware"); await none();
    for (const t of todo) { t.now = stands(await patch(L, t.x, t.y), t.x, t.y, t.r0); t.gone = t.now <= Math.max(5, t.was * 0.3); } todo = todo.filter((t) => !t.gone);
  }
  await ovals(spots); await mask();
}
const clean = top;
{ const L = await copy("Smooth skin"); await play([{ _obj: "invert" }]); await play([{ _obj: "highPass", radius: px(Math.max(4, e * 0.04)) }]); await play([{ _obj: "gaussianBlur", radius: px(Math.max(1, e * 0.008)) }]); L.blendMode = C.BlendMode.LINEARLIGHT; L.opacity = 18; await skin(); await soft(e * 0.06); await mask(); }
if (IN.hair) { await copy("Stray hairs"); const L = top; await play([{ _obj: "median", radius: px(Math.max(8, Math.round(e * 0.05))) }]); await pick(base); await play([{ _obj: "autoCutout", sampleAllLayers: false }]); await pick(L);
  await play([{ _obj: "expand", by: px(Math.max(3, Math.round(e * 0.018))), selectionModifyEffectAtCanvasBounds: false }]); await soft(e * 0.012); await play([{ _obj: "inverse" }]);
  const [x, y] = IN.face, ring = Array.from({ length: 40 }, (_, i) => [x + 3.3 * e * Math.cos(i * Math.PI / 20), y + 0.3 * e + 4.6 * e * Math.sin(i * Math.PI / 20)]); await play([{ _obj: "intersectWith", _target: [sel], to: poly(ring), antiAlias: true }]); await mask(); }
if (IN.features.length) { const L = await copy("Sharpen eyes, brows and lips"); await play([{ _obj: "highPass", radius: px(Math.max(1.2, e * 0.006)) }]); L.blendMode = C.BlendMode.OVERLAY; L.opacity = 55; await polys(IN.features); await soft(e * 0.02); await mask(); }
{ // the pores back on top: the fine detail of the photo with only its blemishes gone
  const L = await (clean || base).duplicate(G, C.ElementPlacement.PLACEINSIDE, "Skin texture"); if (clean) { const off = G.layers.filter((l) => l.id !== L.id && l.id !== clean.id && l.visible); for (const l of off) l.visible = false; await L.delete(); await pick(clean); await play([{ _obj: "mergeVisible", duplicate: true }]); for (const l of off) l.visible = true; }
  const T = D.activeLayers[0]; T.name = "Skin texture"; await pick(T); await play([{ _obj: "highPass", radius: px(Math.max(1, e * 0.0055)) }]); T.blendMode = C.BlendMode.OVERLAY; T.opacity = 45; await skin(); await soft(e * 0.03); await mask(); await T.move(G.layers[0], C.ElementPlacement.PLACEBEFORE); made.push(T.name); }
const adjust = async (name, type, choose) => { await pick(G.layers[0]); await choose(); await play([{ _obj: "make", _target: [{ _ref: "adjustmentLayer" }], using: { _obj: "adjustmentLayer", name, type } }]); await none(); made.push(name); };
if (IN.shine.length) { await pick(G.layers[0]); await play([{ _obj: "make", _target: [{ _ref: "layer" }], using: { _obj: "layer", name: "Reduce shine" } }]); const L = D.activeLayers[0]; for (const [x, y, a, b, fx, fy] of IN.shine) { const c = await near(fx, fy); await pick(L); await oval(x, y, a, b); await soft(Math.min(a, b) * 0.45); await fill("color", c); } await none(); L.blendMode = C.BlendMode.DARKEN; L.opacity = 50; made.push(L.name); }
if (IN.red.length) await adjust("Calm redness", { _obj: "selectiveColor", method: { _enum: "correctionMethod", _value: "relative" }, colorCorrection: [{ _obj: "colorCorrection", colors: { _enum: "colors", _value: "radius" }, cyan: pct(15), magenta: pct(-10), yellowColor: pct(0), black: pct(0) }] }, async () => { await polys(IN.red); await soft(e * 0.05); });
if (IN.eyes.length) await adjust("Brighter eyes", { _obj: "curves", presetKind: { _enum: "presetKindType", _value: "presetKindCustom" }, adjustment: [{ _obj: "curvesAdjustment", channel: { _ref: "channel", _enum: "channel", _value: "composite" }, curve: [[0, 0], [70, 78], [150, 168], [255, 255]].map(([h, v]) => ({ _obj: "paint", horizontal: h, vertical: v })) }] }, async () => { await polys(IN.eyes); await soft(e * 0.012); });
result = { document: D.name, made, layers: G.layers.map((l) => [l.name, Math.round(l.opacity)]), spots: spots.map((t) => ({ at: [t.x, t.y], radius: t.r, before: Math.round(t.was), after: Math.round(t.now), gone: t.gone })) };
```

Hands, neck and shoulders: put their blemishes in `spots` too. The skin fixes
stay on the face.

## Check

1. Preview the whole photo first, beside the original. If the person looks
   like someone else, or the skin looks smooth from across the room, lower
   `Smooth skin` before anything else.
2. Run the measuring step again with the same numbers, and close its sheet. A
   blemish you removed is off the list now or far weaker. If a place you called
   a blemish is still there with about the same strength, it was missed: fix it
   before you go on.
3. Then preview at full size: every spot you removed, each cheek, the hair
   edge. Check that:
   - each blemish is gone, with no pale or dark ring. The result of the step
     says so too: `spots` gives how far each mark stood out from the skin
     `before` and `after`, and `gone` is true or false. For every false, read the position again on the full size
     preview, delete the `NOLGIA Retouch` group, and run the step once more with
     that position.
     Never tell the person a mark is gone while it says false.
   - every mole you promised to keep is there.
   - the pores show. If they don't, take `Smooth skin` down to 10.
   - no hair ends in a hard cut, and nothing of the hairstyle is missing. Paint
     black on the `Stray hairs` mask where it took too much, or hide the layer
     when the background is busy.
4. A set: use the same opacities on every photo, and check the same mark in
   each one.

Lighter: `Smooth skin` 10, `Reduce shine` 30, `Skin texture` 45. Stronger:
`Smooth skin` 28, `Reduce shine` 65. Never above 35 for `Smooth skin`.

## Color, when they want it

A second group, `NOLGIA Grade`, above the retouch: a Curves layer for white
balance (a gray or black in the photo tells you the cast), then Hue/Saturation
at about -7 when the skin is too orange. Check that the blacks stay neutral.
A film look goes on last, at 40 to 50% opacity, and only if they ask.

## Deliver

Save a layered PSD beside the photo (`<name>_NOLGIA.psd`), never over the
original. When the photo is a JPEG, save the PSD as a copy, as the rules under
Finishing say, or Photoshop stops on a notice. Then export a JPG to the
Library. Tell the person which marks went, which moles stayed, and that each
fix can be turned down with its layer's opacity.
