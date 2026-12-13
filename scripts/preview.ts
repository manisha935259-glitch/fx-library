// scripts/preview.ts — Render seeded contact sheets, phone-readable pages, and short FX clips.
// Usage: npm run preview -- --category camera --mode pages --seed 1
import {createHash} from 'node:crypto';
import {appendFile, mkdir, rm, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as os from 'node:os';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderFrames, renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {PNG} from 'pngjs';
import {buildVariant, CATEGORIES, countEngineVariants, countVariants, createRng, listEngines, listVariants, MOTION_FONT_STACK} from '../src/fx';
import type {Category, Engine, Variant} from '../src/fx';
import {OVERLAY_VISIBILITY_AUDIT_CONFIG} from '../src/fx/overlays/auditConfig';
import {ENGLISH_TEXT_SAMPLE, HINDI_TEXT_SAMPLE, compareHindiToMissingGlyph} from './motion-text-test';
import {CAMERA_AUDIT_PROGRESS_FRAMES} from '../src/CameraPixelAudit';
import {SEQUENCE_AUDIT_PROGRESS_FRAMES, SEQUENCE_LEGACY_DIAGNOSTIC_FRAMES, SEQUENCE_PIXEL_RENDER_FRAMES} from '../src/SequencePixelAudit';
import {SAMPLE_SEQUENCE_ITEMS} from '../src/fx/sequence/sampleItems';
import {COMPOSE_AUDIT_PROGRESS, TRANSITION_AUDIT_PROGRESS} from '../src/ComposePixelAudit';
import {COMPOSE_DEMOS, getComposeDemoTextArea, getComposeDemoTransitionVariant} from '../src/fx/compose';
import {inspectImagePixels} from './image-audit';

const DEFAULT_CATEGORY: Category = 'transitions';
type PreviewMode = 'contact' | 'pages' | 'clips' | 'text-test';
const DEFAULT_COUNT = 24;
const DEFAULT_SEED = '1';
const DEFAULT_AUDIT_PER_ENGINE = 60;
const PREVIEW_DURATION = 241; // Eight seconds at 30 fps; enough time to pass five sequence stops.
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
const CAMERA_CONTACT_POINTS = [0, 33, 66, 100].map((percent) => ({label: `${percent}%`, frame: Math.round((PREVIEW_DURATION - 1) * percent / 100)}));
const GAP = 12;
const PADDING = 16;
const PIXEL_AUDIT_SCALE = 0.375; // 1280×720 scaled to 480×270 for audit renders.
const RENDER_CONCURRENCY = Math.min(os.cpus().length, 4);
const MAX_AUDIT_PER_ENGINE = 250;
const ESTIMATED_SECONDS_PER_FRAME_PER_WORKER = 0.8;
const PROGRESS_POINTS = OVERLAY_VISIBILITY_AUDIT_CONFIG.progressFrames.map((progress) => ({label: `${progress}%`, frame: Math.round((PREVIEW_DURATION - 1) * progress / 100)}));
const COMPOSE_PREVIEW_POINTS = [0, 33, 66, 100].map((progress) => ({label: `${progress}%`, frame: Math.round((PREVIEW_DURATION - 1) * progress / 100)}));

type Thumbnail = {label: string; base64: string; hash: string};
type RenderedTile = {variant: Variant; thumbnails: Thumbnail[]; hash: string};
type PixelStatus = 'INVISIBLE' | 'TOO STRONG' | 'OK';
type PixelAuditRow = {engineId: string; variantId: string; visible: boolean; status: PixelStatus};
type PixelAuditCategory = 'overlays' | 'motion' | 'camera' | 'sequence' | 'compose' | 'transitions';

function readArguments(args: string[]): {category: Category; count: number; seed: string; auditPerEngine: number; mode: PreviewMode; engineName?: string; clipsPerEngine: number; limit: number} {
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
  const auditCategory = category === 'motion' || category === 'camera' || category === 'sequence' || category === 'compose' ? category : 'overlays';
  const maxAuditPerEngine = Math.min(MAX_AUDIT_PER_ENGINE, ...listEngines(auditCategory).map(countEngineVariants));
  if (!Number.isInteger(auditPerEngine) || auditPerEngine < 1 || auditPerEngine > maxAuditPerEngine) {
    throw new Error(`Audit per engine must be a whole number from 1 to ${maxAuditPerEngine}, got: ${rawAuditPerEngine}`);
  }
  const rawMode = values.get('mode') ?? 'pages';
  if (rawMode !== 'contact' && rawMode !== 'pages' && rawMode !== 'clips' && rawMode !== 'text-test') {
    throw new Error(`Unknown preview mode "${rawMode}". Valid: contact, pages, clips, text-test`);
  }
  if (rawMode === 'text-test' && category !== 'motion' && category !== 'camera' && category !== 'sequence' && category !== 'compose') {
    throw new Error('The text-test mode must target --category motion, --category camera, --category sequence, or --category compose.');
  }
  const engineName = values.get('engine')?.trim() || undefined;
  if (engineName && rawMode === 'contact') {
    throw new Error('The --engine focused view requires --mode pages or --mode clips; use pages for six large variant images.');
  }
  const rawClipsPerEngine = values.get('clips-per-engine') ?? '1';
  const clipsPerEngine = Number(rawClipsPerEngine);
  if (!Number.isInteger(clipsPerEngine) || clipsPerEngine < 1 || clipsPerEngine > 3) {
    throw new Error(`Clips per engine must be a whole number from 1 to 3, got: ${rawClipsPerEngine}`);
  }
  const rawLimit = values.get('limit') ?? '0';
  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 0) throw new Error(`Limit must be a whole number of 0 or more, got: ${rawLimit}`);
  return {category, count, seed: values.get('seed') ?? DEFAULT_SEED, auditPerEngine, mode: rawMode, engineName, clipsPerEngine, limit};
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


type EngineSample = {engine: Engine; variant: Variant};

function normalizeEngineName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function selectCategoryEngines(category: Category, engineName?: string): Engine[] {
  const engines = listEngines(category);
  if (engines.length === 0) throw new Error(`Category "${category}" has no registered engines to preview.`);
  if (!engineName) return engines;
  const target = normalizeEngineName(engineName);
  const match = engines.find((engine) => normalizeEngineName(engine.id) === target || normalizeEngineName(engine.name) === target);
  if (!match) {
    const choices = engines.map((engine) => `${engine.name} (${engine.id})`).join(', ');
    throw new Error(`Unknown engine "${engineName}" in ${category}. Choose one of: ${choices}`);
  }
  return [match];
}

function chooseEngineSamples(category: Category, engines: Engine[], perEngine: number, seed: string): EngineSample[] {
  return engines.flatMap((engine) => {
    const total = countEngineVariants(engine);
    if (perEngine > total) throw new Error(`Engine ${engine.id} has only ${total} variants; cannot sample ${perEngine}.`);
    const indices = sampleUnique(Array.from({length: total}, (_, index) => index), perEngine, `${seed}:${category}:${engine.id}:preview`);
    return indices.map((index) => ({engine, variant: buildVariant(engine, index)}));
  });
}

function formatParams(params: Variant['params']): string {
  const entries = Object.entries(params).map(([key, value]) => `${key}=${String(value)}`);
  const full = entries.length > 0 ? entries.join('  ·  ') : '(no parameters)';
  return full.length > 250 ? `${full.slice(0, 247)}…` : full;
}

type RenderedStill = {label: string; buffer: Buffer};
type BlankCheckResult = ReturnType<typeof inspectImagePixels> & {name: string};

function logBlankCheck(name: string, compositionId: string, inputProps: Record<string, unknown>, buffer: Buffer): BlankCheckResult {
  const image = inspectImagePixels(buffer);
  const result = {...image, name};
  console.log(`[BLANK CHECK] ${name} composition=${compositionId} captureFrame=0 inputProps=${JSON.stringify(inputProps)} size=${image.width}x${image.height} uniqueColours=${image.uniqueColours} luminanceStdDev=${image.standardDeviation.toFixed(2)} dominantColourShare=${(image.dominantShare * 100).toFixed(3)}% status=${image.blank ? 'BLANK' : 'OK'}`);
  return result;
}

async function renderVariantStills(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  category: Category,
  variant: Variant,
  framePoints: readonly {label: string; frame: number}[],
  jpegQuality = 92,
  scale = 1,
  showOverlay = true,
): Promise<RenderedStill[]> {
  const inputProps = {category, variantId: variant.id, showOverlay};
  const composition = await selectComposition({serveUrl, id: 'FXPreview', inputProps, puppeteerInstance: browser, logLevel: 'error'});
  if (composition.props.variantId !== variant.id || composition.props.category !== category) {
    throw new Error(`Preview props mismatch while rendering ${category}/${variant.id}.`);
  }
  const buffers = new Map<number, Buffer>();
  await renderFrames({
    serveUrl, composition, inputProps, puppeteerInstance: browser, outputDir: null,
    frames: framePoints.map((point) => point.frame), imageFormat: 'jpeg', jpegQuality, scale,
    concurrency: RENDER_CONCURRENCY, logLevel: 'error',
    onFrameBuffer: (buffer, frame) => { buffers.set(frame, buffer); },
    onFrameUpdate: () => undefined, onStart: () => undefined,
  });
  return framePoints.map((point) => {
    const buffer = buffers.get(point.frame);
    if (!buffer) throw new Error(`Missing ${point.label} still for ${variant.id}.`);
    return {label: point.label, buffer};
  });
}

async function checkContactSheetImage(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  svg: string,
  category: Category,
  tileCount: number,
  blankChecks: BlankCheckResult[],
): Promise<void> {
  const compositionId = 'FXArtifactImageAudit';
  const inputProps = {src: `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`};
  const composition = await selectComposition({serveUrl, id: compositionId, inputProps, puppeteerInstance: browser, logLevel: 'error'});
  const result = await renderStill({serveUrl, composition, inputProps, frame: 0, output: null, imageFormat: 'png', scale: 1, puppeteerInstance: browser, logLevel: 'error'});
  if (!result.buffer) throw new Error('Contact-sheet raster check returned no image.');
  blankChecks.push(logBlankCheck('contact-sheet.svg', compositionId, {category, tileCount}, result.buffer));
}

async function renderPageSelfTest(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  directory: string,
  blankChecks: BlankCheckResult[],
): Promise<void> {
  const compositionId = 'FXPreviewPageSelfTest';
  const inputProps = {};
  const composition = await selectComposition({serveUrl, id: compositionId, inputProps, puppeteerInstance: browser, logLevel: 'error'});
  const result = await renderStill({serveUrl, composition, inputProps, frame: 0, output: null, imageFormat: 'png', scale: 1, puppeteerInstance: browser, logLevel: 'error'});
  if (!result.buffer) throw new Error('Page self-test render returned no PNG.');
  const name = '00-selftest.png';
  await writeFile(resolve(directory, name), result.buffer);
  blankChecks.push(logBlankCheck(name, compositionId, inputProps, result.buffer));
}

async function renderPhonePages(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  category: Category,
  seed: string,
  samples: EngineSample[],
  focusedEngine: boolean,
  blankChecks: BlankCheckResult[],
): Promise<void> {
  const directory = resolve('out/pages');
  await mkdir(directory, {recursive: true});
  await renderPageSelfTest(serveUrl, browser, directory, blankChecks);
  const points = [0, 33, 66, 100].map((percent) => ({label: `${percent}%`, frame: Math.round((PREVIEW_DURATION - 1) * percent / 100)}));
  const indexLines = [
    `# ${category} preview pages`,
    '',
    `Seed: ${seed}. Each PNG is 1080 pixels wide and shows one variant at 0%, 33%, 66%, and 100%.`,
    '',
    '- [Page render self-test](00-selftest.png)',
  ];
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];
    if (!sample) continue;
    const stills = await renderVariantStills(serveUrl, browser, category, sample.variant, points);
    const inputProps = {
      category,
      engineName: sample.engine.name,
      variantId: sample.variant.id,
      paramsText: formatParams(sample.variant.params),
      frames: stills.map((still) => ({label: still.label, src: `data:image/jpeg;base64,${still.buffer.toString('base64')}`})),
    };
    const compositionId = 'FXPreviewPage';
    // Select and render with the exact same real props; no empty placeholder props are used.
    const composition = await selectComposition({serveUrl, id: compositionId, inputProps, puppeteerInstance: browser, logLevel: 'error'});
    if (composition.props.category !== category || composition.props.engineName !== sample.engine.name || composition.props.variantId !== sample.variant.id) {
      throw new Error(`Page composition props were not resolved for ${sample.variant.id}: ${JSON.stringify({category: composition.props.category, engineName: composition.props.engineName, variantId: composition.props.variantId})}`);
    }
    const result = await renderStill({serveUrl, composition, inputProps, frame: 0, output: null, imageFormat: 'png', scale: 1, puppeteerInstance: browser, logLevel: 'error'});
    if (!result.buffer) throw new Error(`No PNG returned for phone page ${sample.variant.id}.`);
    const sequence = String(index + 1).padStart(2, '0');
    const filename = focusedEngine
      ? `${sequence}-${sample.engine.id}-${sample.variant.id}.png`
      : `${sequence}-${sample.engine.id}.png`;
    await writeFile(resolve(directory, filename), result.buffer);
    const shortProps = {category, engineName: sample.engine.name, variantId: sample.variant.id, paramsText: inputProps.paramsText, frameLabels: points.map((point) => point.label)};
    blankChecks.push(logBlankCheck(filename, compositionId, shortProps, result.buffer));
    indexLines.push(`${sequence}. [${sample.engine.name} · ${sample.variant.id}](${filename}) — ${formatParams(sample.variant.params)}`);
  }
  await writeFile(resolve(directory, 'index.md'), `${indexLines.join('\n')}\n`, 'utf8');
  console.log(`Phone-readable PNG pages and index: ${directory}`);
}

