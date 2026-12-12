// src/OverlayPixelAudit.tsx — Maps sampled variants and three progress points to Remotion audit frames.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {buildVariant, countEngineVariants, getEngine, listEngines} from './fx';
import {OVERLAY_VISIBILITY_AUDIT_CONFIG} from './fx/overlays/auditConfig';
import {TestScene} from './FXPreview';

const PROGRESS_FRAMES = OVERLAY_VISIBILITY_AUDIT_CONFIG.progressFrames;
const AUDIT_ENGINES = listEngines('overlays').map((engine, engineIndex, engines) => {
  const start = engines.slice(0, engineIndex).reduce((total, prior) => total + countEngineVariants(prior), 0);
  return {engine, start, end: start + countEngineVariants(engine)};
});
const AUDIT_SCENE = <TestScene letter="A" background="#e8590c" accent="#ffd43b" detail="#12b886" />;

export const OverlayPixelAudit: React.FC = () => {
  const auditFrame = useCurrentFrame();
  const progressIndex = auditFrame % PROGRESS_FRAMES.length;
  const variantIndex = Math.floor(auditFrame / PROGRESS_FRAMES.length);
  const entry = AUDIT_ENGINES.find((item) => variantIndex >= item.start && variantIndex < item.end);
  if (!entry) {
    return null;
  }
  const variant = buildVariant(entry.engine, variantIndex - entry.start);
  const engine = getEngine(variant.engineId);
  if (!engine) {
    throw new Error(`Missing overlay engine ${variant.engineId} at audit frame ${auditFrame}.`);
  }
  return (
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#111827'}}>
      {engine.render({
        params: variant.params,
        frame: PROGRESS_FRAMES[progressIndex] ?? 50,
        durationInFrames: 101,
        width: 1280,
        height: 720,
        from: undefined,
        children: AUDIT_SCENE,
      })}
    </div>
  );
};
