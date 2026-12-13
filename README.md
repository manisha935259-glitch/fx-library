# fx-library

Reusable Remotion (React + TypeScript) FX library: transitions, masks, overlays,
motion graphics, camera moves, and continuous multi-stop sequences — all made with code (CSS, SVG,
React). No external image/video/audio files, no paid services.

> Status: **Part 5.6 done** — 20 camera-move engines and 17 continuous sequence-track engines are registered, sampled, previewed, and included in the font/text-test workflow.
> Part 6.0 adds composition; Part 6.1 adds templates when continued.

## Quick start (GitHub Actions / any machine with Node 18+)

```bash
npm install
npm run build      # strict TypeScript check (must pass with no errors)
npm run count      # variant counts per category
npm run check:motion # sample animation + sequence layout, motion, and long-text bounds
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
src/fx/sequence/    17 multi-item sequence tracks (Part 5.6)
src/fx/compose/     ordered layers and demo compositions              (Part 6.0)
src/fx/templates/   scene templates built on compose                    (Part 6.1)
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

The manual GitHub Actions workflow **Preview FX variants** accepts a registered category, mode, seed, and optional engine. The default `pages` mode renders a separate 1080-pixel-wide PNG for every engine, with four large progress frames (0/33/66/100%), its engine name, variant ID, and parameters; `out/pages/index.md` indexes pages named in engine order. Enter an engine ID or name in `pages` mode to render six repeatable variants of only that engine. `clips` makes one muted 640×360, eight-second MP4 per engine (long enough to pass five sequence stops); `clips_per_engine` accepts 1–3 and the estimated render time is printed before encoding. The `limit` input caps pages or clips to the first N outputs (`0` means all). `pages` begins with a checked `00-selftest.png`; every page, contact-sheet raster, and three clip thumbnails per MP4 get a unique-colour/luminance blank check, and any BLANK output fails the workflow and is listed in the run Summary. `contact` preserves the compact SVG sheet. The CLI `text-test` mode verifies Hindi/Latin text coverage for motion, camera, and sequence labels. Transitions and masks use the same A/B scenes as the earlier previews; overlays and motion use Scene A; camera previews use the detailed asymmetric test scene; sequence previews use 16 colourful numbered caller-data cards, including `1977`, `Voyager 1`, `24,000,000 km`, and `भारत की अंतरिक्ष यात्रा`. The workflow's category input accepts registered values without a static dropdown so new categories work with the same modes.

```bash
npm run preview -- --category sequence --mode pages --seed 1
npm run preview -- --category sequence --mode clips --limit 1 --seed 1
npm run preview -- --category sequence --mode text-test --seed 1
```

`contact` writes source stills under `out/preview/tiles/` and `out/contact-sheet.svg`; `pages` writes the ordered PNGs and `index.md` under `out/pages/`; `clips` writes MP4s under `out/clips/`. Each workflow artifact contains only the selected category and mode output. `out` is cleaned at the start of each workflow. Actions runs seeded samples for overlays, motion, camera, and sequence categories; pixel audits default to 60 variants per engine, configurable from 1 to 250 with `audit_per_engine`. Sequence and camera sample 320×180 PNGs; overlays and motion render paired real PNG pixels at 480×270. The seed makes variant samples repeatable. Overlay and motion reports list visible, invisible, too-strong, and OK results. Their sampled graphics are compared at 25%, 50%, and 75% against the same colourful A-scene without the effect, and count as visible if the 0.35% mean normalized RGB threshold passes OR at least four 16×16 blocks each have 4% of pixels changed by 6% or more. Camera and sequence reports include per-engine STATIC, EDGE-GAP, and OK totals. Sequence STATIC is based on the largest pairwise whole-frame RGB difference among 11 sampled stills (0%, 10%, …, 100%); a sample is STATIC only if every pair is below the unchanged 1.2% threshold. Sequence EDGE-GAP checks those same 11 frames. Both engines fail above 10% STATIC or 2% EDGE-GAP. Each audit writes its table to the GitHub Actions Summary; camera reports Δ25–75, while sequence reports per-engine min/median/max largest-pair motion differences. The mode-specific pages or contact artifact still uploads when an audit threshold fails; the workflow timeout is 40 minutes. Pixel rendering uses `Math.min(os.cpus().length, 4)` concurrency.

## Part 2 transition engines

The transition category contains **31 engines** and **56,512 indexed variants**. Each incoming-scene transition accepts `frame`, `durationInFrames`, `width`, `height`, `children` (the incoming scene), and optional `from` (the outgoing scene). Engines register when `src/fx/index.ts` is imported.

```ts
import {getVariant, getEngine, countVariants} from './src/fx/index';
const variant = getVariant('diamondWipe-00042');
const engine = getEngine(variant.engineId);
console.log(countVariants('transitions')); // 56512
// engine?.render({params: variant.params, frame: 12, durationInFrames: 30,
//   width: 1280, height: 720, children: nextScene, from: currentScene})
```

Transition families include slide, push, zoom, spin, directional and circle wipes, diamond/diagonal/iris reveals, shutters/blinds, split/cross/clock/shape wipes, flips, rotation, and directional movement. They use React/CSS transforms, clipping and filters—no downloaded media or per-pixel loops.

## Part 3 masks

The masks category contains **22 separate mask engines** and **88,000 indexed variants**. Each engine reveals Scene B over Scene A with a different shape or moving pattern (circle, ellipse, star, heart, diagonal, checkerboard, slats, wave, spiral, fan, and others). Every mask supports easing, direction, anchor, scale, and edge softness parameters. Scale values stay near 1 so they change the look without skipping the middle of the reveal. `getMotionProgress()` blends and bounds easing so transitions and masks remain mostly at Scene A near 10%, reach Scene B by 90%, and move through the middle. Run `npm run check:motion` for seeded checks of 300 variants per engine.

## Part 4 overlays

The overlays category contains **30 animated engines** and **72,000 indexed variants**. It includes bokeh, grain, scanlines, film gate, light leaks, lens flare, dust, sparkles, confetti, rays, halftone, grids, vignette, frame borders, prisms, waveforms, equalizers, ribbons, weather particles, glitch bars, rings, and a moving spotlight. Each engine varies the actual graphic/motion plus opacity, palette, scale, speed, and direction. The seeded preview renders over colourful Scene A at 25%, 50%, and 75%. The markup-only `npm run check:motion` checks seeded samples; Actions pixel audits compare PNGs against the unaltered scene.

## Part 5 motion graphics

The motion category contains **30 distinct engines** with **69,120 indexed variants**. Engines include counters, lower thirds, title and per-letter/word reveals, arrows, highlight boxes, callouts, progress bars, date stamps, map pins, radar rings, tags, stat cards, tickers, toasts, chapter markers, typing cursors, and banners. Text is data-driven through variant parameters. The renderer supports Devanagari with a multilingual font stack, script-aware word reveals, line wrapping, and clipped text boxes.

### Part 5.1 text rendering

The Actions workflow installs `fonts-noto-core` and `fonts-liberation`. The preview shares the `Noto Sans Devanagari` / `Liberation Sans` stack and requires browser `document.fonts.check()` for both families. Per-letter effects detect Devanagari and reveal whole words; Latin text keeps grapheme-level animation.

Set workflow `mode` to **text-test** to render for each motion, camera, sequence, and compose engine full-size 1280×720 Hindi (including `क्ष त्र ज्ञ श्र द्य`) and English (`Voyager 1 - 24,000,000 km`) images. The workflow compares Hindi output to a same-engine image using deliberate U+10FFFF missing glyphs; a near-identical image fails the tofu check. Images and 2×2 SVG pages are saved under `out/text-test/`.

## Part 5.5 camera

The camera category contains **20 engines** and **327,680 variants**. It animates one caller-supplied image/video scene with Ken Burns, push/pull, drift, handheld, rack focus, blur/speed-ramp zoom, whip pan, 3D tilt/rotate, perspective slide, parallax, dolly zoom, orbit, Dutch tilt, pans, snap zoom, and pan/focus. Overscan is calculated from frame dimensions and transforms to keep image coverage. `npm run check:motion` checks motion and edge-coverage metadata; camera captions use the shared multilingual font stack and text-test mode.

## Part 5.6 sequences

The sequence category contains **17 layout engines** and **154,828,800 indexed variants** after adding slow-travel controls, optional item-enter masks, item highlights, and connector-draw behavior. A sequence is one continuous camera track that pauses on caller-supplied items, then continues with consistent speed/easing. Track engines make structural layout or motion changes: straight horizontal/vertical strips, S-curves, zigzags, staircases, spirals, 3D carousels, perspective tunnels, filmstrips, stacked cards, parallax strips, circular orbit/radial tracks, diagonal/wave/arc tracks, and square circuits. Tracks use CSS transforms and SVG connectors only.

Every engine reads a `SequenceItem[]` from the `items` render input; item content is not embedded in the engines. Each item can be a `photo`, `text`, `number`, or `date`, with a stable `id`, title, optional detail/value/color, and optional image URL. Parameters expose `itemCount` (3–30), spacing, travel speed, pause duration, easing, forward/backward direction, connector style, active-item scale, inactive dim/blur, card size, and—on applicable 3D engines—tilt and perspective. Titles reveal by word, including Devanagari, and the library's font test checks the Devanagari font and tofu comparison. Sequence defaults cap pauses at 60% of each segment, so at least 40% of the timeline travels. Travel-speed choices are 0.5, 0.8, 1.15, and 1.5; pause choices are 0.08, 0.18, 0.5, 1.0, and 1.5 seconds. Each engine also indexes `itemEnter` (`none` or `circleMask-00000`), `itemHighlight` (`none` or `highlightBox-00000`), and `connectorDraw` (false/true). The slow/long combinations are all retained because the pause cap preserves the travel minimum; 76,160 timing combinations are exhaustively checked. Active scales are 1.25/1.45 with at least 500 px track spacing.

```ts
import {buildVariant, countEngineVariants, createRng, getEngine} from './src/fx';
import type {SequenceItem} from './src/fx';

