import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBroadcastChannelTransport, type SyncTransport } from '../src/transport';

type TestMessage = { text: string, nested?: { values: number[] } };

// BroadcastChannel delivers asynchronously
const nextTick = () => new Promise(resolve => setTimeout(resolve, 20));

describe('createBroadcastChannelTransport', () => {

  const transports: SyncTransport<TestMessage>[] = [];

  const create = (channel: string) => {
    const transport = createBroadcastChannelTransport<TestMessage>(channel);
    transports.push(transport);
    return transport;
  }

  const channel = () => `test-${crypto.randomUUID()}`;

  afterEach(() => transports.splice(0).forEach(t => t.destroy()));

  it('delivers messages to other transports on the same channel', async () => {
    const name = channel();
    const a = create(name);
    const b = create(name);
    const c = create(name);

    const receivedB = vi.fn();
    const receivedC = vi.fn();
    b.onMessage(receivedB);
    c.onMessage(receivedC);

    a.send({ text: 'hello' });
    await nextTick();

    expect(receivedB).toHaveBeenCalledWith({ text: 'hello' });
    expect(receivedC).toHaveBeenCalledWith({ text: 'hello' });
  });

  it('does not deliver messages back to the sender', async () => {
    const name = channel();
    const a = create(name);
    create(name);

    const received = vi.fn();
    a.onMessage(received);

    a.send({ text: 'hello' });
    await nextTick();

    expect(received).not.toHaveBeenCalled();
  });

  it('does not deliver messages across channels', async () => {
    const a = create(channel());
    const b = create(channel());

    const received = vi.fn();
    b.onMessage(received);

    a.send({ text: 'hello' });
    await nextTick();

    expect(received).not.toHaveBeenCalled();
  });

  it('delivers a structured copy, not the original object', async () => {
    const name = channel();
    const a = create(name);
    const b = create(name);

    let received: TestMessage | undefined;
    b.onMessage(message => { received = message; });

    const message = { text: 'hello', nested: { values: [1, 2, 3] } };
    a.send(message);
    await nextTick();

    expect(received).toEqual(message);
    expect(received).not.toBe(message);
  });

  it('notifies all registered listeners', async () => {
    const name = channel();
    const a = create(name);
    const b = create(name);

    const first = vi.fn();
    const second = vi.fn();
    b.onMessage(first);
    b.onMessage(second);

    a.send({ text: 'hello' });
    await nextTick();

    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it('stops notifying a listener after it unsubscribes', async () => {
    const name = channel();
    const a = create(name);
    const b = create(name);

    const kept = vi.fn();
    const removed = vi.fn();
    b.onMessage(kept);
    const unsubscribe = b.onMessage(removed);

    unsubscribe();
    a.send({ text: 'hello' });
    await nextTick();

    expect(kept).toHaveBeenCalledOnce();
    expect(removed).not.toHaveBeenCalled();
  });

  it('stops receiving after destroy', async () => {
    const name = channel();
    const a = create(name);
    const b = create(name);

    const received = vi.fn();
    b.onMessage(received);

    b.destroy();
    a.send({ text: 'hello' });
    await nextTick();

    expect(received).not.toHaveBeenCalled();
  });

});
