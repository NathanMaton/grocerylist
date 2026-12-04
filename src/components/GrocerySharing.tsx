import { FormEvent, useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, doc, getDocFromServer, onSnapshot, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { GroceryListData } from '../types/groceryTypes';
import { sharingEmailKey } from '../userLookup';

export default function GrocerySharing({ list }: { list: GroceryListData }) {
  const [email, setEmail] = useState('');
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
    try {
      const match = await getDocFromServer(doc(db, 'userLookup', sharingEmailKey(address)));
      const recipient = match.data()?.uid;
      if (typeof recipient !== 'string' || !recipient) {
        setMessage({ text: 'User not found. Check the email and ask them to verify it and sign in.', error: true });
      } else if (recipient === list.ownerId) {
        setMessage({ text: 'This person already has access to the list.' });
      } else {
        const alreadyShared = list.sharedWith.includes(recipient);
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', list.ownerId), { sharingLabels: { [recipient]: address } }, { merge: true });
        if (!alreadyShared) batch.update(doc(db, 'groceryLists', list.id), { sharedWith: arrayUnion(recipient) });
        await batch.commit();
        setEmail('');
        setMessage({ text: alreadyShared ? 'This person already has access to the list.' : 'List shared.' });
      }
    } catch {
      setMessage({ text: 'Could not share this list. Please try again.', error: true });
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
          onChange={event => setEmail(event.target.value)}
          className="min-w-0 flex-1 rounded-l border p-2"
          placeholder="Email to share with"
        />
        <button type="submit" disabled={busy} className="rounded-r bg-green-700 p-2 text-white disabled:opacity-50">Share</button>
      </form>
      {message && <p role={message.error ? 'alert' : 'status'} className={`mt-2 text-sm ${message.error ? 'text-red-700' : 'text-green-800'}`}>{message.text}</p>}
    </section>
  );
}
