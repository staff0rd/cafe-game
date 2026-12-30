import type { PieceType } from "./layout";

export type Role = "barista" | "cook" | "waiter";

export interface StaffMember {
  id: number;
  role: Role;
  name: string;
  /** Seeds how they look. */
  look: number;
}

export const ROLES: Record<Role, { wage: number; bench?: PieceType }> = {
  barista: { wage: 25, bench: "coffee" },
  cook: { wage: 25, bench: "kitchen" },
  waiter: { wage: 20 },
};

export const STARTING_STAFF: readonly StaffMember[] = [
  { id: 1, role: "barista", name: "Priya", look: 11 },
  { id: 2, role: "cook", name: "Kofi", look: 24 },
  { id: 3, role: "waiter", name: "Mei", look: 37 },
];

export const wagesOf = (staff: readonly StaffMember[]): number => staff.reduce((total, { role }) => total + ROLES[role].wage, 0);
