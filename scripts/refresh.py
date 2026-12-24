#!/usr/bin/env python3
"""Refresh the selected benchmark scores. Python 3.10+ standard library only.

    python3 refresh.py --out ranks.json
    python3 refresh.py --zip /path/to/benchmark_data.zip --out ranks.json

Epoch AI, Capabilities & benchmarking, https://epoch.ai/benchmarks/use-this-data
CC BY 4.0. Selected, reformatted and grouped by model and benchmark below.
"""
import argparse
import csv
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo
import io
import json
from pathlib import Path
import re
from urllib.request import urlopen
from zipfile import ZipFile

DOWNLOAD = 'https://epoch.ai/data/benchmark_data.zip'
BASE = 'https://epoch.ai/benchmarks/'
# Editorial difficulty order. A formal proof and a final answer are different tasks.
BOARDS = [
    ('erdos', 'frontiermath_erdos', 'FrontierMath Erdős', 68,
     'Prove or disprove formal statements covering 65 Erdős problems open in August 2026.'),
    ('fm4', 'frontiermath_tier_4_v2', 'FrontierMath Tier 4', 41,
     'Solve research-level problems written by expert mathematicians.'),
    ('fm13', 'frontiermath_tiers_1_3_v2', 'FrontierMath Tiers 1–3', 285,
     'Solve problems ranging from advanced undergraduate to early research mathematics.'),
    ('proofbench', 'proofbench_external', 'ProofBench', 100,
     'Write Lean proofs of advanced undergraduate and graduate theorems.'),
    ('otis', 'otis_mock_aime_2024_2025', 'OTIS Mock AIME', 45,
     'Find integer answers to three unofficial contest exams from 2024 and 2025.'),
    ('math5', 'math_level_5', 'MATH Level 5', 1324,
     'Solve the hardest subset of the public MATH competition test set.'),
]
# For each distinct version, use the highest effort available in that board's
# extract, not the run with the best result. Missing suffix means default.
EFFORTS = ['unknown', 'none', 'minimal', 'low', 'medium', 'default', 'high',
           '16K', '27K', '32K', '59K', '64K', 'xhigh', 'max', 'promax']


def label(key):
    """Normalize version strings for display. Retain raw IDs in the export."""
    if re.fullmatch(r'gpt-4o-2024-\d\d-\d\d', key):
        return 'GPT-4o (' + key[-10:] + ')'
    if re.fullmatch(r'claude-3-5-sonnet-\d{8}', key):
        return 'Claude 3.5 Sonnet (' + datetime.strptime(key[-8:], '%Y%m%d').date().isoformat() + ')'
    if key == 'gdm-ai-co-mathematician':
        return 'Google DeepMind AI co-mathematician'
    if key.startswith(('gpt-', 'claude-', 'o1-', 'o3-', 'o4-', 'qwen3-')):
        key = re.sub(r'-(?:20\d\d-?\d\d-?\d\d|0125)$', '', key)
    key = re.sub(r'^(claude-\w+-|mistral-(?:large-)?)(\d+)-(\d+)$', r'\1\2.\3', key)
    key = key.replace('mistral-5-0-', 'mistral-5.0-')
    key = key.replace('grok-4.20-0309-reasoning', 'grok-4.20-reasoning')
    words = key.split('-')
    case = {'gpt':'GPT', 'glm':'GLM', 'deepseek':'DeepSeek', 'it':'IT',
            'hy4':'HY4', 'fp8':'FP8', 'gguf':'GGUF', 'qat':'QAT',
            'ct':'CT', 'w4a16':'W4A16', 'o1':'o1', 'o3':'o3', 'o4':'o4',
            'mini':'mini', 'nano':'nano', '4o':'4o'}
    words = [case.get(w, w.upper() if re.fullmatch(r'[aA]?\d+[bB]',w)
                      else w[0].upper()+w[1:]) for w in words if w]
    return re.sub(r'^(GPT|GLM|DeepSeek) ', r'\1-', ' '.join(words))


def score(value):
    n = float(value)
    if not 0 <= n <= 1:
        raise ValueError('Expected fractional mean and standard error')
    return round(100 * n, 5)


