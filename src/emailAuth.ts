import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  User,
} from "firebase/auth";
import { ensureUserProfile } from "./ensureUserProfile";
import { auth } from "./firebase";

export async function authenticateWithEmail(mode: "signIn" | "signUp", email: string, password: string) {
  const authenticate = mode === "signUp" ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  const { user } = await authenticate(auth, email.trim(), password);
  if (!user.emailVerified) {
    if (mode === "signUp") await sendEmailVerification(user);
    return;
  }
  try {
    await ensureUserProfile(user);
  } catch (error) {
    if (auth.currentUser?.uid === user.uid) await signOut(auth);
    throw error;
  }
}

export async function completeEmailVerification(user: User) {
  await user.reload();
  if (!user.emailVerified) return false;
  await user.getIdToken(true);
  await ensureUserProfile(user);
  return true;
}

export async function requestPasswordReset(email: string) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    if (!(error instanceof FirebaseError) || error.code !== "auth/user-not-found") throw error;
  }
}