async function auditComposeClipContinuity(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  sample: EngineSample,
): Promise<{engineId: string; variantId: string; uniformFrames: number[]; maxAdjacentDifference: number}> {
  const inputProps = {category: 'compose' as const, variantId: sample.variant.id, showOverlay: true};
  const composition = await selectComposition({serveUrl, id: 'FXPreview', inputProps, puppeteerInstance: browser, logLevel: 'error'});
  const frames = Array.from({length: PREVIEW_DURATION}, (_, frame) => frame);
  const captures = new Map<number, Buffer>();
  await renderFrames({
    serveUrl, composition, inputProps, puppeteerInstance: browser, outputDir: null,
    frames, imageFormat: 'png', scale: PIXEL_AUDIT_SCALE, concurrency: RENDER_CONCURRENCY, logLevel: 'error',
    onFrameBuffer: (buffer, frame) => { captures.set(frame, buffer); },
    onFrameUpdate: (rendered) => { if (rendered % 100 === 0 || rendered === frames.length) console.log(`Compose clip continuity ${sample.engine.id}: ${rendered}/${frames.length} consecutive frames.`); },
    onStart: () => undefined,
  });
  const uniformFrames: number[] = [];
  let maxAdjacentDifference = 0;
  for (let frame = 0; frame < frames.length; frame++) {
    const current = captures.get(frame);
    if (!current) throw new Error(`Compose clip continuity missed ${sample.engine.id} frame ${frame}.`);
    if (inspectImagePixels(current).blank) uniformFrames.push(frame);
    if (frame > 0) {
      const previous = captures.get(frame - 1);
      if (!previous) throw new Error(`Compose clip continuity missed ${sample.engine.id} frame ${frame - 1}.`);
      maxAdjacentDifference = Math.max(maxAdjacentDifference, meanRgbDifference(previous, current));
    }
  }
  return {engineId: sample.engine.id, variantId: sample.variant.id, uniformFrames, maxAdjacentDifference};
}

