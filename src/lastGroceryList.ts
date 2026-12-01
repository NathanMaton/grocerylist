import { doc, Firestore, runTransaction } from 'firebase/firestore';

export async function clearLastListIfCurrent(db: Firestore, uid: string, listId: string) {
  const user = doc(db, 'users', uid);
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(user);
    if (snapshot.data()?.lastListId === listId) {
      transaction.update(user, { lastListId: null });
    }
  });
}
