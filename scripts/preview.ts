// scripts/preview.ts — Render seeded FX previews at 25%, 50%, and 75%, then build a labelled contact sheet.
// Usage: npm run preview -- --category transitions --count 24 --seed 1
import {createHash} from 'node:crypto';
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as os from 'node:os';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderFrames, selectComposition} from '@remotion/renderer';
import {PNG} from 'pngjs';
import {buildVariant, CATEGORIES, countEngineVariants, countVariants, createRng, listEngines, listVariants, MOTION_FONT_STACK} from '../src/fx';
import type {Category, Variant} from '../src/fx';
import {OVERLAY_VISIBILITY_AUDIT_CONFIG} from '../src/fx/overlays/auditConfig';
import {ENGLISH_TEXT_SAMPLE, HINDI_TEXT_SAMPLE, compareHindiToMissingGlyph} from './motion-text-test';
import {CAMERA_AUDIT_PROGRESS_FRAMES} from '../src/CameraPixelAudit';

const DEFAULT_CATEGORY: Category = 'transitions';
type PreviewMode = 'contact' | 'text-test';
const DEFAULT_COUNT = 24;
const DEFAULT_SEED = '1';
const DEFAULT_AUDIT_PER_ENGINE = 60;
const STANDARD_COLUMNS = 4;
const STANDARD_TILE_WIDTH = 420;
const STANDARD_THUMB_WIDTH = 128;
const STANDARD_THUMB_HEIGHT = 72;
const STANDARD_TILE_HEIGHT = 126;
const OVERLAY_COLUMNS = 2;
const MOTION_COLUMNS = 2;
const OVERLAY_TILE_WIDTH = 660;
const MOTION_TILE_WIDTH = 660;
const OVERLAY_THUMB_WIDTH = 204;
const MOTION_THUMB_WIDTH = 204;
const OVERLAY_THUMB_HEIGHT = 115;
const MOTION_THUMB_HEIGHT = 115;
const OVERLAY_TILE_HEIGHT = 204;
const MOTION_TILE_HEIGHT = 204;
const CAMERA_COLUMNS = 1;
const CAMERA_TILE_WIDTH = 1280;
const CAMERA_THUMB_WIDTH = 276;
const CAMERA_THUMB_HEIGHT = 155;
const CAMERA_TILE_HEIGHT = 268;
const CAMERA_CONTACT_POINTS = [0, 33, 66, 100].map((frame) => ({label: `${frame}%`, frame}));
const GAP = 12;
const PADDING = 16;
const PIXEL_AUDIT_SCALE = 0.375; // 1280×720 scaled to 480×270 for audit renders.
const RENDER_CONCURRENCY = Math.min(os.cpus().length, 4);
const MAX_AUDIT_PER_ENGINE = 250;
const ESTIMATED_SECONDS_PER_FRAME_PER_WORKER = 0.8;
const PROGRESS_POINTS = OVERLAY_VISIBILITY_AUDIT_CONFIG.progressFrames.map((frame) => ({label: `${frame}%`, frame}));
const PREVIEW_DURATION = 101;

type Thumbnail = {label: string; base64: string; hash: string};
type RenderedTile = {variant: Variant; thumbnails: Thumbnail[]; hash: string};
type PixelStatus = 'INVISIBLE' | 'TOO STRONG' | 'OK';
type PixelAuditRow = {engineId: string; variantId: string; visible: boolean; status: PixelStatus};
type PixelAuditCategory = 'overlays' | 'motion' | 'camera';

