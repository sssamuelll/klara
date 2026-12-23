import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { setLanguage } from "../i18n";
import { errorText } from "./errorText";

const NETWORK = "No pudimos conectar con Klara. Revisa tu red e inténtalo de nuevo.";
const UNKNOWN = "Algo salió mal. Inténtalo de nuevo.";

/** What the screen says when the server answers this. */
const said = (status: number, body: string) => {
  vi.stubGlobal("fetch", async () => new Response(body, { status }));
  return api.forgotPassword("ana@example.test").then(() => "no error", errorText);
};
const saidWhenItRejects = (e: unknown) => {
  vi.stubGlobal("fetch", async () => { throw e; });
  return api.forgotPassword("ana@example.test").then(() => "no error", errorText);
};

beforeAll(() => setLanguage("es"));
afterEach(() => vi.unstubAllGlobals());

describe("errorText", () => {
  it("lets the server speak when it wrote a sentence for the person", async () => {
    expect(await said(429, '{"detail":"Demasiados intentos. Espera unos minutos."}')).toBe("Demasiados intentos. Espera unos minutos.");
    expect(await said(400, '{"detail":"この招待は別のメールアドレス宛です。"}')).toBe("この招待は別のメールアドレス宛です。");
  });

  it("never shows a code, a list of fields, a proxy page or the words of a 5xx", async () => {
    expect(await said(400, '{"detail":"REGISTER_USER_ALREADY_EXISTS"}')).toBe(UNKNOWN);
    expect(await said(404, '{"detail":"library.empty"}')).toBe(UNKNOWN);
    expect(await said(422, '{"detail":[{"loc":["body","email"],"msg":"value is not a valid email address"}]}')).toBe(UNKNOWN);
    expect(await said(413, "<html><h1>413 Request Entity Too Large</h1></html>")).toBe(UNKNOWN);
    expect(await said(502, '{"detail":"Story generation failed. Please try again."}')).toBe(UNKNOWN);
  });

  // In the phone it is also what fetch() throws at the proxy's own 502 page, which has no CORS headers.
  it("without an answer to read, blames neither side for sure", async () => {
    expect(await saidWhenItRejects(new TypeError("Failed to fetch"))).toBe(NETWORK);
    expect(await saidWhenItRejects(new DOMException("signal timed out", "TimeoutError"))).toBe(UNKNOWN);
  });
});
