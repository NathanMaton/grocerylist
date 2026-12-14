import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, or } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { deleteGroceryList } from '../deleteGroceryList';
import { Link } from 'react-router-dom';
import DeleteListButton from './DeleteListButton';

interface GroceryListData {
  id: string;
  name: string;
  ownerId: string;
  sharedWith: string[];
}

const SharedLists: React.FC = () => {
  const [sharedLists, setSharedLists] = useState<GroceryListData[]>([]);

  useEffect(() => {
    fetchSharedLists();
  }, []);

  const fetchSharedLists = async () => {
    const user = auth.currentUser;
    if (user) {
      console.log("Fetching shared lists for user:", user.uid);
      const q = query(
        collection(db, 'groceryLists'),
        or(
          where('sharedWith', 'array-contains', user.uid),
          where('ownerId', '==', user.uid)
        )
      );
      const querySnapshot = await getDocs(q);
      console.log("Query snapshot size:", querySnapshot.size);
      const fetchedLists = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as GroceryListData));
      // Filter out lists that the user owns but hasn't shared
      const filteredLists = fetchedLists.filter(list => 
        list.ownerId !== user.uid || (list.sharedWith?.length ?? 0) > 0
      );
      console.log("Fetched shared lists:", filteredLists);
      setSharedLists(filteredLists);
    }
  };

  const deleteList = async (listId: string) => {
    await deleteGroceryList(listId);
    setSharedLists(previous => previous.filter(list => list.id !== listId));
  };

  return (
    <div className="max-w-md mx-auto p-4">
      <h2 className="text-2xl font-bold mb-6">Shared Grocery Lists</h2>
      {sharedLists.length === 0 ? (
        <p>No shared lists found.</p>
      ) : (
        <ul>
          {sharedLists.map((list) => (
            <li key={list.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white">
              <Link 
                to={`/grocery-list/${list.id}`} 
                className="min-w-0 flex-1 break-words px-4 py-3 font-medium text-gray-900"
              >
                {list.name} {list.ownerId === auth.currentUser?.uid ? '(Shared by you)' : ''}
              </Link>
              {list.ownerId === auth.currentUser?.uid && (
                <DeleteListButton name={list.name} onDelete={() => deleteList(list.id)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default SharedLists;