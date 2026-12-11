import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import EmailVerification, { EmailVerifiedNotice } from "./components/EmailVerification";

vi.mock("./emailAuth", () => ({ completeEmailVerification: vi.fn() }));

it("offers dismissal on the verification success notice", () => {
  const html = renderToStaticMarkup(
    React.createElement(EmailVerifiedNotice, { onDismiss: vi.fn() })
  );

  expect(html).toContain("Email verified");
  expect(html).toContain('role="status"');
  expect(html).toMatch(/<button[^>]*>Dismiss<\/button>/);
});

it("keeps the unverified prompt and recovery actions available without dismissal", () => {
  const user = { email: "shopper@example.com" } as User;
  const html = renderToStaticMarkup(React.createElement(EmailVerification, { user }));

  expect(html).toContain("Verify your email");
  expect(html).toContain("Resend verification email");
  expect(html).not.toContain("Dismiss");
});
