import { createMemo, createSignal, onCleanup } from 'solid-js';
import {
  createSelection,
  isImageAnnotationTarget,
  type AnyImageAnnotator,
  type IsVisible,
  type RuntimeDraftImageAnnotation,
  type RuntimeImageAnnotation,
  type Shape
} from '@annotorious/core-image';
import type { MountedPresenceState, Peer } from '../state';

/** An annotation or draft that at least one other user is working on **/
export interface PresenceTarget {

  id: string;

  shape: Shape;

  source: string | undefined;

  /** One per user, even if somebody has selected the annotation in two tabs **/
  peers: [Peer, ...Peer[]];

  isDraft: boolean;

  /** True if the current user has selected this annotation as well **/
  isSelected: boolean;

}

const groupByTarget = (peers: Peer[], getIds: (peer: Peer) => string[]) => {
  const byId = new Map<string, [Peer, ...Peer[]]>();

  peers.forEach(peer => getIds(peer).forEach(id => {
    const others = byId.get(id);
    if (!others)
      byId.set(id, [peer]);
    else if (!others.some(({ user }) => user.id === peer.user.id))
      others.push(peer);
  }));

  return [...byId];
}

export const createPresenceTargets = (
  anno: AnyImageAnnotator,
  presence: Pick<MountedPresenceState, 'subscribe'>
) => {
  const [peers, setPeers] = createSignal<Peer[]>([], { ownedWrite: true });
  onCleanup(presence.subscribe(peers => setPeers(peers)));

  const [version, setVersion] = createSignal(0, { ownedWrite: true });

  const refresh = () => setVersion(value => value + 1);

  let isVisible: IsVisible = () => true;

  onCleanup(anno.observeAnnotationFilter(fn => {
    isVisible = fn;
    refresh();
  }));

  // Peers may refer to annotations that arrive later: observe the whole store
  anno.store.observe(refresh);
  onCleanup(() => anno.store.unobserve(refresh));

  const selection = createSelection(anno.state);

  const toTarget = (
    id: string,
    item: RuntimeImageAnnotation | RuntimeDraftImageAnnotation | undefined,
    peers: [Peer, ...Peer[]]
  ): PresenceTarget[] => item && isImageAnnotationTarget(item.target) && isVisible(item) ? [{
    id,
    shape: item.target.selector,
    source: item.target.source,
    peers,
    isDraft: item.draftId !== undefined,
    isSelected: selection().some(selected => selected.id === id)
  }] : [];

  return createMemo(() => {
    version();

    return [
      ...groupByTarget(peers(), peer => peer.selected)
        .flatMap(([id, peers]) => toTarget(id, anno.store.getAnnotation(id), peers)),
      ...groupByTarget(peers(), peer => peer.drafts)
        .flatMap(([id, peers]) => toTarget(id, anno.store.getDraft(id) as RuntimeDraftImageAnnotation | undefined, peers))
    ];
  });
}
