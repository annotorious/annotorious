import {
  CircleDot,
  createIcons,
  Eye,
  Pentagon,
  RectangleHorizontal,
  Redo2,
  Trash2,
  Undo2
} from 'lucide';
import { createImageAnnotator, type ImageAnnotation } from '../src';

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
    Eye,
    Pentagon,
    RectangleHorizontal,
    Redo2,
    Trash2,
    Undo2
  }
});

const annotationControls = element<HTMLFieldSetElement>('#annotation-controls');
const viewControls = element<HTMLFieldSetElement>('#view-controls');
const tools = element<HTMLDivElement>('#tools');
const undo = element<HTMLButtonElement>('#undo');
const redo = element<HTMLButtonElement>('#redo');
const deleteSelected = element<HTMLButtonElement>('#delete-selected');
const countInput = element<HTMLInputElement>('#annotation-count');
const generate = element<HTMLButtonElement>('#generate');
const visible = element<HTMLButtonElement>('#visible');
const size = element<HTMLInputElement>('#size');
const sizeValue = element<HTMLOutputElement>('#size-value');
const clear = element<HTMLButtonElement>('#clear');
const image = element<HTMLImageElement>('#image');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const status = element<HTMLOutputElement>('#status');
const selectionTotal = element<HTMLSpanElement>('#selection-total');

const rectangle = (id: string, x: number, y: number, w: number, h: number): ImageAnnotation => ({
  id,
  bodies: [],
  target: {
    selector: {
      type: 'RECTANGLE',
      geometry: { x, y, w, h, bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h } }
    }
  }
});

// A few different shape types, including an ellipse and a multipolygon (which have no drawing tools here)
const SAMPLES: ImageAnnotation[] = [
  rectangle('church-tower', 178, 22, 58, 263),
  {
    id: 'mountain',
    bodies: [],
    target: {
      selector: {
        type: 'POLYGON',
        geometry: {
          points: [[0, 65], [60, 85], [110, 120], [140, 170], [150, 192], [0, 196]],
          bounds: { minX: 0, minY: 65, maxX: 150, maxY: 196 }
        }
      }
    }
  },
  {
    id: 'van',
    bodies: [],
    target: {
      selector: {
        type: 'POINT',
        geometry: { x: 113, y: 305, bounds: { minX: 113, minY: 305, maxX: 113, maxY: 305 } }
      }
    }
  },
  {
    id: 'pine-tree',
    bodies: [],
    target: {
      selector: {
        type: 'ELLIPSE',
        geometry: { cx: 590, cy: 200, rx: 45, ry: 110, bounds: { minX: 545, minY: 90, maxX: 635, maxY: 310 } }
      }
    }
  },
  {
    id: 'clouds',
    bodies: [],
    target: {
      selector: {
        type: 'MULTIPOLYGON',
        geometry: {
          polygons: [{
            rings: [
              { points: [[310, 20], [420, 8], [520, 20], [500, 75], [400, 95], [320, 80]] },
              { points: [[350, 38], [440, 32], [430, 62], [360, 66]] }
            ],
            bounds: { minX: 310, minY: 8, maxX: 520, maxY: 95 }
          }, {
            rings: [{ points: [[10, 20], [90, 30], [110, 60], [30, 55]] }],
            bounds: { minX: 10, minY: 20, maxX: 110, maxY: 60 }
          }],
          bounds: { minX: 10, minY: 8, maxX: 520, maxY: 95 }
        }
      }
    }
  }
];

const annotator = createImageAnnotator(image, { multiSelect: true });

/** Status **/

const updateStatus = () => {
  const selected = annotator.getSelected().length;

  annotationTotal.textContent = `${annotator.store.getAnnotations().length.toLocaleString()} annotations`;
  selectionTotal.textContent = `${selected} selected`;

  undo.disabled = !annotator.canUndo();
  redo.disabled = !annotator.canRedo();
  deleteSelected.disabled = selected === 0;
};

// Deferred, because the undo stack only moves its pointer after the store has
// changed. Annotation changes only: draft updates fire on every pointer move.
annotator.store.observe(() => queueMicrotask(updateStatus), { scope: 'annotations' });
annotator.on('selectionChanged', updateStatus);

/** Annotation controls **/

tools.addEventListener('change', event =>
  annotator.setDrawingTool((event.target as HTMLInputElement).value));

undo.addEventListener('click', () => annotator.undo());
redo.addEventListener('click', () => annotator.redo());

deleteSelected.addEventListener('click', () => {
  const ids = annotator.getSelected().map(a => a.id);
  annotator.cancelSelected();
  ids.forEach(id => annotator.removeAnnotation(id));
});

generate.addEventListener('click', () => {
  const count = Number(countInput.value);
  if (!Number.isInteger(count) || count < 0 || count > 10_000) {
    status.value = 'Enter a whole number from 0 to 10,000';
    return;
  }

  const { naturalWidth: width, naturalHeight: height } = image;

  const annotations = Array.from({ length: count }, () => {
    const w = 5 + Math.random() * 40;
    const h = 5 + Math.random() * 30;
    return rectangle(crypto.randomUUID(), Math.random() * (width - w), Math.random() * (height - h), w, h);
  });

  const started = performance.now();
  annotator.setAnnotations(annotations);
  status.value = `Generated ${count.toLocaleString()} in ${(performance.now() - started).toFixed(0)} ms`;
});

/** View controls **/

visible.addEventListener('click', () => {
  const show = visible.getAttribute('aria-pressed') !== 'true';
  visible.setAttribute('aria-pressed', String(show));
  annotator.setVisible(show);
});

const updateSize = () => {
  const scale = Number(size.value);
  image.style.width = `${Math.round(image.naturalWidth * scale)}px`;
  sizeValue.value = `${Math.round(scale * 100)}%`;
};

size.addEventListener('input', updateSize);

clear.addEventListener('click', () => {
  annotator.cancelDrawing();
  annotator.clearAnnotations();
  status.value = '';
});

// Browsers may restore form state on reload: sync the annotator with the UI
annotator.setDrawingTool(element<HTMLInputElement>('#tools input:checked').value);

annotator.setAnnotations(SAMPLES);

image.decode().then(() => {
  updateSize();
  status.value = '';
  annotationControls.disabled = false;
  viewControls.disabled = false;
}).catch(() => {
  status.value = 'Image failed to load';
});

// For poking around in the console
Object.assign(window, { annotator });
