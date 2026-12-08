import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ROLE_LABEL, ROLE_SUMMARY } from "@/lib/permissions";
import { PageHead, Card, timeAgo } from "@/components/admin-ui";
import { TeamTable, NewMember } from "./client";

export default async function Team() {
  const me = await requireUser("team.manage");
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { createdAt: "asc" }] });
  return (
    <>
      <PageHead title="Team & roles" eyebrow={`${users.filter((u) => u.active).length} active accounts`} />
      <div className="grid gap-6 p-6 md:p-10 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Accounts">
            <TeamTable meId={me.id} users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, last: u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never" }))} roles={ROLE_LABEL} />
          </Card>
          <Card title="What each role can do">
            <dl className="grid gap-4 sm:grid-cols-2">
              {Object.entries(ROLE_SUMMARY).map(([r, s]) => <div key={r}><dt className="font-display text-xl">{ROLE_LABEL[r as keyof typeof ROLE_LABEL]}</dt><dd className="text-sm text-taupe">{s}</dd></div>)}
            </dl>
          </Card>
        </div>
        <Card title="Add a team member"><NewMember roles={ROLE_LABEL} /></Card>
      </div>
    </>
  );
}
