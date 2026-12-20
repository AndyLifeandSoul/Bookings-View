/** Whether this email is an HQ login (listed in HQ_ADMIN_EMAILS, comma-separated). */
export function isHqEmail(email: string): boolean {
  const allowed = (process.env.HQ_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
