import { User } from "firebase/auth";
import { db } from "./firebase";
import { syncUserProfile } from "./userLookup";

const registrations = new WeakMap<User, Promise<void>>();

export function ensureUserProfile(user: User) {
  const pending = registrations.get(user);
  if (pending) return pending;
  const registration = syncUserProfile(db, user).finally(() => registrations.delete(user));
  registrations.set(user, registration);
  return registration;
}
