import { ApiError } from "../api/client";
import i18n from "../i18n";

/**
 * What to tell the person about a failed request. The backend refuses with a sentence in their language, or with
 * a code («library.empty») when it is the screen that knows what to say: a code never reaches them.
 */
export function errorText(e: unknown): string {
  if (e instanceof ApiError && e.status < 500 && e.detail && !/^[\w.]+$/.test(e.detail)) return e.detail;
  // fetch() rejects with a TypeError only when the request never left or never came back.
  return i18n.t(e instanceof TypeError ? "pron.error.network" : "pron.error.unknown");
}