async function renderEngineClips(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  category: Category,
  samples: EngineSample[],
  blankChecks: BlankCheckResult[],
): Promise<string[]> {
  const directory = resolve('out/clips');
  await mkdir(directory, {recursive: true});
  const continuityRows: Awaited<ReturnType<typeof auditComposeClipContinuity>>[] = [];
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];
    if (!sample) continue;
    const inputProps = {category, variantId: sample.variant.id, showOverlay: true};
    const composition = await selectComposition({serveUrl, id: 'FXPreview', inputProps, puppeteerInstance: browser, logLevel: 'error'});
    const sequence = String(index + 1).padStart(2, '0');
    const filename = `${sequence}-${sample.engine.id}-${sample.variant.id}.mp4`;
    const outputLocation = resolve(directory, filename);
    await renderMedia({
      serveUrl, composition, inputProps, puppeteerInstance: browser, outputLocation,
      codec: 'h264', crf: 28, pixelFormat: 'yuv420p', scale: 0.5,
      frameRange: [0, category === 'compose' ? PREVIEW_DURATION - 1 : 89], concurrency: RENDER_CONCURRENCY, muted: true,
      overwrite: true, logLevel: 'error',
    });
    const thumbnails = await renderVariantStills(serveUrl, browser, category, sample.variant, [
      {label: '0%', frame: 0}, {label: '50%', frame: Math.floor((PREVIEW_DURATION - 1) / 2)}, {label: '100%', frame: PREVIEW_DURATION - 1},
    ], 82, 0.5);
    for (const thumbnail of thumbnails) {
      blankChecks.push(logBlankCheck(`${filename} thumbnail ${thumbnail.label}`, 'FXPreview', {category, variantId: sample.variant.id, frame: thumbnail.label}, thumbnail.buffer));
    }
    if (category === 'compose') continuityRows.push(await auditComposeClipContinuity(serveUrl, browser, sample));
    console.log(`Rendered clip ${index + 1}/${samples.length}: ${filename} (640×360, 8s).`);
  }
  if (continuityRows.length > 0) {
    const report = [
      '# Compose clip consecutive-frame check', '',
      'Each selected compose clip was checked at 320×180 across all 241 frames. The same unchanged BLANK detector was applied to every frame; every consecutive pair was compared using mean RGB difference. Any uniform frame is treated as a one-frame flash and fails, including a solid-color dip.', '',
      '| Demo engine | variant | uniform frames | max adjacent mean RGB Δ | result |',
      '|---|---|---|---:|---|',
      ...continuityRows.map((row) => `| ${row.engineId} | ${row.variantId} | ${row.uniformFrames.length ? row.uniformFrames.join(', ') : 'none'} | ${(row.maxAdjacentDifference * 100).toFixed(2)}% | ${row.uniformFrames.length ? 'FAIL' : 'PASS'} |`),
      '',
    ].join('\n');
    const reportPath = resolve(directory, 'compose-clip-continuity.md');
    await writeFile(reportPath, report, 'utf8');
    console.log(report);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${report}\n`, 'utf8');
  }
  console.log(`MP4 clips: ${directory}`);
  return continuityRows.flatMap((row) => row.uniformFrames.length ? [`${row.engineId} ${row.variantId} uniform-frame flash at ${row.uniformFrames.join(', ')}`] : []);
}

function githubAnnotationEscape(text: string): string {
  return text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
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

// Compose audits use this exact sentinel because registered transitions may legitimately use magenta.
function containsComposeSentinelPixel(buffer: Buffer): boolean {
  const png = PNG.sync.read(buffer);
  for (let offset = 0; offset < png.data.length; offset += 4) {
    if (png.data[offset] === 1 && png.data[offset + 1] === 2 && png.data[offset + 2] === 3) return true;
  }
  return false;
}

function matchesSolidHexColor(buffer: Buffer, color: unknown): boolean {
  if (typeof color !== 'string' || !/^#[\da-f]{6}$/iu.test(color)) return false;
  const expected = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
  const png = PNG.sync.read(buffer);
  for (let offset = 0; offset < png.data.length; offset += 4) {
    if ([0, 1, 2].some((channel) => Math.abs((png.data[offset + channel] ?? 0) - (expected[channel] ?? 0)) > 2)) return false;
  }
  return true;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const lower = sorted[middle - 1];
  const upper = sorted[middle];
  return sorted.length % 2 === 0 && lower !== undefined && upper !== undefined ? (lower + upper) / 2 : sorted[middle] ?? 0;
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

async function runSequenceAudit(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
  perEngine: number,
): Promise<{markdown: string; failedEngines: string[]; motionScores: Map<string, string>}> {
  const variants = collectAuditVariants('sequence', seed, perEngine);
  if (variants.length === 0) throw new Error('No sequence variants available for pixel audit.');
  const composition = await selectComposition({
    serveUrl,
    id: 'SequencePixelAudit',
    inputProps: {},
    puppeteerInstance: browser,
    logLevel: 'error',
  });
  const progressFrames = SEQUENCE_AUDIT_PROGRESS_FRAMES;
  const renderProgressFrames = SEQUENCE_PIXEL_RENDER_FRAMES;
  const framesPerVariant = renderProgressFrames.length;
  const expectedDuration = countVariants('sequence') * framesPerVariant;
  if (composition.durationInFrames !== expectedDuration) {
    throw new Error(`Sequence audit composition duration ${composition.durationInFrames} does not match ${expectedDuration} indexed progress frames.`);
  }
  const frames = variants.flatMap((sample) => renderProgressFrames.map((_, index) => sample.frame * framesPerVariant + index));
  const sampleByFrame = new Map<number, IndexedAuditVariant>();
  for (const sample of variants) renderProgressFrames.forEach((_, index) => sampleByFrame.set(sample.frame * framesPerVariant + index, sample));
  const images = new Map<number, Map<number, Buffer>>();
  const edgeGapVariants = new Set<number>();
  console.log(`Sequence pixel audit: ${perEngine} seeded samples × ${listEngines('sequence').length} engines = ${variants.length} variants; 11-point all-pairs motion/edge audit at 0–100% by 10%, plus 25/75% legacy-only diagnostics; 320×180.`);
  console.log(`Rendering ${frames.length} sampled sequence stills with ${RENDER_CONCURRENCY}-way concurrency from ${os.cpus().length} detected cores.`);
  await renderFrames({
    serveUrl, composition, inputProps: {}, puppeteerInstance: browser, outputDir: null,
    frames, imageFormat: 'png', scale: CAMERA_AUDIT_SCALE, concurrency: RENDER_CONCURRENCY, logLevel: 'error',
    onFrameBuffer: (buffer, auditFrame) => {
      const sample = sampleByFrame.get(auditFrame);
      if (!sample) throw new Error(`Missing sampled sequence variant at audit frame ${auditFrame}.`);
      const progress = renderProgressFrames[auditFrame % framesPerVariant];
      if (progress === undefined) throw new Error(`Missing sequence progress for audit frame ${auditFrame}.`);
      if (progressFrames.includes(progress as (typeof progressFrames)[number]) && containsHotPinkPixel(buffer)) edgeGapVariants.add(sample.frame);
      const byProgress = images.get(sample.frame) ?? new Map<number, Buffer>();
      byProgress.set(progress, buffer);
      images.set(sample.frame, byProgress);
    },
    onFrameUpdate: (rendered) => {
      if (rendered % 1000 === 0 || rendered === frames.length) console.log(`Sequence-audited ${rendered}/${frames.length} stills across ${variants.length} variants.`);
    },
    onStart: () => undefined,
  });

  const rows = variants.map((sample) => {
    const byProgress = images.get(sample.frame);
    if (!byProgress || progressFrames.some((progress) => !byProgress.has(progress))) {
      throw new Error(`Sequence audit missed one of 11 progress frames for ${sample.variant.id}.`);
    }
    const orderedImages = progressFrames.map((progress) => byProgress.get(progress) as Buffer);
    let largestPairDifference = 0;
    for (let first = 0; first < orderedImages.length; first++) {
      for (let second = first + 1; second < orderedImages.length; second++) {
        largestPairDifference = Math.max(largestPairDifference, meanRgbDifference(orderedImages[first]!, orderedImages[second]!));
      }
    }
    const at25 = byProgress.get(25);
    const at50 = byProgress.get(50);
    const at75 = byProgress.get(75);
    if (!at25 || !at50 || !at75 || !SEQUENCE_LEGACY_DIAGNOSTIC_FRAMES.includes(25) || !SEQUENCE_LEGACY_DIAGNOSTIC_FRAMES.includes(75)) throw new Error(`Sequence audit missed legacy diagnostic frames for ${sample.variant.id}.`);
    const legacy25to50 = meanRgbDifference(at25, at50);
    const legacy25to75 = meanRgbDifference(at25, at75);
    const legacyStatic = legacy25to50 < CAMERA_STATIC_MEAN_DIFF_THRESHOLD && legacy25to75 < CAMERA_STATIC_MEAN_DIFF_THRESHOLD;
    return {
      engineId: sample.variant.engineId,
      variantId: sample.variant.id,
      params: sample.variant.params,
      largestPairDifference,
      legacy25to50,
      legacy25to75,
      legacyStatic,
      isStatic: largestPairDifference < CAMERA_STATIC_MEAN_DIFF_THRESHOLD,
      hasEdgeGap: edgeGapVariants.has(sample.frame),
    };
  });
  const failures: string[] = [];
  const summaries = listEngines('sequence').map((engine) => {
    const engineRows = rows.filter((row) => row.engineId === engine.id);
    const tested = engineRows.length;
    const staticCount = engineRows.filter((row) => row.isStatic).length;
    const legacyStaticCount = engineRows.filter((row) => row.legacyStatic).length;
    const edgeGapCount = engineRows.filter((row) => row.hasEdgeGap).length;
    const okCount = engineRows.filter((row) => !row.isStatic && !row.hasEdgeGap).length;
    const motionValues = engineRows.map((row) => row.largestPairDifference);
    if (tested && staticCount / tested > 0.1) failures.push(`${engine.id} ${staticCount}/${tested} STATIC`);
    if (tested && edgeGapCount / tested > 0.02) failures.push(`${engine.id} ${edgeGapCount}/${tested} EDGE-GAP`);
    return {
      engineId: engine.id, tested, staticCount, legacyStaticCount, edgeGapCount, okCount,
      min: motionValues.length ? Math.min(...motionValues) : 0,
      median: median(motionValues),
      max: motionValues.length ? Math.max(...motionValues) : 0,
    };
  });
  const motionScores = new Map(summaries.map((row) => [row.engineId, `max-pair motion ${(row.median * 100).toFixed(2)}% median · STATIC ${row.staticCount}/${row.tested} · EDGE-GAP ${row.edgeGapCount}/${row.tested}`]));
  const table = [
    '| Engine | n | STATIC (11-point max pair) | Legacy STATIC (25/50/75) | EDGE-GAP | OK | motion min | median | max |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...summaries.map((row) => `| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.legacyStaticCount} | ${row.edgeGapCount} | ${row.okCount} | ${(row.min * 100).toFixed(2)}% | ${(row.median * 100).toFixed(2)}% | ${(row.max * 100).toFixed(2)}% |`),
  ];
  const diagnosticEngines = ['spiralPath', 'filmstrip', 'verticalStrip', 'diagonalRoadmap', 'radialTimeline', 'zigzagRoadmap', 'squareCircuit'];
  const legacyDetails = diagnosticEngines.flatMap((engineId) => {
    const staticRows = rows.filter((row) => row.engineId === engineId && row.legacyStatic);
    return [
      `### ${engineId}: legacy STATIC ${staticRows.length}/${perEngine}`,
      '',
      '| Variant | itemCount | travelSpeed | pauseTime | gap | easing | direction | Δ25–50 | Δ25–75 |',
      '|---|---:|---:|---:|---:|---|---|---:|---:|',
      ...staticRows.map((row) => `| ${row.variantId} | ${String(row.params.itemCount)} | ${String(row.params.travelSpeed)} | ${String(row.params.pauseTime)} | ${String(row.params.gap)} | ${String(row.params.easing)} | ${String(row.params.direction)} | ${(row.legacy25to50 * 100).toFixed(3)}% | ${(row.legacy25to75 * 100).toFixed(3)}% |`),
      '',
    ];
  });
  const newStaticRows = rows.filter((row) => row.isStatic);
  const markdown = [
    '# Sequence motion and edge audit', '',
    `Compared ${perEngine} seeded variants per engine (${rows.length} total) at 320×180. Seed: ${seed}.`,
    `STATIC uses the unchanged 1.2% threshold: a variant is STATIC only when the largest whole-frame mean RGB difference over every pair of the 11 audit stills (0%, 10%, …, 100%) is below 1.2%. Two extra stills at 25% and 75% reproduce the legacy three-point classification for diagnosis only; they are excluded from new STATIC and EDGE-GAP decisions. EDGE-GAP counts any sentinel pink pixel in any of the 11 audit frames. Limits remain >10% STATIC or >2% EDGE-GAP per engine.`,
    `Per-variant motion score is the largest mean absolute RGB difference across all sampled still pairs; min/median/max are reported per engine. Same seed and no-replacement sampling are used for both legacy and revised comparisons.`,
    '', '## Per-engine results', '', ...table, '',
    '## Legacy STATIC parameter diagnosis (six reported engines)', '',
    ...legacyDetails,
    '## Revised STATIC variants (all engines)', '',
    ...newStaticRows.map((row) => `- ${row.engineId}/${row.variantId}: itemCount=${String(row.params.itemCount)}, travelSpeed=${String(row.params.travelSpeed)}, pauseTime=${String(row.params.pauseTime)}, gap=${String(row.params.gap)}, easing=${String(row.params.easing)}, direction=${String(row.params.direction)}; max sampled pair Δ ${(row.largestPairDifference * 100).toFixed(3)}%.`),
    '',
  ].join('\n');
  console.log('\nSEQUENCE MOTION / EDGE AUDIT — all-pairs comparison at 11 progress points');
  console.log('| Engine | n | STATIC | Legacy STATIC | EDGE-GAP | OK | motion min | median | max |');
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const row of summaries) console.log(`| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.legacyStaticCount} | ${row.edgeGapCount} | ${row.okCount} | ${(row.min * 100).toFixed(2)}% | ${(row.median * 100).toFixed(2)}% | ${(row.max * 100).toFixed(2)}% |`);
  const annotationEscape = (text: string): string => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  const summaryAnnotation = [
    'SEQUENCE AUDIT',
    ...table,
    '',
    `Revised STATIC=${newStaticRows.length}/${rows.length}; legacy STATIC=${rows.filter((row) => row.legacyStatic).length}/${rows.length}; limits are >10% STATIC or >2% EDGE-GAP per engine; unchanged STATIC threshold is 1.2%.`,
  ].join('\n');
  console.log(`::${failures.length > 0 ? 'error' : 'warning'} title=Sequence pixel audit summary::${annotationEscape(summaryAnnotation)}`);
  for (const engineId of diagnosticEngines) {
    const engineRows = rows.filter((row) => row.engineId === engineId);
    const revised = engineRows.filter((row) => row.isStatic);
    const legacyOnly = engineRows.filter((row) => row.legacyStatic && !row.isStatic);
    const diagnosticRows = [
      `11-POINT STATIC (${revised.length}/${perEngine})`,
      ...(revised.length > 0 ? revised : [undefined]).map((row) => row
        ? `${row.variantId}: itemCount=${String(row.params.itemCount)}, travelSpeed=${String(row.params.travelSpeed)}, pauseTime=${String(row.params.pauseTime)}, gap=${String(row.params.gap)}, easing=${String(row.params.easing)}, direction=${String(row.params.direction)}, maxPair=${(row.largestPairDifference * 100).toFixed(3)}%, legacy25-50=${(row.legacy25to50 * 100).toFixed(3)}%, legacy25-75=${(row.legacy25to75 * 100).toFixed(3)}%`
        : 'none'),
      `LEGACY-ONLY / SAMPLING FALSE POSITIVE (${legacyOnly.length}/${perEngine})`,
      ...(legacyOnly.length > 0 ? legacyOnly : [undefined]).map((row) => row
        ? `${row.variantId}: itemCount=${String(row.params.itemCount)}, travelSpeed=${String(row.params.travelSpeed)}, pauseTime=${String(row.params.pauseTime)}, gap=${String(row.params.gap)}, easing=${String(row.params.easing)}, direction=${String(row.params.direction)}, legacy25-50=${(row.legacy25to50 * 100).toFixed(3)}%, legacy25-75=${(row.legacy25to75 * 100).toFixed(3)}%, maxPair=${(row.largestPairDifference * 100).toFixed(3)}%`
        : 'none'),
    ].join('\n');
    const isOverLimit = revised.length / perEngine > 0.1 || engineRows.filter((row) => row.hasEdgeGap).length / perEngine > 0.02;
    console.log(`::${isOverLimit ? 'error' : 'warning'} title=Sequence diagnosis ${engineId}::${annotationEscape(diagnosticRows)}`);
  }
  console.log(`Revised STATIC: ${newStaticRows.length}/${rows.length}; legacy three-point STATIC: ${rows.filter((row) => row.legacyStatic).length}/${rows.length}.`);
  return {markdown, failedEngines: failures, motionScores};
}

