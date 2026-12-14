import { Firestore, runTransaction } from 'firebase/firestore';
import { beforeEach, expect, it, vi } from 'vitest';
import { parseInstallReferrer, recordInstallSource } from './installSource';

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => 'users/current'),
  runTransaction: vi.fn(),
  serverTimestamp: vi.fn(() => 'now'),
}));

const db = {} as Firestore;
const get = vi.fn();
const update = vi.fn();
const getReferrer = vi.fn();
let values: Map<string, string>;
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { values.set(key, value); },
};

beforeEach(() => {
  vi.clearAllMocks();
  values = new Map();
  vi.mocked(runTransaction).mockImplementation(async (_db, action) => action({ get, update } as never));
  get.mockResolvedValue({ exists: () => true, data: () => ({}) });
  getReferrer.mockResolvedValue({ referrer: 'utm_source=invite', installBeginSeconds: 1797000000 });
});

it('parses the invite link referrer', () => {
  expect(parseInstallReferrer({ referrer: 'utm_source=invite' })).toEqual({ utmSource: 'invite' });
  expect(parseInstallReferrer({ referrer: 'utm_source=google-play&utm_medium=organic', installBeginSeconds: 10 }))
    .toEqual({ utmSource: 'google-play', utmMedium: 'organic', installBeginAt: new Date(10000) });
  expect(parseInstallReferrer({ referrer: '' })).toEqual({ utmSource: 'unknown' });
});

it('saves the install source on the profile once per user and device', async () => {
  await recordInstallSource(db, 'current', storage, getReferrer);
  expect(update).toHaveBeenCalledWith('users/current', {
    installSource: { utmSource: 'invite', installBeginAt: new Date(1797000000000), recordedAt: 'now' },
  });
  await recordInstallSource(db, 'current', storage, getReferrer);
  expect(runTransaction).toHaveBeenCalledTimes(1);
});

it('reads the Play referrer once per device', async () => {
  await recordInstallSource(db, 'first', storage, getReferrer);
  await recordInstallSource(db, 'second', storage, getReferrer);
  expect(getReferrer).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledTimes(2);
});

it('keeps the first install source already on the profile', async () => {
  get.mockResolvedValue({ exists: () => true, data: () => ({ installSource: { utmSource: 'google-play' } }) });
  await recordInstallSource(db, 'current', storage, getReferrer);
  expect(update).not.toHaveBeenCalled();
});

it('retries later when the profile does not exist yet', async () => {
  get.mockResolvedValueOnce({ exists: () => false, data: () => undefined });
  await recordInstallSource(db, 'current', storage, getReferrer);
  expect(update).not.toHaveBeenCalled();
  await recordInstallSource(db, 'current', storage, getReferrer);
  expect(update).toHaveBeenCalledTimes(1);
});

it('retries later when the Play referrer is unavailable', async () => {
  getReferrer.mockRejectedValueOnce(new Error('unavailable'));
  await expect(recordInstallSource(db, 'current', storage, getReferrer)).rejects.toThrow('unavailable');
  await recordInstallSource(db, 'current', storage, getReferrer);
  expect(update).toHaveBeenCalledTimes(1);
});
