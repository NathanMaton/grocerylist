import { beforeEach, expect, it } from 'vitest';
import { minimumTripGap, recordCompletedTrip, recordLaunch, reviewInterval } from './reviewPrompt';

let values: Map<string, string>;
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { values.set(key, value); },
};
const day = 24 * 60 * 60 * 1000;
const start = Date.UTC(2026, 11, 1);

beforeEach(() => { values = new Map(); });

function trips(count: number, from = start) {
  return Array.from({ length: count }, (_, i) => recordCompletedTrip(storage, from + i * day));
}

it('asks for a review after the third completed trip', () => {
  recordLaunch(storage);
  recordLaunch(storage);
  expect(trips(3)).toEqual([false, false, true]);
});

it('never asks during the first launch', () => {
  recordLaunch(storage);
  expect(trips(4)).toEqual([false, false, false, false]);
  recordLaunch(storage);
  expect(recordCompletedTrip(storage, start + 5 * day)).toBe(true);
});

it('asks at most once every 90 days', () => {
  recordLaunch(storage);
  recordLaunch(storage);
  expect(trips(3)).toEqual([false, false, true]);
  const asked = start + 2 * day;
  expect(recordCompletedTrip(storage, asked + reviewInterval - day)).toBe(false);
  expect(recordCompletedTrip(storage, asked + reviewInterval)).toBe(true);
});

it('counts re-checking the last item within an hour as the same trip', () => {
  recordLaunch(storage);
  recordLaunch(storage);
  expect(trips(2)).toEqual([false, false]);
  const third = start + 2 * day;
  expect(recordCompletedTrip(storage, third)).toBe(true);
  values.clear();
  recordLaunch(storage);
  recordLaunch(storage);
  recordCompletedTrip(storage, start);
  recordCompletedTrip(storage, start + minimumTripGap / 2);
  expect(recordCompletedTrip(storage, start + minimumTripGap / 2 + 1)).toBe(false);
});

it('starts over when the saved state is unreadable', () => {
  values.set('outOfBroccoli.reviewPrompt', '{not json');
  recordLaunch(storage);
  recordLaunch(storage);
  expect(trips(3)).toEqual([false, false, true]);
});
