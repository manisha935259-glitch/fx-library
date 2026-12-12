// scripts/preview.ts — Render seeded FX previews at 25%, 50%, and 75%, then build a labelled contact sheet.
// Usage: npm run preview -- --category transitions --count 24 --seed 1
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as os from 'node:os';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderFrames, selectComposition} from '@remotion/renderer';
import {PNG} from 'pngjs';
import {buildVariant, CATEGORIES, countEngineVariants, countVariants, createRng, listEngines, listVariants} from '../src/fx';
import type {Category, Variant} from '../src/fx';

const DEFAULT_CATEGORY: Category = 'transitions';
const DEFAULT_COUNT = 24;
const DEFAULT_SEED = '1';
const DEFAULT_AUDIT_PER_ENGINE = 60;
const STANDARD_COLUMNS = 4;
const STANDARD_TILE_WIDTH = 420;
const STANDARD_THUMB_WIDTH = 128;
const STANDARD_THUMB_HEIGHT = 72;
const STANDARD_TILE_HEIGHT = 126;
const OVERLAY_COLUMNS = 2;
const OVERLAY_TILE_WIDTH = 660;
const OVERLAY_THUMB_WIDTH = 204;
const OVERLAY_THUMB_HEIGHT = 115;
const OVERLAY_TILE_HEIGHT = 174;
const GAP = 12;
const PADDING = 16;
const PIXEL_AUDIT_SCALE = 0.375; // 1280×720 scaled to 480×270 for audit renders.
const RENDER_CONCURRENCY = Math.min(os.cpus().length, 4);
const MAX_AUDIT_PER_ENGINE = 250;
const ESTIMATED_SECONDS_PER_FRAME_PER_WORKER = 0.8;
const INVISIBLE_PIXEL_DIFF = 0.0035;
const OCCLUDED_PIXEL_DIFF = 0.3;
const TOO_STRONG_COVERAGE = 0.6;
const MAX_INVISIBLE_PER_ENGINE = 0.1;
const PROGRESS_POINTS = [
  {label: '25%', frame: 25},
  {label: '50%', frame: 50},
  {label: '75%', frame: 75},
] as const;
const PREVIEW_DURATION = 101;

type Thumbnail = {label: string; base64: string; hash: string};
type RenderedTile = {variant: Variant; thumbnails: Thumbnail[]; hash: string};
type PixelStatus = 'INVISIBLE' | 'TOO STRONG' | 'OK';
type PixelAuditRow = {engineId: string; variantId: string; meanDiff: number; changedCoverage: number; status: PixelStatus};

