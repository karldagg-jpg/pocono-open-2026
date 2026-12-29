// Runs a real React screen without a browser, so tests can tap things.
// Just enough of a page for react-dom to build on. A tap calls the element's
// own handler, and like a phone it does nothing on a disabled button. `force`
// calls the handler anyway, to check it guards itself.
import { act } from "react";

class Node {
  constructor(type, name, doc) {
    this.nodeType = type; this.nodeName = name; this.tagName = name; this.ownerDocument = doc;
    this.childNodes = []; this.parentNode = null; this.attributes = {}; this.nodeValue = null;
    this.namespaceURI = "http://www.w3.org/1999/xhtml";
    this.style = { setProperty() {} };
  }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get nextSibling() { const s = this.parentNode?.childNodes || []; return s[s.indexOf(this) + 1] || null; }
  get options() { return this.childNodes; }
  insertBefore(n, ref) {
    n.parentNode?.removeChild(n);
    const at = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    this.childNodes.splice(at, 0, n); n.parentNode = this; return n;
  }
  appendChild(n) { return this.insertBefore(n, null); }
  removeChild(n) { this.childNodes.splice(this.childNodes.indexOf(n), 1); n.parentNode = null; return n; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener() {}
  removeEventListener() {}
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v) {
    this.childNodes = [];
    if (v) this.appendChild(this.ownerDocument.createTextNode(v));
  }
}

function fakePage() {
  const doc = new Node(9, "#document", null);
  doc.createElement = (t) => new Node(1, t.toUpperCase(), doc);
  doc.createElementNS = (_, t) => new Node(1, t, doc);
  doc.createTextNode = (t) => { const n = new Node(3, "#text", doc); n.nodeValue = String(t); return n; };
  doc.createComment = () => new Node(8, "#comment", doc);
  doc.documentElement = new Node(1, "HTML", doc);
  doc.body = doc.activeElement = new Node(1, "BODY", doc);
  return doc;
}

const propsOf = (n) => n[Object.keys(n).find((k) => k.startsWith("__reactProps$"))] || {};
const everything = (n) => [n, ...n.childNodes.flatMap(everything)];

export async function openScreen(element) {
  const doc = fakePage();
  Object.assign(globalThis, { document: doc, IS_REACT_ACT_ENVIRONMENT: true });
  globalThis.window ??= globalThis;
  globalThis.window.document = doc;
  globalThis.HTMLIFrameElement ??= class {};
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  const { createRoot } = await import("react-dom/client");
  const box = doc.createElement("div");
  const root = createRoot(box);
  const show = (el) => act(async () => { root.render(el); });
  await show(element);

  const all = () => everything(box).filter((n) => n.nodeType === 1);
  const spaced = (n) => (n.nodeType === 3 ? n.nodeValue : n.childNodes.map(spaced).join(" "));
  const fire = async (n, name, arg, force) => {
    const p = propsOf(n);
    if (p.disabled && !force) return;
    await act(async () => { p[name]?.(arg); });
  };
  const ui = {
    show,
    close: () => act(async () => { root.unmount(); }),
    text: () => spaced(box).replace(/\s+/g, " ").trim(),
    /** Every element of a kind whose text or aria-label matches exactly, or by pattern. */
    find: (tag, name) => all().filter((n) => n.tagName === tag.toUpperCase()
      && [n.textContent, propsOf(n)["aria-label"]].some((t) => t != null && (name instanceof RegExp ? name.test(t) : t === name))),
    get: (tag, name) => {
      const [n] = ui.find(tag, name);
      if (!n) throw new Error(`No ${tag} "${name}" on screen`);
      return n;
    },
    /** The box you tap to put down a par. It isn't a button. */
    parBoxes: () => all().filter((n) => n.tagName === "DIV" && propsOf(n).onClick),
    props: propsOf,
    tap: (n, { force = false } = {}) => fire(n, "onClick", {}, force),
    choose: (n, value) => fire(n, "onChange", { target: { value: String(value) } }, false),
  };
  return ui;
}
