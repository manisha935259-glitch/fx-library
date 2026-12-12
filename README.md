# fx-library

Reusable Remotion (React + TypeScript) FX library: transitions, masks, overlays,
motion graphics, and full scene templates — all made with code (CSS, SVG,
canvas, React). No external image/video/audio files, no paid services.

> Status: **Part 5.5 done** — 20 camera-move engines for single photos/clips are registered, sampled, previewed, and included in the font/text-test workflow.
> Part 5.6 adds sequences; Parts 6–7 add templates and the catalog.

## Quick start (GitHub Actions / any machine with Node 18+)

```bash
npm install
npm run build      # strict TypeScript check (must pass with no errors)
npm run count      # variant counts per category
npm run check:motion # sample transition/mask/overlay/motion animation + long-text bounds
npm run still      # render 1 test still to out/test-still.png
npm run dev        # open Remotion Studio in the browser
```

## Folder structure

```
src/fx/core/        types, seeded random, easing, registry, pick()   (Part 1)
src/fx/transitions/ 31 transition engines + params                     (Part 2)
src/fx/masks/       22 distinct CSS mask engines + params              (Part 3)
src/fx/overlays/    30 translucent CSS/SVG overlay engines + params   (Part 4)
src/fx/motion/      30 parametric motion-graphics engines (Part 5)
src/fx/camera/      20 camera moves for one photo/clip (Part 5.5)
src/fx/templates/   full scene templates combining the above          (Part 6)
src/fx/index.ts     exports everything
scripts/            count.ts, build-catalog.ts
catalog/            catalog.json (generated, Part 7)
.github/workflows/  preview.yml (Part 7)
```

## How it works (design)

- Each **engine** has an `id`, `category`, `name`, a params schema (allowed
  values or a numeric range with steps), and a `render` function.
- A **variant** = engine id + param values. Variant ID format:
  `<engine>-<number>`, e.g. `wipe-00421`. The number maps to one exact param
  combination (mixed-radix indexing), so the same ID always gives the same
  result.
- Helpers (Part 1): `getVariant(id)`, `pickVariant(category, seed)`,
  `listVariants(category)`, `countVariants(category)`.
- Seeded random is deterministic: same seed = same result.
- `npm run count` prints variants per category and in total. This is how we
  check we reach lakhs (100,000+).

## Core API (Part 1)

```ts
import {getVariant, pickVariant, listVariants, countVariants} from './src/fx/index';

// One exact variant by id — always the same params:
const v = getVariant('fade-00123');
console.log(v.id, v.params); // fade-00123 {easing: ..., color: ..., blur: ...}

// One random variant from a category — same seed always picks the same one:
const a = pickVariant('transitions', 'my-seed');
const b = pickVariant('transitions', 'my-seed');
console.log(a.id === b.id); // true

// Counts:
console.log(countVariants('transitions')); // 56512 (31 engines in Part 2)
console.log(listVariants('transitions').length); // same as countVariants
```

- `src/fx/core/types.ts` — `Category`, `ParamDef`, `Engine`, `Variant`
- `src/fx/core/random.ts` — `createRng(seed)`, `hashSeed`, `randomInt`, `pickOne`
- `src/fx/core/easing.ts` — 31 easings + `applyEasing(name, t)`
- `src/fx/core/registry.ts` — `registerEngine`, `getVariant`, `pickVariant`,
  `listVariants`, `countVariants`, `countTotalVariants`, mixed-radix
  `decodeVariantIndex` / `encodeVariantIndex`
- `src/fx/transitions/fade.tsx` — sample engine: 10 easings × 8 colours ×
  5 blur steps = 400 variants (`fade-00000` … `fade-00399`)

## Part 2.5 preview workflow

