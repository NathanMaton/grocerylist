import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authenticateWithEmail, requestPasswordReset } from "../emailAuth";

const emailActions = {
  signIn: {
    submit: "Sign in",
    pending: "Signing in…",
    error: "Could not sign in with email. Check your details and try again.",
  },
  signUp: {
    submit: "Create account",
    pending: "Creating account…",
    error: "Could not create your account. Check your email and password, or try signing in if you already have an account.",
  },
  reset: {
    submit: "Send password reset link",
    pending: "Sending…",
    error: "Could not request a password reset. Check your email and try again.",
  },
};

type EmailMode = keyof typeof emailActions;

const EmailSignIn: React.FC = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<EmailMode | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const changeMode = (nextMode: EmailMode) => {
    setMode(nextMode);
    setPassword("");
    setError("");
    setMessage("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mode || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "reset") {
        await requestPasswordReset(email);
        setMessage("If an account exists for that email address, you'll receive a password reset link. Check your inbox and spam folder.");
      } else {
        await authenticateWithEmail(mode, email, password);
        navigate("/", { replace: true });
      }
    } catch {
      setError(emailActions[mode].error);
    } finally {
      setPassword("");
      setBusy(false);
    }
  };

  return mode ? (
    <form onSubmit={submit} className="mt-4 flex w-full flex-col gap-2">
      <h3 className="font-semibold">{mode === "reset" ? "Reset password" : mode === "signUp" ? "Create an email account" : "Sign in with email"}</h3>
      <label>
        Email
        <input className="block w-full rounded border p-2" type="email" autoComplete="username" required disabled={busy}
          value={email} onChange={event => setEmail(event.target.value)} />
      </label>
      {mode !== "reset" && (
        <label>
          {mode === "signUp" ? "Password (at least 6 characters)" : "Password"}
          <input className="block w-full rounded border p-2" type="password" required disabled={busy}
            autoComplete={mode === "signUp" ? "new-password" : "current-password"}
            minLength={mode === "signUp" ? 6 : undefined}
            value={password} onChange={event => setPassword(event.target.value)} />
        </label>
      )}
      <button type="submit" disabled={busy} className="rounded bg-blue-600 p-2 font-semibold text-white">
        {busy ? emailActions[mode].pending : emailActions[mode].submit}
      </button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {message && <p role="status">{message}</p>}
      {mode !== "signIn" && (
        <button type="button" disabled={busy} onClick={() => changeMode("signIn")} className="p-1 text-sm text-blue-700 underline">
          Back to sign in
        </button>
      )}
      {mode === "signIn" && (
        <>
          <button type="button" disabled={busy} onClick={() => changeMode("signUp")} className="p-1 text-sm text-blue-700 underline">
            Create account
          </button>
          <button type="button" disabled={busy} onClick={() => changeMode("reset")} className="p-1 text-sm text-blue-700 underline">
            Forgot password?
          </button>
        </>
      )}
    </form>
  ) : (
    <button type="button" onClick={() => changeMode("signIn")} className="mt-3 text-sm text-blue-700 underline">
      Sign in with email
    </button>
  );
};

export default EmailSignIn;
