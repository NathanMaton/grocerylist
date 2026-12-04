import { Capacitor } from "@capacitor/core";
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: "test-2fb7c.firebaseapp.com", // Make sure this is correct
  projectId: "test-2fb7c", // Update this to the correct project ID
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, {
  // Firestore falls back to memory if it cannot open IndexedDB.
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
const auth = Capacitor.getPlatform() === "android"
  // Native Google sign-in does not need Firebase's browser popup/redirect iframe.
  ? initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
  })
  : getAuth(app);
const storage = getStorage(app);

export { db, auth, storage };
