import { createElement } from "react";
import { expect, it, vi } from "vitest";

// Just enough DOM for React to mount one card. The tail adds 8 px to its scroll height while the card is above the
// word, and nothing once it is below: that is what a browser measures.
const CARD = 300;
const TAIL = 8;
class FakeNode {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  attributes: Record<string, string> = {};
  style = { setProperty: () => undefined };
  namespaceURI = "http://www.w3.org/1999/xhtml";
  constructor(
    public nodeType: number,
    public nodeName: string,
    public ownerDocument: unknown,
  ) {}
  get tagName() { return this.nodeName; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get scrollHeight() { return "data-abajo" in this.attributes ? CARD : CARD + TAIL; }
  set textContent(_: string) { this.childNodes = []; }
  appendChild(c: FakeNode) { this.childNodes.push(c); c.parentNode = this; return c; }
  insertBefore(c: FakeNode) { return this.appendChild(c); }
  removeChild(c: FakeNode) { this.childNodes = this.childNodes.filter((x) => x !== c); return c; }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  removeAttribute(k: string) { delete this.attributes[k]; }
  addEventListener() {}
  removeEventListener() {}
}
const doc: object = Object.assign(new FakeNode(9, "#document", null), {
  createElement: (n: string) => new FakeNode(1, n.toUpperCase(), doc),
  createElementNS: (_: string, n: string) => new FakeNode(1, n, doc),
  createTextNode: () => new FakeNode(3, "#text", doc),
  documentElement: { clientHeight: 844, clientWidth: 390 },
});
vi.stubGlobal("document", doc);
vi.stubGlobal("window", { document: doc, scrollX: 0, scrollY: 0, HTMLIFrameElement: class {}, addEventListener() {} });
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("../api/client", () => ({ api: {} }));

const { createRoot } = await import("react-dom/client");
const { flushSync } = await import("react-dom");
const { default: WordPopover } = await import("./WordPopover");

it("the card finds its place next to a word at any height, and stays there", () => {
  const word = { id: "1", lemma: "Markt", pos: "noun" as const, gender: "m", plural: null, translation: "mercado", example_target: null, frequency_rank: null };
  for (let top = 30; top <= 780; top++) {
    const screen = new FakeNode(1, "DIV", doc);
    const anchorRect = { top, bottom: top + 20, left: 150, width: 60 } as DOMRect;
    const card = createElement(WordPopover, { word, anchorRect, targetLanguage: "de", onClose: () => undefined });
    flushSync(() => createRoot(screen as unknown as HTMLElement).render(card));
    expect(screen.childNodes.length, `word at ${top}px`).toBe(1);
  }
});
