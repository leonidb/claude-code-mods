#!/usr/bin/env bash
# The evidence benchmark: whether Claude shows the cards when it should,
# leaves them out when it shouldn't, and finds the answer /evidence names.
#
#   scripts/benchmark.sh                 run it and print the two numbers
#   scripts/benchmark.sh --model <id>    run it with another model
#   scripts/benchmark.sh --parse <file>  print the numbers of a saved result
#
# Each case under evals/evidence/ runs three times in a fresh copy of a
# small synthetic project, with only the evidence mod loaded. A case passes
# when two of its runs pass every check. Output: "appear 5/5 · stay out 4/5 ·
# /evidence 2/2".
#
# Not part of scripts/check.sh: it calls the model (about $5 a run, capped
# below) and its numbers vary. Totals print only when every run finished
# without an error. Needs Claude Code and Node.
set -uo pipefail

MODEL=claude-opus-5-5
RUNS=3
MAX_COST_USD=10
MOD=mods/evidence
EVALS=evals/evidence

usage='usage: scripts/benchmark.sh [--model <id> | --parse <result.json>]'
parse=''
case "${1:-}" in
  --parse)
    [[ -n "${2:-}" ]] || { echo "$usage" >&2; exit 2; }
    # Resolve against the caller's directory before moving to the repo.
    parse="$(cd "$(dirname "$2")" 2>/dev/null && pwd)/$(basename "$2")"
    ;;
  --model)
    [[ -n "${2:-}" ]] || { echo "$usage" >&2; exit 2; }
    MODEL="$2"
    ;;
  '') ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac

cd "$(dirname "$0")/.."

# Prints a result file's totals, or why it has none (and fails).
totals() {
  node - "$1" "$EVALS" "$RUNS" <<'JS'
const fs = require('node:fs')
const path = require('node:path')
const [file, evalsDir, runsText] = process.argv.slice(2)
const runs = Number(runsText)

function noTotals(problems) {
  console.log('No totals:')
  for (const problem of problems) console.log(`  ${problem}`)
  process.exit(1)
}

let result
try {
  result = JSON.parse(fs.readFileSync(file, 'utf8'))
} catch (error) {
  noTotals([`${file} isn't a readable result (${error.message})`])
}
if (typeof result !== 'object' || result === null || !Array.isArray(result.cases)) {
  noTotals([`${file} isn't a benchmark result: it has no list of cases`])
}

// Case tags, as the totals name them.
const LABELS = { appear: 'appear', 'stay-out': 'stay out', command: '/evidence' }

const problems = []
if (result.partial) {
  problems.push(`the run stopped early (${result.partialReason ?? 'no reason given'})`)
}

const expected = new Map()
for (const name of fs.readdirSync(evalsDir).sort()) {
  const caseFile = path.join(evalsDir, name, 'case.yaml')
  if (!fs.existsSync(caseFile)) continue
  const tags = /^tags:\s*\[(.*)\]/m.exec(fs.readFileSync(caseFile, 'utf8'))
  const kind = (tags?.[1] ?? '').split(',').map(t => t.trim()).find(t => t in LABELS)
  if (kind === undefined) problems.push(`${name}: its case.yaml has none of the tags ${Object.keys(LABELS).join(', ')}`)
  else expected.set(name, kind)
}

// Exactly one result per case folder, and no strays.
const ran = new Map()
for (const c of result.cases) {
  const name = path.basename(String(c?.dir ?? c?.name ?? '?'))
  if (!expected.has(name)) problems.push(`${name}: a result with no case folder`)
  else if (ran.has(name)) problems.push(`${name}: more than one result`)
  else ran.set(name, c)
}

// A run passes at a score of 1 (every grader); a case at two runs of three.
const side = { appear: [], 'stay-out': [], command: [] }
for (const [name, kind] of expected) {
  const c = ran.get(name)
  const done = Array.isArray(c?.arms?.with) ? c.arms.with : []
  const errors = done.map(run => run?.error).filter(Boolean)
  if (c === undefined) problems.push(`${name}: no result`)
  else if (errors.length > 0) problems.push(`${name}: ${errors.join('; ')}`)
  else if (done.length !== runs) problems.push(`${name}: ${done.length} runs, not ${runs}`)
  else if (!done.every(run => typeof run?.score === 'number' && run.score >= 0 && run.score <= 1)) problems.push(`${name}: a run without a score`)
  else side[kind].push({ name, passed: done.filter(run => run.score === 1).length })
}

if (problems.length > 0) noTotals(problems)

const passes = c => c.passed * 3 >= runs * 2
const count = cases => `${cases.filter(passes).length}/${cases.length}`
console.log(Object.entries(side).map(([kind, cases]) => `${LABELS[kind]} ${count(cases)}`).join(' · '))
for (const [kind, cases] of Object.entries(side)) {
  for (const c of cases.filter(c => !passes(c))) {
    console.log(`  missed: ${c.name} (${LABELS[kind]}), passed ${c.passed} of ${runs} runs`)
  }
}
const cost = typeof result.costUsd === 'number' ? `$${result.costUsd.toFixed(2)}` : 'cost unknown'
console.log(`  ${cost}, ${result.durationSeconds ?? '?'} s, Claude Code ${result.claudeVersion ?? '?'}`)
JS
}

if [[ -n "$parse" ]]; then
  totals "$parse"
  exit
fi

# A folder of its own for each run, so a failed run can't show an older result.
mkdir -p "$EVALS/results"
out="$(mktemp -d "$EVALS/results/$(date +%Y-%m-%dT%H-%M-%S)-XXXX")" || exit 1

# The eval reads cases only from inside the plugin, so it runs on a copy of
# the mod with the cases in its evals/. What a resumed case leaves beside its
# history holds this machine's session context; it goes with the copy.
copy="$(mktemp -d)" || exit 1
trap 'rm -rf "$copy"' EXIT
cp -R "$MOD" "$copy/evidence" && cp -R "$EVALS" "$copy/evidence/evals" || exit 1
rm -rf "$copy/evidence/evals/results"

echo "Running the evidence benchmark with $MODEL; this takes a few minutes."
claude plugin eval "$copy/evidence" \
  --runs "$RUNS" -j 4 \
  --model "$MODEL" \
  --ablation none \
  --threshold 0.66 \
  --max-cost-usd "$MAX_COST_USD" \
  --scaffold --trust-plugin --no-publish \
  --disallow-tools Agent \
  --allow-tools Bash Edit Write \
  --output-dir "$out" \
  --json "$out/result.json" \
  2>"$out/stderr.log"
status=$?

if [[ ! -f "$out/result.json" ]]; then
  echo "No totals: the run wrote no result (exit $status). Its messages:"
  cat "$out/stderr.log"
  exit 1
fi
totals "$out/result.json" || {
  echo "  (exit $status; messages in $out/stderr.log)"
  exit 1
}
echo "  report: $out/report.html"
