import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import {
  applyActionCode, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, GoogleAuthProvider,
  sendEmailVerification, signInWithCredential,
} from 'firebase/auth';
import {
  arrayRemove, arrayUnion, collection, connectFirestoreEmulator, deleteDoc, doc, Firestore,
  getFirestore, getDocFromServer, getDocsFromServer, or, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { deleteUserProfile, sharingEmailKey, syncUserProfile } from './userLookup';
import { claimPendingInvites, savePendingInvite } from './pendingInvites';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const projectId = 'demo-grocerylist';
const suffix = Date.now().toString();
const apps: FirebaseApp[] = [];

function client(role: string) {
  const app = initializeApp({ projectId, apiKey: 'demo-key' }, role);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  return { app, auth };
}

async function account(role: string) {
  const { app, auth } = client(role);
  const { user } = await createUserWithEmailAndPassword(auth, `${role}-${suffix}@example.test`, 'demo-password');
  return { db: database(app), uid: user.uid, user, auth };
}

function database(app: FirebaseApp, mockUserToken?: Parameters<typeof connectFirestoreEmulator>[3]) {
  const db = getFirestore(app);
  const [host, port] = firestoreHost!.split(':');
  connectFirestoreEmulator(db, host, Number(port), mockUserToken);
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

  it('preserves existing list memberships and private last-list profiles when verified accounts register', async () => {
    const accounts = await Promise.all(['existing-owner', 'existing-recipient'].map(async role => {
      const { app, auth } = client(role);
      const email = `${role}-${suffix}@example.test`;
      const credential = GoogleAuthProvider.credential(JSON.stringify({ sub: `${role}-${suffix}`, email, email_verified: true }));
      const { user } = await signInWithCredential(auth, credential);
      return { db: database(app), user, email };
    }));
    const [host, guest] = accounts;
    const lists = collection(host.db, 'groceryLists');
    const sharedList = doc(lists, `existing-shared-${suffix}`);
    const privateList = doc(lists, `existing-private-${suffix}`);
    const existingItem = doc(host.db, 'groceryItems', `existing-item-${suffix}`);
    await setDoc(sharedList, { ownerId: host.user.uid, name: 'Shared', sharedWith: [guest.user.uid] });
    await setDoc(privateList, { ownerId: host.user.uid, name: 'Private', sharedWith: [], createdAt: serverTimestamp() });
    await setDoc(existingItem, { listId: sharedList.id, name: 'Broccoli', checked: false });

    for (const { db, user, email } of accounts) {
      const profile = doc(db, 'users', user.uid);
      const legacy = { displayName: 'Test User', email, photoURL: 'https://example.test/photo', lastListId: sharedList.id };
      await setDoc(profile, legacy);
      const lookupEmailKey = sharingEmailKey(email);
      const lookup = doc(db, 'userLookup', lookupEmailKey);
      expect((await getDocFromServer(lookup)).exists()).toBe(false);
      await syncUserProfile(db, user);
      expect((await getDocFromServer(profile)).data()).toEqual({ ...legacy, lookupEmailKey });
      expect((await getDocFromServer(lookup)).data()).toEqual({ uid: user.uid });
    }

    const guestList = doc(guest.db, sharedList.path);
    const guestItem = doc(guest.db, existingItem.path);
    expect((await getDocFromServer(guestList)).data()?.sharedWith).toEqual([guest.user.uid]);
    expect((await getDocsFromServer(query(collection(guest.db, 'groceryLists'), where('sharedWith', 'array-contains', guest.user.uid)))).size).toBe(1);
    expect((await getDocFromServer(guestItem)).exists()).toBe(true);
    await updateDoc(guestItem, { checked: true });
    await setDoc(doc(guest.db, 'groceryItems', `existing-list-addition-${suffix}`), { listId: guestList.id, name: 'Milk', checked: false });
    await expect(updateDoc(guestList, { name: 'Denied' })).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDocFromServer(doc(guest.db, 'users', host.user.uid))).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDocsFromServer(collection(guest.db, 'users'))).rejects.toMatchObject({ code: 'permission-denied' });
    await updateDoc(sharedList, { name: 'Renamed' });
    await updateDoc(privateList, { name: 'Renamed private' });
  });

  it('preserves legacy post access and allows only the stored owner to delete a post', async () => {
    const posts = collection(owner.db, 'posts');
    const post = doc(posts, `legacy-${suffix}`);
    const anonymous = database(client('legacy-post-reader').app);
    await expect(setDoc(doc(recipient.db, post.path), { userId: owner.uid })).rejects.toMatchObject({ code: 'permission-denied' });
    await setDoc(post, { userId: owner.uid });
    await updateDoc(post, { title: 'Legacy post' });
    expect((await getDocFromServer(doc(anonymous, post.path))).exists()).toBe(true);
    expect((await getDocsFromServer(query(posts, where('userId', '==', owner.uid)))).size).toBe(1);
    await expect(updateDoc(doc(recipient.db, post.path), { userId: recipient.uid })).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(deleteDoc(doc(recipient.db, post.path))).rejects.toMatchObject({ code: 'permission-denied' });
    await deleteDoc(post);
    expect((await getDocsFromServer(query(posts, where('userId', '==', owner.uid)))).empty).toBe(true);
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

  it('publishes a minimal exact email lookup only after password users verify', async () => {
    const { auth, db, user } = await account('profile-email');
    const self = doc(db, 'users', user.uid);
    const profile = { email: user.email!, displayName: null, photoURL: null, lastListId: null };
    const denied = { code: 'permission-denied' };
    const key = sharingEmailKey(profile.email);
    const lookup = doc(owner.db, 'userLookup', key);
    const ownLookup = doc(db, lookup.path);
    expect(user.emailVerified).toBe(false);
    expect((await getDocFromServer(self)).exists()).toBe(false);
    await setDoc(self, { ...profile, lastListId: 'legacy-list' });
    await expect(setDoc(ownLookup, { uid: user.uid })).rejects.toMatchObject(denied);
    expect((await getDocFromServer(lookup)).exists()).toBe(false);

    await sendEmailVerification(user);
    const response = await fetch(`http://${authHost}/emulator/v1/projects/${projectId}/oobCodes`);
    expect(response.ok).toBe(true);
    const { oobCodes } = await response.json() as { oobCodes: { email: string; oobCode: string }[] };
    await applyActionCode(auth, oobCodes.find(code => code.email === profile.email)!.oobCode);
    await user.reload();
    await user.getIdToken(true);
    expect(user.emailVerified).toBe(true);
    await expect(setDoc(doc(db, 'userLookup', 'another@example.test'), { uid: user.uid })).rejects.toMatchObject(denied);
    await expect(setDoc(ownLookup, { uid: owner.uid })).rejects.toMatchObject(denied);
    await expect(setDoc(ownLookup, { uid: user.uid, lastListId: 'legacy-list' })).rejects.toMatchObject(denied);
    await syncUserProfile(db, user);
    expect((await getDocFromServer(lookup)).data()).toEqual({ uid: user.uid });
    expect((await getDocFromServer(self)).data()?.lastListId).toBe('legacy-list');

    const stale = database(client('unverified-session').app, {
      mockUserToken: { sub: user.uid, email: profile.email, email_verified: false },
    });
    await expect(updateDoc(doc(stale, lookup.path), { uid: user.uid })).rejects.toMatchObject(denied);
    await expect(deleteDoc(lookup)).rejects.toMatchObject(denied);
    await expect(getDocFromServer(doc(owner.db, self.path))).rejects.toMatchObject(denied);
    await expect(getDocsFromServer(collection(owner.db, 'users'))).rejects.toMatchObject(denied);
    await expect(getDocsFromServer(query(collection(owner.db, 'users'), where('email', '==', profile.email)))).rejects.toMatchObject(denied);
    await expect(getDocsFromServer(collection(owner.db, 'userLookup'))).rejects.toMatchObject(denied);
    const anonymous = database(client('anonymous').app);
    await expect(getDocFromServer(doc(anonymous, lookup.path))).rejects.toMatchObject(denied);
    await deleteUserProfile(db, user.uid);
    expect((await getDocFromServer(self)).exists()).toBe(false);
    expect((await getDocFromServer(lookup)).exists()).toBe(false);
  });

  it('registers verified Google users and replaces their lookup if their verified address changes', async () => {
    const { app, auth } = client('profile-google');
    const email = `google-${suffix}@example.test`;
    const credential = GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${suffix}`, email, email_verified: true }));
    const { user } = await signInWithCredential(auth, credential);
    expect(user.emailVerified).toBe(true);
    await syncUserProfile(database(app), user);
    const lookup = doc(owner.db, 'userLookup', sharingEmailKey(email));
    expect((await getDocFromServer(lookup)).data()).toEqual({ uid: user.uid });

    const changedEmail = `A%/b-${suffix}@example.test`;
    const changed = database(client('changed-email').app, {
      mockUserToken: { sub: user.uid, email: changedEmail, email_verified: true },
    });
    await syncUserProfile(changed, { ...user, email: changedEmail });
    expect((await getDocFromServer(lookup)).exists()).toBe(false);
    expect((await getDocFromServer(doc(owner.db, 'userLookup', sharingEmailKey(changedEmail)))).data())
      .toEqual({ uid: user.uid });
  });

  it('claims a case-insensitive invite only with the matching verified email and only adds that user', async () => {
    const email = `invited-${suffix}@example.test`;
    const key = sharingEmailKey(email);
    const targetList = doc(owner.db, 'groceryLists', `invite-list-${suffix}`);
    const invite = (db: Firestore) => doc(db, 'pendingInvites', key, 'lists', targetList.id);
    const denied = { code: 'permission-denied' };
    await setDoc(targetList, { name: 'Invite list', ownerId: owner.uid });
    await expect(savePendingInvite(outsider.db, email, targetList.id, outsider.uid)).rejects.toMatchObject(denied);
    await expect(savePendingInvite(owner.db, email, targetList.id, outsider.uid)).rejects.toMatchObject(denied);
    await savePendingInvite(owner.db, email.toUpperCase(), targetList.id, owner.uid);
    await savePendingInvite(owner.db, email, targetList.id, owner.uid);

    const guest = await account('invited');
    const verifiedDb = (role: string, address: string) => database(client(role).app, {
      mockUserToken: { sub: guest.uid, email: address, email_verified: true },
    });
    const wrongEmail = verifiedDb('wrong-invite-email', `wrong-${suffix}@example.test`);
    const anonymous = database(client('anonymous-invite').app);
    await expect(getDocFromServer(invite(owner.db))).rejects.toMatchObject(denied);
    for (const db of [guest.db, wrongEmail, anonymous]) {
      await expect(getDocFromServer(invite(db))).rejects.toMatchObject(denied);
      await expect(deleteDoc(invite(db))).rejects.toMatchObject(denied);
    }
    await claimPendingInvites(guest.db, guest.user);
    await expect(getDocFromServer(doc(guest.db, targetList.path))).rejects.toMatchObject(denied);

    const verified = verifiedDb('verified-invite-email', email.toUpperCase());
    const guestList = doc(verified, targetList.path);
    expect((await getDocFromServer(invite(verified))).data()).toEqual({ listId: targetList.id, inviterUid: owner.uid });
    await expect(getDocFromServer(guestList)).rejects.toMatchObject(denied);
    await expect(updateDoc(guestList, { sharedWith: arrayUnion(guest.uid) })).rejects.toMatchObject(denied);
    await expect(deleteDoc(invite(verified))).rejects.toMatchObject(denied);
    const malicious = writeBatch(verified);
    malicious.update(guestList, { sharedWith: arrayUnion(guest.uid, outsider.uid) });
    malicious.delete(invite(verified));
    await expect(malicious.commit()).rejects.toMatchObject(denied);

    await claimPendingInvites(verified, { uid: guest.uid, email, emailVerified: true });
    expect((await getDocFromServer(guestList)).data()?.sharedWith).toEqual([guest.uid]);
    expect((await getDocFromServer(invite(verified))).exists()).toBe(false);
    await claimPendingInvites(verified, { uid: guest.uid, email, emailVerified: true });
  });

  it('allows an inviter or list owner to revoke a pending invite without reading it', async () => {
    const email = `revoke-invite-${suffix}@example.test`;
    const target = doc(owner.db, 'groceryLists', `revoke-invite-${suffix}`);
    const invite = (db: Firestore) => doc(db, 'pendingInvites', sharingEmailKey(email), 'lists', target.id);
    const denied = { code: 'permission-denied' };
    const verified = database(client('revoked-invite-recipient').app, {
      mockUserToken: { sub: 'revoked-invite-recipient', email, email_verified: true },
    });
    await setDoc(target, { name: 'Revoke invite list', ownerId: owner.uid, sharedWith: [recipient.uid, anotherRecipient.uid] });
    await savePendingInvite(recipient.db, email, target.id, recipient.uid);
    for (const db of [outsider.db, anotherRecipient.db]) {
      await expect(deleteDoc(invite(db))).rejects.toMatchObject(denied);
    }
    await expect(getDocFromServer(invite(recipient.db))).rejects.toMatchObject(denied);

    const ownerClaim = writeBatch(owner.db);
    ownerClaim.update(target, { sharedWith: arrayUnion(owner.uid) });
    ownerClaim.delete(invite(owner.db));
    await expect(ownerClaim.commit()).rejects.toMatchObject(denied);
    await deleteDoc(invite(owner.db));
    expect((await getDocFromServer(invite(verified))).exists()).toBe(false);

    await savePendingInvite(recipient.db, email, target.id, recipient.uid);
    await deleteDoc(invite(recipient.db));
    expect((await getDocFromServer(invite(verified))).exists()).toBe(false);
  });

  it('accepts member invitations and clears invitations to deleted lists or from removed members', async () => {
    const email = `later-invited-${suffix}@example.test`;
    const guest = { uid: `later-invited-${suffix}`, email, emailVerified: true };
    const verified = database(client('later-verified').app, {
      mockUserToken: { sub: guest.uid, email, email_verified: true },
    });
    const docs = ['live', 'deleted', 'revoked', 'existing'].map(kind => doc(owner.db, 'groceryLists', `${kind}-${suffix}`));
    for (const ref of docs) {
      await setDoc(ref, { name: ref.id, ownerId: owner.uid, sharedWith: [recipient.uid] });
      await savePendingInvite(recipient.db, email, ref.id, recipient.uid);
    }
    await deleteDoc(docs[1]);
    await updateDoc(docs[2], { sharedWith: [] });
    await updateDoc(docs[3], { sharedWith: arrayUnion(guest.uid) });
    await claimPendingInvites(verified, guest);
    expect((await getDocFromServer(doc(verified, docs[0].path))).data()?.sharedWith).toEqual([recipient.uid, guest.uid]);
    expect((await getDocFromServer(docs[2])).data()?.sharedWith).toEqual([]);
    expect((await getDocFromServer(docs[3])).data()?.sharedWith).toEqual([recipient.uid, guest.uid]);
    expect((await getDocsFromServer(collection(verified, 'pendingInvites', sharingEmailKey(email), 'lists'))).empty).toBe(true);
  });
});
