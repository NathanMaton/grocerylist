import { describe, expect, it } from 'vitest';
import { sharingEmailKey } from './userLookup';

describe('sharingEmailKey', () => {
  it('normalizes email case and outer whitespace without dropping plus aliases', () => {
    expect(sharingEmailKey('  First+Groceries@Example.COM  ')).toBe('first+groceries@example.com');
  });

  it('makes slash-bearing addresses safe as document IDs without colliding with percent escapes', () => {
    expect(sharingEmailKey('A/B@example.com')).toBe('a%2fb@example.com');
    expect(sharingEmailKey('A%2FB@example.com')).toBe('a%252fb@example.com');
  });
});