const items: SequenceItem[] = [
  {id: '01', kind: 'date', title: '1977', detail: 'Launch year', color: '#ef4444'},
  {id: '02', kind: 'text', title: 'Voyager 1', detail: 'The journey begins', color: '#f97316'},
  {id: '03', kind: 'number', title: '24,000,000 km', detail: 'First milestone', color: '#0ea5e9', value: 24000000},
  {id: '04', kind: 'text', title: 'भारत की अंतरिक्ष यात्रा', detail: 'A journey of discovery', color: '#f59e0b'},
  {id: '05', kind: 'photo', title: 'Blue horizon', detail: 'A new perspective', color: '#22c55e'},
  {id: '06', kind: 'date', title: '1980', detail: 'A signal received', color: '#14b8a6'},
  {id: '07', kind: 'number', title: '1,000 days', detail: 'Time in motion', color: '#06b6d4'},
  {id: '08', kind: 'photo', title: 'Deep space', detail: 'Past the outer planets', color: '#0ea5e9'},
  {id: '09', kind: 'text', title: 'Golden record', detail: 'Sounds from Earth', color: '#3b82f6'},
  {id: '10', kind: 'date', title: '1990', detail: 'A distant portrait', color: '#6366f1'},
  {id: '11', kind: 'number', title: '6 billion km', detail: 'A record distance', color: '#8b5cf6'},
  {id: '12', kind: 'photo', title: 'Pale blue dot', detail: 'Home, seen from afar', color: '#a855f7'},
  {id: '13', kind: 'text', title: 'Interstellar space', detail: 'Beyond the heliosphere', color: '#d946ef'},
  {id: '14', kind: 'date', title: '2012', detail: 'A boundary crossed', color: '#ec4899'},
  {id: '15', kind: 'number', title: 'One message', detail: 'Still travelling outward', color: '#f43f5e'},
  {id: '16', kind: 'photo', title: 'The next horizon', detail: 'The road continues', color: '#fb7185'},
];
const seed = 'voyager-seed';
const engineId = 'straightHorizontal'; // any registered sequence engine ID works here
const engine = getEngine(engineId);
if (!engine) throw new Error(`Unknown sequence engine: ${engineId}`);
const rng = createRng(seed);
const variantIndex = Math.floor(rng() * countEngineVariants(engine));
const variant = buildVariant(engine, variantIndex); // repeatable engine params from the seed
const frame = 120; // evaluate along a 241-frame, 8-second sequence
const output = engine.render({
  params: variant.params,
  frame,
  durationInFrames: 241,
  width: 1920,
  height: 1080,
  items,
});
```

The preview supplies 16 colourful placeholder items including the examples above. `npm run check:motion` samples every sequence engine at 0%, 10%, …, 100%, requires position change across at least two samples, checks that each stop pauses centered with readable non-overlapping neighbors, and tests long English/Hindi labels at 1080×1920 and 1920×1080. Sequence pixel audits sample 60 variants per engine by default, test STATIC and EDGE-GAP, and report per-engine min/median/max motion differences. `pages` creates one approximately 1080-pixel-wide PNG per engine with 0/33/66/100% frames and its variant parameters; focused `--engine <id>` pages show six seeded variants. Eight-second clips are rendered at 640×360 and checked for blank thumbnails.

## Part 6.0 compose scenes

The compose category exposes **3 demo engines** and **180 variants** (60 seed choices per demo): `roadmapCameraOverlay` (3 layers), `photoMaskCaption` (4 layers), and `sceneTransition` (a transition between a 3-layer roadmap scene and a 4-layer photo scene). The default scene limit is **6 layers**; larger scenes are rejected. A layer names either a registered `variantId` or a `{category, seed}` selector, plus `startFrame`, `durationInFrames`, and `opacity`. Camera layers transform the accumulated scene; mask layers reveal their supplied content over it; overlays/motion graphics stack above it; sequence layers render their supplied `SequenceItem[]`. Transitions use `ComposeTransition` to connect two `ComposeScene`s.

```tsx
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {renderComposeScene} from './src/fx';
import type {ComposeScene, SequenceItem} from './src/fx';

