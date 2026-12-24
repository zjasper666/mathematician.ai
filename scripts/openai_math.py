"""Compare the public OpenAI math catalogue at one Git revision. No proof code runs."""
import argparse
import concurrent.futures
import datetime as dt
import hashlib
import html
import json
import re
import urllib.request
from pathlib import Path

REPO = 'https://api.github.com/repos/openai/math/git/trees/'
RAW = 'https://raw.githubusercontent.com/openai/math/'
SHA = re.compile('[0-9a-f]{40}')

def download(url):
    with urllib.request.urlopen(url, timeout=45) as res:
        data = res.read(5000001)
    if len(data) > 5000000:
        raise ValueError('Oversized catalogue response')
    return data.decode('utf8')

def tree(ref):
    if ref != 'main' and not SHA.fullmatch(ref):
        raise ValueError('Expected a commit or tree hash')
    data = json.loads(download(REPO + ref))
    if data['truncated'] or not SHA.fullmatch(data['sha']):
        raise ValueError('Incomplete tree')
    return data['sha'], {v['path']: v['sha'] for v in data['tree']}

def title(text):
    text = html.unescape(re.sub('<[^>]+>', '', text))
    for command, value in [(r'\log', ' log'), (r'\mathsf', ''), (r'\mathcal', ''), (r'\alpha', 'α')]:
        text = text.replace(command, value)
    return ' '.join(re.sub(r'[$`{}]', '', text).strip('. ').split())

def parse(contents, docs, preprints):
    count = re.search(r'(\d+) manuscripts covering (\d+) result families', contents)
    rows = {}
    for block in re.split(r'\*\*(?=\d{3,}\. )', contents)[1:]:
        head, _ = block.split('**', 1)
        code, name = head.split('. ', 1)
        paths = re.findall(r'&emsp;\[.*?\]\(preprints/([A-Za-z0-9._()-]+)/[^)]+\)', block)
        if not paths or code in rows or any(x not in preprints for x in paths):
            raise ValueError('Unrecognized family or missing preprint ' + code)
        doc = docs.get(code + '.md', '')
        signature = hashlib.sha256((block.strip() + doc + ''.join(preprints[p] for p in paths)).encode()).hexdigest()[:24]
        rows[code] = {'title':title(name), 'papers':paths, 'scope':bool(doc), 'digest':signature}
    if not count or len(rows) != int(count[2]) or sum(len(r['papers']) for r in rows.values()) != int(count[1]):
        raise ValueError('Catalogue counts changed or incomplete. Preserve the last reviewed snapshot.')
    return rows

def snapshot(ref):
    rev, root = tree(ref)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        lean = pool.submit(tree, root['lean'])
        papers = pool.submit(tree, root['preprints'])
        raw = {name:pool.submit(download, RAW + rev + '/' + name)
               for name in ['README.md','history.md','CONTENTS.md','lean/formalization.yaml']}
        _, lib = lean.result()
        _, docs = tree(lib['docs'])
        _, preprints = papers.result()
        data = {key:job.result() for key,job in raw.items()}
    for name, marker in [('README.md','[history]'), ('history.md','## '), ('lean/formalization.yaml','sources:')]:
        if marker not in data[name]:
            raise ValueError('Review upstream format for ' + name)
    families = parse(data['CONTENTS.md'], docs, preprints)
    files = {name:root[name] for name in ['README.md','history.md','CONTENTS.md','preprints','lean']}
    files.update({'lean/'+name:lib[name] for name in ['formalization.yaml','docs','ComparatorChallenges']})
    checked = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    return {'commit':rev, 'checkedAt':checked, 'files':files, 'families':families}

def compare(old, new):
    a, b = old.get('families', {}), new['families']
    print('OpenAI Math', new['commit'], len(b), 'families,', sum(len(v['papers']) for v in b.values()),
          'manuscripts,', sum(v['scope'] for v in b.values()), 'families with a Lean scope document')
    changed = [key for key,sha in new['files'].items() if old.get('files',{}).get(key) != sha]
    print('Changed paths:', ', '.join(changed) or 'none')
    if not a:
        print('Initial snapshot. Review the full catalogue and history.')
        return
    for code in sorted(set(a) | set(b)):
        if a.get(code) == b.get(code):
            continue
        status = 'Added' if code not in a else 'Removed' if code not in b else 'Revised'
        print(status, code, (b.get(code) or a[code])['title'])
    if old.get('commit') and old['commit'] != new['commit']:
        print('Review changes at https://github.com/openai/math/compare/' + old['commit'] + '...' + new['commit'])

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('edition', type=Path)
    ap.add_argument('--record',metavar='REVIEWED_COMMIT',help='Record the reviewed commit in the local edition')
    args = ap.parse_args()
    data = json.loads(args.edition.read_text())
    latest = snapshot('main')
    compare(data['tracker'].get('openaiMath',{}), latest)
    if args.record:
        if latest['commit'] != args.record:
            raise SystemExit('Upstream changed. Review again before recording.')
        data['tracker']['openaiMath'] = latest
        args.edition.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

if __name__ == '__main__':
    main()
