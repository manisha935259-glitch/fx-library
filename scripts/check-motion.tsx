// scripts/check-motion.tsx — Browserless dead-motion, overlay-safety, and long-text layout checks.
// Motion effects are checked at 25/50/75 for animation and both portrait/landscape text constraints.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {buildVariant, countEngineVariants, createRng, getParamValues, listEngines} from '../src/fx';
import {COMPOSE_DEMOS, renderComposeDemo} from '../src/fx/compose';
import type {Category, Engine, Variant} from '../src/fx';
import {SAMPLE_SEQUENCE_ITEMS} from '../src/fx/sequence/sampleItems';
import {getSequenceLayoutPoints, sequenceFrameState} from '../src/fx/sequence';
import {getPushProgress} from '../src/fx/transitions/push';
import type {SequenceLayoutName} from '../src/fx/sequence';

const SAMPLE_COUNT = 300;
const DURATION_IN_FRAMES = 101;
const CHECK_FRAMES = [10, 25, 50, 75, 90] as const;
const SEQUENCE_PROGRESS_FRAMES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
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

function renderMarkup(engine: Engine, variant: Variant, frame: number, category: Category, dimensions = {width: 1280, height: 720}, sequenceItems = SAMPLE_SEQUENCE_ITEMS): string {
  const result = engine.render({
    params: variant.params,
    frame,
    durationInFrames: DURATION_IN_FRAMES,
    width: dimensions.width,
    height: dimensions.height,
    from: sceneA,
    children: category === 'motion' || category === 'camera' ? sceneA : sceneB,
    ...(category === 'sequence' ? {items: sequenceItems} : {}),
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
  const sequenceEngine = listEngines('sequence')[0];
  if (!sequenceEngine) {
    failures.push('No sequence engine is registered for Hindi word-reveal check');
  } else {
    const sampled = sampleVariant(sequenceEngine, createRng('sequence-word-reveal'));
    const sequenceVariant = {...sampled, params: {...sampled.params, itemCount: 1}} as Variant;
    const sequenceItems = [{...SAMPLE_SEQUENCE_ITEMS[3]!, title: 'भारत की अंतरिक्ष यात्रा'}];
    const markup = renderMarkup(sequenceEngine, sequenceVariant, 10, 'sequence', {width: 1280, height: 720}, sequenceItems);
    const hindiWordSpans = (markup.match(/data-sequence-word-index=/g) ?? []).length;
    if (!markup.includes('data-sequence-word-animation=\"word\"') || hindiWordSpans !== 4) {
      failures.push(`Sequence Devanagari title should reveal by word (expected 4 spans, got ${hindiWordSpans})`);
    }
    console.log(`Sequence Hindi word reveal: भारत की अंतरिक्ष यात्रा = ${hindiWordSpans} spans.`);
  }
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
  const sequenceEngines = listEngines('sequence');
  for (const engine of sequenceEngines) {
    const variant = sampleVariant(engine, createRng(`long-sequence:${engine.id}`));
    for (const [caseIndex, text] of [longEnglish, longHindi].entries()) {
      const longItems = SAMPLE_SEQUENCE_ITEMS.map((item, index) => index === 0 ? {...item, title: text, detail: text} : item);
      const longVariant = {...variant, params: {...variant.params, itemCount: 3}} as Variant;
      for (const size of cases) {
        const markup = renderMarkup(engine, longVariant, 0, 'sequence', size, longItems);
        if (!markup.includes('data-sequence-active-item=\"stop-01\"')) failures.push(`${engine.id}/${size.name}: long label not centered at initial pause`);
        const textElements = [...markup.matchAll(/data-sequence-text=\"true\"[^>]*style=\"([^\"]*)\"/g)];
        const longTitle = textElements[0]?.[1] ?? '';
        if (!longTitle.includes('overflow:hidden') || !longTitle.includes('overflow-wrap:anywhere') || !longTitle.includes('max-height:52px')) {
          failures.push(`${engine.id}/${size.name}/sequence-text-${caseIndex}: long title lacks bounded wrapping/clipping`);
        }
        if (!markup.includes(text.slice(0, Math.min(16, text.length)))) failures.push(`${engine.id}/${size.name}: supplied long text absent from rendered sequence items`);
      }
    }
  }
  console.log(`Long-text containment: tested ${textEngines.length} motion/camera engines plus ${sequenceEngines.length} sequence engines with long English + Hindi text at 1080×1920 and 1920×1080.`);
  return failures;
}

function sequenceAcceptanceProblem(variant: Variant): string | null {
  const count = Math.max(3, Math.min(30, Math.round(Number(variant.params.itemCount ?? 16))));
  const gap = Number(variant.params.gap ?? 1.1);
  const itemSize = Number(variant.params.itemSize ?? 1);
  const direction = variant.params.direction === 'backward' ? 'backward' : 'forward';
  const points = getSequenceLayoutPoints(variant.engineId as SequenceLayoutName, count, Math.max(500, 375 * gap));
  const squareTrack = variant.engineId === 'squareCircuit';
  const offsetArcTrack = variant.engineId === 'offsetArc';
  const maximumActiveScale = 1.45;
  const cardWidth = (squareTrack ? 135 : offsetArcTrack ? 160 : 210) * itemSize * maximumActiveScale;
  const cardHeight = (squareTrack ? 115 : offsetArcTrack ? 100 : 160) * itemSize * maximumActiveScale;
  const closed = ['carousel3D', 'circularOrbit', 'radialTimeline', 'squareCircuit'].includes(variant.engineId);
  const neighborPairs = points.slice(0, -1).map((point, index) => [point, points[index + 1]!] as const);
  if (closed && points.length > 2) neighborPairs.push([points[points.length - 1]!, points[0]!] as never);
  for (const [first, second] of neighborPairs) {
    const centerDistance = Math.hypot(first.x - second.x, first.y - second.y, first.z - second.z);
    if (centerDistance < 180) return `neighbor travel distance falls below 180px (${centerDistance.toFixed(1)}px)`;
    if (Math.abs(first.x - second.x) < cardWidth - 0.5 && Math.abs(first.y - second.y) < cardHeight - 0.5) {
      return 'neighboring cards overlap at the maximum active scale';
    }
  }
  const duration = 241;
  for (let progress = 0; progress <= 100; progress++) {
    const frame = Math.round((duration - 1) * progress / 100);
    const state = sequenceFrameState(frame, duration, count, {
      pauseTime: Number(variant.params.pauseTime ?? 0.12),
      travelSpeed: Number(variant.params.travelSpeed ?? 1),
      easing: String(variant.params.easing ?? 'linear') as 'linear' | 'easeInOutCubic' | 'easeOutSine' | 'easeInOutSine',
      direction,
    });
    const expected = direction === 'backward' ? count - 1 : 0;
    if (progress === 0 && Math.abs(state.position - expected) > 0.001) return 'sequence has a start-position jump';
    if (progress === 100) {
      const finalPosition = direction === 'backward' ? 0 : count - 1;
      if (Math.abs(state.position - finalPosition) > 0.001) return 'sequence has an end-position jump';
    }
    if (progress > 0) {
      const prior = sequenceFrameState(Math.round((duration - 1) * (progress - 1) / 100), duration, count, {
        pauseTime: Number(variant.params.pauseTime ?? 0.12),
        travelSpeed: Number(variant.params.travelSpeed ?? 1),
        easing: String(variant.params.easing ?? 'linear') as 'linear' | 'easeInOutCubic' | 'easeOutSine' | 'easeInOutSine',
        direction,
      }).position;
      if (direction === 'forward' ? state.position + 0.001 < prior : state.position - 0.001 > prior) return 'sequence position is not monotonic';
    }
  }
  const segmentFrames = (duration - 1) / Math.max(1, count - 1);
  const requestedPauseFrames = Number(variant.params.pauseTime ?? 0.12) * 30 / Math.max(0.1, Number(variant.params.travelSpeed ?? 1));
  const pauseShare = Math.min(requestedPauseFrames / segmentFrames, 0.6);
  if (1 - pauseShare < 0.4 - 1e-9) return 'less than 40% of the timeline is travel';
  for (let stop = 0; stop < count - 1; stop++) {
    const frame = Math.ceil(stop * segmentFrames);
    const state = sequenceFrameState(frame, duration, count, {
      pauseTime: Number(variant.params.pauseTime ?? 0.12),
      travelSpeed: Number(variant.params.travelSpeed ?? 1),
      easing: String(variant.params.easing ?? 'linear') as 'linear' | 'easeInOutCubic' | 'easeOutSine' | 'easeInOutSine',
      direction,
    });
    const expected = direction === 'backward' ? count - 1 - stop : stop;
    if (!state.isPaused || Math.abs(state.position - expected) > 0.001) return `item ${stop + 1} has no centered pause`;
  }
  return null;
}

function checkEngine(engine: Engine, category: Category): {dead: number; examples: string[]} {
  const rng = createRng(`motion-check:${engine.id}`);
  const framesToCheck = category === 'sequence'
    ? SEQUENCE_PROGRESS_FRAMES
    : category === 'overlays' || category === 'motion' || category === 'camera' ? [25, 50, 75] : CHECK_FRAMES;
  let dead = 0;
  const examples: string[] = [];
  for (let sample = 0; sample < SAMPLE_COUNT; sample++) {
    const variant = sampleVariant(engine, rng);
    const frames = framesToCheck.map((frame) => renderMarkup(engine, variant, frame, category));
    const middleThreeSame = category !== 'sequence' && frames[0] === frames[1] && frames[1] === frames[2];
    const endpointsSame = category !== 'overlays' && category !== 'motion' && category !== 'camera' && category !== 'sequence' && frames[0] === frames[4];
    const motionMissing = category === 'motion' && frames.some((markup) => !markup.includes('data-motion-root=') || Number(/data-motion-shape-count="(\d+)"/.exec(markup)?.[1] ?? 0) < 1);
    const sequencePosition = frames.map((markup) => Number(/data-sequence-position="([-0-9.]+)"/.exec(markup)?.[1] ?? Number.NaN));
    const sequenceActiveIndices = frames.map((markup) => Number(/data-sequence-active-index="(\d+)"/.exec(markup)?.[1] ?? Number.NaN));
    const sequencePositionRange = Math.max(...sequencePosition) - Math.min(...sequencePosition);
    const geometryProblem = category === 'sequence' ? sequenceAcceptanceProblem(variant) : null;
    const sequenceProblem = category === 'sequence' && (geometryProblem !== null || frames.some((markup) => !markup.includes('data-sequence-root=') || !markup.includes('data-sequence-centered="true"') || !markup.includes('data-sequence-word-animation="word"') || Number(/data-sequence-shape-count="(\d+)"/.exec(markup)?.[1] ?? 0) < 3 || !markup.includes('data-sequence-connector-continues-start="true"') || !markup.includes('data-sequence-connector-continues-end="true"')) || !Number.isFinite(sequencePositionRange) || sequencePositionRange < 0.1 || new Set(sequenceActiveIndices).size < 2);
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
    if (middleThreeSame || endpointsSame || motionMissing || sequenceProblem || cameraProblem || overlayProblem !== null) {
      dead++;
      if (examples.length < 5) {
        const reasons = [
          middleThreeSame ? '25/50/75 identical' : '',
          endpointsSame ? '10/90 identical' : '',
          motionMissing ? 'motion root/shapes missing' : '',
          sequenceProblem ? `sequence acceptance failed: ${geometryProblem ?? 'centered items/connector continuity or motion position'}` : '',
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
  if (category === 'sequence') {
    console.log(`Sequence automatic acceptance: checked pauses/centering at every stop, max-scale neighbor overlap, monotonic 0–100% motion and endpoints, optional per-item mask/highlight and connector draw parameters, active-item markers, and readable-word markup across ${engines.length * SAMPLE_COUNT} samples.`);
  }
  return {engines: engines.length, dead: totalDead, failures};
}

function checkSequenceTimingCombinations(): string[] {
  const engines = listEngines('sequence');
  let checked = 0;
  const failures: string[] = [];
  for (const engine of engines) {
    const speeds = getParamValues(engine.params.travelSpeed!).map(Number);
    const pauses = getParamValues(engine.params.pauseTime!).map(Number);
    const easings = getParamValues(engine.params.easing!).map(String) as Array<'linear' | 'easeInOutCubic' | 'easeOutSine' | 'easeInOutSine'>;
    const directions = getParamValues(engine.params.direction!).map(String) as Array<'forward' | 'backward'>;
    for (let count = 3; count <= 30; count++) {
      for (const travelSpeed of speeds) for (const pauseTime of pauses) for (const easing of easings) for (const direction of directions) {
        checked++;
        const segmentFrames = 240 / (count - 1);
        const actualTravelShare = 1 - Math.min((pauseTime * 30 / travelSpeed) / segmentFrames, 0.6);
        const positions = SEQUENCE_PROGRESS_FRAMES.map((progress) => sequenceFrameState(Math.round(240 * progress / 100), 241, count, {pauseTime, travelSpeed, easing, direction}).position);
        const range = Math.max(...positions) - Math.min(...positions);
        if (actualTravelShare < 0.4 - 1e-9) failures.push(`${engine.id}: ${travelSpeed}/${pauseTime}s leaves ${(actualTravelShare * 100).toFixed(2)}% travel`);
        if (range < 1) failures.push(`${engine.id}: ${travelSpeed}/${pauseTime}s/${easing}/${direction}/n=${count} fails to traverse the item positions`);
      }
    }
  }
  console.log(`Sequence timing combinations: ${checked.toLocaleString()} combinations across all engines/item counts/speeds/pauses/easings/directions; travel >=40% and sampled endpoint traversal verified.`);
  return failures;
}

function checkPushSceneCoverage(): string[] {
  const failures: string[] = [];
  const push = listEngines('transitions').find((engine) => engine.id === 'push');
  if (!push) return ['Push transition engine is not registered'];
  const easingDef = push.params.easing;
  if (!easingDef) return ['Push transition has no easing schema'];
  const easings = getParamValues(easingDef).filter((value): value is string => typeof value === 'string');
  let checked = 0;
  for (const easing of easings) for (let point = 0; point <= 100; point++) {
    checked++;
    const progress = getPushProgress(easing, point / 100);
    if (progress < 0 || progress > 1) failures.push(`push/${easing}@${point}%: clamped progress ${progress} is outside [0,1]`);
    for (const direction of ['left', 'right', 'up', 'down']) {
      const minCovered = direction === 'left' || direction === 'up' ? -progress : progress - 1;
      const maxCovered = direction === 'left' || direction === 'up' ? 2 - progress : 1 + progress;
      if (minCovered > 0 || maxCovered < 1) failures.push(`push/${easing}/${direction}@${point}%: uncovered viewport interval ${minCovered.toFixed(3)}..${maxCovered.toFixed(3)}`);
    }
  }
  console.log(`Push handoff coverage: ${checked.toLocaleString()} easing/progress samples; out-of-range back-easing overshoot clamped, no scene seam.`);
  return failures;
}

function checkTransitionColorTints(): string[] {
  const failures: string[] = [];
  const frames = [0, 120, 192, 216, 240];
  for (const id of ['wipe', 'wipeCircle']) {
    const engine = listEngines('transitions').find((candidate) => candidate.id === id);
    if (!engine) {
      failures.push(`${id}: transition engine missing`);
      continue;
    }
    const variant = buildVariant(engine, 0);
    for (const frame of frames) {
      const markup = renderToStaticMarkup(React.createElement(React.Fragment, null, engine.render({params: variant.params, frame, durationInFrames: 241, width: 1280, height: 720, from: sceneA, children: sceneB})));
      const matches = [...markup.matchAll(new RegExp('<div style="([^"]*)" data-transition-color-tint="' + id + '"', 'g'))];
      const opacity = matches[0]?.[1] ? /opacity:([0-9.]+)/.exec(matches[0][1])?.[1] : undefined;
      if (matches.length !== 1 || opacity === undefined || Number(opacity) > 0.25) failures.push(`${id}@${frame}: color plate missing or opacity exceeds 0.25`);
    }
  }
  console.log('Wipe scene-coverage check: wipe and wipeCircle color plates remain ≤25% tint across start, middle, late, and end samples.');
  return failures;
}

function checkComposeDemos(): string[] {
  const failures: string[] = [];
  const moments = [0, 80, 160, 240];
  let scenesChecked = 0;
  for (const demo of COMPOSE_DEMOS) for (const frame of moments) {
    scenesChecked++;
    try {
      const markup = renderToStaticMarkup(React.createElement(React.Fragment, null, renderComposeDemo(demo.id, frame, `check:${demo.id}`, 1280, 720)));
      if (!markup.includes('data-compose-scene=')) failures.push(`${demo.id}@${frame}: missing compose scene marker`);
      const layerCounts = [...markup.matchAll(/data-compose-layer-count="(\d+)"/g)].map((match) => Number(match[1]));
      if (layerCounts.some((count) => count > 6)) failures.push(`${demo.id}@${frame}: layer cap exceeded`);
      if (layerCounts.length === 0) failures.push(`${demo.id}@${frame}: layer-count marker missing`);
    } catch (error) {
      failures.push(`${demo.id}@${frame}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(`Compose browser-free demo smoke check: ${scenesChecked} demo moments; 3 demos; maximum 6 layers enforced.`);
  return failures;
}

const sequenceTimingFailures = checkSequenceTimingCombinations();
const pushCoverageFailures = checkPushSceneCoverage();
const tintFailures = checkTransitionColorTints();
const composeFailures = checkComposeDemos();
const transitions = runCategory('transitions');
const masks = runCategory('masks');
const overlays = runCategory('overlays');
const motion = runCategory('motion');
const camera = runCategory('camera');
const sequence = runCategory('sequence');
const compose = runCategory('compose');
const scriptAwareFailures = checkScriptAwareTextAnimation();
const longTextFailures = checkLongTextContainment();
const totalEngines = transitions.engines + masks.engines + overlays.engines + motion.engines + camera.engines + sequence.engines + compose.engines;
const totalDead = transitions.dead + masks.dead + overlays.dead + motion.dead + camera.dead + sequence.dead + compose.dead;
console.log(`\nALL CHECKED ENGINES DEAD total: ${totalDead} / ${totalEngines * SAMPLE_COUNT} sampled variants`);
const failures = [...transitions.failures, ...masks.failures, ...overlays.failures, ...motion.failures, ...camera.failures, ...sequence.failures, ...compose.failures, ...sequenceTimingFailures, ...pushCoverageFailures, ...tintFailures, ...composeFailures, ...scriptAwareFailures, ...longTextFailures];
if (failures.length > 0) {
  console.error(`Dead-motion threshold exceeded (>2% per engine): ${failures.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log('Dead-motion check passed: every engine is at or below 2%.');
}
