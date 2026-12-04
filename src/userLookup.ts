import { User } from 'firebase/auth';
import { doc, Firestore, runTransaction } from 'firebase/firestore';

export function sharingEmailKey(email: string) {
  return email.trim().toLowerCase().replace(/%/g, '%25').replace(/\//g, '%2f');
}

export async function syncUserProfile(db: Firestore, user: User) {
  const profile = doc(db, 'users', user.uid);
  const key = user.emailVerified && user.email ? sharingEmailKey(user.email) : undefined;
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(profile);
    const previousKey = snapshot.data()?.lookupEmailKey;
    const lookup = key ? doc(db, 'userLookup', key) : undefined;
    const previous = key && typeof previousKey === 'string' && previousKey !== key
      ? await transaction.get(doc(db, 'userLookup', previousKey))
      : undefined;
    const current = lookup ? await transaction.get(lookup) : undefined;
    if (previous?.data()?.uid === user.uid) transaction.delete(previous.ref);
    if (lookup && current?.data()?.uid !== user.uid) transaction.set(lookup, { uid: user.uid });

    if (!snapshot.exists()) {
      transaction.set(profile, {
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        lastListId: null,
        ...(key ? { lookupEmailKey: key } : {}),
      });
    } else if (key && key !== previousKey) {
      transaction.update(profile, { lookupEmailKey: key });
    }
  });
}

export async function deleteUserProfile(db: Firestore, uid: string) {
  const profile = doc(db, 'users', uid);
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(profile);
    const key = snapshot.data()?.lookupEmailKey;
    const lookup = typeof key === 'string' ? await transaction.get(doc(db, 'userLookup', key)) : undefined;
    if (lookup?.data()?.uid === uid) transaction.delete(lookup.ref);
    transaction.delete(profile);
  });
}
