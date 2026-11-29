#!/bin/sh
# task.sh: one task of the plan macos/plans/2026-11-09_improvements-1-7.md.
#
#   sh macos/plans/2026-11-09_improvements-1-7/task.sh <1-7>
#       Applies the patch of the task, builds the app and runs all the checks.
#   sh macos/plans/2026-11-09_improvements-1-7/task.sh <1-7> commit
#       Commits the task. It works only after the checks passed.
#
# The last line of the output is the result:
#   TASK <n> PASS
#   TASK <n> COMMITTED <hash>
#   TASK <n> FAIL: <reason>
#
# The script does not push. It does not delete a file. It changes only the
# files of the patch. Its logs go to macos/.build/plan-logs/, which git ignores.

N=$1
MODE=${2:-check}
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
PLAN=macos/plans/2026-11-09_improvements-1-7
LOGS=macos/.build/plan-logs
APP=macos/dist/Loomings.app/Contents/MacOS/Loomings

M1="macos: the References table shows the focus ring"
M2="macos fonts: JetBrains Mono Bold, Italic and Bold Italic, Source Serif 4 Bold Italic"
M3="macos windows: 560 pt minimum for a half-screen tile, the title hides below 640 pt, each Split pane keeps 200 pt"
M4="macos: the library filter waits 60 ms, --preview-apply measures the main-thread part of a preview update"
M5="macos sidebar: New File, Rename and Move to Trash in the row menu"
M6="macos: Insert Citation in the text's context menu, with a filter popover at the caret"
M7="macos: File > Open Quickly"

# PATCH: the patch file. OK: the "ok" lines of the self-test. TESTS: the tests
# of `swift test`. PREVIOUS: the subject of the commit that must be the last one.
case "$N" in
1) PATCH=01-focus-ring.patch;       OK=569; TESTS=308; PREVIOUS="";    MESSAGE=$M1 ;;
2) PATCH=02-fonts.patch;            OK=580; TESTS=308; PREVIOUS=$M1;   MESSAGE=$M2 ;;
3) PATCH=03-tiling.patch;           OK=593; TESTS=308; PREVIOUS=$M2;   MESSAGE=$M3 ;;
4) PATCH=04-filter-and-bench.patch; OK=598; TESTS=308; PREVIOUS=$M3;   MESSAGE=$M4 ;;
5) PATCH=05-sidebar-files.patch;    OK=609; TESTS=311; PREVIOUS=$M4;   MESSAGE=$M5 ;;
6) PATCH=06-citation-picker.patch;  OK=627; TESTS=311; PREVIOUS=$M5;   MESSAGE=$M6 ;;
7) PATCH=07-open-quickly.patch;     OK=640; TESTS=319; PREVIOUS=$M6;   MESSAGE=$M7 ;;
*) echo "usage: sh $PLAN/task.sh <1-7> [commit]"; exit 2 ;;
esac

fail() {
    echo "TASK $N FAIL: $1"
    exit 1
}

cd "$ROOT" || fail "no folder $ROOT"
[ -f "$PLAN/$PATCH" ] || fail "no file $PLAN/$PATCH"
[ -d macos/.build ] || fail "no folder macos/.build: build the app one time first (./macos/scripts/build-app.sh)"
mkdir -p "$LOGS" || fail "cannot make $LOGS"

# The changed and the new files of the working tree, without macos/plans.
changed() {
    git status --porcelain --untracked-files=all | cut -c4- | grep -v '^macos/plans/' | sort
}

# The files of the patch.
patch_files() {
    git apply --numstat "$PLAN/$PATCH" | cut -f3 | sort
}

# One hash for the content of the working tree, without macos/plans. It uses
# its own index file, so the index of the repository does not change.
tree() {
    (
        GIT_INDEX_FILE="$ROOT/$LOGS/index"
        export GIT_INDEX_FILE
        git read-tree HEAD && git add -A -- . ":(exclude)macos/plans" && git write-tree
    )
}

EXPECTED=$(patch_files)
[ -n "$EXPECTED" ] || fail "cannot read the files of $PATCH"
ACTUAL=$(changed)
LAST=$(git log -1 --format=%s)

