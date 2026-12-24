// scripts/build.mjs embeds assets and a read-only bootstrap edition.
const liveKey = 'mathematician/current.json';
const encoder = new TextEncoder();
const response = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
async function readEdition(env) {
  const file = await env.BUCKET.get(liveKey);
  return file ? { edition: await file.json(), etag: file.etag } : { edition: seed, etag: null };
}
const isList = (l) => Array.isArray(l) && l.length > 0;
const slug = (s) => typeof s === 'string' && /^[a-z0-9-]+$/.test(s);
const link = (s) => typeof s === 'string' && /^https:\/\/[^\s"<>]+$/i.test(s);
const date = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s));
function validate(next, prev) {
  if (!next || next.revision !== prev.revision + 1) throw Error('Revision conflict');
  const { tracker: t, research, ranks } = next;
  const assert = (b, msg) => {
    if (!b) throw Error(msg);
  };
  assert(
    date(t.asOf) && t.asOf >= prev.tracker.asOf && t.asOf <= new Date().toISOString().slice(0, 10),
    'Check date',
  );
  assert(isList(t.problems) && isList(t.changes) && isList(t.coverage), 'Missing reporting data');
  const ids = new Set(t.problems.map((p) => p.id));
  assert(
    t.problems.length === ids.size && prev.tracker.problems.every((p) => ids.has(p.id)),
    'Problem archive',
  );
  assert(isList(t.timeline), 'Missing milestones');
  const events = new Set(t.timeline.map((m) => m.id));
  assert(
    events.size === t.timeline.length && (prev.tracker.timeline || []).every((m) => events.has(m.id)),
    'Milestone archive',
  );
  const eventTypes = [
    'Competition',
    'Proof',
    'Partial result',
    'Counterexample',
    'Claim',
    'Correction',
    'Conjecture',
    'Formalization',
  ];
  const present = (s) => typeof s === 'string' && s.trim().length > 0;
  for (const m of t.timeline) {
    assert(
      slug(m.id) &&
        eventTypes.includes(m.kind) &&
        date(m.date) &&
        m.date <= t.asOf &&
        [m.field, m.system, m.status, m.title, m.question, m.solution, m.credit].every(present) &&
        (m.problem === undefined || ids.has(m.problem)) &&
        (m.discovery === undefined ||
          (typeof m.discovery === 'boolean' &&
            (!m.discovery || ['Proof', 'Counterexample', 'Partial result'].includes(m.kind)))),
      'Milestone fields',
    );
    if (m.discovery) {
      const a = m.attribution;
      assert(
        present(a?.people) && isList(a.models) &&
          a.models.every((model) => present(model?.name) &&
            (model.organization === null || present(model.organization))),
        'Breakthrough needs model, organization and human credits',
      );
    }
    assert(
      isList(m.sources) &&
        m.sources.every((s) => present(s.name) && link(s.url) && new URL(s.url).hostname) &&
        m.sources.some(
          (s) => !/(^|\.)(x\.com|linkedin\.com|reddit\.com|twitter\.com)$/.test(new URL(s.url).hostname),
        ),
      'Milestone needs a primary or expert source',
    );
  }
  for (const p of t.problems) {
    assert(
      slug(p.id) &&
        p.title &&
        p.field &&
        p.status &&
        p.summary &&
        p.ai &&
        p.question &&
        link(p.url) &&
        isList(p.milestones),
      'Problem fields',
    );
    assert(
      p.milestones.every((m) => m.year && m.source && m.text && link(m.url)),
      'Timeline source',
    );
    assert(
      p.status === 'Open' ||
        p.milestones.some(
          (m) => !/(^|\.)(x\.com|linkedin\.com|reddit\.com|twitter\.com)$/.test(new URL(m.url).hostname),
        ),
      'Source type',
    );
    const prior = prev.tracker.problems.find((x) => x.id === p.id);
    if (prior && p.status !== prior.status)
      assert(
        p.milestones.length > prior.milestones.length &&
          t.changes.some((c) => c.problem === p.id && c.date === t.asOf),
        'Status change needs a dated source',
      );
  }
  assert(t.problems.filter((p) => p.millennium).length === 7, 'Clay list');
  assert(
    t.changes.every(
      (c) => ids.has(c.problem) && link(c.url) && date(c.date) && c.title && c.kind && c.source,
    ),
    'Change fields',
  );
  assert(
    prev.tracker.changes.every((c) =>
      t.changes.some((n) => n.problem === c.problem && n.date === c.date && n.url === c.url),
    ),
    'Preserve change history',
  );
  assert(
    new Set(t.changes.map((c) => [c.problem, c.date, c.url].join('|'))).size === t.changes.length,
    'Duplicate change',
  );
  assert(
    prev.tracker.coverage.every((s) =>
      t.coverage.some(
        (n) => n.name === s.name && ['Checked', 'Limited', 'Unavailable'].includes(n.status) && n.note,
      ),
    ),
    'Source coverage',
  );
  for (const topic of ['solved', 'limitations', 'conjectures']) {
    const rows = research[topic];
    assert(
      isList(rows) && prev.research[topic].every((v) => rows.some((n) => n.id === v.id)),
      'Research archive',
    );
    assert(
      rows.every(
        (v) =>
          slug(v.id) &&
          v.title &&
          v.summary &&
          v.detail &&
          date(v.date) &&
          v.status &&
          v.system &&
          v.field &&
          isList(v.sources) &&
          v.sources.every((s) => s.name && link(s.url)),
      ),
      'Research data',
    );
  }
  assert(
    date(ranks.asOf) && ranks.asOf >= prev.ranks.asOf && link(ranks.url) && link(ranks.license),
    'Benchmark metadata',
  );
  assert(
    ranks.benchmarks.length === 6 &&
      ['erdos','fm4','fm13','proofbench','otis','math5'].every((id, i) => ranks.benchmarks[i].id === id) &&
      prev.ranks.benchmarks.every((b) => ranks.benchmarks.some((n) => n.id === b.id)),
    'Benchmarks',
  );
  for (const b of ranks.benchmarks)
    assert(
      link(b.url) &&
        isList(b.rows) &&
        b.rows.every(
          (r, i) =>
            date(r.date) &&
            (date(r.evaluated) || (b.id === 'proofbench' && r.evaluated === null)) &&
            r.model &&
            r.provider &&
            r.version &&
            Number.isFinite(r.score) &&
            r.score >= 0 &&
            r.score <= 100 &&
            ((Number.isFinite(r.stderr) && r.stderr >= 0) || (b.id === 'proofbench' && r.stderr === null)) &&
            (i === 0 || r.score <= b.rows[i - 1].score),
        ),
      'Benchmark rows',
    );
}
async function update(request, env) {
  const signature = request.headers.get('X-Edition-Signature') || '';
  if (!env.EDITION_KEY || !/^[a-f0-9]{64}$/.test(signature))
    return response({ error: 'Authentication required' }, 401);
  if (Number(request.headers.get('content-length')) > 3000000) return response({ error: 'Too large' }, 413);
  const payload = await request.arrayBuffer();
  if (payload.byteLength > 3000000) return response({ error: 'Too large' }, 413);
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(env.EDITION_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const bytes = Uint8Array.from(signature.match(/../g), (x) => parseInt(x, 16));
  if (!(await crypto.subtle.verify('HMAC', key, bytes, payload)))
    return response({ error: 'Invalid signature' }, 403);
  const { edition, etag } = await readEdition(env);
  let next;
  try {
    next = JSON.parse(new TextDecoder().decode(payload));
    if (next.revision !== edition.revision + 1)
      return response({ error: 'Reload the current edition first' }, 409);
    validate(next, edition);
  } catch (e) {
    return response({ error: e.message }, 400);
  }
  if (etag)
    await env.BUCKET.put('mathematician/archive/' + edition.revision + '.json', JSON.stringify(edition));
  const saved = await env.BUCKET.put(liveKey, payload, {
    onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' },
  });
  if (!saved) return response({ error: 'Concurrent update' }, 409);
  return response({ revision: next.revision, asOf: next.tracker.asOf });
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/feedback') return feedback(request, env);
    if (path === '/edition.json' && request.method === 'PUT') return update(request, env);
    if (!['GET', 'HEAD'].includes(request.method)) return response({ error: 'Method not allowed' }, 405);
    if (path === '/version.json') {
      const { edition } = await readEdition(env);
      return response({ repository: 'zjasper666/mathematician.ai', commit: sourceCommit, editionRevision: edition.revision });
    }
    if (path === '/blog' || path.startsWith('/blog/')) return serveBlog(request, env, path);
    if (['/edition.json', '/tracker.json', '/ranks.json', '/research.json'].includes(path)) {
      const { edition } = await readEdition(env);
      return response(path === '/edition.json' ? edition : edition[path.slice(1, -5)]);
    }
    const entry = assets[path === '/' ? '/index.html' : path];
    if (!entry) return new Response('Page not found', { status: 404 });
    return new Response(
      request.method === 'HEAD' ? null : Uint8Array.from(atob(entry[1]), (c) => c.charCodeAt(0)),
      {
        headers: {
          'Content-Type': entry[0] + (entry[0].startsWith('text/') ? '; charset=utf-8' : ''),
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=3600' : 'no-cache',
          'Content-Security-Policy':
            "default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'",
        },
      },
    );
  },
};
