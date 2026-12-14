import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import Profile from "./components/Profile";

vi.mock("./firebase", () => ({ auth: {} }));
vi.mock("./deleteAccount", () => ({ deleteAccount: vi.fn() }));

describe("Profile", () => {
  it("keeps account controls without the legacy posts section", () => {
    const user = { providerData: [{ providerId: "password" }] } as User;
    const profile = renderToStaticMarkup(
      React.createElement(StaticRouter, { location: "/profile" },
        React.createElement(Profile, { user }))
    );

    expect(profile).toContain("My Profile");
    expect(profile).toContain("Delete account");
    expect(profile).toContain("Sign out");
    expect(profile).toContain("Privacy policy");
    expect(profile).not.toMatch(/\bposts?\b|\bphotos?\b/i);
  });
});
