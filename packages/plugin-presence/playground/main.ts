import OpenSeadragon from 'openseadragon';
import { CircleDot, createIcons, Move, Pencil, Pentagon, RectangleHorizontal } from 'lucide';
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import type { ImageAnnotation, Shape } from '@annotorious/core-image';
// Not a workspace package: can't be imported by name
import { BroadcastSync } from '../../plugin-broadcast-sync/src';
import { PresencePlugin, type PresenceProvider, type PresenceUpdate } from '../src';

import '@annotorious/openseadragon/style.css';

const IMAGE = 'https://iiif.bodleian.ox.ac.uk/iiif/image/79bf8325-22fa-4696-afe5-7d827d84f393/info.json';

const NAMES = ['Anna', 'Ben', 'Chidi', 'Dana', 'Eli', 'Farah', 'Goran'];

const element = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found)
    throw new Error(`Missing playground element: ${selector}`);
  return found;
};

createIcons({ icons: { CircleDot, Move, Pencil, Pentagon, RectangleHorizontal } });

const moveOrDraw = element<HTMLButtonElement>('#move-or-draw');
const modeLabel = element<HTMLSpanElement>('#mode-label');
const visible = element<HTMLButtonElement>('#visible');
const userName = element<HTMLInputElement>('#user-name');
const simulate = element<HTMLInputElement>('#simulate');
const status = element<HTMLOutputElement>('#status');

const viewer = OpenSeadragon({
  element: element<HTMLDivElement>('#viewer'),
  tileSources: IMAGE,
  crossOriginPolicy: 'Anonymous',
  showNavigationControl: false,
  gestureSettingsMouse: { clickToZoom: false },
  minZoomLevel: 0.1,
  maxZoomLevel: 100
});

const annotator = createOpenSeadragonAnnotator(viewer, {
  drawingEnabled: false,
  drawingMode: 'click',
  multiSelect: true
});

userName.value = NAMES[Math.floor(Math.random() * NAMES.length)]!;

const getUser = () => ({ id: userName.value.toLowerCase(), name: userName.value });

annotator.setUser(getUser());

/** Sample annotations, same in each tab **/

const sample = (id: string, [minX, minY, maxX, maxY]: [number, number, number, number], shape: (bounds: Shape['geometry']['bounds']) => Shape): ImageAnnotation => ({
  id,
  bodies: [],
  target: { selector: shape({ minX, minY, maxX, maxY }) }
});

const createSamples = (width: number): ImageAnnotation[] => {
  const u = width / 100;

  const at = (x: number, y: number): [number, number] => [x * u, y * u];

  const box = (x: number, y: number, w: number, h: number) =>
    [x * u, y * u, (x + w) * u, (y + h) * u] as [number, number, number, number];

  return [
    sample('rectangle', box(8, 12, 18, 10), bounds => ({
      type: 'RECTANGLE', geometry: { x: 8 * u, y: 12 * u, w: 18 * u, h: 10 * u, bounds }
    })),
    sample('rotated', box(34, 10, 18, 14), bounds => ({
      type: 'RECTANGLE', geometry: { x: 34 * u, y: 12 * u, w: 18 * u, h: 10 * u, rot: 0.42, bounds }
    })),
    sample('polygon', box(62, 10, 20, 14), bounds => ({
      type: 'POLYGON', geometry: { points: [at(62, 10), at(70, 19), at(80, 11), at(82, 24), at(63, 24)], bounds }
    })),
    sample('multipolygon', box(8, 34, 20, 14), bounds => ({
      type: 'MULTIPOLYGON',
      geometry: {
        bounds,
        polygons: [{
          bounds,
          rings: [{ points: [at(15, 38), at(26, 36), at(28, 43), at(23, 48), at(16, 47)] }]
        }, {
          bounds,
          rings: [{ points: [at(8, 34), at(11, 34), at(12, 37), at(8, 37)] }]
        }]
      }
    })),
    sample('ellipse', box(35, 35, 18, 12), bounds => ({
      type: 'ELLIPSE', geometry: { cx: 44 * u, cy: 41 * u, rx: 9 * u, ry: 6 * u, bounds }
    })),
    sample('point', box(72, 42, 0, 0), bounds => ({
      type: 'POINT', geometry: { x: 72 * u, y: 42 * u, bounds }
    })),
    sample('line', box(8, 58, 20, 10), bounds => ({
      type: 'POLYLINE',
      geometry: { points: [{ type: 'CORNER', point: at(8, 68) }, { type: 'CORNER', point: at(28, 58) }], bounds }
    })),
    sample('path', box(35, 58, 24, 11), bounds => ({
      type: 'POLYLINE',
      geometry: {
        points: [
          { type: 'CURVE', point: at(35, 65), outHandle: at(38, 54) },
          { type: 'CURVE', point: at(47, 62), inHandle: at(44, 55), outHandle: at(50, 69) },
          { type: 'CURVE', point: at(59, 58), inHandle: at(57, 68) }
        ],
        bounds
      }
    }))
  ];
}

