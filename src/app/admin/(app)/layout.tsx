import { requireUser } from "@/lib/auth";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { AdminNav } from "@/components/admin-nav";
import { logout } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workspace", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const items = [
    { href: "/admin", label: "Dashboard", icon: "LayoutDashboard" as const },
    { href: "/admin/search", label: "Search everything", icon: "Search" as const },
    { href: "/admin/designs?library=WEDDING", label: "Wedding library", icon: "Heart" as const, match: "library=WEDDING" },
    { href: "/admin/designs?library=CORPORATE", label: "Corporate library", icon: "Building2" as const, match: "library=CORPORATE" },
    ...(can(user.role, "category.manage") ? [{ href: "/admin/categories", label: "Categories", icon: "FolderTree" as const }] : []),
    { href: "/admin/collections", label: "Collections", icon: "Library" as const },
    ...(can(user.role, "ai.run") ? [{ href: "/admin/studio", label: "Video to photo", icon: "Film" as const }] : []),
    ...(can(user.role, "ai.run") ? [{ href: "/admin/jobs", label: "AI & processing", icon: "Activity" as const }] : []),
    ...(can(user.role, "inquiries.view") ? [{ href: "/admin/inquiries", label: "Inquiries", icon: "Inbox" as const }] : []),
    ...(can(user.role, "team.manage") ? [{ href: "/admin/team", label: "Team & roles", icon: "Users" as const }] : []),
    ...(can(user.role, "integrations.manage") ? [{ href: "/admin/integrations", label: "Integrations", icon: "KeyRound" as const }] : []),
  ];
  return (
    <div className="min-h-screen bg-paper">
      <AdminNav items={items} user={{ name: user.name, role: ROLE_LABEL[user.role] }} logout={logout} />
      <div className="lg:pl-64">{children}</div>
    </div>
  );
}
