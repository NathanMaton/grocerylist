import React, { useState } from "react";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { auth } from "../firebase";
import { ensureUserProfile } from "../ensureUserProfile";

const EmailSignIn: React.FC = () => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
      try {
        await ensureUserProfile(user);
      } catch (error) {
        if (auth.currentUser?.uid === user.uid) await signOut(auth);
        throw error;
      }
      navigate("/", { replace: true });
    } catch {
      setError("Could not sign in with email. Check your details and try again.");
    } finally {
      setPassword("");
      setBusy(false);
    }
  };

  return visible ? (
    <form onSubmit={signIn} className="mt-4 flex w-full flex-col gap-2">
      <label>
        Email
        <input className="block w-full rounded border p-2" type="email" autoComplete="username" required
          value={email} onChange={event => setEmail(event.target.value)} />
      </label>
      <label>
        Password
        <input className="block w-full rounded border p-2" type="password" autoComplete="current-password" required
          value={password} onChange={event => setPassword(event.target.value)} />
      </label>
      <button type="submit" disabled={busy} className="rounded bg-blue-600 p-2 font-semibold text-white">
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </form>
  ) : (
    <button type="button" onClick={() => setVisible(true)} className="mt-3 text-sm text-blue-700 underline">
      Sign in with email
    </button>
  );
};

export default EmailSignIn;
