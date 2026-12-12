// src/TestStill.tsx — Bright, non-blank test composition with visible title and geometric shapes.
// Pure React/CSS; frame 15 displays the complete title and all shapes clearly.
import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';

export const TestStill: React.FC = () => {
  const frame = useCurrentFrame();
  const titleOpacity = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const float = Math.sin((frame / 29) * Math.PI * 2) * 12;

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(135deg, #312e81 0%, #7c3aed 52%, #db2777 100%)',
        fontFamily: 'Arial, Helvetica, sans-serif',
        color: '#ffffff',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          width: 430,
          height: 430,
          borderRadius: '50%',
          backgroundColor: '#facc15',
          top: -180 + float,
          right: -70,
          boxShadow: '0 24px 80px rgba(0,0,0,0.18)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 420,
          height: 92,
          borderRadius: 50,
          backgroundColor: '#22d3ee',
          left: -85,
          bottom: 142,
          transform: `rotate(-26deg) translateX(${frame * 5}px)`,
          opacity: 0.95,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 145,
          bottom: 105,
          width: 170,
          height: 170,
          border: '18px solid #ffffff',
          borderRadius: 36,
          transform: `rotate(${18 + frame * 0.7}deg)`,
          boxShadow: '0 18px 42px rgba(0,0,0,0.18)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 92,
          top: 76,
          width: 24,
          height: 24,
          borderRadius: '50%',
          backgroundColor: '#fb7185',
          boxShadow: '0 0 0 16px rgba(251,113,133,0.28), 0 0 0 32px rgba(251,113,133,0.14)',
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
          textAlign: 'center',
          opacity: titleOpacity,
          textShadow: '0 8px 30px rgba(20,10,50,0.32)',
        }}
      >
        <div style={{fontSize: 82, lineHeight: 1.05, fontWeight: 900, letterSpacing: 1}}>
          FX Library
        </div>
        <div style={{fontSize: 34, fontWeight: 700, marginTop: 18}}>
          Test still · setup OK
        </div>
        <div style={{fontSize: 21, fontWeight: 600, marginTop: 12, opacity: 0.9}}>
          React + Remotion · code-only graphics
        </div>
      </div>
    </AbsoluteFill>
  );
};
