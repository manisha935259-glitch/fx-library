// src/TestStill.tsx — Tiny test composition: proves the pipeline renders 1 still.
// Pure React/CSS, no external assets. A bar slides across and a title fades in.
import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';

export const TestStill: React.FC = () => {
  const frame = useCurrentFrame();

  const barX = interpolate(frame, [0, 29], [-200, 1480], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const opacity = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0b1020',
        fontFamily: 'system-ui, sans-serif',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: barX,
          width: 160,
          height: '100%',
          backgroundColor: '#2dd4bf',
          opacity: 0.25,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          opacity,
        }}
      >
        <div style={{color: '#ffffff', fontSize: 72, fontWeight: 800}}>
          FX Library
        </div>
        <div style={{color: '#94a3b8', fontSize: 32, marginTop: 12}}>
          Part 0 — setup OK
        </div>
      </div>
    </AbsoluteFill>
  );
};
