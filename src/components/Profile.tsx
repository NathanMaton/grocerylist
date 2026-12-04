import React, { useState } from "react";
import { User } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import NavigationMenu from "./NavigationMenu";
import { deleteAccount } from "../deleteAccount";

const Profile: React.FC<{ user: User }> = ({ user }) => {
  const [confirmDeletion, setConfirmDeletion] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState("");
  const navigate = useNavigate();
  const verifyWithPassword = user.providerData.some(provider => provider.providerId === "password") &&
    !user.providerData.some(provider => provider.providerId === "google.com");

  const handleDeleteAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (deleting || (verifyWithPassword && !deletionPassword)) return;
    setDeletionError("");
    setDeleting(true);
    try {
      await deleteAccount(user, verifyWithPassword ? deletionPassword : undefined);
      navigate("/", { replace: true });
    } catch {
      setDeletionError("We could not finish deleting your account. Try again or contact support.");
      setDeleting(false);
    } finally {
      setDeletionPassword("");
    }
  };

  return (
    <div className="profile p-4 max-w-2xl mx-auto">
      <NavigationMenu />
      <h1 className="text-2xl font-bold mb-6">My Profile</h1>
      <section className="mb-6 rounded border p-4" aria-labelledby="account-heading">
        <h2 id="account-heading" className="text-lg font-semibold">Account</h2>
        {confirmDeletion ? (
          <form onSubmit={handleDeleteAccount}>
            <p className="my-2">This permanently deletes your Out of Broccoli account and its data, including lists you own and their items. Lists owned by others are not deleted. {verifyWithPassword ? "Enter your password to verify your account first." : "You will be asked to verify your Google account first."}</p>
            {verifyWithPassword && <label className="my-2 block">
              Password
              <input type="password" autoComplete="current-password" required value={deletionPassword}
                onChange={event => setDeletionPassword(event.target.value)} className="ml-2 rounded border p-2" />
            </label>}
            <button type="button" onClick={() => { setDeletionPassword(""); setConfirmDeletion(false); }} disabled={deleting} className="mr-3 p-2">
              Cancel
            </button>
            <button type="submit" disabled={deleting} className="rounded bg-red-700 p-2 text-white">
              {deleting ? "Deleting…" : "Verify and delete permanently"}
            </button>
            {deletionError && <p role="alert" className="mt-2 text-red-700">{deletionError}</p>}
          </form>
        ) : (
          <button type="button" onClick={() => { setDeletionError(""); setConfirmDeletion(true); }} className="py-2 text-red-700">
            Delete account
          </button>
        )}
      </section>
    </div>
  );
};

export default Profile;
