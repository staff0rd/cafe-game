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
