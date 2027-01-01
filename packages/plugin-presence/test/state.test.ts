import { describe, expect, it, vi } from 'vitest';
import { createAnnotationStateStore, createAnnotationStore, Origin } from '@annotorious/core';
import type { AnyAnnotator, RuntimeAnnotation, User } from '@annotorious/core';
import { DEFAULT_PALETTE, getTextColor, mountPresenceState, type PresenceStateOptions } from '../src/state';
import { createColorPicker } from '../src/state/appearance';
import { ANNA, BEN, createProvider, update } from './fixtures';

const annotation = (id: string): RuntimeAnnotation =>
  ({ id, bodies: [], target: { annotationId: id, selector: {} } });

const setup = (opts: Partial<PresenceStateOptions> = {}) => {
  const store = createAnnotationStore<RuntimeAnnotation>();
  store.upsertAnnotations([annotation('a'), annotation('b')]);

  const state = createAnnotationStateStore(store);

  let user: User = { id: 'me' };

  const connection = createProvider();
  const anno = { store, state, getUser: () => user } as unknown as AnyAnnotator;
  const presence = mountPresenceState(anno, { provider: connection.provider, ...opts });

  return { ...connection, presence, setUser: (next: User) => { user = next; }, state, store };
}

const tick = () => Promise.resolve();

describe('outbound', () => {

  it('shares the user right away, and the selection on every change', async () => {
    const { publish, state } = setup();
    expect(publish).toHaveBeenCalledExactlyOnceWith({ user: { id: 'me' }, selected: [], drafts: [] });

    state.selection.setSelected(['a', 'b']);
    await tick();
    expect(publish).toHaveBeenLastCalledWith({ user: { id: 'me' }, selected: ['a', 'b'], drafts: [] });

    state.selection.clear();
    await tick();
    expect(publish.mock.lastCall![0]!.selected).toEqual([]);
  });

  it('shares own drafts, but not those of others, and not every pointer move', async () => {
    const { publish, store } = setup();

    store.startDraft({ draftId: 'theirs', target: { selector: {} } }, Origin.REMOTE);
    const draft = store.startDraft({ draftId: 'mine', target: { selector: {} } });
    await tick();
    expect(publish.mock.lastCall![0]!.drafts).toEqual(['mine']);
    expect(publish).toHaveBeenCalledTimes(2);

    store.updateDraft({ ...draft, target: { ...draft.target, selector: { x: 1 } } });
    await tick();
    expect(publish).toHaveBeenCalledTimes(2);

    store.cancelDraft('mine');
    await tick();
    expect(publish.mock.lastCall![0]!.drafts).toEqual([]);
  });

  it('sends a single update when a finished drawing gets selected', async () => {
    const { publish, state, store } = setup();
    store.startDraft({ draftId: 'd', target: { selector: {} } });
    await tick();
    publish.mockClear();

    state.selection.setSelected(store.promoteDraft('d', { id: 'new' }).id);
    await tick();
    expect(publish).toHaveBeenCalledExactlyOnceWith({ user: { id: 'me' }, selected: ['new'], drafts: [] });
  });

  it('shares a changed user on refresh', () => {
    const { presence, publish, setUser } = setup();
    presence.refresh();
    expect(publish).toHaveBeenCalledTimes(1);

    setUser(ANNA);
    presence.refresh();
    expect(publish.mock.lastCall![0]!.user).toEqual(ANNA);
  });

  it('stops sharing on destroy', async () => {
    const { listeners, presence, publish, state } = setup();
    state.selection.setSelected('a');
    presence.destroy();
    presence.destroy();
    await tick();

    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish).toHaveBeenLastCalledWith(undefined);
    expect(listeners.size).toBe(0);
  });

});

describe('inbound', () => {

  it('reports the other peers, with their appearance', () => {
    const { presence, receive } = setup();

    const onChange = vi.fn();
    const stop = presence.subscribe(onChange);
    expect(onChange).toHaveBeenLastCalledWith([]);

    receive(update(ANNA, ['a']));
    expect(presence.getPeers()).toMatchObject([{ peerId: 'anna', user: ANNA, selected: ['a'], appearance: { label: 'Anna' } }]);
    expect(onChange).toHaveBeenLastCalledWith(presence.getPeers());

    stop();
    receive();
    expect(presence.getPeers()).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('ignores invalid state from the network', () => {
    const { presence, receive } = setup();

    receive(
      ...[undefined, null, 'text', {}, { user: {} }].map((state, i) => ({ peerId: `${i}`, state })),
      { peerId: 'ok', state: { user: BEN, selected: ['a', 5], drafts: 'x' } }
    );

    expect(presence.getPeers()).toMatchObject([{ peerId: 'ok', selected: ['a'], drafts: [] }]);
  });

  it('labels anonymous users as guests, and supports a custom appearance', () => {
    const { presence, receive } = setup({
      appearance: user => user.id === 'anna' ? { color: '#000', label: 'A.' } : {}
    });

    receive(update(ANNA), update({ id: 'fj39_dk2' }));

    const [anna, guest] = presence.getPeers();
    expect(anna!.appearance).toEqual({ label: 'A.', color: '#000', textColor: '#ffffff' });
    expect(guest!.appearance.label).toBe('Guest');
    expect(DEFAULT_PALETTE).toContain(guest!.appearance.color);
  });

});

describe('colors', () => {

  it('are stable per user, and unique while there are enough', () => {
    const colors = createColorPicker();
    const ids = Array.from({ length: DEFAULT_PALETTE.length }, (_, i) => `user-${i}`);

    const picked = ids.map(colors.pick);
    expect(new Set(picked).size).toBe(DEFAULT_PALETTE.length);
    expect(ids.map(colors.pick)).toEqual(picked);

    // v3 returned undefined here
    expect(DEFAULT_PALETTE).toContain(colors.pick('one-too-many'));

    expect(createColorPicker().pick('user-0')).toBe(createColorPicker().pick('user-0'));
  });

  it('become available again when users leave', () => {
    const colors = createColorPicker(['#fff', '#000']);
    const first = colors.pick('a');
    const second = colors.pick('b');

    colors.retain(new Set(['b']));
    expect(colors.pick('c')).toBe(first);
    expect(colors.pick('b')).toBe(second);
  });

  it('use readable text', () => {
    expect(getTextColor('#ffc400')).toBe('#111111');
    expect(getTextColor('#023eff')).toBe('#ffffff');
    expect(getTextColor('#FFF')).toBe('#111111');
    expect(getTextColor('rebeccapurple')).toBe('#ffffff');
  });

});
