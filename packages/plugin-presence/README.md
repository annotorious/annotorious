# @annotorious/plugin-presence

Shows what other users are doing in real time: which annotations they have selected, and which shapes they are drawing. Each annotation that somebody else is working on gets an outline in the user's color, and a flag with their name.

Works with `@annotorious/image` and `@annotorious/openseadragon`, and with every shape type.

## Usage

The plugin needs a connection to the other users. [`@annotorious/plugin-broadcast-sync`](../plugin-broadcast-sync) has one built in:

```ts
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { BroadcastSync } from '@annotorious/plugin-broadcast-sync';
import { PresencePlugin } from '@annotorious/plugin-presence';

import '@annotorious/plugin-presence/style.css';

const anno = createOpenSeadragonAnnotator(viewer);
anno.setUser({ id: 'anna', name: 'Anna' });

const sync = anno.addPlugin(BroadcastSync, { channel: 'my-document-id' });

const presence = anno.addPlugin(PresencePlugin, { provider: sync.presence });
```

The same works with your own transport: `mountSync` returns a `presence` property, too. To use the presence feature of another backend, see [Custom providers](#custom-providers).

### Options

| Option       | Default      | Description |
|--------------|--------------|-------------|
| `provider`   | **required** | The connection to the other users |
| `appearance` | –            | `(user) => ({ label, color, textColor })`. Overrides how a user is displayed. Anything you leave out keeps its default. |

By default, the label is the user's `name`, or "Guest" if there is none. Colors are derived from the user ID: a user normally has the same color on every screen, and after reconnecting. The label text is black or white, whichever is easier to read. If you use a color that isn't in hex format, set `textColor` as well.

```ts
anno.addPlugin(PresencePlugin, {
  provider: sync.presence,
  appearance: user => user.type === 'agent' ? { label: `${user.name} (AI)`, color: '#333333' } : {}
});
```

### API

- `getPeers()` returns all other connected users, whether or not they have selected something.
- `subscribe(onChange)` reports them right away, then on every change. Returns a function that unsubscribes. Use this to build a list of avatars.
- `refresh()` shares the current user again. Call this after `anno.setUser()`.
- `destroy()` removes the plugin. Happens automatically when the annotator is destroyed.

Each peer has a `peerId`, `user`, `appearance`, and the IDs of its `selected` annotations and `drafts`. The `peerId` identifies the connection: someone who has the document open in two tabs is listed twice, with the same `user.id`.

### React

Options apply when the plugin is mounted. Render the presence plugin once the connection exists:

```tsx
const Multiplayer = () => {
  const sync = usePlugin(BroadcastSync, { channel: 'my-document-id' });

  return sync && (
    <AnnotoriousPlugin plugin={PresencePlugin} opts={{ provider: sync.presence }} />
  );
}
```

### Styling

Flags are HTML elements, and can be styled with CSS:

| Selector | Element |
|----------|---------|
| `.a9s-presence-marker` | Everything that belongs to one annotation. Has the class `draft` while the shape is being drawn. |
| `.a9s-presence-outline`, `.a9s-presence-outline-bg` | The colored outline, and the light border around it |
| `.a9s-presence-flag` | The flag. Has the class `attached` if it sits directly on a flat edge. |
| `.a9s-presence-name`, `.a9s-presence-more` | The names in the flag, and the "+N" after them |
| `.a9s-presence-stem` | The line between the flag and a pointed shape |

The color of the first user is available as `--a9s-presence-color`.

## Custom providers

A provider shares one object per user with everybody else:

```ts
import type { PresenceProvider } from '@annotorious/plugin-presence';

const provider: PresenceProvider = {
  publish: update => {
    // Share `update` with the other users, replacing the previous one.
    // `undefined` means that this user no longer takes part.
  },
  subscribe: onChange => {
    // Call `onChange` right away, and on every change, with the latest update
    // of every other peer: [{ peerId, state: update }, ...]
    return () => { /* Unsubscribe */ };
  }
};
```

- An update is always the complete state, never just a change. This fits the presence features of common backends, e.g. Supabase Realtime, Liveblocks or Yjs awareness.
- Don't include the local user's own connection in the list, and remove peers that have disconnected.
- The plugin validates what it receives, and ignores peers with an invalid state.

The plugin only shares IDs. Syncing the annotations and drafts themselves is up to your backend: the plugin shows nothing for an ID that isn't in the store.

## Without the built-in flags

`@annotorious/plugin-presence/state` has the same API and options, but renders nothing and doesn't depend on Solid. Use it to build your own display. It works with every annotator, not just those for images.

```ts
import { mountPresenceState } from '@annotorious/plugin-presence/state';

const presence = anno.addPlugin(mountPresenceState, { provider: sync.presence });
```

## How it works

- **Flags sit on the topmost part of the shape**, as seen on screen: at the left end of a flat edge, or centered above a corner, curve, line end or point. They stay upright and keep their size when the image is zoomed, rotated or flipped.
- **Flags stay in view.** If the top of the shape is outside of the view, the flag moves to the border. It is hidden while the whole shape is out of view.
- **One flag per annotation.** It shows up to two names, then a number. Somebody who has selected the annotation in two tabs is listed once.
- **If you have selected the annotation, too**, you only see the flag, not the outline. It keeps clear of the editor's handles.
- **Hidden annotations have no flag.** The plugin respects `setFilter()` and `setVisible()`.
- **Flags never block the pointer**, and are hidden from screen readers. Use `subscribe()` if you want to announce other users.

## Limitations

- **Presence is not a lock.** Two users can edit the same annotation at the same time.
- **Flags may overlap** if annotations are close to each other, and may cover a smaller polygon of a multipolygon.
- **Flags may jump** from one peak of an irregular shape to another while the image rotates.

## Playground

Run `npm start` in this folder, and open the page in two tabs. "Simulate others" adds more users.
