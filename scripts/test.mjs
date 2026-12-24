import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const load = (p) => readFileSync(resolve('public', p), 'utf8');
const data = JSON.parse(load('ranks.json'));
const tracker = JSON.parse(load('tracker.json'));
const percent = (score) => score.toFixed(1) + '%';
const { window } = new JSDOM(load('index.html'), { url: 'https://localhost/' });
Object.assign(globalThis, {
  document: window.document,
  window,
  location: window.location,
  history: window.history,
});
window.scrollTo = window.scrollBy = () => {};
window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
window.HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};
globalThis.fetch = async (src) => ({ ok: true, json: async () => JSON.parse(load(src)) });
Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', { get: () => 575 });
Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', { get: () => 258 });
await import(resolve('public/app.js'));
const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];
const click = (s) => {
  assert($(s), s);
  $(s).click();
};
const pause = () => new Promise((r) => setTimeout(r, 75));
const set = (s, v, t = 'change') => {
  $(s).value = v;
  $(s).dispatchEvent(new window.Event(t, { bubbles: true }));
};
await pause();
console.log(
  $('#updated').textContent,
  all('.shortrow').map((r) => r.textContent),
);
assert.equal($('#hero h1').textContent, 'How good is AI as a mathematician?');
assert.equal(document.title, $('#hero h1').textContent + ' | Mathematician.ai');
const maintainer = $('#hero .maintainer a');
assert.equal(maintainer.href, 'https://www.linkedin.com/in/yuezhang95');
assert.match(maintainer.textContent, /Jasper Zhang/);
const bottle = $('#hero .klein-bottle');
assert(existsSync(resolve('public', bottle.getAttribute('src'))));
assert.match(bottle.alt, /Klein bottle/);
assert($('nav a[href="/blog"]'));
assert.equal($('.contribute-links a').href,'https://github.com/zjasper666/mathematician.ai');
click('.contribute [data-feedback]');
assert.equal($('#feedback select').value,'idea');
assert.equal($('#feedback select[name="area"]').value,'overview');
set('#feedback select','bug');
assert(!$('#feedback-area').hidden);
click('.close');
click('#updated [data-feedback]');
assert.equal($('#feedback select').value,'missing');
assert($('#feedback input[name="source"]').required);
set('#feedback select','idea');
assert(!$('#feedback input[name="source"]').required);
click('.close');
assert.equal(all('.shortrow').length, 5);
assert.equal(all('.features .feature').length, 3);
assert(!$('.graph').innerHTML.includes('NaN'));
const ordered = ['erdos','fm4','fm13','proofbench','otis','math5'];
assert.deepEqual(all('[data-board]').map(b=>b.dataset.board), ordered);
assert.equal($('[data-board][aria-pressed="true"]').dataset.board, 'erdos');
const lineCount = all('.graph polyline').length;
assert(lineCount >= 3);
click('.legend button');
assert.equal(all('.graph polyline').length, lineCount - 1);
click('.legend button');
assert.equal(all('.graph polyline').length, lineCount);
$('.point').dispatchEvent(new window.FocusEvent('focusin', { bubbles: true }));
assert($('.tip').textContent.includes('%'));
assert.equal($('.method, [data-info="method"]'), null);
for (const element of all('header, footer, button')) assert.doesNotMatch(element.textContent, /\bmethodology\b/i);
click('[data-info="graph"]');
assert($('dialog').open);
assert.equal($('#detailTitle').textContent, 'Reading the chart');
click('.close');
click('[data-info="benchmark"]');
assert.equal($('#detailTitle').textContent, data.benchmarks.find(b => b.id === 'erdos').name);
assert.match($('#detail').textContent, /Test details/);
click('.close');
let sawTie = false;
for (const v of ordered) {
  const { rows } = data.benchmarks.find((b) => b.id === v);
  const max = percent(Math.max(...rows.map((r) => r.score)));
  click('[data-board="' + v + '"]');
  assert.equal($('[data-board][aria-pressed="true"]').dataset.board, v);
  assert(!$('.graph').innerHTML.includes('NaN'));
  assert.equal($('.shortrow .score').textContent, max);
  click('.shortrow');
  assert.equal($('.measure dd').textContent, max);
  assert.doesNotMatch($('#detail').textContent, /\bmethodology\b/i);
  assert.equal($('#detail [data-info="method"]'), null);
  click('.close');
  click('.toplist .textlink');
  await pause();
  assert.equal(all('.datarow').length, 20);
  // Count strictly higher raw scores so exact ties share rank even as leaders change.
  all('.datarow').forEach((el, i) => {
    const { score } = rows[i];
    const expectedRank = 1 + rows.filter((r) => r.score > score).length;
    if (expectedRank < i + 1) sawTie = true;
    assert.equal(el.firstChild.textContent, String(expectedRank), v + ' rank ' + i);
    assert.equal(el.querySelector('.score').textContent, percent(score));
  });
  set('#query', 'gpt', 'input');
  assert(all('.datarow').length > 0);
  set('#query', 'notamodel', 'input');
  assert.equal(all('.datarow').length, 0);
  click('#reset');
  click('#more');
  assert(all('.datarow').length > 20);
  click('[data-sort="model"]');
  click('[data-sort="score"]');
  set('#lab', 'OpenAI');
  assert(all('.datarow').length > 0);
  assert(
    all('.labcol')
      .slice(1)
      .every((e) => e.textContent === 'OpenAI'),
  );
  click('nav a');
  await pause();
}
assert(sawTie, 'The benchmark sample should exercise tied ranks');
for (const k of ['solved', 'limitations', 'conjectures']) {
  click('.feature.' + k);
  await pause();
  assert($('dialog').open);
  assert($('#detail').querySelectorAll('a').length >= 1);
  click('.close');
  const num = all('.article').length;
  assert(num >= 5);
  set('#status', $('#status').options[1].value);
  assert(all('.article').length < num);
  set('#query', 'no result expected', 'input');
  click('#reset');
  assert.equal(all('.article').length, num);
  set('#order', 'old');
  click('.article');
  await pause();
  assert($('dialog').open);
  click('.close');
  click('nav a');
  await pause();
}
click('.menu');
assert($('nav').classList.contains('open'));
click('.menu');
assert(!$('nav').classList.contains('open'));
for (const n of all('img')) assert(existsSync('public/' + n.getAttribute('src')));
console.log('DOM integration tests passed');
// New top models may have been tested on only one benchmark.
click('[data-board="fm13"]');
click('.toplist .textlink');
await pause();
const fm13 = data.benchmarks.find((b) => b.id === 'fm13');
const comparable = fm13.rows.find((r) => data.benchmarks.some(
  (b) => b !== fm13 && b.rows.some((other) => other.model === r.model && other.provider === r.provider),
));
assert(comparable, 'Expected a model with results across multiple benchmarks');
set('#query', comparable.model, 'input');
click('.datarow[data-model="' + fm13.rows.indexOf(comparable) + '"]');
const targetBoard = new URLSearchParams($('.other-score').hash.split('?')[1]).get('benchmark');
click('.other-score');
await pause();
assert($('dialog').open);
assert.equal($('#detailTitle').textContent, comparable.model);
assert.notEqual(targetBoard, 'fm13');
assert.equal($('[data-board][aria-pressed="true"]').dataset.board, targetBoard);
click('.close');
const research = JSON.parse(load('research.json'));
const entries = Object.values(research).flat();
assert.equal(new Set(entries.map((item) => item.id)).size, entries.length);
for (const group of Object.values(research)) {
  group.forEach((item, i) => {
    assert.match(item.id, /^[a-z0-9-]+$/);
    assert(!Number.isNaN(Date.parse(item.date)));
    if (i) assert(group[i - 1].date >= item.date);
    assert(item.sources.length);
    item.sources.forEach((source) => assert.equal(new URL(source.url).protocol, 'https:'));
  });
}
for (const b of data.benchmarks) {
  assert(b.rows.length > 0);
  assert.equal(new Set(b.rows.map((r) => r.model)).size, b.rows.length);
  b.rows.forEach((r, i) => {
    assert(Number.isFinite(r.score) && r.score >= 0 && r.score <= 100 && (Number.isFinite(r.stderr) ? r.stderr >= 0 : b.id === 'proofbench' && r.stderr === null));
    assert(r.date <= data.asOf && (r.evaluated ? r.evaluated <= data.asOf : b.id === 'proofbench'));
    if (i) assert(b.rows[i - 1].score >= r.score);
  });
}
console.log('Research metadata, cross-benchmark links and rankings passed');

