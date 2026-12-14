import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it, vi } from "vitest";
import WelcomeScreen from "./components/WelcomeScreen";

vi.mock("./firebase", () => ({ auth: {}, db: {} }));

describe("WelcomeScreen", () => {
  it("shows that the app is free and ad-free without fabricated social proof", () => {
    const welcome = renderToStaticMarkup(
      React.createElement(StaticRouter, { location: "/" }, React.createElement(WelcomeScreen))
    );

    expect(welcome).toContain("Free, no ads");
    expect(welcome).not.toMatch(/What our users say|Sarah K\.|100 happy users/);
  });
});
