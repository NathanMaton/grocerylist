import { FirebaseError } from 'firebase/app';
import { User } from 'firebase/auth';
import { arrayUnion, collection, deleteDoc, doc, Firestore, getDocsFromServer, setDoc, writeBatch } from 'firebase/firestore';
import { sharingEmailKey } from './userLookup';

function invitesFor(db: Firestore, email: string) {
  return collection(db, 'pendingInvites', sharingEmailKey(email), 'lists');
}

export function savePendingInvite(db: Firestore, email: string, listId: string, inviterUid: string) {
  return setDoc(doc(invitesFor(db, email), listId), { listId, inviterUid });
}

export async function claimPendingInvites(db: Firestore, user: Pick<User, 'uid' | 'email' | 'emailVerified'>) {
  if (!user.emailVerified || !user.email) return;
  const invites = await getDocsFromServer(invitesFor(db, user.email));
  await Promise.all(invites.docs.map(async invite => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groceryLists', invite.id), { sharedWith: arrayUnion(user.uid) });
    batch.delete(invite.ref);
    try {
      await batch.commit();
    } catch (error) {
      if (!(error instanceof FirebaseError) || (error.code !== 'not-found' && error.code !== 'permission-denied')) throw error;
      // Rules allow cleanup only if the list or inviter's access is gone, or the recipient already has access.
      await deleteDoc(invite.ref);
    }
  }));
}