click('nav a[href="#problems"]');
await pause();
assert(all('.problem-row').length >= 13);
assert.equal(all('.problem-row').length, tracker.problems.length);
set('#group', 'clay');
assert.equal(all('.problem-row').length, 7);
set('#group', 'other');
const otherProblems = all('.problem-row').length;
set('#query', 'exotic', 'input');
assert(all('.problem-row').length < otherProblems);
click('.problem-row a[href="#problems/exotic-4-sphere"]');
await pause();
assert.match($('#detailTitle').textContent, /4-spheres/);
assert(all('.timeline li').length >= 5);
click('.problem-meta .pin');
click('.close');
set('#group', 'pins');
assert.equal(all('.problem-row').length, 1);
click('nav a[href="#updates"]');
await pause();
assert(tracker.coverage.length >= 7);
assert.deepEqual(all('.sources summary').map((el) => el.firstChild.textContent), tracker.coverage.map((c) => c.name));
assert.deepEqual(all('.sources .state').map((el) => el.textContent), tracker.coverage.map((c) => c.status));
set('#scope', 'pins');
assert(all('.news article').length >= 2);
click('.news article a');
await pause();
assert.match($('#detailTitle').textContent, /4-spheres/);
click('.close');
console.log('Tracker navigation, filtering, timeline and follow tests passed');

