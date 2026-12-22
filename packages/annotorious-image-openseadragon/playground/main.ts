import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from '../src';
import type { DrawingMode, ImageAnnotation } from '@annotorious/core-image';

const IMAGE = 'https://iiif.bodleian.ox.ac.uk/iiif/image/79bf8325-22fa-4696-afe5-7d827d84f393/info.json';
const FIRST_SOURCE = 'image-1';
const SECOND_SOURCE = 'image-2';

const element = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found)
    throw new Error(`Missing playground element: ${selector}`);
  return found;
};

const tool = element<HTMLSelectElement>('#tool');
const mode = element<HTMLSelectElement>('#drawing-mode');
const undo = element<HTMLButtonElement>('#undo');
const redo = element<HTMLButtonElement>('#redo');
const deleteSelected = element<HTMLButtonElement>('#delete-selected');
const secondImageButton = element<HTMLButtonElement>('#second-image');
const countInput = element<HTMLInputElement>('#annotation-count');
const generate = element<HTMLButtonElement>('#generate');
const status = element<HTMLOutputElement>('#status');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const frameRate = element<HTMLSpanElement>('#frame-rate');
const sourceCount = element<HTMLSpanElement>('#source-count');
const rotateLeft = element<HTMLButtonElement>('#rotate-left');
const rotateRight = element<HTMLButtonElement>('#rotate-right');
const rotation = element<HTMLInputElement>('#rotation');
const rotationValue = element<HTMLOutputElement>('#rotation-value');
const flip = element<HTMLButtonElement>('#flip');
const resetView = element<HTMLButtonElement>('#reset-view');
const drawerInfo = element<HTMLSpanElement>('#drawer-info');

// Use ?drawer=webgl to test with OpenSeadragon's WebGL drawer
const drawer = new URLSearchParams(window.location.search).get('drawer') === 'webgl' ? 'webgl' : 'canvas';
drawerInfo.textContent = `Drawer: ${drawer} (switch with ?drawer=${drawer === 'webgl' ? 'canvas' : 'webgl'})`;

const viewer = OpenSeadragon({
  element: element<HTMLDivElement>('#viewer'),
  tileSources: IMAGE,
  showNavigationControl: false,
  gestureSettingsMouse: { clickToZoom: false },
  minZoomLevel: 0.1,
  maxZoomLevel: 100,
  drawer
});

const annotator = createOpenSeadragonAnnotator(viewer, {
  multiSelect: true,
  style: (annotation, state) => {
    const color = annotation.target.source === SECOND_SOURCE ? '#e5ad43' : '#2faea5';
    return {
      fill: state.selected ? '#d66a4f' : color,
      fillOpacity: state.selected ? 0.45 : 0.2,
      stroke: state.selected ? '#fff' : color,
      strokeWidth: state.selected ? 3 : 1
    };
  }
});

let firstImage: OpenSeadragon.TiledImage | undefined;
let secondImage: OpenSeadragon.TiledImage | undefined;
let annotationCount = 0;
let generating = false;

const registeredImages = () => [
  ...(firstImage ? [{ source: FIRST_SOURCE, tiledImage: firstImage }] : []),
  ...(secondImage ? [{ source: SECOND_SOURCE, tiledImage: secondImage }] : [])
];

const updateStatus = () => {
  annotationTotal.textContent = `${annotationCount.toLocaleString()} annotations`;
  sourceCount.textContent = `${registeredImages().length} registered images`;
  undo.disabled = !annotator.canUndo();
  redo.disabled = !annotator.canRedo();
  deleteSelected.disabled = annotator.getSelected().length === 0;
};

const fitImages = () => {
  if (!firstImage) return;
  const { x, y } = firstImage.getContentSize();
  viewer.viewport.fitBounds(
    new OpenSeadragon.Rect(0, 0, secondImage ? 2.2 : 1, y / x),
    true
  );
};

const setTool = () => {
  if (tool.value === 'select') {
    annotator.setDrawingEnabled(false);
  } else {
    annotator.setDrawingTool(tool.value);
    annotator.setDrawingEnabled(true);
  }
};

