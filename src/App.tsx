import React, { useState, useEffect } from "react";
import { BrowserRouter as Router, Route, Routes, Navigate } from "react-router-dom";
import { auth } from "./firebase";
import { isEmailPasswordUser, restoreVerifiedEmailProfile } from "./emailAuth";
import { ensureUserProfile } from "./ensureUserProfile";
import Layout from "./components/Layout";
import Home from "./components/Home";
import SignIn from "./components/SignIn";
import EmailVerification from "./components/EmailVerification";
import RouteLoadBoundary from "./components/RouteLoadBoundary";
import { User as FirebaseUser } from "firebase/auth";
import WelcomeScreen from "./components/WelcomeScreen";
import { ResetViewportOnNavigation } from "./resetViewportOnNavigation";
import { recordAppLaunch, trackInstallSource } from "./playStore";

const GroceryList = React.lazy(() => import("./components/GroceryList"));
const MyLists = React.lazy(() => import("./components/MyLists"));
const Profile = React.lazy(() => import("./components/Profile"));
const SharedLists = React.lazy(() => import("./components/SharedLists"));

recordAppLaunch();

const App: React.FC = () => {
  const [user, setUser] = useState<FirebaseUser | null>();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setUser(user);
      if (user) {
        const restore = isEmailPasswordUser(user) ? restoreVerifiedEmailProfile(user) : ensureUserProfile(user);
        void restore.then(() => trackInstallSource(user.uid).catch(() => {
          console.warn("Could not record install source.");
        }), () => {
          console.warn("Could not restore sharing profile.");
        });
      }
    });
    return () => unsubscribe();
  }, []);

  if (user === undefined) {
    return null;
  }

  return (
    <Router>
      <ResetViewportOnNavigation />
      <Layout signedIn={!!user}>
        <div className="app flex flex-col min-h-screen">
          <main className="flex-grow">
            {user && !user.emailVerified && isEmailPasswordUser(user) && (
              <EmailVerification key={user.uid} user={user} />
            )}
            {user ? (
              <RouteLoadBoundary>
                <React.Suspense fallback={<p role="status">Opening Out of Broccoli…</p>}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/profile" element={<Profile key={user.uid} user={user} />} />
                    <Route path="/my-lists" element={<MyLists />} />
                    <Route path="/grocery-list/:listId" element={<GroceryList />} />
                    <Route path="/shared-lists" element={<SharedLists />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </React.Suspense>
              </RouteLoadBoundary>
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
