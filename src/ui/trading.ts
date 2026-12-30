import { type Day, DAY_SECONDS, dailyCosts, guestsExpected, type Summary, takingsOf, timeOfDay } from "../cafe/day";
import { type Game, type Speed, SPEEDS } from "../cafe/game";
import { DISHES, runningLow } from "../cafe/menu";
import { GOODS } from "../cafe/stock";
import { count, element, money, write } from "./dom";

interface Places {
  /** Shown in place of the building panel while the cafe is open. */
  panel: HTMLElement;
  foot: HTMLElement;
  dialog: HTMLDialogElement;
}

const SPEED_NAMES: Record<Speed, string> = { 0: "Pause", 1: "1×", 2: "2×", 4: "4×" };
const COMPLAINTS_SHOWN = 6;

function drawDay(panel: HTMLElement, game: Game): void {
  const time = element("h2");
  const passed = element("b");
  const numbers = element("div", { className: "nums" });
  const figure = (name: string): HTMLElement => {
    const value = element("b");
    numbers.append(element("div", {}, value, element("span", { className: "soft", textContent: name })));
    return value;
  };
  const [takings, served, unhappy] = ["Takings", "Served", "Left unhappy"].map(figure);
  const low = element("p", { className: "bad" });
  const news = element("div", { className: "list" });
  let told: Day["complaints"] = [];
  panel.append(
    element("div", {}, time, element("p", { className: "soft", textContent: "Doors close at 4 pm" })),
    element("div", { className: "bar" }, passed),
    numbers,
    low,
    news,
    element("p", { className: "soft", textContent: "Building, hiring, prices and stock wait until you close." }),
  );

  game.onChange(() => {
    const { day } = game;
    panel.hidden = !game.builder.locked;
    if (!day) return;
    write(time, timeOfDay(day) ?? "Last guests finishing");
    passed.style.width = `${Math.min(1, day.clock / DAY_SECONDS) * 100}%`;
    write(takings, money(takingsOf(day)));
    write(served, String(day.sales.length));
    write(unhappy, String(day.complaints.length));
    unhappy.className = day.complaints.length > 0 ? "bad" : "";
    const short = runningLow(day.menu, day.stock);
    low.hidden = short.length === 0;
    write(low, `Running low: ${short.map((good) => GOODS[good].name.toLowerCase()).join(", ")}`);
    if (told.length === day.complaints.length) return;
    told = day.complaints;
    const latest = told.slice(-COMPLAINTS_SHOWN).reverse();
    news.replaceChildren(...latest.map((why) => element("p", { className: "bad", textContent: `A guest left: ${why.toLowerCase()}` })));
  });
}

function drawFoot(foot: HTMLElement, game: Game): void {
  const forecast = element("p", { className: "soft" });
  const open = element("button", { type: "button", className: "go", textContent: "Open for the day" });
  const needed = element("div", { id: "needed", className: "bad", tabIndex: -1 });
  open.setAttribute("aria-describedby", needed.id);
  const ready = element("div", { className: "ready" }, needed, forecast, open);
  const speeds = element("div", { className: "speed" });
  speeds.setAttribute("role", "group");
  speeds.setAttribute("aria-label", "Speed");
  const buttons = SPEEDS.map((speed) => {
    const button = element("button", { type: "button", textContent: SPEED_NAMES[speed] });
    button.addEventListener("click", () => game.setSpeed(speed));
    speeds.append(button);
    return { speed, button };
  });
  open.addEventListener("click", () => {
    game.open();
    buttons.find(({ speed }) => speed === game.speed)?.button.focus();
  });
  foot.append(ready, speeds);

  const showNeeds = (missing: readonly string[]): void => {
    open.disabled = forecast.hidden = missing.length > 0;
    needed.hidden = missing.length === 0;
    const lines = missing.length > 0 ? ["Before you open:", ...missing] : [];
    if (lines.join("") !== needed.textContent) needed.replaceChildren(...lines.map((line) => element("p", { textContent: line })));
  };

  game.onChange(() => {
    const { business, locked } = game.builder;
    const returning = !locked && ready.hidden;
    ready.hidden = locked;
    speeds.hidden = !locked;
    if (!locked) showNeeds(game.missing);
    write(forecast, `About ${count(guestsExpected(business), "guest")} today. Wages and rent come to ${money(dailyCosts(business))}.`);
    for (const { speed, button } of buttons) button.setAttribute("aria-pressed", String(speed === game.speed));
    if (returning) (open.disabled ? needed : open).focus();
  });
}

function summaryContents({ day, served, sold, wages, rent, profit, complaints }: Summary, next: () => void): HTMLElement[] {
  const unhappy = complaints.reduce((total, { count: times }) => total + times, 0);
  const line = (name: string, amount: number): HTMLElement =>
    element("tr", {}, element("th", { scope: "row", textContent: name }), element("td", { textContent: money(amount) }));
  const total = line(profit < 0 ? "Lost today" : "Made today", Math.abs(profit));
  total.className = "sum";
  if (profit < 0) total.lastElementChild!.className = "bad";
  const sales = sold.map(({ dish, count: number, takings }) => line(`${number} × ${DISHES[dish].name}`, takings));
  const reasons = complaints.map(({ complaint, count: times }) => `${complaint}: ${times}.`).join(" ");
  const button = element("button", { type: "button", className: "go", textContent: `Get ready for day ${day + 1}` });
  button.addEventListener("click", next);
  return [
    element("h2", { id: "summary-title", textContent: `Day ${day} is done` }),
    element("p", { textContent: `${count(served, "guest")} served, ${unhappy} left unhappy.` }),
    element("table", {}, element("tbody", {}, ...sales, line("Wages", -wages), line("Rent", -rent), total)),
    element("p", { className: "soft", textContent: reasons || "Nobody left unhappy." }),
    button,
  ];
}

function drawSummary(dialog: HTMLDialogElement, game: Game): void {
  let shown: Summary | undefined;
  const next = (): void => game.next();
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    next();
  });
  game.onChange(() => {
    const { summary } = game;
    if (summary === shown) return;
    shown = summary;
    if (!summary) return dialog.close();
    dialog.replaceChildren(...summaryContents(summary, next));
    dialog.showModal();
  });
}

export function drawTrading({ panel, foot, dialog }: Places, game: Game): void {
  drawDay(panel, game);
  // Before the foot, so the dialog has gone by the time the focus moves back to the page.
  drawSummary(dialog, game);
  drawFoot(foot, game);
}
