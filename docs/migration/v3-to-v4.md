# Migrating from version 3 to 4

This guide covers the breaking changes in Annotorious 4 and how to update your code.

> [!CAUTION] 
> Annotorious 4 is work in progress. This guide describes the planned final release. Some functionality may not yet be available.

## Overview

Most applications only need to touch a few places. At a glance:

| Area | Change | Affects you if... |
| --- | --- | --- |
| [Packages](#package-changes) | `@annotorious/annotorious` becomes `@annotorious/image` | you import from `@annotorious/annotorious` |
| [Init options](#init-options) | `disableUndoRedoKeys` replaced by `undoRedoKeys`; `theme`, `autoSave` and `polygonSimplificationTolerance` removed | you pass any of these options |
| [Timestamps](#timestamps) | `updated`/`updatedBy` renamed to `modified`/`modifiedBy` | you read, write or persist these fields |
| [Timestamps](#timestamps) | `created`/`modified` are ISO 8601 strings, not `Date` objects | you read, write or persist these fields |
| [User model](#user-model) | `isGuest` removed, optional `type` added | you use `User.isGuest` |
| [TypeScript types](#typescript-types) | `Annotation` type is now enforced on all relevant API methods | you use TypeScript and customize your annotation data |
| [Store observation](#store-observation-and-drafts) | Change events include `drafts`; new `scope` option; `state` removed | you observe the internal store |
| [Store methods](#store-methods) | `all()`, `syncAnnotations()` and the `bulk…` methods renamed; `annotation` field on bodies and targets renamed to `annotationId`; annotation IDs can no longer be changed | you use the internal store directly |
| [Updating targets](#updating-targets) | `store.updateTarget()` replaces the target instead of merging | you call this method, or its bulk version, with incomplete targets |
| [Click events](#click-events) | `clickAnnotation` fires when the pointer is released, not when it is pressed | you listen to `clickAnnotation` |
| [Plugins](#plugins) | Plugins are added with `anno.addPlugin()`; v3 plugins need an update | you use or develop plugins |
| [Presence](#presence) | `setPresenceProvider()` replaced by a plugin | you show other users' selections in a multiplayer app |
| [Custom tools and editors](#custom-tools-and-editors) | Registered per annotator, not for the whole page; written in Solid instead of Svelte | you register your own drawing tools or shape editors |
| [Promoting drafts](#promoting-drafts) | New, opt-in: control when drafts become annotations | nothing to do. Only relevant if you want to manage the draft lifecycle yourself |

## Upgrading

Most applications use Annotorious through one of its **root-level packages**. Find the one you use today, then follow the matching steps below.

| If you annotate... | v3 package | v4 package | Status |
| --- | --- | --- | --- |
| Plain images | `@annotorious/annotorious` | `@annotorious/image` | Work in progress |
| Zoomable images with OpenSeadragon | `@annotorious/openseadragon` | `@annotorious/openseadragon` | Preview available |
| Either of the above, in a React app | `@annotorious/react` | `@annotorious/react` | Work in progress |

> [!NOTE]
> Packages marked as "work in progress" are still in development, and may not be published yet. Details in their sections below may change before the official v4 release.

### Image annotation: `@annotorious/image`

`@annotorious/annotorious` is being renamed to `@annotorious/image`, to make clear that it is the package for annotating plain images, alongside `@annotorious/openseadragon`.

```sh
npm uninstall @annotorious/annotorious
npm install @annotorious/image
```

Then update your imports:

```diff
- import { createImageAnnotator } from '@annotorious/annotorious';
+ import { createImageAnnotator } from '@annotorious/image';
```

If you import the stylesheet, update that path as well:

```diff
- import '@annotorious/annotorious/annotorious.css';
+ import '@annotorious/image/style.css';
```

### OpenSeadragon annotation: `@annotorious/openseadragon`

The package name is unchanged. Update to the latest v4 release:

```sh
npm install @annotorious/openseadragon@^4
npm install openseadragon
```

<!-- TODO: while v4 is only a preview, `@^4` will not resolve to a pre-release version. Use the pre-release tag (e.g. `@next`) here until the official release. -->

### React Bindings: `@annotorious/react`

The React bindings have their own migration guide: see [Migrating `@annotorious/react` from version 3 to 4](./v3-to-v4-react.md). The changes described in this guide apply to React apps as well.

## Breaking changes

### Package changes

| v3 | v4 |
| --- | --- |
| `@annotorious/annotorious` | `@annotorious/image` |
| `@annotorious/openseadragon` | `@annotorious/openseadragon` (unchanged) |
| `@annotorious/react` | `@annotorious/react` (unchanged) |

See [Upgrading](#upgrading) for installation and import changes. The remaining breaking changes in this guide apply to **all** root-level packages, as they share the same core data model and store.

### Init options

#### `disableUndoRedoKeys` replaced by `undoRedoKeys`

The `disableUndoRedoKeys` option has been replaced by `undoRedoKeys`. Note that the meaning is **inverted**: `undoRedoKeys` enables the undo/redo keyboard shortcuts and defaults to `true`.

**Before (v3)**

```ts
const anno = createImageAnnotator(image, {
  disableUndoRedoKeys: true
});
```

**After (v4)**

```ts
const anno = createImageAnnotator(image, {
  undoRedoKeys: false
});
```

**How to migrate:** If you never passed `disableUndoRedoKeys`, no change is needed. Otherwise, replace `disableUndoRedoKeys: true` with `undoRedoKeys: false` (and `disableUndoRedoKeys: false` with `undoRedoKeys: true`, or simply remove it).

#### `theme` removed

The `theme` option has been removed, as it was not used in practice.

**How to migrate:** Remove `theme` from your init options.

#### `autoSave` removed

In v3, `autoSave` made Annotorious report annotation updates while the user was still editing, instead of when they deselected the annotation. Lifecycle management has been redesigned in v4, and updates are now reported without waiting for the user to deselect, which makes the option obsolete.

**How to migrate:** Remove `autoSave` from your init options.

#### `polygonSimplificationTolerance` removed (OpenSeadragon)

The new rendering engine in `@annotorious/openseadragon` no longer simplifies polygons for display.

**How to migrate:** Remove `polygonSimplificationTolerance` from your init options.

### Annotation data model

#### Timestamps

Two changes affect the timestamp fields, to better align with the [W3C Web Annotation Data Model](https://www.w3.org/TR/annotation-model/) and to simplify API interactions and storage:

1. `updated` and `updatedBy` are now `modified` and `modifiedBy`.
2. `created` and `modified` are no longer `Date` objects. They are now [ISO 8601](https://en.wikipedia.org/wiki/ISO_8601) strings in UTC, e.g. `"2026-12-18T10:33:00.000Z"`.

**Before (v3)**

```ts
{
  id: '…',
  bodies: [{
    created: new Date('2026-12-18T10:33:00Z'),
    updated: new Date('2026-12-18T11:00:00Z'),
    updatedBy: { id: 'alice' }
  }]
}
```

**After (v4)**

```ts
{
  id: '…',
  bodies: [{
    created: '2026-12-18T10:33:00.000Z',
    modified: '2026-12-18T11:00:00.000Z',
    modifiedBy: { id: 'alice' }
  }]
}
```

**How to migrate:**

- Rename `updated` → `modified` and `updatedBy` → `modifiedBy` everywhere you read or write them.
- Where you previously called `Date` methods on `created`/`updated`, parse the string first: `new Date(annotation.created)`.
- **Persisted data:** if you have stored v3 annotations (in a database, files, or a backend API), they need to be migrated, or converted when loaded. Annotations loaded from v3-era storage will not have `modified`/`modifiedBy`, and may contain `Date` values or non-UTC strings.

A minimal conversion for a single body or annotation:

```ts
const toISO = (value?: Date | string) =>
  value ? new Date(value).toISOString() : undefined;

const migrate = ({ updated, updatedBy, created, ...rest }: any) => ({
  ...rest,
  created: toISO(created),
  modified: toISO(updated),
  modifiedBy: updatedBy
});
```

#### User model

`isGuest` has been removed from `User`, as it was not used in practice. `User` now has an optional `type` field instead, which applications can use according to their own conventions (for example `'guest'` or `'agent'`).

**Before (v3)**

```ts
const user = { id: 'anonymous', isGuest: true };
```

**After (v4)**

```ts
const user = { id: 'anonymous', type: 'guest' };
```

**How to migrate:** Replace `isGuest: true` with `type: 'guest'` (or whichever value suits your application) and update any code that checks `user.isGuest`. Annotorious itself does not interpret `type`.

#### TypeScript types

`Annotation` is now generic over the selector type and the user type:

```ts
Annotation<S, U extends User>
```

The type parameters default to `ImageAnnotation` and `User` respectively, so existing code continues to compile. This will only affect you if you maintained your own, customized, Annotation subtype model.

### Store observation and drafts

These changes are mostly additive, but they can affect code that observes the store or handles draft annotations.

#### `drafts` in change events

The `changes` object in store change events now includes an additional `drafts` field, so you can react to changes on draft annotations. Draft annotations are shapes that are currently being drawn by the user (e.g. while dragging a new rectangle or polygon), before they are completed.

#### New `scope` option for observers

Store observers accept a new `scope` option:

| Value | Receives changes for |
| --- | --- |
| `'all'` (default) | annotations and drafts |
| `'annotations'` | annotations only |
| `'drafts'` | drafts only |

```ts
store.observe(onChange, { scope: 'annotations' });
```

**How to migrate:** The default is `'all'`, so observers now also receive draft changes. If your observer should only react to completed annotations, set `scope: 'annotations'` explicitly.

#### `state` removed

The `state` field, which returned all annotations in the store at the time, was removed from the `StoreChangeEvent`.

**How to migrate:** if you need to access the current annotations at the time the event handler gets called, use `store.getAnnotations()` inside the handler.

### Store methods

#### Renamed methods

Several store methods have new names. Methods not listed here have kept theirs.

| v3 | v4 |
| --- | --- |
| `all()` | `getAnnotations()` |
| `syncAnnotations(annotations)` | `replaceAnnotations(annotations)` |
| `bulkAddAnnotations(annotations)` | `replaceAnnotations(annotations)` |
| `bulkAddAnnotations(annotations, false)` | `upsertAnnotations(annotations)` |
| `bulkUpsertAnnotations(annotations)` | `upsertAnnotations(annotations)` |
| `bulkUpdateAnnotations(annotations)` | `updateAnnotations(annotations)` |
| `bulkDeleteAnnotations(annotationsOrIds)` | `deleteAnnotations(ids)` |
| `bulkUpdateBodies(bodies)` | `updateBodies(bodies)` |
| `bulkDeleteBodies(bodies)` | `deleteBodies(bodies)` |
| `bulkUpdateTargets(targets)` | `updateTargets(targets)` |

**How to migrate:** Rename the method calls. In addition, some methods are stricter about their arguments than before:

- `deleteAnnotation()` and `deleteAnnotations()` only accept annotation IDs, no longer annotation objects.
- `updateAnnotation()` no longer accepts the old ID as a separate first argument. See [below](#annotation-ids-can-no-longer-be-changed).

#### Annotation IDs can no longer be changed

In v3, `store.updateAnnotation(oldId, annotation)` could change the ID of an existing annotation, for example to replace a temporary ID with one assigned by your server. In v4, the ID of an annotation is permanent.

**Before (v3)**

```ts
// Replace the temporary ID after saving
const { id } = await saveToServer(annotation);
store.updateAnnotation(annotation.id, { ...annotation, id });
```

**After (v4)**

```ts
// With `draftPromotion: 'controlled'`: assign the ID when the annotation is created
const { id } = await saveToServer(draft);
store.promoteDraft(draft.draftId, { id });
```

**How to migrate:** Use [controlled promotion](#promoting-drafts), so that annotations have their final ID from the start. See [Putting it together](#putting-it-together) for a complete example.

#### `annotation` field renamed to `annotationId`

In the store, bodies and targets refer to the annotation they belong to. This field is now called `annotationId`.

**Before (v3)**

```ts
store.addBody({ id: bodyId, annotation: annotation.id, value: 'My comment' });
```

**After (v4)**

```ts
store.addBody({ id: bodyId, annotationId: annotation.id, value: 'My comment' });
```

**How to migrate:** Rename the field wherever you pass bodies or targets to store methods, or read it from them. When you add a complete annotation, Annotorious sets the field for you.

### Updating targets

`store.updateTarget()` and `store.updateTargets()` (`bulkUpdateTargets()` in v3) now **replace** the annotation's target. In v3, they merged the new target into the existing one, which made it impossible to remove a field. The new behavior is consistent with the other update methods, such as `updateAnnotation()` and `updateBody()`.

**Before (v3)**

```ts
// Other target fields, such as `creator` and `created`, were kept
store.updateTarget({ annotation: annotation.id, selector });
```

**After (v4)**

```ts
store.updateTarget({ ...annotation.target, selector });
```

**How to migrate:** If you already pass complete targets, no change is needed. Otherwise, spread the existing target first, as shown above. Any fields you leave out will be removed from the annotation.

### Click events

In v3, `@annotorious/openseadragon` fired `clickAnnotation` as soon as the pointer was pressed on an annotation. In v4, the event fires when the pointer is released, and only for actual clicks:

- Dragging, such as panning the viewer or moving a shape, no longer fires the event.
- Clicks that belong to a drawing tool don't fire the event, for example when the user adds a polygon vertex on top of an annotation. In drawing mode `'click'`, all clicks belong to the tool.
- The original event passed to your callback is a `pointerup` event.

As in v3, the event also fires for annotations the user can't select (`UserSelectAction.NONE`).

`@annotorious/image` now supports `clickAnnotation`, too. In v3, the image annotator never fired it.

**How to migrate:** In most cases, no change is needed. If you relied on the event firing on press, listen to `pointerdown` on `anno.element` instead.

### Plugins

In v3, each plugin had its own mount function that took the annotator. In v4, the annotator has an `addPlugin` method. It returns the plugin's instance, and destroys the plugin when the annotator is destroyed.

```diff
- const plugin = mountPlugin(anno, { /* options */ });
+ const plugin = anno.addPlugin(MyPlugin, { /* options */ });
```

**How to migrate:** Update to a version of the plugin that supports v4, and add it with `addPlugin`.

If you develop plugins: a v4 plugin must return an object with a `destroy()` method. v3 plugins that returned nothing, or an `unmount()` method, are rejected. See [Writing plugins](../plugins.md#writing-plugins).

### Presence

In v3, showing other users' selections was built into the OpenSeadragon annotator. You managed the state yourself with `createPresenceState()`. In v4, this is a separate plugin, [`@annotorious/plugin-presence`](../../packages/plugin-presence). It works with plain images, too, supports all shape types, and also shows who is drawing.

`setPresenceProvider()`, `createPresenceState()`, `createDefaultAppearanceProvider()`, `defaultColorProvider()` and `PRESENCE_KEY` have been removed.

```diff
- const presence = createPresenceState(appearanceProvider);
- anno.setPresenceProvider(presence);
- // ...then call presence.syncUsers(), updateSelection() and notifyActivity()
+ const presence = anno.addPlugin(PresencePlugin, { provider, appearance });
```

| v3 | v4 |
| --- | --- |
| `syncUsers()`, `updateSelection()`, `notifyActivity()` | `provider.subscribe(onChange)`: report the complete state of all other peers |
| Sending the local selection yourself | `provider.publish(update)`: called by the plugin |
| `AppearanceProvider` | `appearance` option: a function that returns the label and color for a user |
| `getPresentUsers()`, `on('presence', …)` | `presence.getPeers()`, `presence.subscribe(…)` |
| `on('selectionChange', …)` | `presence.subscribe(…)`, and compare `selected` |
| `presenceKey` | `peerId`, assigned by your provider |
| `appearance.avatar` | Not used by the plugin. Each peer has its `user`: get the avatar from there |

**How to migrate:** Implement a `PresenceProvider` for your backend. See [Custom providers](../../packages/plugin-presence#custom-providers). If you use `@annotorious/plugin-broadcast-sync`, pass `sync.presence` as the provider. Code that sent the local user's selection to your backend can be removed.

### Custom tools and editors

Existing calls to `registerDrawingTool` and `registerShapeEditor` have the same arguments as before, but:

- They only affect the annotator you call them on. In v3, a tool or editor was available to all annotators on the page.
- They return a function that removes the tool or editor again.
- Components are written in [Solid](https://www.solidjs.com), no longer in Svelte.

`registerShapeEditor` now also accepts a function instead of a shape type, so that you can have more than one editor per type:

```ts
anno.registerShapeEditor('POLYLINE', PathEditor);

anno.registerShapeEditor(
  ({ target: { selector } }) =>
    selector.type === 'POLYLINE' &&
    selector.editAs === 'line' &&
    selector.geometry.points.length === 2,
  LineEditor
);
```

The optional `editAs` field is new, too. Drawing tools can set it on a shape to state how it should be edited. The latest match wins, so register general editors before specific ones. An annotation keeps its editor while it is selected, even if an edit changes the result of the function.

**How to migrate:** If you have more than one annotator on a page, register your tools and editors on each of them. Port Svelte components to Solid. See [Drawing tools and shape editors](../plugins.md#drawing-tools-and-shape-editors).

## Promoting drafts

> [!NOTE]
> **No action required.** v4 behaves like v3 by default: as soon as the user finishes drawing a shape (e.g. releases the mouse after dragging a rectangle), the draft is turned into an annotation automatically. This section only applies if you want to control that step yourself.

Annotorious v3 did not track user drawing in the application state: an annotation was simply created once the user finished drawing. Annotorious v4 now tracks drawing through **draft annotations**. Changes to drafts can be observed separately from changes to annotations, which allows, for example, real-time collaboration features that synchronize already at the drawing stage.

Turning a draft into a completed annotation is called **promotion**. By default, promotion happens automatically, so v4 behaves identically to v3. In addition, however, v4 offers an opt-in mechanism for applications that want to control promotion themselves, for example to ask the user for confirmation in a custom UI, reject annotations that don't meet custom criteria, collect additional input first, or wait for a server-assigned ID. This also lets you supply your own annotation IDs instead of the auto-generated UUIDs.

### Enabling controlled promotion

Set `draftPromotion` to `'controlled'` when initializing the annotator:

```ts
const anno = createImageAnnotator(image, {
  draftPromotion: 'controlled'
});
```

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `draftPromotion` | `'auto'` \| `'controlled'` | `'auto'` | When `'auto'`, completed drafts are promoted to annotations automatically. When `'controlled'`, drafts stay drafts until your code promotes them with `store.promoteDraft()`. |

A draft that is never promoted is discarded on the next draw.

### Knowing when a draft is ready

A draft is ready to be promoted once the user has finished drawing it. The store reports this through a `completed` list in the `drafts` field of the change event, next to the existing `started`, `updated`, `canceled` and `promoted` lists:

```ts
store.observe(({ changes }) => {
  const { completed } = changes.drafts;
  // Drafts the user has finished drawing. Promote or reject them now.
}, { scope: 'drafts' });
```

### `store.promoteDraft()`

```ts
promoteDraft(
  draftId: string,
  annotation?: Partial<T>
)
```

`T` is the annotation type (`ImageAnnotation` by default; see [TypeScript types](#typescript-types)). There are two ways to call it:

**Promote the draft as is.** An annotation is created from the draft, with a newly generated UUID.

```ts
store.promoteDraft(draftId);
```

**Promote with overrides.** Pass a partial annotation as the second argument. Its fields are merged onto the draft, so you only need to specify what you want to change, such as a custom `id` (for example one assigned by your server), a `bodies` payload, or custom properties. If you leave out `id`, a new UUID is generated.

```ts
store.promoteDraft(draftId, {
  id: serverAssignedId,
  bodies: [{ /* your body payload */ }]
});
```

### Rejecting a draft

To reject a draft, don't promote it. Cancel it instead. This is reported as a `canceled` change in the `drafts` field, the same as when a user cancels drawing (for example by pressing Escape), or when your application deletes a draft programmatically.

### Putting it together

A typical controlled workflow: wait for a completed draft, check it, save it to your backend, and promote it with the server-assigned ID.

```ts
store.observe(async ({ changes }) => {
  for (const draft of changes.drafts.completed) {
    if (!isValid(draft)) {
      // Reject: cancel the draft instead of promoting it
      store.cancelDraft(draft.draftId);
      continue;
    }

    const { id } = await saveToServer(draft);
    store.promoteDraft(draft.draftId, { id });
  }
}, { scope: 'drafts' });
```

### Observing promotions

The draft changes object includes a `promoted` field that links promoted drafts to the ID of the created annotation:

```ts
store.observe(({ changes }) => {
  for (const promotion of changes.drafts.promoted) {
    const { draft, annotationId } = promotion;
    // The draft was promoted and the annotation was created in its place
  }
});
```

Use this to distinguish a promotion from an unrelated delete and create that happen to share the same event.

## Need help?

If you run into a problem that isn't covered here, please [open an issue](../../../../issues) or start a [discussion](../../../../discussions).