const dateOfPost = (post) => new Date(post.published).toLocaleDateString('en-US', {
  month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
// Cache the syndicated pictures alongside the posts. No visitor headers go to Medium.
async function servePicture(request, env, path) {
  const id = path.slice('/blog/media/'.length);
  const missing = () => new Response('Picture not found', { status: 404 });
  if (!pictureID.test(id)) return missing();
  const key = 'mathematician/blog/images/' + id;
  const respond = (data, type) => new Response(request.method === 'HEAD' ? null : data, {
    headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=604800', 'Content-Security-Policy': "default-src 'none'" },
  });
  try {
    const saved = await env.BUCKET.get(key);
    if (saved) return respond(saved.body, saved.httpMetadata.contentType);
  } catch { /* A failed cache lookup can still use the original. */ }
  const { posts } = await blogPosts(env);
  if (!posts.some(post => post.body.includes('src="' + path + '"'))) return missing();
  try {
    const res = await fetch('https://cdn-images-1.medium.com/max/1024/' + id, {
      signal: AbortSignal.timeout(10000), redirect: 'follow',
    });
    const type = res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    const limit = 12 * 1024 * 1024;
    if (!res.ok || !/^image\/(?:jpeg|png|webp|avif|gif)$/.test(type) ||
        Number(res.headers.get('Content-Length')) > limit) return missing();
    const data = await res.arrayBuffer();
    if (!data.byteLength || data.byteLength > limit) return missing();
    try {
      await env.BUCKET.put(key, data, { httpMetadata: { contentType: type } });
    } catch { /* Serve a valid picture even when storage is unavailable. */ }
    return respond(data, type);
  } catch {
    return new Response('Picture temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
// Article text and images come from the feed. Aliases only preserve old incoming links.
const storyPath = p => '/blog/' + (blogSlugs[p.id] || p.id);
const blogOrigin = 'https://mathematician.ai';
const mediumProfile = 'https://zjasper.medium.com/';
const externalLink = 'target="_blank" rel="noopener noreferrer"';
const mediumMark = '<svg viewBox="0 0 36 20" aria-hidden="true"><circle cx="10" cy="10" r="10"/><ellipse cx="26" cy="10" rx="5" ry="9.4"/><ellipse cx="34" cy="10" rx="1.6" ry="8.4"/></svg>';
const storyText = html => decodeText(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
function storyPreview(post) {
  // Only read markup that the feed sanitizer has already rebuilt.
  const photo = post.body.match(/<img src="(\/blog\/media\/[^"]+)" alt="([^"]*)"/);
  let excerpt = '';
  for (const [, paragraph] of post.body.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
    const text = storyText(paragraph);
    if (!text || text === post.title || /^https?:\/\//i.test(text)) continue;
    excerpt = text;
    break;
  }
  if (excerpt.length > 210) {
    const clipped = excerpt.slice(0, 210).replace(/\s+\S*$/, '');
    const sentence = clipped.match(/^(.{60,}[.!?])(?:\s|$)/);
    excerpt = sentence ? sentence[1] : clipped.replace(/[,;:–—-]$/, '') + '…';
  }
  const images = (post.body.match(/<img /g) || []).length;
  const words = storyText(post.body.replace(/<\/(?:p|li|h[2-6]|blockquote)>/gi, ' ')).split(/\s+/).length;
  return {
    ...post, excerpt, cover: photo?.[1], alt: photo ? decodeText(photo[2]) : '',
    minutes: post.body ? Math.max(1, Math.ceil(words / 265 + images / 5)) : 0,
  };
}
const storyDate = p => `<time datetime="${new Date(p.published).toISOString()}">${dateOfPost(p)}</time>`;
function indexEntry(p, index) {
  const inset = p.cover && firstPostMedia.thumbnail === p.cover.split('/').at(-1);
  const picture = p.cover
    ? `<div class="blog-art${inset ? ' blog-art--inset' : ''}"><img src="${escapeHTML(p.cover)}" alt="" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></div>`
    : '';
  return `<article class="blog-entry">
      <a href="${storyPath(p)}" aria-labelledby="title-${p.id}">
        ${picture}
        <div class="blog-summary">
          <div class="blog-meta">${storyDate(p)}${p.minutes ? `<span>${p.minutes} min read</span>` : ''}</div>
          <h2 id="title-${p.id}">${escapeHTML(p.title)}</h2>
          ${p.excerpt ? `<p>${escapeHTML(p.excerpt)}</p>` : ''}
          <span class="blog-read">Read article</span>
        </div>
      </a>
    </article>`;
}
function blogIndex(posts) {
  return `<main id="main" class="wrap blog-index">
    <div class="blog-masthead">
      <h1>Blog</h1>
      <a class="medium-link" href="${mediumProfile}" ${externalLink}>${mediumMark}Jasper Zhang on Medium</a>
    </div>
    ${posts.length ? posts.map(indexEntry).join('\n') : `<p class="blog-empty">The archive is temporarily unavailable. <a href="${mediumProfile}">Read Jasper’s stories on Medium</a>.</p>`}
  </main>`;
}
function blogArticle(post, posts) {
  const other = posts.filter(p => p.id !== post.id);
  const original = escapeHTML(post.original);
  let body = post.body
    .replace('loading="lazy"', 'fetchpriority="high"')
    .replace(/<(\/?)h3>/g, '<$1h2>');
  // Keep an accessible title and avoid displaying it twice when it is in the artwork.
  let cover = '';
  const lead = body.match(/<figure><a class="picture" [^>]+><img [^>]+><\/a><\/figure>/);
  if (lead && lead.index < 520 && !body.slice(0, lead.index).includes('<figure') && post.alt.includes(post.title)) {
    cover = lead[0];
    body = body.replace(cover, '');
  }
  return `<main id="main" class="essay">
    <article>
      <div class="essay-section"><a href="/blog">All articles</a><span></span>${storyDate(post)}</div>
      <h1>${escapeHTML(post.title)}</h1>
      ${cover ? `<div class="essay-cover">${cover}</div>` : ''}
      <div class="essay-author">
        <a href="https://www.linkedin.com/in/yuezhang95" ${externalLink}>Jasper Zhang</a>
        <a class="medium-link" href="${original}" ${externalLink}>${mediumMark}Read on Medium</a>
      </div>
      <div class="essay-copy">${body || `<p>The full story is available on <a href="${original}" ${externalLink}>Medium</a>.</p>`}</div>
    </article>
    ${other.length ? `<section class="other-posts"><h2>More from the blog</h2>${other.slice(0, 3).map(p =>
      `<a href="${storyPath(p)}">${storyDate(p)}${escapeHTML(p.title)}</a>`).join('')}</section>` : ''}
  </main>
  <dialog id="picture-view" aria-label="Enlarged image">
    <form method="dialog"><span>Original size</span><button autofocus>Close <span aria-hidden="true">×</span></button></form>
    <div tabindex="0" aria-label="Full image" role="region"><img alt=""></div>
  </dialog>`;
}
async function serveBlog(request, env, path) {
  if (path.startsWith('/blog/media/')) return servePicture(request, env, path);
  const match = path.match(/^\/blog(?:\/([a-z0-9-]{1,100}))?\/?$/i);
  if (!match) return new Response('Page not found', { status: 404 });
  const { posts: feed, synced } = await blogPosts(env);
  const posts = feed.map(storyPreview);
  const slug = match[1]?.toLowerCase();
  const post = slug && posts.find(p => p.id === slug || blogSlugs[p.id] === slug);
  if (slug && posts.length && !post) {
    return new Response(request.method === 'HEAD' ? null : 'Story not found. Visit /blog for all posts.', {
      status: 404, headers: { 'Cache-Control': 'no-store' },
    });
  }
  const title = post ? escapeHTML(post.title) : 'Blog';
  const canonical = post ? escapeHTML(post.original) : blogOrigin + '/blog';
  const description = post ? escapeHTML(post.excerpt) : 'Essays by Jasper Zhang on mathematics, AI and scientific discovery.';
  const lead = post || posts[0];
  const image = lead?.cover ? escapeHTML(blogOrigin + lead.cover) : '';
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} | Mathematician.ai${post ? ' Blog' : ''}</title>
  <meta name="author" content="Jasper Zhang">
  <meta property="og:type" content="${post ? 'article' : 'website'}">
  <meta property="og:title" content="${post ? title : 'Mathematician.ai Blog'}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:url" content="${blogOrigin}${post ? storyPath(post) : '/blog'}">
  <link rel="alternate" type="application/rss+xml" title="Jasper Zhang on Medium" href="${authorFeed}">
  ${description ? `<meta name="description" content="${description}">
  <meta property="og:description" content="${description}">` : ''}
  ${image ? `<meta property="og:image" content="${image}">
  <meta property="og:image:alt" content="${escapeHTML(lead.alt || lead.title)}">
  <meta name="twitter:card" content="summary_large_image">` : ''}
  <link rel="icon" href="/assets/mark.svg">
  <link rel="preload" href="/assets/serif.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/blog.css">
  <script src="/blog-menu.js" defer></script>
</head>
<body>
  <a class="skip" href="#main">Skip to ${post ? 'article' : 'articles'}</a>
  ${blogHeader}
  ${post ? blogArticle(post, posts) : blogIndex(posts)}
  ${community}
  <footer><div class="wrap bottom"><a class="brand" href="/"><img src="/assets/mark.svg" width="27" height="27" alt=""><span>Mathematician<span>.ai</span></span></a>
    <div class="footerlinks"><a href="/#overview">Breakthroughs</a><a href="/#updates/openai">OpenAI Math archive</a><a href="${mediumProfile}" ${externalLink}>Jasper on Medium</a></div>
  </div></footer>
</body>
</html>`;
  return new Response(request.method === 'HEAD' ? null : html, {
    status: posts.length ? 200 : 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
      'X-Blog-Feed-Checked': synced ? new Date(synced).toISOString() : 'unavailable',
      ...(!posts.length && { 'Retry-After': '60' }),
    }
  });
}
