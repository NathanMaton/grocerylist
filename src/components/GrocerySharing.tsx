import { FormEvent, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { arrayRemove, arrayUnion, doc, getDocFromServer, onSnapshot, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { savePendingInvite } from '../pendingInvites';
import { reviewAfterSharedList } from '../playStore';
import { GroceryListData } from '../types/groceryTypes';
import { sharingEmailKey } from '../userLookup';

const inviteText = 'I shared our grocery list with you on Out of Broccoli: https://play.google.com/store/apps/details?id=com.nathanmaton.grocerylist&referrer=utm_source%3Dinvite';

export default function GrocerySharing({ list }: { list: GroceryListData }) {
  const [email, setEmail] = useState('');
  const [inviteEmail, setInviteEmail] = useState<string>();
  const [showInviteText, setShowInviteText] = useState(false);
  const [labels, setLabels] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  useEffect(() => onSnapshot(doc(db, 'users', list.ownerId), snapshot => {
    setLabels(snapshot.data()?.sharingLabels ?? {});
  }, () => setLabels({})), [list.ownerId]);

  const share = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;
    setBusy(true);
    setMessage(undefined);
    setInviteEmail(undefined);
    setShowInviteText(false);
    try {
      const match = await getDocFromServer(doc(db, 'userLookup', sharingEmailKey(address)));
      const recipient = match.data()?.uid;
      if (typeof recipient !== 'string' || !recipient) {
        setInviteEmail(address);
      } else if (recipient === list.ownerId) {
        setMessage({ text: 'This person already has access to the list.' });
      } else {
        const alreadyShared = list.sharedWith.includes(recipient);
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', list.ownerId), { sharingLabels: { [recipient]: address } }, { merge: true });
        if (!alreadyShared) batch.update(doc(db, 'groceryLists', list.id), { sharedWith: arrayUnion(recipient) });
        await batch.commit();
        if (!alreadyShared) reviewAfterSharedList();
        setEmail('');
        setMessage({ text: alreadyShared ? 'This person already has access to the list.' : 'List shared.' });
      }
    } catch {
      setMessage({ text: 'Could not share this list. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const invite = async () => {
    const inviter = auth.currentUser;
    if (!inviteEmail || !inviter) return;
    setBusy(true);
    setMessage(undefined);
    const options = { text: inviteText };
    const nativeShare = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Share');
    const shareOnWeb = !nativeShare && navigator.share
      ? navigator.share(options).then(() => true, () => false)
      : Promise.resolve(false);
    try {
      await savePendingInvite(db, inviteEmail, list.id, inviter.uid);
      const shared = nativeShare
        ? await Share.share(options).then(() => true, () => false)
        : await shareOnWeb;
      reviewAfterSharedList();
      setEmail('');
      setInviteEmail(undefined);
      setShowInviteText(!shared);
      setMessage({ text: `Invite saved for ${inviteEmail}.` });
    } catch {
      setMessage({ text: 'Could not save the invite. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const unshare = async (recipient: string) => {
    setBusy(true);
    setMessage(undefined);
    try {
      await updateDoc(doc(db, 'groceryLists', list.id), { sharedWith: arrayRemove(recipient) });
      setMessage({ text: 'List access removed.' });
    } catch {
      setMessage({ text: 'Could not remove access. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 border-t pt-4" aria-labelledby="sharing-heading">
      <h3 className="mb-2 text-lg font-semibold" id="sharing-heading">Shared with</h3>
      {list.sharedWith.length ? (
        <ul className="mb-3">
          {list.sharedWith.map((id, index) => {
            const address = labels[id];
            const label = typeof address === 'string' && address ? address : `Shared member ${index + 1}`;
            return (
              <li key={id} className="flex items-center justify-between gap-2 border-b py-2">
                <span className="min-w-0 break-all">{label}</span>
                <button type="button" disabled={busy} onClick={() => unshare(id)} aria-label={`Unshare with ${label}`} className="rounded border px-2 py-1 text-sm text-red-700 disabled:opacity-50">Unshare</button>
              </li>
            );
          })}
        </ul>
      ) : <p className="mb-3 text-sm text-gray-600">This list is not shared with anyone.</p>}
      <form onSubmit={share} className="flex" aria-label="Share list">
        <input
          type="email"
          aria-label="Email to share with"
          required
          value={email}
          disabled={busy}
          onChange={event => {
            setEmail(event.target.value);
            setInviteEmail(undefined);
            setShowInviteText(false);
          }}
          className="min-w-0 flex-1 rounded-l border p-2"
          placeholder="Email to share with"
        />
        <button type="submit" disabled={busy} className="rounded-r bg-green-700 p-2 text-white disabled:opacity-50">Share</button>
      </form>
      {inviteEmail && <div className="mt-2 text-sm">
        <p>This email isn't registered for sharing yet.</p>
        <button type="button" disabled={busy} onClick={invite} className="mt-2 rounded bg-green-700 px-3 py-2 text-white disabled:opacity-50">Invite them</button>
      </div>}
      {showInviteText && <textarea className="mt-2 w-full rounded border p-2 text-sm" aria-label="Copy invitation message" readOnly rows={4} value={inviteText} />}
      {message && <p role={message.error ? 'alert' : 'status'} className={`mt-2 text-sm ${message.error ? 'text-red-700' : 'text-green-800'}`}>{message.text}</p>}
    </section>
  );
}
