import { DEBT_LIMIT } from "../cafe/business";
import { DAY_SECONDS, dailyCosts, guestsExpected, type Summary, timeOfDay } from "../cafe/day";
import { type Game, type Speed, SPEEDS } from "../cafe/game";
import { DISHES, runningLow } from "../cafe/menu";
import type { Need } from "../cafe/readiness";
import type { Cause, Verdict } from "../cafe/reputation";
import { GOODS } from "../cafe/stock";
import { count, element, money, write } from "./dom";

interface Places {
  clock: HTMLElement;
  /** Where warnings about the day go. */
  alerts: HTMLElement;
  foot: HTMLElement;
  speeds: HTMLElement;
  dialog: HTMLDialogElement;
}

const SPEED_NAMES: Record<Speed, string> = { 0: "Pause", 1: "1×", 2: "2×", 4: "4×" };
const COMPLAINTS_SHOWN = 3;
/** How long a complaint stays up on the cafe's own clock, so pausing leaves time to read it. */
const COMPLAINT_SECONDS = 20;

function drawClock(clock: HTMLElement, game: Game): void {
  const time = element("b");
  const closes = element("span", { className: "soft", textContent: "Closes 4 pm" });
  const passed = element("b");
  clock.append(element("p", {}, time, closes), element("div", { className: "bar" }, passed));
  game.onChange(() => {
    const { day } = game;
    clock.hidden = !day;
    if (!day) return;
    const now = timeOfDay(day);
    write(time, now ?? "Last guests finishing");
    closes.hidden = !now;
    passed.style.width = `${Math.min(1, day.clock / DAY_SECONDS) * 100}%`;
  });
}

function drawAlerts(alerts: HTMLElement, game: Game): void {
  const low = element("p", { className: "say no" });
  const stock = element("div", {}, low);
  stock.setAttribute("role", "status");
  const complaints = element("div");
  complaints.setAttribute("role", "log");
  complaints.setAttribute("aria-label", "Complaints");
  alerts.append(stock, complaints);
  let told = 0;
  let recent: { note: HTMLElement; until: number }[] = [];

  game.onChange(() => {
    const { day } = game;
    const short = day ? runningLow(day.menu, day.stock) : [];
    low.hidden = short.length === 0;
    write(low, `Running low: ${short.map((good) => GOODS[good].name.toLowerCase()).join(", ")}`);
    if (!day) {
      told = 0;
      recent = [];
      complaints.replaceChildren();
      return;
    }
    for (const why of day.complaints.slice(told)) {
      const note = element("p", { className: "say no", textContent: `A guest left: ${why.toLowerCase()}` });
      complaints.append(note);
      recent.push({ note, until: day.clock + COMPLAINT_SECONDS });
    }
    told = day.complaints.length;
    while (recent.length > COMPLAINTS_SHOWN || recent[0]?.until <= day.clock) recent.shift()!.note.remove();
  });
}

function drawFoot({ foot, speeds }: Pick<Places, "foot" | "speeds">, game: Game): void {
  const forecast = element("p", { className: "say" });
  const debt = element("p", { className: "say no" });
  const shut = element("button", { type: "button" });
  shut.addEventListener("click", () => game.stayClosed());
  const open = element("button", { type: "button", className: "main", textContent: "Open for the day" });
  const needed = element("div", { id: "needed", className: "say", tabIndex: -1 });
  open.setAttribute("aria-describedby", needed.id);
  foot.append(needed, forecast, debt, shut, open);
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

  const showNeeds = (missing: readonly Need[]): void => {
    open.disabled = forecast.hidden = missing.length > 0;
    needed.hidden = shut.hidden = missing.length === 0;
    const lines = missing.length > 0 ? ["Before you open:", ...missing.map(({ text }) => text)] : [];
    if (lines.join("") !== needed.textContent) needed.replaceChildren(...lines.map((line) => element("p", { textContent: line })));
  };

  game.onChange(() => {
    const { business, locked } = game.builder;
    const returning = !locked && foot.hidden;
    foot.hidden = locked;
    speeds.hidden = !game.day;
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
  const button = element("button", { type: "button", className: "main", textContent });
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

export function drawTrading({ clock, alerts, foot, speeds, dialog }: Places, game: Game): void {
  drawClock(clock, game);
  drawAlerts(alerts, game);
  // Before the foot, so the dialog has gone by the time the focus moves back to the page.
  drawSummary(dialog, game);
  drawFoot({ foot, speeds }, game);
}
