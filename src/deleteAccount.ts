import { deleteUser, EmailAuthProvider, reauthenticateWithCredential, User } from "firebase/auth";
import {
  arrayRemove,
  collection,
  DocumentReference,
  getDocsFromServer,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { deleteObject, ref } from "firebase/storage";
import { auth, db, storage } from "./firebase";
import { verifyGoogleAccount } from "./googleAuth";
import { deleteUserProfile } from "./userLookup";

function ensureSameUser(user: User) {
  if (auth.currentUser?.uid !== user.uid) {
    throw new Error("The signed-in account changed.");
  }
}

async function deleteDocuments(user: User, documents: DocumentReference[]) {
  for (let offset = 0; offset < documents.length; offset += 500) {
    ensureSameUser(user);
    const batch = writeBatch(db);
    for (const document of documents.slice(offset, offset + 500)) {
      batch.delete(document);
    }
    await batch.commit();
  }
}

export async function deleteAccount(user: User, password?: string) {
  if (password !== undefined && user.email) {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  } else {
    await verifyGoogleAccount(user);
  }
  ensureSameUser(user);

  const [lists, sharedLists, posts] = await Promise.all([
    getDocsFromServer(query(collection(db, "groceryLists"), where("ownerId", "==", user.uid))),
    getDocsFromServer(query(collection(db, "groceryLists"), where("sharedWith", "array-contains", user.uid))),
    getDocsFromServer(query(collection(db, "posts"), where("userId", "==", user.uid))),
  ]);
  const items = await Promise.all(lists.docs.map(list =>
    getDocsFromServer(query(collection(db, "groceryItems"), where("listId", "==", list.id)))
  ));

  const ownedListIds = new Set(lists.docs.map(list => list.id));
  const memberships = sharedLists.docs.filter(list => !ownedListIds.has(list.id));
  for (let offset = 0; offset < memberships.length; offset += 500) {
    ensureSameUser(user);
    const batch = writeBatch(db);
    for (const list of memberships.slice(offset, offset + 500)) {
      batch.update(list.ref, { sharedWith: arrayRemove(user.uid) });
    }
    await batch.commit();
  }

  for (const post of posts.docs) {
    const imageUrl = post.data().imageUrl;
    if (typeof imageUrl !== "string" || !imageUrl) continue;
    const image = ref(storage, imageUrl);
    const [directory, owner] = image.fullPath.split("/");
    if (image.bucket !== ref(storage).bucket || directory !== "posts" ||
        (owner !== user.uid && owner !== post.id)) {
      throw new Error("An unexpected post image needs to be removed by support.");
    }
    ensureSameUser(user);
    await deleteObject(image).catch((error) => {
      if (error.code !== "storage/object-not-found") throw error;
    });
  }

  // Firestore rules read the parent list to authorize each item deletion.
  for (const snapshot of items) {
    await deleteDocuments(user, snapshot.docs.map(item => item.ref));
  }
  await deleteDocuments(user, [...lists.docs, ...posts.docs].map(document => document.ref));
  ensureSameUser(user);
  await deleteUserProfile(db, user.uid);
  ensureSameUser(user);
  await deleteUser(user);
}
