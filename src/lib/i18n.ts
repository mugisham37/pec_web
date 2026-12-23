"use client";

/** en/rw/fr for the public site and the account. English is the key, so a missing entry still reads. */
import { useCallback, useEffect, useSyncExternalStore } from "react";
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
export function useLanguage() {
  const language = useSyncExternalStore(subscribe, stored, (): Language => "en");
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return language;
}

/** `{name}` in the text is replaced from `vars`, after the text is looked up. */
export const translate = (language: Language, text: string, vars?: Record<string, string | number>) => {
  const found = language === "en" ? text : (STRINGS[text]?.[language === "rw" ? 0 : 1] ?? text);
  return vars ? found.replace(/\{(\w+)\}/g, (all, name: string) => String(vars[name] ?? all)) : found;
};

export function useT() {
  const language = useLanguage();
  return useCallback((text: string, vars?: Record<string, string | number>) => translate(language, text, vars), [language]);
}
