import { dequal } from 'dequal/lite';
import { Origin } from '@annotorious/core';
import type {
  AnnotationStore,
  RuntimeAnnotation,
  RuntimeDraftAnnotation,
  StoreChangeEvent
} from '@annotorious/core';
import { PROTOCOL_VERSION, type SyncChanges, type SyncMessage, type SyncMessageBody } from './protocol';
import { createPresenceRegistry, type PresenceChannel } from './presence';
import type { SyncTransport } from './transport';

export interface SyncOptions {

  /** This peer's ID. Defaults to a random UUID. Must be unique among connected peers **/
  peerId?: string;

  /** Milliseconds between heartbeats. Default: 5000. Set to 0 to disable heartbeats and peer timeouts **/
  heartbeatInterval?: number;

  /** Milliseconds of silence after which a peer counts as gone and its drafts are removed. Default: 3 × heartbeatInterval **/
  peerTimeout?: number;

}

export interface MountedSync {

  readonly peerId: string;

  /** Shares state with other peers, e.g. which annotations the user has selected **/
  readonly presence: PresenceChannel;

  /** Stops syncing, notifies other peers, and removes other peers' drafts and presence **/
  destroy(): void;

}

export const DEFAULT_HEARTBEAT_INTERVAL = 5000;

/** Anything that exposes an annotation store, e.g. any Annotorious annotator **/
export interface Syncable<T extends RuntimeAnnotation, D extends RuntimeDraftAnnotation> {

  store: AnnotationStore<T, D>;

}

/**
 * Syncs annotations and in-progress drafts with all other peers on the
 * given transport.
 *
 * - Local changes (Origin.LOCAL) are broadcast; remote changes are applied
 *   with Origin.REMOTE, so they never echo back out, and never enter the
 *   local undo history.
 * - Remote drafts are mirrored into the local store under their original
 *   draftId. The peer that started a draft owns it; mirrors are removed
 *   when the owner says goodbye or stops sending heartbeats.
 * - Presence state is passed on as is. Like drafts, it goes away with its peer.
 * - Concurrent edits to the same annotation resolve last-writer-wins.
 */
export const mountSync = <
  T extends RuntimeAnnotation,
  D extends RuntimeDraftAnnotation = RuntimeDraftAnnotation
