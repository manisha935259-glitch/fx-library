// scripts/check-motion.tsx — Browserless dead-motion, overlay-safety, and long-text layout checks.
// Motion effects are checked at 25/50/75 for animation and both portrait/landscape text constraints.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {buildVariant, countEngineVariants, createRng, listEngines} from '../src/fx';
import type {Category, Engine, Variant} from '../src/fx';

const SAMPLE_COUNT = 300;
const DURATION_IN_FRAMES = 101;
const CHECK_FRAMES = [10, 25, 50, 75, 90] as const;
const DEAD_LIMIT = 0.02;

const sceneA = (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      background: 'linear-gradient(135deg, #e8590c, #ffd43b)',
    }}
  >
    <span style={{fontSize: 240, color: '#fff'}}>A</span>
  </div>
);
const sceneB = (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      background: 'linear-gradient(135deg, #364fc7, #f06595)',
    }}
  >
    <span style={{fontSize: 240, color: '#fff'}}>B</span>
  </div>
);

function renderMarkup(engine: Engine, variant: Variant, frame: number, category: Category, dimensions = {width: 1280, height: 720}): string {
  const result = engine.render({
    params: variant.params,
    frame,
    durationInFrames: DURATION_IN_FRAMES,
    width: dimensions.width,
    height: dimensions.height,
    from: sceneA,
    children: category === 'motion' || category === 'camera' ? sceneA : sceneB,
  });
  return renderToStaticMarkup(React.createElement(React.Fragment, null, result));
}

function sampleVariant(engine: Engine, rng: () => number): Variant {
  const total = countEngineVariants(engine);
  const index = Math.floor(rng() * total);
  return buildVariant(engine, index);
}

function overlaySafetyProblem(markup: string): 'overlay missing/invisible' | 'fully covers scene' | null {
  const hasOverlay = markup.includes('data-fx-overlay-root=');
  if (!hasOverlay) {
    return 'overlay missing/invisible';
  }
  const shapesAttribute = /data-fx-overlay-shape-count="(\d+)"/.exec(markup);
  if (!shapesAttribute?.[1] || Number(shapesAttribute[1]) < 1) {
    return 'overlay missing/invisible';
  }
  const opacityAttribute = /data-fx-overlay-opacity="([0-9.]+)"/.exec(markup);
  const opacity = opacityAttribute?.[1] === undefined ? Number.NaN : Number(opacityAttribute[1]);
  if (!Number.isFinite(opacity) || opacity <= 0) {
    return 'overlay missing/invisible';
  }
  const coversAttribute = /data-fx-overlay-covers-base="([^"]+)"/.exec(markup);
  if (coversAttribute?.[1] === 'true' || opacity >= 0.95) {
    return 'fully covers scene';
  }
  return null;
}

function checkScriptAwareTextAnimation(): string[] {
  const engine = listEngines('motion').find((candidate) => candidate.id === 'perLetterText');
  if (!engine) return ['perLetterText engine is not registered'];
  const variant = sampleVariant(engine, createRng('script-aware-text-animation'));
  const countAnimatedSpans = (text: string): number => {
    const sample = {...variant, params: {...variant.params, text}} as Variant;
    const markup = renderMarkup(engine, sample, 50, 'motion');
    return Math.max(0, (markup.match(/<span\b/g) ?? []).length - 1); // subtract the Scene A test-letter span
  };
  const hindiWords = 'क्ष त्र ज्ञ श्र द्य';
  const hindiSpanCount = countAnimatedSpans(hindiWords);
  const latinText = 'Voyager 1';
  const latinSpanCount = countAnimatedSpans(latinText);
  const failures: string[] = [];
  if (hindiSpanCount !== 5) failures.push(`Hindi per-letter animation should animate 5 words, got ${hindiSpanCount} spans`);
  if (latinSpanCount !== Array.from(latinText).length) failures.push(`Latin per-letter animation should animate graphemes, got ${latinSpanCount} spans`);
  console.log(`Script-aware reveal: Hindi words=${hindiSpanCount}/5; Latin graphemes=${latinSpanCount}/${Array.from(latinText).length}.`);
  return failures;
}

