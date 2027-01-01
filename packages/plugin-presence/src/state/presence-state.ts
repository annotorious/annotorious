import { dequal } from 'dequal/lite';
import { Origin } from '@annotorious/core';
import type {
  AnyAnnotator,
  MountedPlugin,
  RuntimeAnnotation,
  RuntimeDraftAnnotation,
  StoreChangeEvent,
  User
} from '@annotorious/core';
import { createColorPicker, getDefaultLabel, getTextColor, type Appearance } from './appearance';
import { parseUpdate, type PresenceProvider, type PresenceUpdate } from './presence-provider';

/** Another user that is currently connected **/
export interface Peer extends PresenceUpdate {

  /** Identifies the connection. The same user may be connected more than once, e.g. in two tabs. **/
  peerId: string;

  appearance: Appearance;

}

export interface PresenceStateOptions {

  provider: PresenceProvider;

  /** Overrides the default label and color of a user. Anything you leave out keeps its default. **/
  appearance?: ((user: User) => Partial<Appearance>) | undefined;

}

export interface MountedPresenceState extends MountedPlugin {

  /** All other connected users, e.g. for a list of avatars **/
  getPeers(): Peer[];

  /** Shares the current user again. Call this after `anno.setUser()`. **/
  refresh(): void;

  /** Reports all other connected users right away, then whenever something changes **/
  subscribe(onChange: (peers: Peer[]) => void): () => void;

}

/**
 * Shares the user's selection and drafts with other peers, and keeps track of theirs. Doesn't 
 * render anything, and works with every annotator.
 */
export const mountPresenceState = (
  anno: AnyAnnotator,
  { appearance, provider }: PresenceStateOptions
): MountedPresenceState => {
  const colors = createColorPicker();

  const listeners = new Set<(peers: Peer[]) => void>();

  let peers: Peer[] = [];

  let destroyed = false;

  /** Inbound **/

  const getAppearance = (user: User): Appearance => {
    const custom = appearance?.(user) ?? {};
    const color = custom.color ?? colors.pick(user.id);

    return {
      label: custom.label ?? getDefaultLabel(user),
      color,
      textColor: custom.textColor ?? getTextColor(color)
    };
  }

  const unsubscribeProvider = provider.subscribe(incoming => {
    const updates = incoming.flatMap(({ peerId, state }) => {
      const update = parseUpdate(state);
      return update ? [{ peerId, ...update }] : [];
    });

    colors.retain(new Set(updates.map(({ user }) => user.id)));

    peers = updates.map(update => ({ ...update, appearance: getAppearance(update.user) }));

    // Callbacks may add or remove listeners: iterate over a copy
    [...listeners].forEach(listener => listener(peers));
  });

  /** Outbound **/

  // Other peers' drafts may be in the store, too: only keep track of those started here
  const ownDrafts = new Set<string>();

  let published: PresenceUpdate | undefined;

  let isScheduled = false;

  const publish = () => {
    isScheduled = false;
    if (destroyed) return;

    const update: PresenceUpdate = {
      user: anno.getUser(),
      selected: anno.state.selection.selected.map(({ id }) => id),
      drafts: [...ownDrafts]
    };

    if (dequal(update, published)) return;

    published = update;
    provider.publish(update);
  }

  // Finishing a drawing changes the drafts first, then the selection. Waiting until both are 
  // done avoids sending the state in between.
  const schedulePublish = () => {
    if (isScheduled) return;
    isScheduled = true;
    queueMicrotask(publish);
  }

  const onChangeDrafts = ({ changes, origin }: StoreChangeEvent<RuntimeAnnotation, RuntimeDraftAnnotation>) => {
    const { canceled, promoted, started } = changes.drafts;

    if (origin === Origin.LOCAL)
      started.forEach(({ draftId }) => ownDrafts.add(draftId));

    [...canceled, ...promoted.map(({ draft }) => draft)].forEach(({ draftId }) => ownDrafts.delete(draftId));

    schedulePublish();
  }

  anno.store.observe(onChangeDrafts, { scope: 'drafts' });

  const unsubscribeSelection = anno.state.selection.listen(schedulePublish);

  publish();

  /** API **/

  const subscribe = (onChange: (peers: Peer[]) => void) => {
    listeners.add(onChange);
    onChange(peers);
    return () => { listeners.delete(onChange); };
  }

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;

    unsubscribeSelection();
    unsubscribeProvider();
    anno.store.unobserve(onChangeDrafts);
    listeners.clear();

    provider.publish(undefined);
  }

  return { destroy, getPeers: () => peers, refresh: publish, subscribe };
}
