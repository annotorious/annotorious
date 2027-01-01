import { describe, expect, it } from 'vitest';
import type { Shape } from '@annotorious/core-image';
import { getOutlines, getRotationHandle, type Outline, type Point } from '../src/layer/outline';
import { placeFlag } from '../src/layer/place-flag';
import { ellipse, line, multiPolygon, polygon, rect } from './fixtures';

const FLAG = { width: 50, height: 20 };

const VIEW = { width: 1000, height: 1000 };

const CENTER: Point = [500, 500];

const outline = (shape: Shape) => getOutlines(shape)[0]!;

const rotate = ({ points, closed }: Outline, degrees: number): Outline => {
  const [sin, cos] = [Math.sin(degrees * Math.PI / 180), Math.cos(degrees * Math.PI / 180)];
  return {
    closed,
    points: points.map(([x, y]) => {
      const [dx, dy] = [x - CENTER[0], y - CENTER[1]];
      return [CENTER[0] + dx * cos - dy * sin, CENTER[1] + dx * sin + dy * cos];
    })
  };
}

/** Does any point along the outline lie inside the flag? **/
const isCovered = ({ points, closed }: Outline, { x, y }: { x: number, y: number }) =>
  points.some((a, i) => {
    const b = points[i + 1] ?? (closed ? points[0]! : a);
    return Array.from({ length: 101 }, (_, t) => [a[0] + t / 100 * (b[0] - a[0]), a[1] + t / 100 * (b[1] - a[1])])
      .some(([px, py]) => px! > x + 0.1 && px! < x + FLAG.width - 0.1 && py! > y + 0.1 && py! < y + FLAG.height - 0.1);
  });

const SHAPES: Record<string, Shape> = {
  rectangle: rect(400, 450, 200, 100),
  triangle: polygon([400, 550], [500, 430], [600, 550]),
  concave: polygon([400, 430], [480, 510], [580, 440], [600, 550], [390, 550]),
  ellipse: ellipse(500, 500, 100, 60),
  line: line([400, 540], [600, 460]),
  path: line([400, 500], [450, 430], [520, 560], [600, 450])
};

describe('placeFlag', () => {

  it('sits on the left end of a flat edge', () => {
    const flag = placeFlag(outline(SHAPES.rectangle!), FLAG, VIEW);
    expect(flag).toMatchObject({ x: 400, y: 430, attached: true });
    expect(flag.stem).toBeUndefined();
  });

  it('is centered above a peak, with a stem', () => {
    const flag = placeFlag(outline(SHAPES.triangle!), FLAG, VIEW);
    expect(flag.attached).toBe(false);
    expect(flag.x).toBeCloseTo(475, 0);
    expect(flag.y + FLAG.height).toBeLessThan(425);
    expect(flag.stem).toMatchObject({ y1: flag.y + FLAG.height, y2: 430 });
  });

  it('is placed above the upper end of a line, and above a single point', () => {
    const end = placeFlag(outline(SHAPES.line!), FLAG, VIEW);
    expect(end.stem!.x).toBeGreaterThan(590);
    expect(end.stem!.y2).toBe(460);

    expect(placeFlag({ points: [[300, 300]], closed: false }, FLAG, VIEW))
      .toMatchObject({ x: 275, y: 270, stem: { x: 300, y1: 290, y2: 300 } });
  });

  it.each(Object.entries(SHAPES))('never covers the outline, in any orientation: %s', (_, shape) => {
    for (let degrees = 0; degrees < 360; degrees++) {
      const rotated = rotate(outline(shape), degrees);
      expect(isCovered(rotated, placeFlag(rotated, FLAG, VIEW)), `${degrees}°`).toBe(false);
    }
  });

  it('slides along a flat edge that starts to tilt, rather than jumping to its end', () => {
    const at = (degrees: number) => placeFlag(rotate(outline(SHAPES.rectangle!), degrees), FLAG, VIEW);

    // The flag moves quickly, but smaller steps must result in smaller distances
    const getLargestMove = (step: number) => Math.max(
      ...Array.from({ length: Math.round(10 / step) }, (_, i) => {
        const [a, b] = [at(-5 + i * step), at(-5 + (i + 1) * step)];
        return Math.hypot(a.x - b.x, a.y - b.y);
      }));

    expect(getLargestMove(0.005)).toBeLessThan(2);
  });

  it('stays on its peak until another one is clearly higher', () => {
    const peaks = (left: number, right: number): Outline =>
      ({ closed: true, points: [[400, left], [500, 550], [600, right], [600, 600], [400, 600]] });

    const first = placeFlag(peaks(450, 455), FLAG, VIEW);
    expect(first.x).toBeLessThan(420);

    const next = placeFlag(peaks(455, 450), FLAG, VIEW, { vertex: first.vertex });
    expect(next.x).toBeLessThan(420);

    const last = placeFlag(peaks(465, 450), FLAG, VIEW, { vertex: next.vertex });
    expect(last.x).toBeGreaterThan(550);

    // The vertex no longer exists
    expect(placeFlag(outline(SHAPES.line!), FLAG, VIEW, { vertex: 99 }).vertex).toBe(1);
  });

  it('stays inside the view', () => {
    const cutOff = placeFlag(outline(rect(-50, -50, 200, 200)), FLAG, VIEW);
    expect(cutOff).toMatchObject({ x: 4, y: 4, attached: false });
    expect(cutOff.stem).toBeUndefined();

    const right = placeFlag({ points: [[998, 500]], closed: false }, FLAG, VIEW);
    expect(right.x).toBe(VIEW.width - FLAG.width - 4);
    expect(right.stem).toBeUndefined();
  });

  it('keeps the requested distance', () => {
    expect(placeFlag(outline(SHAPES.rectangle!), FLAG, VIEW, { lift: 8 }))
      .toMatchObject({ x: 400, y: 422, attached: false });
  });

  it('moves above a handle it would cover, and ignores others', () => {
    const shape = outline(SHAPES.rectangle!);
    const opts = { lift: 8, avoid: getRotationHandle(shape) };
    expect(placeFlag(shape, { width: 120, height: 20 }, VIEW, opts)).toMatchObject({ x: 400, y: 400 });
    expect(placeFlag(shape, FLAG, VIEW, opts)).toMatchObject({ x: 400, y: 422 });
  });

});

describe('getOutlines', () => {

  it('returns the largest polygon of a multipolygon first', () => {
    const small: Point[] = [[0, 0], [10, 0], [10, 10]];
    const large: Point[] = [[50, 50], [150, 50], [150, 150]];
    expect(getOutlines(multiPolygon(small, large)))
      .toEqual([{ points: large, closed: true }, { points: small, closed: true }]);
  });

  it('tells open from closed shapes', () => {
    expect(outline(line([0, 0], [10, 10]))).toEqual({ points: [[0, 0], [10, 10]], closed: false });
    expect(outline(rect(0, 0, 10, 10)).closed).toBe(true);
  });

});

describe('getRotationHandle', () => {

  it('is outside of the top edge, also if the image is rotated or flipped', () => {
    const shape = outline(SHAPES.rectangle!);
    expect(getRotationHandle(shape)).toEqual([500, 430]);

    const [x, y] = getRotationHandle(rotate(shape, 90))!;
    expect(x).toBeCloseTo(570);
    expect(y).toBeCloseTo(500);

    const flipped = { ...shape, points: shape.points.map(([x, y]): Point => [x, 1000 - y]) };
    expect(getRotationHandle(flipped)).toEqual([500, 570]);
  });

});
