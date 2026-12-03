import { FormEvent, useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { GroceryListData } from '../types/groceryTypes';

export default function GrocerySharing({ list, uid }: { list: GroceryListData; uid: string }) {
  const [email, setEmail] = useState('');
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const canUnshare = list.ownerId === uid;
  const recipients = JSON.stringify(list.sharedWith);

  useEffect(() => {
    let active = true;
    const ids: string[] = JSON.parse(recipients);
    for (const id of ids) {
      void getDoc(doc(db, 'users', id)).then(snapshot => {
        const address = snapshot.data()?.email;
        if (active && typeof address === 'string' && address.trim()) {
          setLabels(previous => ({ ...previous, [id]: address }));
        }
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [recipients]);

  const share = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const matches = await getDocs(query(collection(db, 'users'), where('email', '==', address)));
      const recipient = matches.docs[0];
      if (!recipient) {
        setMessage({ text: 'User not found. Check the email and make sure they have signed in before.', error: true });
      } else if (recipient.id === list.ownerId || list.sharedWith.includes(recipient.id)) {
        setMessage({ text: 'This person already has access to the list.' });
      } else {
        await updateDoc(doc(db, 'groceryLists', list.id), { sharedWith: arrayUnion(recipient.id) });
        setLabels(previous => ({ ...previous, [recipient.id]: address }));
        setEmail('');
        setMessage({ text: 'List shared.' });
      }
    } catch {
      setMessage({ text: 'Could not share this list. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const unshare = async (recipient: string) => {
    if (!canUnshare) return;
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
            const label = labels[id] ?? (id === uid ? 'You' : `Shared member ${index + 1}`);
            return (
              <li key={id} className="flex items-center justify-between gap-2 border-b py-2">
                <span className="min-w-0 break-all">{label}</span>
                {canUnshare && <button type="button" disabled={busy} onClick={() => unshare(id)} aria-label={`Unshare with ${label}`} className="rounded border px-2 py-1 text-sm text-red-700 disabled:opacity-50">Unshare</button>}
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
