import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import InternalLink, { type InternalLinkProps } from "./InternalLink";

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

function renderInternalLink(props: Partial<InternalLinkProps> = {}) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <InternalLink href="/mentions-legales" label="Lien" {...props} />
      <CurrentPath />
    </MemoryRouter>,
  );
}

describe.each(["link", "button"] as const)("InternalLink as %s", as => {
  it("renders the address as is", () => {
    renderInternalLink({ as });
    expect(screen.getByRole("link", { name: "Lien" }).getAttribute("href")).toBe("/mentions-legales");
  });

  it("keeps the home address", () => {
    renderInternalLink({ as, href: "/" });
    expect(screen.getByRole("link", { name: "Lien" }).getAttribute("href")).toBe("/");
  });

  it("passes the properties of the design system component", () => {
    renderInternalLink({ as, variant: "neutral", className: "custom" });
    const link = screen.getByRole("link", { name: "Lien" });

    expect(link.classList.contains(`ds-${as}--variant-neutral`)).toBe(true);
    expect(link.classList.contains("custom")).toBe(true);
  });

  it("opens in the same tab", () => {
    renderInternalLink({ as });
    const link = screen.getByRole("link", { name: "Lien" });

    expect(link.hasAttribute("target")).toBe(false);
    expect(link.hasAttribute("rel")).toBe(false);
  });

  it("navigates client-side", () => {
    renderInternalLink({ as });
    fireEvent.click(screen.getByRole("link", { name: "Lien" }));
    expect(screen.getByRole("status").textContent).toBe("/mentions-legales");
  });

  it("calls onClick first, and does not navigate when it prevents the default", () => {
    const onClick = vi.fn(event => event.preventDefault());

    renderInternalLink({ as, onClick });
    fireEvent.click(screen.getByRole("link", { name: "Lien" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("/");
  });
});

describe("InternalLink", () => {
  it("is a link by default", () => {
    renderInternalLink();
    expect(screen.getByRole("link", { name: "Lien" }).classList.contains("ds-link")).toBe(true);
  });

  it("is shown as a button with as=button, with the properties of the design system button", () => {
    renderInternalLink({ as: "button", shape: "pill", size: "sm" });
    const button = screen.getByRole("link", { name: "Lien" });

    expect(button.classList.contains("ds-button")).toBe(true);
    expect(button.classList.contains("ds-button--shape-pill")).toBe(true);
    expect(button.classList.contains("ds-button--size-sm")).toBe(true);
  });

  it("cannot be external", () => {
    expectTypeOf<InternalLinkProps>().not.toHaveProperty("external");
  });

  it("requires an address", () => {
    expectTypeOf<InternalLinkProps>().toHaveProperty("href").toEqualTypeOf<string>();
  });
});
