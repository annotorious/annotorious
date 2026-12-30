import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { LocalStoragePlugin } from '../src';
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

// A real app would use one store per document, e.g. derived from the image URL
const STORE_NAME = 'annotorious-localstorage-playground';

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
const moveOrDraw = element<HTMLButtonElement>('#move-or-draw');
const modeLabel = element<HTMLSpanElement>('#mode-label');
const tools = element<HTMLDivElement>('#tools');
const clear = element<HTMLButtonElement>('#clear');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const status = element<HTMLOutputElement>('#status');

const viewer = OpenSeadragon({
  element: element<HTMLDivElement>('#viewer'),
  tileSources: IMAGE,
  crossOriginPolicy: 'Anonymous',
  showNavigationControl: false,
  gestureSettingsMouse: { clickToZoom: false },
  minZoomLevel: 0.1,
  maxZoomLevel: 100,
  drawer: 'canvas'
});

const annotator = createOpenSeadragonAnnotator(viewer, {
  drawingEnabled: false,
  drawingMode: 'drag',
  multiSelect: true,
  style: {
    fill: '#ff0000',
    fillOpacity: 0.25,
    stroke: '#ff0000',
    strokeWidth: 3
  }
});

const updateCount = () => {
  annotationTotal.textContent = `${annotator.store.getAnnotations().length} annotations`;
};

annotator.store.observe(updateCount, { scope: 'annotations' });

annotator.addPlugin(LocalStoragePlugin, { storeName: STORE_NAME });

viewer.addHandler('open', () => {
  status.value = '';
  annotationControls.disabled = false;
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

clear.addEventListener('click', () => annotator.clearAnnotations());

// Browsers may restore form state on reload: sync the annotator with the UI
annotator.setDrawingTool(element<HTMLInputElement>('#tools input:checked').value);
setDrawing(false);
