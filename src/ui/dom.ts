type Child = Node | string;

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), properties);
  made.append(...children);
  return made;
}

export function money(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const figure = Math.abs(amount).toLocaleString("en-AU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${amount < 0 ? "−$" : "$"}${figure}`;
}

/** Changes an element's words only when they are different, so what is read out isn't repeated. */
export function write(on: Element, words: string): void {
  if (on.textContent !== words) on.textContent = words;
}

export const count = (number: number, thing: string, plural = "s"): string => `${number} ${thing}${number === 1 ? "" : plural}`;
