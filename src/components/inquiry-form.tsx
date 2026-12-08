"use client";
import { useActionState, startTransition } from "react";
import { submitInquiry, type InquiryState } from "@/app/(site)/actions";

export function InquiryForm({ dark = false }: { dark?: boolean }) {
  const [state, action, pending] = useActionState<InquiryState, FormData>(submitInquiry, {});
  const field = dark ? "field border-ivory/25 bg-transparent text-ivory placeholder:text-ivory/40 focus:border-ivory" : "field";
  const label = dark ? "label text-ivory/60" : "label";
  if (state.ok)
    return (
      <div role="status" className="py-10">
        <p className="display text-4xl">Thank you.</p>
        <p className={`mt-3 ${dark ? "text-ivory/75" : "text-taupe"}`}>Your inquiry has reached our design team. We will reply within two working days.</p>
      </div>
    );
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="grid gap-5 sm:grid-cols-2" noValidate>
      <div>
        <label className={label} htmlFor="iq-name">Your name</label>
        <input id="iq-name" name="name" className={field} autoComplete="name" required defaultValue={state.values?.name} aria-invalid={!!state.errors?.name} aria-describedby="iq-name-e" />
        {state.errors?.name && <p id="iq-name-e" className="mt-1 text-sm text-danger">{state.errors.name}</p>}
      </div>
      <div>
        <label className={label} htmlFor="iq-email">Email</label>
        <input id="iq-email" name="email" type="email" className={field} autoComplete="email" required defaultValue={state.values?.email} aria-invalid={!!state.errors?.email} aria-describedby="iq-email-e" />
        {state.errors?.email && <p id="iq-email-e" className="mt-1 text-sm text-danger">{state.errors.email}</p>}
      </div>
      <div>
        <label className={label} htmlFor="iq-phone">Phone <span className="normal-case tracking-normal opacity-60">(optional)</span></label>
        <input id="iq-phone" name="phone" type="tel" className={field} autoComplete="tel" defaultValue={state.values?.phone} />
      </div>
      <div>
        <label className={label} htmlFor="iq-type">Occasion</label>
        <select id="iq-type" name="eventType" className={field} defaultValue={state.values?.eventType ?? "Wedding"}>
          {["Wedding", "Engagement", "Private celebration", "Corporate event", "Product launch", "Gala dinner", "Conference", "Other"].map((o) => <option key={o} className="text-ink">{o}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="iq-date">Date or season</label>
        <input id="iq-date" name="eventDate" className={field} placeholder="e.g. Spring 2027" defaultValue={state.values?.eventDate} />
      </div>
      <div>
        <label className={label} htmlFor="iq-guests">Guests</label>
        <input id="iq-guests" name="guests" className={field} placeholder="Approximate number" defaultValue={state.values?.guests} />
      </div>
      <div className="sm:col-span-2">
        <label className={label} htmlFor="iq-msg">Tell us about it</label>
        <textarea id="iq-msg" name="message" rows={5} className={field} required defaultValue={state.values?.message} aria-invalid={!!state.errors?.message} aria-describedby="iq-msg-e" />
        {state.errors?.message && <p id="iq-msg-e" className="mt-1 text-sm text-danger">{state.errors.message}</p>}
      </div>
      <input type="text" name="company_website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="sm:col-span-2">
        <button className={dark ? "btn border border-ivory bg-ivory text-burgundy hover:bg-transparent hover:text-ivory" : "btn-dark"} disabled={pending}>
          {pending ? "Sending…" : "Send inquiry"}
        </button>
        {state.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
      </div>
    </form>
  );
}
