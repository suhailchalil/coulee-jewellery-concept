# Coulée: fine jewellery concept site

A concept website for a fictional fine jewellery atelier, made by Tomato Studio
as a portfolio piece and as the subject of a Buzz-style reel. Coulée is not a
real shop; the footer says so.

## Run it

```
python tools/serve.py 4741
```

Then open http://localhost:4741. The server supports byte ranges and turns
caching off, so video seeking and edits work while developing.

## What's on the page

Built on what makes Buzz Interactive's viral site reels work: one object
carries you into each next scene, big moving type, a drawn process, a 3D
carousel, and one bold colour (molten gold) that fills the screen.

1. **The pour** (black, pinned): "Coulée" in giant letters filled with moving
   liquid gold, the pour film showing through. Scrolling zooms through the
   "l" into the film, then the pool of gold glows and floods the screen.
2. **1,064°C** (gold, pinned): the melting point, then "Poured by hand" and
   "Signed inside" slide past in huge type while pieces float up over them.
   A gold ring grows until you fly through it into black.
3. **The Solitaire** (black, pinned): 72 transparent frames of the ring drawn
   to a canvas, one full turn. Lines draw out to the stone, claws, band and
   gold.
4. **Atelier** (black, pinned): the workshop photo zooms; the desk lamp's
   light spreads until the screen is cream.
5. **Process** (cream, pinned): a gold line drawing of six steps (melt, cast,
   shape, set, polish, box) draws itself as it pans past; a drop of gold
   travels along the bench and becomes a ring. The box lid closes to black.
6. **Collection** (black, pinned): a tilted 3D carousel of seven pieces that
   turns and rests on each one as you scroll.
7. **Worn** (black, pinned): the necklace photo opens out of an arch.
8. **Promise** (cream, pinned): a sentence fills in word by word with small
   pictures popping in between the words.
9. **Visit**: booking form with chips (boutique or video call, piece, day,
   time). No backend: it shows a confirmation only.
10. **Footer**: the name in gold, and the line saying it is a concept.

All scroll effects are CSS variables set from `site/app.js`. With reduced
motion on, nothing is pinned and every scene shows its finished state.

## Files

- `site/`: the website (`index.html`, `style.css`, `app.js`, `assets/`)
- `raw/stills/`: the generated stills (Higgsfield, Seedream 5.5), including
  `piece-1` to `piece-4`, the product photos for the carousel
- `raw/clip-gold-pour.mp4`, `raw/clip-ring-turn.mp4`: the generated clips
  (Kling 3.0)
- `raw/clip-ring-cutout.mp4`: the ring with its background removed, on black
- `raw/ring-turn-alpha.mov`: ProRes 4444 with alpha, for editing the reel
- `raw/stills/indian-style-unused/`: the first direction, not used
- `tools/encode-clips.sh`: re-creates everything in `site/assets/` from `raw/`

Fonts: Gloock and Jost, from Google Fonts.