const items: SequenceItem[] = [
  {id: 'launch', kind: 'date', title: '1977', detail: 'Launch'},
  {id: 'arrival', kind: 'text', title: 'A new horizon', detail: 'The journey continues'},
];
const scene: ComposeScene = {
  id: 'roadmap-example', width: 1280, height: 720, durationInFrames: 241,
  base: <div style={{position: 'absolute', inset: 0, background: '#08111f'}} />,
  layers: [
    {id: 'roadmap', variant: {category: 'sequence', seed: 'voyager:track'}, paramsOverride: {itemEnter: 'circleMask-00000', itemHighlight: 'highlightBox-00000', connectorDraw: true}, startFrame: 0, durationInFrames: 241, opacity: 1, items},
    {id: 'camera', variant: {category: 'camera', seed: 'voyager:camera'}, startFrame: 0, durationInFrames: 241, opacity: 1},
    {id: 'film-grain', variant: {category: 'overlays', seed: 'voyager:overlay'}, startFrame: 0, durationInFrames: 241, opacity: 0.7},
  ],
};
export const RoadmapScene = () => renderComposeScene(scene, useCurrentFrame());
```

A JSON layer description can be stored by an editor and mapped to the typed React API; the host supplies the non-serializable `base` node and item inputs:

```json
{
  "id": "roadmap-example",
  "width": 1280,
  "height": 720,
  "durationInFrames": 241,
  "maxLayers": 6,
  "layers": [
    {"id":"roadmap","variant":{"category":"sequence","seed":"voyager:track"},"startFrame":0,"durationInFrames":241,"opacity":1},
    {"id":"camera","variant":{"category":"camera","seed":"voyager:camera"},"startFrame":0,"durationInFrames":241,"opacity":1},
    {"id":"overlay","variant":{"category":"overlays","seed":"voyager:overlay"},"startFrame":0,"durationInFrames":241,"opacity":0.7}
  ]
}
```

`renderComposeTransition({from, to, variant: {category: 'transitions', seed}, startFrame, durationInFrames}, frame)` renders the registered transition between two composed scenes. Compose demos are available in every preview mode; `pages` uses 0/33/66/100% frames and runs a self-test page, `clips` renders 8-second 640×360 videos, `contact` writes a sheet, and `text-test` checks Hindi/English text with tofu comparison. Use `--limit` to restrict output and `--engine roadmapCameraOverlay` to render six seeded variants of one demo. Example: `npm run preview -- --category compose --mode pages --engine roadmapCameraOverlay --limit 6 --audit-per-engine 60 --seed 1`.

The compose audit samples 60 variants per demo by default across 11 progress stills, then audits 60 sampled variants from every registered transition engine against opaque, asymmetric scene pairs. It checks STATIC and exact-sentinel EDGE-GAP, applies the unchanged BLANK threshold, and logs each failing variant/transition/params/progress with a real-bug versus permitted-solid-dip classification. A transition-color dip is permitted only at interior points and at most 2 of 11. The Actions Summary includes per-demo motion min/median/max and per-transition-engine results. In `clips` mode, all 241 frames of each of the three demo clips are checked for uniform flash frames, and consecutive frames are compared. Text readability is measured in each demo's declared important-text region by comparing luminance contrast with overlays on/off at 60%; a sample fails below 65% retained contrast. This is the initial readability threshold assumption. Demo photo content is a built-in vector placeholder; callers can supply a real React/image layer through the compose API. Pixel rendering uses `Math.min(os.cpus().length, 4)` concurrency, and artifacts upload even when audit checks fail.

## Test still composition

`TestStill` (1280×720, 30 frames) displays a bright gradient background, visible text, and geometric shapes.

```bash
npm run still   # -> out/test-still.png
```
