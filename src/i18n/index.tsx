import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";

import fr from "./locales/fr.json";
import en from "./locales/en.json";

export type Messages = typeof fr;
export type MessageKey = string;
export type TranslationParams = Record<string, string | number>;

export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr";

export const localeNames: Record<Locale, string> = {
  fr: "Français",
  en: "English",
};

export const dictionaries: Record<Locale, Messages> = { fr, en };

export function isLocale(value: string | undefined): value is Locale {
  return locales.includes(value as Locale);
}

function findText(messages: Messages, key: string): string | undefined {
  let value: unknown = messages;
  for (const part of key.split(".")) {
    if (typeof value !== "object" || value === null || !Object.hasOwn(value, part)) return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === "string" ? value : undefined;
}

/**
 * The text of an untyped key, or `undefined` if it does not exist (unlike `translate`, which returns the key).
 * For keys built at run time, such as a page label (`pages.print.global.link`).
 */
export function findMessage(locale: Locale, key: string): string | undefined {
  return findText(dictionaries[locale], key);
}

/** `{{param}}` is replaced by the value of `params.param`; a placeholder without a value is left as is. */
function interpolate(text: string, params: TranslationParams): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (placeholder, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : placeholder));
}

/**
 * Translation outside React (building the <head>, for example): inside a component, use `t` from `useI18n()`.
 * A key that cannot be found returns the key itself.
 */
export function translate(locale: Locale, key: MessageKey, params: TranslationParams = {}): string {
  const text = findText(dictionaries[locale], key);
  return text === undefined ? key : interpolate(text, params);
}

interface I18nValue {
  locale: Locale;
  messages: Messages;
  t: (key: MessageKey, params?: TranslationParams) => string;
  /** The visitor chooses a language (the language button). Does nothing without an `onLocaleChange` on the provider. */
  setLocale: (locale: Locale) => void;
}

/** Same function on every render, so that the value of the provider only changes with the language. */
function ignoreLocale() {}

function createI18n(locale: Locale, setLocale: (locale: Locale) => void): I18nValue {
  return { locale, messages: dictionaries[locale], t: (key, params) => translate(locale, key, params), setLocale };
}

const I18nContext = createContext<I18nValue>(createI18n(defaultLocale, ignoreLocale));

export function I18nProvider({
  locale,
  onLocaleChange = ignoreLocale,
  children,
}: {
  locale: Locale;
  onLocaleChange?: (locale: Locale) => void;
  children: ReactNode;
}) {
  const value = useMemo(() => createI18n(locale, onLocaleChange), [locale, onLocaleChange]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
