// src/fx/overlays/auditConfig.ts — Shared pixel-audit progress points and visibility thresholds.
export const OVERLAY_VISIBILITY_AUDIT_CONFIG = {
  progressFrames: [25, 50, 75],
  meanDifferenceVisible: 0.0035,
  changedPixelDifference: 0.06,
  localBlockSize: 16,
  changedPixelSharePerBlock: 0.04,
  minimumChangedBlocks: 4,
  tooStrongPixelDifference: 0.3,
  tooStrongFrameShare: 0.6,
  maximumInvisibleSharePerEngine: 0.1,
} as const;
