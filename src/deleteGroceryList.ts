import { collection, doc, getDocsFromServer, query, where, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

export async function deleteGroceryList(listId: string) {
  const items = await getDocsFromServer(query(collection(db, "groceryItems"), where("listId", "==", listId)));
  const documents = [...items.docs.map(item => item.ref), doc(db, "groceryLists", listId)];

  for (let offset = 0; offset < documents.length; offset += 500) {
    const batch = writeBatch(db);
    for (const document of documents.slice(offset, offset + 500)) {
      batch.delete(document);
    }
    await batch.commit();
  }
}
