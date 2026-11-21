#!/usr/bin/env bash
# Run several test files AT THE SAME TIME. Each one gets its own MOCK_PORT (BASE + 300*i, the same
# 300-port step as regress_par.sh) and keeps its own schema (every test's PORTS.schema("jNNN") name).
# Prints one line per test plus the total wall time. Output: $OUT/<test>.out (default work/tools/.run_par).
#   bash work/tools/tests/run_par.sh t279_coboss t356_coboss_fix t356c_coboss_logic ...
#   preset: bash work/tools/tests/run_par.sh @coboss
#   env: BASE (default 40000), JOBS (default nproc-1), OUT
# Why: running the 9 coboss tests one after another took 15+ minutes, while each test is mostly
# waiting on the network and on timers, not using the CPU.
set -u
cd "$(dirname "$0")/../../.." || exit 1
[ "${1:-}" = "@coboss" ] && set -- t279_coboss t294_coboss_keys t295_coboss_three t318_coboss_rules \
  t324_coboss_gate t347_coboss_host t356_coboss_fix t356c_coboss_logic t181_rule_vars
[ $# -eq 0 ] && { echo "usage: run_par.sh <test...> | @coboss"; exit 2; }
BASE=${BASE:-40000}; JOBS=${JOBS:-$(( $(nproc) - 1 ))}; OUT=${OUT:-$PWD/work/tools/.run_par}  # in-repo: the DeepSeek sandbox cannot see the host /tmp
mkdir -p "$OUT"; export PGDATABASE=${PGDATABASE:-ninja_test}
t0=$(date +%s); i=0; pids=(); names=()
for t in "$@"; do
  t=${t%.js}; f=work/tools/tests/$t.js
  [ -f "$f" ] || { echo "MISSING $f"; continue; }
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do sleep 0.5; done
  # Own schema per run too (tests read T<num>_SCHEMA): a job running the same test elsewhere keeps its data.
  v=$(echo "${t%%_*}" | tr a-z A-Z)_SCHEMA; sch="p${BASE}_${t%%_*}"
  ( s=$(date +%s); export "$v=$sch"; MOCK_PORT=$((BASE + 300 * i)) timeout "${TEST_TIMEOUT:-900}" node "$f" > "$OUT/$t.out" 2>&1
    rc=$?; echo "$rc $(( $(date +%s) - s ))" > "$OUT/$t.rc" ) &
  pids+=($!); names+=("$t"); i=$((i + 1))
done
wait
bad=0
for t in "${names[@]}"; do
  read -r rc sec < "$OUT/$t.rc"
  sum=$(grep -E "TỔNG|pass /|PASS$|tất cả PASS" "$OUT/$t.out" | tail -1 | cut -c1-70)
  [ "$rc" = 0 ] && st=OK || { st=FAIL; bad=$((bad + 1)); }
  printf '%-4s %-22s %4ss  %s\n' "$st" "$t" "$sec" "$sum"
done
echo "== ${#names[@]} test, $bad FAIL, wall $(( $(date +%s) - t0 ))s (log: $OUT)"
[ "$bad" -eq 0 ]
