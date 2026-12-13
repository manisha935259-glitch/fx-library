// src/SequencePixelAudit.tsx — Sequence frames for seeded pixel and legacy-measure diagnostics.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {buildVariant, countEngineVariants, getEngine, listEngines} from './fx';
import {SAMPLE_SEQUENCE_ITEMS} from './fx/sequence/sampleItems';

// These 11 evenly spaced progress points define the current STATIC and EDGE-GAP audit.
export const SEQUENCE_AUDIT_PROGRESS_FRAMES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
// Extra captures reproduce the former 25/50/75 STATIC check for diagnostic comparison only.
export const SEQUENCE_LEGACY_DIAGNOSTIC_FRAMES = [25, 75] as const;
export const SEQUENCE_PIXEL_RENDER_FRAMES = [...SEQUENCE_AUDIT_PROGRESS_FRAMES, ...SEQUENCE_LEGACY_DIAGNOSTIC_FRAMES] as const;
const PROGRESS_COUNT = SEQUENCE_PIXEL_RENDER_FRAMES.length;
const AUDIT_ENGINES = listEngines('sequence').map((engine, engineIndex, engines) => {
  const start = engines.slice(0, engineIndex).reduce((total, prior) => total + countEngineVariants(prior), 0);
  return {engine, start, end: start + countEngineVariants(engine)};
});

export const SequencePixelAudit: React.FC = () => {
  const auditFrame = useCurrentFrame();
  const progressIndex = auditFrame % PROGRESS_COUNT;
  const variantIndex = Math.floor(auditFrame / PROGRESS_COUNT);
  const entry = AUDIT_ENGINES.find((item) => variantIndex >= item.start && variantIndex < item.end);
  if (!entry) return null;
  const variant = buildVariant(entry.engine, variantIndex - entry.start);
  const engine = getEngine(variant.engineId);
  if (!engine) throw new Error(`Missing sequence engine ${variant.engineId} at audit frame ${auditFrame}.`);
  return (
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#ff00ff'}}>
      {engine.render({
        params: variant.params,
        frame: SEQUENCE_PIXEL_RENDER_FRAMES[progressIndex] ?? 50,
        durationInFrames: 101,
        width: 1280,
        height: 720,
        items: SAMPLE_SEQUENCE_ITEMS,
      })}
    </div>
  );
};
