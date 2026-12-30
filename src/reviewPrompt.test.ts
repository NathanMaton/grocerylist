import { beforeEach, expect, it } from 'vitest';
import { recordCompletedTrip, recordSharedList } from './reviewPrompt';

let values: Map<string, string>;
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { values.set(key, value); },
};
const day = 24 * 60 * 60 * 1000;
const start = Date.UTC(2026, 11, 1);
const key = 'outOfBroccoli.reviewPrompt';

beforeEach(() => { values = new Map(); });

it('asks after the very first completed trip with no launch history', () => {
  expect(recordCompletedTrip(storage, start)).toBe(true);
  expect(values.get(key)).toBe(JSON.stringify({ lastPromptAt: start }));
});

it('asks after the very first shared list with no trips or launch history', () => {
  expect(recordSharedList(storage, start)).toBe(true);
  expect(values.get(key)).toBe(JSON.stringify({ lastPromptAt: start }));
});

it('never asks again after a trip, even after the previous cooldown', () => {
  expect(recordCompletedTrip(storage, start)).toBe(true);
  expect(recordCompletedTrip(storage, start + 91 * day)).toBe(false);
  expect(recordSharedList(storage, start + 92 * day)).toBe(false);
  expect(values.get(key)).toBe(JSON.stringify({ lastPromptAt: start }));
});

it('never asks again after sharing, even after the previous cooldown', () => {
  expect(recordSharedList(storage, start)).toBe(true);
  expect(recordSharedList(storage, start + 91 * day)).toBe(false);
  expect(recordCompletedTrip(storage, start + 92 * day)).toBe(false);
});

it('respects a legacy lastPromptAt and leaves the stored state alone', () => {
  const legacy = JSON.stringify({ launches: 2, trips: 3, lastTripAt: start, lastPromptAt: start });
  values.set(key, legacy);
  expect(recordCompletedTrip(storage, start + 91 * day)).toBe(false);
  expect(recordSharedList(storage, start + 91 * day)).toBe(false);
  expect(values.get(key)).toBe(legacy);
});

it('asks on the next qualifying action if a legacy user was not previously prompted', () => {
  values.set(key, JSON.stringify({ launches: 1, trips: 1, lastTripAt: start }));
  expect(recordCompletedTrip(storage, start + 1)).toBe(true);
});

it('starts over when the saved state is unreadable', () => {
  values.set(key, '{not json');
  expect(recordCompletedTrip(storage, start)).toBe(true);
  expect(values.get(key)).toBe(JSON.stringify({ lastPromptAt: start }));
  expect(recordSharedList(storage, start + day)).toBe(false);
});

it('does not ask if the prompt timestamp cannot be saved', () => {
  const failingStorage = {
    ...storage,
    setItem: () => { throw new Error('storage is full'); },
  };
  expect(recordCompletedTrip(failingStorage, start)).toBe(false);
  expect(recordSharedList(failingStorage, start + day)).toBe(false);
  expect(values.has(key)).toBe(false);
});
