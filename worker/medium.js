// Read only Jasper's public author feed. No visitor data is forwarded to Medium.
const authorFeed = 'https://zjasper.medium.com/feed';
const blogKey = 'mathematician/blog/feed-v1.json';
const feedFormat = 3;
const refreshMs = 5 * 60 * 1000;
const maxFeed = 3000000;
const escapeHTML = (text) => String(text).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function decodeText(str) {
  const named = { amp: '&', lt: '<', gt: '>', apos: "'", quot: '"', nbsp: '\u00a0', hellip: '…',
    rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '\u2014' };
  return str.replace(/&(#[xX][\da-fA-F]+|#\d+|[A-Za-z]+);/g, (all, key) => {
    if (key[0] !== '#') return Object.hasOwn(named, key) ? named[key] : all;
    const n = /^#x/i.test(key) ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}
function rssText(value) {
  const plain = value.trim();
  const cdata = plain.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  return cdata ? cdata[1].replaceAll(']]]]><![CDATA[>', ']]>') : decodeText(plain);
}
function blogURL(value) {
  try {
    const url = new URL(decodeText(value));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    if (url.hostname === 'scientificamerican.com' && url.pathname.endsWith('/%E2%80%A6')) {
      url.pathname = url.pathname.slice(0, -9);
    }
    return url.href;
  } catch {
    return '';
  }
}
// Only Medium-hosted, content-addressed images from the article are eligible.
const pictureID = /^[0-9]\*[a-zA-Z0-9_-]{8,96}(?:\.(?:png|jpe?g|webp|gif|avif))?$/i;
// The first article's RSS images have empty descriptions and no dimensions.
const firstPictures = {
  '0*3nRLy2m1keAmS2Wx': [954, 'Scientific American’s June 6, 2025 headline about the math meeting above a blue face drawn in binary digits.'],
  '0*_3nF1ne28atg3uTj': [533, 'Opening paragraph of the report describing a contest between thirty mathematicians and a chatbot in Berkeley.'],
  '0*gAqsQE4QtZ0maWFE': [529, 'A four-strand braid problem and the model’s answer that the fundamental group is free of rank two.'],
  '0*U4fLAueyTHZXzrxa': [768, 'FrontierMath Symposium participants posing for a group photo in the meeting room.'],
};
function blogImage(token, linked) {
  const src = token.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1];
  if (!src || /\s(?:width|height)\s*=\s*["']?[01](?:["'\s/>]|$)/i.test(token)) return '';
  let id;
  try {
    const url = new URL(decodeText(src));
    if (!['https://cdn-images-1.medium.com','https://miro.medium.com'].includes(url.origin) ||
        url.username || url.password) return '';
    id = decodeURIComponent(url.pathname.split('/').at(-1));
    if (!pictureID.test(id)) return '';
  } catch { return ''; }
  const alt = decodeText(token.match(/\salt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean) || '');
  const srcPath = '/blog/media/' + id;
  const [height, description] = firstPictures[id] || [];
  const dimensions = height ? ' width="1024" height="' + height + '"' : '';
  const image = '<img src="' + srcPath + '" alt="' + escapeHTML(alt || description || '') + '"' +
    dimensions + ' loading="lazy" decoding="async">';
  return linked ? image : '<a class="picture" href="' + srcPath + '" title="Enlarge image">' + image + '</a>';
}
// Rebuild markup from a small allowlist. Never copy source tags or arbitrary attributes.
function blogBody(raw, title) {
  const tags = new Set(['p','ul','ol','li','blockquote','pre','code','em','strong','b','i',
    's','sup','sub','h2','h3','h4','h5','h6','a','br','hr','figure','figcaption']);
  const normalize = (text) => text.replace(/\s+/gu,' ').trim();
  const source = raw.trim().replace(/^<h[13]\b[^>]*>([\s\S]*?)<\/h[13]>/i, (tag, text) =>
    normalize(decodeText(text.replace(/<[^>]*>/g,''))) === normalize(title) ? '' : tag)
    .replace(/<(script|style|iframe|svg|object)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const open = [];
  let html = '';
  for (const match of source.matchAll(/<[^>]*>|[^<]+|</g)) {
    const token = match[0];
    const tag = token.match(/^<(\/?)([a-z0-9]+)(?:\s[^>]*)?\/?>$/i);
    if (!tag) {
      if (!token.startsWith('<') || token === '<') html += escapeHTML(decodeText(token));
      continue;
    }
    const name = tag[2].toLowerCase();
    if (name === 'img' && !tag[1]) html += blogImage(token, open.includes('a'));
    if (!tags.has(name)) continue;
    if (tag[1]) {
      if (open.at(-1) === name) html += '</' + open.pop() + '>';
      continue;
    }
    if (name === 'br' || name === 'hr') {
      html += '<' + name + '>';
      continue;
    }
    if (open.length > 40) continue;
    if (name === 'a') {
      const href = blogURL(token.match(/\shref\s*=\s*["']([^"']+)["']/i)?.[1] || '');
      if (!href || open.includes('a')) continue;
      html += '<a href="' + escapeHTML(href) + '" rel="noopener noreferrer" target="_blank">';
    } else html += '<' + name + '>';
    open.push(name);
  }
  while (open.length) html += '</' + open.pop() + '>';
  return html.trim();
}
function parseAuthorFeed(xml) {
  const posts = [];
  for (const [, item] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const field = (key) => rssText(item.match(new RegExp('<' + key + '\\b[^>]*>([\\s\\S]*?)</' + key + '>', 'i'))?.[1] || '');
    const author = field('dc:creator');
    const id = field('guid').match(/^https:\/\/medium\.com\/p\/([0-9a-f]{10,20})$/i)?.[1];
    const published = Date.parse(field('pubDate'));
    const title = decodeText(field('title')).trim();
    if (author !== 'Jasper Zhang' || !id || !title || !Number.isFinite(published)) continue;
    let original = 'https://medium.com/p/' + id;
    try {
      const u = new URL(field('link'));
      if (u.protocol === 'https:' && (u.hostname === 'medium.com' || u.hostname.endsWith('.medium.com'))
          && u.pathname.endsWith(id)) original = u.origin + u.pathname;
    } catch { /* The GUID still links to Medium. */ }
    const body = blogBody(field('content:encoded'), title);
    const full = body && !body.includes('Continue reading on Medium');
    posts.push({ id, title, published, original, body: full ? body : '' });
    if (posts.length >= 30) break;
  }
  if (!posts.length) throw Error('Empty or unrecognized Medium feed');
  return posts;
}
async function readPublicFeed() {
  const res = await fetch(authorFeed, {
    headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
    redirect: 'error',
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok || !res.body || Number(res.headers.get('Content-Length')) > maxFeed)
    throw Error('Medium feed HTTP ' + res.status);
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let size = 0, xml = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > maxFeed) {
      await reader.cancel();
      throw Error('Medium feed too large');
    }
    xml += decoder.decode(value, { stream: true });
  }
  return parseAuthorFeed(xml + decoder.decode());
}
let activeBlogRefresh;
async function blogPosts(env) {
  let cache, etag;
  try {
    const obj = await env.BUCKET.get(blogKey);
    etag = obj?.etag;
    cache = await obj?.json();
  } catch { /* The embedded first post is always available. */ }
  if (cache?.format === feedFormat && cache.nextCheck > Date.now() && cache.posts?.length) return cache;
  if (activeBlogRefresh) return activeBlogRefresh;
  activeBlogRefresh = (async () => {
    let posts = cache?.posts || [firstPost], synced = cache?.synced || 0;
    if (cache && cache.format !== feedFormat) {
      posts = posts.map(p => p.id === firstPost.id && !p.body.includes('class="picture"') ? firstPost : p);
    }
    try {
      const incoming = await readPublicFeed();
      const all = new Map(posts.map((post) => [post.id, post]));
      for (const post of incoming) all.set(post.id, post);
      posts = [...all.values()].sort((a,b) => b.published - a.published);
      synced = Date.now();
    } catch (error) {
      console.warn('Blog refresh unavailable', error.message);
    }
    const result = { format: feedFormat, posts, synced, nextCheck: Date.now() + (synced ? refreshMs : 60000) };
    try {
      await env.BUCKET.put(blogKey, JSON.stringify(result), {
        onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' },
      });
    } catch { /* An unavailable cache must not hide the article. */ }
    return result;
  })();
  try { return await activeBlogRefresh; } finally { activeBlogRefresh = null; }
}