function checkLongTextContainment(): string[] {
  const failures: string[] = [];
  const longEnglish = 'A comprehensive exploration report that follows the Voyager mission across the outer planets, through deep space, and into the farthest reaches of the heliosphere. '.repeat(3);
  const longHindi = 'नमस्ते दुनिया, यह एक लंबा हिंदी शीर्षक है जो अंतरिक्ष यात्रा और खोज के बारे में विस्तार से बताता है। '.repeat(3);
  const cases = [
    {name: 'portrait 1080×1920', width: 1080, height: 1920},
    {name: 'landscape 1920×1080', width: 1920, height: 1080},
  ];
  const styleAttribute = /data-(?:motion|camera)-text="true"[^>]*style="([^"]*)"/g;
  const textEngines = (['motion', 'camera'] as const).flatMap((category) => listEngines(category).map((engine) => ({category, engine})));
  for (const {category, engine} of textEngines) {
    const variant = sampleVariant(engine, createRng(`long-text:${category}:${engine.id}`));
    for (const text of [longEnglish, longHindi]) {
      const longVariant = {...variant, params: {...variant.params, text, label: text, caption: text}} as Variant;
      for (const size of cases) {
        const markup = renderMarkup(engine, longVariant, 50, category, size);
        const elements = [...markup.matchAll(styleAttribute)];
        if (elements.length === 0) {
          failures.push(`${engine.id}/${size.name}: no marked text elements`);
          continue;
        }
        for (const [index, match] of elements.entries()) {
          const style = match[1] ?? '';
          const width = /(?:^|;)\s*width:\s*([^;]+)/.exec(style)?.[1]?.trim();
          const maxHeight = /(?:^|;)\s*max-height:\s*([^;]+)/.exec(style)?.[1]?.trim();
          const overflow = /(?:^|;)\s*overflow:\s*([^;]+)/.exec(style)?.[1]?.trim();
          const wrap = /(?:^|;)\s*overflow-wrap:\s*([^;]+)/.exec(style)?.[1]?.trim();
          const topRaw = /(?:^|;)\s*top:\s*([0-9.]+)px/.exec(style)?.[1];
          const bottomRaw = /(?:^|;)\s*bottom:\s*([0-9.]+)px/.exec(style)?.[1];
          const leftRaw = /(?:^|;)\s*left:\s*([0-9.]+)px/.exec(style)?.[1];
          const rightRaw = /(?:^|;)\s*right:\s*([0-9.]+)px/.exec(style)?.[1];
          const numericMaxHeight = maxHeight?.endsWith('px') ? Number.parseFloat(maxHeight) : 0;
          const boxWidth = width?.endsWith('%')
            ? size.width * Number.parseFloat(width) / 100
            : width?.endsWith('px') ? Number.parseFloat(width) : 0;
          const verticalInset = topRaw !== undefined
            ? Number(topRaw)
            : bottomRaw !== undefined ? size.height - Number(bottomRaw) - numericMaxHeight : 0;
          const horizontalInset = leftRaw !== undefined
            ? Number(leftRaw)
            : rightRaw !== undefined ? size.width - Number(rightRaw) - boxWidth : 0;
          const safe = Boolean(width)
            && boxWidth > 0 && boxWidth <= size.width + 1
            && numericMaxHeight > 0 && numericMaxHeight <= size.height * 0.4 + 1
            && overflow === 'hidden' && wrap === 'anywhere'
            && verticalInset >= -1 && verticalInset + numericMaxHeight <= size.height + 1
            && horizontalInset >= -1 && horizontalInset + boxWidth <= size.width + 1;
          if (!safe) failures.push(`${engine.id}/${size.name}/text-${index}: unsafe or unbounded text box`);
        }
      }
    }
  }
  console.log(`Long-text containment: tested ${textEngines.length} motion/camera engines with long English + Hindi text at 1080×1920 and 1920×1080.`);
  return failures;
}

