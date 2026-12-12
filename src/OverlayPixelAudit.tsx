// src/OverlayPixelAudit.tsx — Sequentially renders every overlay variant for the real-pixel GitHub Actions audit.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {buildVariant, countEngineVariants, getEngine, listEngines} from './fx';
import {TestScene} from './FXPreview';

const AUDIT_ENGINES = listEngines('overlays').map((engine, engineIndex, engines) => {
  const start = engines.slice(0, engineIndex).reduce((total, prior) => total + countEngineVariants(prior), 0);
  return {engine, start, end: start + countEngineVariants(engine)};
});
const AUDIT_SCENE = <TestScene letter="A" background="#e8590c" accent="#ffd43b" detail="#12b886" />;

export const OverlayPixelAudit: React.FC = () => {
  const index = useCurrentFrame();
  const entry = AUDIT_ENGINES.find((item) => index >= item.start && index < item.end);
  if (!entry) {
    return null;
  }
  const variant = buildVariant(entry.engine, index - entry.start);
  const engine = getEngine(variant.engineId);
  if (!engine) {
    throw new Error(`Missing overlay engine ${variant.engineId} at audit frame ${index}.`);
  }
  return (
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#111827'}}>
      {engine.render({
        params: variant.params,
        frame: 50,
        durationInFrames: 101,
        width: 1280,
        height: 720,
        from: undefined,
        children: AUDIT_SCENE,
      })}
    </div>
  );
};
