# @annotorious/image

Annotorious for plain images. Shapes render as an SVG layer on top of the image.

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
of one. Annotations are in the image's natural pixel coordinates (`naturalWidth` × 
`naturalHeight`; for a canvas, its `width` × `height`), regardless of the size 
the image is displayed at.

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
| `modalSelect` | `false` | Locks a single selected annotation: clicks and Escape don't deselect it, only the host can, through the API. With `multiSelect`, users can still add annotations with a modifier key. A multi-selection works as usual |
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
- `observeAnnotationClientBounds(id, onChange)`: tracks the bounding box of an annotation
  in the browser window, e.g. to keep a popup next to it. Calls `onChange` right away, then
  whenever the bounds change, with a `DOMRect`, or `undefined` if there is no such annotation,
  or the image isn't displayed. Returns a function that stops tracking
- `registerDrawingTool(name, component, opts)`,
  `registerShapeEditor(match, component, opts)`: custom tools and editors for
  this annotator. Both return a function that removes the tool or editor again.
  `match` is a shape type, or a function that decides whether the editor applies to
  an annotation. The latest match wins, so register general editors before specific
  ones. An annotation keeps its editor while it is selected. See
  [Drawing tools and shape editors](../../docs/plugins.md#drawing-tools-and-shape-editors)
- `addPlugin(plugin, opts)`: see [Plugins](../../docs/plugins.md)
- `setModalSelect(enabled)`: changes the `modalSelect` option. The current selection stays
- `setFilter(filter)`, `setStyle(style)`, `setVisible(visible)`
- `setUser(user)`, `getUser()`
- `destroy()`: destroys all plugins, removes the annotation layer, and puts the image back in place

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
- Annotations render as SVG: expect a few hundred annotations on one image to
  remain interactive, not thousands.
