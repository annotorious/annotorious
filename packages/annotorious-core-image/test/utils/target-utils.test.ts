import { describe, expect, it } from 'vitest';
import { MODIFICATION_GRACE_PERIOD_MS, stampTargetEdit } from '../../src/utils';

const alice = { id: 'alice' };
const bob = { id: 'bob' };

const created = new Date('2026-12-23T10:00:00.000Z');

const target = {
  annotationId: 'a',
  selector: { type: 'POINT' },
  creator: alice,
  created: created.toISOString()
};

const after = (ms: number) => new Date(created.getTime() + ms);

describe('stampTargetEdit', () => {
  it('leaves edits by the creator within the grace period unstamped', () => {
    const edited = stampTargetEdit(target, alice, after(MODIFICATION_GRACE_PERIOD_MS));
    expect(edited).toBe(target);
  });

  it('stamps edits by the creator after the grace period', () => {
    const now = after(MODIFICATION_GRACE_PERIOD_MS + 1);
    expect(stampTargetEdit(target, alice, now)).toEqual({
      ...target,
      modified: now.toISOString(),
      modifiedBy: alice
    });
  });

  it('stamps edits by other users', () => {
    const now = after(1000);
    expect(stampTargetEdit(target, bob, now)).toEqual({
      ...target,
      modified: now.toISOString(),
      modifiedBy: bob
    });
  });

  it('stamps edits on targets without valid creation info', () => {
    const now = after(1000);
    const { created: _, ...noCreated } = target;
    expect(stampTargetEdit(noCreated, alice, now)).toHaveProperty('modifiedBy', alice);
    expect(stampTargetEdit({ ...target, created: 'garbage' }, alice, now)).toHaveProperty('modifiedBy', alice);
  });
});
