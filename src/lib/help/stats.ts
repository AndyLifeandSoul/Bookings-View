import { prisma } from "@/lib/db/client";
import { asSystem } from "@/lib/db/company-context";

/** Counts a read of an article. Never fails the page. */
export async function recordHelpView(slug: string): Promise<void> {
  await asSystem("help", () =>
    prisma.helpStat.upsert({ where: { slug }, update: { views: { increment: 1 } }, create: { slug, views: 1 } }),
  ).catch(() => {});
}

export async function recordHelpFeedback(slug: string, helpful: boolean): Promise<void> {
  await asSystem("help", () =>
    prisma.helpStat.upsert({
      where: { slug },
      update: helpful ? { helpful: { increment: 1 } } : { notHelpful: { increment: 1 } },
      create: { slug, helpful: helpful ? 1 : 0, notHelpful: helpful ? 0 : 1 },
    }),
  ).catch(() => {});
}

/** The most read articles, or a sensible starting list before there's enough reading. */
export async function mostRead(known: string[], fallback: string[], take = 5): Promise<string[]> {
  const rows = await asSystem("help", () => prisma.helpStat.findMany({ where: { views: { gte: 3 } }, orderBy: { views: "desc" }, take: 20, select: { slug: true } })).catch(() => []);
  const read = rows.map((r) => r.slug).filter((s) => known.includes(s));
  return [...new Set([...read, ...fallback])].slice(0, take);
}
