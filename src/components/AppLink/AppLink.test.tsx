import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import AppLink from "./AppLink";

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

function renderLink(to: string) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AppLink to={to} label="Lien" />
      <CurrentPath />
    </MemoryRouter>,
  );
}

describe("AppLink", () => {
  it("renders the path as is", () => {
    renderLink("/enseigne-signaletique/");
    expect(screen.getByRole("link", { name: "Lien" }).getAttribute("href")).toBe("/enseigne-signaletique/");
  });

  it("keeps the trailing slash on the home link", () => {
    renderLink("/");
    expect(screen.getByRole("link", { name: "Lien" }).getAttribute("href")).toBe("/");
  });

  it("navigates client-side", () => {
    renderLink("/enseigne-signaletique/");
    fireEvent.click(screen.getByRole("link", { name: "Lien" }));
    expect(screen.getByRole("status").textContent).toBe("/enseigne-signaletique/");
  });
});
