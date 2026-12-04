import { FirebaseError } from "firebase/app";
import type { User } from "firebase/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticateWithEmail, completeEmailVerification, requestPasswordReset, restoreVerifiedEmailProfile } from "./emailAuth";

const { auth, user, signIn, createUser, signOut, sendReset, sendVerification, ensureProfile } = vi.hoisted(() => {
  const user = { uid: "email-user", emailVerified: true, providerData: [{ providerId: "password" }], reload: vi.fn(), getIdToken: vi.fn() };
  return {
    auth: { currentUser: user },
    user,
    signIn: vi.fn(),
    createUser: vi.fn(),
    signOut: vi.fn(),
    sendReset: vi.fn(),
    sendVerification: vi.fn(),
    ensureProfile: vi.fn(),
  };
});

vi.mock("./firebase", () => ({ auth }));
vi.mock("./ensureUserProfile", () => ({ ensureUserProfile: ensureProfile }));
vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: signIn,
  createUserWithEmailAndPassword: createUser,
  signOut,
  sendEmailVerification: sendVerification,
  sendPasswordResetEmail: sendReset,
}));

const firebaseUser = user as unknown as User;

beforeEach(() => {
  vi.resetAllMocks();
  auth.currentUser = user;
  user.emailVerified = true;
  user.providerData = [{ providerId: "password" }];
  signIn.mockResolvedValue({ user });
  createUser.mockResolvedValue({ user });
});

describe("authenticateWithEmail", () => {
  it("creates a Firebase account and sends verification without publishing a profile", async () => {
    user.emailVerified = false;

    await authenticateWithEmail("signUp", " shopper@example.com ", " new password ");

    expect(createUser).toHaveBeenCalledWith(auth, "shopper@example.com", " new password ");
    expect(sendVerification).toHaveBeenCalledWith(user);
    expect(ensureProfile).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("signs in an existing user without creating another account", async () => {
    await authenticateWithEmail("signIn", " shopper@example.com ", "existing password");

    expect(signIn).toHaveBeenCalledWith(auth, "shopper@example.com", "existing password");
    expect(ensureProfile).toHaveBeenCalledWith(user);
    expect(createUser).not.toHaveBeenCalled();
    expect(sendVerification).not.toHaveBeenCalled();
  });

  it("does not publish a profile or auto-send another email when an unverified user signs in", async () => {
    user.emailVerified = false;

    await authenticateWithEmail("signIn", "shopper@example.com", "existing password");

    expect(ensureProfile).not.toHaveBeenCalled();
    expect(sendVerification).not.toHaveBeenCalled();
  });

  it("does not initialize a profile when account creation is rejected", async () => {
    const error = new FirebaseError("auth/email-already-in-use", "Email in use");
    createUser.mockRejectedValue(error);

    await expect(authenticateWithEmail("signUp", "shopper@example.com", "some password")).rejects.toBe(error);
    expect(ensureProfile).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("signs out the current user if profile initialization fails", async () => {
    const error = new Error("Profile unavailable");
    ensureProfile.mockRejectedValue(error);

    await expect(authenticateWithEmail("signIn", "shopper@example.com", "some password")).rejects.toBe(error);
    expect(signOut).toHaveBeenCalledWith(auth);
  });
});

describe("completeEmailVerification", () => {
  it("does not publish a profile when the reloaded user is still unverified", async () => {
    user.emailVerified = false;

    await expect(completeEmailVerification(firebaseUser)).resolves.toBe(false);

    expect(user.reload).toHaveBeenCalledOnce();
    expect(ensureProfile).not.toHaveBeenCalled();
  });

  it("refreshes the verified session and initializes the profile after confirmation", async () => {
    user.emailVerified = false;
    user.reload.mockImplementation(async () => {
      user.emailVerified = true;
    });

    await expect(completeEmailVerification(firebaseUser)).resolves.toBe(true);

    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(ensureProfile).toHaveBeenCalledWith(user);
  });
});

describe("restoreVerifiedEmailProfile", () => {
  it("publishes a verified email user's profile on auth-state restoration", async () => {
    await restoreVerifiedEmailProfile(firebaseUser);

    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(ensureProfile).toHaveBeenCalledWith(user);
    expect(sendVerification).not.toHaveBeenCalled();
  });

  it("does not publish profiles on restoration for unverified or Google-only users", async () => {
    user.emailVerified = false;
    await restoreVerifiedEmailProfile(firebaseUser);
    user.emailVerified = true;
    user.providerData = [{ providerId: "google.com" }];
    await restoreVerifiedEmailProfile(firebaseUser);

    expect(user.getIdToken).not.toHaveBeenCalled();
    expect(ensureProfile).not.toHaveBeenCalled();
  });

  it("shares a single profile initialization with a concurrent email sign-in", async () => {
    await Promise.all([
      restoreVerifiedEmailProfile(firebaseUser),
      authenticateWithEmail("signIn", "shopper@example.com", "existing password"),
    ]);

    expect(ensureProfile).toHaveBeenCalledOnce();
  });
});

describe("requestPasswordReset", () => {
  it("requests a reset email without signing the user in or writing a profile", async () => {
    await expect(requestPasswordReset(" shopper@example.com ")).resolves.toBeUndefined();

    expect(sendReset).toHaveBeenCalledWith(auth, "shopper@example.com");
    expect(signIn).not.toHaveBeenCalled();
    expect(ensureProfile).not.toHaveBeenCalled();
  });

  it("does not disclose that an account is missing", async () => {
    sendReset.mockRejectedValue(new FirebaseError("auth/user-not-found", "User not found"));

    await expect(requestPasswordReset("unregistered@example.com")).resolves.toBeUndefined();
  });

  it("propagates other errors so the form can offer a retry", async () => {
    const error = new FirebaseError("auth/network-request-failed", "Network unavailable");
    sendReset.mockRejectedValue(error);

    await expect(requestPasswordReset("shopper@example.com")).rejects.toBe(error);
  });
});