function readArguments(args: string[]): {category: Category; count: number; seed: string; auditPerEngine: number} {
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
  const rawAuditPerEngine = values.get('audit-per-engine') ?? String(DEFAULT_AUDIT_PER_ENGINE);
  const auditPerEngine = Number(rawAuditPerEngine);
  const maxAuditPerEngine = Math.min(MAX_AUDIT_PER_ENGINE, ...listEngines('overlays').map(countEngineVariants));
  if (!Number.isInteger(auditPerEngine) || auditPerEngine < 1 || auditPerEngine > maxAuditPerEngine) {
    throw new Error(`Audit per engine must be a whole number from 1 to ${maxAuditPerEngine}, got: ${rawAuditPerEngine}`);
  }
  return {category, count, seed: values.get('seed') ?? DEFAULT_SEED, auditPerEngine};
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

function makeContactSheet(tiles: RenderedTile[], seed: string, category: Category): string {
  const isOverlaySheet = category === 'overlays';
  const columns = isOverlaySheet ? OVERLAY_COLUMNS : STANDARD_COLUMNS;
  const tileWidth = isOverlaySheet ? OVERLAY_TILE_WIDTH : STANDARD_TILE_WIDTH;
  const tileHeight = isOverlaySheet ? OVERLAY_TILE_HEIGHT : STANDARD_TILE_HEIGHT;
  const thumbWidth = isOverlaySheet ? OVERLAY_THUMB_WIDTH : STANDARD_THUMB_WIDTH;
  const thumbHeight = isOverlaySheet ? OVERLAY_THUMB_HEIGHT : STANDARD_THUMB_HEIGHT;
  const rows = Math.ceil(tiles.length / columns);
  const headerHeight = 38;
  const width = PADDING * 2 + columns * tileWidth + (columns - 1) * GAP;
  const height = PADDING * 2 + headerHeight + rows * tileHeight + (rows - 1) * GAP;
  const tileMarkup = tiles.map((tile, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = PADDING + col * (tileWidth + GAP);
    const y = PADDING + headerHeight + row * (tileHeight + GAP);
    const thumbs = tile.thumbnails.map((thumbnail, thumbIndex) => {
      const thumbX = isOverlaySheet ? 12 + thumbIndex * (thumbWidth + 12) : 12 + thumbIndex * (thumbWidth + 6);
      const labelY = isOverlaySheet ? thumbHeight + 28 : 98;
      const fontSize = isOverlaySheet ? 18 : 14;
      return `
        <image x="${thumbX}" y="8" width="${thumbWidth}" height="${thumbHeight}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${thumbnail.base64}" />
        <text x="${thumbX + thumbWidth / 2}" y="${labelY}" text-anchor="middle" fill="#cbd5e1" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700">${thumbnail.label}</text>`;
    });
    const idY = isOverlaySheet ? tileHeight - 10 : 120;
    const idSize = isOverlaySheet ? 20 : 17;
    return `
      <g transform="translate(${x} ${y})">
        <rect width="${tileWidth}" height="${tileHeight}" rx="12" fill="#1f2937" />
        ${thumbs.join('\n')}
        <text x="${tileWidth / 2}" y="${idY}" text-anchor="middle" fill="#f9fafb" font-family="Arial, Helvetica, sans-serif" font-size="${idSize}" font-weight="700">${escapeXml(tile.variant.id)}</text>
      </g>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#111827" />
  <text x="${PADDING}" y="${PADDING + 24}" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700">FX Library · ${escapeXml(category)} · seed ${escapeXml(seed)}</text>
  ${tileMarkup.join('\n')}
</svg>`;
}

function measurePixelDifference(withOverlayBuffer: Buffer, baseBuffer: Buffer): {meanDiff: number; changedCoverage: number} {
  const withOverlay = PNG.sync.read(withOverlayBuffer);
  const base = PNG.sync.read(baseBuffer);
  if (withOverlay.width !== base.width || withOverlay.height !== base.height) {
    throw new Error(`Pixel audit image size mismatch: ${withOverlay.width}x${withOverlay.height} vs ${base.width}x${base.height}`);
  }
  let channelDifference = 0;
  let changedPixels = 0;
  const pixelCount = withOverlay.width * withOverlay.height;
  for (let i = 0; i < withOverlay.data.length; i += 4) {
    let pixelDifference = 0;
    for (let channel = 0; channel < 3; channel++) {
      pixelDifference += Math.abs((withOverlay.data[i + channel] ?? 0) - (base.data[i + channel] ?? 0));
    }
    const normalizedPixelDifference = pixelDifference / (3 * 255);
    channelDifference += pixelDifference;
    if (normalizedPixelDifference >= OCCLUDED_PIXEL_DIFF) changedPixels++;
  }
  return {meanDiff: channelDifference / (pixelCount * 3 * 255), changedCoverage: changedPixels / pixelCount};
}

type IndexedAuditVariant = {frame: number; variant: Variant};

function collectOverlayAuditVariants(seed: string, perEngine: number): IndexedAuditVariant[] {
  const samples: IndexedAuditVariant[] = [];
  let frameOffset = 0;
  for (const engine of listEngines('overlays')) {
    const total = countEngineVariants(engine);
    const rng = createRng(`${seed}:overlay-pixel-audit:${engine.id}`);
    const swaps = new Map<number, number>();
    for (let i = 0; i < perEngine; i++) {
      const selectedIndex = i + Math.floor(rng() * (total - i));
      const selectedValue = swaps.get(selectedIndex) ?? selectedIndex;
      const currentValue = swaps.get(i) ?? i;
      swaps.set(selectedIndex, currentValue);
      samples.push({frame: frameOffset + selectedValue, variant: buildVariant(engine, selectedValue)});
    }
    frameOffset += total;
  }
  return samples;
}

function makePixelAuditReport(rows: PixelAuditRow[], seed: string, perEngine: number): {markdown: string; failedEngines: string[]} {
  const engines = listEngines('overlays');
  const failures: string[] = [];
  const counts = new Map(engines.map((engine) => [engine.id, {tested: 0, invisible: 0, tooStrong: 0, okay: 0}]));
  for (const row of rows) {
    const result = counts.get(row.engineId);
    if (!result) throw new Error(`Unknown overlay engine in pixel audit: ${row.engineId}`);
    result.tested++;
    if (row.status === 'INVISIBLE') result.invisible++;
    else if (row.status === 'TOO STRONG') result.tooStrong++;
    else result.okay++;
  }
  const summary = engines.map((engine) => {
    const result = counts.get(engine.id);
    if (!result) throw new Error(`Missing pixel audit counts for ${engine.id}`);
    const rate = result.tested === 0 ? 0 : result.invisible / result.tested;
    if (result.tested > 0 && rate > MAX_INVISIBLE_PER_ENGINE) {
      failures.push(`${engine.id} ${result.invisible}/${result.tested} invisible`);
    }
    return {engineId: engine.id, ...result};
  });
  const table = [
    '| Engine | Tested | Invisible | Too strong | OK |',
    '|---|---:|---:|---:|---:|',
    ...summary.map((row) => `| ${row.engineId} | ${row.tested} | ${row.invisible} | ${row.tooStrong} | ${row.okay} |`),
  ];
  const markdown = [
    '# Overlay pixel visibility audit',
    '',
    `Compared ${perEngine} seeded samples per engine (${rows.length} total) against the same colourful A-scene without the overlay at 50% progress, rendered at 480×270. Seed: ${seed}.`,
    `Invisible: mean normalized RGB difference < ${(INVISIBLE_PIXEL_DIFF * 100).toFixed(2)}%. Too strong: more than ${(TOO_STRONG_COVERAGE * 100).toFixed(0)}% of pixels differ by at least ${(OCCLUDED_PIXEL_DIFF * 100).toFixed(0)}% per pixel.`,
    'Sampling is without replacement within each engine; the workflow input controls the per-engine sample count and the workflow seed makes the selection repeatable.',
    '',
    '## Per-engine totals',
    '',
    ...table,
    '',
  ].join('\n');
  return {markdown, failedEngines: failures};
}

async function runOverlayPixelAudit(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
  perEngine: number,
): Promise<{rows: PixelAuditRow[]; markdown: string; failedEngines: string[]}> {
  const variants = collectOverlayAuditVariants(seed, perEngine);
  const first = variants[0]?.variant;
  if (!first) {
    throw new Error('No overlay variants available for pixel audit.');
  }

  const baseInputProps = {category: 'overlays' as const, variantId: first.id, showOverlay: false};
  const baseComposition = await selectComposition({
    serveUrl,
    id: 'FXPreview',
    inputProps: baseInputProps,
    puppeteerInstance: browser,
    logLevel: 'error',
  });
  let baseImage: Buffer | undefined;
  await renderFrames({
    serveUrl,
    composition: baseComposition,
    inputProps: baseInputProps,
    puppeteerInstance: browser,
    outputDir: null,
    frames: [50],
    imageFormat: 'png',
    scale: PIXEL_AUDIT_SCALE,
    concurrency: RENDER_CONCURRENCY,
    logLevel: 'error',
    onFrameBuffer: (buffer, frame) => {
      if (frame !== 50) throw new Error(`Unexpected plain-scene baseline frame ${frame}.`);
      baseImage = buffer;
    },
    onFrameUpdate: () => undefined,
    onStart: () => undefined,
  });
  if (!baseImage) {
    throw new Error('Pixel audit did not render its plain-scene baseline.');
  }
  const baseReference = baseImage;
  const auditComposition = await selectComposition({
    serveUrl,
    id: 'OverlayPixelAudit',
    inputProps: {},
    puppeteerInstance: browser,
    logLevel: 'error',
  });
  const totalOverlayVariants = countVariants('overlays');
  if (auditComposition.durationInFrames !== totalOverlayVariants) {
    throw new Error(`Pixel audit composition duration ${auditComposition.durationInFrames} does not match ${totalOverlayVariants} indexed variants.`);
  }

  const rows: PixelAuditRow[] = [];
  const variantsByFrame = new Map(variants.map((sample) => [sample.frame, sample.variant]));
  const estimatedSeconds = Math.ceil(variants.length * ESTIMATED_SECONDS_PER_FRAME_PER_WORKER / RENDER_CONCURRENCY + 30);
  console.log(`Pixel audit sample: ${perEngine} per engine × ${listEngines('overlays').length} engines = ${variants.length} stills, seed="${seed}", size=480×270.`);
  console.log(`Estimated pixel-audit time: about ${Math.ceil(estimatedSeconds / 60)} minutes (estimate assumes ${ESTIMATED_SECONDS_PER_FRAME_PER_WORKER}s/frame/worker, ${RENDER_CONCURRENCY}-way concurrency from ${os.cpus().length} detected cores, plus 30s setup; actual runtime depends on the runner).`);
  console.log('Rendering the seeded sample in one Remotion pass with a shared browser instance; the plain-scene baseline is rendered once.');
  await renderFrames({
    serveUrl,
    composition: auditComposition,
    inputProps: {},
    puppeteerInstance: browser,
    outputDir: null,
    frames: variants.map((sample) => sample.frame),
    imageFormat: 'png',
    scale: PIXEL_AUDIT_SCALE,
    concurrency: RENDER_CONCURRENCY,
    logLevel: 'error',
    onFrameBuffer: (buffer, frame) => {
      const variant = variantsByFrame.get(frame);
      if (!variant) throw new Error(`Missing sampled overlay variant for audit frame ${frame}.`);
      const {meanDiff, changedCoverage} = measurePixelDifference(buffer, baseReference);
      const status: PixelStatus = meanDiff < INVISIBLE_PIXEL_DIFF
        ? 'INVISIBLE'
        : changedCoverage > TOO_STRONG_COVERAGE
          ? 'TOO STRONG'
          : 'OK';
      rows.push({engineId: variant.engineId, variantId: variant.id, meanDiff, changedCoverage, status});
    },
    onFrameUpdate: (framesRendered) => {
      if (framesRendered % 1000 === 0 || framesRendered === variants.length) {
        console.log(`Pixel-audited ${framesRendered}/${variants.length} overlay variants.`);
      }
    },
    onStart: () => undefined,
  });
  if (rows.length !== variants.length) {
    throw new Error(`Pixel audit produced ${rows.length} results for ${variants.length} variants.`);
  }

  const report = makePixelAuditReport(rows, seed, perEngine);
  console.log('\nOVERLAY PIXEL AUDIT — compared against the colourful A-scene without overlay');
  console.log(`Thresholds: invisible < ${(INVISIBLE_PIXEL_DIFF * 100).toFixed(2)}% mean RGB difference; too strong if > ${(TOO_STRONG_COVERAGE * 100).toFixed(0)}% pixels differ by at least ${(OCCLUDED_PIXEL_DIFF * 100).toFixed(0)}%.`);
  console.log('| Engine | Tested | Invisible | Too strong | OK |');
  console.log('|---|---:|---:|---:|---:|');
  const summaryRows = report.markdown.split('\n').filter((line) => line.startsWith('| ') && !line.includes('Engine |') && !line.startsWith('|---'));
  summaryRows.forEach((line) => console.log(line));
  console.log(`Pixel-audited ${rows.length} seeded overlay variants (${perEngine} per engine).`);
  return {rows, markdown: report.markdown, failedEngines: report.failedEngines};
}

async function main(): Promise<void> {
  const {category, count, seed, auditPerEngine} = readArguments(process.argv.slice(2));
  const categoryCount = countVariants(category);
  if (categoryCount === 0) {
    throw new Error(`Category "${category}" has no registered variants yet.`);
  }
  const variants = category === 'overlays'
    ? listEngines('overlays').map((engine) => {
        const total = countEngineVariants(engine);
        const index = Math.floor(createRng(`${seed}:${engine.id}`)() * total);
        return buildVariant(engine, index);
      })
    : sampleUnique(listVariants(category), count, seed);
  const tileDir = resolve('out/preview/tiles');
  await mkdir(tileDir, {recursive: true});

  console.log(`Bundling Remotion entry for ${category} preview...`);
  const serveUrl = await bundle({entryPoint: resolve('src/index.ts')});
  const browser = await openBrowser('chrome', {logLevel: 'error'});
  const renderedTiles: RenderedTile[] = [];
  const stillHashes = new Set<string>();
  const tileHashes = new Set<string>();
  let pixelReport: string | undefined;
  let pixelFailures: string[] = [];

  try {
    for (let variantIndex = 0; variantIndex < variants.length; variantIndex++) {
      const variant = variants[variantIndex];
      if (!variant) {
        throw new Error(`Missing variant at selected index ${variantIndex}`);
      }
      const inputProps = {category, variantId: variant.id, showOverlay: true};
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
      const outputByFrame = new Map<number, string>();
      for (const point of PROGRESS_POINTS) {
        outputByFrame.set(
          point.frame,
          resolve(tileDir, `${String(variantIndex + 1).padStart(3, '0')}-${variant.id}-${point.label.replace('%', '')}.jpg`),
        );
      }
      const stillBuffers = new Map<number, Buffer>();
      await renderFrames({
        serveUrl,
        composition,
        inputProps,
        puppeteerInstance: browser,
        outputDir: null,
        frames: PROGRESS_POINTS.map((point) => point.frame),
        imageFormat: 'jpeg',
        jpegQuality: 88,
        concurrency: RENDER_CONCURRENCY,
        logLevel: 'error',
        onFrameBuffer: (buffer, frame) => {
          if (!outputByFrame.has(frame)) throw new Error(`Unexpected contact-sheet frame ${frame}.`);
          stillBuffers.set(frame, buffer);
        },
        onFrameUpdate: () => undefined,
        onStart: () => undefined,
      });
      for (const point of PROGRESS_POINTS) {
        const image = stillBuffers.get(point.frame);
        const output = outputByFrame.get(point.frame);
        if (!image || !output) throw new Error(`Missing rendered contact-sheet still at frame ${point.frame}.`);
        await writeFile(output, image);
        const hash = sha256(image);
        stillHashes.add(hash);
        thumbnails.push({label: point.label, base64: image.toString('base64'), hash});
      }

      const tileHash = sha256(thumbnails.map((thumbnail) => thumbnail.hash).join(':'));
      tileHashes.add(tileHash);
      renderedTiles.push({variant, thumbnails, hash: tileHash});
      if ((variantIndex + 1) % 100 === 0 || variantIndex + 1 === variants.length) {
        console.log(`Rendered ${variantIndex + 1}/${variants.length}: ${variant.id} at 25%, 50%, 75%`);
      }
    }
    const sheetPath = resolve('out/contact-sheet.svg');
    await writeFile(sheetPath, makeContactSheet(renderedTiles, seed, category), 'utf8');
    console.log(`Contact sheet: ${sheetPath}`);
    if (category === 'overlays') {
      const audit = await runOverlayPixelAudit(serveUrl, browser, seed, auditPerEngine);
      pixelReport = audit.markdown;
      pixelFailures = audit.failedEngines;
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

  if (pixelReport) {
    const reportPath = resolve('out/overlay-pixel-audit.md');
    await writeFile(reportPath, pixelReport, 'utf8');
    console.log(`Pixel audit report: ${reportPath}`);
  }
  console.log(`Variants: ${renderedTiles.length}; category=${category}; seed=${seed}; duration=${PREVIEW_DURATION} frames.`);
  if (duplicateTileRate > 0.25) {
    throw new Error(
      `Preview self-check failed: ${duplicateTileCount}/${renderedTiles.length} tiles are identical (${(duplicateTileRate * 100).toFixed(1)}%, limit 25%).`,
    );
  }
  if (pixelFailures.length > 0) {
    throw new Error(`Overlay pixel audit failed: invisible rate exceeds 10% for ${pixelFailures.join('; ')}.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
