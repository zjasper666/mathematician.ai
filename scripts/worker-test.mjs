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
const expireFeed = () => {
  const cache = JSON.parse(store.get(blogKey));
  store.set(blogKey, JSON.stringify({...cache, nextCheck:0}));
};
const fetchFromFeed = (items, built = 'Fri, 01 Jan 2027 10:01:00 GMT') => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://zjasper.medium.com/feed');
    assert.deepEqual(Object.keys(options.headers), ['Accept']);
    calls++;
    return new Response(`<rss><channel><lastBuildDate>${built}</lastBuildDate>${items}</channel></rss>`);
  };
};
const item = (id, title, body, year=2026, author='Jasper Zhang') =>
  `<item><title><![CDATA[${title}]]></title><link>https://zjasper.medium.com/post-${id}?source=rss</link>` +
  `<guid isPermaLink="false">https://medium.com/p/${id}</guid><dc:creator><![CDATA[${author}]]></dc:creator>` +
  `<pubDate>01 Jan ${year} 10:00:00 GMT</pubDate><content:encoded><![CDATA[${body}]]></content:encoded></item>`;
const essayID = 'e45e74dd546e';
const essayPath = 'blog/the-best-time-to-be-a-mathematician';
const olderID = 'b16c31da4d0d';
const essayTitle = 'Example title & subtitle';
const mediumCover = (image, alt) =>
  `<figure><img src="https://cdn-images-1.medium.com/max/1024/${image}" alt="${alt}"></figure>`;
const essay = item(essayID, essayTitle, '<h3>Example title &amp; subtitle</h3>' +
  '<p><em>Intro &amp; preview.</em></p>' + mediumCover('1*CoverFile_123.png','Example title &amp; subtitle over a landscape') +
  '<h3>Inside the story</h3><p>The rest belongs on its own page.</p>');
const oldPictures = Object.keys(JSON.parse(readFileSync('worker/first-post.json')).pictures);
const older = item(olderID, 'An older article', '<p>Earlier work</p>' +
  oldPictures.map(id => mediumCover(id, '')).join('') +
  '<ul><li>Point one</li><li>Point two</li></ul>', 2025);

