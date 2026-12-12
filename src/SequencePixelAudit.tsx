// src/SequencePixelAudit.tsx — Sequence frames for sampled motion and edge-pixel audits.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {buildVariant, countEngineVariants, getEngine, listEngines} from './fx';
import {SAMPLE_SEQUENCE_ITEMS} from './fx/sequence/sampleItems';

export const SEQUENCE_AUDIT_PROGRESS_FRAMES = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100] as const;
const PROGRESS_COUNT = SEQUENCE_AUDIT_PROGRESS_FRAMES.length;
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
        frame: SEQUENCE_AUDIT_PROGRESS_FRAMES[progressIndex] ?? 50,
        durationInFrames: 101,
        width: 1280,
        height: 720,
        items: SAMPLE_SEQUENCE_ITEMS,
      })}
    </div>
  );
};
