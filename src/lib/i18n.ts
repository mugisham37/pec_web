"use client";

/** en/rw/fr for the public site and the account. English is the key, so a missing entry still reads. */
import { useCallback, useSyncExternalStore } from "react";
import { STRINGS } from "./i18n.strings";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "rw", label: "Kinyarwanda" },
  { code: "fr", label: "Français" },
] as const;
export type Language = (typeof LANGUAGES)[number]["code"];

const KEY = "pec_lang";
const EVENT = "pec:language";
const stored = (): Language => {
  const value = localStorage.getItem(KEY);
  return value === "rw" || value === "fr" ? value : "en";
};
const subscribe = (change: () => void) => {
  window.addEventListener(EVENT, change);
  return () => window.removeEventListener(EVENT, change);
};

export function setLanguage(language: Language) {
  localStorage.setItem(KEY, language);
  document.documentElement.lang = language;
  window.dispatchEvent(new Event(EVENT));
}

/** shortcut: chosen in the browser and applied after load; put the language in the address when search engines need it. */
export const useLanguage = () => useSyncExternalStore(subscribe, stored, (): Language => "en");

export const translate = (language: Language, text: string) => (language === "en" ? text : (STRINGS[text]?.[language === "rw" ? 0 : 1] ?? text));

export function useT() {
  const language = useLanguage();
  return useCallback((text: string) => translate(language, text), [language]);
}