The manual GitHub Actions workflow **Preview FX variants** accepts a registered category, mode, seed, and optional engine. The default `pages` mode renders a separate 1080-pixel-wide PNG for every engine, with four large progress frames (0/33/66/100%), its engine name, variant ID, and parameters; `out/pages/index.md` indexes pages named in engine order. Enter an engine ID or name in `pages` mode to render six repeatable variants of only that engine. `clips` makes one muted 640×360, three-second MP4 per engine by default; `clips_per_engine` accepts 1–3 and the estimated render time is printed before encoding. The `limit` input caps pages or clips to the first N outputs (`0` means all). `pages` begins with a checked `00-selftest.png`; every page, contact-sheet raster, and three clip thumbnails per MP4 get a unique-colour/luminance blank check, and any BLANK output fails the workflow and is listed in the run Summary. `contact` preserves the compact SVG sheet. The CLI `text-test` mode remains available for Hindi/Latin text coverage. Transitions and masks use the same A/B scenes as the earlier previews; overlays and motion use Scene A; camera previews use the detailed, asymmetric test photograph scene. Camera audit renders reveal uncovered edges against hot pink while the contact-sheet background stays neutral. The workflow's category input accepts registry values without a static dropdown so future registered categories can use the same modes. From a Node environment, run:

```bash
npm run preview -- --category transitions --mode pages --seed 1
npm run preview -- --category camera --mode clips --clips-per-engine 1 --seed 1
npm run preview -- --category transitions --mode pages --engine fade
```

`contact` writes source stills under `out/preview/tiles/` and `out/contact-sheet.svg`; `pages` writes only the ordered PNGs and `index.md` under `out/pages/`; `clips` writes only MP4s under `out/clips/`. Each workflow artifact contains only the selected category and mode output. `out` is cleaned at the start of the workflow and by the renderer itself. Actions runs seeded samples for overlays, motion, and camera categories, rendering paired real PNG pixels at 480×270; each audit defaults to 60 samples per engine, configurable from 1 to 250 with `audit_per_engine`. A seed makes engine samples repeatable. Overlay and motion reports list visible, invisible, too-strong, and OK results. Their sampled graphics are compared at 25%, 50%, and 75% against the same colourful A-scene without the effect, and count as visible if the 0.35% mean normalized RGB threshold passes OR at least four 16×16 blocks each have 4% of pixels changed by 6% or more. Camera reports list per-engine STATIC, EDGE-GAP, and OK totals: STATIC requires both 25↔50 and 25↔75 mean RGB differences to be below 1.2%, and EDGE-GAP means any hot-pink pixel at 0%, 10%, …, 100%. Camera engines fail above 10% STATIC or 2% EDGE-GAP. Every category audit writes its table to the GitHub Actions Summary; camera includes STATIC/EDGE-GAP/OK counts and per-engine min/median/max measured Δ25–75, while overlays/motion include visibility results and temporal-difference ranges. Each audit summary also lists the five lowest median motion scores. The mode-specific artifact still uploads even when an audit threshold fails, and the job timeout is 40 minutes. Pixel rendering uses `Math.min(os.cpus().length, 4)` concurrency. Motion text comes from variant params, including preview samples `1977`, `Voyager 1`, and `24,000,000 km`; a Devanagari-capable font stack and wrapping/capped text boxes support long English and Hindi copy. `npm run check:motion` checks long text at 1080×1920 and 1920×1080. Transitions, masks, and overlays use colourful A/B test scenes; motion graphics layer over colourful Scene A.

## Part 2 transition engines

The transition category currently contains **31 engines** and **56,512 indexed variants**. Each incoming-scene transition accepts `frame`, `durationInFrames`, `width`, `height`, `children` (the incoming scene), and optional `from` (the outgoing scene). Engines are registered when `src/fx/index.ts` is imported.

```ts
import {getVariant, getEngine, countVariants} from './src/fx/index';

const variant = getVariant('diamondWipe-00042');
const engine = getEngine(variant.engineId);
console.log(countVariants('transitions')); // 56512
// Render it with: engine?.render({params: variant.params, frame: 12,
//   durationInFrames: 30, width: 1280, height: 720, children: nextScene, from: currentScene})
```

Transition families include slide, push, zoom, spin, directional and circle wipes, diamond/diagonal/iris reveals, shutters/blinds, split/cross/clock/shape wipes, flips, rotation, and directional movement. They use React/CSS transforms, clipping and filters—no downloaded media or per-pixel loops.

## Part 3 masks

