import { createImageAnnotator, type DrawingMode, type ImageAnnotation, type User } from '../src';

const element = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found)
    throw new Error(`Missing playground element: ${selector}`);
  return found;
};

const image = element<HTMLImageElement>('#sample-image');
const tool = element<HTMLSelectElement>('#tool');
const mode = element<HTMLSelectElement>('#drawing-mode');
const undo = element<HTMLButtonElement>('#undo');
const redo = element<HTMLButtonElement>('#redo');
const deleteSelected = element<HTMLButtonElement>('#delete-selected');
const countInput = element<HTMLInputElement>('#annotation-count');
const generate = element<HTMLButtonElement>('#generate');
const clear = element<HTMLButtonElement>('#clear');
const userSelect = element<HTMLSelectElement>('#user');
const customStyle = element<HTMLInputElement>('#custom-style');
const mineOnly = element<HTMLInputElement>('#mine-only');
const visible = element<HTMLInputElement>('#visible');
const size = element<HTMLInputElement>('#size');
const sizeValue = element<HTMLOutputElement>('#size-value');
const events = element<HTMLOListElement>('#events');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const selectionTotal = element<HTMLSpanElement>('#selection-total');

const ALICE: User = { id: 'alice', name: 'Alice' };

const BOB: User = { id: 'bob', name: 'Bob' };

const USERS: Record<string, User> = { alice: ALICE, bob: BOB };

const rectangle = (id: string, x: number, y: number, w: number, h: number, creator: User): ImageAnnotation => ({
  id,
  bodies: [],
  target: {
    creator,
    selector: {
      type: 'RECTANGLE',
      geometry: { x, y, w, h, bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h } }
    }
  }
});

const SAMPLES: ImageAnnotation[] = [
  rectangle('church-tower', 178, 22, 58, 263, ALICE),
  rectangle('yellow-house', 298, 190, 76, 52, BOB),
  {
    id: 'mountain',
    bodies: [],
    target: {
      creator: BOB,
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
      creator: ALICE,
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
      creator: ALICE,
      selector: {
        type: 'ELLIPSE',
        geometry: { cx: 590, cy: 200, rx: 45, ry: 110, bounds: { minX: 545, minY: 90, maxX: 635, maxY: 310 } }
      }
    }
  }
];

const log = (message: string) => {
  const item = document.createElement('li');
  item.textContent = `${new Date().toLocaleTimeString()} ${message}`;
  events.prepend(item);

  while (events.children.length > 50)
    events.lastElementChild?.remove();
};

const label = (annotation: ImageAnnotation) =>
  `${annotation.target.selector.type.toLowerCase()} ${annotation.id.slice(0, 8)}`;

const start = async () => {
  await image.decode();

  const anno = createImageAnnotator(image, { multiSelect: true });

  anno.on('mouseLeaveAnnotation', a => console.log('leave', a.id));
  anno.on('mouseEnterAnnotation', a => console.log('enter', a.id));

  anno.setUser(ALICE);
  anno.setAnnotations(SAMPLES);

  const updateStatus = () => {
    const count = anno.getAnnotations().length;
    const selected = anno.getSelected().length;

    annotationTotal.textContent = `${count.toLocaleString()} annotations`;
    selectionTotal.textContent = `${selected} selected`;

    undo.disabled = !anno.canUndo();
    redo.disabled = !anno.canRedo();
    deleteSelected.disabled = selected === 0;
  };

  anno.store.observe(updateStatus);

  anno.on('clickAnnotation', a => log(`click: ${label(a)}`));
  anno.on('createAnnotation', a => log(`create: ${label(a)}`));
  anno.on('updateAnnotation', a => log(`update: ${label(a)} (modified by ${a.target.modifiedBy?.name ?? '-'})`));
  anno.on('deleteAnnotation', a => log(`delete: ${label(a)}`));
  anno.on('mouseEnterAnnotation', a => log(`enter: ${label(a)}`));
  anno.on('mouseLeaveAnnotation', a => log(`leave: ${label(a)}`));
  anno.on('selectionChanged', selected => {
    log(`selection: [${selected.map(label).join(', ')}]`);
    updateStatus();
  });

  const setTool = () => {
    if (tool.value === 'select') {
      anno.setDrawingEnabled(false);
    } else {
      anno.setDrawingTool(tool.value);
      anno.setDrawingEnabled(true);
    }
  };

  tool.addEventListener('change', setTool);
  setTool();

  mode.addEventListener('change', () => anno.setDrawingMode(mode.value as DrawingMode));

  undo.addEventListener('click', () => anno.undo());
  redo.addEventListener('click', () => anno.redo());

  deleteSelected.addEventListener('click', () => {
    const ids = anno.getSelected().map(a => a.id);
    anno.cancelSelected();
    ids.forEach(id => anno.removeAnnotation(id));
  });

  generate.addEventListener('click', () => {
    const count = Math.max(0, Math.min(100000, Number(countInput.value) || 0));
    const { naturalWidth: width, naturalHeight: height } = image;
    const users = Object.values(USERS);

    const generated = Array.from({ length: count }, () => {
      const w = 5 + Math.random() * 40;
      const h = 5 + Math.random() * 30;
      const x = Math.random() * (width - w);
      const y = Math.random() * (height - h);
      return rectangle(crypto.randomUUID(), x, y, w, h, users[Math.floor(Math.random() * users.length)]!);
    });

    anno.setAnnotations(generated, false);
    log(`generated ${count} annotations`);
  });

  clear.addEventListener('click', () => anno.clearAnnotations());

  const applyFilter = () => {
    const user = anno.getUser();
    anno.setFilter(mineOnly.checked ? a => a.target.creator?.id === user.id : undefined);
  };

  userSelect.addEventListener('change', () => {
    anno.setUser(USERS[userSelect.value]!);
    applyFilter();
  });

  mineOnly.addEventListener('change', applyFilter);

  customStyle.addEventListener('change', () => anno.setStyle(customStyle.checked
    ? (annotation, state) => {
      const color = annotation.target.creator?.id === 'bob' ? '#e5ad43' : '#2faea5';
      return {
        fill: state.selected ? '#d66a4f' : color,
        fillOpacity: state.hovered ? 0.45 : 0.25,
        stroke: state.selected ? '#fff' : color,
        strokeWidth: state.selected ? 3 : 2
      };
    }
    : undefined));

  visible.addEventListener('change', () => anno.setVisible(visible.checked));

  size.addEventListener('input', () => {
    const scale = Number(size.value);
    image.style.width = `${Math.round(image.naturalWidth * scale)}px`;
    sizeValue.value = `${Math.round(scale * 100)}%`;
  });

  [tool, mode, generate, clear, userSelect, customStyle, mineOnly, visible, size]
    .forEach(control => control.disabled = false);

  updateStatus();

  // For poking around in the console
  Object.assign(window, { anno });
};

start().catch(error => {
  console.error(error);
  log(`error: ${error instanceof Error ? error.message : String(error)}`);
});
