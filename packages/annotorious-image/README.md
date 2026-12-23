# @annotorious/image

Annotorious for plain images: draw, select, and edit annotations on an `<img>`
(or `<canvas>`) element in your page. Shapes render as an SVG layer on top of
the image.

## Usage

```ts
import { createImageAnnotator } from '@annotorious/image';

import '@annotorious/image/style.css';

const anno = createImageAnnotator('my-image', {
  drawingEnabled: true,
  multiSelect: true
});

anno.setAnnotations([{
  id: 'annotation-1',
  bodies: [],
  target: {
    selector: {
      type: 'RECTANGLE',
      geometry: {
        x: 120, y: 80, w: 240, h: 160,
        bounds: { minX: 120, minY: 80, maxX: 360, maxY: 240 }
      }
    }
  }
}]);

anno.on('createAnnotation', annotation => console.log('created', annotation));
```

The first argument is an `HTMLImageElement`, an `HTMLCanvasElement`, or the ID
of one. The element must already be in the document. Annotations are in the
image's natural pixel coordinates (`naturalWidth` × `naturalHeight`; for a canvas,
its `width` × `height`), regardless of the size the image is displayed at.

Use the `W3CImageFormat` adapter to read and write W3C Web Annotations:

```ts
import { createImageAnnotator, W3CImageFormat } from '@annotorious/image';

const anno = createImageAnnotator(image, {
  adapter: W3CImageFormat('https://example.com/image.jpg')
});
```

## Options

| Option | Default | |
|--------|---------|-|
| `adapter` | – | Format adapter for the annotations going in and out of the API |
| `draftPromotion` | `'auto'` | `'auto'` turns a finished drawing into an annotation and selects it. With `'controlled'`, the drawing stays a completed draft in `anno.store` until the host promotes it |
| `drawingEnabled` | `true` | Whether the drawing tool is active |
| `drawingMode` | `'drag'` | `'drag'` or `'click'`. Tools may enforce their own mode |
| `initialHistory` | – | Undo history to restore |
| `modalSelect` | `false` | While an annotation is selected, clicks and Escape don't change the selection: only the host can, through the API |
| `multiSelect` | `false` | Shift, Ctrl, or Cmd-click toggles annotations in the selection |
| `style` | – | A `DrawingStyle`, or a function of `(annotation, state)` |
| `undoRedoKeys` | `true` | Keyboard shortcuts for undo/redo |
| `userSelectAction` | `EDIT` | `EDIT`, `SELECT` or `NONE`, or a function of the annotation |

## API

Beyond the shared Annotorious API (`setAnnotations`, `getSelected`, `setSelected`,
`undo`, `on`/`off` etc.), the image annotator has:

- `element`: the container that wraps the image and the annotation layer
- `cancelDrawing()`: cancels the shape the user is drawing
- `getDrawingTool()`, `setDrawingTool(name)`, `listDrawingTools()`: the built-in
  tools are `rectangle` (the default), `polygon` and `point`
- `isDrawingEnabled()`, `setDrawingEnabled(enabled)`: enabling drawing clears
  the selection, so that the tool is ready right away
- `setDrawingMode(mode)`
- `registerDrawingTool(name, component, opts)`,
  `registerShapeEditor(shapeType, component, opts)`: custom tools and editors.
  Note that the registries are shared by all annotators on the page
- `setFilter(filter)`, `setStyle(style)`, `setVisible(visible)`
- `setUser(user)`, `getUser()`
- `destroy()`: removes the annotation layer and puts the image back in place

## Interaction

- Click an annotation to select it. With overlapping annotations, the smallest
  one under the pointer wins. A click on empty space clears the selection.
- Annotations open in an editor when selected (with the default `EDIT` select
  action). A click on the edited shape selects a smaller annotation inside it.
- When a multi-selection holds more than one annotation, the annotations are
  highlighted with a shared bounding box instead of individual editors.
- In `'click'` drawing mode, clicks are for drawing only, and don't select.
- Escape clears the selection or, if nothing is selected, cancels the current
  drawing. Ctrl+Z/Ctrl+Y (Cmd+Z/Cmd+Shift+Z on macOS) undo and redo. Keyboard
  shortcuts work while the annotation layer has focus; it takes focus on the
  first click.
- The annotator stamps `modified` and `modifiedBy` on shape edits. Edits by the
  creator within 10 minutes of creation count as part of the creation.
- Drafts that other parties create in the store (e.g. remote peers in a
  collaborative session, or completed drafts under `'controlled'` promotion)
  render with the `a9s-draft` class.

## Styling

Without a `style`, each shape renders as two SVG elements, `.a9s-outer` and
`.a9s-inner`, which you can style with CSS. Hovered and selected annotations get
`.hovered` and `.selected` classes on their `.a9s-annotation` group. With a
`style`, the inner element gets the computed style inline, and the outer element
is hidden.

## Layout notes

- The annotator wraps the image in a `div.a9s-annotator` (`inline-block`,
  `position: relative`) and sets the image to `display: block`. CSS that
  depends on the image's parent (e.g. flex or grid placement) applies to the
  wrapper now.
- The layer covers the image's box: images with `border`, `padding`, or an
  `object-fit` other than `fill` will not line up with their annotations.
- Responsive images (e.g. `max-width: 100%`) work, as long as their parent
  constrains the width. The layer follows size changes, and points and handles
  keep their size on screen.
- Annotations render as SVG: expect a few thousand annotations on one image to
  remain interactive, not tens of thousands.

## Development

```sh
npm start        # playground at /playground/index.html
npm test         # type check and unit tests
npm run build
```