The masks category contains **22 separate mask engines** and **88,000 indexed variants**. Each engine reveals Scene B over Scene A with a different shape or moving pattern (circle, ellipse, star, heart, diagonal, checkerboard, slats, wave, spiral, fan, and others). Every mask supports easing, direction, anchor, scale, and edge softness parameters. Scale values are kept near 1 so they change the look without skipping the middle of the reveal. `getMotionProgress()` blends and bounds easing so transitions and masks remain mostly at Scene A near 10%, reach Scene B by 90%, and move through the middle. Run `npm run check:motion` for a seeded browserless check of 300 variants per engine.

## Part 4 overlays

The overlays category contains **30 animated engines** and **72,000 indexed variants**. It includes bokeh, grain, scanlines, film gate, light leaks, lens flare, dust, sparkles, confetti, rays, halftone, grids, vignette, frame borders, prisms, waveforms, equalizers, ribbons, weather particles, glitch bars, rings, and a moving spotlight. Each engine varies opacity, palette, scale, speed, and direction; opacity ranges are tuned per visual class from 22% for subtle textures to 70% for larger particles and light effects. The seeded `FXPreview` renders overlays over the colourful A-scene at 25%, 50%, and 75%. The markup-only `npm run check:motion` checks seeded samples for changing frames; the Actions pixel-audit composition samples actual PNGs against the unaltered scene.

## Part 5 motion graphics

The motion category contains **30 distinct engines** with **69,120 indexed variants** (2,304 parameter combinations per engine). Engines cover counters and number rolls, lower thirds, title and per-letter/word reveals, arrows, highlight boxes, callouts, progress and timeline bars, date stamps, map pins, radar rings, scribble underlines, tags, quote marks, stat cards, tickers, toasts, corner brackets, circle emphasis, countdown rings, badges, chapter markers, speech bubbles, typing cursors, metric deltas, and sliding banners. Motion variants vary the actual graphic/text layout and animation controls; palette is only one of the parameters. All content is data-driven from `text`, `label`, and `value` parameters. The renderers support Devanagari with a multilingual font stack, script-aware word reveals, line wrapping, and clipped text containers. `preview.yml` creates a colourful Scene A contact sheet with 2 columns, larger tiles, and 25/50/75% thumbnails; every engine has a representative preview. The workflow also compares 60 seeded PNG samples per motion engine by default.

### Part 5.1 text rendering

The Actions workflow installs `fonts-noto-core` and `fonts-liberation` before browser rendering. Motion graphics and the preview composition share the `Noto Sans Devanagari` / `Liberation Sans` stack. The browser logs and requires `document.fonts.check()` for both families. Per-letter text animations detect Devanagari automatically and reveal whole words; Latin text keeps grapheme-level animation.

Set the workflow `mode` input to **text-test** to render, for every motion and camera engine, full-size 1280×720 Hindi (including `क्ष त्र ज्ञ श्र द्य`) and English (`Voyager 1 - 24,000,000 km`) images at 100% progress. The run also compares each Hindi render with a same-engine image using deliberate U+10FFFF missing glyphs; a near-identical image fails the tofu check. PNGs are saved under `out/text-test/images/`, with four-image 2×2 SVG pages under `out/text-test/pages/`; the workflow artifact contains the whole folder.

## Part 5.5 camera

The camera category contains **20 engines** and **327,680 variants**. It animates one image/video input supplied as `children`: documentary Ken Burns, push/pull, drift, handheld, rack focus, blur/speed-ramp zoom, whip pan, 3D tilt/rotate, perspective slide, 3-layer parallax, dolly zoom, orbit, Dutch tilt, vertical/diagonal pans, snap zoom, and pan/focus. Each engine uses start/end scale, pan direction/distance, easing, blur, tilt, perspective, shake, duration, and an input caption. Overscan is calculated from the frame dimensions and current transform to keep picture coverage; `check:motion` samples 25/50/75% for motion and positive edge-coverage margin. Camera captions use the shared Noto Sans Devanagari/Liberation Sans stack and participate in the workflow text-test mode.

## Test still composition

`TestStill` (1280×720, 30 frames) displays a bright gradient background, visible text, and several geometric shapes.

```bash
npm run still   # -> out/test-still.png
```