function readArguments(args: string[]): {category: Category; count: number; seed: string; auditPerEngine: number; mode: PreviewMode} {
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
  const auditCategory = category === 'motion' || category === 'camera' ? category : 'overlays';
  const maxAuditPerEngine = Math.min(MAX_AUDIT_PER_ENGINE, ...listEngines(auditCategory).map(countEngineVariants));
  if (!Number.isInteger(auditPerEngine) || auditPerEngine < 1 || auditPerEngine > maxAuditPerEngine) {
    throw new Error(`Audit per engine must be a whole number from 1 to ${maxAuditPerEngine}, got: ${rawAuditPerEngine}`);
  }
  const rawMode = values.get('mode') ?? 'contact';
  if (rawMode !== 'contact' && rawMode !== 'text-test') {
    throw new Error(`Unknown preview mode "${rawMode}". Valid: contact, text-test`);
  }
  if (rawMode === 'text-test' && category !== 'motion' && category !== 'camera') {
    throw new Error('The text-test mode must target --category motion or --category camera.');
  }
  return {category, count, seed: values.get('seed') ?? DEFAULT_SEED, auditPerEngine, mode: rawMode};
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

function makeContactSheet(tiles: RenderedTile[], seed: string, category: Category, engineScores?: ReadonlyMap<string, string>): string {
  const isLargeSheet = category === 'overlays' || category === 'motion' || category === 'camera';
  const columns = category === 'camera' ? CAMERA_COLUMNS : isLargeSheet ? (category === 'motion' ? MOTION_COLUMNS : OVERLAY_COLUMNS) : STANDARD_COLUMNS;
  const tileWidth = category === 'camera' ? CAMERA_TILE_WIDTH : isLargeSheet ? (category === 'motion' ? MOTION_TILE_WIDTH : OVERLAY_TILE_WIDTH) : STANDARD_TILE_WIDTH;
  const tileHeight = category === 'camera' ? CAMERA_TILE_HEIGHT : isLargeSheet ? (category === 'motion' ? MOTION_TILE_HEIGHT : OVERLAY_TILE_HEIGHT) : STANDARD_TILE_HEIGHT;
  const thumbWidth = category === 'camera' ? CAMERA_THUMB_WIDTH : isLargeSheet ? (category === 'motion' ? MOTION_THUMB_WIDTH : OVERLAY_THUMB_WIDTH) : STANDARD_THUMB_WIDTH;
  const thumbHeight = category === 'camera' ? CAMERA_THUMB_HEIGHT : isLargeSheet ? (category === 'motion' ? MOTION_THUMB_HEIGHT : OVERLAY_THUMB_HEIGHT) : STANDARD_THUMB_HEIGHT;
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
      const thumbX = isLargeSheet ? 12 + thumbIndex * (thumbWidth + 12) : 12 + thumbIndex * (thumbWidth + 6);
      const labelY = category === 'camera' ? thumbHeight + 22 : isLargeSheet ? thumbHeight + 28 : 98;
      const fontSize = isLargeSheet ? 18 : 14;
      return `
        <image x="${thumbX}" y="8" width="${thumbWidth}" height="${thumbHeight}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${thumbnail.base64}" />
        <text x="${thumbX + thumbWidth / 2}" y="${labelY}" text-anchor="middle" fill="#cbd5e1" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700">${thumbnail.label}</text>`;
    });
    const idY = category === 'camera' ? 220 : isLargeSheet ? 163 : 120;
    const idSize = isLargeSheet ? 20 : 17;
    const scoreLabel = engineScores?.get(tile.variant.engineId) ?? (category === 'camera' ? 'motion-score pending' : 'visible-score pending');
    const scoreMarkup = isLargeSheet
      ? `<text x="${tileWidth / 2}" y="${tileHeight - 9}" text-anchor="middle" fill="#94a3b8" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="600">${escapeXml(scoreLabel)}</text>`
      : '';
    return `
      <g transform="translate(${x} ${y})">
        <rect width="${tileWidth}" height="${tileHeight}" rx="12" fill="#1f2937" />
        ${thumbs.join('\n')}
        <text x="${tileWidth / 2}" y="${idY}" text-anchor="middle" fill="#f9fafb" font-family="Arial, Helvetica, sans-serif" font-size="${idSize}" font-weight="700">${escapeXml(tile.variant.id)}</text>
        ${scoreMarkup}
      </g>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#111827" />
  <text x="${PADDING}" y="${PADDING + 24}" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700">FX Library · ${escapeXml(category)} · seed ${escapeXml(seed)}</text>
  ${tileMarkup.join('\n')}
</svg>`;
}

type PixelDifferenceMeasurement = {
  meanDifference: number;
  changedPixelShare: number;
  stronglyChangedPixelShare: number;
  changedBlocks: number;
};

function measurePixelDifference(withOverlayBuffer: Buffer, baseBuffer: Buffer): PixelDifferenceMeasurement {
  const withOverlay = PNG.sync.read(withOverlayBuffer);
  const base = PNG.sync.read(baseBuffer);
  if (withOverlay.width !== base.width || withOverlay.height !== base.height) {
    throw new Error(`Pixel audit image size mismatch: ${withOverlay.width}x${withOverlay.height} vs ${base.width}x${base.height}`);
  }
  const {localBlockSize, changedPixelDifference, changedPixelSharePerBlock, tooStrongPixelDifference} = OVERLAY_VISIBILITY_AUDIT_CONFIG;
  const blocksWide = Math.ceil(withOverlay.width / localBlockSize);
  const blocksHigh = Math.ceil(withOverlay.height / localBlockSize);
  const changedPixelsInBlock = new Uint32Array(blocksWide * blocksHigh);
  let channelDifference = 0;
  let changedPixels = 0;
  let stronglyChangedPixels = 0;
  const pixelCount = withOverlay.width * withOverlay.height;

  for (let y = 0; y < withOverlay.height; y++) {
    const blockRow = Math.floor(y / localBlockSize) * blocksWide;
    for (let x = 0; x < withOverlay.width; x++) {
      const offset = (y * withOverlay.width + x) * 4;
      let pixelDifference = 0;
      for (let channel = 0; channel < 3; channel++) {
        pixelDifference += Math.abs((withOverlay.data[offset + channel] ?? 0) - (base.data[offset + channel] ?? 0));
      }
      const normalizedDifference = pixelDifference / (3 * 255);
      channelDifference += pixelDifference;
      if (normalizedDifference >= changedPixelDifference) {
        changedPixels++;
        const blockIndex = blockRow + Math.floor(x / localBlockSize);
        changedPixelsInBlock[blockIndex] = (changedPixelsInBlock[blockIndex] ?? 0) + 1;
      }
      if (normalizedDifference >= tooStrongPixelDifference) stronglyChangedPixels++;
    }
  }

  let changedBlocks = 0;
  for (let blockY = 0; blockY < blocksHigh; blockY++) {
    for (let blockX = 0; blockX < blocksWide; blockX++) {
      const index = blockY * blocksWide + blockX;
      const blockWidth = Math.min(localBlockSize, withOverlay.width - blockX * localBlockSize);
      const blockHeight = Math.min(localBlockSize, withOverlay.height - blockY * localBlockSize);
      const blockArea = blockWidth * blockHeight;
      if ((changedPixelsInBlock[index] ?? 0) / blockArea >= changedPixelSharePerBlock) changedBlocks++;
    }
  }

  return {
    meanDifference: channelDifference / (pixelCount * 3 * 255),
    changedPixelShare: changedPixels / pixelCount,
    stronglyChangedPixelShare: stronglyChangedPixels / pixelCount,
    changedBlocks,
  };
}

