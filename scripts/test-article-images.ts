import assert from 'node:assert/strict';
import { imageFromArticleHtml } from '../src/services/articleImageFallback';

const article = 'https://www.lefigaro.fr/international/reportage-123';
assert.equal(
  imageFromArticleHtml('<meta property="og:image" content="https://static.lefigaro.fr/photo.jpg">', article),
  'https://static.lefigaro.fr/photo.jpg'
);
assert.equal(
  imageFromArticleHtml("<meta content='/article-photo.jpg?width=1200&amp;height=800' property='og:image'>", article),
  'https://www.lefigaro.fr/article-photo.jpg?width=1200&height=800'
);
assert.equal(
  imageFromArticleHtml('<meta name="twitter:image" content="https://media.example.org/actual-story.jpg">', article),
  'https://media.example.org/actual-story.jpg'
);
assert.equal(imageFromArticleHtml('<meta property="og:image" content="http://example.com/insecure.jpg">', article), null);
assert.equal(imageFromArticleHtml('<meta property="og:image" content="http://127.0.0.1/image">', article), null);
assert.equal(imageFromArticleHtml('<meta property="og:description" content="Nothing">', article), null);
assert.equal(imageFromArticleHtml('<img src="https://site.test/random-stock-photo.jpg">', article), null);
assert.equal(imageFromArticleHtml('<meta property="og:image" content="javascript:alert(1)">', article), null);
console.log('article image extraction regression tests passed');
