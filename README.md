# fx-library

Reusable Remotion (React + TypeScript) FX library: transitions, masks, overlays,
motion graphics, and full scene templates — all made with code (CSS, SVG,
canvas, React). No external image/video/audio files, no paid services.

> Status: **Part 4 done** — 31 transitions, 22 masks, and 30 translucent overlay engines with 72,000 overlay variants.
> Parts 5–7 add motion graphics, templates, and the catalog.

## Quick start (GitHub Actions / any machine with Node 18+)

```bash
npm install
npm run build      # strict TypeScript check (must pass with no errors)
npm run count      # variant counts per category
npm run check:motion # sample transition/mask/overlay motion without a browser
npm run still      # render 1 test still to out/test-still.png
npm run dev        # open Remotion Studio in the browser
```

## Folder structure

```
src/fx/core/        types, seeded random, easing, registry, pick()   (Part 1)
src/fx/transitions/ 31 transition engines + params                     (Part 2)
src/fx/masks/       22 distinct CSS mask engines + params              (Part 3)
src/fx/overlays/    30 translucent CSS/SVG overlay engines + params   (Part 4)
src/fx/motion/      counters, lower thirds, titles, arrows, timelines (Part 5)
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

The manual GitHub Actions workflow **Preview FX variants** accepts a category, count (default 24), and seed (default `1`). It renders each selected variant at exact 25%, 50%, and 75% progress and uploads a labelled SVG contact sheet. Overlay sheets use two columns, larger thumbnails, and one representative from each of the 30 engines; all overlay previews are composited over the same colourful A-scene used by transitions. The preview script verifies resolved IDs, hashes stills, and fails if more than 25% of tiles are identical. Run it from the repository's Actions tab. From a Node environment, run:

```bash
npm run preview -- --category transitions --count 24 --seed 1
```

The individual contact-sheet stills are generated under `out/preview/tiles/`; the finished sheet is `out/contact-sheet.svg`. Every Actions run also renders a seeded sample of overlay variants at 50% progress with and without the overlay and compares real PNG pixels at 480×270; the default is 60 variants per engine (1,800 total), adjustable from 1 to 250 with the `audit_per_engine` workflow input (capped to keep runs bounded). The same seed makes each engine's sample repeatable. The uploaded `overlay-pixel-audit.md` reports per-engine invisible, too-strong, and OK totals. Each sample is compared at 25%, 50%, and 75% against one reused plain-scene baseline, and counts visible if the unchanged 0.35% mean normalized RGB threshold passes OR at least four 16×16 blocks each have 4% of pixels changed by 6% or more. Actions fails if any engine's invisible rate exceeds 10%; the 40-minute job timeout remains in force. `FXPreview` accepts a category and variant ID. Transitions, masks, and overlays use the colourful A/B test scenes. `TestStill` is also a bright, non-blank shapes-and-title composition.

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

The overlays category contains **30 animated engines** and **72,000 indexed variants**. It includes bokeh, grain, scanlines, film gate, light leaks, lens flare, dust, sparkles, confetti, rays, halftone, grids, vignette, frame borders, prisms, waveforms, equalizers, ribbons, weather particles, glitch bars, rings, and a moving spotlight. Each engine varies opacity, palette, scale, speed, and direction; opacity ranges are tuned per visual class from 22% for subtle textures to 70% for larger particles and light effects. The seeded `FXPreview` renders overlays over the colourful A-scene at 25%, 50%, and 75%. The markup-only `npm run check:motion` checks seeded samples for changing frames; the Actions pixel-audit composition renders and compares every overlay variant against the unaltered scene.

## Test still composition

`TestStill` (1280×720, 30 frames) displays a bright gradient background, visible text, and several geometric shapes.

```bash
npm run still   # -> out/test-still.png
```
