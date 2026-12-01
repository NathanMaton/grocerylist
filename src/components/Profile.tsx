import React, { useState, useEffect } from "react";
import { User } from "firebase/auth";
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
  getDocs,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db } from "../firebase";
import { Link, useNavigate } from "react-router-dom";
import { Home, PlusSquare, LogOut, Edit } from "lucide-react";
import EditPost from "./EditPost";
import NavigationMenu from "./NavigationMenu";
import { deleteAccount } from "../deleteAccount";

interface Post {
  id: string;
  text: string;
  imageUrl: string | null;
  createdAt: Timestamp;
  userId: string;
}

const Profile: React.FC = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [confirmDeletion, setConfirmDeletion] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState("");
  const navigate = useNavigate();
  const verifyWithPassword = user?.providerData.some(provider => provider.providerId === "password") &&
    !user.providerData.some(provider => provider.providerId === "google.com");

  useEffect(() => {
    const unsubscribeAuth = auth.onAuthStateChanged(async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const postsQuery = query(
          collection(db, "posts"),
          where("userId", "==", currentUser.uid),
          orderBy("createdAt", "desc")
        );

        // Debug: Log the query
        console.log("Posts query:", postsQuery);

        // Debug: Fetch and log all posts
        const allPostsQuery = query(collection(db, "posts"));
        const allPostsSnapshot = await getDocs(allPostsQuery);
        console.log("All posts:", allPostsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));

        const unsubscribePosts = onSnapshot(postsQuery, (snapshot) => {
          const newPosts = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          })) as Post[];
          setPosts(newPosts);
          
          // Debug: Log the fetched posts
          console.log("Fetched posts for current user:", newPosts);
        });

        return () => unsubscribePosts();
      } else {
        setPosts([]);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate("/");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const handleEditPost = (post: Post) => {
    setEditingPost(post);
  };

  const handleUpdatePost = (newText: string, newImageUrl: string | null) => {
    setPosts(posts.map(p => p.id === editingPost?.id ? { ...p, text: newText, imageUrl: newImageUrl } : p));
  };

  const handleDeleteAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || deleting || (verifyWithPassword && !deletionPassword)) return;
    setDeletionError("");
    setDeleting(true);
    try {
      await deleteAccount(user, verifyWithPassword ? deletionPassword : undefined);
      navigate("/", { replace: true });
    } catch {
      setDeletionError("We could not finish deleting your account. Try again or contact support.");
      setDeleting(false);
    } finally {
      setDeletionPassword("");
    }
  };

  if (!user) {
    return (
      <div className="profile p-4">
        <h2 className="text-2xl font-bold mb-4 text-center">Profile</h2>
        <p>Please sign in to view your profile.</p>
        <Link
          to="/signin"
          className="bg-blue-500 text-white px-4 py-2 rounded mt-4 inline-block"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="profile p-4 max-w-2xl mx-auto">
      <NavigationMenu />
      <h1 className="text-2xl font-bold mb-6">My Profile</h1>
      <section className="mb-6 rounded border p-4" aria-labelledby="account-heading">
        <h2 id="account-heading" className="text-lg font-semibold">Account</h2>
        {confirmDeletion ? (
          <form onSubmit={handleDeleteAccount}>
            <p className="my-2">This permanently deletes your Out of Broccoli account, lists you own and their items, and your profile posts and photos. Lists owned by others are not deleted. {verifyWithPassword ? "Enter your password to verify your account first." : "You will be asked to verify your Google account first."}</p>
            {verifyWithPassword && <label className="my-2 block">
              Password
              <input type="password" autoComplete="current-password" required value={deletionPassword}
                onChange={event => setDeletionPassword(event.target.value)} className="ml-2 rounded border p-2" />
            </label>}
            <button type="button" onClick={() => { setDeletionPassword(""); setConfirmDeletion(false); }} disabled={deleting} className="mr-3 p-2">
              Cancel
            </button>
            <button type="submit" disabled={deleting} className="rounded bg-red-700 p-2 text-white">
              {deleting ? "Deleting…" : "Verify and delete permanently"}
            </button>
            {deletionError && <p role="alert" className="mt-2 text-red-700">{deletionError}</p>}
          </form>
        ) : (
          <button type="button" onClick={() => { setDeletionError(""); setConfirmDeletion(true); }} className="py-2 text-red-700">
            Delete account
          </button>
        )}
      </section>
      <div className="mx-auto max-w-2xl">
        <h3 className="text-xl font-semibold mb-4">Your Posts</h3>
        {posts.length === 0 ? (
          <p className="text-gray-500">You haven't created any posts yet.</p>
        ) : (
          posts.map((post) => (
            <div
              key={post.id}
              className="post bg-white shadow-md rounded-lg p-4 mb-4 relative"
            >
              {post.imageUrl && (
                <img
                  src={post.imageUrl}
                  alt="Post"
                  className="w-full h-64 object-cover rounded-lg mb-2"
                />
              )}
              <p className="text-gray-800">{post.text}</p>
              <p className="text-sm text-gray-500 mt-2">
                {post.createdAt.toDate().toLocaleString()}
              </p>
              <button
                onClick={() => handleEditPost(post)}
                className="absolute top-2 right-2 bg-blue-500 text-white p-1 rounded-full hover:bg-blue-600 transition duration-300"
                title="Edit Post"
              >
                <Edit size={16} />
              </button>
            </div>
          ))
        )}
      </div>
      {editingPost && (
        <EditPost
          postId={editingPost.id}
          initialText={editingPost.text}
          initialImageUrl={editingPost.imageUrl}
          onClose={() => setEditingPost(null)}
          onUpdate={handleUpdatePost}
        />
      )}
    </div>
  );
};

export default Profile;
