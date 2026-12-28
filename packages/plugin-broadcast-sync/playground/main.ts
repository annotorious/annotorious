import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import type { DrawingStyleExpression } from '@annotorious/core';
import type { ImageAnnotation, RuntimeImageAnnotation } from '@annotorious/core-image';
import { mountBroadcastSync, type MountedSync } from '../src';
import {
  CircleDot,
  createIcons,
  Move,
  Pencil,
  Pentagon,
  RectangleHorizontal
} from 'lucide';

import '@annotorious/openseadragon/style.css';

const IMAGE = 'https://iiif.bodleian.ox.ac.uk/iiif/image/79bf8325-22fa-4696-afe5-7d827d84f393/info.json';

// A real app would use one channel per document, e.g. derived from the image URL
const CHANNEL = 'annotorious-broadcast-sync-playground';

const element = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found)
    throw new Error(`Missing playground element: ${selector}`);
  return found;
};

// Replaces all <i data-lucide="..."> placeholders in the page
createIcons({
  icons: {
    CircleDot,
    Move,
    Pencil,
    Pentagon,
    RectangleHorizontal
  }
});

const annotationControls = element<HTMLFieldSetElement>('#annotation-controls');
const syncControls = element<HTMLFieldSetElement>('#sync-controls');
const moveOrDraw = element<HTMLButtonElement>('#move-or-draw');
const modeLabel = element<HTMLSpanElement>('#mode-label');
const tools = element<HTMLDivElement>('#tools');
const countInput = element<HTMLInputElement>('#annotation-count');
const generate = element<HTMLButtonElement>('#generate');
const toggleSync = element<HTMLButtonElement>('#toggle-sync');
const clear = element<HTMLButtonElement>('#clear');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const status = element<HTMLOutputElement>('#status');
const peerId = element<HTMLSpanElement>('#peer-id');
const frameRate = element<HTMLSpanElement>('#frame-rate');

const BASE_STYLE: DrawingStyleExpression<ImageAnnotation> = (_annotation, state) => ({
  fill: state.hovered ? 'rgba(180, 0, 60, 0.7)' : 'rgba(180, 0, 60, 0.5)',
  stroke: '#ff0000',
  strokeOpacity: 0.9,
  strokeWidth: 3
});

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
  multiSelect: true,
  style: BASE_STYLE
});

/** Sync **/

let sync: MountedSync | undefined;

const connect = () => {
  sync = mountBroadcastSync(annotator, { channel: CHANNEL });
  peerId.textContent = `Peer ${sync.peerId.slice(0, 8)}`;
  toggleSync.textContent = 'Disconnect';
};

const disconnect = () => {
  sync?.unmount();
  sync = undefined;
  peerId.textContent = 'Offline';
  toggleSync.textContent = 'Connect';
};

/** Status **/

const updateCount = () => {
  annotationTotal.textContent = `${annotator.store.getAnnotations().length.toLocaleString()} annotations`;
};

// Observes the store directly, rather than using annotator.on(...): lifecycle
// events only fire for local changes, so synced-in changes wouldn't be counted.
// Annotation changes only: draft updates fire on every pointer move.
annotator.store.observe(updateCount, { scope: 'annotations' });

let frames = 0;
let lastReport = performance.now();

const countFrames = () => {
  frames++;
  const now = performance.now();
  if (now - lastReport >= 1000) {
    frameRate.textContent = `${frames} fps`;
    frames = 0;
    lastReport = now;
  }
  requestAnimationFrame(countFrames);
};

requestAnimationFrame(countFrames);

/** Generate **/

const makeAnnotations = (count: number): RuntimeImageAnnotation[] => {
  const image = viewer.world.getItemAt(0);
  if (!image)
    throw new Error('Image not loaded yet');

  const { x: width, y: height } = image.getContentSize();

  return Array.from({ length: count }, () => {
    const w = 3 + Math.random() * 50;
    const h = 3 + Math.random() * 30;
    const x = Math.random() * (width - w);
    const y = Math.random() * (height - h);
    const id = crypto.randomUUID();

    return {
      id,
      bodies: [],
      target: {
        annotationId: id,
        selector: {
          type: 'RECTANGLE',
          geometry: {
            x, y, w, h,
            bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h }
          }
        }
      }
    };
  });
};

generate.addEventListener('click', async () => {
  const count = Number(countInput.value);
  if (!Number.isInteger(count) || count < 0 || count > 500_000) {
    status.value = 'Enter a whole number from 0 to 500,000';
    return;
  }

  generate.disabled = true;
  status.value = 'Generating…';
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

  const started = performance.now();

  try {
    // Unlike annotator.setAnnotations(), which writes with Origin.REMOTE (= not
    // broadcast), writing to the store directly is a LOCAL change: it syncs to
    // all peers, in one message.
    annotator.store.replaceAnnotations(makeAnnotations(count));
    status.value = `Generated ${count.toLocaleString()} in ${(performance.now() - started).toFixed(0)} ms`;
  } catch (error) {
    status.value = error instanceof Error ? error.message : String(error);
  } finally {
    generate.disabled = false;
  }
});

viewer.addHandler('open', () => {
  status.value = '';
  annotationControls.disabled = false;
  syncControls.disabled = false;
});

viewer.addHandler('open-failed', event => {
  status.value = `Image failed to load: ${event.message}`;
});

/** Controls **/

const setDrawing = (enabled: boolean) => {
  annotator.setDrawingEnabled(enabled);
  moveOrDraw.dataset.mode = enabled ? 'draw' : 'move';
  moveOrDraw.title = `Switch to ${enabled ? 'Move' : 'Draw'}`;
  modeLabel.textContent = enabled ? 'Draw' : 'Move';
};

moveOrDraw.addEventListener('click', () => setDrawing(!annotator.isDrawingEnabled()));

tools.addEventListener('change', event =>
  annotator.setDrawingTool((event.target as HTMLInputElement).value));

toggleSync.addEventListener('click', () => sync ? disconnect() : connect());

clear.addEventListener('click', () => {
  annotator.clearAnnotations();
  status.value = '';
});

// Browsers may restore form state on reload: sync the annotator with the UI
annotator.setDrawingTool(element<HTMLInputElement>('#tools input:checked').value);
setDrawing(false);

connect();
