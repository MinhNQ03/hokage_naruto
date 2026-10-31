#!/usr/bin/env bash
# Mechanical pre-review of a DeepSeek task branch: work/tools/dsh/review.sh task/T<n>-...
# Prints commits, files touched, rule violations; Claude reads only the flagged parts.
set -u
b=$1
cd "$(dirname "$0")/../../.." || exit 1
base=$(git merge-base master "$b") || exit 1
t=$(printf '%s' "$b" | sed -nE 's#^task/(T[0-9]+[a-z0-9]*)-.*#\1#p')
echo "== commits"; git log --oneline "$base..$b"
echo "== files"; git diff --stat "$base..$b" | tail -25
echo "== violations"
files=$(git diff --name-only --diff-filter=AM "$base..$b")
printf '%s\n' "$files" | grep -E '^(work/ipa/|bản_test\.ipa|work/client/frameworks/|work/decoded/|work/venv/)' | sed 's/^/FORBIDDEN PATH: /'
printf '%s\n' "$files" | grep -E '(^|/)(flow[0-9]|scn_)|\.out$|server\.log$' | sed 's/^/OUTPUT FILE COMMITTED: /'
git diff "$base..$b" | grep -nE '^\+.*180\.93\.102\.45' | sed 's/^/PROD IP: /'
git diff "$base..$b" -- 'work/server' | grep -nE '^\+.*(pkill|killall)' | sed 's/^/KILL: /'
big=$(git diff --numstat "$base..$b" | awk '$1>400{print $3" (+"$1")"}'); [ -n "$big" ] && echo "LARGE DIFF: $big"
echo "== report"
if [ -n "$t" ] && git cat-file -e "$b:work/tools/reports/$t.md" 2>/dev/null; then
  git show "$b:work/tools/reports/$t.md" | grep -E '^## ' | tr '\n' ' '; echo
else echo "MISSING work/tools/reports/$t.md"; fi
echo "== handler syntax"
for f in $(printf '%s\n' "$files" | grep -E '^work/(server|tools)/.*\.js$'); do
  git show "$b:$f" > /tmp/review_chk.js 2>/dev/null && { node --check /tmp/review_chk.js 2>&1 | head -3 | sed "s#^#$f: #"; }
done
echo "== done"
