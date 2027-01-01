import type { Outline, Point } from './outline';

export interface Size {

  width: number;

  height: number;

}

export interface FlagPlacement {

  /** Top left corner of the flag **/
  x: number;

  y: number;

  /** True if the flag sits directly on a flat edge **/
  attached: boolean;

  /** Connects the flag with the shape. Undefined if there is no gap between them. **/
  stem?: { x: number, y1: number, y2: number };

  /** The vertex the flag belongs to. Pass it back in next time, to keep the flag in place. **/
  vertex: number;

}

interface PlaceFlagOptions {

  /** Extra distance from the shape, e.g. to keep the flag clear of editor handles **/
  lift?: number;

  /** Center of a handle that the flag must not cover **/
  avoid?: Point | undefined;

  /** The previous vertex. Keeps the flag from jumping between two peaks of similar height. **/
  vertex?: number | undefined;

}

/** Distance between the flag and a pointed shape. On flat edges, there is no distance. **/
const MAX_GAP = 10;

/** Minimum distance from the border of the view **/
const PADDING = 4;

/** Distance to keep from the center of a handle **/
const HANDLE_CLEARANCE = 10;

/** How much the outline may drop below its top to still count as flat **/
const FLAT_TOLERANCE = 3;

/** The flag stays on its peak until there is another one that is higher by this much **/
const STICKINESS = 8;

/** The vertex next to this one, in the given direction **/
const getNext = ({ points, closed }: Outline, idx: number, step: 1 | -1) => {
  const next = idx + step;
  return closed ? (next + points.length) % points.length : next;
}

/** Walks uphill from the given vertex, to the nearest peak **/
const climb = (outline: Outline, vertex: number) => {
  const { points } = outline;
  let idx = vertex;

  for (const step of [1, -1] as const) {
    for (let next = getNext(outline, idx, step); points[next] && points[next]![1] < points[idx]![1]; next = getNext(outline, idx, step))
      idx = next;
  }

  return idx;
}

const getPeak = (outline: Outline, previous: number | undefined) => {
  const { points } = outline;
  const highest = points.reduce((top, point, idx) => point[1] < points[top]![1] ? idx : top, 0);

  if (previous === undefined || !points[previous]) return highest;

  const nearest = climb(outline, previous);
  return points[nearest]![1] <= points[highest]![1] + STICKINESS ? nearest : highest;
}

/** The horizontal extent of the outline around a peak, as far as it is (nearly) flat **/
const getFlatRange = (outline: Outline, peak: number): [number, number] => {
  const { points } = outline;
  const limit = points[peak]![1] + FLAT_TOLERANCE;

  let min = points[peak]![0];
  let max = min;

  for (const step of [1, -1] as const) {
    let current = points[peak]!;

    for (let i = 1, idx = getNext(outline, peak, step); i < points.length && points[idx]; i++, idx = getNext(outline, idx, step)) {
      const next: Point = points[idx]!;

      // Where the line to the next vertex crosses the limit
      const t = next[1] <= limit ? 1 : (limit - current[1]) / (next[1] - current[1]);
      const x = current[0] + t * (next[0] - current[0]);

      min = Math.min(min, x);
      max = Math.max(max, x);

      if (t < 1) break;
      current = next;
    }
  }

  return [min, max];
}

const clamp = (value: number, max: number) =>
  Math.max(PADDING, Math.min(max - PADDING, value));

/**
 * Places a flag above an outline. All coordinates are screen pixels.
 *
 * The flag belongs to the topmost part of the outline. If there is a flat edge at the top that is
 * wide enough, the flag sits on its left end. Otherwise, it is centered above, with a stem in between.
 * Everything else of the outline is further down, so that the flag doesn't cover it. Flags that would 
 * be outside of the view are moved inside.
 */
export const placeFlag = (
  outline: Outline,
  flag: Size,
  view: Size,
  opts: PlaceFlagOptions = {}
): FlagPlacement => {
  const vertex = getPeak(outline, opts.vertex);
  const top = outline.points[vertex]![1];

  const [min, max] = getFlatRange(outline, vertex);
  const center = (min + max) / 2;

  // 0 for a peak, 1 if the flag fits on the flat edge, and a smooth transition in between
  const flatness = flag.width > 0 ? Math.min(1, (max - min) / flag.width) : 0;
  const isFlat = flatness === 1;

  const lift = opts.lift ?? 0;
  const gap = MAX_GAP * (1 - flatness) + lift;

  const x = clamp(isFlat ? min : center - flag.width / 2, view.width - flag.width);

  const baseY = top - gap - flag.height;

  const isCovered = ([hx, hy]: Point) =>
    hx > x - HANDLE_CLEARANCE && hx < x + flag.width + HANDLE_CLEARANCE &&
    hy > baseY - HANDLE_CLEARANCE && hy < baseY + flag.height + HANDLE_CLEARANCE;

  const idealY = opts.avoid && isCovered(opts.avoid)
    ? opts.avoid[1] - HANDLE_CLEARANCE - flag.height : baseY;

  const y = clamp(idealY, view.height - flag.height);

  const isInPlace = y === idealY;
  const hasStem = !isFlat && isInPlace && gap > 2 && center > x && center < x + flag.width;

  return {
    x, y, vertex,
    attached: isFlat && isInPlace && lift === 0,
    ...(hasStem ? { stem: { x: center, y1: y + flag.height, y2: top } } : {})
  };
}
