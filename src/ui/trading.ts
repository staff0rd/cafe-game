import { DEBT_LIMIT } from "../cafe/business";
import { type Day, DAY_SECONDS, dailyCosts, guestsExpected, type Summary, takingsOf, timeOfDay } from "../cafe/day";
import { type Game, type Speed, SPEEDS } from "../cafe/game";
import { DISHES, runningLow } from "../cafe/menu";
import type { Cause, Verdict } from "../cafe/reputation";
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
  const debt = element("p", { className: "bad" });
  const shut = element("button", { type: "button" });
  shut.addEventListener("click", () => game.stayClosed());
  const open = element("button", { type: "button", className: "go", textContent: "Open for the day" });
  const needed = element("div", { id: "needed", className: "bad", tabIndex: -1 });
  open.setAttribute("aria-describedby", needed.id);
  const ready = element("div", { className: "ready" }, needed, forecast, debt, open, shut);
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
    needed.hidden = shut.hidden = missing.length === 0;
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
    debt.hidden = business.daysInDebt === 0;
    write(debt, `In debt for ${business.daysInDebt} of ${DEBT_LIMIT} days.`);
    write(shut, `Stay closed today, for ${money(dailyCosts(business))}`);
    for (const { speed, button } of buttons) button.setAttribute("aria-pressed", String(speed === game.speed));
    if (returning) (open.disabled ? needed : open).focus();
  });
}

const CAUSES: Record<Cause, { worse: string; better?: string }> = {
  waiting: { worse: "Waiting for a waiter and for food" },
  prices: { worse: "High prices", better: "Low prices" },
  stock: { worse: "Dishes out of stock" },
  seats: { worse: "No free seats" },
  charm: { worse: "Too few plants and lamps" },
};

const stars = (number: number): string => `${number.toFixed(1)} ${number.toFixed(1) === "1.0" ? "star" : "stars"}`;

function describeReputation({ before, after, rating, reasons }: Verdict): HTMLElement[] {
  // Taken between the figures as shown, so they always add up.
  const change = Number(after.toFixed(1)) - Number(before.toFixed(1));
  const moved = Math.abs(change).toFixed(1);
  const heading = moved === "0.0" ? `Reputation steady at ${stars(after)}` : `Reputation ${change > 0 ? "up" : "down"} ${moved} to ${stars(after)}`;
  const shown = reasons.filter((reason) => Math.abs(reason.stars) >= 0.05);
  const lines = shown.map(({ cause, stars: by }) => {
    const { worse, better } = CAUSES[cause];
    return element("li", { textContent: by < 0 ? `${worse}: −${(-by).toFixed(1)}` : `${better ?? worse}: +${by.toFixed(1)}` });
  });
  return [
    element("h3", { textContent: heading }),
    element("p", { className: "soft", textContent: rating === undefined ? "No guests came, so nobody talked about it." : `Guests gave the day ${rating.toFixed(1)} of 5 stars.` }),
    ...(lines.length > 0 ? [element("ul", { className: "soft" }, ...lines)] : []),
  ];
}

function describeDay({ served, sold, wages, rent, profit, complaints, reputation }: Summary): HTMLElement[] {
  const unhappy = complaints.reduce((total, { count: times }) => total + times, 0);
  const line = (name: string, amount: number): HTMLElement =>
    element("tr", {}, element("th", { scope: "row", textContent: name }), element("td", { textContent: money(amount) }));
  const total = line(profit < 0 ? "Lost today" : "Made today", Math.abs(profit));
  total.className = "sum";
  if (profit < 0) total.lastElementChild!.className = "bad";
  const sales = sold.map(({ dish, count: number, takings }) => line(`${number} × ${DISHES[dish].name}`, takings));
  const reasons = complaints.map(({ complaint, count: times }) => `${complaint}: ${times}.`).join(" ");
  return [
    element("p", { textContent: `${count(served, "guest")} served, ${unhappy} left unhappy.` }),
    ...(reasons ? [element("p", { className: "soft", textContent: reasons })] : []),
    element("table", {}, element("tbody", {}, ...sales, line("Wages", -wages), line("Rent", -rent), total)),
    ...describeReputation(reputation),
  ];
}

function action(textContent: string, act: () => void): HTMLElement {
  const button = element("button", { type: "button", className: "go", textContent });
  button.addEventListener("click", act);
  return button;
}

function summaryContents(summary: Summary, next: () => void): HTMLElement[] {
  const { day, daysInDebt } = summary;
  const left = DEBT_LIMIT - daysInDebt;
  const warning = `You are in debt. ${left} more ${left === 1 ? "day" : "days"} like this and the cafe closes.`;
  return [
    element("h2", { id: "summary-title", textContent: `Day ${day} is done` }),
    ...describeDay(summary),
    ...(daysInDebt > 0 ? [element("p", { className: "bad", textContent: warning })] : []),
    action(`Get ready for day ${day + 1}`, next),
  ];
}

/** The end of a cafe, with how its last day went unless that was before a reload. */
function brokeContents({ builder: { business } }: Game, summary: Summary | undefined, again: () => void): HTMLElement[] {
  const { day, cash, reputation } = business;
  const story = `${DEBT_LIMIT} days in debt in a row, ${money(cash)} at the end. You kept it going for ${count(day, "day")} and finished on ${stars(reputation)}.`;
  return [
    element("h2", { id: "summary-title", textContent: "The cafe has closed" }),
    element("p", { textContent: story }),
    ...(summary ? describeDay(summary) : []),
    action("Start a new cafe", again),
  ];
}

function drawSummary(dialog: HTMLDialogElement, game: Game): void {
  let shown: Summary | "broke" | undefined;
  const moveOn = (): void => (game.broke ? game.startAgain() : game.next());
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    moveOn();
  });
  game.onChange(() => {
    const { summary, broke } = game;
    const showing = broke ? "broke" : summary;
    if (showing === shown) return;
    shown = showing;
    if (!showing) return dialog.close();
    dialog.replaceChildren(...(showing === "broke" ? brokeContents(game, summary, moveOn) : summaryContents(showing, moveOn)));
    dialog.showModal();
  });
}

export function drawTrading({ panel, foot, dialog }: Places, game: Game): void {
  drawDay(panel, game);
  // Before the foot, so the dialog has gone by the time the focus moves back to the page.
  drawSummary(dialog, game);
  drawFoot(foot, game);
}
