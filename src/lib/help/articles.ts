/**
 * The in-app guide: every article, in the order the sections list them.
 * Content lives in content-*.ts; the shape and helpers in types.ts.
 */
import { SERVICE_ARTICLES } from "./content-service";
import { VENUE_ARTICLES } from "./content-venue";
import { SELLING_ARTICLES } from "./content-selling";
import type { HelpArticle } from "./types";
import { businessInfo, type BusinessFeatures, type BusinessType } from "@/lib/business/business-type";

export * from "./types";

export const HELP_ARTICLES: HelpArticle[] = [...SERVICE_ARTICLES, ...VENUE_ARTICLES, ...SELLING_ARTICLES];

/** Articles only some kinds of business need. */
const NEEDS: Record<string, keyof BusinessFeatures> = { tables: "tables", "floor-and-door": "tables", menus: "preOrders" };

/** The articles that apply to this kind of business. */
export function articlesFor(type: BusinessType): HelpArticle[] {
  const has = businessInfo(type).features;
  return HELP_ARTICLES.filter((a) => !NEEDS[a.slug] || has[NEEDS[a.slug]]);
}

export function helpArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}
