import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, createHash } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { can, type Permission } from "./permissions";

export const SESSION_COOKIE = "jdoss_session";
const SESSION_DAYS = 30;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export async function verifyLogin(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user || !user.active) return null;
  const ok = (await bcrypt.compare(password, user.passwordHash)) || (password.trim() !== password && (await bcrypt.compare(password.trim(), user.passwordHash)));
  return ok ? user : null;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (process.env.APP_URL ?? "").startsWith("https:"),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { id: hashToken(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date() || !s.user.active) return null;
  const { passwordHash: _ph, ...user } = s.user;
  void _ph;
  return user;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** For pages: redirects to login when signed out, or to the dashboard when lacking permission. */
export async function requireUser(p?: Permission) {
  const u = await currentUser();
  if (!u) redirect("/admin/login");
  if (p && !can(u.role, p)) redirect("/admin?denied=1");
  return u;
}

/** For server actions and API routes: throws instead of redirecting. */
export async function assertUser(p?: Permission) {
  const u = await currentUser();
  if (!u) throw new AuthError("Please sign in again.");
  if (p && !can(u.role, p)) throw new AuthError("Your role does not allow this action.");
  return u;
}

export class AuthError extends Error {}
