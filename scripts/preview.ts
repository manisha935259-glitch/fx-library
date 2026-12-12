// scripts/preview.ts — Render seeded transition previews at 25%, 50%, and 75%, then build a labelled contact sheet.
// Usage: npm run preview -- --category transitions --count 24 --seed 1
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {CATEGORIES, countVariants, createRng, listVariants} from '../src/fx';
import type {Category, Variant} from '../src/fx';

const DEFAULT_CATEGORY: Category = 'transitions';
const DEFAULT_COUNT = 24;
const DEFAULT_SEED = '1';
const COLUMNS = 4;
const TILE_WIDTH = 420;
const THUMB_WIDTH = 128;
const THUMB_HEIGHT = 72;
const TILE_HEIGHT = 126;
const GAP = 12;
const PADDING = 16;
const PROGRESS_POINTS = [
  {label: '25%', frame: 25},
  {label: '50%', frame: 50},
  {label: '75%', frame: 75},
] as const;
const PREVIEW_DURATION = 101;

type Thumbnail = {label: string; base64: string; hash: string};
type RenderedTile = {variant: Variant; thumbnails: Thumbnail[]; hash: string};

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
  return {category, count, seed: values.get('seed') ?? DEFAULT_SEED};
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

function sha256(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeContactSheet(tiles: RenderedTile[], seed: string): string {
  const rows = Math.ceil(tiles.length / COLUMNS);
  const width = PADDING * 2 + COLUMNS * TILE_WIDTH + (COLUMNS - 1) * GAP;
  const height = PADDING * 2 + rows * TILE_HEIGHT + (rows - 1) * GAP;
  const tileMarkup = tiles.map((tile, index) => {
    const col = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    const x = PADDING + col * (TILE_WIDTH + GAP);
    const y = PADDING + row * (TILE_HEIGHT + GAP);
    const thumbs = tile.thumbnails.map((thumbnail, thumbIndex) => {
      const thumbX = 12 + thumbIndex * (THUMB_WIDTH + 6);
      return `
        <image x="${thumbX}" y="8" width="${THUMB_WIDTH}" height="${THUMB_HEIGHT}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${thumbnail.base64}" />
        <text x="${thumbX + THUMB_WIDTH / 2}" y="98" text-anchor="middle" fill="#cbd5e1" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="600">${thumbnail.label}</text>`;
    });
    return `
      <g transform="translate(${x} ${y})">
        <rect width="${TILE_WIDTH}" height="${TILE_HEIGHT}" rx="10" fill="#1f2937" />
        ${thumbs.join('\n')}
        <text x="${TILE_WIDTH / 2}" y="120" text-anchor="middle" fill="#f9fafb" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700">${escapeXml(tile.variant.id)}</text>
      </g>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#111827" />
  <text x="${PADDING}" y="${PADDING + 4}" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="1">FX Library contact sheet · ${escapeXml(seed)}</text>
  ${tileMarkup.join('\n')}
</svg>`;
}

async function main(): Promise<void> {
  const {category, count, seed} = readArguments(process.argv.slice(2));
  const categoryCount = countVariants(category);
  if (categoryCount === 0) {
    throw new Error(`Category "${category}" has no registered variants yet.`);
  }
  const variants = sampleUnique(listVariants(category), count, seed);
  const tileDir = resolve('out/preview/tiles');
  await mkdir(tileDir, {recursive: true});

  console.log(`Bundling Remotion entry for ${category} preview...`);
  const serveUrl = await bundle({entryPoint: resolve('src/index.ts')});
  const browser = await openBrowser('chrome', {logLevel: 'error'});
  const renderedTiles: RenderedTile[] = [];
  const stillHashes = new Set<string>();
  const tileHashes = new Set<string>();

  try {
    for (let variantIndex = 0; variantIndex < variants.length; variantIndex++) {
      const variant = variants[variantIndex];
      if (!variant) {
        throw new Error(`Missing variant at selected index ${variantIndex}`);
      }
      const inputProps = {category, variantId: variant.id};
      const composition = await selectComposition({
        serveUrl,
        id: 'FXPreview',
        inputProps,
        puppeteerInstance: browser,
        logLevel: 'error',
      });
      const resolvedVariantId = composition.props.variantId;
      const resolvedCategory = composition.props.category;
      if (resolvedVariantId !== variant.id || resolvedCategory !== category) {
        throw new Error(
          `Preview props mismatch: selected ${category}/${variant.id}, composition resolved ${String(resolvedCategory)}/${String(resolvedVariantId)}`,
        );
      }

      const thumbnails: Thumbnail[] = [];
      for (const point of PROGRESS_POINTS) {
        const output = resolve(
          tileDir,
          `${String(variantIndex + 1).padStart(3, '0')}-${variant.id}-${point.label.replace('%', '')}.jpg`,
        );
        await renderStill({
          serveUrl,
          composition,
          inputProps,
          puppeteerInstance: browser,
          output,
          frame: point.frame,
          imageFormat: 'jpeg',
          jpegQuality: 88,
          overwrite: true,
          logLevel: 'error',
        });
        const image = await readFile(output);
        const hash = sha256(image);
        stillHashes.add(hash);
        thumbnails.push({label: point.label, base64: image.toString('base64'), hash});
      }

      const tileHash = sha256(thumbnails.map((thumbnail) => thumbnail.hash).join(':'));
      tileHashes.add(tileHash);
      renderedTiles.push({variant, thumbnails, hash: tileHash});
      console.log(`Rendered ${variantIndex + 1}/${variants.length}: ${variant.id} at 25%, 50%, 75%`);
    }
  } finally {
    await browser.close({silent: true});
  }

  const uniqueTileCount = tileHashes.size;
  const duplicateTileCount = renderedTiles.length - uniqueTileCount;
  const duplicateTileRate = renderedTiles.length === 0 ? 0 : duplicateTileCount / renderedTiles.length;
  const uniqueStillCount = stillHashes.size;
  console.log(`Unique images: ${uniqueStillCount} / ${renderedTiles.length * PROGRESS_POINTS.length} rendered stills.`);
  console.log(`Unique tiles: ${uniqueTileCount} / ${renderedTiles.length}; identical tiles: ${duplicateTileCount}.`);

  const sheetPath = resolve('out/contact-sheet.svg');
  await writeFile(sheetPath, makeContactSheet(renderedTiles, seed), 'utf8');
  console.log(`Contact sheet: ${sheetPath}`);
  console.log(`Variants: ${renderedTiles.length}; category=${category}; seed=${seed}; duration=${PREVIEW_DURATION} frames.`);
  if (duplicateTileRate > 0.25) {
    throw new Error(
      `Preview self-check failed: ${duplicateTileCount}/${renderedTiles.length} tiles are identical (${(duplicateTileRate * 100).toFixed(1)}%, limit 25%).`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
