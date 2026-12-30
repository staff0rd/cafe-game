import type { Builder } from "../cafe/builder";
import { type Business, hire, letGo, SHOP } from "../cafe/business";
import { assignBenches } from "../cafe/spots";
import { MOST_STAFF, type Role, ROLES, type StaffMember } from "../cafe/staff";
import { count, element, money, write } from "./dom";

function describe({ role }: StaffMember, atBench: boolean): HTMLElement {
  const { name, wage, bench } = ROLES[role];
  const idle = bench && !atBench;
  const words = `${name}, ${money(wage)} a day${idle ? `. Has no ${SHOP[bench].name.toLowerCase()} to work at` : ""}`;
  return element("p", { className: idle ? "bad" : "soft", textContent: words });
}

/** Points out benches that nobody works at. */
function describeBenches(benches: readonly { id: number; type: keyof typeof SHOP }[], used: ReadonlySet<number>): string {
  const idle = benches.filter(({ id }) => !used.has(id));
  return (Object.keys(ROLES) as Role[])
    .flatMap((role) => {
      const { bench } = ROLES[role];
      const number = idle.filter(({ type }) => type === bench).length;
      return bench && number > 0 ? `${count(number, SHOP[bench].name.toLowerCase(), "es")} with no ${role}.` : [];
    })
    .join(" ");
}

export function drawStaffPanel(panel: HTMLElement, builder: Builder): void {
  const team = element("div", { className: "list" });
  const idle = element("p", { className: "bad" });
  const full = element("p", { className: "soft", textContent: `There is only room for ${MOST_STAFF} staff.` });
  const buttons = (Object.keys(ROLES) as Role[]).map((role) => {
    const { name, does, wage } = ROLES[role];
    const button = element("button", { type: "button", textContent: "Hire" });
    button.setAttribute("aria-label", `Hire a ${role}`);
    button.addEventListener("click", () => builder.manage((business) => hire(business, role)));
    const row = element(
      "div",
      { className: "row" },
      element("div", {}, element("h3", { textContent: name }), element("p", { className: "soft", textContent: `${does}. ${money(wage)} a day.` })),
      button,
    );
    return { button, row };
  });
  panel.append(team, idle, element("h2", { textContent: "Hire" }), full, element("div", { className: "list" }, ...buttons.map(({ row }) => row)));

  let shown: Pick<Business, "staff"> & Pick<Builder, "service"> | undefined;
  builder.onChange(() => {
    const { business: { staff }, service } = builder;
    if (shown?.staff === staff && shown.service === service) return;
    shown = { staff, service };
    const atBenches = assignBenches(staff, service.benches);
    const rows = staff.map((member) => {
      const button = element("button", { type: "button", textContent: "Let go" });
      button.setAttribute("aria-label", `Let ${member.name} go`);
      button.addEventListener("click", () => {
        const at = builder.business.staff.findIndex(({ id }) => id === member.id);
        builder.manage((business) => letGo(business, member.id));
        const left = team.querySelectorAll("button");
        (left[Math.min(at, left.length - 1)] ?? buttons[0].button).focus();
      });
      return element("div", { className: "row" }, element("div", {}, element("h3", { textContent: member.name }), describe(member, atBenches.has(member.id))), button);
    });
    team.replaceChildren(...(rows.length > 0 ? rows : [element("p", { textContent: "Nobody works here yet." })]));
    write(idle, describeBenches(service.benches, new Set([...atBenches.values()].map(({ id }) => id))));
    idle.hidden = !idle.textContent;
    full.hidden = staff.length < MOST_STAFF;
    for (const { button } of buttons) button.disabled = staff.length >= MOST_STAFF;
  });
}
