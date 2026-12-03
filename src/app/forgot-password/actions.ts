"use server";

import { headers } from "next/headers";
import { requestPasswordReset } from "@/lib/auth/password-reset";

export async function forgotPassword(email: string): Promise<{ ok: true }> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  const ip = h.get("x-real-ip")?.trim() || (xff ? xff.split(",").map((s) => s.trim()).filter(Boolean).pop() : undefined) || "unknown";
  await requestPasswordReset(String(email ?? ""), ip);
  return { ok: true };
}