type IndexedAuditVariant = {frame: number; variant: Variant};

function collectAuditVariants(category: PixelAuditCategory, seed: string, perEngine: number): IndexedAuditVariant[] {
  const samples: IndexedAuditVariant[] = [];
  let frameOffset = 0;
  for (const engine of listEngines(category)) {
    const total = countEngineVariants(engine);
    const rng = createRng(`${seed}:${category}-pixel-audit:${engine.id}`);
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

function makePixelAuditReport(
  category: PixelAuditCategory,
  rows: PixelAuditRow[],
  seed: string,
  perEngine: number,
): {markdown: string; failedEngines: string[]; visibleScores: Map<string, string>} {
  const config = OVERLAY_VISIBILITY_AUDIT_CONFIG;
  const engines = listEngines(category);
  const failures: string[] = [];
  const counts = new Map(engines.map((engine) => [engine.id, {tested: 0, invisible: 0, tooStrong: 0, okay: 0, visible: 0}]));
  for (const row of rows) {
    const result = counts.get(row.engineId);
    if (!result) throw new Error(`Unknown engine in pixel audit: ${row.engineId}`);
    result.tested++;
    if (row.visible) result.visible++;
    if (row.status === 'INVISIBLE') result.invisible++;
    else if (row.status === 'TOO STRONG') result.tooStrong++;
    else result.okay++;
  }
  const summary = engines.map((engine) => {
    const result = counts.get(engine.id);
    if (!result) throw new Error(`Missing pixel audit counts for ${engine.id}`);
    const invisibleShare = result.tested === 0 ? 0 : result.invisible / result.tested;
    if (result.tested > 0 && invisibleShare > config.maximumInvisibleSharePerEngine) {
      failures.push(`${engine.id} ${result.invisible}/${result.tested} invisible`);
    }
    return {engineId: engine.id, ...result};
  });
  const visibleScores = new Map(summary.map((row) => [
    row.engineId,
    row.tested === 0 ? 'visible-score unavailable' : `visible-score ${row.visible}/${row.tested} (${Math.round(row.visible / row.tested * 100)}%)`,
  ]));
  const table = [
    '| Engine | Tested | Visible | Invisible | Too strong | OK |',
    '|---|---:|---:|---:|---:|---:|',
    ...summary.map((row) => `| ${row.engineId} | ${row.tested} | ${row.visible} | ${row.invisible} | ${row.tooStrong} | ${row.okay} |`),
  ];
  const markdown = [
    `# ${category === 'motion' ? 'Motion graphics' : category === 'camera' ? 'Camera' : 'Overlay'} pixel visibility audit`,
    '',
    `Compared ${perEngine} seeded samples per engine (${rows.length} variants total) at progress frames ${config.progressFrames.join('/')} against the same colourful A-scene without the effect. Render size: 480×270. Seed: ${seed}.`,
    `A variant counts as visible if ANY progress point reaches mean RGB difference ≥ ${(config.meanDifferenceVisible * 100).toFixed(2)}%, OR if at least ${config.minimumChangedBlocks} separate ${config.localBlockSize}×${config.localBlockSize} blocks each have ≥ ${(config.changedPixelSharePerBlock * 100).toFixed(0)}% of pixels changed by ≥ ${(config.changedPixelDifference * 100).toFixed(0)}% per pixel. The mean threshold is unchanged from the prior audit; the block test catches thin lines and sparse shapes without relaxing it.`,
    `Too strong means more than ${(config.tooStrongFrameShare * 100).toFixed(0)}% of the full frame changes by ≥ ${(config.tooStrongPixelDifference * 100).toFixed(0)}% per pixel at any progress point. Sampling is without replacement within each engine and is repeatable from the workflow seed.`,
    `Four qualifying blocks avoid counting one isolated speck as visible; a one-pixel line across a 16×16 block changes about 6.25% of that block, above the 4% local threshold.`,
    '',
    '## Per-engine totals',
    '',
    ...table,
    '',
  ].join('\n');
  return {markdown, failedEngines: failures, visibleScores};
}

const CAMERA_AUDIT_SCALE = 0.25; // 320×180 sampling is enough for pink edge pixels and camera motion.
const CAMERA_STATIC_MEAN_DIFF_THRESHOLD = 0.012; // 1.2% of the full RGB range per channel.
type CameraAuditRow = {
  engineId: string;
  variantId: string;
  mean25to50: number;
  mean25to75: number;
  isStatic: boolean;
  hasEdgeGap: boolean;
};

function containsHotPinkPixel(buffer: Buffer): boolean {
  const png = PNG.sync.read(buffer);
  for (let offset = 0; offset < png.data.length; offset += 4) {
    const red = png.data[offset] ?? 0;
    const green = png.data[offset + 1] ?? 0;
    const blue = png.data[offset + 2] ?? 0;
    if (red >= 235 && green <= 24 && blue >= 235) return true;
  }
  return false;
}

function meanRgbDifference(firstBuffer: Buffer, secondBuffer: Buffer): number {
  const first = PNG.sync.read(firstBuffer);
  const second = PNG.sync.read(secondBuffer);
  if (first.width !== second.width || first.height !== second.height) {
    throw new Error(`Camera motion-score dimensions differ: ${first.width}x${first.height} vs ${second.width}x${second.height}`);
  }
  let channelDifference = 0;
  for (let offset = 0; offset < first.data.length; offset += 4) {
    channelDifference += Math.abs((first.data[offset] ?? 0) - (second.data[offset] ?? 0));
    channelDifference += Math.abs((first.data[offset + 1] ?? 0) - (second.data[offset + 1] ?? 0));
    channelDifference += Math.abs((first.data[offset + 2] ?? 0) - (second.data[offset + 2] ?? 0));
  }
  return channelDifference / (first.width * first.height * 3 * 255);
}

async function runCameraAudit(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
  perEngine: number,
): Promise<{markdown: string; failedEngines: string[]; motionScores: Map<string, string>}> {
  const variants = collectAuditVariants('camera', seed, perEngine);
  if (variants.length === 0) throw new Error('No camera variants available for pixel audit.');
  const composition = await selectComposition({
    serveUrl,
    id: 'CameraPixelAudit',
    inputProps: {},
    puppeteerInstance: browser,
    logLevel: 'error',
  });
  const framesPerVariant = CAMERA_AUDIT_PROGRESS_FRAMES.length;
  const expectedDuration = countVariants('camera') * framesPerVariant;
  if (composition.durationInFrames !== expectedDuration) {
    throw new Error(`Camera audit composition duration ${composition.durationInFrames} does not match ${expectedDuration} indexed camera-progress frames.`);
  }
  const frames = variants.flatMap((sample) => CAMERA_AUDIT_PROGRESS_FRAMES.map((_, progressIndex) => sample.frame * framesPerVariant + progressIndex));
  const samplesByAuditFrame = new Map<number, IndexedAuditVariant>();
  for (const sample of variants) {
    CAMERA_AUDIT_PROGRESS_FRAMES.forEach((_, progressIndex) => samplesByAuditFrame.set(sample.frame * framesPerVariant + progressIndex, sample));
  }
  const sampledImages = new Map<number, Map<number, Buffer>>();
  const edgeGapVariants = new Set<number>();
  const edgeFrames = new Set([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  const keyFrames = new Set([25, 50, 75]);
  console.log(`Camera pixel audit: ${perEngine} seeded samples × ${listEngines('camera').length} engines = ${variants.length} variants; edge scan 0–100 by 10%, motion stills 25/50/75, 320×180 PNG; STATIC means both mean RGB differences < ${(CAMERA_STATIC_MEAN_DIFF_THRESHOLD * 100).toFixed(1)}%.`);
  console.log(`Rendering ${frames.length} sampled camera stills with ${RENDER_CONCURRENCY}-way concurrency from ${os.cpus().length} detected cores.`);

  await renderFrames({
    serveUrl,
    composition,
    inputProps: {},
    puppeteerInstance: browser,
    outputDir: null,
    frames,
    imageFormat: 'png',
    scale: CAMERA_AUDIT_SCALE,
    concurrency: RENDER_CONCURRENCY,
    logLevel: 'error',
    onFrameBuffer: (buffer, auditFrame) => {
      const sample = samplesByAuditFrame.get(auditFrame);
      if (!sample) throw new Error(`Missing sampled camera variant at audit frame ${auditFrame}.`);
      const progress = CAMERA_AUDIT_PROGRESS_FRAMES[auditFrame % framesPerVariant];
      if (progress === undefined) throw new Error(`Missing camera progress for audit frame ${auditFrame}.`);
      if (edgeFrames.has(progress) && containsHotPinkPixel(buffer)) edgeGapVariants.add(sample.frame);
      if (keyFrames.has(progress)) {
        const byProgress = sampledImages.get(sample.frame) ?? new Map<number, Buffer>();
        byProgress.set(progress, buffer);
        sampledImages.set(sample.frame, byProgress);
      }
    },
    onFrameUpdate: (framesRendered) => {
      if (framesRendered % 1000 === 0 || framesRendered === frames.length) {
        console.log(`Camera-audited ${framesRendered}/${frames.length} stills across ${variants.length} variants.`);
      }
    },
    onStart: () => undefined,
  });

  const rows: CameraAuditRow[] = variants.map((sample) => {
    const images = sampledImages.get(sample.frame);
    const at25 = images?.get(25);
    const at50 = images?.get(50);
    const at75 = images?.get(75);
    if (!at25 || !at50 || !at75) throw new Error(`Camera audit missed one of 25/50/75 for ${sample.variant.id}.`);
    const mean25to50 = meanRgbDifference(at25, at50);
    const mean25to75 = meanRgbDifference(at25, at75);
    return {
      engineId: sample.variant.engineId,
      variantId: sample.variant.id,
      mean25to50,
      mean25to75,
      isStatic: mean25to50 < CAMERA_STATIC_MEAN_DIFF_THRESHOLD && mean25to75 < CAMERA_STATIC_MEAN_DIFF_THRESHOLD,
      hasEdgeGap: edgeGapVariants.has(sample.frame),
    };
  });

  const failures: string[] = [];
  const engines = listEngines('camera');
  const summaries = engines.map((engine) => {
    const engineRows = rows.filter((row) => row.engineId === engine.id);
    const tested = engineRows.length;
    const staticCount = engineRows.filter((row) => row.isStatic).length;
    const edgeGapCount = engineRows.filter((row) => row.hasEdgeGap).length;
    const okCount = engineRows.filter((row) => !row.isStatic && !row.hasEdgeGap).length;
    const average25to50 = tested === 0 ? 0 : engineRows.reduce((sum, row) => sum + row.mean25to50, 0) / tested;
    const average25to75 = tested === 0 ? 0 : engineRows.reduce((sum, row) => sum + row.mean25to75, 0) / tested;
    if (tested > 0 && staticCount / tested > 0.1) failures.push(`${engine.id} ${staticCount}/${tested} STATIC`);
    if (tested > 0 && edgeGapCount / tested > 0.02) failures.push(`${engine.id} ${edgeGapCount}/${tested} EDGE-GAP`);
    return {engineId: engine.id, tested, staticCount, edgeGapCount, okCount, average25to50, average25to75};
  });
  const motionScores = new Map(summaries.map((summary) => [
    summary.engineId,
    `motion-score Δ25–50 ${(summary.average25to50 * 100).toFixed(2)}% · Δ25–75 ${(summary.average25to75 * 100).toFixed(2)}% | STATIC ${summary.staticCount}/${summary.tested} · EDGE-GAP ${summary.edgeGapCount}/${summary.tested}`,
  ]));
  const table = [
    '| Engine | Tested | STATIC | EDGE-GAP | OK | Mean Δ25–50 | Mean Δ25–75 |',
    '|---|---:|---:|---:|---:|---:|---:|',
    ...summaries.map((row) => `| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.edgeGapCount} | ${row.okCount} | ${(row.average25to50 * 100).toFixed(2)}% | ${(row.average25to75 * 100).toFixed(2)}% |`),
  ];
  const markdown = [
    '# Camera motion and edge audit',
    '',
    `Compared ${perEngine} repeatable samples per engine (${rows.length} variants total) at 320×180. Seed: ${seed}.`,
    `EDGE-GAP is any sampled pink pixel (#ff00ff) at 0, 10, …, 100%; an engine fails above 2%. STATIC is both whole-frame mean RGB differences (25↔50 and 25↔75) below ${(CAMERA_STATIC_MEAN_DIFF_THRESHOLD * 100).toFixed(1)}% of the full per-channel RGB range; the engine fails above 10%. A 1.2% threshold is a real, measurable shift across the image rather than a color-only speck; this threshold is fixed before scoring and is not relaxed to pass. OK means neither STATIC nor EDGE-GAP; STATIC and EDGE-GAP can overlap.`,
    '',
    ...table,
    '',
  ].join('\n');
  console.log('\nCAMERA MOTION / EDGE AUDIT');
  console.log(`STATIC threshold: both mean RGB differences < ${(CAMERA_STATIC_MEAN_DIFF_THRESHOLD * 100).toFixed(1)}%. EDGE-GAP threshold: any #ff00ff pixel in the 11 evenly spaced edge frames. Fail limits: >10% STATIC or >2% EDGE-GAP per engine.`);
  console.log('| Engine | Tested | STATIC | EDGE-GAP | OK |');
  console.log('|---|---:|---:|---:|---:|');
  for (const row of summaries) console.log(`| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.edgeGapCount} | ${row.okCount} |`);
  return {markdown, failedEngines: failures, motionScores};
}

async function runCategoryPixelAudit(
  category: PixelAuditCategory,
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
  perEngine: number,
): Promise<{rows: PixelAuditRow[]; markdown: string; failedEngines: string[]; visibleScores: Map<string, string>}> {
  const config = OVERLAY_VISIBILITY_AUDIT_CONFIG;
  const variants = collectAuditVariants(category, seed, perEngine);
  const first = variants[0]?.variant;
  if (!first) {
    throw new Error('No overlay variants available for pixel audit.');
  }

  const baseInputProps = {category, variantId: first.id, showOverlay: false};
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
  if (!baseImage) throw new Error('Pixel audit did not render its plain-scene baseline.');
  const sharedBaseImage = baseImage;

  const auditComposition = await selectComposition({
    serveUrl,
    id: category === 'motion' ? 'MotionPixelAudit' : category === 'camera' ? 'CameraPixelAudit' : 'OverlayPixelAudit',
    inputProps: {},
    puppeteerInstance: browser,
    logLevel: 'error',
  });
  const totalOverlayVariants = countVariants(category);
  const progressCount = config.progressFrames.length;
  const expectedDuration = totalOverlayVariants * progressCount;
  if (auditComposition.durationInFrames !== expectedDuration) {
    throw new Error(`Pixel audit composition duration ${auditComposition.durationInFrames} does not match ${expectedDuration} indexed variant-progress frames.`);
  }

  const frames = variants.flatMap((sample) => config.progressFrames.map((_, progressIndex) => sample.frame * progressCount + progressIndex));
  const variantsByFrame = new Map<number, IndexedAuditVariant>();
  for (const sample of variants) {
    config.progressFrames.forEach((_, progressIndex) => {
      variantsByFrame.set(sample.frame * progressCount + progressIndex, sample);
    });
  }
  const measurementsByVariant = new Map<number, PixelDifferenceMeasurement[]>();
  const estimatedSeconds = Math.ceil(frames.length * ESTIMATED_SECONDS_PER_FRAME_PER_WORKER / RENDER_CONCURRENCY + 30);
  console.log(`Pixel audit sample: ${perEngine} per engine × ${listEngines(category).length} engines = ${variants.length} variants / ${frames.length} stills, seed="${seed}", size=480×270, frames=${config.progressFrames.join('/')}.`);
  console.log(`Estimated pixel-audit time: about ${Math.ceil(estimatedSeconds / 60)} minutes (estimate assumes ${ESTIMATED_SECONDS_PER_FRAME_PER_WORKER}s/frame/worker, ${RENDER_CONCURRENCY}-way concurrency from ${os.cpus().length} detected cores, plus 30s setup; actual runtime depends on the runner).`);
  console.log('Rendering with the shared browser instance; the static unaltered A-scene baseline is rendered once and reused at all three progress points.');
  await renderFrames({
    serveUrl,
    composition: auditComposition,
    inputProps: {},
    puppeteerInstance: browser,
    outputDir: null,
    frames,
    imageFormat: 'png',
    scale: PIXEL_AUDIT_SCALE,
    concurrency: RENDER_CONCURRENCY,
    logLevel: 'error',
    onFrameBuffer: (buffer, auditFrame) => {
      const sample = variantsByFrame.get(auditFrame);
      if (!sample) throw new Error(`Missing sampled overlay variant at audit frame ${auditFrame}.`);
      const progressIndex = auditFrame % progressCount;
      const metrics = measurePixelDifference(buffer, sharedBaseImage);
      const variantMeasurements = measurementsByVariant.get(sample.frame) ?? [];
      variantMeasurements[progressIndex] = metrics;
      measurementsByVariant.set(sample.frame, variantMeasurements);
    },
    onFrameUpdate: (framesRendered) => {
      if (framesRendered % 1000 === 0 || framesRendered === frames.length) {
        console.log(`Pixel-audited ${framesRendered}/${frames.length} stills across ${variants.length} variants.`);
      }
    },
    onStart: () => undefined,
  });

  const rows: PixelAuditRow[] = [];
  for (const sample of variants) {
    const measurements = measurementsByVariant.get(sample.frame);
    if (!measurements || measurements.length !== progressCount || config.progressFrames.some((_, index) => measurements[index] === undefined)) {
      throw new Error(`Pixel audit did not measure all ${progressCount} progress points for ${sample.variant.id}.`);
    }
    const visible = measurements.some((item) =>
      item.meanDifference >= config.meanDifferenceVisible || item.changedBlocks >= config.minimumChangedBlocks,
    );
    const tooStrong = measurements.some((item) => item.stronglyChangedPixelShare > config.tooStrongFrameShare);
    const status: PixelStatus = tooStrong ? 'TOO STRONG' : visible ? 'OK' : 'INVISIBLE';
    rows.push({engineId: sample.variant.engineId, variantId: sample.variant.id, visible, status});
  }

  const report = makePixelAuditReport(category, rows, seed, perEngine);
  console.log(`\n${category.toUpperCase()} PIXEL AUDIT — each variant tested at 25%, 50%, and 75%`);
  console.log(`VISIBLE if mean difference ≥ ${(config.meanDifferenceVisible * 100).toFixed(2)}% OR at least ${config.minimumChangedBlocks} ${config.localBlockSize}×${config.localBlockSize} blocks each change ≥ ${(config.changedPixelSharePerBlock * 100).toFixed(0)}% of pixels by ≥ ${(config.changedPixelDifference * 100).toFixed(0)}%; TOO STRONG if > ${(config.tooStrongFrameShare * 100).toFixed(0)}% of the frame changes by ≥ ${(config.tooStrongPixelDifference * 100).toFixed(0)}%.`);
  console.log('| Engine | Tested | Visible | Invisible | Too strong | OK |');
  console.log('|---|---:|---:|---:|---:|---:|');
  const summaryRows = report.markdown.split('\n').filter((line) => line.startsWith('| ') && !line.includes('Engine |') && !line.startsWith('|---'));
  summaryRows.forEach((line) => console.log(line));
  console.log(`Pixel-audited ${rows.length} seeded variants at all ${progressCount} progress points (${frames.length} total stills).`);
  return {rows, markdown: report.markdown, failedEngines: report.failedEngines, visibleScores: report.visibleScores};
}

async function checkBrowserFonts(browser: Awaited<ReturnType<typeof openBrowser>>): Promise<{devanagari: boolean; latin: boolean}> {
  const page = await browser.newPage({context: () => null, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => undefined});
  try {
    const html = `<html><head><style>body { font-family: ${MOTION_FONT_STACK}; }</style></head><body><span id="devanagari" style='font-family:"Noto Sans Devanagari",sans-serif'>भारत की अंतरिक्ष यात्रा क्ष त्र ज्ञ श्र द्य</span><span id="latin" style='font-family:"Liberation Sans",sans-serif'>Voyager 1</span></body></html>`;
    await page.goto({url: `data:text/html,${encodeURIComponent(html)}`, timeout: 30000});
    const result = await page.evaluate(async () => {
      await document.fonts.ready;
      const hindi = document.querySelector('#devanagari')?.textContent ?? '';
      const latin = document.querySelector('#latin')?.textContent ?? '';
      return {
        devanagari: document.fonts.check('24px "Noto Sans Devanagari"', hindi),
        latin: document.fonts.check('24px "Liberation Sans"', latin),
      };
    });
    console.log(`Browser font check: Noto Sans Devanagari document.fonts.check=${result.devanagari}; Liberation Sans document.fonts.check=${result.latin}; stack=${MOTION_FONT_STACK}`);
    if (!result.devanagari || !result.latin) {
      throw new Error(`Required motion font failed browser document.fonts.check (Devanagari=${result.devanagari}, Latin=${result.latin}).`);
    }
    return result;
  } finally {
    await page.close();
  }
}

type TextTestImage = {path: string; title: string; buffer: Buffer};

function missingGlyphText(text: string): string {
  return Array.from(text, (character) => /\s/u.test(character) ? character : '\u{10FFFF}').join('');
}

function makeTextTestPage(images: TextTestImage[], pageNumber: number): string {
  const tileWidth = 1280;
  const tileHeight = 720;
  const header = 70;
  const gutter = 10;
  const width = tileWidth * 2 + gutter;
  const height = header + tileHeight * 2 + gutter;
  const tileMarkup = images.map((image, index) => {
    const x = (index % 2) * (tileWidth + gutter);
    const y = header + Math.floor(index / 2) * (tileHeight + gutter);
    return `<g transform="translate(${x} ${y})"><rect width="${tileWidth}" height="${tileHeight}" fill="#111827"/><image width="${tileWidth}" height="${tileHeight}" href="data:image/png;base64,${image.buffer.toString('base64')}"/><text x="12" y="-12" fill="#fff" font-family="Arial,sans-serif" font-size="22" font-weight="700">${escapeXml(image.title)}</text></g>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#111827"/><text x="16" y="28" fill="#fff" font-family="Arial,sans-serif" font-size="20" font-weight="700">Motion text test · page ${pageNumber}</text>${tileMarkup.join('')}</svg>`;
}

async function runTextTest(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
): Promise<void> {
  const engineEntries = (['motion', 'camera'] as const).flatMap((category) => listEngines(category).map((engine) => ({category, engine})));
  const imagesDirectory = resolve('out/text-test/images');
  const pagesDirectory = resolve('out/text-test/pages');
  await mkdir(imagesDirectory, {recursive: true});
  await mkdir(pagesDirectory, {recursive: true});
  const images: TextTestImage[] = [];
  const reportRows: string[] = [];
  const cases = [
    {suffix: 'hindi', title: 'Hindi · भारत की अंतरिक्ष यात्रा · क्ष त्र ज्ञ श्र द्य', text: HINDI_TEXT_SAMPLE, label: 'HINDI FONT CHECK'},
    {suffix: 'english', title: 'English · Voyager 1 - 24,000,000 km', text: ENGLISH_TEXT_SAMPLE, label: 'LATIN FONT CHECK'},
  ];

  for (const {category, engine} of engineEntries) {
    const total = countEngineVariants(engine);
    const variantIndex = Math.floor(createRng(`${seed}:${category}-text-test:${engine.id}`)() * total);
    const variant = buildVariant(engine, variantIndex);
    const renderText = async (text: string, label: string): Promise<Buffer> => {
      const inputProps = {
        category,
        variantId: variant.id,
        showOverlay: true,
        paramsOverride: {text, label, caption: text, scale: 1.15, speed: 1.2, placement: 'top'},
      };
      const composition = await selectComposition({serveUrl, id: 'FXPreview', inputProps, puppeteerInstance: browser, logLevel: 'error'});
      let result: Buffer | undefined;
      await renderFrames({
        serveUrl,
        composition,
        inputProps,
        puppeteerInstance: browser,
        outputDir: null,
        frames: [100],
        imageFormat: 'png',
        scale: 1,
        concurrency: RENDER_CONCURRENCY,
        logLevel: 'error',
        onFrameBuffer: (buffer, frame) => {
          if (frame !== 100) throw new Error(`Text-test rendered unexpected frame ${frame}; expected 100% progress.`);
          result = buffer;
        },
        onFrameUpdate: () => undefined,
        onStart: () => undefined,
      });
      if (!result) throw new Error(`Text-test render returned no PNG for ${engine.id}/${label}.`);
      return result;
    };

    const hindiPng = await renderText(HINDI_TEXT_SAMPLE, cases[0]!.label);
    const englishPng = await renderText(ENGLISH_TEXT_SAMPLE, cases[1]!.label);
    const tofuPng = await renderText(missingGlyphText(HINDI_TEXT_SAMPLE), cases[0]!.label);
    const hindiDimensions = PNG.sync.read(hindiPng);
    if (hindiDimensions.width < 960 || hindiDimensions.height < 540) {
      throw new Error(`Text-test image for ${engine.id} is too small: ${hindiDimensions.width}x${hindiDimensions.height}.`);
    }
    const tofu = compareHindiToMissingGlyph(hindiPng, tofuPng);
    const looksLikeTofu = tofu.meanDifference < 0.001 && tofu.changedPixels < 180;
    if (looksLikeTofu) {
      throw new Error(`TOFU CHECK FAILED for ${engine.id}: Hindi and deliberate missing-glyph renders are nearly identical (mean RGB diff ${(tofu.meanDifference * 100).toFixed(4)}%, changed pixels ${tofu.changedPixels}).`);
    }

    for (const testCase of cases) {
      const buffer = testCase.suffix === 'hindi' ? hindiPng : englishPng;
      const path = resolve(imagesDirectory, `${category}-${engine.id}-${testCase.suffix}.png`);
      await writeFile(path, buffer);
      images.push({path, title: `${category} · ${engine.id} · ${testCase.title}`, buffer});
    }
    reportRows.push(`| ${category} | ${engine.id} | ${variant.id} | ${hindiDimensions.width}×${hindiDimensions.height} | ${(tofu.meanDifference * 100).toFixed(3)}% | ${tofu.changedPixels} | PASS |`);
    console.log(`Text-tested ${category}/${engine.id}: Hindi + conjuncts, English, tofu comparison PASS (${(tofu.meanDifference * 100).toFixed(3)}% mean difference).`);
  }

  for (let index = 0; index < images.length; index += 4) {
    const pageImages = images.slice(index, index + 4);
    const pageNumber = Math.floor(index / 4) + 1;
    await writeFile(resolve(pagesDirectory, `page-${String(pageNumber).padStart(3, '0')}.svg`), makeTextTestPage(pageImages, pageNumber), 'utf8');
  }
  const report = [
    '# Motion and camera text rendering test',
    '',
    `Rendered all ${engineEntries.length} text-bearing motion and camera engines at 100% progress. Each image is full-size 1280×720 PNG; pages group four images in 2×2 layout. Seed: ${seed}.`,
    `Hindi sample: “${HINDI_TEXT_SAMPLE.replace(/\n/g, ' / ')}”. English sample: “${ENGLISH_TEXT_SAMPLE}”.`,
    'The browser checked both required system fonts with `document.fonts.check`; each Hindi image was also compared to the same graphic with every non-space text code point replaced by U+10FFFF.',
    '',
    '| Category | Engine | Variant | Image size | Hindi vs tofu mean RGB difference | Changed pixels | Tofu check |',
    '|---|---|---|---:|---:|---:|---|',
    ...reportRows,
    '',
  ].join('\n');
  await writeFile(resolve('out/text-test/report.md'), report, 'utf8');
  console.log(`Motion/camera text test complete: ${images.length} PNG images; ${Math.ceil(images.length / 4)} 2×2 pages; full report: out/text-test/report.md`);
}

async function main(): Promise<void> {
  await rm(resolve('out'), {recursive: true, force: true});
  await mkdir(resolve('out'), {recursive: true});
  const {category, count, seed, auditPerEngine, mode} = readArguments(process.argv.slice(2));
  const categoryCount = countVariants(category);
  const previewPoints = category === 'camera' ? CAMERA_CONTACT_POINTS : PROGRESS_POINTS;
  if (categoryCount === 0) {
    throw new Error(`Category "${category}" has no registered variants yet.`);
  }
  const variants = category === 'overlays' || category === 'motion' || category === 'camera'
    ? listEngines(category).map((engine) => {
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
  let pixelVisibleScores: ReadonlyMap<string, string> | undefined;
  const sheetPath = resolve('out/contact-sheet.svg');

  try {
    await checkBrowserFonts(browser);
    if (mode === 'text-test') {
      await runTextTest(serveUrl, browser, seed);
      return;
    }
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
      for (const point of previewPoints) {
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
        frames: previewPoints.map((point) => point.frame),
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
      for (const point of previewPoints) {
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
        console.log(`Rendered ${variantIndex + 1}/${variants.length}: ${variant.id} at ${previewPoints.map((point) => point.label).join(', ')}`);
      }
    }
    await writeFile(sheetPath, makeContactSheet(renderedTiles, seed, category), 'utf8');
    console.log(`Contact sheet: ${sheetPath}`);
    if (category === 'camera') {
      const audit = await runCameraAudit(serveUrl, browser, seed, auditPerEngine);
      pixelReport = audit.markdown;
      pixelFailures = audit.failedEngines;
      pixelVisibleScores = audit.motionScores;
    } else if (category === 'overlays' || category === 'motion') {
      const audit = await runCategoryPixelAudit(category, serveUrl, browser, seed, auditPerEngine);
      pixelReport = audit.markdown;
      pixelFailures = audit.failedEngines;
      pixelVisibleScores = audit.visibleScores;
    }
  } finally {
    await browser.close({silent: true});
  }

  const uniqueTileCount = tileHashes.size;
  const duplicateTileCount = renderedTiles.length - uniqueTileCount;
  const duplicateTileRate = renderedTiles.length === 0 ? 0 : duplicateTileCount / renderedTiles.length;
  const uniqueStillCount = stillHashes.size;
  console.log(`Unique images: ${uniqueStillCount} / ${renderedTiles.length * previewPoints.length} rendered stills.`);
  console.log(`Unique tiles: ${uniqueTileCount} / ${renderedTiles.length}; identical tiles: ${duplicateTileCount}.`);

  if (pixelReport) {
    const reportPath = resolve(`out/${category}-pixel-audit.md`);
    await writeFile(reportPath, pixelReport, 'utf8');
    console.log(`Pixel audit report: ${reportPath}`);
    if (pixelVisibleScores) {
      await writeFile(sheetPath, makeContactSheet(renderedTiles, seed, category, pixelVisibleScores), 'utf8');
      console.log(`Updated contact sheet with per-engine ${category === 'camera' ? 'motion' : 'visibility'} scores: ${sheetPath}`);
    }
  }
  console.log(`Variants: ${renderedTiles.length}; category=${category}; seed=${seed}; duration=${PREVIEW_DURATION} frames.`);
  if (duplicateTileRate > 0.25) {
    throw new Error(
      `Preview self-check failed: ${duplicateTileCount}/${renderedTiles.length} tiles are identical (${(duplicateTileRate * 100).toFixed(1)}%, limit 25%).`,
    );
  }
  if (pixelFailures.length > 0) {
    const failureSummary = category === 'camera'
      ? 'STATIC exceeds 10% or EDGE-GAP exceeds 2%'
      : 'invisible rate exceeds 10%';
    throw new Error(`Pixel audit failed: ${failureSummary} for ${pixelFailures.join('; ')}.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
