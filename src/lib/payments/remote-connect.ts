import { fetchCustomerApi } from "@/lib/pre-order/links";

/**
 * Settings, Payments talks to the guest site for anything needing the
 * venue's payment keys: the guest site is the only place that holds them.
 * Each call returns a message fit to show the owner when it fails.
 */
async function call<T>(path: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) return { ok: false, error: "Payments can't be set up from here yet. Contact support." };
  let res: Response;
  try {
    res = await fetchCustomerApi(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": secret },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "Couldn't reach the payment service. Try again in a minute." };
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) return { ok: false, error: json.error ?? `The payment service answered ${res.status}.` };
  return { ok: true, data: json };
}

export function connectPaymentAccount(accountCode: string, apiKey: string, connectedBy: string) {
  return call<{ env: "sandbox" | "live"; reused: boolean }>("/api/internal/payments/connect", { accountCode, apiKey, connectedBy });
}

export function startConnectionTest(accountCode: string, returnUrl: string) {
  return call<{ checkoutUrl: string | null }>("/api/internal/payments/test", { accountCode, action: "start", returnUrl });
}

export function checkConnectionTest(accountCode: string) {
  return call<{ status: "none" | "waiting" | "passed" }>("/api/internal/payments/test", { accountCode, action: "check" });
}
