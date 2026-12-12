# fx-library

Reusable Remotion (React + TypeScript) FX library: transitions, masks, overlays,
motion graphics, and full scene templates — all made with code (CSS, SVG,
canvas, React). No external image/video/audio files, no paid services.

> Status: **Part 0 done** — setup only. No engines yet. Parts 1–7 add the
> core registry, engines, templates, preview workflow, and full docs.

## Quick start (GitHub Actions / any machine with Node 18+)

```bash
npm install
npm run build      # strict TypeScript check (must pass with no errors)
npm run count      # variant counts per category
npm run still      # render 1 test still to out/test-still.png
npm run dev        # open Remotion Studio in the browser
```

## Folder structure

```
src/fx/core/        types, seeded random, easing, registry, pick()   (Part 1)
src/fx/transitions/ transition engines + params                       (Part 2)
src/fx/masks/       mask engines + params                             (Part 3)
src/fx/overlays/    overlay engines + params                          (Part 4)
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

## Part 0 test composition

`TestStill` (1280×720, 30 frames) renders a dark background, a sliding bar,
and the title "FX Library — Part 0 — setup OK". It proves the pipeline works
before any engines are added.

```bash
npm run still   # -> out/test-still.png
```
