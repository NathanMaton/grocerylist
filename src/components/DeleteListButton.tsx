import { useState } from 'react';
import { Trash2 } from 'lucide-react';

export default function DeleteListButton({ name, onDelete }: { name: string; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const remove = async () => {
    setDeleting(true);
    setError('');
    try {
      await onDelete();
    } catch {
      setError('Failed to delete list. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return confirming ? (
    <div className="w-full rounded border border-red-200 p-2 text-sm">
      <p>Delete “{name}”?</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={deleting} onClick={remove} className="rounded bg-red-700 px-3 py-2 text-white disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete list'}</button>
        <button type="button" disabled={deleting} onClick={() => { setConfirming(false); setError(''); }} className="rounded border px-3 py-2">Cancel</button>
      </div>
    </div>
  ) : <button type="button" onClick={() => setConfirming(true)} aria-label={`Delete ${name}`} className="p-2 text-red-600 hover:text-red-700"><Trash2 size={20} /></button>;
}
