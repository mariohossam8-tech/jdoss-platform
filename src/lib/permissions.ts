import type { Role } from "@prisma/client";

export type Permission =
  | "design.edit"
  | "design.delete"
  | "category.manage"
  | "collection.manage"
  | "production.view"
  | "reports.view"
  | "team.manage"
  | "integrations.manage"
  | "inquiries.view"
  | "ai.run";

const MATRIX: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    "design.edit", "design.delete", "category.manage", "collection.manage", "production.view",
    "reports.view", "team.manage", "integrations.manage", "inquiries.view", "ai.run",
  ],
  CREATIVE: ["design.edit", "design.delete", "category.manage", "collection.manage", "production.view", "ai.run"],
  PRODUCTION: ["production.view"],
  MANAGEMENT: ["production.view", "reports.view", "inquiries.view", "collection.manage"],
};

export function can(role: Role | undefined | null, p: Permission) {
  return !!role && MATRIX[role].includes(p);
}

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  CREATIVE: "Creative Team",
  PRODUCTION: "Production Team",
  MANAGEMENT: "Management",
};

export const ROLE_SUMMARY: Record<Role, string> = {
  SUPER_ADMIN: "Everything, including team accounts and API keys.",
  CREATIVE: "Upload, edit and organise designs, categories and collections. Runs AI tools.",
  PRODUCTION: "Reads every design including dimensions, materials and production notes.",
  MANAGEMENT: "Reads designs, reports and inquiries. Curates collections.",
};
