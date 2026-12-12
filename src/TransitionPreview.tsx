// src/TransitionPreview.tsx — Preview one registered transition between two vivid test scenes.
// Render at frame 15 of 31 for exactly 0.5 normalized progress.
import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {getEngine, getVariant} from './fx';

type TransitionPreviewProps = {variantId: string};

type SceneProps = {letter: 'A' | 'B'; background: string; accent: string; detail: string};

const TestScene: React.FC<SceneProps> = ({letter, background, accent, detail}) => (
  <AbsoluteFill
    style={{
      background,
      color: '#ffffff',
      fontFamily: 'Arial, Helvetica, sans-serif',
      overflow: 'hidden',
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
  </AbsoluteFill>
);

export const TransitionPreview: React.FC<TransitionPreviewProps> = ({variantId}) => {
  const frame = useCurrentFrame();
  const variant = getVariant(variantId);
  const engine = getEngine(variant.engineId);
  if (!engine) {
    throw new Error(`No transition engine registered for variant: ${variantId}`);
  }
  if (engine.category !== 'transitions') {
    throw new Error(`TransitionPreview only accepts transition variants; got: ${variantId}`);
  }

  const sceneA = (
    <TestScene letter="A" background="#e8590c" accent="#ffd43b" detail="#12b886" />
  );
  const sceneB = (
    <TestScene letter="B" background="#364fc7" accent="#f06595" detail="#22b8cf" />
  );

  return (
    <AbsoluteFill style={{backgroundColor: '#111827', overflow: 'hidden'}}>
      {engine.render({
        params: variant.params,
        frame,
        durationInFrames: 31,
        width: 1280,
        height: 720,
        from: sceneA,
        children: sceneB,
      })}
    </AbsoluteFill>
  );
};
