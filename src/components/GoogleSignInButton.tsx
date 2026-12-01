import React, { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { auth, db } from "../firebase";
import { signInWithGoogle } from "../googleAuth";

const GoogleSignInButton: React.FC<{ className: string }> = ({ className }) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError("");
    try {
      const { user } = await signInWithGoogle();
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);
      if (!userDoc.exists()) {
        await setDoc(userDocRef, {
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          lastListId: null,
        });
      }
      navigate("/");
    } catch {
      const isUnconfigured = Capacitor.getPlatform() === "android" &&
        !import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID?.endsWith(".apps.googleusercontent.com");
      setError(isUnconfigured
        ? "Google sign-in is not configured for this Android build."
        : "Could not sign in with Google. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button onClick={handleGoogleSignIn} disabled={busy} className={className}>
        <img
          src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
          alt=""
          className="w-6 h-6 mr-2"
        />
        {busy ? "Signing in…" : "Sign in with Google"}
      </button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </>
  );
};

export default GoogleSignInButton;