function regionLuminanceContrast(buffer: Buffer, area: ReturnType<typeof getComposeDemoTextArea>, scale: number): number {
  const image = PNG.sync.read(buffer);
  const left = Math.max(0, Math.floor(area.x * scale));
  const top = Math.max(0, Math.floor(area.y * scale));
  const right = Math.min(image.width, Math.ceil((area.x + area.width) * scale));
  const bottom = Math.min(image.height, Math.ceil((area.y + area.height) * scale));
  if (right <= left || bottom <= top) return 0;
  let sum = 0;
  let sumSquares = 0;
  let pixels = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const offset = (y * image.width + x) * 4;
      const luminance = 0.2126 * (image.data[offset] ?? 0) + 0.7152 * (image.data[offset + 1] ?? 0) + 0.0722 * (image.data[offset + 2] ?? 0);
      sum += luminance;
      sumSquares += luminance * luminance;
      pixels++;
    }
  }
  return pixels ? Math.sqrt(Math.max(0, sumSquares / pixels - (sum / pixels) ** 2)) / 255 : 0;
}

async function runComposeAudit(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
  perEngine: number,
): Promise<{markdown: string; failedEngines: string[]; motionScores: Map<string, string>}> {
  const variants = collectAuditVariants('compose', seed, perEngine);
  if (variants.length === 0) throw new Error('No compose variants available for pixel audit.');
  const progressFrames = COMPOSE_AUDIT_PROGRESS;
  const variantIds = variants.map((sample) => sample.variant.id);
  const compositionProps = {variantIds, overlaysEnabled: true};
  const composition = await selectComposition({serveUrl, id: 'ComposePixelAudit', inputProps: compositionProps, puppeteerInstance: browser, logLevel: 'error'});
  const auditFrames = variants.flatMap((_, variantIndex) => progressFrames.map((_, progressIndex) => variantIndex * progressFrames.length + progressIndex));
  const sampleAtFrame = new Map<number, number>();
  for (let variantIndex = 0; variantIndex < variants.length; variantIndex++) {
    for (let progressIndex = 0; progressIndex < progressFrames.length; progressIndex++) sampleAtFrame.set(variantIndex * progressFrames.length + progressIndex, variantIndex);
  }
  const onImages = new Map<number, Buffer[]>();
  const blankProgressBySample = new Map<number, number[]>();
  const edgeProgressBySample = new Map<number, number[]>();
  const blankFailures = new Set<number>();
  console.log(`Compose pixel audit: ${perEngine} seeded variants × ${COMPOSE_DEMOS.length} demos = ${variants.length}; 11 stills per scene plus overlay-off text contrast at 60%.`);
  await renderFrames({
    serveUrl, composition, inputProps: compositionProps, puppeteerInstance: browser, outputDir: null,
    frames: auditFrames, imageFormat: 'png', scale: PIXEL_AUDIT_SCALE, concurrency: RENDER_CONCURRENCY, logLevel: 'error',
    onFrameBuffer: (buffer, auditFrame) => {
      const sampleIndex = sampleAtFrame.get(auditFrame);
      const progressIndex = auditFrame % progressFrames.length;
      if (sampleIndex === undefined) throw new Error(`Missing compose sample for audit frame ${auditFrame}.`);
      const image = inspectImagePixels(buffer);
      if (image.blank) {
        blankFailures.add(sampleIndex);
        blankProgressBySample.set(sampleIndex, [...(blankProgressBySample.get(sampleIndex) ?? []), progressFrames[progressIndex] ?? 0]);
      }
      if (containsComposeSentinelPixel(buffer)) edgeProgressBySample.set(sampleIndex, [...(edgeProgressBySample.get(sampleIndex) ?? []), progressFrames[progressIndex] ?? 0]);
      const images = onImages.get(sampleIndex) ?? [];
      images[progressIndex] = buffer;
      onImages.set(sampleIndex, images);
    },
    onFrameUpdate: (rendered) => { if (rendered % 500 === 0 || rendered === auditFrames.length) console.log(`Compose-audited ${rendered}/${auditFrames.length} on-overlay stills.`); },
    onStart: () => undefined,
  });

  const offProps = {variantIds, overlaysEnabled: false};
  const offComposition = await selectComposition({serveUrl, id: 'ComposePixelAudit', inputProps: offProps, puppeteerInstance: browser, logLevel: 'error'});
  const contrastFrames = variants.map((_, variantIndex) => variantIndex * progressFrames.length + 6);
  const offImages = new Map<number, Buffer>();
  await renderFrames({
    serveUrl, composition: offComposition, inputProps: offProps, puppeteerInstance: browser, outputDir: null,
    frames: contrastFrames, imageFormat: 'png', scale: PIXEL_AUDIT_SCALE, concurrency: RENDER_CONCURRENCY, logLevel: 'error',
    onFrameBuffer: (buffer, auditFrame) => {
      const sampleIndex = sampleAtFrame.get(auditFrame);
      if (sampleIndex === undefined) throw new Error(`Missing overlay-off compose sample at ${auditFrame}.`);
      offImages.set(sampleIndex, buffer);
      if (inspectImagePixels(buffer).blank) {
        blankFailures.add(sampleIndex);
        if (!(blankProgressBySample.get(sampleIndex) ?? []).includes(60)) blankProgressBySample.set(sampleIndex, [...(blankProgressBySample.get(sampleIndex) ?? []), 60]);
      }
    },
    onFrameUpdate: () => undefined,
    onStart: () => undefined,
  });

  const rows = variants.map((sample, sampleIndex) => {
    const images = onImages.get(sampleIndex);
    if (!images || images.length !== progressFrames.length || images.some((image) => !image)) throw new Error(`Compose audit missed sampled stills for ${sample.variant.id}.`);
    let maxPair = 0;
    for (let first = 0; first < images.length; first++) for (let second = first + 1; second < images.length; second++) maxPair = Math.max(maxPair, meanRgbDifference(images[first]!, images[second]!));
    const demoId = sample.variant.engineId as (typeof COMPOSE_DEMOS)[number]['id'];
    const transitionVariant = demoId === 'sceneTransition' ? getComposeDemoTransitionVariant(Number(sample.variant.params.seed ?? 1)) : undefined;
    const blankProgress = blankProgressBySample.get(sampleIndex) ?? [];
    const edgeProgress = edgeProgressBySample.get(sampleIndex) ?? [];
    const intentionalSolidProgress: number[] = transitionVariant
      ? blankProgress.filter((progress) => progress > 0 && progress < 100 && matchesSolidHexColor(images[(progressFrames as readonly number[]).indexOf(progress)]!, transitionVariant.params.color))
      : [];
    const realBlankProgress = blankProgress.filter((progress) => !intentionalSolidProgress.includes(progress));
    const textArea = getComposeDemoTextArea(demoId);
    const onAt60 = images[6]!;
    const offAt60 = offImages.get(sampleIndex);
    if (!offAt60) throw new Error(`Compose audit missed overlay-off text comparison for ${sample.variant.id}.`);
    const onContrast = regionLuminanceContrast(onAt60, textArea, PIXEL_AUDIT_SCALE);
    const offContrast = regionLuminanceContrast(offAt60, textArea, PIXEL_AUDIT_SCALE);
    const contrastRetention = offContrast > 0.01 ? onContrast / offContrast : 1;
    return {engineId: sample.variant.engineId, variantId: sample.variant.id, transitionVariantId: transitionVariant?.id, transitionParams: transitionVariant?.params, maxPair, isStatic: maxPair < CAMERA_STATIC_MEAN_DIFF_THRESHOLD, edgeProgress, blankProgress, intentionalSolidProgress, realBlankProgress, edgeGap: edgeProgress.length > 0, blank: blankFailures.has(sampleIndex), contrastRetention, textReadable: contrastRetention >= 0.65};
  });
  const failures: string[] = [];
  const summaries = COMPOSE_DEMOS.map((demo) => {
    const engineRows = rows.filter((row) => row.engineId === demo.id);
    const tested = engineRows.length;
    const staticCount = engineRows.filter((row) => row.isStatic).length;
    const edgeCount = engineRows.filter((row) => row.edgeGap).length;
    const blankCount = engineRows.filter((row) => row.blank).length;
    const realBlankCount = engineRows.filter((row) => row.realBlankProgress.length > 0 || row.intentionalSolidProgress.length > 2 || row.intentionalSolidProgress.some((point: number) => point === 0 || point === 100)).length;
    const intentionalSolidCount = engineRows.filter((row) => row.intentionalSolidProgress.length > 0).length;
    const unreadableCount = engineRows.filter((row) => !row.textReadable).length;
    const motionValues = engineRows.map((row) => row.maxPair);
    if (tested && staticCount / tested > 0.1) failures.push(`${demo.id} ${staticCount}/${tested} STATIC`);
    if (edgeCount > 0) failures.push(`${demo.id} ${edgeCount}/${tested} EDGE-GAP`);
    if (realBlankCount > 0) failures.push(`${demo.id} ${realBlankCount}/${tested} real/invalid BLANK`);
    if (unreadableCount > 0) failures.push(`${demo.id} ${unreadableCount}/${tested} text contrast`);
    return {engineId: demo.id, tested, staticCount, edgeCount, blankCount, realBlankCount, intentionalSolidCount, unreadableCount, min: Math.min(...motionValues), median: median(motionValues), max: Math.max(...motionValues), minTextRetention: Math.min(...engineRows.map((row) => row.contrastRetention))};
  });
  const motionScores = new Map(summaries.map((row) => [row.engineId, `max-pair motion ${(row.median * 100).toFixed(2)}% median · STATIC ${row.staticCount}/${row.tested} · EDGE-GAP ${row.edgeCount}/${row.tested}`]));
  const table = [
    '| Demo engine | n | STATIC | EDGE-GAP | BLANK total | Real/invalid BLANK | Intentional solid variants | Text contrast failures | Motion min | median | max | Minimum text contrast retained |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...summaries.map((row) => `| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.edgeCount} | ${row.blankCount} | ${row.realBlankCount} | ${row.intentionalSolidCount} | ${row.unreadableCount} | ${(row.min * 100).toFixed(2)}% | ${(row.median * 100).toFixed(2)}% | ${(row.max * 100).toFixed(2)}% | ${(row.minTextRetention * 100).toFixed(1)}% |`),
  ];
  const diagnosticLines = rows.flatMap((row) => {
    const detail = `demo variant=${row.variantId}; transition=${row.transitionVariantId ?? 'none'}; params=${JSON.stringify(row.transitionParams ?? variants.find((sample) => sample.variant.id === row.variantId)?.variant.params ?? {})}`;
    const lines: string[] = [];
    for (const progress of row.blankProgress) {
      const isIntentional = row.intentionalSolidProgress.includes(progress);
      const invalidIntentional = isIntentional && (row.intentionalSolidProgress.length > 2 || progress === 0 || progress === 100);
      const status = isIntentional && !invalidIntentional
        ? `INTENTIONAL solid-color dip (${row.transitionParams?.color}); permitted only because it is interior and occurs at ${row.intentionalSolidProgress.length}/11 sample points.`
        : `REAL BUG: uniform frame not permitted; ${isIntentional ? 'solid-color dip exceeds the ≤2 interior-point rule or is at an endpoint' : 'neither scene fills the frame or the layer/opacity/timing order is wrong'}.`;
      lines.push(`- BLANK at ${progress}% — ${detail}; classification: ${status}`);
    }
    for (const progress of row.edgeProgress) lines.push(`- EDGE-GAP at ${progress}% — ${detail}; classification: REAL BUG: audit sentinel #010203 is visible where one of the opaque scenes must cover the frame.`);
    return lines;
  });
  const diagnosticReport = diagnosticLines.length ? diagnosticLines : ['- No BLANK or EDGE-GAP diagnostics.'];
  const markdown = [
    '# Compose layer pixel audit', '',
    `Compared ${perEngine} seeded variants per demo (${rows.length} total) at 320×180. Seed: ${seed}.`,
    'STATIC is the largest whole-frame mean RGB difference among every pair of 11 sampled progress stills (0–100% by 10%), below the unchanged 1.2% threshold. EDGE-GAP checks exact audit sentinel #010203 on every still; the existing STATIC/EDGE-GAP failure limits are unchanged. Every sampled still, including transition frames, receives the existing BLANK test (dominant-colour share >98% or luminance σ <0.5).',
    'A blank is classified as an intentional dip only when every pixel matches the transition color; permitted only at interior sample points and at most 2 of 11. All other blanks, endpoints, and edge gaps fail. Each diagnostic includes IDs, parameters, progress, and root-cause classification.',
    'Text readability is checked at each demo’s declared important-text region by comparing luminance standard deviation with overlays on and off at 60%. A scene fails if it retains less than 65% of the overlay-off contrast. This threshold is an explicit initial compose-audit assumption.',
    '', '## Per-demo results', '', ...table, '',
    '## Per-still diagnostics', '', ...diagnosticReport, '',
    '## Lowest-motion sampled variants', '',
    ...rows.filter((row) => row.isStatic).map((row) => `- ${row.variantId}: STATIC, max pair Δ ${(row.maxPair * 100).toFixed(3)}%, overlay-on text contrast retained ${(row.contrastRetention * 100).toFixed(1)}%.`),
    '',
  ].join('\n');
  console.log('\nCOMPOSE PIXEL / READABILITY AUDIT');
  console.log('| Demo engine | n | STATIC | EDGE-GAP | BLANK total | Real/invalid BLANK | Intentional solid variants | Text contrast failures | Motion min | median | max |');
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const row of summaries) console.log(`| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.edgeCount} | ${row.blankCount} | ${row.realBlankCount} | ${row.intentionalSolidCount} | ${row.unreadableCount} | ${(row.min * 100).toFixed(2)}% | ${(row.median * 100).toFixed(2)}% | ${(row.max * 100).toFixed(2)}% |`);
  console.log('\nCOMPOSE BLANK / EDGE-GAP DIAGNOSTICS');
  for (const line of diagnosticReport) console.log(line);
  if (diagnosticLines.length > 0) console.log(`::error title=Compose per-still diagnostics::${githubAnnotationEscape(diagnosticLines.slice(0, 12).join('\n'))}`);
  return {markdown, failedEngines: failures, motionScores};
}

