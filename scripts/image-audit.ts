// scripts/image-audit.ts — Exact RGB palette, luminance variance, and dominant-colour blank detection.
import * as jpeg from 'jpeg-js';
import {PNG} from 'pngjs';

export type ImagePixelStats = {
  blank: boolean;
  uniqueColours: number;
  standardDeviation: number;
  dominantShare: number;
  width: number;
  height: number;
};

const BLANK_DOMINANT_COLOUR_SHARE = 0.98;
const BLANK_LUMINANCE_STDDEV = 0.5;

export function inspectImagePixels(buffer: Buffer): ImagePixelStats {
  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const image = isPng ? PNG.sync.read(buffer) : jpeg.decode(buffer, {useTArray: true});
  const pixels = image.data;
  const pixelCount = image.width * image.height;
  if (pixels.length !== pixelCount * 4) throw new Error(`Unexpected RGBA image buffer length ${pixels.length}.`);

  const colours = new Set<number>();
  const frequencies = new Map<number, number>();
  let mean = 0;
  let sumSquaredDeviations = 0;
  let dominantCount = 0;
  for (let pixel = 0; pixel < pixelCount; pixel++) {
    const offset = pixel * 4;
    const red = pixels[offset] ?? 0;
    const green = pixels[offset + 1] ?? 0;
    const blue = pixels[offset + 2] ?? 0;
    const colour = (red << 16) | (green << 8) | blue;
    colours.add(colour);
    const frequency = (frequencies.get(colour) ?? 0) + 1;
    frequencies.set(colour, frequency);
    if (frequency > dominantCount) dominantCount = frequency;
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    const delta = luminance - mean;
    mean += delta / (pixel + 1);
    sumSquaredDeviations += delta * (luminance - mean);
  }
  const standardDeviation = Math.sqrt(sumSquaredDeviations / pixelCount);
  const dominantShare = dominantCount / pixelCount;
  return {
    width: image.width,
    height: image.height,
    uniqueColours: colours.size,
    standardDeviation,
    dominantShare,
    blank: dominantShare > BLANK_DOMINANT_COLOUR_SHARE || standardDeviation < BLANK_LUMINANCE_STDDEV,
  };
}
