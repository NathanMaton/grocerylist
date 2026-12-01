import { Firestore, runTransaction } from 'firebase/firestore';
import { beforeEach, expect, it, vi } from 'vitest';
import { clearLastListIfCurrent } from './lastGroceryList';

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => 'users/current'),
  runTransaction: vi.fn(),
}));

const db = {} as Firestore;
const get = vi.fn();
const update = vi.fn();
const run = vi.mocked(runTransaction);

beforeEach(() => {
  vi.clearAllMocks();
  run.mockImplementation(async (_db, action) => action({ get, update } as never));
});

it('clears the unavailable list from the current user profile', async () => {
  get.mockResolvedValue({ data: () => ({ lastListId: 'revoked' }) });
  await clearLastListIfCurrent(db, 'current', 'revoked');
  expect(update).toHaveBeenCalledWith('users/current', { lastListId: null });
});

it.each([undefined, {}, { lastListId: 'other' }])('does not overwrite a missing or different last list (%j)', async data => {
  get.mockResolvedValue({ data: () => data });
  await clearLastListIfCurrent(db, 'current', 'revoked');
  expect(update).not.toHaveBeenCalled();
});

it('reports transaction failures to the caller', async () => {
  run.mockRejectedValueOnce(new Error('Permission denied'));
  await expect(clearLastListIfCurrent(db, 'current', 'revoked')).rejects.toThrow('Permission denied');
  expect(update).not.toHaveBeenCalled();
});
