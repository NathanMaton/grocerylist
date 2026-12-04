import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import {
  arrayRemove, arrayUnion, collection, connectFirestoreEmulator, deleteDoc, doc, Firestore,
  getFirestore, getDocFromServer, getDocsFromServer, or, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const projectId = 'demo-grocerylist';
const suffix = Date.now().toString();
const apps: FirebaseApp[] = [];

async function account(role: string) {
  const app = initializeApp({ projectId, apiKey: 'demo-key' }, role);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const user = await createUserWithEmailAndPassword(auth, `${role}-${suffix}@example.test`, 'demo-password');
  return { db: database(app), uid: user.user.uid };
}

function database(app: FirebaseApp) {
  const db = getFirestore(app);
  const [host, port] = firestoreHost!.split(':');
  connectFirestoreEmulator(db, host, Number(port));
  return db;
}

describe.skipIf(!authHost || !firestoreHost)('grocery sharing Firestore rules', () => {
  let owner: Awaited<ReturnType<typeof account>>;
  let recipient: Awaited<ReturnType<typeof account>>;
  let anotherRecipient: Awaited<ReturnType<typeof account>>;
  let outsider: Awaited<ReturnType<typeof account>>;
  const list = (db: Firestore) => doc(db, 'groceryLists', `list-${suffix}`);
  const item = (db: Firestore) => doc(db, 'groceryItems', `item-${suffix}`);

  beforeAll(async () => {
    [owner, recipient, anotherRecipient, outsider] = await Promise.all(
      ['owner', 'recipient', 'other-recipient', 'outsider'].map(account),
    );
    // The older creation flow did not write sharedWith.
    await setDoc(list(owner.db), { ownerId: owner.uid, name: 'Groceries' });
    expect((await getDocFromServer(list(owner.db))).exists()).toBe(true);
    await setDoc(item(owner.db), { listId: list(owner.db).id, name: 'Broccoli', checked: false });
    await updateDoc(list(owner.db), { sharedWith: arrayUnion(recipient.uid, anotherRecipient.uid) });
  }, 30_000);

  afterAll(async () => {
    await Promise.all(apps.map(app => deleteApp(app)));
  });

  it('allows the owner and recipient list queries and list-scoped item reads', async () => {
    for (const { db, uid } of [owner, recipient]) {
      const lists = collection(db, 'groceryLists');
      const owned = where('ownerId', '==', uid);
      const shared = where('sharedWith', 'array-contains', uid);
      expect((await getDocsFromServer(query(lists, owned))).size).toBe(uid === owner.uid ? 1 : 0);
      expect((await getDocsFromServer(query(lists, or(shared, owned)))).size).toBe(1);
      expect((await getDocsFromServer(query(lists, shared))).size).toBe(uid === recipient.uid ? 1 : 0);
      expect((await getDocsFromServer(query(collection(db, 'groceryItems'), where('listId', '==', list(db).id)))).size).toBe(1);
    }
    await expect(getDocFromServer(list(outsider.db))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDocFromServer(item(outsider.db))).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('lets recipients add and check items but denies list management and item changes beyond checked', async () => {
    const db = recipient.db;
    const denied = { code: 'permission-denied' };
    await expect(updateDoc(list(db), { name: 'Renamed' })).rejects.toMatchObject(denied);
    await expect(updateDoc(list(db), { sharedWith: arrayUnion(outsider.uid) })).rejects.toMatchObject(denied);
    await expect(updateDoc(list(db), { sharedWith: arrayRemove(anotherRecipient.uid) })).rejects.toMatchObject(denied);
    await expect(updateDoc(list(db), { ownerId: recipient.uid })).rejects.toMatchObject(denied);
    await expect(deleteDoc(list(db))).rejects.toMatchObject(denied);
    await expect(updateDoc(item(db), { name: 'Changed', checked: true })).rejects.toMatchObject(denied);
    await expect(deleteDoc(item(db))).rejects.toMatchObject(denied);
    await updateDoc(item(db), { checked: true });
    expect((await getDocFromServer(item(owner.db))).data()?.checked).toBe(true);
    await updateDoc(item(db), { checked: false });
    const added = `added-${suffix}`;
    await setDoc(doc(db, 'groceryItems', added), { listId: list(db).id, name: 'Milk', checked: false });
    await deleteDoc(doc(owner.db, 'groceryItems', added));
  });

  it('lets recipients remove only themselves for account deletion and preserves owner management', async () => {
    await updateDoc(list(recipient.db), { sharedWith: arrayRemove(recipient.uid) });
    await expect(getDocFromServer(list(recipient.db))).rejects.toMatchObject({ code: 'permission-denied' });
    expect((await getDocFromServer(list(anotherRecipient.db))).exists()).toBe(true);
    await updateDoc(list(owner.db), { name: 'Renamed', sharedWith: arrayRemove(anotherRecipient.uid) });
    await expect(getDocFromServer(item(anotherRecipient.db))).rejects.toMatchObject({ code: 'permission-denied' });
    await updateDoc(item(owner.db), { name: 'Carrots' });
    const batch = writeBatch(owner.db);
    batch.delete(item(owner.db));
    batch.delete(list(owner.db));
    await batch.commit();
  });

  it('accepts the historical item shape and rejects malformed item writes', async () => {
    const validationList = doc(owner.db, 'groceryLists', `validation-${suffix}`);
    await setDoc(validationList, { ownerId: owner.uid, name: 'Validation', sharedWith: [recipient.uid] });
    const validItem = { listId: validationList.id, name: 'Milk', checked: false };
    const recipientItem = doc(recipient.db, 'groceryItems', `validation-item-${suffix}`);
    const ownerItem = doc(owner.db, recipientItem.path);
    const denied = { code: 'permission-denied' };
    for (const invalid of [{ name: 1 }, { checked: 'false' }, { quantity: 2 }, { unit: [] }, { note: {} }, { extra: true }]) {
      await expect(setDoc(recipientItem, { ...validItem, ...invalid })).rejects.toMatchObject(denied);
    }
    await expect(setDoc(ownerItem, { ...validItem, checked: 'false' })).rejects.toMatchObject(denied);
    await setDoc(recipientItem, validItem);
    await updateDoc(recipientItem, { checked: true });
    await updateDoc(ownerItem, { quantity: '2', unit: 'cups', note: 'Any brand' });
    await expect(updateDoc(ownerItem, { note: {} })).rejects.toMatchObject(denied);
    await expect(updateDoc(recipientItem, { checked: 'false' })).rejects.toMatchObject(denied);
  });
});
