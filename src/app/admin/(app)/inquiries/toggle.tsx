"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { markInquiry } from "../../actions";

export function HandledToggle({ id, handled }: { id: string; handled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <button type="button" disabled={pending} className="mt-1 underline" onClick={() => start(async () => { await markInquiry(id, !handled); router.refresh(); })}>{handled ? "Mark as new" : "Mark as handled"}</button>;
}
