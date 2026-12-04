import React, { useState, useEffect } from "react";
import { BrowserRouter as Router, Route, Routes, Navigate } from "react-router-dom";
import { auth } from "./firebase";
import { isEmailPasswordUser, restoreVerifiedEmailProfile } from "./emailAuth";
import { ensureUserProfile } from "./ensureUserProfile";
import Layout from "./components/Layout";
import Profile from "./components/Profile";
import Home from "./components/Home";
import SignIn from "./components/SignIn";
import EmailVerification from "./components/EmailVerification";
import { User as FirebaseUser } from "firebase/auth";
import WelcomeScreen from "./components/WelcomeScreen";
import GroceryList from "./components/GroceryList";
import SharedLists from "./components/SharedLists";
import MyLists from "./components/MyLists";
import { ResetViewportOnNavigation } from "./resetViewportOnNavigation";

const App: React.FC = () => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setUser(user);
      setLoading(false);
      if (user) {
        const restore = isEmailPasswordUser(user) ? restoreVerifiedEmailProfile(user) : ensureUserProfile(user);
        void restore.catch(() => {
          console.warn("Could not restore sharing profile.");
        });
      }
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return <div>Loading...</div>;
  }

  return (
    <Router>
      <ResetViewportOnNavigation />
      <Layout>
        <div className="app flex flex-col min-h-screen">
          <main className="flex-grow">
            {user && !user.emailVerified && isEmailPasswordUser(user) && (
              <EmailVerification key={user.uid} user={user} />
            )}
            {user ? (
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/profile" element={<Profile key={user.uid} user={user} />} />
                <Route path="/my-lists" element={<MyLists />} />
                <Route 
                  path="/grocery-list/:listId" 
                  element={<GroceryList />}
                />
                <Route path="/shared-lists" element={<SharedLists />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            ) : (
              <Routes>
                <Route path="/" element={<WelcomeScreen />} />
                <Route path="/signin" element={<SignIn />} />
                <Route path="*" element={<Navigate to="/signin" replace />} />
              </Routes>
            )}
          </main>
        </div>
      </Layout>
    </Router>
  );
};

export default App;
