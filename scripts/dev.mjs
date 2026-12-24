// Local development only. No credentials, writes to production or persistent feedback.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import worker from '../dist/server/index.js';

const port = Number(process.env.PORT || 4173);
const origin = 'http://127.0.0.1:' + port;
const db = new DatabaseSync(':memory:');
for (const file of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) {
  db.exec(readFileSync('drizzle/' + file, 'utf8'));
}
const bucket = new Map();
const env = {
  DB: {
    prepare(sql) {
      return { bind: (...values) => ({
        run: async () => ({meta: db.prepare(sql).run(Object.fromEntries(values.map((v,i) => [String(i+1),v])))})
      }) };
    },
  },
  BUCKET: {
    get: async key => bucket.get(key) || null,
    put: async (key,body,options) => {
      const object = {body,httpMetadata:options?.httpMetadata,json:async()=>JSON.parse(body)};
      bucket.set(key, object);
      return object;
    },
  },
};
createServer(async (req,res) => {
  try {
    const url = new URL(req.url,origin);
    if (url.origin !== origin) { res.writeHead(400).end(); return; }
    const options = {method:req.method,headers:req.headers};
    if (!['GET','HEAD'].includes(req.method)) Object.assign(options,{body:req,duplex:'half'});
    const result = await worker.fetch(new Request(url,options),env);
    res.writeHead(result.status,Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch { res.writeHead(500).end('Local preview failed'); }
}).listen(port,'127.0.0.1',()=>console.log('Mathematician.ai local preview at ' + origin));
