import { expect, it, vi } from 'vitest';
import { User } from 'firebase/auth';
import { deleteAccount } from './deleteAccount';

const { user, commits } = vi.hoisted(() => ({
  user: { uid: 'owner' },
  commits: [] as string[][],
}));

vi.mock('./firebase', () => ({ auth: { currentUser: user }, db: {}, storage: {} }));
vi.mock('./googleAuth', () => ({ verifyGoogleAccount: vi.fn() }));
vi.mock('firebase/auth', () => ({ deleteUser: vi.fn() }));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => name,
  doc: (_db: unknown, name: string, id: string) => `${name}/${id}`,
  where: (_field: string, op: string, value: string) => ({ op, value }),
  query: (collection: string, filter: { op: string; value: string }) => ({ collection, ...filter }),
  getDocsFromServer: async ({ collection, op, value }: { collection: string; op: string; value: string }) => {
    if (collection === 'groceryLists' && op === '==') {
      return {
        docs: Array.from({ length: 21 }, (_, i) => ({ id: `list-${i}`, ref: `groceryLists/list-${i}` })),
      };
    }
    if (collection === 'groceryItems') {
      return { docs: [{ ref: `groceryItems/${value}` }] };
    }
    return { docs: [] };
  },
  writeBatch: () => {
    const deleted: string[] = [];
    return {
      delete: (document: string) => deleted.push(document),
      commit: async () => { commits.push(deleted); },
    };
  },
  runTransaction: async (_db: unknown, run: (transaction: unknown) => Promise<void>) => {
    const deleted: string[] = [];
    await run({
      get: async (ref: string) => ({
        ref,
        data: () => ref === 'users/owner' ? { lookupEmailKey: 'owner@example.test' } : { uid: 'owner' },
      }),
      delete: (ref: string) => deleted.push(ref),
    });
    commits.push(deleted);
  },
}));

it('deletes items in separate batches by parent before deleting the lists', async () => {
  await deleteAccount(user as User);
  expect(commits).toEqual([
    ...Array.from({ length: 21 }, (_, i) => [`groceryItems/list-${i}`]),
    Array.from({ length: 21 }, (_, i) => `groceryLists/list-${i}`),
    ['userLookup/owner@example.test', 'users/owner'],
  ]);
});
