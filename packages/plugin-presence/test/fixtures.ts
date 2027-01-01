import { vi } from 'vitest';
import type { User } from '@annotorious/core';
import type { ImageAnnotation, Shape } from '@annotorious/core-image';
import type { PresenceProvider, PresenceUpdate } from '../src';

const getBounds = (points: [number, number][]) => {
  const [xs, ys] = [points.map(p => p[0]), points.map(p => p[1])];
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export const polygon = (...points: [number, number][]): Shape =>
  ({ type: 'POLYGON', geometry: { points, bounds: getBounds(points) } });

export const multiPolygon = (...polygons: [number, number][][]): Shape => ({
  type: 'MULTIPOLYGON',
  geometry: {
    polygons: polygons.map(points => ({ rings: [{ points }], bounds: getBounds(points) })),
    bounds: getBounds(polygons.flat())
  }
});

export const rect = (x: number, y: number, w: number, h: number, rot?: number): Shape => ({
  type: 'RECTANGLE',
  geometry: { x, y, w, h, ...(rot === undefined ? {} : { rot }), bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h } }
});

export const point = (x: number, y: number): Shape =>
  ({ type: 'POINT', geometry: { x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } } });

export const ellipse = (cx: number, cy: number, rx: number, ry: number): Shape => ({
  type: 'ELLIPSE',
  geometry: { cx, cy, rx, ry, bounds: { minX: cx - rx, minY: cy - ry, maxX: cx + rx, maxY: cy + ry } }
});

export const line = (...points: [number, number][]): Shape => ({
  type: 'POLYLINE',
  geometry: { points: points.map(point => ({ type: 'CORNER', point })), bounds: getBounds(points) }
});

export const annotation = (id: string, selector: Shape = rect(100, 100, 200, 100)): ImageAnnotation =>
  ({ id, bodies: [], target: { selector } });

export const ANNA: User = { id: 'anna', name: 'Anna' };

export const BEN: User = { id: 'ben', name: 'Ben' };

export const update = (user: User, selected: string[] = [], drafts: string[] = []): PresenceUpdate =>
  ({ user, selected, drafts });

/** A provider driven by the test. Peer IDs are the user IDs, unless specified. **/
export const createProvider = () => {
  let peers: { peerId: string, state: unknown }[] = [];
  const listeners = new Set<(p: typeof peers) => void>();

  const publish = vi.fn<(update: PresenceUpdate | undefined) => void>();

  const provider: PresenceProvider = {
    publish,
    subscribe: onChange => {
      listeners.add(onChange);
      onChange(peers);
      return () => { listeners.delete(onChange); };
    }
  };

  const receive = (...updates: (PresenceUpdate | { peerId: string, state: unknown })[]) => {
    peers = updates.map(u => 'peerId' in u ? u : { peerId: u.user.id, state: u });
    listeners.forEach(listener => listener(peers));
  }

  return { listeners, provider, publish, receive };
}
