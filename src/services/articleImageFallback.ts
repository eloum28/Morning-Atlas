import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import https from 'node:https';
import { NEWS_OUTLETS } from '../data/outlets';

const imageCache = new Map<string, { value: string | null; expires: number }>();
const MAX_CACHE_ENTRIES = 2500;
const TTL_MS = 30 * 60 * 1000;
const MAX_HTML_BYTES = 512 * 1024;
const TIMEOUT_MS = 3500;
const MAX_CONCURRENT = 5;
let active = 0;
const waiters: Array<() => void> = [];

const blocked = new BlockList();
for (const [base, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
  ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(base, prefix, 'ipv4');

const publisherHosts = new Set(
  NEWS_OUTLETS.flatMap((outlet) => [outlet.domain, ...(outlet.domains || []), new URL(outlet.url).hostname])
    .filter((host): host is string => Boolean(host))
    .map((host) => host.toLowerCase().replace(/^www\./, '')),
);

function publisherUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || isIP(url.hostname)) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!publisherHosts.has(host)) return null;
    return url;
  } catch { return null; }
}

function decodeEntities(value: string): string {
  return value.replace(/&(?:amp|quot|apos|#39|#x27|lt|gt);/gi, (entity) => {
    const e = entity.toLowerCase();
    return e === '&amp;' ? '&' : e === '&quot;' ? '"' : e === '&lt;' ? '<' : e === '&gt;' ? '>' : "'";
  });
}

export function imageFromArticleHtml(html: string, articleUrl: string): string | null {
  // Only the publisher's own, explicitly declared article image is acceptable.
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const attributes: Record<string, string> = {};
    for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attributes[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? '');
    }
    const key = (attributes.property || attributes.name || '').toLowerCase();
    if (!['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'].includes(key)) continue;
    const value = attributes.content;
    if (!value) continue;
    try {
      const image = new URL(value, articleUrl);
      if (image.protocol === 'https:' && !image.username && !image.password &&
          !isIP(image.hostname) && image.href.length < 2048) return image.href;
    } catch { /* invalid image URL */ }
  }
  return null;
}

async function fetchPublisherHtml(url: URL): Promise<string | null> {
  // Pin the connection to a validated public IPv4 address, rejecting internal
  // and cloud metadata networks. Never follow redirects to another host.
  const addresses = await lookup(url.hostname, { all: true, family: 4 }).catch(() => []);
  if (!Array.isArray(addresses) || addresses.length === 0 ||
      addresses.some(({ address }) => blocked.check(address, 'ipv4'))) return null;
  const address = addresses[0].address;

  return new Promise((resolve) => {
    const request = https.get(url, {
      timeout: TIMEOUT_MS,
      headers: {
        'User-Agent': 'MorningAtlasArticlePreview/1.0',
        'Accept': 'text/html,application/xhtml+xml',
      },
      lookup: (_host, _opts, cb) => cb(null, address, 4),
    }, (response) => {
      if (response.statusCode !== 200 ||
          !String(response.headers['content-type'] || '').toLowerCase().includes('text/html')) {
        response.resume(); resolve(null); return;
      }
      const parts: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_HTML_BYTES) {
          request.destroy(); resolve(null); return;
        }
        parts.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
      response.on('error', () => resolve(null));
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(null));
  });
}

export async function resolveArticleImage(link: string): Promise<string | null> {
  const url = publisherUrl(link);
  if (!url) return null;
  const key = url.href;
  const cached = imageCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  if (active >= MAX_CONCURRENT) {
    if (waiters.length >= 40) return null;
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  active++;
  try {
    const html = await fetchPublisherHtml(url);
    const value = html ? imageFromArticleHtml(html, key) : null;
    if (imageCache.size >= MAX_CACHE_ENTRIES) imageCache.delete(imageCache.keys().next().value!);
    imageCache.set(key, { value, expires: Date.now() + TTL_MS });
    return value;
  } catch {
    return null;
  } finally {
    active--;
    waiters.shift()?.();
  }
}