// A cold failure cannot turn a bundled, stale copy into a live story.
fetchFromFeed('');
const cold = await get('blog');
assert.equal(cold.status, 503);
assert.equal(cold.headers.get('Retry-After'), '60');
assert((await cold.text()).includes('Read Jasper’s stories on Medium'));
assert.equal((await get('blog')).status, 503);
assert.equal(calls, 1);
expireFeed();
fetchFromFeed(older + essay + essay + item('eeeeeeeeeeee','Foreign story','<p>Unwanted</p>',2027,'Different Author'));
const [indexResponse, storyResponse] = await Promise.all([get('blog/'),get(essayPath)]);
const index = await indexResponse.text(), story = await storyResponse.text();
assert.equal(indexResponse.status, 200);
assert.equal(storyResponse.status, 200);
assert.equal(calls, 2);
assert.notEqual(indexResponse.headers.get('X-Blog-Feed-Checked'), 'unavailable');
assert.equal(index.match(/class="blog-entry"/g).length, 2);
assert(index.includes('href="/blog" aria-current="page"'));
assert(index.includes('<link rel="canonical" href="https://mathematician.ai/blog">'));
assert(index.includes('<h1>Blog</h1>'));
assert(index.includes('href="/' + essayPath + '"'));
assert(index.indexOf('href="/' + essayPath + '"') < index.indexOf('href="/blog/' + olderID + '"'));
assert(index.includes('Intro &amp; preview.') && index.includes('src="/blog/media/1*CoverFile_123.png"'));
assert(!index.includes('The rest belongs') && !index.includes('Foreign story'));
assert.equal(story,await (await get('blog/' + essayID)).text());
assert(story.includes('href="/blog">All articles') && story.includes('Read on Medium'));
assert(story.includes('<h1>Example title &amp; subtitle</h1>'));
assert(story.includes('rel="canonical" href="https://zjasper.medium.com/post-' + essayID + '"'));
assert(story.includes('<meta property="og:image" content="https://mathematician.ai/blog/media/1*CoverFile_123.png">'));
assert(story.includes('class="essay-cover"') && story.includes('The rest belongs on its own page.'));
assert(story.includes('<h2>Inside the story</h2>') && !story.includes('<h3>Example title'));
assert.equal(story.match(/<img src="\/blog\/media\/1\*CoverFile_123.png"/g).length, 1);
assert(story.includes('href="/blog/' + olderID + '"'));
const first = await (await get('blog/' + olderID)).text();
assert(first.includes('Earlier work') && !first.includes('class="essay-cover"'));
assert.equal(first.match(/<li>/g).length,2);
const pictures = [...first.matchAll(/<img src="\/(blog\/media\/[^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(pictures).size,4);
assert.equal(first.match(/<figure><a class="picture"/g).length,4);
assert.equal(first.match(/alt="[^"]+" width="1024" height="/g).length,4);
assert(first.includes('href="/#leaderboard"') && first.includes('href="/#feedback/blog"'));
assert(first.includes('href="https://github.com/zjasper666/mathematician.ai"'));
assert.equal((await get('blog/000000000000')).status,404);
assert.equal((await get('blog/unknown/page')).status,404);
assert.equal((await get('blog',{method:'HEAD'})).body,null);
assert.equal((await get(essayPath,{method:'HEAD'})).body,null);
assert.equal(calls,2);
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
// Feed edits replace old text and photos by ID, even after a rename. Older IDs remain available.
expireFeed();
const revised = item(essayID,'A new title','<p>Revised opening</p>' + mediumCover('1*Revised123.png','New art') +
  '<p>A new paragraph.</p>');
const extra = item('123456abcdef','A new title','<p onclick="oops">A &amp; B<a href="javascript:bad()">X</a><script>bad()</script><img src="fake"></p>' +
  '<figure><img src="https://miro.medium.com/v2/resize:fit:900/1*goodphoto.jpeg" alt="Notes &amp; chalk" onerror="bad()"><figcaption>Math day</figcaption></figure>' +
  '<img src="https://cdn-images-1.medium.com/max/1024/1*trackingpixel" width="1" height="1">' +
  '<img src="https://miro.medium.com.attacker.invalid/1*badimage"><img src="https://miro.medium.com/v2/1*illegal.svg">',2027);
fetchFromFeed(revised + extra,'Fri, 01 Jan 2027 10:06:00 GMT');
const changed = await (await get('blog')).text();
assert.equal(changed.match(/class="blog-entry"/g).length, 3);
assert(changed.includes('Revised opening') && changed.includes('1*Revised123.png'));
assert(!changed.includes('Intro &amp; preview') && !changed.includes('CoverFile_123'));
assert(changed.includes('href="/' + essayPath + '"') && changed.includes('href="/blog/' + olderID + '"'));
assert((await (await get(essayPath)).text()).includes('A new paragraph.'));
const latest = await (await get('blog/123456abcdef')).text();
assert(latest.includes('A &amp; B'));
assert(latest.includes('<img src="/blog/media/1*goodphoto.jpeg" alt="Notes &amp; chalk"'));
assert(latest.includes('<figcaption>Math day</figcaption>'));
assert(!/onerror|trackingpixel|badimage|illegal.svg/.test(latest));
assert(!/Unwanted|javascript:|onclick=|bad\(\)|src="fake"/.test(latest));
assert.equal(calls,3);

// A stale response or temporary failure must retain the latest successful public feed.
expireFeed();
fetchFromFeed(essay);
assert.equal(await (await get('blog')).text(), changed);
expireFeed();
globalThis.fetch = async () => new Response('', {status:503});
assert.equal(await (await get('blog')).text(), changed);
expireFeed();
fetchFromFeed(item('123456abcdef','Short preview','<p>Continue reading on Medium</p>',2027),
  'Fri, 01 Jan 2027 10:11:00 GMT');
const limited = await (await get('blog/123456abcdef')).text();
assert(limited.includes('The full story is available') && !limited.includes('Math day'));
assert(!limited.includes('og:image"'));
assert.equal((await get('blog',{method:'PUT'})).status,405);
assert.deepEqual(await (await get('edition.json')).json(),data);
globalThis.fetch = originalFetch;
console.log('Blog index, cover, feed updates, stable links, failure recovery and reader safety passed.');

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
