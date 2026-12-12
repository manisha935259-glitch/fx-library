// src/TransitionPreview.tsx — Backwards-compatible transitions-only wrapper for the generic FXPreview.
import React from 'react';
import {FXPreview} from './FXPreview';

type TransitionPreviewProps = {variantId: string};

export const TransitionPreview: React.FC<TransitionPreviewProps> = ({variantId}) => (
  <FXPreview category="transitions" variantId={variantId} />
);
