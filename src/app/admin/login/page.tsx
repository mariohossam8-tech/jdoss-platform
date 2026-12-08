import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "./form";
import { Wordmark } from "@/components/brand";

export const metadata: Metadata = { title: "Team sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await currentUser()) redirect("/admin");
  const { next } = await searchParams;
  return (
    <main className="grid min-h-screen md:grid-cols-2">
      <div className="grain relative hidden flex-col justify-between bg-burgundy p-12 text-ivory md:flex">
        <Wordmark stacked className="items-start! [&>span]:items-start!" />
        <p className="display max-w-md text-5xl">The studio, <em>behind the scenes.</em></p>
      </div>
      <div className="flex items-center justify-center bg-ivory px-6 py-16">
        <div className="w-full max-w-sm">
          <div className="mb-10 md:hidden"><Wordmark /></div>
          <h1 className="display text-5xl">Team sign in</h1>
          <p className="mt-3 text-sm text-taupe">Access the design libraries, AI studio and workspace.</p>
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
