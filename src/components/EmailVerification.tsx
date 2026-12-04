import { useState } from "react";
import { sendEmailVerification, User } from "firebase/auth";
import { completeEmailVerification } from "../emailAuth";

export default function EmailVerification({ user }: { user: User }) {
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  const handleVerification = async (action: "check" | "resend") => {
    setBusy(true);
    setMessage(undefined);
    try {
      if (action === "resend") {
        await sendEmailVerification(user);
        setMessage({ text: "Verification link sent. Check your inbox and spam folder." });
      } else if (await completeEmailVerification(user)) {
        setVerified(true);
      } else {
        setMessage({ text: "Your email isn't verified yet. Open the link in your inbox and try again." });
      }
    } catch {
      setMessage({
        text: action === "resend" ? "Could not send a verification link. Try again later." : "Could not check verification. Try again.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="email-verification" className="rounded border bg-blue-50 p-4">
      <h2 id="email-verification" className="font-semibold">{verified ? "Email verified" : "Verify your email"}</h2>
      {verified ? (
        <p role="status">People can now share grocery lists with you by email.</p>
      ) : (
        <>
          <p>Open the verification link sent to {user.email} so people can share grocery lists with you.</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            <button type="button" className="text-blue-700 underline" disabled={busy} onClick={() => handleVerification("resend")}>
              Resend verification email
            </button>
            <button type="button" className="text-blue-700 underline" disabled={busy} onClick={() => handleVerification("check")}>
              I've verified my email
            </button>
          </div>
          {message && <p role={message.error ? "alert" : "status"} className={message.error ? "text-red-700" : undefined}>{message.text}</p>}
        </>
      )}
    </section>
  );
}
