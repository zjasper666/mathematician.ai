import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, copyFileSync } from 'node:fs';
import { extname } from 'node:path';
const types = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
};
const json = (name) => JSON.parse(readFileSync('public/' + name + '.json'));
const seed = { revision: 0, tracker: json('tracker'), ranks: json('ranks'), research: json('research') };
const assets = {};
for (const name of readdirSync('public', { recursive: true })) {
  const path = 'public/' + name;
  if (statSync(path).isDirectory() || extname(name) === '.json') continue;
  const mime = types[extname(name)];
  if (!mime) throw Error(name);
  assets['/' + name] = [mime, readFileSync(path).toString('base64')];
}
// The articles reuse the same header without downloading tracker data or its scripts.
const homeHTML = readFileSync('public/index.html', 'utf8');
const blogHeader = homeHTML.match(/<header>[\s\S]*?<\/header>/)[0]
  .replace('aria-current="page"', '')
  .replace('href="/blog"', 'href="/blog" aria-current="page"')
  .replace('<button class="mobile-extra" data-feedback="website">Share feedback</button>', '<a class="mobile-extra" href="#feedback/blog">Share feedback</a>')
  .replaceAll('href="#', 'href="/#')
  .replaceAll('src="assets/', 'src="/assets/')
  .replace(/<button class="btn method"[\s\S]*?<\/button>/, '<a class="btn blog-back" href="/#overview">Tracker</a>');
const community = homeHTML.match(/<aside class="wrap contribute"[\s\S]*?<\/aside>/)[0]
  .replace('<button class="btn" data-feedback="website">Share feedback</button>', '<a class="btn" href="/#feedback/blog">Share feedback</a>');
const sourceCommit = existsSync('ops/release.json')
  ? JSON.parse(readFileSync('ops/release.json', 'utf8')).commit
  : null;
if (sourceCommit !== null && !/^[0-9a-f]{40}$/.test(sourceCommit)) throw Error('Invalid release commit');
const built =
  'const sourceCommit=' + JSON.stringify(sourceCommit) + ';\n' +
  'const assets=' +
  JSON.stringify(assets) +
  ';\nconst seed=' +
  JSON.stringify(seed) +
  ';\n' +
  'const community=' + JSON.stringify(community) + ';\n' +
  'const blogHeader=' + JSON.stringify(blogHeader) + ';\n' +
  'const sitePosts=' + readFileSync('worker/site-posts.json', 'utf8') + ';\n' +
  'const firstPost=' + readFileSync('worker/first-post.json', 'utf8') + ';\n' +
  readFileSync('worker/medium.js', 'utf8') + '\n' +
  readFileSync('worker/blog.js', 'utf8') + '\n' +
  readFileSync('worker/feedback.js', 'utf8') + '\n' +
  readFileSync('worker/index.js', 'utf8');
mkdirSync('dist/server', { recursive: true });
if (existsSync('.openai/hosting.json')) {
  mkdirSync('dist/.openai', { recursive: true });
  copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
}
writeFileSync('dist/server/index.js', built);
console.log('Built', Object.keys(assets).length, 'assets and the initial data snapshot.');
