import { describe, expect, it } from 'vitest';
import { groceryListAccess } from './groceryListAccess';

describe('groceryListAccess', () => {
  it('recognizes owners of old lists without a sharing field', () => {
    expect(groceryListAccess({ ownerId: 'owner' }, 'owner')).toBe('owner');
  });

  it('distinguishes recipients from owners and unrelated accounts', () => {
    const list = { ownerId: 'owner', sharedWith: ['recipient'] };
    expect(groceryListAccess(list, 'owner')).toBe('owner');
    expect(groceryListAccess(list, 'recipient')).toBe('recipient');
    expect(groceryListAccess(list, 'unrelated')).toBeUndefined();
  });

  it('does not infer ownership when the owner field is absent', () => {
    const list = { sharedWith: ['recipient'] };
    expect(groceryListAccess(list, 'recipient')).toBe('recipient');
    expect(groceryListAccess(list, 'unrelated')).toBeUndefined();
  });
});