const makeAnnotations = (count: number): ImageAnnotation[] => {
  const images = registeredImages();
  if (images.length === 0)
    throw new Error('No registered images available');

  return Array.from({ length: count }, () => {
    const image = images[Math.floor(Math.random() * images.length)]!;
    const { x: width, y: height } = image.tiledImage.getContentSize();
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
        source: image.source,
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

viewer.addHandler('open', () => {
  firstImage = viewer.world.getItemAt(0);
  annotator.registerImage(firstImage, FIRST_SOURCE);
  status.value = 'Image ready';
  tool.disabled = false;
  mode.disabled = false;
  secondImageButton.disabled = false;
  generate.disabled = false;
  updateStatus();
});

viewer.addHandler('open-failed', event => {
  status.value = `Image failed to load: ${event.message}`;
});

tool.addEventListener('change', setTool);
mode.addEventListener('change', () => annotator.setDrawingMode(mode.value as DrawingMode));
setTool();

secondImageButton.addEventListener('click', () => {
  if (secondImage) {
    viewer.world.removeItem(secondImage);
    secondImage = undefined;
    secondImageButton.textContent = 'Add second image';
    status.value = 'Image ready';
    fitImages();
    updateStatus();
    return;
  }

  status.value = 'Adding second image…';
  secondImageButton.disabled = true;
  const onAddItem = (event: OpenSeadragon.AddItemWorldEvent) => {
    if (event.item === firstImage) return;
    secondImage = event.item;
    annotator.registerImage(secondImage, SECOND_SOURCE);
  };
  viewer.world.addHandler('add-item', onAddItem);
  viewer.addTiledImage({
    tileSource: IMAGE,
    x: 1.2,
    y: 0,
    width: 1,
    success: () => {
      viewer.world.removeHandler('add-item', onAddItem);
      if (!secondImage) {
        status.value = 'Could not register the second image';
        secondImageButton.disabled = false;
        return;
      }
      secondImageButton.textContent = 'Remove second image';
      secondImageButton.disabled = false;
      status.value = 'Two images ready';
      fitImages();
      updateStatus();
    },
    error: error => {
      viewer.world.removeHandler('add-item', onAddItem);
      if (secondImage) {
        viewer.world.removeItem(secondImage);
        secondImage = undefined;
      }
      secondImageButton.disabled = false;
      status.value = `Second image failed to load: ${error.message}`;
    }
  });
});

generate.addEventListener('click', async () => {
  const count = Number(countInput.value);
  if (!Number.isInteger(count) || count < 0 || count > 500_000) {
    status.value = 'Enter a whole number from 0 to 500,000';
    return;
  }

  generate.disabled = true;
  status.value = 'Generating…';
  generating = true;
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  const started = performance.now();
  try {
    annotator.setAnnotations(makeAnnotations(count));
    annotationCount = count;
    status.value = `Generated ${count.toLocaleString()} in ${(performance.now() - started).toFixed(0)} ms`;
  } catch (error) {
    annotationCount = annotator.getAnnotations().length;
    status.value = error instanceof Error ? error.message : String(error);
  } finally {
    generating = false;
    generate.disabled = false;
    updateStatus();
  }
});

undo.addEventListener('click', () => annotator.undo());
redo.addEventListener('click', () => annotator.redo());
deleteSelected.addEventListener('click', () => {
  const selected = annotator.getSelected();
  generating = true;
  selected.forEach(annotation => annotator.removeAnnotation(annotation.id));
  annotationCount = Math.max(0, annotationCount - selected.length);
  annotator.cancelSelected();
  generating = false;
  updateStatus();
});

annotator.on('createAnnotation', () => {
  if (!generating) {
    annotationCount++;
    updateStatus();
  }
});
annotator.on('deleteAnnotation', () => {
  if (!generating) {
    annotationCount = Math.max(0, annotationCount - 1);
    updateStatus();
  }
});
annotator.on('selectionChanged', updateStatus);

/** Viewer rotation & flip **/

// Normalize to (-180, 180] for display
const normalizeDegrees = (degrees: number) => {
  const d = ((degrees % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
};

const updateViewControls = () => {
  const degrees = normalizeDegrees(viewer.viewport.getRotation());
  rotation.value = String(Math.round(degrees));
  rotationValue.value = `${Math.round(degrees)}°`;
  const flipped = viewer.viewport.getFlip();
  flip.setAttribute('aria-pressed', String(flipped));
};

rotateLeft.addEventListener('click', () =>
  viewer.viewport.setRotation(viewer.viewport.getRotation() - 90));

rotateRight.addEventListener('click', () =>
  viewer.viewport.setRotation(viewer.viewport.getRotation() + 90));

rotation.addEventListener('input', () =>
  viewer.viewport.setRotation(Number(rotation.value), true));

flip.addEventListener('click', () => viewer.viewport.toggleFlip());

resetView.addEventListener('click', () => {
  viewer.viewport.setFlip(false);
  viewer.viewport.setRotation(0, true);
  fitImages();
});

viewer.addHandler('rotate', updateViewControls);
viewer.addHandler('flip', updateViewControls);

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