if [ "$MODE" = "commit" ]; then
    if [ -z "$ACTUAL" ] && [ "$LAST" = "$MESSAGE" ]; then
        echo "TASK $N COMMITTED $(git rev-parse --short HEAD) (it was committed before)"
        exit 0
    fi
    [ -f "$LOGS/task-$N.pass" ] || fail "the checks of this task did not pass: run 'sh $PLAN/task.sh $N' first"
    [ "$(tree)" = "$(cat "$LOGS/task-$N.pass")" ] || fail "the files changed after the checks: run 'sh $PLAN/task.sh $N' again"
    [ "$ACTUAL" = "$EXPECTED" ] || fail "the changed files are not the files of $PATCH"
    git diff --cached --quiet || fail "the index has staged changes: the script did not make them"
    [ "$(git config user.name)" = "Tiago Jacinto" ] || fail "git user.name is not 'Tiago Jacinto'"
    [ "$(git config user.email)" = "tiagojct@icloud.com" ] || fail "git user.email is not 'tiagojct@icloud.com'"
    # The paths have no spaces.
    # shellcheck disable=SC2086
    git add -- $EXPECTED || fail "git add failed"
    git commit -q -m "$MESSAGE" || fail "git commit failed"
    if git log -1 --format=%B | grep -q -i -E "claude|co-authored|session"; then
        fail "the commit message has a line that it must not have"
    fi
    [ -z "$(changed)" ] || fail "files stay changed after the commit"
    echo "TASK $N COMMITTED $(git rev-parse --short HEAD)"
    exit 0
fi

[ "$MODE" = "check" ] || fail "the second argument can only be 'commit'"

if [ -z "$ACTUAL" ] && [ "$LAST" = "$MESSAGE" ]; then
    echo "TASK $N COMMITTED $(git rev-parse --short HEAD) (it was committed before: go to the next task)"
    exit 0
fi

(cd "$PLAN" && shasum -a 256 -c SHA256SUMS > /dev/null 2>&1) || fail "a file of $PLAN is not the file of the plan (SHA256SUMS)"
git diff --cached --quiet || fail "the index has staged changes"
if [ -n "$PREVIOUS" ] && [ "$LAST" != "$PREVIOUS" ]; then
    fail "the last commit is not the commit of task $((N - 1)). Last commit: $LAST"
fi

if [ -z "$ACTUAL" ]; then
    if ! git apply --check "$PLAN/$PATCH" 2> "$LOGS/task-$N-apply.txt"; then
        cat "$LOGS/task-$N-apply.txt"
        fail "$PATCH does not apply to this tree (is the task committed already?)"
    fi
    git apply "$PLAN/$PATCH" || fail "git apply failed"
    echo "applied $PATCH"
elif [ "$ACTUAL" = "$EXPECTED" ] && git apply -R --check "$PLAN/$PATCH" 2> /dev/null; then
    echo "$PATCH is applied already: the checks run again"
else
    echo "$ACTUAL"
    fail "the working tree has changes that are not $PATCH (the list is above)"
fi

echo "build (1 to 4 minutes)"
./macos/scripts/build-app.sh > "$LOGS/task-$N-build.txt" 2>&1 \
    || fail "the build failed: read $LOGS/task-$N-build.txt"

echo "self-test (about 3 minutes; the Mac must be unlocked, with the display on)"
caffeinate -di "$APP" --self-test > "$LOGS/task-$N-selftest.txt" 2>&1
CODE=$?
COUNT=$(grep -c '^ok' "$LOGS/task-$N-selftest.txt")
if [ "$CODE" -ne 0 ] || grep -q '^FAIL' "$LOGS/task-$N-selftest.txt" || ! grep -q 'SELFTEST PASS' "$LOGS/task-$N-selftest.txt"; then
    grep '^FAIL' "$LOGS/task-$N-selftest.txt" | head -30
    fail "the self-test failed (exit $CODE, $COUNT ok): read $LOGS/task-$N-selftest.txt"
fi
[ "$COUNT" = "$OK" ] || fail "the self-test has $COUNT ok lines and the plan expects $OK"
echo "self-test: SELFTEST PASS, $COUNT ok"

echo "swift test (about 1 minute)"
swift test --package-path macos > "$LOGS/task-$N-swifttest.txt" 2>&1 \
    || fail "swift test failed: read $LOGS/task-$N-swifttest.txt"
grep -q "Test run with $TESTS tests passed" "$LOGS/task-$N-swifttest.txt" \
    || fail "swift test did not pass $TESTS tests: read $LOGS/task-$N-swifttest.txt"
echo "swift test: $TESTS tests passed"

if [ "$N" = "4" ]; then
    echo "preview apply measurement (about 1 minute)"
    "$APP" --preview-apply > "$LOGS/task-$N-bench.txt" 2>&1 \
        || fail "--preview-apply failed: read $LOGS/task-$N-bench.txt"
    ROWS=$(grep -c -E '^(10 KB|100 KB|1 MB) ' "$LOGS/task-$N-bench.txt")
    [ "$ROWS" = "6" ] || fail "--preview-apply printed $ROWS rows and the plan expects 6"
    if grep -q "not a one-block edit" "$LOGS/task-$N-bench.txt"; then
        fail "--preview-apply did not measure a one-block edit"
    fi
    cat "$LOGS/task-$N-bench.txt"
fi

tree > "$LOGS/task-$N.pass" || fail "cannot write $LOGS/task-$N.pass"
echo "TASK $N PASS"
