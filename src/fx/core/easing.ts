// src/fx/core/easing.ts — 31 easing functions: input t in [0, 1], output eased progress.
// Back/elastic/bounce easings intentionally overshoot outside [0, 1] for springy motion.
// Use applyEasing(name, t) to run any easing by name.
export type EasingFn = (t: number) => number;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

export const EASINGS: Record<string, EasingFn> = {
  linear: (t) => clamp01(t),
  easeInQuad: (t) => {
    const x = clamp01(t);
    return x * x;
  },
  easeOutQuad: (t) => {
    const x = clamp01(t);
    return 1 - (1 - x) * (1 - x);
  },
  easeInOutQuad: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  },
  easeInCubic: (t) => {
    const x = clamp01(t);
    return x * x * x;
  },
  easeOutCubic: (t) => {
    const x = clamp01(t);
    return 1 - Math.pow(1 - x, 3);
  },
  easeInOutCubic: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  easeInQuart: (t) => {
    const x = clamp01(t);
    return x * x * x * x;
  },
  easeOutQuart: (t) => {
    const x = clamp01(t);
    return 1 - Math.pow(1 - x, 4);
  },
  easeInOutQuart: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
  },
  easeInQuint: (t) => {
    const x = clamp01(t);
    return x * x * x * x * x;
  },
  easeOutQuint: (t) => {
    const x = clamp01(t);
    return 1 - Math.pow(1 - x, 5);
  },
  easeInOutQuint: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
  },
  easeInSine: (t) => {
    const x = clamp01(t);
    return 1 - Math.cos((x * Math.PI) / 2);
  },
  easeOutSine: (t) => {
    const x = clamp01(t);
    return Math.sin((x * Math.PI) / 2);
  },
  easeInOutSine: (t) => {
    const x = clamp01(t);
    return -(Math.cos(Math.PI * x) - 1) / 2;
  },
  easeInExpo: (t) => {
    const x = clamp01(t);
    return x === 0 ? 0 : Math.pow(2, 10 * x - 10);
  },
  easeOutExpo: (t) => {
    const x = clamp01(t);
    return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
  },
  easeInOutExpo: (t) => {
    const x = clamp01(t);
    if (x === 0 || x === 1) {
      return x;
    }
    return x < 0.5
      ? Math.pow(2, 20 * x - 10) / 2
      : (2 - Math.pow(2, -20 * x + 10)) / 2;
  },
  easeInCirc: (t) => {
    const x = clamp01(t);
    return 1 - Math.sqrt(1 - x * x);
  },
  easeOutCirc: (t) => {
    const x = clamp01(t);
    return Math.sqrt(1 - (x - 1) * (x - 1));
  },
  easeInOutCirc: (t) => {
    const x = clamp01(t);
    return x < 0.5
      ? (1 - Math.sqrt(1 - Math.pow(2 * x, 2))) / 2
      : (Math.sqrt(1 - Math.pow(-2 * x + 2, 2)) + 1) / 2;
  },
  easeInBack: (t) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return c3 * x * x * x - c1 * x * x;
  },
  easeOutBack: (t) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  easeInOutBack: (t) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c2 = c1 * 1.525;
    return x < 0.5
      ? (Math.pow(2 * x, 2) * ((c2 + 1) * 2 * x - c2)) / 2
      : (Math.pow(2 * x - 2, 2) * ((c2 + 1) * (x * 2 - 2) + c2) + 2) / 2;
  },
  easeInElastic: (t) => {
    const x = clamp01(t);
    if (x === 0 || x === 1) {
      return x;
    }
    const c4 = (2 * Math.PI) / 3;
    return -Math.pow(2, 10 * x - 10) * Math.sin((x * 10 - 0.75) * c4);
  },
  easeOutElastic: (t) => {
    const x = clamp01(t);
    if (x === 0 || x === 1) {
      return x;
    }
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
  },
  easeInOutElastic: (t) => {
    const x = clamp01(t);
    if (x === 0 || x === 1) {
      return x;
    }
    const c5 = (2 * Math.PI) / 4.5;
    return x < 0.5
      ? -(Math.pow(2, 20 * x - 10) * Math.sin((20 * x - 11.125) * c5)) / 2
      : (Math.pow(2, -20 * x + 10) * Math.sin((20 * x - 11.125) * c5)) / 2 + 1;
  },
  easeInBounce: (t) => {
    const x = clamp01(t);
    return 1 - EASINGS.easeOutBounce(1 - x);
  },
  easeOutBounce: (t) => {
    let x = clamp01(t);
    const n1 = 7.5625;
    const d1 = 2.75;
    if (x < 1 / d1) {
      return n1 * x * x;
    }
    if (x < 2 / d1) {
      return n1 * (x -= 1.5 / d1) * x + 0.75;
    }
    if (x < 2.5 / d1) {
      return n1 * (x -= 2.25 / d1) * x + 0.9375;
    }
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  },
  easeInOutBounce: (t) => {
    const x = clamp01(t);
    return x < 0.5
      ? (1 - EASINGS.easeOutBounce(1 - 2 * x)) / 2
      : (1 + EASINGS.easeOutBounce(2 * x - 1)) / 2;
  },
};

export const EASING_NAMES = Object.keys(EASINGS);

/** Run an easing by name. Throws if the name is unknown. */
export function applyEasing(name: string, t: number): number {
  const fn = EASINGS[name];
  if (!fn) {
    throw new Error(`Unknown easing: ${name}`);
  }
  return fn(t);
}

/**
 * Turn a timeline fraction into a safe effect progress. A blend of the raw
 * timeline and the selected easing prevents extreme easing curves from
 * finishing too early (or remaining nearly invisible) at the preview points.
 * A lead cap keeps every curve mostly at the start at 10%; all current curves
 * reach completion by 90%.
 */
export function getMotionProgress(name: string, t: number): number {
  const raw = clamp01(t);
  const eased = clamp01(applyEasing(name, raw));
  const blended = raw * 0.75 + eased * 0.25;
  const normalized = blended / 0.85;
  return clamp01(Math.min(normalized, raw * 2));
}
