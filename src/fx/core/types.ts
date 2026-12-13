// src/fx/core/types.ts — Core types: categories, params, engines and variants.
// Every engine in the library follows this shape. A variant is one engine
// plus one exact set of param values, addressed by "<engine>-<number>".
import type {ReactNode} from 'react';

export const CATEGORIES = [
  'transitions',
  'masks',
  'overlays',
  'motion',
  'camera',
  'sequence',
  'compose',
  'templates',
] as const;

export type Category = (typeof CATEGORIES)[number];

/** A single param value. Keep values simple: string, number or boolean. */
export type ParamValue = string | number | boolean;

export type Params = Record<string, ParamValue>;

/**
 * Param definition: either a fixed list of allowed values, or a numeric
 * range with steps. Example range {min: 0, max: 20, step: 5} means
 * the allowed values are [0, 5, 10, 15, 20].
 */
export type ParamDef =
  | {kind: 'choice'; values: readonly ParamValue[]}
  | {kind: 'range'; min: number; max: number; step: number};

/** One caller-supplied stop on a sequence track. */
export type SequenceItem = {
  id: string;
  kind: 'photo' | 'text' | 'number' | 'date';
  title: string;
  detail?: string;
  value?: string | number;
  color?: string;
  imageUrl?: string;
};

/** Props passed to every engine render function. */
export type EngineRenderProps<P extends Params = Params> = {
  params: P;
  frame: number;
  durationInFrames: number;
  width: number;
  height: number;
  children?: ReactNode;
  /** Caller-provided sequence stops; sequence engines never hardcode item content. */
  items?: readonly SequenceItem[];
  /** Outgoing scene for transitions. If omitted, only `children` is rendered. */
  from?: ReactNode;
  /** Compose previews can render the same scene with decorative overlays disabled for readability audits. */
  overlaysEnabled?: boolean;
};

/** One effect engine: id + category + name + params schema + render. */
export type Engine<P extends Params = Params> = {
  id: string;
  category: Category;
  name: string;
  params: Record<string, ParamDef>;
  render: (props: EngineRenderProps<P>) => ReactNode;
};

/** One variant: engine id + exact param values + variant id. */
export type Variant<P extends Params = Params> = {
  id: string;
  engineId: string;
  index: number;
  params: P;
};
