import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LanguageButton from "./LanguageButton";
import { I18nProvider, localeNames, translate } from "@/i18n";
import type { Locale } from "@/i18n";

function renderButton(locale: Locale, onLocaleChange = vi.fn()) {
  render(
    <I18nProvider locale={locale} onLocaleChange={onLocaleChange}>
      <LanguageButton />
    </I18nProvider>,
  );

  return onLocaleChange;
}

describe("LanguageButton", () => {
  it("is a group named after the language selection", () => {
    renderButton("fr");

    expect(screen.getByRole("group", { name: translate("fr", "common.languageSwitcher") })).toBeDefined();
  });

  it("offers the other language only, named in that language", () => {
    renderButton("fr");

    expect(screen.getAllByRole("button").map(button => button.textContent)).toEqual([localeNames.en]);
    expect(screen.getByRole("button", { name: localeNames.en }).getAttribute("lang")).toBe("en");
  });

  it("offers French from English", () => {
    renderButton("en");

    expect(screen.getAllByRole("button").map(button => button.textContent)).toEqual([localeNames.fr]);
    expect(screen.getByRole("button", { name: localeNames.fr }).getAttribute("lang")).toBe("fr");
  });

  it("is not a link: the page keeps its address in every language", () => {
    renderButton("fr");

    expect(screen.queryAllByRole("link")).toEqual([]);
  });

  it("chooses the language when it is clicked", () => {
    const onLocaleChange = renderButton("fr");

    fireEvent.click(screen.getByRole("button", { name: localeNames.en }));

    expect(onLocaleChange).toHaveBeenCalledExactlyOnceWith("en");
  });

  it("stays the same element when the language changes, so that the focus stays on it", () => {
    const { rerender } = render(
      <I18nProvider locale="fr">
        <LanguageButton />
      </I18nProvider>,
    );
    const button = screen.getByRole("button", { name: localeNames.en });

    rerender(
      <I18nProvider locale="en">
        <LanguageButton />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: localeNames.fr })).toBe(button);
  });
});
