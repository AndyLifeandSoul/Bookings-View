import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma";
import { asSystem, explicitScope } from "./company-context";

/**
 * Standard Next.js-safe Prisma singleton: in dev, hot-reloading re-executes
 * this module on every change, so without caching on `globalThis` you'd
 * open a new pool of DB connections on every save.
 */
const globalForPrisma = globalThis as unknown as { prismaBase?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

/** The plain client, with no company checks. Only for the company lookup itself (lib/db/request-scope.ts). */
export const basePrisma = globalForPrisma.prismaBase ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaBase = basePrisma;
}

/**
 * Multi-company, observe stage: every query is checked for a known company
 * (set with withCompany/asSystem, or worked out from the request: the
 * signed-in login, or the venue or booking in the address). Queries with
 * none are logged once per place, as "[company-scope] missing ...", to list
 * every place that still needs one before the database starts enforcing it.
 * Nothing is blocked, delayed or changed: the check runs alongside the
 * query, and a fault in it never touches the query.
 */
const reported = new Set<string>();

/** Tables that belong to no company (sign-in rate limits, the company list itself). */
const SHARED_MODELS = new Set(["RateLimitBucket", "Company", "EmailSuppression", "WebsiteEnquiry", "HqEvent", "HqSetting", "HelpStat", "HqMember"]);

async function observe(model: string | undefined, operation: string) {
  if (!model || SHARED_MODELS.has(model) || explicitScope()) return;
  const { resolveRequestScope } = await import("./request-scope");
  const resolved = await asSystem("resolving", () => resolveRequestScope());
  if (resolved.scope) return;
  const frame =
    new Error().stack
      ?.split("\n")
      .slice(1)
      .map((l) => l.trim())
      .find((l) => !l.includes("node_modules") && !l.includes("lib/db/") && !l.includes("node:internal")) ?? "unknown";
  const key = `${resolved.where}|${model}.${operation}|${frame}`;
  if (reported.has(key) || reported.size > 2000) return;
  reported.add(key);
  console.warn(`[company-scope] missing ${model}.${operation} where=${resolved.where} at=${frame}`);
}

export const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      $allOperations({ model, operation, args, query }) {
        // Checked alongside the query, never before it: holding a query back
        // stalls Prisma's batching and $transaction([...]) lists. And the
        // check must never break or delay a query.
        observe(model, operation).catch(() => {});
        return query(args);
      },
    },
  },
});

/** The client inside prisma.$transaction(async (tx) => ...), with the same company check. */
export type DbTransaction = Parameters<Extract<Parameters<typeof prisma.$transaction>[0], (...args: never[]) => unknown>>[0];
/** Either the client or a transaction, for helpers that work inside or outside one. */
export type Db = DbTransaction | typeof prisma;
