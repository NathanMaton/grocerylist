import { FormEvent, useEffect, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Edit, PlusCircle, Trash2, X } from 'lucide-react';
import { auth, db } from '../firebase';
import { staples } from '../groceryCatalog';
import { findSuggestions, frequentItems, missingStaples, parseItem, readHistory, recordHistory, saveHistory } from '../groceryEntry';
import { groceryListAccess } from '../groceryListAccess';
import { formatListForShare, shareListText } from '../groceryListShare';
import { clearLastListIfCurrent } from '../lastGroceryList';
import { reviewAfterCompletedTrip, reviewAfterSharedList } from '../playStore';
import { GroceryItem, GroceryListData } from '../types/groceryTypes';
import GroceryItemEditor from './GroceryItemEditor';
import GrocerySharing from './GrocerySharing';
import GroceryCapture from './GroceryCapture';

type ItemDetails = Pick<GroceryItem, 'name' | 'quantity' | 'unit' | 'note'>;
type Notice = { text: string; error?: boolean };
const historyStorage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
};

function ListScreen({ listId, uid }: { listId: string; uid: string }) {
  const navigate = useNavigate();
  const creation = useRef<ReturnType<typeof addDoc>>();
  const queuedItems = useRef(new Map<string, GroceryItem>());
  const [list, setList] = useState<GroceryListData>();
  const [loadError, setLoadError] = useState('');
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [itemsReady, setItemsReady] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [history, setHistory] = useState(() => readHistory(historyStorage, uid));
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [editingItem, setEditingItem] = useState<string>();
  const [newListName, setNewListName] = useState<string>();
  const [renaming, setRenaming] = useState(false);
  const [sendingList, setSendingList] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const isOwner = !!list && groceryListAccess(list, uid) === 'owner';

  useEffect(() => {
    if (listId === 'new') {
      let active = true;
      creation.current ??= addDoc(collection(db, 'groceryLists'), {
        name: 'New Grocery List', ownerId: uid, createdAt: new Date(), sharedWith: [],
      });
      creation.current.then(ref => {
        if (active) navigate(`/grocery-list/${ref.id}`, { replace: true });
      }).catch(() => {
        if (active) setLoadError('Could not create the grocery list. Please try again.');
      });
      return () => { active = false; };
    }
    let active = true;
    let leaving = false;
    const leaveUnavailableList = async () => {
      if (leaving) return;
      leaving = true;
      setList(undefined);
      setLoadError('');
      try {
        await clearLastListIfCurrent(db, uid, listId);
      } catch {
        // A profile write failure should not leave the user on an inaccessible list.
      } finally {
        if (active) navigate('/my-lists', { replace: true });
      }
    };
    const unsubscribe = onSnapshot(doc(db, 'groceryLists', listId), { includeMetadataChanges: true }, snapshot => {
      if (leaving) return;
      if (!snapshot.exists()) {
        setList(undefined);
        if (!snapshot.metadata.fromCache) void leaveUnavailableList();
        else setLoadError('Could not open this list from the cache. Reconnect to try again.');
        return;
      }
      const data = snapshot.data() as GroceryListData;
      const sharedWith = data.sharedWith ?? [];
      if (!groceryListAccess(data, uid)) {
        setList(undefined);
        if (!snapshot.metadata.fromCache) void leaveUnavailableList();
        else setLoadError('Could not verify access to this list from the cache. Reconnect to try again.');
        return;
      }
      setLoadError('');
      setList({ ...data, id: snapshot.id, sharedWith });
    }, error => {
      if (error.code === 'permission-denied' || error.code === 'not-found') {
        void leaveUnavailableList();
      } else {
        setList(undefined);
        setLoadError('Could not open this list. Check that you still have access and try again.');
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [listId, uid, navigate]);

  useEffect(() => {
    if (!list?.id) return;
    void updateDoc(doc(db, 'users', uid), { lastListId: list.id }).catch(() => {});
    const itemsQuery = query(collection(db, 'groceryItems'), where('listId', '==', list.id));
    return onSnapshot(itemsQuery, snapshot => {
      for (const item of snapshot.docs) queuedItems.current.delete(item.id);
      setItems(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as GroceryItem));
      setItemsReady(true);
    }, () => {
      setItemsReady(false);
      setNotice({ text: 'Could not load the items in this list.', error: true });
    });
  }, [list?.id, uid]);

  const addItems = (details: ItemDetails[]) => {
    if (!list || !details.length) return false;
    const ids: string[] = [];
    const reportFailure = () => {
      for (const id of ids) queuedItems.current.delete(id);
      const text = details.length === 1 ? `Could not add ${details[0].name}. Please try again.` : 'Could not add items. Please try again.';
      setNotice({ text, error: true });
    };
    try {
      const batch = writeBatch(db);
      for (const item of details) {
        const ref = doc(collection(db, 'groceryItems'));
        const data = { ...item, checked: false };
        batch.set(ref, { ...data, listId: list.id });
        ids.push(ref.id);
        queuedItems.current.set(ref.id, { ...data, id: ref.id });
      }
      void batch.commit().catch(reportFailure);
      const updatedHistory = recordHistory(history, details.map(item => item.name));
      setHistory(updatedHistory);
      saveHistory(historyStorage, uid, updatedHistory);
      setNotice({ text: details.length === 1 ? `Added ${details[0].name} to this list.` : `Added ${details.length} items to this list.` });
      return true;
    } catch {
      reportFailure();
      return false;
    }
  };

  const submitItem = (event: FormEvent) => {
    event.preventDefault();
    if (!newItem.trim()) {
      setNotice({ text: 'Enter an item to add.', error: true });
      return;
    }
    if (addItems([parseItem(newItem)])) {
      setNewItem('');
      setShowSuggestions(false);
    }
  };

  const addStaples = (names: readonly string[]) => {
    const missing = missingStaples(names, [...items, ...queuedItems.current.values()]);
    if (!missing.length) {
      setNotice({ text: 'All of these items are already on your To Buy list.' });
      return;
    }
    addItems(missing.map(name => ({ name })));
  };

  const saveItem = async (id: string, details: ItemDetails) => {
    if (!isOwner) return;
    await updateDoc(doc(db, 'groceryItems', id), {
      name: details.name,
      quantity: details.quantity || deleteField(),
      unit: details.unit || deleteField(),
      note: details.note || deleteField(),
    });
    setEditingItem(undefined);
  };

  const changeItem = async (item: GroceryItem, remove = false) => {
    if (remove && !isOwner) return;
    const completesTrip = !remove && !item.checked && items.every(other => other.id === item.id || other.checked);
    try {
      const itemRef = doc(db, 'groceryItems', item.id);
      if (remove) await deleteDoc(itemRef);
      else {
        const update = updateDoc(itemRef, { checked: !item.checked });
        if (completesTrip) reviewAfterCompletedTrip();
        await update;
      }
    } catch {
      setNotice({ text: remove ? 'Could not remove the item.' : 'Could not update the item.', error: true });
    }
  };

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (!list || !isOwner) return;
    if (!newListName?.trim()) {
      setNotice({ text: 'Enter a list name.', error: true });
      return;
    }
    setRenaming(true);
    try {
      await updateDoc(doc(db, 'groceryLists', list.id), { name: newListName.trim() });
      setNewListName(undefined);
      setNotice({ text: 'List name updated.' });
    } catch {
      setNotice({ text: 'Could not update the list name. Please try again.', error: true });
    } finally {
      setRenaming(false);
    }
  };

  const shareText = list && itemsReady ? formatListForShare(list.name, items) : '';
  const sendList = async () => {
    if (!shareText || sendingList) return;
    setSendingList(true);
    setNotice(undefined);
    try {
      const result = await shareListText(shareText);
      if (result === 'shared' || result === 'copied') reviewAfterSharedList();
      if (result === 'copied') {
        setNotice({ text: 'List copied to clipboard.' });
      }
    } catch {
      setNotice({ text: 'Could not send the list. Please try again.', error: true });
    } finally {
      setSendingList(false);
    }
  };

  const renderItems = (checked: boolean) => {
    const section = items.filter(item => item.checked === checked);
    if (!section.length) return <p className="text-sm text-gray-600">{checked ? 'Nothing checked off yet.' : 'Nothing to buy yet.'}</p>;
    return (
      <ul>
        {section.map(item => {
          const itemLabel = (
            <>
              <span className={item.checked ? 'line-through' : ''}>{item.name}</span>
              {(item.quantity || item.unit) && <span className="ml-2 text-sm text-gray-600">{[item.quantity, item.unit].filter(Boolean).join(' ')}</span>}
              {item.note && <span className="block text-sm text-gray-600">{item.note}</span>}
            </>
          );
          return (
            <li key={item.id} className="border-b py-1">
              {isOwner && editingItem === item.id ? (
                <GroceryItemEditor item={item} onSave={details => saveItem(item.id, details)} onCancel={() => setEditingItem(undefined)} />
              ) : (
                <div className="flex items-center gap-1">
                  {isOwner ? (
                    <button type="button" onClick={() => setEditingItem(item.id)} aria-label={`Edit ${item.name}`} className="min-w-0 flex-1 break-words p-2 text-left">{itemLabel}</button>
                  ) : (
                    <div className="min-w-0 flex-1 break-words p-2 text-left">{itemLabel}</div>
                  )}
                  <button type="button" onClick={() => changeItem(item)} className="p-2" aria-label={`${checked ? 'Uncheck' : 'Check off'} ${item.name}`}>
                    {checked ? <X size={20} /> : <Check size={20} />}
                  </button>
                  {isOwner && <button type="button" onClick={() => changeItem(item, true)} className="p-2" aria-label={`Remove ${item.name}`}>
                    <Trash2 size={20} />
                  </button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  const suggestions = showSuggestions ? findSuggestions(newItem, history) : [];
  const frequent = frequentItems(history);
  const writeDisabled = !itemsReady;

  return (
    <div className="mx-auto max-w-md p-4">
      {loadError ? (
        <>
          <p role="alert" className="text-red-700">{loadError}</p>
          <button type="button" className="mt-4 rounded bg-blue-600 p-2 text-white" onClick={() => navigate('/my-lists')}>Back to My Lists</button>
        </>
      ) : !list ? <p role="status">Loading list…</p> : (
        <>
          <div className="mb-6 flex items-center justify-between gap-2">
            {isOwner && newListName !== undefined ? (
              <form onSubmit={saveName} className="flex flex-wrap gap-2">
                <input aria-label="List name" value={newListName} onChange={event => setNewListName(event.target.value)} className="min-w-0 flex-1 rounded border p-2" />
                <button type="submit" disabled={renaming} className="rounded bg-blue-600 px-3 text-white">Save</button>
                <button type="button" disabled={renaming} onClick={() => setNewListName(undefined)} className="rounded border px-3">Cancel</button>
              </form>
            ) : (
              <>
                <h2 className="min-w-0 break-words text-2xl font-bold">{list.name}</h2>
                {isOwner && <button type="button" onClick={() => setNewListName(list.name)} aria-label="Rename list" className="rounded bg-blue-600 p-2 text-white"><Edit size={20} /></button>}
              </>
            )}
          </div>
          <div onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setShowSuggestions(false);
          }}>
            <form onSubmit={submitItem} className="flex" aria-label="Add grocery item">
              <input
                aria-label="New item"
                autoComplete="off"
                value={newItem}
                onFocus={() => setShowSuggestions(true)}
                onChange={event => { setNewItem(event.target.value); setShowSuggestions(true); }}
                onKeyDown={event => { if (event.key === 'Escape') setShowSuggestions(false); }}
                className="min-w-0 flex-1 rounded-l border p-2"
                placeholder="Add an item (e.g. 2 lb apples)"
              />
              <button type="submit" disabled={writeDisabled} aria-label="Add item" className="rounded-r bg-blue-600 p-2 text-white disabled:opacity-50"><PlusCircle size={24} /></button>
            </form>
            {!!suggestions.length && (
              <ul aria-label="Suggested items" className="rounded border bg-white">
                {suggestions.map(({ name, category }) => (
                  <li key={name} className="border-b last:border-b-0">
                    <button type="button" disabled={writeDisabled} onMouseDown={event => event.preventDefault()} className="flex w-full justify-between gap-2 p-2 text-left hover:bg-blue-50" onClick={() => {
                      if (addItems([{ ...parseItem(newItem), name }])) {
                        setNewItem('');
                        setShowSuggestions(false);
                      }
                    }}>
                      <span>{name}</span><span className="text-sm text-gray-600">{category}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <GroceryCapture disabled={writeDisabled} onItems={addItems} />
          {notice && <p role={notice.error ? 'alert' : 'status'} className={`mt-2 text-sm ${notice.error ? 'text-red-700' : 'text-green-800'}`}>{notice.text}</p>}
          {!newItem.trim() && [
            { title: 'Recent', entries: history.slice(0, 5) },
            { title: 'Frequent', entries: frequent },
          ].map(({ title, entries }) => !!entries.length && (
            <section className="mt-3" key={title} aria-label={title}>
              <h3 className="text-sm font-medium text-gray-700">{title}</h3>
              <div className="flex flex-wrap gap-1">
                {entries.map(({ name }) => <button key={name} type="button" disabled={writeDisabled} className="rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-900 disabled:opacity-50" onClick={() => addItems([{ name }])}>{name}</button>)}
              </div>
            </section>
          ))}
          <details className="mt-4 rounded border p-3">
            <summary className="cursor-pointer font-medium">Starter lists</summary>
            <div className="mt-2 flex flex-wrap gap-2">
              {staples.map(({ name, items }) => <button type="button" key={name} className="rounded bg-blue-50 px-3 py-2 text-sm text-blue-900 disabled:opacity-50" disabled={writeDisabled} onClick={() => addStaples(items)}>Add {name}</button>)}
            </div>
          </details>
          <div className="mb-2 mt-6 flex items-center justify-between gap-2">
            <h3 className="text-xl font-semibold">To Buy</h3>
            <button type="button" disabled={!shareText || sendingList} onClick={sendList} className="rounded bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">
              Send list
            </button>
          </div>
          {itemsReady ? renderItems(false) : <p className="text-sm text-gray-600">Items unavailable while loading or offline.</p>}
          <h3 className="mb-2 mt-6 text-xl font-semibold">Checked Off</h3>
          <div className="rounded-lg bg-gray-100 p-4">{itemsReady && renderItems(true)}</div>
          {isOwner && <GrocerySharing list={list} />}
        </>
      )}
    </div>
  );
}

export default function GroceryList() {
  const { listId } = useParams();
  const uid = auth.currentUser?.uid;
  return listId && uid ? <ListScreen key={`${uid}:${listId}`} listId={listId} uid={uid} /> : null;
}
