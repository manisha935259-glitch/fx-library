// src/Root.tsx — Composition list: defines every renderable composition.
// Part 0 has one test composition (TestStill). Later parts add preview compositions.
import React from 'react';
import {Composition} from 'remotion';
import {TestStill} from './TestStill';

export const Root: React.FC = () => {
  return (
    <>
      <Composition
        id="TestStill"
        component={TestStill}
        durationInFrames={30}
        fps={30}
        width={1280}
        height={720}
      />
    </>
  );
};
