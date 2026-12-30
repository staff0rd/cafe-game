import type { PieceType } from "./layout";

export type Role = "barista" | "cook" | "waiter";

export interface StaffMember {
  id: number;
  role: Role;
  name: string;
  /** Seeds how they look. */
  look: number;
}

export const ROLES: Record<Role, { name: string; wage: number; does: string; bench?: PieceType }> = {
  barista: { name: "Barista", wage: 25, does: "Makes drinks at a coffee machine", bench: "coffee" },
  cook: { name: "Cook", wage: 25, does: "Makes food at a kitchen bench", bench: "kitchen" },
  waiter: { name: "Waiter", wage: 20, does: "Takes orders and carries them to tables" },
};

const NAMES = ["Priya", "Kofi", "Mei", "Tom", "Ines", "Jonah", "Sana", "Ruben", "Bea", "Arlo"] as const;
export const MOST_STAFF = NAMES.length;

/** The staff with someone new, who has a name nobody else there has. */
export function withHire(staff: readonly StaffMember[], role: Role): readonly StaffMember[] {
  const name = NAMES.find((option) => staff.every((member) => member.name !== option));
  if (!name) return staff;
  const id = Math.max(0, ...staff.map((member) => member.id)) + 1;
  return [...staff, { id, role, name, look: id * 13 - 2 }];
}

export const STARTING_STAFF = (["barista", "cook", "waiter"] as const).reduce<readonly StaffMember[]>(withHire, []);

export const wagesOf = (staff: readonly StaffMember[]): number => staff.reduce((total, { role }) => total + ROLES[role].wage, 0);
