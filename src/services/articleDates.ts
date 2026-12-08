import type { NewsArticle } from '../types';

export type NewsSortMode = 'latest' | 'top';
export type PublicationDateStatus = 'valid' | 'missing' | 'invalid' | 'future';

export function parsePublicationDate(raw: unknown, now = Date.now()): { pubDate: string | null; dateStatus: PublicationDateStatus } {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { pubDate: null, dateStatus: 'missing' };
  }
  if (typeof raw !== 'string' && !(raw instanceof Date)) {
    return { pubDate: null, dateStatus: 'invalid' };
  }
  const timestamp = new Date(raw).getTime();
  if (!Number.isFinite(timestamp)) return { pubDate: null, dateStatus: 'invalid' };
  if (timestamp > now + 5 * 60 * 1000) return { pubDate: null, dateStatus: 'future' };
  return { pubDate: new Date(timestamp).toISOString(), dateStatus: 'valid' };
}

export function publicationTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function sortNewsArticles<T extends Pick<NewsArticle, 'pubDate' | 'importanceScore' | 'id'>>(
  articles: readonly T[],
  mode: NewsSortMode
): T[] {
  const importance = (item: T) => Number.isFinite(item.importanceScore) ? item.importanceScore! : 0;
  return [...articles].sort((a, b) => {
    const aTime = publicationTime(a.pubDate);
    const bTime = publicationTime(b.pubDate);
    const recent = aTime === null ? (bTime === null ? 0 : 1) : bTime === null ? -1 : bTime - aTime;
    const ranked = importance(b) - importance(a);
    return (mode === 'latest' ? recent || ranked : ranked || recent) || a.id.localeCompare(b.id);
  });
}

export function parseNewsSortMode(raw: unknown): NewsSortMode {
  return raw === 'latest' ? 'latest' : 'top';
}
