import duckdollar from "./art/duckdollar.svg?raw";

/** A small element builder. Strings are always inserted as plain text. */
export type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Record<string, unknown>> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === "class") e.className = String(v); else if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener); else if (k in e) (e as unknown as Record<string, unknown>)[k] = v; else e.setAttribute(k, String(v)); }
    e.append(...kids); return e;
}
export function svg(inner: string, box = "0 0 120 100"): SVGElement { const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" aria-hidden="true">${inner}</svg>`, "image/svg+xml"); return document.importNode(d.documentElement, true) as unknown as SVGElement; }
/** The sign for DuckDollars. */
export const note = (): SVGElement => { const s = document.importNode(new DOMParser().parseFromString(duckdollar, "image/svg+xml").documentElement, true) as unknown as SVGElement; s.setAttribute("aria-hidden", "true"); return s; };
