"use client";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { cancelJob, retryJob } from "../../actions";

export function JobActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (status === "FAILED" || status === "CANCELLED") return <button type="button" className="text-xs underline" disabled={pending} onClick={() => start(async () => { await retryJob(id); router.refresh(); })}>Retry</button>;
  if (status === "QUEUED") return <button type="button" className="text-xs underline" disabled={pending} onClick={() => start(async () => { await cancelJob(id); router.refresh(); })}>Cancel</button>;
  return null;
}

export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => router.refresh(), 3000); return () => clearInterval(t); }, [router]);
  return <span className="flex items-center gap-2 text-xs text-taupe"><span className="h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden />Live</span>;
}
