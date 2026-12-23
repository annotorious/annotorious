# Migrating `@annotorious/react` from version 3 to 4

This guide covers the breaking changes in the Annotorious 4 React bindings and how to update your code.

> [!CAUTION] 
> Annotorious 4 is work in progress. This guide describes the planned final release. Some functionality may not yet be available.

The React bindings share their data model and store with the vanilla packages. The changes described in the [main migration guide](./v3-to-v4.md) (timestamps, user model, store observation, drafts) apply to React as well.

## Overview

| Area | Change | Affects you if... |
| --- | --- | --- |
| [React version](#react-version) | React 18 or later required | you use React 16 or 17 |
| [Imports](#imports) | OpenSeadragon components move to `@annotorious/react/openseadragon` | you use OpenSeadragon |
| [Component structure](#component-structure) | `<OpenSeadragonAnnotator>` becomes `<OpenSeadragonAnnotationLayer>`, nested *inside* the viewer | you use OpenSeadragon |
| [Annotation layer props](#annotation-layer-props) | `hideAnnotations` becomes `visible`; some props apply on mount only | you pass these props |
| [Viewer](#viewer) | Changing `options` no longer re-creates the viewer | you change viewer options other than `tileSources` |
| [Refs](#refs-removed) | `ref` and `pluginRef` removed, use hooks instead | you use refs to access the annotator or viewer |
| [Hooks](#hooks) | `useAnnotationStore`, `useAnnotatorUser` removed; `useAnnotationSelectAction` replaced by `useAnnotationState` | you use these hooks |
| [New features](#new-in-v4) | Controlled mode, event props, adopting existing viewers, new hooks | - |

## Upgrading

```sh
npm install @annotorious/react@^4
npm install @annotorious/openseadragon@^4 openseadragon
```

`@annotorious/openseadragon` and `openseadragon` are now *optional peer dependencies* of `@annotorious/react`. Apps that don't use OpenSeadragon don't need to install them, so you have to install them explicitly if you do.

## Breaking changes

### React version

v3 supported React 16.8 and later. v4 requires **React 18 or 19**, as the bindings are built on `useSyncExternalStore`.

**How to migrate:** If you use React 16 or 17, upgrade React first.

### Imports

#### OpenSeadragon components move to a subpath

`@annotorious/react` now contains only what works with *any* annotator: the `<Annotorious>` root, hooks and plugins. Everything specific to OpenSeadragon moves to the `@annotorious/react/openseadragon` subpath. Apps that don't use OpenSeadragon don't load any of it.

```diff
- import { Annotorious, OpenSeadragonAnnotator, OpenSeadragonViewer, useAnnotations, useViewer } from '@annotorious/react';
+ import { Annotorious, useAnnotations } from '@annotorious/react';
+ import { OpenSeadragonAnnotationLayer, OpenSeadragonViewer, useViewer } from '@annotorious/react/openseadragon';
```

| v3 (`@annotorious/react`) | v4 |
| --- | --- |
| `<OpenSeadragonAnnotator>` | `<OpenSeadragonAnnotationLayer>` from `@annotorious/react/openseadragon` (see [Component structure](#component-structure)) |
| `<OpenSeadragonViewer>` | `<OpenSeadragonViewer>` from `@annotorious/react/openseadragon` |
| `useViewer` | `useViewer` from `@annotorious/react/openseadragon` |
| `AnnotoriousOpenSeadragonAnnotator` (type) | `OpenSeadragonAnnotator` from `@annotorious/react/openseadragon` |

### Component structure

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

| v3 `<OpenSeadragonAnnotator>` | v4 `<OpenSeadragonAnnotationLayer>` | Notes |
| --- | --- | --- |
| `adapter` | `adapter` | Applies on mount only |
| `autoSave` | – | Removed, see the [main guide](./v3-to-v4.md#autosave-removed) |
| `disableUndoRedoKeys` | `undoRedoKeys` | Meaning **inverted**, see the [main guide](./v3-to-v4.md#disableundoredokeys-replaced-by-undoredokeys). Applies on mount only |
| `drawingEnabled` | `drawingEnabled` | |
| `drawingMode` | `drawingMode` | |
| `filter` | `filter` | |
| `hideAnnotations` | `visible` | Meaning **inverted**. Defaults to `true` |
| `initialHistory` | `initialHistory` | Applies on mount only |
| `modalSelect` | `modalSelect` |  |
| `multiSelect` | `multiSelect` |  |
| `polygonSimplificationTolerance` | – | Removed, see the [main guide](./v3-to-v4.md#polygonsimplificationtolerance-removed-openseadragon) |
| `style` | `style` | |
| `theme` | – | Removed, see the [main guide](./v3-to-v4.md#theme-removed) |
| `tool` | `tool` | |
| `user` | `user` | |
| `userSelectAction` | `userSelectAction` | |
| `onInitError` | `onInitError` | |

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

`options` are applied when the viewer mounts. As in v3, changes to `tileSources` are applied to the existing viewer, without re-creating it. Changes to any other option are handled differently:

- **v3** destroyed and re-created the viewer, with a console warning about race conditions.
- **v4** ignores them, and logs a warning in development.

**How to migrate:** If you relied on re-creating the viewer through changed options, change the viewer's React `key` instead:

```tsx
<OpenSeadragonViewer key={viewerConfigId} options={options}>
```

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
| `useViewportState(debounce?)` | – | `useViewportState(debounce?)` |

<!-- TODO: useViewportState will be replaced by useViewportAnnotations, once annotators expose viewport state -->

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

### Plugins

`<AnnotoriousPlugin>` works as before, with three changes:

1. **Plugins must return an `unmount` handle.** In v3, plugins could return nothing. In v4, a plugin is an `AnnotatorPlugin`: a function `(anno, opts) => { unmount(): void }`. This guarantees that React can always detach plugins cleanly.
2. **`pluginRef` removed.** Use `onLoad`, or the new `usePlugin` hook, to access the plugin instance.
3. **`opts` are type-checked against the plugin**, and are required if the plugin requires them. Inline `opts` objects no longer re-mount the plugin on every render: options are compared by value.

**Before (v3)**

```tsx
const pluginRef = useRef();

<AnnotoriousPlugin plugin={mountMyPlugin} opts={{ color: 'red' }} pluginRef={pluginRef} />
```

**After (v4)**

```tsx
// Declarative, with access to the instance
<AnnotoriousPlugin plugin={mountMyPlugin} opts={{ color: 'red' }} onLoad={instance => …} />

// Or as a hook, inside <Annotorious>
const instance = usePlugin(mountMyPlugin, { color: 'red' });
```

**How to migrate:** Replace `pluginRef` with `onLoad` or `usePlugin`. If you wrote your own plugin, make sure it returns an object with an `unmount` method. Pass the plugin function itself, defined at module level: a new function on every render re-mounts the plugin.

### Popups and tooltips

`OpenSeadragonAnnotationPopup`, `OpenSeadragonHoverTooltip` and `PopupProps` are not yet available in v4.

The planned replacement is a hook that provides the position of the current selection on screen, so you can render it with any popover component (e.g. Radix, Floating UI or your design system), plus a ready-made `<OpenSeadragonPopup>` built on top of it. `@floating-ui/react` is no longer a dependency of `@annotorious/react`.

<!-- TODO: document the position hook and <OpenSeadragonPopup> once available -->

### Plain images

`<ImageAnnotator>` and `ImageAnnotationPopup` are not yet available. React bindings for `@annotorious/image` are planned under the `@annotorious/react/image` subpath.

### Multiple annotators (manifold)

The manifold, which manages several annotators through a joint interface (cross-annotator selection, finding annotations across annotators), moves from `@annotorious/react-manifold` to the new `@annotorious/manifold` package. The vanilla manifold is in `@annotorious/manifold`, its React bindings in `@annotorious/manifold/react`. The manifold no longer depends on OpenSeadragon.

<!-- TODO: document the manifold migration once @annotorious/manifold is available -->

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

`onAnnotationsChange` is called after every completed change (create, update, delete, undo/redo), not while the user is still drawing. Changes the parent doesn't apply are reverted, which makes validation easy.

To only load initial annotations, and let the annotator manage them from there, use `defaultAnnotations` instead.

Controlled mode is the simplest option for small to medium annotation sets. It's not suited for very large sets (because every change copies the full list) or for realtime collaboration (because the parent's state overwrites remote changes). For these cases, use the uncontrolled mode with the store, through the hooks.

### Lifecycle events as props

Lifecycle events are available as callback props on the annotation layer: `onClickAnnotation`, `onCreateAnnotation`, `onDeleteAnnotation`, `onMouseEnterAnnotation`, `onMouseLeaveAnnotation`, `onSelectionChange` and `onUpdateAnnotation`. Inline callbacks are fine.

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

### New hooks

| Hook | Purpose |
| --- | --- |
| `useAnnotationState(id)` | The state of a single annotation: selected, hovered, custom state, and the evaluated select action |
| `useStoreObserver(onChange, options?)` | Observe store changes without re-rendering. For large annotation sets and realtime use cases |
| `useLifecycleEvent(event, callback)` | Subscribe to a lifecycle event, anywhere inside `<Annotorious>` |
| `usePlugin(plugin, opts?)` | Mount a plugin, and get its instance |

## Need help?

If you run into a problem that isn't covered here, please [open an issue](../../../../issues) or start a [discussion](../../../../discussions).
