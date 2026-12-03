"use server";

import { completePasswordReset } from "@/lib/auth/password-reset";

export async function resetPassword(token: string, password: string, confirm: string) {
  return completePasswordReset(String(token), String(password), String(confirm));
}
