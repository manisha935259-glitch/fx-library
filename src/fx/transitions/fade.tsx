// src/fx/transitions/fade.tsx — Sample engine: fade overlay with easing, colour and blur.
// This is the ONLY engine in Part 1, added to prove the registry works.
// 10 easings x 8 colours x 5 blur steps = 400 variants (fade-00000 .. fade-00399).
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {Engine} from '../core/types';
import {applyEasing} from '../core/easing';

export type FadeParams = {
  easing: string;
  color: string;
  blur: number;
};

export const fadeEngine: Engine<FadeParams> = {
  id: 'fade',
  category: 'transitions',
  name: 'Fade',
  params: {
    easing: {
      kind: 'choice',
      values: [
        'linear',
        'easeInQuad',
        'easeOutQuad',
        'easeInOutQuad',
        'easeInCubic',
        'easeOutCubic',
        'easeInOutCubic',
        'easeInOutExpo',
        'easeOutExpo',
        'easeInQuart',
      ],
    },
    color: {
      kind: 'choice',
      values: [
        '#000000',
        '#ffffff',
        '#ff0000',
        '#00ff00',
        '#0000ff',
        '#ff00ff',
        '#00ffff',
        '#ffff00',
      ],
    },
    blur: {kind: 'range', min: 0, max: 20, step: 5},
  },
  render: ({params, frame, durationInFrames, from, children}) => {
    const raw = durationInFrames <= 1 ? 1 : frame / (durationInFrames - 1);
    const progress = Math.min(1, Math.max(0, raw));
    const opacity = applyEasing(params.easing, progress);
    return (
      <AbsoluteFill style={{backgroundColor: params.color}}>
        <AbsoluteFill>{from}</AbsoluteFill>
        <AbsoluteFill
          style={{
            opacity,
            filter: params.blur > 0 ? `blur(${params.blur * (1 - opacity)}px)` : undefined,
          }}
        >
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  },
};
