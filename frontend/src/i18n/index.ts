import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { detectBrowserLang, readCachedNativeLang } from "../lib/preferences";
import es from "../locales/es/common.json";

// Spanish ships in the main bundle: it is the source of truth and the
// fallback for any missing key. The other five are ~45 KB each and a user
// reads one of them, so each is its own chunk, fetched on demand (and
// precached by the service worker, so offline still has all six).
type Bundle = typeof es;
const loaders: Record<string, () => Promise<{ default: Bundle }>> = {
  en: () => import("../locales/en/common.json"),
  de: () => import("../locales/de/common.json"),
  fr: () => import("../locales/fr/common.json"),
  ja: () => import("../locales/ja/common.json"),
  pt: () => import("../locales/pt/common.json"),
};

/** Make `lng`'s strings available. No-op for es, unknown codes, or a bundle already loaded. */
export async function loadLanguage(lng: string): Promise<void> {
  const load = loaders[lng];
  if (!load || i18n.hasResourceBundle(lng, "common")) return;
  const mod = await load();
  i18n.addResourceBundle(lng, "common", mod.default);
}

/** Switch the UI language, loading its strings first so nothing renders half-translated. */
export async function setLanguage(lng: string): Promise<void> {
  try {
    await loadLanguage(lng);
  } finally {
    // Even if the chunk failed to load, switch: missing keys fall back to es.
    await i18n.changeLanguage(lng);
  }
}

// Bootstrap order: cached preference > navigator.language > es. The browser
// fallback means a first-time visitor lands on /login already in their own
// language, and the first GET /me carries the correct Accept-Language.
const initialLng = readCachedNativeLang() ?? detectBrowserLang() ?? "es";

i18n.use(initReactI18next).init({
  resources: { es: { common: es } },
  partialBundledLanguages: true,
  lng: initialLng,
  fallbackLng: "es",
  defaultNS: "common",
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Resolves once the initial language's strings are in; main.tsx waits on it before the first render. */
export const i18nReady: Promise<void> = loadLanguage(initialLng).catch(() => undefined);

export default i18n;
