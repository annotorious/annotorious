# Migrating `@annotorious/react` from version 3 to 4

This guide covers the breaking changes in the Annotorious 4 React bindings and how to update your code.

> [!CAUTION] 
> Annotorious 4 is work in progress. This guide describes the planned final release. Some functionality may not yet be available.

The React bindings share their data model and store with the vanilla packages. The changes described in the [main migration guide](./v3-to-v4.md) (timestamps, user model, store observation, drafts) apply to React as well.

## Overview

| Area | Change | Affects you if... |
| --- | --- | --- |
| [React version](#react-version) | React 18 or later required | you use React 16 or 17 |
| [Imports](#imports) | Components move to `@annotorious/react/image` and `@annotorious/react/openseadragon` | always |
| [Plain images](#plain-images) | `<ImageAnnotator>` becomes `<ImageAnnotationLayer>` | you annotate plain images |
| [OpenSeadragon](#openseadragon) | `<OpenSeadragonAnnotator>` becomes `<OpenSeadragonAnnotationLayer>`, nested *inside* the viewer | you use OpenSeadragon |
| [Annotation layer props](#annotation-layer-props) | `hideAnnotations` becomes `visible`; some props apply on mount only | you pass these props |
| [Viewer](#viewer) | Changing `options` no longer re-creates the viewer | you change viewer options other than `tileSources` |
| [Popup and tooltip](#popup-and-tooltip) | New component names, body format, no popup for multi-selection | you use the popup or tooltip components |
| [Refs](#refs-removed) | `ref` and `pluginRef` removed, use hooks instead | you use refs to access the annotator or viewer |
| [Hooks](#hooks) | `useAnnotationStore`, `useAnnotatorUser` removed; `useAnnotationSelectAction` replaced by `useAnnotationState` | you use these hooks |
| [New features](#new-in-v4) | Controlled mode, event props, adopting existing viewers, new hooks | - |

## Upgrading

Install the bindings, along with the annotator you use:

```sh
# Plain images
npm install @annotorious/react@^4 @annotorious/image@^4

# OpenSeadragon
npm install @annotorious/react@^4 @annotorious/openseadragon@^4 openseadragon
```

The annotators are now *optional peer dependencies* of `@annotorious/react`: you only install the one you need, but you have to install it explicitly.

Import the stylesheet of your annotator as well. `@annotorious/react` no longer includes one:

```diff
- import '@annotorious/react/annotorious-react.css';
+ import '@annotorious/image/style.css'; // or '@annotorious/openseadragon/style.css'
```

## Breaking changes

### React version

v3 supported React 16.8 and later. v4 requires **React 18 or 19**, as the bindings are built on `useSyncExternalStore`.

**How to migrate:** If you use React 16 or 17, upgrade React first.

### Imports

`@annotorious/react` now contains only what works with *any* annotator: the `<Annotorious>` root, hooks and plugins. Everything specific to one annotator moves to a subpath: `@annotorious/react/image` or `@annotorious/react/openseadragon`. Apps only load the code for the annotator they use.

```diff
- import { Annotorious, ImageAnnotator, useAnnotations } from '@annotorious/react';
+ import { Annotorious, useAnnotations } from '@annotorious/react';
+ import { ImageAnnotationLayer } from '@annotorious/react/image';
```

```diff
- import { Annotorious, OpenSeadragonAnnotator, OpenSeadragonViewer, useAnnotations, useViewer } from '@annotorious/react';
+ import { Annotorious, useAnnotations } from '@annotorious/react';
+ import { OpenSeadragonAnnotationLayer, OpenSeadragonViewer, useViewer } from '@annotorious/react/openseadragon';
```

| v3 (`@annotorious/react`) | v4 |
| --- | --- |
| `<ImageAnnotator>` | `<ImageAnnotationLayer>` from `@annotorious/react/image` (see [Plain images](#plain-images)) |
| `<ImageAnnotationPopup>` | `<ImagePopup>` from `@annotorious/react/image` (see [Popup and tooltip](#popup-and-tooltip)) |
| `AnnotoriousImageAnnotator` (type) | `ImageAnnotator` from `@annotorious/react/image` |
| `<OpenSeadragonAnnotator>` | `<OpenSeadragonAnnotationLayer>` from `@annotorious/react/openseadragon` (see [OpenSeadragon](#openseadragon)) |
| `<OpenSeadragonViewer>` | `<OpenSeadragonViewer>` from `@annotorious/react/openseadragon` |
| `<OpenSeadragonAnnotationPopup>` | `<OpenSeadragonPopup>` from `@annotorious/react/openseadragon` (see [Popup and tooltip](#popup-and-tooltip)) |
| `<OpenSeadragonHoverTooltip>` | `<OpenSeadragonTooltip>` from `@annotorious/react/openseadragon` (see [Popup and tooltip](#popup-and-tooltip)) |
| `useViewer` | `useViewer` from `@annotorious/react/openseadragon` |
| `AnnotoriousOpenSeadragonAnnotator` (type) | `OpenSeadragonAnnotator` from `@annotorious/react/openseadragon` |

v3 also re-exported utilities from the vanilla packages, such as `W3CImageFormat`. Import them from `@annotorious/image`, or from `@annotorious/core-image` if you use OpenSeadragon.

### Plain images

`<ImageAnnotator>` is now `<ImageAnnotationLayer>`. As before, it goes around the image:

```diff
  <Annotorious>
-   <ImageAnnotator tool="polygon">
+   <ImageAnnotationLayer tool="polygon">
      <img src="image.jpg" />
-   </ImageAnnotator>
+   </ImageAnnotationLayer>
  </Annotorious>
```

- **Children:** the child can now also be a `<canvas>`, or a component that renders an image. The image keeps its own `onLoad` handler, which v3 replaced.
- **Unmounting:** the annotator is now destroyed when the component unmounts. In v3, unmounting only the annotator, or adding elements before it, could crash your app.
- **Changing the image:** as in v3, the annotator and its annotations stay if the `src` changes. To start over with a new annotator instead, change the `key` of the image or the `<ImageAnnotationLayer>`.
- **`containerClassName`:** the class names are now added to those of the container. v3 replaced them.
- **`filter`:** now works. v3 accepted the prop, but ignored it.

See [Annotation layer props](#annotation-layer-props) for all other props.

### OpenSeadragon

`<OpenSeadragonAnnotator>` is replaced by `<OpenSeadragonAnnotationLayer>`, and the nesting is inverted. The viewer is now the container, and the annotation layer attaches to it.

**Before (v3)**

```tsx
<Annotorious>
  <OpenSeadragonAnnotator tool="polygon" drawingEnabled>
    <OpenSeadragonViewer className="viewer" options={options} />
  </OpenSeadragonAnnotator>
</Annotorious>
```

**After (v4)**

```tsx
<Annotorious>
  <OpenSeadragonViewer className="viewer" options={options}>
    <OpenSeadragonAnnotationLayer tool="polygon" drawingEnabled />
  </OpenSeadragonViewer>
</Annotorious>
```

Unmounting the layer removes the annotator, but keeps the viewer intact. The viewer can also [adopt an existing OpenSeadragon viewer](#adopting-an-existing-viewer).

**How to migrate:** Rename `<OpenSeadragonAnnotator>` to `<OpenSeadragonAnnotationLayer>`, and move it inside `<OpenSeadragonViewer>`. The annotation layer doesn't take children: move any children into `<Annotorious>` or `<OpenSeadragonViewer>`.

### Annotation layer props

Unless noted otherwise, these apply to both `<ImageAnnotationLayer>` and `<OpenSeadragonAnnotationLayer>`.

| v3 | v4 | Notes |
| --- | --- | --- |
| `adapter` | `adapter` | Applies on mount only |
| `autoSave` | – | Removed, see the [main guide](./v3-to-v4.md#autosave-removed) |
| `disableUndoRedoKeys` | `undoRedoKeys` | Meaning **inverted**, see the [main guide](./v3-to-v4.md#disableundoredokeys-replaced-by-undoredokeys). Applies on mount only |
| – | `draftPromotion` | New, see [Promoting drafts](./v3-to-v4.md#promoting-drafts). Applies on mount only |
| `drawingEnabled` | `drawingEnabled` | Defaults to `true` for plain images, `false` for OpenSeadragon |
| `drawingMode` | `drawingMode` | Defaults to `'drag'` for plain images. For OpenSeadragon, to `'click'` (`'drag'` on touch devices) |
| `filter` | `filter` | |
| `hideAnnotations` | `visible` | Meaning **inverted**. Defaults to `true`. New for plain images |
| `initialHistory` | `initialHistory` | Applies on mount only |
| `modalSelect` | `modalSelect` | With `multiSelect`, users can now add annotations with a modifier key. While multiple annotations are selected, clicks work as usual |
| `multiSelect` | `multiSelect` | Applies on mount only |
| `polygonSimplificationTolerance` | – | Removed, see the [main guide](./v3-to-v4.md#polygonsimplificationtolerance-removed-openseadragon) |
| `style` | `style` | |
| `theme` | – | Removed, see the [main guide](./v3-to-v4.md#theme-removed) |
| `tool` | `tool` | |
| `user` | `user` | New for plain images. As in v3, defaults to an anonymous guest, also when you remove the prop |
| `userSelectAction` | `userSelectAction` | |
| `onInitError` | `onInitError` | OpenSeadragon only |

> [!TIP]
> Pass stable functions to `style` and `filter`: define them at module level, or wrap them in `useCallback`. A new function on every render re-applies the style or filter, which triggers a redraw.

**Before (v3)**

```tsx
<OpenSeadragonAnnotator hideAnnotations={!showAnnotations} disableUndoRedoKeys>
```

**After (v4)**

```tsx
<OpenSeadragonAnnotationLayer visible={showAnnotations} undoRedoKeys={false} />
```

### Viewer

This section applies to OpenSeadragon only. `options` are applied when the viewer mounts. As in v3, changes to `tileSources` are applied to the existing viewer, without re-creating it. Changes to any other option are handled differently:

- **v3** destroyed and re-created the viewer, with a console warning about race conditions.
- **v4** ignores them, and logs a warning in development.

**How to migrate:** If you relied on re-creating the viewer through changed options, change the viewer's React `key` instead:

```tsx
<OpenSeadragonViewer key={viewerConfigId} options={options}>
```

### Popup and tooltip

The popup and tooltip components have shorter names:

| v3 | v4 |
| --- | --- |
| `<ImageAnnotationPopup>` | `<ImagePopup>` |
| `<OpenSeadragonAnnotationPopup>` | `<OpenSeadragonPopup>` |
| `<OpenSeadragonHoverTooltip>` | `<OpenSeadragonTooltip>` |
| – | `<ImageTooltip>` (new) |

Their props are the same as in v3, and they can be placed anywhere inside `<Annotorious>`. The following has changed for the popups:

- **DOM position (plain images):** the popup is now rendered into the element that wraps the image, instead of the place where you put the component. This may affect your CSS.
- **Multi-selection:** the popup is hidden while more than one annotation is selected. v3 showed it for the first selected annotation.
- **Body format:** `onCreateBody` and `onUpdateBody` use the v4 body model, with `annotationId`, `modified`/`modifiedBy`, and ISO 8601 strings instead of `Date` objects. See the [main guide](./v3-to-v4.md#timestamps).
- **Updating bodies:** `onUpdateBody(current, next)` merges `next` into the current body, and keeps the body ID. v3 replaced the body, and generated a new ID if `next` had none.
- **Format adapters:** if you use an adapter (e.g. W3C), `annotation` is now in the adapter's external format. The body callbacks always use core annotation bodies.
- **Types:** `PopupProps` defaults to `Annotation`. Use `PopupProps<ImageAnnotation>` where you relied on the default. The equivalent for tooltips, `TooltipProps`, is now exported as well.

```tsx
<OpenSeadragonPopup
  arrow
  popup={({ annotation, onCreateBody }) => (
    <button onClick={() => onCreateBody({ purpose: 'commenting', value: 'Hello' })}>
      Add comment to {annotation.id}
    </button>
  )} />
```

The tooltip now accepts `0` for `offsetX` and `offsetY`. To build a popup with a different positioning library, see [Custom popups](#custom-popups).

### Refs removed

v3 exposed the vanilla instances through refs: `ref` on `<Annotorious>`, `<OpenSeadragonAnnotator>` and `<OpenSeadragonViewer>`, and `pluginRef` on `<AnnotoriousPlugin>`. In v4, hooks are the only way to access them.

**Before (v3)**

```tsx
const App = () => {
  const anno = useRef<AnnotoriousOpenSeadragonAnnotator>(null);

  const onClick = () => anno.current?.setSelected('annotation-1');

  return (
    <Annotorious ref={anno}>
      …
    </Annotorious>
  );
}
```

**After (v4)**

```tsx
const SelectButton = () => {
  const anno = useAnnotator<OpenSeadragonAnnotator>();
  return <button onClick={() => anno?.setSelected('annotation-1')}>Select</button>;
}

const App = () => (
  <Annotorious>
    <SelectButton />
    …
  </Annotorious>
);
```

**How to migrate:** Move code that used a ref into a component inside `<Annotorious>`, and use `useAnnotator()` there. For the OpenSeadragon viewer, use `useViewer()` inside `<OpenSeadragonViewer>`, or `useAnnotator<OpenSeadragonAnnotator>()?.viewer` anywhere inside `<Annotorious>`. For plugins, see [Plugins](#plugins).

### Hooks

Hooks now **must** be used inside `<Annotorious>`. v3 returned empty values outside of it, v4 throws an error. Inside `<Annotorious>`, hooks return empty values until the annotation layer has mounted.

| v3 | v4 | Notes |
| --- | --- | --- |
| `useAnnotator()` | `useAnnotator()` | |
| `useAnnotations(debounce?)` | `useAnnotations(debounce?)` | |
| `useAnnotation(id, options?)` | `useAnnotation(id, options?)` | |
| `useSelection()` | `useSelection()` | `previous` is tracked by the hook after it mounts |
| `useHover()` | `useHover()` | |
| `useViewer()` | `useViewer()` | Moved to `@annotorious/react/openseadragon`. Must be used inside `<OpenSeadragonViewer>` |
| `useAnnotationStore()` | – | Removed, see below |
| `useAnnotatorUser()` | – | Removed, see below |
| `useAnnotationSelectAction(id)` | `useAnnotationState(id).selectAction` | See below |
| `useViewportState(debounce?)` | `useViewportAnnotations(debounce?)` | Renamed. Returns annotations in the annotator's external format. As in v3, always empty for plain images |

#### `useAnnotationStore` removed

**How to migrate:** Use the annotator's `store` property:

```diff
- const store = useAnnotationStore();
+ const store = useAnnotator()?.store;
```

To react to store changes without re-rendering, use the new [`useStoreObserver`](#new-hooks).

#### `useAnnotatorUser` removed

`useAnnotatorUser` returned the user once, and did not update when the user changed. In a React app, your app already owns the current user, since it passes it to the annotation layer as the `user` prop.

**How to migrate:** Use the user from your own app state (e.g. your authentication context). If you need to read it from the annotator, use `useAnnotator()?.getUser()`.

#### `useAnnotationSelectAction` replaced by `useAnnotationState`

`useAnnotationSelectAction(id)` evaluated the `userSelectAction` for an annotation: whether the user can edit it, only select it, or not interact with it at all. A typical use is a list or side note component, which should become inert when the action is `NONE`.

v4 replaces it with `useAnnotationState(id)`, which returns the full state of a single annotation: `selected`, `hovered`, custom state (`custom`), and the evaluated `selectAction`. Unlike the v3 hook, it also updates when the annotator's `userSelectAction` changes, e.g. when your app switches into a read-only mode.

**Before (v3)**

```tsx
const action = useAnnotationSelectAction(id);
```

**After (v4)**

```tsx
const { selectAction } = useAnnotationState(id);
```

**How to migrate:** Replace `useAnnotationSelectAction(id)` with `useAnnotationState(id).selectAction`. If your component also tracks whether the annotation is selected or hovered, you can take those from the same hook:

```tsx
const SideNote = ({ id }: { id: string }) => {
  const { selected, hovered, selectAction } = useAnnotationState(id);

  return (
    <li inert={selectAction === UserSelectAction.NONE} className={cx({ selected, hovered })}>
      …
    </li>
  );
}
```

`useAnnotationState` re-renders only when the state of *this* annotation changes, so it's suitable for long lists.

### TypeScript types

| v3 | v4 |
| --- | --- |
| `AnnotoriousImageAnnotator` | `ImageAnnotator` (from `@annotorious/react/image`) |
| `ImageAnnotatorProps` | `ImageAnnotationLayerProps` |
| `AnnotoriousOpenSeadragonAnnotator` | `OpenSeadragonAnnotator` (from `@annotorious/react/openseadragon`) |
| `OpenSeadragonAnnotatorProps` | `OpenSeadragonAnnotationLayerProps` |
| `AnnotatorPlugin` (from `@annotorious/react`) | `AnnotatorPlugin` (defined in `@annotorious/core`, re-exported by `@annotorious/react`) |

In v3, the annotation type parameter of the hooks defaulted to `ImageAnnotation`. In v4, it defaults to `Annotation`, because the hooks work with any annotator.

**How to migrate:** Pass the annotation type explicitly where you relied on the default:

```diff
- const annotations = useAnnotations();
+ const annotations = useAnnotations<ImageAnnotation>();
```

`useAnnotator<A>()` now requires `A` to be an annotator type, e.g. `useAnnotator<OpenSeadragonAnnotator>()`.

## New in v4

> [!NOTE]
> **No action required.** Everything in this section is optional.

### Controlled mode

Annotations can now be kept in React state, like the value of a form input. Pass `annotations` and update them in `onAnnotationsChange`:

```tsx
const [annotations, setAnnotations] = useState<ImageAnnotation[]>([]);

<OpenSeadragonAnnotationLayer
  annotations={annotations}
  onAnnotationsChange={setAnnotations} />
```

To only load initial annotations, and let the annotator manage them from there, use `defaultAnnotations` instead.

Controlled mode is the simplest option for small to medium annotation sets. It's not suited for large sets (because every change copies the full list) or for realtime collaboration (because the state prop overwrites remote changes). For these scenarios, use the uncontrolled mode with the store, through the hooks.

### Lifecycle events as props

Lifecycle events are available as callback props on the annotation layer: `onClickAnnotation`, `onCreateAnnotation`, `onDeleteAnnotation`, `onMouseEnterAnnotation`, `onMouseLeaveAnnotation`, `onSelectionChange` and `onUpdateAnnotation`. `<OpenSeadragonAnnotationLayer>` also has `onViewportIntersect`, which is called with all visible annotations whenever annotations have come into or gone out of view. Inline callbacks are fine.

```tsx
<OpenSeadragonAnnotationLayer onCreateAnnotation={annotation => api.save(annotation)} />
```

### Adopting an existing viewer

If your app creates its own OpenSeadragon viewer, pass it to `<OpenSeadragonViewer>` instead of `options`. The viewer is never destroyed by the component.

```tsx
<OpenSeadragonViewer viewer={myViewer}>
  <OpenSeadragonAnnotationLayer />
</OpenSeadragonViewer>
```

### Custom popups

The built-in popups are positioned with [Floating UI](https://floating-ui.com). To use a different library, or none, build your own popup with `useAnnotationClientBounds(id)`. It returns the current bounding box of an annotation in the browser window, as a `DOMRect`. To edit the annotation's bodies, use `useBodyActions(id)`. It provides the same functionality as the callbacks of the built-in popup.

```tsx
const MyPopup = () => {
  const anno = useAnnotator<OpenSeadragonAnnotator>();

  const { selected } = useSelection<ImageAnnotation>();

  const annotation = selected[0]?.annotation;

  const bounds = useAnnotationClientBounds(annotation?.id);

  const { addBody, deleteBody } = useBodyActions(annotation?.id);

  if (!anno || !annotation || !bounds) return null;

  return createPortal(
    <div style={{ position: 'fixed', left: bounds.left, top: bounds.bottom }}>
      {annotation.bodies.map(body => (
        <button key={body.id} onClick={() => deleteBody(body.id)}>
          Delete "{body.value}"
        </button>
      ))}

      <button onClick={() => addBody({ purpose: 'commenting', value: 'Hello' })}>
        Add comment
      </button>
    </div>,
    anno.element
  );
}
```

`useAnnotationClientBounds` re-renders whenever the bounds change, i.e. on every frame while the user pans or zooms: use it in a small component. Rendering into `anno.element` keeps the popup visible in fullscreen mode. For positioning libraries, pass `{ getBoundingClientRect: () => bounds }` as the reference element.

### New hooks

| Hook | Purpose |
| --- | --- |
| `useAnnotationState(id)` | The state of a single annotation: selected, hovered, custom state, and the evaluated select action |
| `useStoreObserver(onChange, options?)` | Observe store changes without re-rendering. For large annotation sets and realtime use cases |
| `useLifecycleEvent(event, callback)` | Subscribe to a lifecycle event, anywhere inside `<Annotorious>` |
| `usePlugin(plugin, opts?)` | Add a [plugin](../plugins.md), and get its instance |
| `useBodyActions(id)` | Add, update and delete the bodies of an annotation, as the current user |
| `useAnnotationClientBounds(id)` | The bounding box of an annotation in the browser window, to build [custom popups](#custom-popups). From `@annotorious/react/image` or `@annotorious/react/openseadragon` |
