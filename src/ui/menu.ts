import type { Builder } from "../cafe/builder";
import { changeDish, PRICE_STEP } from "../cafe/business";
import { DISH_IDS, DISHES, viewOfPrice } from "../cafe/menu";
import { costOf } from "../cafe/stock";
import { element, money, write } from "./dom";
import { createStepper } from "./stepper";

const VIEWS: Record<ReturnType<typeof viewOfPrice>, string> = {
  bargain: "Guests find this a bargain",
  fair: "Guests find this fair",
  dear: "Guests find this dear",
  "too much": "Guests will walk out",
};

export function drawMenuPanel(panel: HTMLElement, builder: Builder): void {
  const list = element("div", { className: "list" });
  panel.append(list);
  for (const dish of DISH_IDS) {
    const { name, uses } = DISHES[dish];
    const offered = element("input", { type: "checkbox" });
    offered.addEventListener("change", () => builder.manage((business) => changeDish(business, dish, { on: offered.checked })));
    const price = createStepper({ less: `Lower the price of ${name}`, more: `Raise the price of ${name}` }, (by) =>
      builder.manage((business) => changeDish(business, dish, { price: business.menu[dish].price + by * PRICE_STEP })),
    );
    const view = element("p");
    list.append(
      element(
        "div",
        { className: "row" },
        element("label", { className: "on" }, offered, name),
        price.box,
        view,
        element("p", { className: "soft", textContent: `Costs ${money(costOf(uses))}` }),
      ),
    );
    builder.onChange(() => {
      const { on, price: asked } = builder.business.menu[dish];
      const seen = viewOfPrice(dish, asked);
      offered.checked = on;
      price.show(money(asked), asked > PRICE_STEP);
      view.className = on && seen === "too much" ? "bad" : "soft";
      write(view, on ? VIEWS[seen] : "Not on the menu");
    });
  }
}
