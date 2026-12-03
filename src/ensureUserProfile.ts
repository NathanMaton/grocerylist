import { User } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export async function ensureUserProfile(user: User) {
  const profile = doc(db, "users", user.uid);
  if (!(await getDoc(profile)).exists()) {
    await setDoc(profile, {
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      lastListId: null,
    });
  }
}
