import { type Business, SHOP } from "./business";
import { DISH_IDS, DISHES, dishesToOffer } from "./menu";
import { assignBenches, type ServiceSpots } from "./spots";
import { ROLES, type Role } from "./staff";

/** What the cafe still needs before it can open. */
export function whatIsMissing({ staff, menu, stock }: Business, { seats, benches }: ServiceSpots): string[] {
  const missing: string[] = [];
  if (seats.length === 0) missing.push("Put a chair beside a table, where people can get to it");
  if (!staff.some(({ role }) => role === "waiter")) missing.push("Hire a waiter");

  const worked = new Set([...assignBenches(staff, benches).values()].map(({ type }) => type));
  if (dishesToOffer(menu, stock, worked).length > 0) return missing;

  const makers = (Object.keys(ROLES) as Role[]).filter((role) => DISH_IDS.some((id) => menu[id].on && DISHES[id].bench === ROLES[role].bench));
  const withBench = makers.filter((role) => benches.some(({ type }) => type === ROLES[role].bench));
  if (makers.length === 0) missing.push("Put a dish on the menu");
  else if (withBench.length === 0) missing.push(`Buy a ${makers.map((role) => SHOP[ROLES[role].bench!].name.toLowerCase()).join(" or a ")} to make what is on the menu`);
  else if (!withBench.some((role) => worked.has(ROLES[role].bench!))) missing.push(`Hire a ${withBench.join(" or a ")}`);
  else missing.push("Order stock for something on the menu");
  return missing;
}
