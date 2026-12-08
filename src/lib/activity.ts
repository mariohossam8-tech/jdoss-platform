import { db } from "./db";

export async function logActivity(
  userId: string | null | undefined,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
) {
  await db.activity.create({ data: { userId: userId ?? null, action, entityType, entityId, summary } });
}