async function runTransitionLibraryAudit(
  serveUrl: string,
  browser: Awaited<ReturnType<typeof openBrowser>>,
  seed: string,
  perEngine: number,
): Promise<{markdown: string; failedEngines: string[]}> {
  const variants = collectAuditVariants('transitions', seed, perEngine);
  if (variants.length === 0) throw new Error('No transition variants available for library audit.');
  const variantIds = variants.map((sample) => sample.variant.id);
  const composition = await selectComposition({serveUrl, id: 'TransitionPixelAudit', inputProps: {variantIds}, puppeteerInstance: browser, logLevel: 'error'});
  const frames = variants.flatMap((_, sampleIndex) => TRANSITION_AUDIT_PROGRESS.map((_, progressIndex) => sampleIndex * TRANSITION_AUDIT_PROGRESS.length + progressIndex));
  const diagnosticRows = variants.map((sample) => ({variant: sample.variant, blank: [] as number[], colorDip: [] as number[], edge: [] as number[]}));
  console.log(`Transition-library audit: ${perEngine} seeded variants × ${listEngines('transitions').length} engines = ${variants.length}; ${TRANSITION_AUDIT_PROGRESS.length} points per variant, opaque asymmetric A/B scene pairs.`);
  await renderFrames({
    serveUrl, composition, inputProps: {variantIds}, puppeteerInstance: browser, outputDir: null,
    frames, imageFormat: 'png', scale: PIXEL_AUDIT_SCALE, concurrency: RENDER_CONCURRENCY, logLevel: 'error',
    onFrameBuffer: (buffer, auditFrame) => {
      const sampleIndex = Math.floor(auditFrame / TRANSITION_AUDIT_PROGRESS.length);
      const progressIndex = auditFrame % TRANSITION_AUDIT_PROGRESS.length;
      const row = diagnosticRows[sampleIndex];
      if (!row) throw new Error(`Missing transition audit sample for frame ${auditFrame}.`);
      const progress = TRANSITION_AUDIT_PROGRESS[progressIndex] ?? 0;
      if (inspectImagePixels(buffer).blank) {
        row.blank.push(progress);
        if (progress > 0 && progress < 100 && matchesSolidHexColor(buffer, row.variant.params.color)) row.colorDip.push(progress);
      }
      if (containsComposeSentinelPixel(buffer)) row.edge.push(progress);
    },
    onFrameUpdate: (rendered) => { if (rendered % 1000 === 0 || rendered === frames.length) console.log(`Transition-library audited ${rendered}/${frames.length} stills.`); },
    onStart: () => undefined,
  });

  const summaries = listEngines('transitions').map((engine) => {
    const rows = diagnosticRows.filter((row) => row.variant.engineId === engine.id);
    const blankVariants = rows.filter((row) => row.blank.length > 0).length;
    const intentionalVariants = rows.filter((row) => row.colorDip.length > 0).length;
    const realBlankRows = rows.filter((row) => row.blank.some((point) => !row.colorDip.includes(point)) || row.colorDip.length > 2 || row.colorDip.some((point) => point === 0 || point === 100));
    const edgeRows = rows.filter((row) => row.edge.length > 0);
    return {engineId: engine.id, tested: rows.length, blankVariants, intentionalVariants, realBlankVariants: realBlankRows.length, edgeVariants: edgeRows.length};
  });
  const failedEngines = summaries.filter((row) => row.realBlankVariants > 0 || row.edgeVariants > 0).map((row) => `${row.engineId} BLANK ${row.realBlankVariants}/${row.tested}, EDGE-GAP ${row.edgeVariants}/${row.tested}`);
  const diagnostics = diagnosticRows.flatMap((row) => {
    const idDetails = `variant=${row.variant.id}; params=${JSON.stringify(row.variant.params)}`;
    const lines: string[] = [];
    for (const progress of row.blank) {
      const intentional = row.colorDip.includes(progress);
      const invalidIntentional = intentional && (row.colorDip.length > 2 || progress === 0 || progress === 100);
      const classification = intentional && !invalidIntentional
        ? `INTENTIONAL solid-color dip (${row.variant.params.color}); ${row.colorDip.length}/11 interior sample points, within the ≤2 limit.`
        : `REAL BUG: neither opaque scene covers the full frame${intentional ? '; solid moment exceeds the allowance or hits an endpoint' : '; this is not a permitted transition-color dip'}.`;
      lines.push(`- BLANK at ${progress}% — ${idDetails}; classification: ${classification}`);
    }
    for (const progress of row.edge) lines.push(`- EDGE-GAP at ${progress}% — ${idDetails}; classification: REAL BUG: sentinel #010203 shows that neither scene covers this part of the frame.`);
    return lines;
  });
  const report = [
    '# Transition-library scene coverage audit', '',
    `Seed ${seed}; ${perEngine} unique sampled variants per registered transition engine; ${variants.length} sampled A/B scene pairs; 11 progress points each.`,
    'Each source/target pair is opaque, asymmetric, and distinct. BLANK uses the unchanged existing threshold (>98% dominant colour or luminance σ <0.5). A uniform frame is intentional only if it exactly matches the variant colour, is strictly interior, and occurs at no more than 2/11 sample points. Exact sentinel #010203 at any point is an EDGE-GAP and fails.',
    '', '## Per-engine results', '',
    '| Transition engine | sampled | BLANK variants | intentional solid variants | real/invalid BLANK | EDGE-GAP variants | result |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...summaries.map((row) => `| ${row.engineId} | ${row.tested} | ${row.blankVariants} | ${row.intentionalVariants} | ${row.realBlankVariants} | ${row.edgeVariants} | ${row.realBlankVariants || row.edgeVariants ? 'FAIL' : 'PASS'} |`),
    '', '## Per-still diagnostics', '', ...(diagnostics.length ? diagnostics : ['- No BLANK or EDGE-GAP frames.']), '',
  ].join('\n');
  console.log('\nTRANSITION LIBRARY COVERAGE AUDIT');
  console.log('| Transition engine | sampled | BLANK variants | intentional solid variants | real/invalid BLANK | EDGE-GAP variants | result |');
  console.log('|---|---:|---:|---:|---:|---:|---|');
  for (const row of summaries) console.log(`| ${row.engineId} | ${row.tested} | ${row.blankVariants} | ${row.intentionalVariants} | ${row.realBlankVariants} | ${row.edgeVariants} | ${row.realBlankVariants || row.edgeVariants ? 'FAIL' : 'PASS'} |`);
  console.log('\nTRANSITION-LIBRARY PER-STILL DIAGNOSTICS');
  for (const line of diagnostics.length ? diagnostics : ['- No BLANK or EDGE-GAP frames.']) console.log(line);
  if (diagnostics.length > 0) console.log(`::error title=Transition-library per-still diagnostics::${githubAnnotationEscape(diagnostics.slice(0, 12).join('\n'))}`);
  return {markdown: report, failedEngines};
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
    const motionValues = engineRows.map((row) => row.mean25to75);
    const minMotion = motionValues.length ? Math.min(...motionValues) : 0;
    const medianMotion = median(motionValues);
    const maxMotion = motionValues.length ? Math.max(...motionValues) : 0;
    if (tested > 0 && staticCount / tested > 0.1) failures.push(`${engine.id} ${staticCount}/${tested} STATIC`);
    if (tested > 0 && edgeGapCount / tested > 0.02) failures.push(`${engine.id} ${edgeGapCount}/${tested} EDGE-GAP`);
    return {engineId: engine.id, tested, staticCount, edgeGapCount, okCount, average25to50, average25to75, minMotion, medianMotion, maxMotion};
  });
  const motionScores = new Map(summaries.map((summary) => [
    summary.engineId,
    `motion-score Δ25–50 ${(summary.average25to50 * 100).toFixed(2)}% · Δ25–75 ${(summary.average25to75 * 100).toFixed(2)}% | STATIC ${summary.staticCount}/${summary.tested} · EDGE-GAP ${summary.edgeGapCount}/${summary.tested}`,
  ]));
  const table = [
    '| Engine | n | STATIC | EDGE-GAP | OK | Δ25–75 min | median | max |',
    '|---|---:|---:|---:|---:|---:|---:|---:|',
    ...summaries.map((row) => `| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.edgeGapCount} | ${row.okCount} | ${(row.minMotion * 100).toFixed(2)}% | ${(row.medianMotion * 100).toFixed(2)}% | ${(row.maxMotion * 100).toFixed(2)}% |`),
  ];
  const lowestMedian = [...summaries].sort((a, b) => a.medianMotion - b.medianMotion).slice(0, 5);
  const markdown = [
    '# Camera motion and edge audit',
    '',
    `Compared ${perEngine} repeatable samples per engine (${rows.length} variants total) at 320×180. Seed: ${seed}.`,
    `EDGE-GAP is any sampled pink pixel (#ff00ff) at 0, 10, …, 100%; an engine fails above 2%. STATIC is both whole-frame mean RGB differences (25↔50 and 25↔75) below ${(CAMERA_STATIC_MEAN_DIFF_THRESHOLD * 100).toFixed(1)}% of the full per-channel RGB range; the engine fails above 10%. OK means neither STATIC nor EDGE-GAP; the categories can overlap. Motion score is each sample's measured whole-frame mean RGB difference from 25% to 75%; the table reports its per-engine min, median, and max.`,
    '',
    ...table,
    '',
    '## Five lowest median motion scores',
    '',
    ...lowestMedian.map((row) => `- ${row.engineId}: ${(row.medianMotion * 100).toFixed(2)}% median Δ25–75`),
    '',
  ].join('\n');
  console.log('\nCAMERA MOTION / EDGE AUDIT');
  console.log(`STATIC threshold: both mean RGB differences < ${(CAMERA_STATIC_MEAN_DIFF_THRESHOLD * 100).toFixed(1)}%. EDGE-GAP threshold: any #ff00ff pixel in the 11 evenly spaced edge frames. Fail limits: >10% STATIC or >2% EDGE-GAP per engine.`);
  console.log('| Engine | Tested | STATIC | EDGE-GAP | OK | Δ25–75 min | median | max |');
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const row of summaries) console.log(`| ${row.engineId} | ${row.tested} | ${row.staticCount} | ${row.edgeGapCount} | ${row.okCount} | ${(row.minMotion * 100).toFixed(2)}% | ${(row.medianMotion * 100).toFixed(2)}% | ${(row.maxMotion * 100).toFixed(2)}% |`);
  console.log('Lowest five median camera motion scores: ' + lowestMedian.map((row) => `${row.engineId} ${(row.medianMotion * 100).toFixed(2)}%`).join(' · '));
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
  const motionImagesByVariant = new Map<number, Map<number, Buffer>>();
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
      const variantImages = motionImagesByVariant.get(sample.frame) ?? new Map<number, Buffer>();
      variantImages.set(config.progressFrames[progressIndex] ?? 0, buffer);
      motionImagesByVariant.set(sample.frame, variantImages);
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
  const temporalByEngine = new Map<string, number[]>();
  for (const sample of variants) {
    const images = motionImagesByVariant.get(sample.frame);
    const at25 = images?.get(25);
    const at75 = images?.get(75);
    if (!at25 || !at75) throw new Error(`Missing 25/75 temporal images for ${sample.variant.id}.`);
    const values = temporalByEngine.get(sample.variant.engineId) ?? [];
    values.push(meanRgbDifference(at25, at75));
    temporalByEngine.set(sample.variant.engineId, values);
  }
  const temporalSummaries = listEngines(category).map((engine) => {
    const values = temporalByEngine.get(engine.id) ?? [];
    return {
      engineId: engine.id,
      min: values.length ? Math.min(...values) : 0,
      median: median(values),
      max: values.length ? Math.max(...values) : 0,
    };
  });
  const lowestMedian = [...temporalSummaries].sort((a, b) => a.median - b.median).slice(0, 5);
  const temporalMarkdown = [
    '',
    '## Measured temporal difference (diagnostic only; does not change visibility pass/fail)',
    '',
    'For each seeded variant, Δ25–75 is the whole-frame mean absolute RGB difference normalized by the full channel range; min/median/max are across that engine’s samples.',
    '',
    '| Engine | Δ25–75 min | median | max |',
    '|---|---:|---:|---:|',
    ...temporalSummaries.map((row) => `| ${row.engineId} | ${(row.min * 100).toFixed(2)}% | ${(row.median * 100).toFixed(2)}% | ${(row.max * 100).toFixed(2)}% |`),
    '',
    '### Five lowest median temporal differences',
    '',
    ...lowestMedian.map((row) => `- ${row.engineId}: ${(row.median * 100).toFixed(2)}% median Δ25–75`),
    '',
  ].join('\n');
  const markdown = `${report.markdown}${temporalMarkdown}`;
  console.log(`\n${category.toUpperCase()} PIXEL AUDIT — each variant tested at 25%, 50%, and 75%`);
  console.log(`VISIBLE if mean difference ≥ ${(config.meanDifferenceVisible * 100).toFixed(2)}% OR at least ${config.minimumChangedBlocks} ${config.localBlockSize}×${config.localBlockSize} blocks each change ≥ ${(config.changedPixelSharePerBlock * 100).toFixed(0)}% of pixels by ≥ ${(config.changedPixelDifference * 100).toFixed(0)}%; TOO STRONG if > ${(config.tooStrongFrameShare * 100).toFixed(0)}% of the frame changes by ≥ ${(config.tooStrongPixelDifference * 100).toFixed(0)}%.`);
  console.log('| Engine | Tested | Visible | Invisible | Too strong | OK |');
  console.log('|---|---:|---:|---:|---:|---:|');
  const summaryRows = report.markdown.split('\n').filter((line) => line.startsWith('| ') && !line.includes('Engine |') && !line.startsWith('|---'));
  summaryRows.forEach((line) => console.log(line));
  console.log('| Engine | Δ25–75 min | median | max |');
  console.log('|---|---:|---:|---:|');
  for (const row of temporalSummaries) console.log(`| ${row.engineId} | ${(row.min * 100).toFixed(2)}% | ${(row.median * 100).toFixed(2)}% | ${(row.max * 100).toFixed(2)}% |`);
  console.log('Lowest five median temporal differences: ' + lowestMedian.map((row) => `${row.engineId} ${(row.median * 100).toFixed(2)}%`).join(' · '));
  console.log(`Pixel-audited ${rows.length} seeded variants at all ${progressCount} progress points (${frames.length} total stills).`);
  return {rows, markdown, failedEngines: report.failedEngines, visibleScores: report.visibleScores};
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
  requestedCategory: Category,
  blankChecks: BlankCheckResult[],
): Promise<void> {
  const engineEntries = (['motion', 'camera', 'sequence', 'compose'] as const).flatMap((category) => listEngines(category).map((engine) => ({category, engine})));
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
        ...(category === 'sequence' ? {items: [{...SAMPLE_SEQUENCE_ITEMS[3]!, id: 'text-test', title: text, detail: label}]} : {}),
      };
      const composition = await selectComposition({serveUrl, id: 'FXPreview', inputProps, puppeteerInstance: browser, logLevel: 'error'});
      let result: Buffer | undefined;
      await renderFrames({
        serveUrl,
        composition,
        inputProps,
        puppeteerInstance: browser,
        outputDir: null,
        frames: [PREVIEW_DURATION - 1],
        imageFormat: 'png',
        scale: 1,
        concurrency: RENDER_CONCURRENCY,
        logLevel: 'error',
        onFrameBuffer: (buffer, frame) => {
          if (frame !== PREVIEW_DURATION - 1) throw new Error(`Text-test rendered unexpected frame ${frame}; expected 100% progress.`);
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
      blankChecks.push(logBlankCheck(`${category}-${engine.id}-${testCase.suffix}.png`, 'FXPreview', {category, variantId: variant.id, testCase: testCase.suffix}, buffer));
      images.push({path, title: `${category} · ${engine.id} · ${testCase.title}`, buffer});
    }
    reportRows.push(`| ${category} | ${engine.id} | ${variant.id} | ${hindiDimensions.width}×${hindiDimensions.height} | ${(tofu.meanDifference * 100).toFixed(3)}% | ${tofu.changedPixels} | PASS |`);
    console.log(`Text-tested ${category}/${engine.id}: Hindi + conjuncts, English, tofu comparison PASS (${(tofu.meanDifference * 100).toFixed(3)}% mean difference).`);
  }

  for (let index = 0; index < images.length; index += 4) {
    const pageImages = images.slice(index, index + 4);
    const pageNumber = Math.floor(index / 4) + 1;
    const svg = makeTextTestPage(pageImages, pageNumber);
    await writeFile(resolve(pagesDirectory, `page-${String(pageNumber).padStart(3, '0')}.svg`), svg, 'utf8');
    await checkContactSheetImage(serveUrl, browser, svg, requestedCategory, pageImages.length, blankChecks);
  }
  const report = [
    '# Motion and camera text rendering test',
    '',
    `Rendered all ${engineEntries.length} text-bearing motion, camera, sequence, and compose engines at 100% progress. Each image is full-size 1280×720 PNG; pages group four images in 2×2 layout. Seed: ${seed}.`,
    `Hindi sample: “${HINDI_TEXT_SAMPLE.replace(/\n/g, ' / ')}”. English sample: “${ENGLISH_TEXT_SAMPLE}”.`,
    'The browser checked both required system fonts with `document.fonts.check`; each Hindi image was also compared to the same graphic with every non-space text code point replaced by U+10FFFF.',
    '',
    '| Category | Engine | Variant | Image size | Hindi vs tofu mean RGB difference | Changed pixels | Tofu check |',
    '|---|---|---|---:|---:|---:|---|',
    ...reportRows,
    '',
  ].join('\n');
  await writeFile(resolve('out/text-test/report.md'), report, 'utf8');
  console.log(`Text test complete: ${images.length} PNG images; ${Math.ceil(images.length / 4)} 2×2 pages; full report: out/text-test/report.md`);
}