>(
  anno: Syncable<T, D>,
  transport: SyncTransport<SyncMessage<T, D>>,
  opts: SyncOptions = {}
): MountedSync => {
  const { store } = anno;

  const peerId = opts.peerId ?? crypto.randomUUID();

  const heartbeatInterval = opts.heartbeatInterval ?? DEFAULT_HEARTBEAT_INTERVAL;

  const peerTimeout = opts.peerTimeout ?? 3 * heartbeatInterval;

  // Owners of remote drafts mirrored in the local store (draftId -> peerId).
  // Drafts not listed here are this peer's own.
  const remoteDraftOwners = new Map<string, string>();

  // Last time a message was received from each peer (peerId -> timestamp)
  const lastSeen = new Map<string, number>();

  let destroyed = false;

  type DraftInput = Parameters<typeof store.startDraft>[0];

  const send = (body: SyncMessageBody<T, D>) =>
    transport.send({ ...body, v: PROTOCOL_VERSION, peerId });

  const presence = createPresenceRegistry(() => {
    if (!destroyed)
      send({ type: 'presence', ...presence.getOwn() });
  });

  const isOwnDraft = (draftId: string) => !remoteDraftOwners.has(draftId);

  const getOwnDrafts = () => store.getDrafts().filter(d => isOwnDraft(d.draftId));

  /** Outbound **/

  const onLocalChange = (event: StoreChangeEvent<T, D>) => {
    const { created, updated, deleted, drafts } = event.changes;

    // Promotion creates an annotation as well. Send it once, as part of
    // the promotion, so the receiver can swap draft for annotation.
    const promotedIds = new Set(drafts.promoted.map(p => p.annotationId));

    const promoted = drafts.promoted.map(({ draft, annotationId }) => {
      remoteDraftOwners.delete(draft.draftId);
      const annotation = created.find(a => a.id === annotationId) ?? store.getAnnotation(annotationId);
      return annotation ? { draftId: draft.draftId, annotation } : undefined;
    }).filter(p => p !== undefined);

    // Canceling other peers' drafts locally (e.g. via store.clear()) is local
    // housekeeping, and must not abort their drawing. Only own drafts count.
    const canceled = drafts.canceled.map(d => d.draftId).filter(isOwnDraft);
    drafts.canceled.forEach(d => remoteDraftOwners.delete(d.draftId));

    const changes: SyncChanges<T, D> = {
      annotations: {
        upserted: [
          ...created.filter(a => !promotedIds.has(a.id)),
          ...updated.map(u => u.newValue)
        ],
        deleted: deleted.map(a => a.id)
      },
      drafts: {
        upserted: [
          ...drafts.started,
          ...drafts.updated.map(u => u.newValue)
        ],
        completed: drafts.completed.map(d => d.draftId),
        canceled,
        promoted
      }
    };

    const isEmpty =
      Object.values(changes.annotations).every(arr => arr.length === 0) &&
      Object.values(changes.drafts).every(arr => arr.length === 0);

    if (!isEmpty)
      send({ type: 'changes', changes });
  }

  /** Inbound **/

  const upsertAnnotations = (annotations: T[]) => {
    const changed = annotations.filter(a => {
      const existing = store.getAnnotation(a.id);
      return !existing || !dequal(existing, a);
    });

    if (changed.length > 0)
      store.upsertAnnotations(changed, Origin.REMOTE);
  }

  const upsertDraft = (owner: string, draft: D) => {
    const existing = store.getDraft(draft.draftId);

    if (!existing) {
      store.startDraft(draft as unknown as DraftInput, Origin.REMOTE);
      remoteDraftOwners.set(draft.draftId, owner);
    } else {
      if (!dequal(existing, draft))
        store.updateDraft(draft, Origin.REMOTE);

      // Another peer editing one of our own drafts doesn't change ownership
      if (remoteDraftOwners.has(draft.draftId))
        remoteDraftOwners.set(draft.draftId, owner);
    }
  }

  const removeDraft = (draftId: string) => {
    remoteDraftOwners.delete(draftId);
    if (store.getDraft(draftId))
      store.cancelDraft(draftId, Origin.REMOTE);
  }

  const getDraftsOwnedBy = (owner: string) =>
    [...remoteDraftOwners].filter(([_, p]) => p === owner).map(([draftId]) => draftId);

  const applyChanges = (sender: string, changes: SyncChanges<T, D>) => {
    const { annotations, drafts } = changes;

    drafts.promoted.forEach(({ draftId, annotation }) => {
      const hasDraft = Boolean(store.getDraft(draftId));
      const hasAnnotation = Boolean(store.getAnnotation(annotation.id));

      remoteDraftOwners.delete(draftId);

      if (hasDraft && !hasAnnotation) {
        store.promoteDraft(draftId, annotation, Origin.REMOTE);
      } else {
        // Draft never arrived here, or the annotation exists already
        if (hasDraft) store.cancelDraft(draftId, Origin.REMOTE);
        upsertAnnotations([annotation]);
      }
    });

    const toDelete = annotations.deleted.filter(id => store.getAnnotation(id));
    if (toDelete.length > 0)
      store.deleteAnnotations(toDelete, Origin.REMOTE);

    upsertAnnotations(annotations.upserted);

    drafts.upserted.forEach(draft => upsertDraft(sender, draft));

    drafts.completed
      .filter(draftId => store.getDraft(draftId))
      .forEach(draftId => store.completeDraft(draftId, Origin.REMOTE));

    drafts.canceled.forEach(removeDraft);
  }

  /** Reconciles the mirrors of a peer's drafts with the full list the peer reported **/
  const reconcileDrafts = (owner: string, drafts: D[]) => {
    drafts.forEach(draft => upsertDraft(owner, draft));

    const current = new Set(drafts.map(d => d.draftId));
    getDraftsOwnedBy(owner)
      .filter(draftId => !current.has(draftId))
      .forEach(removeDraft);
  }

  const dropPeer = (owner: string) => {
    lastSeen.delete(owner);
    presence.set(owner, undefined);
    getDraftsOwnedBy(owner).forEach(removeDraft);
  }

  const onMessage = (message: SyncMessage<T, D>) => {
    if (destroyed || message.v !== PROTOCOL_VERSION || message.peerId === peerId)
      return;

    const sender = message.peerId;
    lastSeen.set(sender, Date.now());

    switch (message.type) {
      case 'hello':
        send({
          type: 'snapshot',
          to: sender,
          annotations: store.getAnnotations(),
          drafts: getOwnDrafts(),
          ...presence.getOwn()
        });
        presence.set(sender, message.presence);
        break;

      case 'snapshot':
        if (message.to !== peerId) return;
        upsertAnnotations(message.annotations);
        message.drafts.forEach(draft => upsertDraft(sender, draft));
        presence.set(sender, message.presence);
        break;

      case 'changes':
        applyChanges(sender, message.changes);
        break;

      case 'heartbeat':
        reconcileDrafts(sender, message.drafts);
        presence.set(sender, message.presence);
        break;

      case 'presence':
        presence.set(sender, message.presence);
        break;

      case 'goodbye':
        dropPeer(sender);
        break;
    }
  }

  /** Connection status **/

  const onHeartbeat = () => {
    send({ type: 'heartbeat', drafts: getOwnDrafts(), ...presence.getOwn() });

    const cutoff = Date.now() - peerTimeout;
    [...lastSeen]
      .filter(([_, timestamp]) => timestamp < cutoff)
      .forEach(([peer]) => dropPeer(peer));
  }

  // Best effort: browsers don't guarantee that messages sent during
  // page teardown get delivered. Heartbeat timeouts cover the rest.
  const onPageHide = () => send({ type: 'goodbye' });

  // Restored from the back/forward cache: we said goodbye on hide, so
  // re-announce and catch up on what happened in the meantime.
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted)
      send({ type: 'hello', ...presence.getOwn() });
  }

  /** Mount **/

  store.observe(onLocalChange, { origin: Origin.LOCAL });

  const unsubscribeTransport = transport.onMessage(onMessage);

  const heartbeatTimer = heartbeatInterval > 0
    ? setInterval(onHeartbeat, heartbeatInterval)
    : undefined;

  const win = typeof window === 'undefined' ? undefined : window;
  win?.addEventListener('pagehide', onPageHide);
  win?.addEventListener('pageshow', onPageShow);

  send({ type: 'hello' });

  const destroy = () => {
    if (destroyed) return;

    send({ type: 'goodbye' });
    destroyed = true;

    if (heartbeatTimer !== undefined)
      clearInterval(heartbeatTimer);

    win?.removeEventListener('pagehide', onPageHide);
    win?.removeEventListener('pageshow', onPageShow);

    store.unobserve(onLocalChange);
    unsubscribeTransport();

    // Don't leave other peers' drafts behind as ghost shapes
    [...remoteDraftOwners.keys()].forEach(removeDraft);
    lastSeen.clear();
    presence.clear();
  }

  return { peerId, presence: presence.channel, destroy };
}