function checkEngine(engine: Engine, category: Category): {dead: number; examples: string[]} {
  const rng = createRng(`motion-check:${engine.id}`);
  const framesToCheck = category === 'overlays' || category === 'motion' || category === 'camera' ? [25, 50, 75] : CHECK_FRAMES;
  let dead = 0;
  const examples: string[] = [];
  for (let sample = 0; sample < SAMPLE_COUNT; sample++) {
    const variant = sampleVariant(engine, rng);
    const frames = framesToCheck.map((frame) => renderMarkup(engine, variant, frame, category));
    const middleThreeSame = frames[0] === frames[1] && frames[1] === frames[2];
    const endpointsSame = category !== 'overlays' && category !== 'motion' && category !== 'camera' && frames[0] === frames[4];
    const motionMissing = category === 'motion' && frames.some((markup) => !markup.includes('data-motion-root=') || Number(/data-motion-shape-count="(\d+)"/.exec(markup)?.[1] ?? 0) < 1);
    const cameraProblem = category === 'camera' && frames.some((markup) => {
      const shapeCount = Number(/data-camera-shape-count="(\d+)"/.exec(markup)?.[1] ?? 0);
      const coverageMargin = Number(/data-camera-coverage-margin="([-0-9.]+)"/.exec(markup)?.[1] ?? Number.NaN);
      const actualScale = Number(/data-camera-scale="([-0-9.]+)"/.exec(markup)?.[1] ?? Number.NaN);
      const requiredScale = Number(/data-camera-required-scale="([-0-9.]+)"/.exec(markup)?.[1] ?? Number.NaN);
      return !markup.includes('data-camera-root=') || shapeCount < 1
        || !Number.isFinite(coverageMargin) || coverageMargin < 0
        || !Number.isFinite(actualScale) || !Number.isFinite(requiredScale) || actualScale + 0.0001 < requiredScale;
    });
    const overlayProblem = category === 'overlays'
      ? frames.map(overlaySafetyProblem).find((problem) => problem !== null) ?? null
      : null;
    if (middleThreeSame || endpointsSame || motionMissing || cameraProblem || overlayProblem !== null) {
      dead++;
      if (examples.length < 5) {
        const reasons = [
          middleThreeSame ? '25/50/75 identical' : '',
          endpointsSame ? '10/90 identical' : '',
          motionMissing ? 'motion root/shapes missing' : '',
          cameraProblem ? 'camera root/shapes missing or edge coverage unsafe' : '',
          overlayProblem ?? '',
        ].filter(Boolean).join('; ');
        examples.push(`${variant.id} (${reasons})`);
      }
    }
  }
  return {dead, examples};
}

function runCategory(category: Category): {engines: number; dead: number; failures: string[]} {
  const engines = listEngines(category);
  let totalDead = 0;
  const failures: string[] = [];
  console.log(`\n${category.toUpperCase()} — ${engines.length} engines; ${SAMPLE_COUNT} variants per engine`);
  for (const engine of engines) {
    const result = checkEngine(engine, category);
    totalDead += result.dead;
    const percent = (result.dead / SAMPLE_COUNT) * 100;
    const status = percent > DEAD_LIMIT * 100 ? 'FAIL' : 'PASS';
    console.log(`${status} ${engine.id.padEnd(22)} DEAD ${String(result.dead).padStart(3)}/${SAMPLE_COUNT} (${percent.toFixed(2)}%)`);
    if (result.examples.length > 0) {
      console.log(`  examples: ${result.examples.join(', ')}`);
    }
    if (percent > DEAD_LIMIT * 100) {
      failures.push(`${engine.id}=${result.dead}/${SAMPLE_COUNT}`);
    }
  }
  console.log(`${category} DEAD total: ${totalDead} / ${engines.length * SAMPLE_COUNT} sampled variants`);
  return {engines: engines.length, dead: totalDead, failures};
}

const transitions = runCategory('transitions');
const masks = runCategory('masks');
const overlays = runCategory('overlays');
const motion = runCategory('motion');
const camera = runCategory('camera');
const scriptAwareFailures = checkScriptAwareTextAnimation();
const longTextFailures = checkLongTextContainment();
const totalEngines = transitions.engines + masks.engines + overlays.engines + motion.engines + camera.engines;
const totalDead = transitions.dead + masks.dead + overlays.dead + motion.dead + camera.dead;
console.log(`\nALL CHECKED ENGINES DEAD total: ${totalDead} / ${totalEngines * SAMPLE_COUNT} sampled variants`);
const failures = [...transitions.failures, ...masks.failures, ...overlays.failures, ...motion.failures, ...camera.failures, ...scriptAwareFailures, ...longTextFailures];
if (failures.length > 0) {
  console.error(`Dead-motion threshold exceeded (>2% per engine): ${failures.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log('Dead-motion check passed: every engine is at or below 2%.');
}