def read_board(archive, board):
    bid, slug, name, total, desc = board
    chosen = {}
    with archive.open(slug+'.csv') as data:
        for row in csv.DictReader(io.TextIOWrapper(data, encoding='utf-8-sig')):
            proof = bid == 'proofbench'
            if bid in ('proofbench', 'otis', 'math5') and (
                    not row['Organization'].strip() or not row['Release date'] or
                    (not proof and not row['Started at'])):
                continue
            version = row['Model version'].strip()
            base, _, suffix = version.rpartition('_')
            if not base or suffix not in EFFORTS:
                base, suffix = version, 'default'
            if proof:
                effort = row['Reasoning effort'].strip()
                if effort in EFFORTS:
                    suffix = effort
                elif suffix == 'default':
                    suffix = 'unknown'
            se = row['Accuracy Standard Error' if proof else 'stderr']
            provider = row['Organization'].replace(',', ', ')
            value = dict(model=label(base), version=version, provider=provider,
                         date=date.fromisoformat(row['Release date']).isoformat(),
                         evaluated=None if proof else date.fromisoformat(row['Started at'][:10]).isoformat(),
                         score=score(row['Accuracy' if proof else 'mean_score']),
                         stderr=score(se) if se or not proof else None,
                         effort=suffix)
            if not value['model'] or not provider:
                raise ValueError('Expected a model and provider')
            previous = chosen.get(base)
            if not previous or (EFFORTS.index(suffix), value['evaluated']) > (
                    EFFORTS.index(previous['effort']), previous['evaluated']):
                chosen[base] = value
    if not chosen:
        raise ValueError('No scores found for '+name)
    if bid == 'erdos':
        method = ('One attempt per statement with limits of $300 and 72 hours. '
                  'Lean Comparator checks each submitted proof or disproof. '
                  'Later models may have seen solutions published after August 2026.')
    elif proof:
        slug = 'proofbench'
        method = ('Vals AI archived this benchmark in December 2026. The 100 private tasks allow '
                  'up to 40 turns with Mathlib search and code execution. Lean 4 checks proofs '
                  'for full credit. Epoch omits evaluation dates and some standard errors.')
    elif bid == 'otis':
        method = ('These are public practice problems from OTIS. Scoring checks the final integer '
                  'answer from 0 to 999. The official AIME is a separate competition.')
    elif bid == 'math5':
        method = ('These public questions come from competitions such as AMC and AIME. '
                  'Epoch scores final answer equivalence. Prior exposure to problems is possible.')
    else:
        method = ('Epoch AI scores final answers on the private v2 set. Models can run Python. '
                  'The tests check answer accuracy and do not require a formal proof. '
                  'OpenAI funded the original benchmark and has exclusive access to a subset.')
    return dict(id=bid, name=name, url=BASE+slug.replace('_','-'), description=desc,
                method=method, size=total, rows=sorted(chosen.values(),
                key=lambda x: (-x['score'], x['date'], x['model'])))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--zip', type=Path, help='Use an existing Epoch archive')
    parser.add_argument('--out', type=Path, default=Path('ranks.json'))
    args = parser.parse_args()
    source = args.zip
    if not source:
        with urlopen(DOWNLOAD, timeout=60) as response:
            source = io.BytesIO(response.read())
    with ZipFile(source) as z:
        pacific = ZoneInfo('America/Los_Angeles')
        snapshots = [datetime(*z.getinfo(b[1]+'.csv').date_time, tzinfo=timezone.utc)
                     .astimezone(pacific).date() for b in BOARDS]
        result = dict(asOf=max(snapshots).isoformat(),
                      source='Epoch AI, Capabilities & benchmarking',
                      url=BASE+'use-this-data', license='https://creativecommons.org/licenses/by/4.0/',
                      benchmarks=[read_board(z, b) for b in BOARDS])
    # Only swap in a fully parsed snapshot.
    out = args.out
    temp = out.with_suffix('.json.tmp')
    temp.write_text(json.dumps(result, ensure_ascii=False, indent=2)+chr(10), encoding='utf-8')
    temp.replace(out)
    print('Data as of', result['asOf'])
    for b in result['benchmarks']:
        lead = b['rows'][0]['score']
        leaders = [r['model'] for r in b['rows'] if r['score'] == lead]
        print(b['name'], len(b['rows']), 'models. Top:', ', '.join(leaders), f'{lead:.1f}%')


if __name__ == '__main__':
    main()
