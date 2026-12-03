/** What a staff password needs (audit S5). Long beats complicated: no symbol rules, just length. */
export const MIN_PASSWORD_LENGTH = 10;

const COMMON = new Set(["password1", "password12", "password123", "1234567890", "qwertyuiop", "letmein123", "welcome123", "iloveyou12", "bookmein123"]);

export function passwordProblem(password: string, email: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters. Three or four words together works well.`;
  if (password.length > 200) return "That password is too long.";
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "That password is too common. Try three or four words together.";
  const local = email.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) return "Don't use your email address in your password.";
  if (/^(.)\1+$/.test(password)) return "That password is too easy to guess.";
  return null;
}
