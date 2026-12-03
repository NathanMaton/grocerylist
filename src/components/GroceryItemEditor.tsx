import { FormEvent, useState } from 'react';
import { GroceryItem } from '../types/groceryTypes';

type Details = Pick<GroceryItem, 'name' | 'quantity' | 'unit' | 'note'>;

export default function GroceryItemEditor({ item, onSave, onCancel }: {
  item: GroceryItem;
  onSave: (details: Details) => Promise<void>;
  onCancel: () => void;
}) {
  const [details, setDetails] = useState({
    name: item.name, quantity: item.quantity ?? '', unit: item.unit ?? '', note: item.note ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { name, quantity, unit, note } = details;
    if (!name.trim()) {
      setError('Enter an item name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ name: name.trim(), quantity: quantity.trim(), unit: unit.trim(), note: note.trim() });
    } catch {
      setError('Could not save this item. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-2 rounded bg-blue-50 p-3">
      {(Object.keys(details) as (keyof typeof details)[]).map(field => (
        <label key={field} className={field === 'name' || field === 'note' ? 'col-span-2' : ''}>
          <span className="text-sm capitalize">{field}</span>
          <input
            className="block w-full rounded border p-2"
            value={details[field]}
            onChange={event => setDetails({ ...details, [field]: event.target.value })}
          />
        </label>
      ))}
      {error && <p role="alert" className="col-span-2 text-sm text-red-700">{error}</p>}
      <div className="col-span-2 flex gap-2">
        <button type="submit" disabled={saving} className="rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50">Save item</button>
        <button type="button" disabled={saving} onClick={onCancel} className="rounded border bg-white px-3 py-2">Cancel</button>
      </div>
    </form>
  );
}