click('nav a[href^="#overview"]');
await pause();
const milestones = tracker.timeline.sort((a, b) => b.date.localeCompare(a.date));
const discoveries = milestones.filter((m) => m.discovery);
const other = milestones.filter((m) => !m.discovery);
const ids = (entries) => entries.map((m) => m.id);
const shown = (section = '#progress') => all(section + ' [data-event]').map((el) => el.dataset.event);
assert.equal(new Set(ids(milestones)).size, milestones.length);
assert.equal($('#result-year').value, 'all');
assert.deepEqual(shown('#breakthroughs'), ids(discoveries));
assert.deepEqual(shown('#other'), ids(other));
assert.deepEqual(shown(), ids([...discoveries, ...other]));
assert.equal($('#breakthroughs h2 span').textContent, String(discoveries.length));
assert.equal($('#other h2 span').textContent, String(other.length));
assert.equal($('[data-event][open]'), null);
assert.equal(all('.imo-comparison a').length, 3);
click('[data-board="fm13"]');
const cohorts = Object.groupBy(fm13.rows, (r) => r.date.slice(0, 4));
assert(Object.keys(cohorts).length >= 2);
assert.deepEqual(
  all('.cohorts > div').map((el) => [el.querySelector('span').textContent, el.querySelector('strong').textContent]),
  Object.keys(cohorts).sort().map((year) => [year, percent(Math.max(...cohorts[year].map((r) => r.score)))]),
);
click('[data-board="erdos"]');
for (const m of milestones) {
  const row = $('[data-event="' + m.id + '"]');
  const summary = row.querySelector('summary');
  assert.equal(summary.querySelector('strong').textContent, m.title);
  assert.equal(summary.querySelector('time').dateTime, m.date);
  assert.equal(summary.querySelector('.event-kind').textContent, m.kind);
  assert.equal(summary.querySelector('.event-status').textContent, m.status);
  if (m.discovery) {
    assert(!row.open);
    const { models, people } = m.attribution;
    assert.equal(summary.querySelector('.human-credits').textContent, people);
    const teams = [...summary.querySelectorAll('.model-team')];
    assert.equal(teams.length, models.length);
    for (const [i, { name, organization }] of models.entries()) {
      assert.equal(teams[i].textContent, organization ? organization + ' · ' + name : name);
    }
  }
  summary.click();
  assert(row.open);
  assert.deepEqual([...row.querySelectorAll('dd')].map((e) => e.textContent), [m.question, m.solution, m.credit]);
  assert.equal(row.querySelector('[data-share]').dataset.share, m.id);
  assert.deepEqual([...row.querySelectorAll('.references a')].map((a) => a.getAttribute('href')), m.sources.map((s) => s.url));
  if (m.problem) assert.equal(row.querySelector('.result-actions a').getAttribute('href'), '#problems/' + m.problem);
  summary.click();
  assert(!row.open);
}
for (const [query, id] of [
  ['Anthropic', 'exotic-4-sphere'],
  ['Sergey Norin', 'hadwiger-bound'],
  ['Marvin Eisenberger', 'kissing-number-eleven'],
  ['GPT-6 Astra', 'forced-navier-stokes'],
]) {
  set('#result-search', query, 'input');
  assert(shown('#breakthroughs').includes(id), query);
  assert.equal($('[data-event][open]'), null);
}
set('#result-search', '', 'input');
click('#timeline-toggle');
assert.equal($('#timeline-toggle').getAttribute('aria-expanded'), 'true');
click('[data-jump="other"]');
assert.equal(document.activeElement, $('#other h2'));
click('[data-jump="olympiad"]');
assert.equal(document.activeElement, $('.olympiad h2'));
set('#result-year', '2026');
assert.equal(location.hash, '#overview?year=2026');
assert(shown().every((id) => milestones.find((m) => m.id === id).date.startsWith('2026')));
click('#year-story a');
await pause();
assert.equal($('[data-event][open]').dataset.event, 'unit-distance');
assert.equal(shown().length, milestones.length);
set('#result-type', 'research');
assert.deepEqual(shown(), ids(discoveries));
assert.equal($('[data-event][open]'), null);
set('#result-type', 'claims');
assert.deepEqual(shown(), ids(milestones.filter((m) => ['Claim', 'Correction'].includes(m.kind))));
const claim = milestones.find(m => m.kind === 'Claim');
assert.match($('[data-event="' + claim.id + '"] .result-detail').textContent, /What was claimed/);
set('#result-year', '2025');
set('#result-search', 'no-matching-record', 'input');
assert(!$('#progress .empty').hidden);
click('#clearTimeline');
assert.equal(shown().length, milestones.length);
assert.equal($('#result-type').value, '');
assert.equal($('#result-year').value, 'all');
set('#result-search', 'erdos unit distance', 'input');
assert(shown('#breakthroughs').includes('unit-distance'));
assert.equal(
  $('#breakthroughs [data-event="unit-distance"] .references a').href,
  'https://openai.com/index/model-disproves-discrete-geometry-conjecture/',
);
set('#result-search', '', 'input');
click('.imo-comparison a:last-child');
await pause();
assert.equal($('#other details[open]').dataset.event, 'imo-2026-perfect-score');
assert.match($('#other details[open]').textContent, /42\/42/);
window.location.hash = '#overview?year=2023';
await pause();
assert.equal($('#timeline-toggle').getAttribute('aria-expanded'), 'true');
assert.deepEqual(shown(), ids(milestones.filter((m) => m.date.startsWith('2023'))));
click('[data-event="funsearch-cap-set"] summary');
assert.match($('details[open] .result-detail').textContent, /512/);
click('details[open] [data-share]');
await pause();
assert.match($('.result-actions input').value, /#overview\/funsearch-cap-set$/);
console.log('Breakthrough list, milestone details, filters, evidence, deep links and scores passed');
