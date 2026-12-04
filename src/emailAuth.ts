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

const profilePublications = new WeakMap<User, Promise<void>>();

export function isEmailPasswordUser(user: User) {
  return user.providerData.some(provider => provider.providerId === "password");
}

function publishVerifiedEmailProfile(user: User, refreshToken: boolean) {
  const existing = profilePublications.get(user);
  if (existing) return existing;

  const publication = (async () => {
    if (refreshToken) await user.getIdToken(true);
    await ensureUserProfile(user);
  })().finally(() => profilePublications.delete(user));
  profilePublications.set(user, publication);
  return publication;
}

export async function restoreVerifiedEmailProfile(user: User) {
  if (user.emailVerified && isEmailPasswordUser(user)) {
    await publishVerifiedEmailProfile(user, true);
  }
}

export async function authenticateWithEmail(mode: "signIn" | "signUp", email: string, password: string) {
  const authenticate = mode === "signUp" ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  const { user } = await authenticate(auth, email.trim(), password);
  if (!user.emailVerified) {
    if (mode === "signUp") await sendEmailVerification(user);
    return;
  }
  try {
    await publishVerifiedEmailProfile(user, false);
  } catch (error) {
    if (auth.currentUser?.uid === user.uid) await signOut(auth);
    throw error;
  }
}

export async function completeEmailVerification(user: User) {
  await user.reload();
  if (!user.emailVerified) return false;
  await publishVerifiedEmailProfile(user, true);
  return true;
}

export async function requestPasswordReset(email: string) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    if (!(error instanceof FirebaseError) || error.code !== "auth/user-not-found") throw error;
  }
}