/** Presence **/

const sync = annotator.addPlugin(BroadcastSync, { channel: 'annotorious-presence-playground' });

// Adds simulated users to the real ones from other tabs
const withSimulation = (provider: PresenceProvider): PresenceProvider => ({
  publish: provider.publish,
  subscribe: onChange => {
    let peers: Parameters<typeof onChange>[0] = [];

    const report = () => onChange([...peers, ...(simulate.checked ? getSimulated() : [])]);

    const unsubscribe = provider.subscribe(next => {
      peers = next;
      report();
    });

    simulate.addEventListener('change', report);

    return () => {
      unsubscribe();
      simulate.removeEventListener('change', report);
    }
  }
});

const getSimulated = () => {
  const ids = annotator.getAnnotations().map(({ id }) => id);

  // One user per annotation, and five on the rectangle
  const selections = [...ids, 'rectangle', 'rectangle', 'rectangle', 'rectangle', 'polygon'];

  return selections.map((id, i) => {
    const name = i < NAMES.length ? NAMES[i]! : `Visitor ${i}`;
    const state: PresenceUpdate = { user: { id: `simulated-${i}`, name }, selected: [id], drafts: [] };
    return { peerId: `simulated-${i}`, state };
  });
}

const presence = annotator.addPlugin(PresencePlugin, { provider: withSimulation(sync.presence) });

presence.subscribe(peers => {
  element('#peers').replaceChildren(...peers.map(({ appearance }) => {
    const el = document.createElement('span');
    el.textContent = appearance.label;
    el.style.backgroundColor = appearance.color;
    el.style.color = appearance.textColor;
    return el;
  }));
});

/** Controls **/

userName.addEventListener('change', () => {
  annotator.setUser(getUser());
  presence.refresh();
});

const setDrawing = (enabled: boolean) => {
  annotator.setDrawingEnabled(enabled);
  moveOrDraw.dataset.mode = enabled ? 'draw' : 'move';
  modeLabel.textContent = enabled ? 'Draw' : 'Move';
};

moveOrDraw.addEventListener('click', () => setDrawing(!annotator.isDrawingEnabled()));

element('#tools').addEventListener('change', event =>
  annotator.setDrawingTool((event.target as HTMLInputElement).value));

element('#rotate').addEventListener('click', () => viewer.viewport.rotateBy(20));

element('#flip').addEventListener('click', () => viewer.viewport.toggleFlip());

let isVisible = true;

visible.addEventListener('click', () => {
  isVisible = !isVisible;
  annotator.setVisible(isVisible);
  visible.textContent = `${isVisible ? 'Hide' : 'Show'} annotations`;
});

viewer.addHandler('open', () => {
  annotator.setAnnotations(createSamples(viewer.world.getItemAt(0).getContentSize().x), false);

  document.querySelectorAll('fieldset').forEach(el => { el.disabled = false; });
  status.value = 'Open this page in a second tab, and select or draw something';
});

viewer.addHandler('open-failed', event => {
  status.value = `Image failed to load: ${event.message}`;
});

// Browsers may restore form state on reload: sync the annotator with the UI
annotator.setDrawingTool(element<HTMLInputElement>('#tools input:checked').value);
setDrawing(false);
