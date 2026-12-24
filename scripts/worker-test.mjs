import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../dist/server/index.js';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
const store = new Map();
const env = {
  EDITION_KEY: randomBytes(32).toString('hex'),
  BUCKET: {
    async get(k) {
      const data = store.get(k);
      if (data?.httpMetadata) return data;
      return data ? { etag: 'test', json: async () => JSON.parse(data) } : null;
    },
    async put(k, data, opts) {
      if (opts?.onlyIf?.etagDoesNotMatch === '*' && store.has(k)) return null;
      if (opts?.httpMetadata) {
        store.set(k, { body: data, httpMetadata: opts.httpMetadata });
        return { etag: 'media' };
      }
      store.set(k, typeof data === 'string' ? data : new TextDecoder().decode(data));
      return { etag: 'test' };
    },
  },
};
const get = (name, params = {}) => worker.fetch(new Request('https://example.org/' + name, params), env);
const edit = async (data, key) => {
  const body = JSON.stringify(data);
  const sig = key ? createHmac('sha256', key).update(body).digest('hex') : '';
  return get('edition.json', { method: 'PUT', body, headers: { 'X-Edition-Signature': sig } });
};
assert.match(await (await get('')).text(), /Mathematician.ai/);
assert.match((await get('app.js')).headers.get('content-type'), /javascript/);
assert.equal((await get('server/index.js')).status, 404);
const data = await (await get('edition.json')).json();
const version = await (await get('version.json')).json();
assert.equal(version.repository, 'zjasper666/mathematician.ai');
assert(version.commit === null || /^[a-f0-9]{40}$/.test(version.commit));
assert.equal(version.editionRevision, data.revision);
assert.equal((await get('ops/release.json')).status, 404);
assert.equal((await get('.openai/hosting.json')).status, 404);
assert.equal((await edit(data)).status, 401);
assert.equal((await edit(data, 'wrong')).status, 403);
data.revision += 1;
for (const mutate of [
  (t) => (t.timeline = []),
  (t) => t.timeline.pop(),
  (t) => t.timeline.push(t.timeline[0]),
  (t) => (t.timeline[0].sources[0].url = 'http://example.org'),
  (t) => (t.timeline[0].sources = [{ name: 'post', url: 'https://x.com/example' }]),
  (t) => (t.timeline[0].credit = ''),
  (t) => delete t.timeline.find((m) => m.discovery).attribution,
  (t) => (t.timeline.find((m) => m.discovery).attribution.people = ' '),
  (t) => (t.timeline.find((m) => m.discovery).attribution.models = []),
  (t) => (t.timeline.find((m) => m.discovery).attribution.models[0].name = ''),
  (t) => (t.timeline.find((m) => m.discovery).attribution.models[0].organization = ''),
  (t) => (t.timeline[0].date = '2099-01-01'),
  (t) => (t.timeline[0].problem = 'nonexistent'),
  (t) => (t.timeline.find((m) => m.kind === 'Claim').discovery = true),
]) {
  const invalid = structuredClone(data);
  mutate(invalid.tracker);
  assert.equal((await edit(invalid, env.EDITION_KEY)).status, 400, String(mutate));
}
let clone = structuredClone(data);
clone.tracker.problems.pop();
assert.equal((await edit(clone, env.EDITION_KEY)).status, 400);
clone = structuredClone(data);
clone.tracker.problems[0].status = 'Changed';
assert.equal((await edit(clone, env.EDITION_KEY)).status, 400);
assert.equal((await edit(data, env.EDITION_KEY)).status, 200);
assert.deepEqual(await (await get('edition.json')).json(), data);
assert.equal((await edit(data, env.EDITION_KEY)).status, 409);
data.revision += 1;
assert.equal((await edit(data, env.EDITION_KEY)).status, 200);
assert(store.has('mathematician/archive/1.json'));
assert.deepEqual(await (await get('version.json')).json(), {...version, editionRevision: data.revision});
assert.deepEqual(await (await get('tracker.json')).json(), data.tracker);
console.log('Worker validation, authorization, update, archive and readback passed');

