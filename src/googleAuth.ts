import { Capacitor } from "@capacitor/core";
import {
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  User,
} from "firebase/auth";
import { auth } from "./firebase";

async function nativeGoogleCredential() {
  const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId?.endsWith(".apps.googleusercontent.com")) {
    throw new Error("Google sign-in has not been configured for this Android build.");
  }

  const { SocialLogin } = await import("@capgo/capacitor-social-login");
  await SocialLogin.initialize({
    google: { webClientId, mode: "online", skipAuthOnlyAuthorizationAfterSignIn: true },
  });
  const { result } = await SocialLogin.login({ provider: "google", options: {} });
  if (result.responseType !== "online" || !result.idToken) {
    throw new Error("Google did not provide a sign-in credential.");
  }
  return GoogleAuthProvider.credential(result.idToken);
}

export async function signInWithGoogle() {
  return Capacitor.getPlatform() === "android"
    ? signInWithCredential(auth, await nativeGoogleCredential())
    : signInWithPopup(auth, new GoogleAuthProvider());
}

export async function verifyGoogleAccount(user: User) {
  return Capacitor.getPlatform() === "android"
    ? reauthenticateWithCredential(user, await nativeGoogleCredential())
    : reauthenticateWithPopup(user, new GoogleAuthProvider());
}
