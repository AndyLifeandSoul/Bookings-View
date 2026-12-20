/**
 * The in-app guide: every article, in the order the sections list them.
 * Content lives in content-*.ts; the shape and helpers in types.ts.
 */
import { SERVICE_ARTICLES } from "./content-service";
import { VENUE_ARTICLES } from "./content-venue";
import { SELLING_ARTICLES } from "./content-selling";
import type { HelpArticle } from "./types";

export * from "./types";

export const HELP_ARTICLES: HelpArticle[] = [...SERVICE_ARTICLES, ...VENUE_ARTICLES, ...SELLING_ARTICLES];

export function helpArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}
