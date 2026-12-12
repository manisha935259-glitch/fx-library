// src/CameraPixelAudit.tsx — Camera frames for sampled edge-gap and motion-score PNG audit.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {buildVariant, countEngineVariants, getEngine, listEngines} from './fx';
import {CameraTestScene} from './CameraTestScene';

export const CAMERA_AUDIT_PROGRESS_FRAMES = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100] as const;
const PROGRESS_COUNT = CAMERA_AUDIT_PROGRESS_FRAMES.length;
const AUDIT_ENGINES = listEngines('camera').map((engine, engineIndex, engines) => {
  const start = engines.slice(0, engineIndex).reduce((total, prior) => total + countEngineVariants(prior), 0);
  return {engine, start, end: start + countEngineVariants(engine)};
});
const AUDIT_SCENE = <CameraTestScene />;

export const CameraPixelAudit: React.FC = () => {
  const auditFrame = useCurrentFrame();
  const progressIndex = auditFrame % PROGRESS_COUNT;
  const variantIndex = Math.floor(auditFrame / PROGRESS_COUNT);
  const entry = AUDIT_ENGINES.find((item) => variantIndex >= item.start && variantIndex < item.end);
  if (!entry) return null;
  const variant = buildVariant(entry.engine, variantIndex - entry.start);
  const engine = getEngine(variant.engineId);
  if (!engine) throw new Error(`Missing camera engine ${variant.engineId} at audit frame ${auditFrame}.`);
  return (
    <div style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#ff00ff'}}>
      {engine.render({
        params: variant.params,
        frame: CAMERA_AUDIT_PROGRESS_FRAMES[progressIndex] ?? 50,
        durationInFrames: 101,
        width: 1280,
        height: 720,
        from: undefined,
        children: AUDIT_SCENE,
      })}
    </div>
  );
};
