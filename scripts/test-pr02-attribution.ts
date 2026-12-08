import assert from 'node:assert/strict';
import { findOutletByDomainOrName, getOutletMetadata, isOutletLocalToCountry, resolveVerifiedOutlet, getOutletsForCountry } from '../src/data/outlets';
import { detectInvolvedCountries } from '../src/services/countryDetector';
import { attributeCountryArticle, partitionCountryArticles } from '../src/services/articleAttribution';
import type { NewsArticle } from '../src/types';

function article(title: string, publisher: string, link: string): NewsArticle {
  const geo = detectInvolvedCountries(title, '', 'GB', 'Europe');
  return {
    id: link, title, publisher, link,
    countryCode: geo.primaryCountry?.code,
    countryName: geo.primaryCountry?.nameEn,
    region: geo.region, secondaryCountries: geo.secondaryCountries,
    involvedCountries: geo.involvedCountries,
    classificationConfidence: geo.confidence,
    pubDate: '2026-12-08T09:00:00.000Z',
    language: 'en', category: 'Politics'
  };
}

// Domain comparisons must be exact hostname boundaries, never partial strings.
assert.equal(findOutletByDomainOrName('www.bbc.com')?.countryCode, 'GB');
assert.equal(findOutletByDomainOrName('https://www.bbc.com/news/world-africa')?.countryCode, 'GB');
assert.equal(findOutletByDomainOrName('bbc.com.evil.example'), undefined);
assert.equal(findOutletByDomainOrName('https://bbc.com.evil.example/story'), undefined);
assert.equal(findOutletByDomainOrName('Fake BBC News'), undefined);
assert.equal(resolveVerifiedOutlet('BBC News', 'https://untrusted-publisher.example/story'), undefined);
assert.equal(getOutletMetadata('BBC News', 'https://untrusted-publisher.example/story').isEvaluated, false);
assert.equal(isOutletLocalToCountry('BBC News', 'SN', 'https://www.bbc.com/story'), false);
assert.equal(isOutletLocalToCountry('APS', 'SN', 'https://aps.sn/story'), true);

// An aggregator can establish identity from an exact registered publisher name.
assert.equal(resolveVerifiedOutlet('BBC News', 'https://news.google.com/rss/articles/abc')?.countryCode, 'GB');

// Publisher origin is distinct from story geography; a BBC story about Senegal is international.
const bbc = attributeCountryArticle(article('Senegal launches new agriculture program', 'BBC News', 'https://www.bbc.com/news/abc'), 'SN');
assert.equal(bbc.countryCode, 'SN');
assert.equal(bbc.publisherCountry, 'GB');
assert.equal(bbc.isLocalPublisher, false);
assert.equal(bbc.publisherVerified, true);

// Direct verified domestic feed does not force the subject to the publisher's country.
const aps = getOutletsForCountry('SN').find((o) => o.domain === 'aps.sn');
assert.ok(aps, 'APS should exist in the verified outlet directory');
const domesticForeignSubject = attributeCountryArticle(
  article('France announces new technology initiative', aps.name, 'https://aps.sn/article/123'), 'SN', aps
);
assert.equal(domesticForeignSubject.publisherCountry, 'SN');
assert.equal(domesticForeignSubject.countryCode, 'FR');
assert.equal(domesticForeignSubject.region, 'Europe');
assert.equal(domesticForeignSubject.isLocalPublisher, true);
assert.equal(domesticForeignSubject.discoveryMethod, 'direct-rss');

// Matching a country in the headline cannot make an unknown source domestic.
const unknown = attributeCountryArticle(
  article('Senegal announces new energy investment', 'Unknown Wire', 'https://news.google.com/rss/articles/xyz'), 'SN'
);
assert.equal(unknown.countryCode, 'SN');
assert.equal(unknown.publisherCountry, undefined);
assert.equal(unknown.publisherVerified, false);
assert.equal(unknown.isLocalPublisher, false);

// A foreign verified domain overrules a misleading domestic publisher label.
const spoofed = attributeCountryArticle(article('Senegal economy update', aps.name, 'https://www.bbc.com/news/overlap'), 'SN');
assert.equal(spoofed.publisherCountry, 'GB');
assert.equal(spoofed.publisher, 'BBC News');
assert.equal(spoofed.isLocalPublisher, false);

// Articles discovered via international search can still be verified local.
const domesticFromGlobal = attributeCountryArticle(article('Senegal election update', aps.name, 'https://aps.sn/story'), 'SN');
const partitions = partitionCountryArticles([bbc, domesticForeignSubject, unknown, domesticFromGlobal, spoofed], 'SN');
assert.deepEqual(partitions.local.map(x => x.link), [domesticForeignSubject.link, domesticFromGlobal.link]);
assert.equal(partitions.international.length, 3);
assert.equal(bbc.involvedCountries?.some(c => c.code === 'SN'), true);

// Genuine geographic uncertainty must remain Unclassified even for domestic feeds.
const unclassified = attributeCountryArticle(article('Researchers unveil a new battery material', aps.name, 'https://aps.sn/science'), 'SN', aps);
assert.equal(unclassified.region, 'Unclassified');
assert.equal(unclassified.countryCode, undefined);
assert.equal(unclassified.publisherCountry, 'SN');
console.log('PR-02 publisher and geographic attribution: all deterministic tests passed');
