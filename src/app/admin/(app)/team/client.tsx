"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition, startTransition } from "react";
import type { Role } from "@prisma/client";
import { createTeamMember, updateTeamMember, type Result } from "../../actions";

type U = { id: string; name: string; email: string; role: Role; active: boolean; last: string };

export function TeamTable({ users, roles, meId }: { users: U[]; roles: Record<Role, string>; meId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (id: string, p: Parameters<typeof updateTeamMember>[1]) => start(async () => { const r = await updateTeamMember(id, p); setMsg(r.error ? { ok: false, t: r.error } : { ok: true, t: r.message ?? "Updated." }); router.refresh(); });
  return (
    <div className={pending ? "opacity-70" : ""}>
      {msg && <p role="status" className={`mb-3 text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.t}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-[10px] uppercase tracking-[0.16em] text-taupe"><tr><th className="py-2 pr-4 font-medium">Person</th><th className="py-2 pr-4 font-medium">Role</th><th className="py-2 pr-4 font-medium">Last sign-in</th><th className="py-2 font-medium"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                <td className="py-3 pr-4"><p>{u.name}{u.id === meId && <span className="text-xs text-taupe"> (you)</span>}</p><p className="text-xs text-taupe">{u.email}</p></td>
                <td className="py-3 pr-4">
                  <label className="sr-only" htmlFor={`r-${u.id}`}>Role for {u.name}</label>
                  <select id={`r-${u.id}`} value={u.role} disabled={u.id === meId} onChange={(e) => run(u.id, { role: e.target.value as Role })} className="field py-1.5 text-sm">
                    {Object.entries(roles).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </td>
                <td className="py-3 pr-4 text-xs text-taupe">{u.last}</td>
                <td className="py-3 text-right whitespace-nowrap">
                  <button type="button" className="text-xs underline" onClick={() => { const p = window.prompt(`New password for ${u.name} (10+ characters)`); if (p) run(u.id, { password: p }); }}>Reset password</button>
                  {u.id !== meId && <button type="button" className="ml-3 text-xs underline" onClick={() => run(u.id, { active: !u.active })}>{u.active ? "Deactivate" : "Reactivate"}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function NewMember({ roles }: { roles: Record<Role, string> }) {
  const [state, action, pending] = useActionState<Result, FormData>(createTeamMember, {});
  const e = (k: string) => state.errors?.[k] && <p className="mt-1 text-sm text-danger">{state.errors[k]}</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="space-y-4" key={state.ok ? state.message : "f"}>
      <div><label className="label" htmlFor="m-name">Name</label><input id="m-name" name="name" className="field" />{e("name")}</div>
      <div><label className="label" htmlFor="m-email">Email</label><input id="m-email" name="email" type="email" className="field" />{e("email")}</div>
      <div><label className="label" htmlFor="m-role">Role</label><select id="m-role" name="role" defaultValue="CREATIVE" className="field">{Object.entries(roles).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{e("role")}</div>
      <div><label className="label" htmlFor="m-pw">Temporary password</label><input id="m-pw" name="password" type="text" autoComplete="new-password" className="field" />{e("password")}<p className="mt-1 text-xs text-taupe">Share it privately. They can be given a new one any time.</p></div>
      <button className="btn-dark w-full" disabled={pending}>{pending ? "Adding…" : "Add member"}</button>
      {(state.message || state.error) && <p role="status" className={`text-sm ${state.error ? "text-danger" : "text-success"}`}>{state.error ?? state.message}</p>}
    </form>
  );
}
