// src/FXPreview.tsx — Generic preview composition for transitions, masks, and future FX categories.
// Shows an engine's render output between two distinct, absolute full-frame A/B test scenes.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {getEngine, getVariant} from './fx';
import type {Category} from './fx';

type FXPreviewProps = {category: Category; variantId: string};
type SceneProps = {letter: 'A' | 'B'; background: string; accent: string; detail: string};

const FULL_FRAME: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  overflow: 'hidden',
};

const TestScene: React.FC<SceneProps> = ({letter, background, accent, detail}) => (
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

const PlainOverlayScene: React.FC = () => (
  <div style={{...FULL_FRAME, background: '#23364b', color: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif'}}>
    <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #263b52, #1d2b40)'}} />
    <div style={{position: 'absolute', left: 96, top: 82, fontSize: 26, letterSpacing: 5, fontWeight: 700}}>PLAIN TEST SCENE</div>
    <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 76, fontWeight: 800}}>OVERLAY PREVIEW</div>
    <div style={{position: 'absolute', left: '16%', bottom: '18%', width: 140, height: 140, borderRadius: '50%', background: '#f59f00'}} />
    <div style={{position: 'absolute', right: '18%', top: '24%', width: 160, height: 160, border: '12px solid #74c0fc', transform: 'rotate(24deg)'}} />
  </div>
);

export const FXPreview: React.FC<FXPreviewProps> = ({category, variantId}) => {
  const frame = useCurrentFrame();
  const variant = getVariant(variantId);
  const engine = getEngine(variant.engineId);
  if (!engine) {
    throw new Error(`No FX engine registered for variant: ${variantId}`);
  }
  if (engine.category !== category) {
    throw new Error(`Preview category mismatch: requested ${category}, but ${variantId} is ${engine.category}`);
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
  const overlayScene = <SceneLayer><PlainOverlayScene /></SceneLayer>;
  const from = category === 'overlays' ? undefined : sceneA;
  const children = category === 'overlays' ? overlayScene : sceneB;

  return (
    <div style={{...FULL_FRAME, backgroundColor: '#111827'}}>
      {engine.render({
        params: variant.params,
        frame,
        durationInFrames: 101,
        width: 1280,
        height: 720,
        from,
        children,
      })}
    </div>
  );
};
