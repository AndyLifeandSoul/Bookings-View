import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Which company the current piece of work is for.
 *
 * Every database query belongs to exactly one company (Life & Soul, or a
 * later client), except a few that are deliberately across all of them:
 * signing in (the login doesn't know its company until it's found), the
 * scheduled jobs that loop over every company, and payment notifications
 * that arrive before we know whose payment it is. Those run "as system",
 * with a reason, so they're easy to find and review.
 *
 * Part of the multi-company work. In this first stage nothing is blocked:
 * the database client only notes queries that ran with no company known
 * (see lib/db/client.ts), to find every place that still needs one. A
 * later stage makes the database itself refuse them.
 */
export type CompanyScope = { companyId: string } | { system: string };

const storage = new AsyncLocalStorage<CompanyScope>();

/** Runs fn with every database query inside it belonging to this company. */
export function withCompany<T>(companyId: string, fn: () => Promise<T>): Promise<T> {
  return storage.run({ companyId }, fn);
}

/** Runs fn as deliberate cross-company work (sign-in, scheduled jobs). The reason shows in logs. */
export function asSystem<T>(reason: string, fn: () => Promise<T>): Promise<T> {
  return storage.run({ system: reason }, fn);
}

/** The scope set by withCompany/asSystem around the current code, if any. */
export function explicitScope(): CompanyScope | null {
  return storage.getStore() ?? null;
}

/** The company id of a scope, or null for system work and no scope. */
export function scopeCompanyId(scope: CompanyScope | null): string | null {
  return scope && "companyId" in scope ? scope.companyId : null;
}
