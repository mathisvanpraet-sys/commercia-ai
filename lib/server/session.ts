import { cookies } from "next/headers";
import { findUser, signSession, verifySession, type User } from "@/lib/server/store";

const cookieName = "commercia_session";

export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (!token) return null;
  const userId = verifySession(token);
  if (!userId) return null;
  return findUser(userId);
}

export async function setSession(userId: string) {
  const jar = await cookies();
  jar.set(cookieName, signSession(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(cookieName);
}
