"use server";
import { z } from "zod";
import { db } from "@/lib/db";

export type InquiryState = { ok?: boolean; error?: string; errors?: Record<string, string>; values?: Record<string, string> };

const schema = z.object({
  name: z.string().trim().min(2, "Please tell us your name."),
  email: z.string().trim().email("Please enter a valid email address."),
  phone: z.string().trim().max(40).optional(),
  eventType: z.string().trim().max(60).optional(),
  eventDate: z.string().trim().max(80).optional(),
  guests: z.string().trim().max(40).optional(),
  message: z.string().trim().min(10, "A sentence or two helps us prepare.").max(5000),
});

export async function submitInquiry(_: InquiryState, fd: FormData): Promise<InquiryState> {
  const values = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  if (values.company_website) return { ok: true };
  const r = schema.safeParse(values);
  if (!r.success) {
    const errors: Record<string, string> = {};
    r.error.issues.forEach((i) => (errors[String(i.path[0])] ??= i.message));
    return { errors, values };
  }
  try {
    await db.inquiry.create({ data: r.data });
    await db.activity.create({ data: { action: "inquiry", entityType: "inquiry", summary: `New inquiry from ${r.data.name} (${r.data.eventType ?? "event"})` } });
    return { ok: true };
  } catch {
    return { error: "We could not send that just now. Please try again.", values };
  }
}
