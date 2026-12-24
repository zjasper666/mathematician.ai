// This endpoint is write-only. Private submissions are never rendered or fetched by the site.
async function feedback(request, env) {
  if (request.method !== 'POST') return response({error:'Method not allowed'},405);
  const origin = request.headers.get('Origin');
  if (origin !== new URL(request.url).origin ||
      !/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || ''))
    return response({error:'Use the feedback form on this page.'},403);
  const max = 8192;
  const bad = () => response({error:'Please check your message and use a public HTTPS source link.'},400);
  if (!request.body || Number(request.headers.get('content-length')) > max)
    return response({error:'Message too long.'},413);
  let info;
  try {
    const reader = request.body.getReader(), bytes = new Uint8Array(max);
    let length = 0;
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      if (length + value.byteLength > max) {
        await reader.cancel();
        return response({error:'Message too long.'},413);
      }
      bytes.set(value,length);
      length += value.byteLength;
    }
    info = JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)));
  } catch { return bad(); }
  if (!info || info.website || !['missing','correction','idea','bug'].includes(info.category) ||
      typeof info.message !== 'string' || typeof info.source !== 'string' || typeof info.item !== 'string') return bad();
  const {category, item} = info;
  const message = info.message.trim(), url = info.source.trim();
  if ((item && (!slug(item) || item.length > 128)) || message.length < 10 || message.length > 1200 ||
      url.length > 900 || (category === 'missing' && !url)) return bad();
  if (url) {
    try {
      const u = new URL(url);
      if (!link(url) || u.username || u.password || u.port || !u.hostname.includes('.') ||
          u.hostname.endsWith('.local') || /^[0-9.]+$/.test(u.hostname)) return bad();
    } catch { return bad(); }
  }
  // Treat all text as an untrusted lead. No outbound fetch, cookies, or contact fields.
  const now = new Date().toISOString(), since = now.slice(0,10);
  try {
    const insert = env.DB.prepare(
      'INSERT INTO visitor_feedback (received_utc,category,item,message,source) '+
      'SELECT ?1,?2,?3,?4,?5 WHERE (SELECT COUNT(*) FROM visitor_feedback WHERE received_utc >= ?6) < 100 '+
      'AND NOT EXISTS(SELECT 1 FROM visitor_feedback WHERE received_utc >= ?6 AND category=?2 AND item=?3 AND message=?4 AND source=?5)'
    ).bind(now,category,item,message,url,since);
    const result = await insert.run();
    if (result.meta.changes !== 1) return response({error:'This has already been sent or the daily limit was reached.'},429);
    return response({ok:true},201);
  } catch { return response({error:'Feedback is temporarily unavailable. Please try again later.'},503); }
}
