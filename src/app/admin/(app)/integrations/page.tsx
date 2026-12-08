import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { INTEGRATIONS } from "@/lib/secrets";
import { PageHead, Card, timeAgo } from "@/components/admin-ui";
import { KeyForm } from "./key-form";

export default async function Integrations() {
  await requireUser("integrations.manage");
  const rows = await db.integrationSetting.findMany();
  return (
    <>
      <PageHead title="Integrations" eyebrow="AI services & API keys" />
      <div className="max-w-4xl space-y-6 p-6 md:p-10">
        <p className="text-sm leading-relaxed text-taupe">
          Keys are encrypted (AES-256-GCM) before they are stored and are only ever read by the server and the background worker. They never reach a browser, and this page only shows the last four characters.
        </p>
        {INTEGRATIONS.map((i) => {
          const row = rows.find((r) => r.key === i.key);
          const fromEnv = !row && !!process.env[i.key];
          return (
            <Card key={i.key} title={i.name} action={<span className={`text-xs ${row || fromEnv ? "text-success" : "text-taupe"}`}>{row ? `Configured ${row.hint}` : fromEnv ? "Set by server environment" : "Not configured"}</span>}>
              <p className="text-sm text-taupe">{i.purpose}</p>
              <p className="mt-1 text-xs text-taupe">Used from phase {i.phase}. Create a key at <a className="underline" href={i.url} target="_blank" rel="noreferrer">{new URL(i.url).host}</a>.</p>
              {row && <p className="mt-1 text-xs text-taupe">Last changed {timeAgo(row.updatedAt)}{row.updatedBy ? ` by ${row.updatedBy}` : ""}.</p>}
              <KeyForm k={i.key} configured={!!row || fromEnv} />
            </Card>
          );
        })}
      </div>
    </>
  );
}
