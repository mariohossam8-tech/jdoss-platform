import type { Metadata } from "next";
import { InquiryForm } from "@/components/inquiry-form";

export const metadata: Metadata = { title: "Inquire" };

export default function Contact() {
  return (
    <section className="grain relative min-h-screen bg-burgundy text-ivory">
      <div className="mx-auto grid max-w-[1600px] gap-16 px-6 pb-24 pt-36 md:grid-cols-12 md:px-10 md:pt-44">
        <div className="md:col-span-5">
          <p className="eyebrow text-ivory/60">Inquire</p>
          <h1 className="display mt-5 text-[clamp(3rem,7vw,7rem)]">Let’s design <em>yours.</em></h1>
          <p className="mt-8 max-w-md text-[15px] leading-relaxed text-ivory/75">Share a few details about your celebration or event. A member of our design team will reply within two working days to arrange a first conversation.</p>
        </div>
        <div className="md:col-span-7"><InquiryForm dark /></div>
      </div>
    </section>
  );
}
