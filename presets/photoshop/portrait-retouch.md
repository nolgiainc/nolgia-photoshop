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
3. List what you see, with positions: blemishes, shiny patches, red patches,
   stray hairs, marks on the background. Compare the cheeks, the chin and the
   forehead with the neck: where they are redder, they belong in `red`. Tell the
   person the list in two or three lines, with the moles you'll keep, then start.

## Retouch

Fill in `IN` and run it once per photo. Leave a list empty to skip that fix.
Points are `[x, y]` in document pixels.

```js
const IN = {
  e: 0,             // pupil to pupil
  face: [0, 0, 0, 0], // an ellipse inside the hairline: center x, center y, half width, half height
  keepOut: [],      // polygons the skin fixes skip: each eye with its brow, the lips, the nostrils
  spots: [],        // blemishes: [x, y, radius], the radius a third larger than the mark
  shine: [],        // shiny patches, a little larger than the highlight: [x, y, half width, half height, fromX, fromY]; "from" is normal skin close by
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
if (IN.spots.length) { await copy("Blemish removal"); for (let i = 0; i < IN.spots.length; i++) { const [x, y, r] = IN.spots[i]; await oval(x, y, r, r, i > 0); } await soft(e * 0.004); await fill("contentAware"); await mask(); }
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
result = { document: D.name, made, layers: G.layers.map((l) => [l.name, Math.round(l.opacity)]) };
```

Hands, neck and shoulders: put their blemishes in `spots` too. The skin fixes
stay on the face.

## Look again

1. Preview the whole photo first, beside the original. If the person looks
   like someone else, or the skin looks smooth from across the room, lower
   `Smooth skin` before anything else.
2. Then preview at full size: every spot you removed, each cheek, the hair
   edge. Check that:
   - each blemish is gone, with no pale or dark ring. If a trace is left, the
     center was off or the radius too small. Read the position again, on the
     full size preview, and add it as a second `Blemish removal` layer.
   - every mole you promised to keep is there.
   - the pores show. If they don't, take `Smooth skin` down to 10.
   - no hair ends in a hard cut, and nothing of the hairstyle is missing. Paint
     black on the `Stray hairs` mask where it took too much, or hide the layer
     when the background is busy.
3. A set: use the same opacities on every photo, and check the same mark in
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
original, and export a JPG to the Library. Tell the person which marks went,
which moles stayed, and that each fix can be turned down with its layer's
opacity.
