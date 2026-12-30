import type { Builder } from "../cafe/builder";
import { orderStock } from "../cafe/business";
import { costOf, GOOD_IDS, type GoodId, GOODS, isLow } from "../cafe/stock";
import { element, money, write } from "./dom";
import { createStepper } from "./stepper";

const BATCH = 5;

export function drawStockPanel(panel: HTMLElement, builder: Builder): void {
  let order: Partial<Record<GoodId, number>> = {};
  const list = element("div", { className: "list" });
  const buy = element("button", { type: "button" });
  const rows = GOOD_IDS.map((good) => {
    const { name, cost } = GOODS[good];
    const left = element("p");
    const amount = createStepper({ less: `Order fewer: ${name}`, more: `Order more: ${name}` }, (by) => {
      order[good] = Math.max(0, (order[good] ?? 0) + by * BATCH);
      show();
    });
    list.append(element("div", { className: "row" }, element("div", {}, element("h3", { textContent: name }), left), amount.box));
    return { good, cost, left, amount };
  });
  buy.addEventListener("click", () => {
    const ordered = order;
    order = {};
    builder.manage((business) => orderStock(business, ordered), "Stock delivered");
    list.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  });
  panel.append(list, buy);

  function show(): void {
    const { cash, stock } = builder.business;
    for (const { good, cost, left, amount } of rows) {
      const low = isLow(stock[good]);
      left.className = low ? "bad" : "soft";
      write(left, `${stock[good]} left${low ? ", running low" : ""}. ${money(cost)} each.`);
      amount.show(`+${order[good] ?? 0}`, (order[good] ?? 0) > 0);
    }
    const total = costOf(order);
    const tooMuch = total > cash;
    buy.className = total > 0 ? "go" : "";
    buy.disabled = total === 0 || tooMuch;
    write(buy, total === 0 ? "Nothing to order yet" : tooMuch ? "Not enough cash for this order" : `Order for ${money(total)}`);
  }
  builder.onChange(show);
}
