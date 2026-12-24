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
// Keep our original URLs and text even when the Medium copy arrives in the feed.
function withSitePosts(feed) {
  const key = title => title.trim().toLowerCase().replace(/\s+/g, ' ');
  const originals = new Map(sitePosts.map(p => [key(p.title), {
    id: p.id, title: p.title, published: Date.parse(p.date), description: p.description,
    canonical: 'https://mathematician.ai/blog/' + p.id, body: p.paragraphs.join('\n'),
  }]));
  const others = [];
  for (const post of feed) {
    const match = originals.get(key(post.title));
    if (!match) others.push(post);
    else if (!match.original) {
      match.original = post.original;
      match.mediumID = post.id;
    }
  }
  return [...originals.values(), ...others].sort((a, b) => b.published - a.published);
}
async function serveBlog(request, env, path) {
  if (path.startsWith('/blog/media/')) return servePicture(request, env, path);
  const match = path.match(/^\/blog(?:\/([a-z0-9-]{1,100}))?\/?$/i);
  if (!match) return new Response('Page not found', { status: 404 });
  const { posts: feed, synced } = await blogPosts(env);
  const posts = withSitePosts(feed);
  const post = match[1] ? posts.find(p => p.id === match[1] || p.mediumID === match[1]) : posts[0];
  if (!post) return new Response('Story not found. Visit /blog for all posts.', { status: 404 });
  const title = escapeHTML(post.title), original = escapeHTML(post.original || '');
  const canonical = escapeHTML(post.canonical || post.original);
  const other = posts.filter(p => p.id !== post.id);
  const external = 'target="_blank" rel="noopener noreferrer"';
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} | Mathematician.ai Blog</title>
  <meta name="author" content="Jasper Zhang">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${title}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:url" content="${canonical}">
  ${post.description ? `<meta name="description" content="${escapeHTML(post.description)}">
  <meta property="og:description" content="${escapeHTML(post.description)}">` : ''}
  <link rel="icon" href="/assets/mark.svg">
  <link rel="preload" href="/assets/serif.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/blog.css">
  <script src="/blog-menu.js" defer></script>
</head>
<body>
  <a class="skip" href="#main">Skip to article</a>
  ${blogHeader}
  <main id="main" class="essay">
    <article>
      <div class="essay-section"><a href="/blog">Blog</a><span></span><time datetime="${new Date(post.published).toISOString()}">${dateOfPost(post)}</time></div>
      <h1><a href="/blog/${post.id}">${title}</a></h1>
      <div class="essay-author">
        <a href="https://www.linkedin.com/in/yuezhang95" ${external}>Jasper Zhang</a>
        ${original ? `<a class="medium-link" href="${original}" ${external}>
          <svg viewBox="0 0 36 20" aria-hidden="true"><circle cx="10" cy="10" r="10"/><ellipse cx="26" cy="10" rx="5" ry="9.4"/><ellipse cx="34" cy="10" rx="1.6" ry="8.4"/></svg>Read on Medium</a>` : ''}
      </div>
      <div class="essay-copy">${post.body || '<p>The full story is available on <a href="' + original + '" ' + external + '>Medium</a>.</p>'}</div>
      ${!post.canonical ? `<p class="essay-note">Originally published on <a href="${original}" ${external}>Medium</a> on ${dateOfPost(post)}.</p>` : ''}
    </article>
    ${other.length ? '<section class="other-posts"><h2>More from the blog</h2>' + other.map(p =>
      '<a href="/blog/' + p.id + '"><time>' + dateOfPost(p) + '</time>' + escapeHTML(p.title) + '</a>').join('') + '</section>' : ''}
  </main>
  <dialog id="picture-view" aria-label="Enlarged image">
    <form method="dialog"><span>Original size</span><button autofocus>Close <span aria-hidden="true">×</span></button></form>
    <div tabindex="0" aria-label="Full image" role="region"><img alt=""></div>
  </dialog>
  ${community}
  <footer><div class="wrap bottom"><a class="brand" href="/"><img src="/assets/mark.svg" width="27" height="27" alt=""><span>Mathematician<span>.ai</span></span></a>
    <div class="footerlinks"><a href="/#overview">Breakthroughs</a><a href="/#updates/openai">OpenAI Math archive</a><a href="/#leaderboard">Leaderboard</a><a href="https://zjasper.medium.com/" ${external}>Jasper on Medium</a></div>
  </div></footer>
</body>
</html>`;
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
      'X-Blog-Feed-Checked': synced ? new Date(synced).toISOString() : 'local',
    }
  });
}
