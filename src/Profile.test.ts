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

  it("shows app sharing and both promotions between Account and Privacy policy", () => {
    const user = { providerData: [] } as unknown as User;
    const profile = renderToStaticMarkup(
      React.createElement(StaticRouter, { location: "/profile" },
        React.createElement(Profile, { user }))
    );

    expect(profile).toMatch(/<\/section><section[^>]+aria-labelledby="share-apps-heading">.*?<\/section><a[^>]+href="\/privacy\.html"/);
    expect(profile).toContain("Share &amp; more apps");
    expect(profile).toContain("Share Out of Broccoli");
    expect(profile).toContain("More free, ad-free apps");
    expect(profile).toContain("Health Tracker");
    expect(profile).toContain("Plan your week, log runs and lifts, and track training load and shoe mileage.");
    expect(profile).toContain("JustRecord");
    expect(profile).toContain("Simple voice recorder that keeps memos on your phone. No internet permission, no account, no ads.");
    expect(profile).not.toContain("Link copied");
  });
});
