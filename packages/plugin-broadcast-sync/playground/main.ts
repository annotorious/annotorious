import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import type { RuntimeImageAnnotation } from '@annotorious/core-image';
import { mountBroadcastSync, type MountedSync } from '../src';

import '@annotorious/openseadragon/style.css';

const IMAGE = 'https://iiif.bodleian.ox.ac.uk/iiif/image/79bf8325-22fa-4696-afe5-7d827d84f393/info.json';

// A real app would use one channel per document, e.g. derived from the image URL
const CHANNEL = 'annotorious-broadcast-sync-playground';

// Bulk events with more items than this get a single summary line in the log
const LOG_DETAIL_LIMIT = 5;

const element = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found)
    throw new Error(`Missing playground element: ${selector}`);
  return found;
};

const tool = element<HTMLSelectElement>('#tool');
const undo = element<HTMLButtonElement>('#undo');
const redo = element<HTMLButtonElement>('#redo');
const deleteSelected = element<HTMLButtonElement>('#delete-selected');
const clear = element<HTMLButtonElement>('#clear');
const toggleSync = element<HTMLButtonElement>('#toggle-sync');
const peerId = element<HTMLElement>('#peer-id');
const countInput = element<HTMLInputElement>('#annotation-count');
const generate = element<HTMLButtonElement>('#generate');
const status = element<HTMLOutputElement>('#status');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const frameRate = element<HTMLSpanElement>('#frame-rate');
const log = element<HTMLOListElement>('#log');

const viewer = OpenSeadragon({
  element: element<HTMLDivElement>('#viewer'),
  tileSources: IMAGE,
  showNavigationControl: false,
  gestureSettingsMouse: { clickToZoom: false }
});

const annotator = createOpenSeadragonAnnotator(viewer, { multiSelect: true });

/** Sync **/

let sync: MountedSync | undefined;

const connect = () => {
  sync = mountBroadcastSync(annotator, { channel: CHANNEL });
  peerId.textContent = sync.peerId.slice(0, 8);
  toggleSync.textContent = 'Disconnect';
};

const disconnect = () => {
  sync?.unmount();
  sync = undefined;
  peerId.textContent = 'offline';
  toggleSync.textContent = 'Connect';
};

/** Event log **/

const short = (id: string) => id.slice(0, 8);

const write = (origin: string, text: string) => {
  const item = document.createElement('li');
  item.className = origin;
  item.textContent = `${origin === 'REMOTE' ? '←' : '→'} ${text}`;
  log.prepend(item);
  while (log.childElementCount > 100) log.lastChild?.remove();
};

const writeAll = <T>(origin: string, label: string, items: T[], getId: (item: T) => string) => {
  if (items.length > LOG_DETAIL_LIMIT)
    write(origin, `${label} ${items.length.toLocaleString()} annotations`);
  else
    items.forEach(item => write(origin, `${label} ${short(getId(item))}`));
};

// Observes the store directly, rather than using annotator.on(...): lifecycle
// events only fire for local changes, so synced-in changes wouldn't show up.
annotator.store.observe(({ origin, changes }) => {
  const { created, updated, deleted, drafts } = changes;

  writeAll(origin, 'created', created, a => a.id);
  writeAll(origin, 'updated', updated, u => u.newValue.id);
  writeAll(origin, 'deleted', deleted, a => a.id);

  drafts.started.forEach(d => write(origin, `draft started ${short(d.draftId)}`));
  drafts.completed.forEach(d => write(origin, `draft completed ${short(d.draftId)}`));
  drafts.canceled.forEach(d => write(origin, `draft canceled ${short(d.draftId)}`));
  drafts.promoted.forEach(p => write(origin, `draft promoted ${short(p.draft.draftId)}`));
});

/** Status **/

const updateStatus = () => {
  annotationTotal.textContent = `${annotator.store.getAnnotations().length.toLocaleString()} annotations`;
  undo.disabled = !annotator.canUndo();
  redo.disabled = !annotator.canRedo();
  deleteSelected.disabled = annotator.getSelected().length === 0;
};

// Annotation changes only: draft updates fire on every pointer move
annotator.store.observe(updateStatus, { scope: 'annotations' });
annotator.on('selectionChanged', updateStatus);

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
  status.value = 'Image ready';
  generate.disabled = false;
});

viewer.addHandler('open-failed', event => {
  status.value = `Image failed to load: ${event.message}`;
});

/** Controls **/

tool.addEventListener('change', () => {
  if (tool.value === 'select') {
    annotator.setDrawingEnabled(false);
  } else {
    annotator.setDrawingTool(tool.value);
    annotator.setDrawingEnabled(true);
  }
});

undo.addEventListener('click', () => annotator.undo());
redo.addEventListener('click', () => annotator.redo());

deleteSelected.addEventListener('click', () => {
  annotator.getSelected().forEach(a => annotator.removeAnnotation(a.id));
  annotator.cancelSelected();
});

clear.addEventListener('click', () => annotator.clearAnnotations());

toggleSync.addEventListener('click', () => sync ? disconnect() : connect());

annotator.setDrawingEnabled(false);
updateStatus();
connect();
