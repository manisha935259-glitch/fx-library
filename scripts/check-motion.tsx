// scripts/check-motion.tsx — Browserless motion/visibility check for seeded transition, mask and overlay variants.
// Uses renderToStaticMarkup; overlays must animate between 25/50/75 and remain visible without obscuring the scene.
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

function renderMarkup(engine: Engine, variant: Variant, frame: number): string {
  const result = engine.render({
    params: variant.params,
    frame,
    durationInFrames: DURATION_IN_FRAMES,
    width: 1280,
    height: 720,
    from: sceneA,
    children: sceneB,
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

function checkEngine(engine: Engine, category: Category): {dead: number; examples: string[]} {
  const rng = createRng(`motion-check:${engine.id}`);
  const framesToCheck = category === 'overlays' ? [25, 50, 75] : CHECK_FRAMES;
  let dead = 0;
  const examples: string[] = [];
  for (let sample = 0; sample < SAMPLE_COUNT; sample++) {
    const variant = sampleVariant(engine, rng);
    const frames = framesToCheck.map((frame) => renderMarkup(engine, variant, frame));
    const middleThreeSame = frames[0] === frames[1] && frames[1] === frames[2];
    const endpointsSame = category !== 'overlays' && frames[0] === frames[4];
    const overlayProblem = category === 'overlays'
      ? frames.map(overlaySafetyProblem).find((problem) => problem !== null) ?? null
      : null;
    if (middleThreeSame || endpointsSame || overlayProblem !== null) {
      dead++;
      if (examples.length < 5) {
        const reasons = [
          middleThreeSame ? '25/50/75 identical' : '',
          endpointsSame ? '10/90 identical' : '',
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
const totalEngines = transitions.engines + masks.engines + overlays.engines;
const totalDead = transitions.dead + masks.dead + overlays.dead;
console.log(`\nALL CHECKED ENGINES DEAD total: ${totalDead} / ${totalEngines * SAMPLE_COUNT} sampled variants`);
const failures = [...transitions.failures, ...masks.failures, ...overlays.failures];
if (failures.length > 0) {
  console.error(`Dead-motion threshold exceeded (>2% per engine): ${failures.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log('Dead-motion check passed: every engine is at or below 2%.');
}
