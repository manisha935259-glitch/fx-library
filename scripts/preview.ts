// scripts/preview.ts — Render seeded transition stills at 0.5 and assemble a labelled 4-column SVG sheet.
// Usage: npm run preview -- --category transitions --count 24 --seed 1
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';
import {CATEGORIES, countVariants, createRng, listVariants} from '../src/fx';
import type {Category, Variant} from '../src/fx';

const DEFAULT_CATEGORY: Category = 'transitions';
const DEFAULT_COUNT = 24;
const DEFAULT_SEED = '1';
const COLUMNS = 4;
const TILE_WIDTH = 320;
const IMAGE_HEIGHT = 180;
const LABEL_HEIGHT = 38;
const GAP = 12;
const PADDING = 16;

function readArguments(args: string[]): {category: Category; count: number; seed: string} {
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i++) {
    const name = args[i];
    if (!name?.startsWith('--')) {
      throw new Error(`Unexpected argument: ${String(name)}`);
    }
    const value = args[i + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value after ${name}`);
    }
    values.set(name.slice(2), value);
    i++;
  }
  const rawCategory = values.get('category') ?? DEFAULT_CATEGORY;
  if (!CATEGORIES.includes(rawCategory as Category)) {
    throw new Error(`Unknown category "${rawCategory}". Valid: ${CATEGORIES.join(', ')}`);
  }
  const category = rawCategory as Category;
  const rawCount = values.get('count') ?? String(DEFAULT_COUNT);
  const count = Number(rawCount);
  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`Count must be a positive whole number, got: ${rawCount}`);
  }
  const seed = values.get('seed') ?? DEFAULT_SEED;
  return {category, count, seed};
}

function sampleUnique<T>(items: readonly T[], count: number, seed: string): T[] {
  if (count > items.length) {
    throw new Error(`Requested ${count} variants, but this category has only ${items.length}.`);
  }
  const rng = createRng(seed);
  const swaps = new Map<number, number>();
  const result: T[] = [];
  for (let i = 0; i < count; i++) {
    const selectedIndex = i + Math.floor(rng() * (items.length - i));
    const selectedValue = swaps.get(selectedIndex) ?? selectedIndex;
    const currentValue = swaps.get(i) ?? i;
    swaps.set(selectedIndex, currentValue);
    result.push(items[selectedValue] as T);
  }
  return result;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeContactSheet(images: string[], variants: Variant[], seed: string): string {
  const rows = Math.ceil(images.length / COLUMNS);
  const tileHeight = IMAGE_HEIGHT + LABEL_HEIGHT;
  const width = PADDING * 2 + COLUMNS * TILE_WIDTH + (COLUMNS - 1) * GAP;
  const height = PADDING * 2 + rows * tileHeight + (rows - 1) * GAP;
  const tiles = images.map((base64, index) => {
    const col = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const x = PADDING + col * (TILE_WIDTH + GAP);
    const y = PADDING + row * (tileHeight + GAP);
    const label = escapeXml(variants[index]?.id ?? 'unknown');
    return `
      <g transform="translate(${x} ${y})">
        <rect width="${TILE_WIDTH}" height="${tileHeight}" rx="10" fill="#1f2937" />
        <image x="0" y="0" width="${TILE_WIDTH}" height="${IMAGE_HEIGHT}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${base64}" />
        <text x="${TILE_WIDTH / 2}" y="${IMAGE_HEIGHT + 26}" text-anchor="middle" fill="#f9fafb" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700">${label}</text>
      </g>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#111827" />
  <text x="${PADDING}" y="${PADDING + 4}" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="1">FX Library contact sheet · ${escapeXml(seed)}</text>
  ${tiles.join('\n')}
</svg>`;
}

async function main(): Promise<void> {
  const {category, count, seed} = readArguments(process.argv.slice(2));
  const categoryCount = countVariants(category);
  if (categoryCount === 0) {
    throw new Error(`Category "${category}" has no registered variants yet.`);
  }
  const variants = sampleUnique(listVariants(category), count, seed);
  const outputDir = resolve('out/preview');
  const tileDir = resolve(outputDir, 'tiles');
  await mkdir(tileDir, {recursive: true});

  console.log(`Bundling Remotion entry for ${category} preview...`);
  const serveUrl = await bundle({entryPoint: resolve('src/index.ts')});
  const composition = await selectComposition({
    serveUrl,
    id: 'TransitionPreview',
    inputProps: {variantId: variants[0]?.id ?? 'fade-00000'},
    logLevel: 'error',
  });
  const tileBuffers: Buffer[] = [];
  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    if (!variant) {
      continue;
    }
    const output = resolve(tileDir, `${String(i + 1).padStart(3, '0')}-${variant.id}.jpg`);
    const inputProps = {variantId: variant.id};
    await renderStill({
      serveUrl,
      composition,
      inputProps,
      output,
      frame: 15,
      imageFormat: 'jpeg',
      jpegQuality: 82,
      overwrite: true,
      logLevel: 'error',
    });
    tileBuffers.push(await readFile(output));
    console.log(`Rendered ${i + 1}/${variants.length}: ${variant.id} (frame 15/30)`);
  }

  const contactSheet = makeContactSheet(
    tileBuffers.map((buffer) => buffer.toString('base64')),
    variants,
    seed,
  );
  const sheetPath = resolve('out/contact-sheet.svg');
  await writeFile(sheetPath, contactSheet, 'utf8');
  console.log(`Contact sheet: ${sheetPath}`);
  console.log(`Variants: ${variants.length} unique; category=${category}; seed=${seed}; frame=15/30`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
