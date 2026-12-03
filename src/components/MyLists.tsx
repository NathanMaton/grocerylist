import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { deleteGroceryList } from '../deleteGroceryList';
import { Link, useNavigate } from 'react-router-dom';
import NavigationMenu from './NavigationMenu';
import DeleteListButton from './DeleteListButton';

interface GroceryListData {
  id: string;
  name: string;
  ownerId: string;
}

const MyLists: React.FC = () => {
  const [lists, setLists] = useState<GroceryListData[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    fetchLists();
  }, []);

  const fetchLists = async () => {
    const user = auth.currentUser;
    if (user) {
      const q = query(collection(db, 'groceryLists'), where('ownerId', '==', user.uid));
      const querySnapshot = await getDocs(q);
      const fetchedLists = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as GroceryListData));
      setLists(fetchedLists);
    }
  };

  const deleteList = async (listId: string) => {
    await deleteGroceryList(listId);
    setLists(previous => previous.filter(list => list.id !== listId));
  };

  return (
    <div className="max-w-md mx-auto mt-10 p-4">
      <NavigationMenu />
      <h2 className="text-2xl font-bold mb-6">My Grocery Lists</h2>
      {lists.length === 0 ? (
        <p>You haven't created any lists yet.</p>
      ) : (
        <ul>
          {lists.map((list) => (
            <li key={list.id} className="mb-2 flex flex-wrap justify-between items-center">
              <Link 
                to={`/grocery-list/${list.id}`} 
                className="text-blue-600 hover:text-blue-800 hover:underline"
              >
                {list.name}
              </Link>
              <DeleteListButton name={list.name} onDelete={() => deleteList(list.id)} />
            </li>
          ))}
        </ul>
      )}
      <Link 
        to="/grocery-list/new" 
        className="mt-4 bg-blue-500 text-white p-2 rounded inline-block hover:bg-blue-600"
      >
        Create New List
      </Link>
    </div>
  );
};

export default MyLists;