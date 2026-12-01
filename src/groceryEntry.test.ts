import { describe, expect, it, vi } from 'vitest';
import { staples } from './groceryCatalog';
import { findSuggestions, frequentItems, missingStaples, parseItem, readHistory, recordHistory, saveHistory, splitVoiceItems } from './groceryEntry';

describe('grocery quantities', () => {
  it('parses counts, measurements and fractions', () => {
    expect(parseItem(' 2 lb apples ')).toEqual({ name: 'apples', quantity: '2', unit: 'lb' });
    expect(parseItem('0.5L milk')).toEqual({ name: 'milk', quantity: '0.5', unit: 'l' });
    expect(parseItem('1 1/2 cups flour')).toEqual({ name: 'flour', quantity: '1 1/2', unit: 'cups' });
    expect(parseItem('1/2 watermelon')).toEqual({ name: 'watermelon', quantity: '1/2' });
    expect(parseItem('3 eggs')).toEqual({ name: 'eggs', quantity: '3' });
  });

  it('leaves an empty input and number-prefixed names intact', () => {
    expect(parseItem('  ')).toEqual({ name: '' });
    expect(parseItem('2% milk')).toEqual({ name: '2% milk' });
    expect(parseItem('7up')).toEqual({ name: '7up' });
  });
});

describe('catalog and history', () => {
  it('suggests from history and the catalog without duplicates, including after quantities', () => {
    const history = recordHistory([], ['apple cider', 'apples']);
    const result = findSuggestions('2 lb APP', history);
    expect(result.slice(0, 3).map(item => item.name)).toEqual(['apples', 'apple cider', 'Apple cider vinegar']);
    expect(result.filter(item => item.name.toLowerCase() === 'apples')).toHaveLength(1);
    expect(findSuggestions('  ', history)).toEqual([]);
    expect(findSuggestions('unmatchedxyz', history)).toEqual([]);
  });

  it('ranks repeats, keeps the most recent first, and stores history per user', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    };
    const history = recordHistory([], ['Milk', 'EGGS', 'milk', 'Bread']);
    saveHistory(storage, 'a', history);
    expect(readHistory(storage, 'a')).toEqual([
      { name: 'Bread', count: 1 }, { name: 'milk', count: 2 }, { name: 'EGGS', count: 1 },
    ]);
    expect(readHistory(storage, 'b')).toEqual([]);
    expect(frequentItems(history)).toEqual([{ name: 'milk', count: 2 }]);
    expect(frequentItems([])).toEqual([]);
  });

  it('falls back when storage is denied or invalid', () => {
    const denied = vi.fn(() => { throw new Error('Storage denied'); });
    expect(readHistory({ getItem: denied }, 'a')).toEqual([]);
    expect(readHistory({ getItem: () => '{invalid' }, 'a')).toEqual([]);
    expect(readHistory({ getItem: () => '[null,{"name":"Milk","count":"one"}]' }, 'a')).toEqual([]);
    expect(() => saveHistory({ setItem: denied }, 'a', [])).not.toThrow();
  });
});

describe('starter lists and voice add', () => {
  it('skips unchecked staples and duplicate names, but adds checked staples again', () => {
    const weekly = staples[0].items;
    expect(missingStaples([...weekly, ' milk ', ''], [
      { name: 'MILK', checked: false }, { name: 'Eggs', checked: true },
    ])).toEqual(weekly.slice(1));
    expect(missingStaples(weekly, weekly.map(name => ({ name, checked: false })))).toEqual([]);
  });

  it('splits spoken conjunctions and punctuation while ignoring empty entries', () => {
    expect(splitVoiceItems(' Milk and eggs, 2 lb apples; almonds\ncandy ')).toEqual([
      'Milk', 'eggs', '2 lb apples', 'almonds', 'candy',
    ]);
    expect(splitVoiceItems(' , ;; ')).toEqual([]);
  });

  it('preserves catalog names with conjunctions within spoken lists', () => {
    expect(splitVoiceItems('milk and mac and cheese and fish and chips, eggs')).toEqual([
      'milk', 'mac and cheese', 'fish and chips', 'eggs',
    ]);
    expect(splitVoiceItems('2 boxes Mac and Cheese and milk')).toEqual(['2 boxes Mac and Cheese', 'milk']);
    expect(splitVoiceItems('mac & cheese')).toEqual(['mac & cheese']);
  });

  it('preserves decimal commas while parsing spoken amounts', () => {
    const items = splitVoiceItems('1,5 liters milk, eggs and 2,5lb apples');
    expect(items).toEqual(['1,5 liters milk', 'eggs', '2,5lb apples']);
    expect(items.map(parseItem)).toEqual([
      { name: 'milk', quantity: '1,5', unit: 'liters' },
      { name: 'eggs' },
      { name: 'apples', quantity: '2,5', unit: 'lb' },
    ]);
    expect(splitVoiceItems(',1,5 liters milk,eggs,3 rolls,')).toEqual(['1,5 liters milk', 'eggs', '3 rolls']);
  });
});
