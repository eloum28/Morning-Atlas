import assert from 'node:assert/strict';
import { parsePublicationDate, publicationTime, sortNewsArticles, parseNewsSortMode } from '../src/services/articleDates';

const now = Date.parse('2026-12-08T12:00:00Z');
const valid = parsePublicationDate('Tue, 01 Dec 2026 10:00:00 GMT', now);
assert.deepEqual(valid, { pubDate: '2026-12-01T10:00:00.000Z', dateStatus: 'valid' });
assert.deepEqual(parsePublicationDate(undefined, now), { pubDate: null, dateStatus: 'missing' });
assert.deepEqual(parsePublicationDate('not-a-real-date', now), { pubDate: null, dateStatus: 'invalid' });
assert.deepEqual(parsePublicationDate('2026-12-08T12:06:00Z', now), { pubDate: null, dateStatus: 'future' });
assert.equal(parsePublicationDate('2026-12-08T12:05:00Z', now).dateStatus, 'valid');
assert.equal(publicationTime(null), null);
assert.equal(publicationTime('invalid'), null);

const articles = [
  { id: 'older-high', pubDate: '2026-11-30T09:00:00Z', importanceScore: 95 },
  { id: 'newer-low', pubDate: '2026-12-08T08:00:00Z', importanceScore: 30 },
  { id: 'unknown', pubDate: null, importanceScore: 110 },
  { id: 'middle', pubDate: '2026-12-02T08:00:00Z', importanceScore: 70 },
];
assert.deepEqual(sortNewsArticles(articles, 'latest').map(a => a.id), ['newer-low', 'middle', 'older-high', 'unknown']);
assert.deepEqual(sortNewsArticles(articles, 'top').map(a => a.id), ['unknown', 'older-high', 'middle', 'newer-low']);
assert.equal(articles[0].id, 'older-high', 'sorting must not mutate the input');
assert.equal(parseNewsSortMode('latest'), 'latest');
assert.equal(parseNewsSortMode('unexpected'), 'top');
console.log('PR-01 publication dates and sorting: all tests passed');