async function main(): Promise<void> {
  await rm(resolve('out'), {recursive: true, force: true});
  await mkdir(resolve('out'), {recursive: true});
  const {category, count, seed, auditPerEngine, mode, engineName, clipsPerEngine, limit} = readArguments(process.argv.slice(2));
  const categoryCount = countVariants(category);
  if (categoryCount === 0) throw new Error(`Category "${category}" has no registered variants yet.`);
  if (mode === 'text-test' && engineName) throw new Error('--engine cannot be combined with --mode text-test.');

  let contactVariants: Variant[] = [];
  let engineSamples: EngineSample[] = [];
  if (mode === 'contact') {
    contactVariants = category === 'overlays' || category === 'motion' || category === 'camera' || category === 'sequence'
      ? listEngines(category).map((engine) => {
          const total = countEngineVariants(engine);
          const index = Math.floor(createRng(`${seed}:${engine.id}`)() * total);
          return buildVariant(engine, index);
        })
      : sampleUnique(listVariants(category), count, seed);
  } else if (mode === 'pages' || mode === 'clips') {
    const selectedEngines = selectCategoryEngines(category, engineName);
    const perEngine = mode === 'pages' ? (engineName ? 6 : 1) : clipsPerEngine;
    engineSamples = chooseEngineSamples(category, selectedEngines, perEngine, seed);
    if (limit > 0) engineSamples = engineSamples.slice(0, limit);
    console.log(`Render limit: ${limit === 0 ? 'all' : `${limit} of ${engineName ? (mode === 'pages' ? 6 : clipsPerEngine) : selectedEngines.length * perEngine}`}.`);
  }

  if (mode === 'clips') {
    const totalFrames = engineSamples.length * (PREVIEW_DURATION - 1);
    const estimatedSeconds = Math.ceil(totalFrames * ESTIMATED_SECONDS_PER_FRAME_PER_WORKER / RENDER_CONCURRENCY + engineSamples.length * 1.5 + 30);
    console.log(`Estimated clip render time: about ${Math.ceil(estimatedSeconds / 60)} minutes for ${engineSamples.length} clips at 640×360/30 fps using ${RENDER_CONCURRENCY}-way renderer concurrency (estimate ${ESTIMATED_SECONDS_PER_FRAME_PER_WORKER}s/frame/worker; actual runtime depends on runner).`);
  }

  console.log(`Bundling Remotion entry for ${category} ${mode} preview...`);
  const serveUrl = await bundle({entryPoint: resolve('src/index.ts')});
  const browser = await openBrowser('chrome', {logLevel: 'error'});
  const renderedTiles: RenderedTile[] = [];
  const blankChecks: BlankCheckResult[] = [];
  let contactDuplicateFailure: string | undefined;
  const stillHashes = new Set<string>();
  const tileHashes = new Set<string>();
  let pixelReport: string | undefined;
  let pixelFailures: string[] = [];
  let pixelVisibleScores: ReadonlyMap<string, string> | undefined;
  const sheetPath = resolve('out/contact-sheet.svg');

  try {
    await checkBrowserFonts(browser);
    if (mode === 'text-test') {
      await runTextTest(serveUrl, browser, seed, category, blankChecks);
    } else if (mode === 'contact') {
      const previewPoints = category === 'camera' ? CAMERA_CONTACT_POINTS : category === 'compose' ? COMPOSE_PREVIEW_POINTS : PROGRESS_POINTS;
      const tileDir = resolve('out/preview/tiles');
      await mkdir(tileDir, {recursive: true});
      for (let variantIndex = 0; variantIndex < contactVariants.length; variantIndex++) {
        const variant = contactVariants[variantIndex];
        if (!variant) throw new Error(`Missing variant at selected index ${variantIndex}`);
        const stills = await renderVariantStills(serveUrl, browser, category, variant, previewPoints, 88);
        const thumbnails: Thumbnail[] = [];
        for (const [pointIndex, still] of stills.entries()) {
          const point = previewPoints[pointIndex];
          if (!point) throw new Error(`Missing contact point ${pointIndex}.`);
          const output = resolve(tileDir, `${String(variantIndex + 1).padStart(3, '0')}-${variant.id}-${point.label.replace('%', '')}.jpg`);
          await writeFile(output, still.buffer);
          blankChecks.push(logBlankCheck(`contact-${variant.id}-${still.label}`, 'FXPreview', {category, variantId: variant.id, frame: still.label}, still.buffer));
          const hash = sha256(still.buffer);
          stillHashes.add(hash);
          thumbnails.push({label: still.label, base64: still.buffer.toString('base64'), hash});
        }
        const tileHash = sha256(thumbnails.map((thumbnail) => thumbnail.hash).join(':'));
        tileHashes.add(tileHash);
        renderedTiles.push({variant, thumbnails, hash: tileHash});
        if ((variantIndex + 1) % 100 === 0 || variantIndex + 1 === contactVariants.length) {
          console.log(`Rendered ${variantIndex + 1}/${contactVariants.length}: ${variant.id} at ${previewPoints.map((point) => point.label).join(', ')}`);
        }
      }
      const contactSheetSvg = makeContactSheet(renderedTiles, seed, category);
      await writeFile(sheetPath, contactSheetSvg, 'utf8');
      await checkContactSheetImage(serveUrl, browser, contactSheetSvg, category, renderedTiles.length, blankChecks);
      console.log(`Contact sheet: ${sheetPath}`);
    } else if (mode === 'pages') {
      await renderPhonePages(serveUrl, browser, category, seed, engineSamples, Boolean(engineName), blankChecks);
    } else if (mode === 'clips') {
      pixelFailures.push(...await renderEngineClips(serveUrl, browser, category, engineSamples, blankChecks));
    }

    if (category === 'sequence') {
      const audit = await runSequenceAudit(serveUrl, browser, seed, auditPerEngine);
      pixelReport = audit.markdown;
      pixelFailures = audit.failedEngines;
      pixelVisibleScores = audit.motionScores;
    } else if (category === 'camera') {
      const audit = await runCameraAudit(serveUrl, browser, seed, auditPerEngine);
      pixelReport = audit.markdown;
      pixelFailures = audit.failedEngines;
      pixelVisibleScores = audit.motionScores;
    } else if (category === 'compose') {
      const audit = await runComposeAudit(serveUrl, browser, seed, auditPerEngine);
      const transitionAudit = await runTransitionLibraryAudit(serveUrl, browser, seed, auditPerEngine);
      pixelReport = `${audit.markdown}\n\n${transitionAudit.markdown}`;
      pixelFailures.push(...audit.failedEngines, ...transitionAudit.failedEngines);
      pixelVisibleScores = audit.motionScores;
    } else if (category === 'overlays' || category === 'motion') {
      const audit = await runCategoryPixelAudit(category, serveUrl, browser, seed, auditPerEngine);
      pixelReport = audit.markdown;
      pixelFailures = audit.failedEngines;
      pixelVisibleScores = audit.visibleScores;
    }
    if (mode === 'contact' && pixelVisibleScores) {
      const scoredSheet = makeContactSheet(renderedTiles, seed, category, pixelVisibleScores);
      await writeFile(sheetPath, scoredSheet, 'utf8');
      await checkContactSheetImage(serveUrl, browser, scoredSheet, category, renderedTiles.length, blankChecks);
    }
  } finally {
    await browser.close({silent: true});
  }

  if (mode === 'contact') {
    const uniqueTileCount = tileHashes.size;
    const duplicateTileCount = renderedTiles.length - uniqueTileCount;
    const duplicateTileRate = renderedTiles.length === 0 ? 0 : duplicateTileCount / renderedTiles.length;
    const uniqueStillCount = stillHashes.size;
    const previewPoints = category === 'camera' ? CAMERA_CONTACT_POINTS : category === 'compose' ? COMPOSE_PREVIEW_POINTS : PROGRESS_POINTS;
    console.log(`Unique images: ${uniqueStillCount} / ${renderedTiles.length * previewPoints.length} rendered stills.`);
    console.log(`Unique tiles: ${uniqueTileCount} / ${renderedTiles.length}; identical tiles: ${duplicateTileCount}.`);
    if (duplicateTileRate > 0.25) {
      contactDuplicateFailure = `Preview self-check failed: ${duplicateTileCount}/${renderedTiles.length} tiles are identical (${(duplicateTileRate * 100).toFixed(1)}%, limit 25%).`;
    }
  }

  if (pixelReport) {
    const reportPath = resolve(`out/${category}-pixel-audit.md`);
    await writeFile(reportPath, pixelReport, 'utf8');
    console.log(`Pixel audit report: ${reportPath}`);
    const summaryPath = process.env.GITHUB_STEP_SUMMARY;
    if (summaryPath) {
      await appendFile(summaryPath, `\n${pixelReport}\n`, 'utf8');
      console.log(`Appended ${category} audit tables to the GitHub Actions run Summary.`);
    }
  }
  const blankRecords = blankChecks.filter((check) => check.blank);
  console.log(`Blank-image check: ${blankChecks.length} rendered images analyzed; ${blankRecords.length} BLANK.`);
  if (blankRecords.length > 0) {
    console.log('BLANK images:\n' + blankRecords.map((check) => `- ${check.name} (${check.uniqueColours} colours, luma σ=${check.standardDeviation.toFixed(2)}, dominant ${(check.dominantShare * 100).toFixed(3)}%)`).join('\n'));
  } else {
    console.log('BLANK images: none.');
  }
  const blankSummary = [
    '',
    '## Blank-image check',
    '',
    `Checked ${blankChecks.length} rendered pages/contact frames/clip thumbnails. **BLANK: ${blankRecords.length}.** A render is BLANK when one colour exceeds 98% of pixels or luminance standard deviation is below 0.5.`,
    ...(blankRecords.length > 0 ? blankRecords.map((check) => `- **BLANK:** \`${check.name}\` — ${check.uniqueColours} unique colours; luminance σ ${check.standardDeviation.toFixed(2)}; dominant colour ${(check.dominantShare * 100).toFixed(3)}%.`) : ['- No BLANK images.']),
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${blankSummary}\n`, 'utf8');
  if (blankRecords.length > 0) throw new Error(`Blank image check failed: ${blankRecords.length} BLANK output(s): ${blankRecords.map((check) => check.name).join(', ')}`);
  if (contactDuplicateFailure) throw new Error(contactDuplicateFailure);
  console.log(`Preview complete: category=${category}; mode=${mode}; seed=${seed}; limit=${limit}; engines=${mode === 'contact' ? renderedTiles.length : engineSamples.length}.`);
  if (pixelFailures.length > 0) {
    if (category === 'compose') console.log(`::error title=Compose audit failing engines::${githubAnnotationEscape(pixelFailures.join('; '))}`);
    const failureSummary = category === 'compose'
      ? 'compose STATIC exceeds 10%, any compose/transition EDGE-GAP or real/invalid BLANK was found, intentional solid dips exceeded their allowance, or text contrast failed'
      : category === 'camera' || category === 'sequence'
        ? 'STATIC exceeds 10% or EDGE-GAP exceeds 2%'
        : 'invisible rate exceeds 10%';
    throw new Error(`Pixel audit failed: ${failureSummary} for ${pixelFailures.join('; ')}.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
