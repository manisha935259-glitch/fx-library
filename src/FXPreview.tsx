// src/FXPreview.tsx — Generic preview composition for transitions, masks, and future FX categories.
// Shows an engine's render output between two distinct, absolute full-frame A/B test scenes.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {getEngine, getVariant, MOTION_FONT_STACK, CAMERA_FONT_STACK} from './fx';
import type {Category, Params} from './fx';
import {CameraTestScene} from './CameraTestScene';
import {SAMPLE_SEQUENCE_ITEMS} from './fx/sequence/sampleItems';

type FXPreviewProps = {category: Category; variantId: string; showOverlay?: boolean; paramsOverride?: Partial<Params>; items?: readonly import('./fx').SequenceItem[]};
type SceneProps = {letter: 'A' | 'B'; background: string; accent: string; detail: string};

const FULL_FRAME: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  overflow: 'hidden',
};

export const TestScene: React.FC<SceneProps> = ({letter, background, accent, detail}) => (
  <div
    style={{
      ...FULL_FRAME,
      background,
      color: '#ffffff',
      fontFamily: 'Arial, Helvetica, sans-serif',
    }}
  >
    <div
      style={{
        position: 'absolute',
        width: 420,
        height: 420,
        borderRadius: '50%',
        backgroundColor: accent,
        opacity: 0.9,
        top: -145,
        right: -100,
      }}
    />
    <div
      style={{
        position: 'absolute',
        width: 460,
        height: 70,
        transform: 'rotate(-28deg)',
        backgroundColor: detail,
        left: -95,
        bottom: 105,
        borderRadius: 50,
        opacity: 0.95,
      }}
    />
    <div
      style={{
        position: 'absolute',
        width: 160,
        height: 160,
        border: '18px solid rgba(255,255,255,0.75)',
        borderRadius: 32,
        transform: 'rotate(22deg)',
        right: 125,
        bottom: 92,
      }}
    />
    <div
      style={{
        position: 'absolute',
        left: 88,
        top: 55,
        fontSize: 30,
        fontWeight: 700,
        letterSpacing: 8,
        textTransform: 'uppercase',
      }}
    >
      FX SCENE {letter}
    </div>
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 330,
        fontWeight: 900,
        lineHeight: 1,
        textShadow: '0 14px 36px rgba(0,0,0,0.3)',
      }}
    >
      {letter}
    </div>
    <div
      style={{
        position: 'absolute',
        left: 92,
        bottom: 48,
        fontSize: 28,
        fontWeight: 600,
        letterSpacing: 2,
      }}
    >
      {letter === 'A' ? 'THE FIRST SCENE' : 'THE NEXT SCENE'}
    </div>
    <div
      style={{
        position: 'absolute',
        right: 70,
        top: 58,
        width: 22,
        height: 22,
        borderRadius: '50%',
        backgroundColor: detail,
        boxShadow: `0 0 0 12px ${detail}55`,
      }}
    />
  </div>
);

const SceneLayer: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{...FULL_FRAME, zIndex: 0}}>{children}</div>
);



export const FXPreview: React.FC<FXPreviewProps> = ({category, variantId, showOverlay = true, paramsOverride, items}) => {
  const frame = useCurrentFrame();
  const variant = getVariant(variantId);
  const engine = getEngine(variant.engineId);
  if (!engine) {
    throw new Error(`No FX engine registered for variant: ${variantId}`);
  }
  if (engine.category !== category) {
    throw new Error(`Preview category mismatch: requested ${category}, but ${variantId} is ${engine.category}`);
  }

  if (category === 'sequence') {
    return (
      <div style={{...FULL_FRAME, backgroundColor: '#08111f', fontFamily: MOTION_FONT_STACK}}>
        {engine.render({
          params: {...variant.params, ...paramsOverride} as typeof variant.params,
          frame,
          durationInFrames: 241,
          width: 1280,
          height: 720,
          items: items ?? SAMPLE_SEQUENCE_ITEMS,
        })}
      </div>
    );
  }

  if (category === 'compose') {
    const testText = typeof paramsOverride?.text === 'string' ? paramsOverride.text : undefined;
    return (
      <div style={{...FULL_FRAME, backgroundColor: '#08111f', fontFamily: MOTION_FONT_STACK}}>
        {engine.render({params: variant.params, frame, durationInFrames: 241, width: 1280, height: 720, overlaysEnabled: showOverlay})}
        {testText && <div data-compose-important-text-area="preview-text-test" style={{position: 'absolute', left: '7%', bottom: '7%', width: '86%', maxHeight: '25%', overflow: 'hidden', overflowWrap: 'anywhere', boxSizing: 'border-box', padding: 18, borderRadius: 16, background: '#08111ff0', color: '#fff', fontFamily: MOTION_FONT_STACK, fontSize: 29, fontWeight: 800, lineHeight: 1.16}}>{testText}</div>}
      </div>
    );
  }

  const sceneA = (
    <SceneLayer>
      <TestScene letter="A" background="#e8590c" accent="#ffd43b" detail="#12b886" />
    </SceneLayer>
  );
  const sceneB = (
    <SceneLayer>
      <TestScene letter="B" background="#364fc7" accent="#f06595" detail="#22b8cf" />
    </SceneLayer>
  );
  const overlayScene = (
    <SceneLayer>
      <TestScene letter="A" background="#e8590c" accent="#ffd43b" detail="#12b886" />
    </SceneLayer>
  );
  const cameraScene = (
    <SceneLayer>
      <CameraTestScene />
    </SceneLayer>
  );
  if ((category === 'overlays' || category === 'motion' || category === 'camera') && !showOverlay) {
    return <div style={{...FULL_FRAME, backgroundColor: '#111827'}}>{category === 'camera' ? cameraScene : overlayScene}</div>;
  }
  const from = category === 'overlays' || category === 'motion' || category === 'camera' ? undefined : sceneA;
  const children = category === 'camera' ? cameraScene : category === 'overlays' || category === 'motion' ? overlayScene : sceneB;

  return (
    <div style={{...FULL_FRAME, backgroundColor: '#111827', fontFamily: category === 'motion' ? MOTION_FONT_STACK : category === 'camera' ? CAMERA_FONT_STACK : undefined}}>
      {engine.render({
        params: {...variant.params, ...paramsOverride} as typeof variant.params,
        frame,
        durationInFrames: 241,
        width: 1280,
        height: 720,
        from,
        children,
      })}
    </div>
  );
};