const originalFetch = globalThis.fetch;
let calls = 0;
const blogKey = 'mathematician/blog/feed-v1.json';
const fetchFromFeed = (item) => {
  globalThis.fetch = async (url) => {
    assert.equal(url, 'https://zjasper.medium.com/feed');
    calls++;
    return new Response('<rss><channel>' + item + '</channel></rss>');
  };
};
fetchFromFeed('');
let page = await get('blog');
assert.equal(page.status, 200);
const essayPath = 'blog/the-best-time-to-be-a-mathematician';
const essayTitle = 'This Is the Best Time to Be a Mathematician';
const essay = await page.text();
assert(essay.includes('href="/' + essayPath + '">' + essayTitle + '</a></h1>'));
assert(essay.includes('rel="canonical" href="https://mathematician.ai/' + essayPath + '"'));
assert(essay.includes('That was just a year and a half ago.'));
assert(essay.includes('five different AI models have scored 100%'));
assert(essay.includes('what people build with the things we find there.'));
assert(!essay.includes('Read on Medium') && !essay.includes('Originally published') && !essay.includes('scratch work'));
assert(essay.includes('href="/blog/b16c31da4d0d"'));
assert.equal(await (await get(essayPath)).text(), essay);
const first = await (await get('blog/b16c31da4d0d')).text();
assert(first.includes('FrontierMath Symposium'));
assert(first.includes('href="https://zjasper.medium.com/re-at-secret-math-meeting'));
assert.equal(first.match(/<li>/g).length, 4);
assert(!first.includes('post.clientViewed'));
const pictures = [...first.matchAll(/<img src="\/(blog\/media\/[^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(pictures).size,4);
assert.equal(first.match(/<figure><a class="picture"/g).length,4);
assert.equal(first.match(/alt="[^"]+" width="1024" height="/g).length,4);
assert(first.includes('href="/#leaderboard"'));
assert(first.includes('href="/blog" aria-current="page"'));
assert(first.includes('href="https://github.com/zjasper666/mathematician.ai"'));
assert(first.includes('href="/#feedback/blog"'));
assert.equal((await get('blog/b16c31da4d0d')).status, 200);
assert.equal((await get('blog/000000000000')).status, 404);
assert.equal(calls,1);
let pictureCalls = 0;
globalThis.fetch = async (url, options) => {
  pictureCalls++;
  assert.equal(url,'https://cdn-images-1.medium.com/max/1024/' + pictures[0].split('/').pop());
  assert(!options.headers);
  return new Response(new Uint8Array([255,216,255,217]), {headers:{'Content-Type':'image/jpeg'}});
};
assert.equal((await get('blog/media/1*unknown_picture')).status,404);
assert.equal((await get('blog/media/https:%2F%2Fevil.test')).status,404);
for (let i=0;i<2;i++) {
  const photo = await get(pictures[0], {headers:{Cookie:'private'}});
  assert.equal(photo.headers.get('Content-Type'),'image/jpeg');
  assert.equal((await photo.arrayBuffer()).byteLength,4);
}
assert.equal((await get(pictures[0],{method:'HEAD'})).body,null);
assert.equal(pictureCalls,1);
globalThis.fetch = async () => new Response('<script></script>',{headers:{'Content-Type':'text/html'}});
assert.equal((await get(pictures[1])).status,404);
store.delete(blogKey);
const item = '<item><title><![CDATA[New post & notes]]></title><link>https://zjasper.medium.com/post-123456abcdef?source=rss</link>' +
  '<guid isPermaLink="false">https://medium.com/p/123456abcdef</guid><dc:creator><![CDATA[Jasper Zhang]]></dc:creator>' +
  '<pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate><content:encoded><![CDATA[<h3>New post & notes</h3>' +
  '<p onclick="oops">A &amp; B<a href="javascript:bad()">X</a><script>bad()</script><img src="fake"></p>' +
  '<figure><img src="https://miro.medium.com/v2/resize:fit:900/1*goodphoto.jpeg" alt="Notes &amp; chalk" onerror="bad()"><figcaption>Math day</figcaption></figure>' +
  '<img src="https://cdn-images-1.medium.com/max/1024/1*trackingpixel" width="1" height="1">' +
  '<img src="https://miro.medium.com.attacker.invalid/1*badimage"><img src="https://miro.medium.com/v2/1*illegal.svg">]]></content:encoded></item>';
fetchFromFeed(item + item.replace('Jasper Zhang','Another author').replace('New post','Unwanted'));
page = await get('blog/');
const latest = await page.text();
assert(latest.includes('New post &amp; notes'));
assert(latest.includes('A &amp; B'));
assert(latest.includes('<img src="/blog/media/1*goodphoto.jpeg" alt="Notes &amp; chalk"'));
assert(latest.includes('<figcaption>Math day</figcaption>'));
assert(!/onerror|trackingpixel|badimage|illegal.svg/.test(latest));
assert(!/Unwanted|javascript:|onclick=|bad\(\)|src="fake"/.test(latest));
assert(latest.includes('href="/blog/b16c31da4d0d"'));
assert.notEqual(page.headers.get('x-blog-feed-checked'),'local');
assert.equal((await get('blog/123456abcdef')).status,200);
assert.equal((await get('blog/123456abcdef',{method:'HEAD'})).body,null);
assert.equal(calls,2);
assert(latest.includes('href="/' + essayPath + '"'));
store.delete(blogKey);
fetchFromFeed(item.replaceAll('New post & notes',essayTitle));
const paired = await (await get(essayPath)).text();
assert(paired.includes('Read on Medium') && paired.includes('href="https://zjasper.medium.com/post-123456abcdef"'));
assert(paired.includes('That was just a year and a half ago.'));
assert(!paired.includes('Originally published') && !paired.includes('href="/blog/123456abcdef"'));
assert.equal(await (await get('blog/123456abcdef')).text(), paired);
assert.equal(await (await get('blog')).text(), paired);
assert.equal((await get('blog',{method:'PUT'})).status,405);
assert.deepEqual(await (await get('edition.json')).json(),data);
globalThis.fetch = originalFetch;
console.log('Blog rendering, safe syndication, cache, archive and tracker isolation passed.');

// Exercise the same schema and parameterized inserts as the private D1 inbox.
const db = new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_feedback.sql','utf8'));
env.DB = { prepare: sql => ({bind: (...values)=>({run:async()=>{
  const result = db.prepare(sql).run(Object.fromEntries(values.map((v,i)=>[String(i+1),v])));
  return {meta:{changes:result.changes}};
}})}) };
const send = (values={},origin='https://example.org') => get('api/feedback',{method:'POST',
  headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({
  item:'',category:'missing',source:'https://example.edu/paper',message:'A mathematical observation for review', ...values})});
assert.equal((await get('api/feedback')).status,405);
assert.equal((await send({},'https://example.net')).status,403);
for (const rejected of [{source:''},{source:'javascript:bad()'},{source:'https://127.0.0.1/'},{item:'bad input'},
  {message:' '},{message:'a'.repeat(1201)},{website:'spam'},{category:'publish'}]) {
  assert.equal((await send(rejected)).status,400);
}
assert.equal((await send()).status,201);
assert.equal((await send()).status,429);
assert.equal((await send({source:'',category:'correction',item:'bsd-rank'})).status,201);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM visitor_feedback').get().n,2);
assert.equal((await get('api/feedback')).status,405);
assert.deepEqual(await (await get('edition.json')).json(),data);
db.close();
console.log('Private feedback, validation, duplicate handling and edition isolation passed.');
