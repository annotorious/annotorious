import { createAnnotationStore, Origin } from '@annotorious/core';
import type { RuntimeAnnotation, RuntimeDraftAnnotation, StoreChangeEvent } from '@annotorious/core';
import type { SyncMessage, SyncMessageBody } from '../src/protocol';
import type { SyncTransport } from '../src/transport';

export type Message = SyncMessage<RuntimeAnnotation, RuntimeDraftAnnotation>;

export const createAnnotator = () => ({ store: createAnnotationStore<RuntimeAnnotation>() });

export const annotation = (id: string, value = 'body'): RuntimeAnnotation => ({
  id,
  target: { annotationId: id, selector: { x: 0, y: 0 } },
  bodies: [{ id: `${id}-body`, annotationId: id, value }]
});

export const draftInput = (draftId: string, x = 0) => ({
  draftId,
  target: { selector: { x, y: 0 } }
});

export const runtimeDraft = (draftId: string, x = 0): RuntimeDraftAnnotation => ({
  draftId,
  target: { draftId, selector: { x, y: 0 } },
  bodies: []
});

/** Records the origins of all store change events **/
export const recordOrigins = (store: ReturnType<typeof createAnnotator>['store']) => {
  const origins: Origin[] = [];
  store.observe((event: StoreChangeEvent<RuntimeAnnotation>) => origins.push(event.origin));
  return origins;
}

/** A transport whose inbound messages are driven by the test, and whose outbound messages are captured **/
export const createDrivenTransport = () => {
  const sent: Message[] = [];
  let handler: ((message: Message) => void) | undefined;

  const transport: SyncTransport<Message> = {
    send: message => { sent.push(message); },
    onMessage: callback => {
      handler = callback;
      return () => { handler = undefined; };
    },
    destroy: () => { handler = undefined; }
  };

  const receive = (message: SyncMessageBody & { peerId: string, v?: number }) =>
    handler?.({ v: 1, ...message } as Message);

  const sentOfType = <T extends Message['type']>(type: T) =>
    sent.filter(m => m.type === type) as Extract<Message, { type: T }>[];

  const lastOfType = <T extends Message['type']>(type: T) => sentOfType(type).at(-1);

  const clear = () => { sent.length = 0; };

  return { transport, sent, sentOfType, lastOfType, receive, clear };
}

/** An in-memory bus: each transport delivers synchronously to all others, never to itself **/
export const createBus = () => {
  const listeners = new Map<SyncTransport<Message>, Set<(message: Message) => void>>();

  const connect = (): SyncTransport<Message> => {
    const own = new Set<(message: Message) => void>();

    const transport: SyncTransport<Message> = {
      send: message => listeners.forEach((fns, t) => {
        if (t !== transport)
          fns.forEach(fn => fn(structuredClone(message)));
      }),
      onMessage: callback => {
        own.add(callback);
        return () => { own.delete(callback); };
      },
      destroy: () => { listeners.delete(transport); }
    };

    listeners.set(transport, own);
    return transport;
  }

  return { connect };
}
