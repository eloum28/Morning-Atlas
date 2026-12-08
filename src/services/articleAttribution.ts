import type { NewsArticle, NewsOutlet } from '../types';
import { resolveVerifiedOutlet } from '../data/outlets';

/** A country news page groups articles by verified publisher origin, not the story subject. */
export function attributeCountryArticle(
  article: NewsArticle,
  requestedCountryCode: string,
  trustedDirectFeedOutlet?: NewsOutlet
): NewsArticle {
  // Trusted direct feeds are configured in the verified national outlet directory.
  const outlet = trustedDirectFeedOutlet || resolveVerifiedOutlet(article.publisher, article.link);
  const verified = Boolean(outlet);
  const isDomestic = Boolean(outlet && outlet.countryCode.toUpperCase() === requestedCountryCode.toUpperCase());

  return {
    ...article,
    publisher: outlet?.name || article.publisher,
    publisherId: outlet?.id,
    publisherDomain: outlet?.domain,
    publisherCountry: outlet?.countryCode,
    publisherVerified: verified,
    discoveryMethod: trustedDirectFeedOutlet ? 'direct-rss' : 'aggregator',
    isDomestic,
    isLocalPublisher: isDomestic,
    sourceOrigin: isDomestic ? 'local' : 'international',
    // Do NOT overwrite countryCode, countryName, region or involvedCountries.
    // These describe the subject, which can differ from the publisher location.
  };
}

export function partitionCountryArticles(articles: readonly NewsArticle[], countryCode: string): {
  local: NewsArticle[];
  international: NewsArticle[];
} {
  const local: NewsArticle[] = [];
  const international: NewsArticle[] = [];
  for (const article of articles) {
    if (article.publisherVerified && article.publisherCountry?.toUpperCase() === countryCode.toUpperCase()) {
      local.push(article);
    } else {
      // Unknown publisher origin stays out of verified local results.
      international.push(article);
    }
  }
  return { local, international };
}
