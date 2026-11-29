# Loomings Mac app, improvements 1 to 7: implementation plan

> For agentic workers: use superpowers:executing-plans to do this plan task by task. The steps use checkbox (`- [ ]`) syntax. You do not write code in this plan. Each task is a patch that is already written and tested. You run one script, you compare its last line with the expected line, and you run the script again to commit.

Goal: add seven improvements to the native Mac app in `macos/`, one commit for each, with all tests green after each commit.

Architecture: the folder `macos/plans/2026-11-09_improvements-1-7/` holds seven patch files and the script `task.sh`. The patches were made in order on commit `746b80a`, and each one was built and tested. `task.sh <n>` applies patch n, builds the app, runs the self-test and the Swift tests, and compares the counts with the measured values. `task.sh <n> commit` makes the commit.

Tech stack: Swift 6.1 (Swift 5 language mode), SwiftPM, AppKit, macOS 15, Apple Silicon. Node 22 is installed, but this plan does not use it.

Spec: the list below. It is the answer to "Give me 10 possible improvements for the app", items 1 to 7.

| Improvement | Text of the spec | Task |
|---|---|---|
| 1 | Half-screen tiling | 3 |
| 2 | Real JetBrains Mono Bold and Italic files; Source Serif 4 Bold Italic | 2 |
| 3 | Quick Open | 7 |
| 4 | File commands in the sidebar context menu: New File, Rename, Move to Trash | 5 |
| 5 | Insert Citation in the text context menu, with the library filter in a popover at the caret | 6 |
| 6 | Focus ring on the References table | 1 |
| 7 | Preview speed on large documents: measure the main-thread apply step, then decide; add the 60 ms debounce to the library filter | 4 |

The task order is not the improvement order. Small and safe changes come first. Tasks 5, 6 and 7 come last because 7 uses a file that 6 adds, and all patches change `SelfTest.swift`, `CHANGELOG.md` and `CLAUDE.md` in sequence. Do the tasks in the order 1, 2, 3, 4, 5, 6, 7.

## Global constraints

- Repository root: `/Users/tiagojct/quarterdeck/apps/loomings`. Start each command with `cd /Users/tiagojct/quarterdeck/apps/loomings`.
- Start point: branch `main`, commit `746b80a2973bcc4585cfdac4c3cc87d9eaeefa6f`.
- Git identity: Tiago Jacinto <tiagojct@icloud.com>. `task.sh` checks it.
- A commit message has one line. It has no Claude author line, no co-author line and no session line. `task.sh` writes the message. Do not write your own.
- Do not push. Do not install the app in /Applications. The user does these.
- Do not change `package.json`, the web version numbers or a file in `src/`. This work is for the Mac app only.
- Do not delete a file. Do not run `git checkout`, `git restore`, `git reset`, `git stash` or `git clean`.
- Do not commit `macos/plans/`. `task.sh` adds only the files of the patch.
- The approval of this plan is the approval to change more than 10 files. The seven patches change 22 files in total.
- The self-test opens real windows. The Mac must be awake and unlocked, with the display on. Do not use the keyboard or the mouse in a Loomings window while it runs.
- Do not run two tasks at the same time. A build replaces `macos/dist/`, which the self-test uses.

## Rules for the executor

1. Run only the commands of this plan, as they are written.
2. The last line of the output of `task.sh` is the result. It starts with `TASK <n> PASS`, `TASK <n> COMMITTED` or `TASK <n> FAIL:`.
3. `PASS`: do the next step. `COMMITTED`: do the next task.
4. `FAIL`: stop. Do not try to repair the cause. Do not edit a source file, a patch or `task.sh`. Do not use `git apply --3way` or `--reject`. Report the complete output of the command and the name of the log file that the line gives. There is one exception, in rule 5.
5. Exception: if the line is `TASK <n> FAIL: the self-test failed ...`, make sure that the display is on and the Mac is unlocked, then run the same command one more time. If it fails again, stop and report.
6. One run of `task.sh <n>` took 3 to 5 minutes on this Mac. Give the command a time limit of 10 minutes, or run it in the background and wait for it to end. If the tool stops the command before the result line, run the same command again. The script sees that the patch is applied and runs the checks again.
7. Build warnings are normal: the build at the start point has 9. The script uses only the exit code of the build.

## Review focus

The self-test and the Swift tests do not cover these conditions. A person checks them after Task 7, in the built app (`open macos/dist/Loomings.app`). They are not steps for the executor.

1. Tile a window to the left half of a real 1280 pt wide display (Fn-Control-Left). Expected: the window fills the half, no toolbar button goes into the overflow chevron, and in Split each pane stays usable.
2. Open Quickly when the sidebar folder is the home folder. Expected: no macOS prompt for access to Documents or Desktop; only the files directly in the home folder are in the list.
3. Open Quickly when the sidebar folder has more than 2000 Markdown files. Expected: the panel shows at once with the recent documents and stays responsive.
4. Rename a sidebar file that is not open, with a change of case only (`notes.md` to `Notes.md`). Expected: the file gets the new name, and there is no "already in this folder" message.
5. Move to Trash for a file on a volume with no Trash (a network share). Expected: a sheet with the failure, and the file stays.
6. Insert Citation with the caret at the end of the text, and while an input method composes (Japanese or Pinyin). Expected: the popover points at the caret, and the composition is not broken.
7. Editor font Monaco (View > Editor Font > Other…), which has no bold and no italic. Expected: strong text still has the drawn stroke and emphasis the slant.
8. The focus ring of the References table in a light palette and a dark palette. Expected: the ring shows when Tab moves the keys to the table.

## Task 0: Preflight

Files: none change.

- [ ] Step 1: check the branch and the start point.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && git branch --show-current && git diff --stat 746b80a2973bcc4585cfdac4c3cc87d9eaeefa6f HEAD -- . ':(exclude)macos/plans' && git status --short
```

Expected: the first line is `main`. After it there is nothing, or the one line `?? macos/plans/`. If there is another line, stop.

- [ ] Step 2: check the files of the plan.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings/macos/plans/2026-11-09_improvements-1-7 && shasum -a 256 -c SHA256SUMS
```

Expected: 8 lines, and each one ends with `: OK`.

- [ ] Step 3: build and test the start point. This shows that the Mac is ready before a patch is applied.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && mkdir -p macos/.build/plan-logs && ./macos/scripts/build-app.sh > macos/.build/plan-logs/base-build.txt 2>&1; echo "build exit $?"
```

Expected: `build exit 0`.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && caffeinate -di macos/dist/Loomings.app/Contents/MacOS/Loomings --self-test > macos/.build/plan-logs/base-selftest.txt 2>&1; echo "exit $?"; grep -c '^ok' macos/.build/plan-logs/base-selftest.txt; grep -E '^FAIL|SELFTEST' macos/.build/plan-logs/base-selftest.txt
```

Expected: three lines: `exit 0`, `568`, `SELFTEST PASS`. The run takes about 3 minutes.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && swift test --package-path macos > macos/.build/plan-logs/base-swifttest.txt 2>&1; echo "exit $?"; grep 'Test run with' macos/.build/plan-logs/base-swifttest.txt
```

Expected: `exit 0` and a line that contains `Test run with 308 tests passed`.

If a result of Step 3 is different, stop. The cause is the Mac or the start point, not a patch. Rule 5 applies to the self-test.

## Task 1: Focus ring on the References table (improvement 6)

What the patch does: the table of the References view had no focus ring, so a keyboard user could not see that the table had the keys. The patch gives it the system ring.

Files:
- Modify: `macos/Sources/LoomingsApp/ReferencesView.swift` (`tableView.focusRingType = .default`)
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (1 new check)
- Modify: `CHANGELOG.md`

Interfaces:
- Consumes: nothing.
- Produces: nothing that a later task uses.

- [ ] Step 1: apply and check.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 1
```

Expected last line: `TASK 1 PASS`. Before it: `self-test: SELFTEST PASS, 569 ok` and `swift test: 308 tests passed`.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 1 commit
```

Expected last line: `TASK 1 COMMITTED <hash>`. Commit message: `macos: the References table shows the focus ring`.

## Task 2: Real bold and italic font files (improvement 2)

What the patch does: JetBrains Mono shipped in Regular only, so the app drew bold with a stroke and italic with a slant. Source Serif 4 had no bold italic, so strong text in a quotation fell back to bold roman. The patch adds the four font files. `ATSApplicationFontsPath` registers each file in `macos/Resources/Fonts` at launch, so no code changes. The drawn stroke and slant stay for fonts that have no such face.

Files:
- Create: `macos/Resources/Fonts/JetBrainsMono-Bold.ttf`, `JetBrainsMono-Italic.ttf`, `JetBrainsMono-BoldItalic.ttf` (JetBrains Mono, OFL, commit `19371302b95d218af43299bce79ddbddd0bc364d` of JetBrains/JetBrainsMono)
- Create: `macos/Resources/Fonts/SourceSerif4-BoldIt.ttf` (Source Serif 4, OFL, tag `4.005R` of adobe-fonts/source-serif)
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (11 new checks)
- Modify: `macos/Sources/LoomingsPreview/PreviewRenderer.swift` (a comment only)
- Modify: `CHANGELOG.md`, `CLAUDE.md`, `macos/ACCEPTANCE.md`

The patch carries the font files. Do not download them.

Interfaces:
- Consumes: nothing.
- Produces: nothing that a later task uses.

- [ ] Step 1: apply and check.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 2
```

Expected last line: `TASK 2 PASS`. Before it: `self-test: SELFTEST PASS, 580 ok` and `swift test: 308 tests passed`.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 2 commit
```

Expected last line: `TASK 2 COMMITTED <hash>`. Commit message: `macos fonts: JetBrains Mono Bold, Italic and Bold Italic, Source Serif 4 Bold Italic`.

## Task 3: Half-screen tiling (improvement 1)

What the patch does: the window minimum was 640 pt, and a half tile of a 1280 pt display is about 626 to 636 pt, so the window could not tile. The patch sets the minimum to 560 pt. Below 640 pt the window title hides, so the toolbar controls fit. In Split, the divider cannot make a pane narrower than 200 pt, and a window resize keeps that limit.

Files:
- Modify: `macos/Sources/LoomingsApp/EditorWindowController.swift`
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (`checkTiling`, 13 new checks)
- Modify: `CHANGELOG.md`, `CLAUDE.md`

Interfaces:
- Consumes: nothing.
- Produces, in `EditorWindowController`: `static let minimumWindowWidth: CGFloat = 560`, `static let titleWidth: CGFloat = 640`, `static let minimumPaneWidth: CGFloat = 200`, `splitView(_:constrainSplitPosition:ofSubviewAt:)`, `keepPaneWidths()` (called from `windowDidResize`), `applyTitleVisibility()`, and the test hooks `isTitleHiddenForTesting` and `toolbarFitsForTesting`. Task 7 puts `checkOpenQuickly` before `checkTiling` in `SelfTest.swift`.

- [ ] Step 1: apply and check.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 3
```

Expected last line: `TASK 3 PASS`. Before it: `self-test: SELFTEST PASS, 593 ok` and `swift test: 308 tests passed`.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 3 commit
```

Expected last line: `TASK 3 COMMITTED <hash>`. Commit message: `macos windows: 560 pt minimum for a half-screen tile, the title hides below 640 pt, each Split pane keeps 200 pt`.

## Task 4: Library filter delay and the preview apply measurement (improvement 7)

What the patch does: the filter of the References library ran on each key press. The patch makes it wait 60 ms after the last key. The patch also adds a measurement, `Loomings --preview-apply`, for the part of a preview update that runs on the main thread. It writes the result and the decision in `macos/ACCEPTANCE.md`.

The decision, from the measurement on this Mac: a one-block edit costs less than 8 ms on the main thread up to 1 MB, so the steady state needs no change. A cold render costs about 570 ms at 1 MB. The first update after a cold render replaces more text than necessary one time (about 2 s at 1 MB); the cause is the block cache of `PreviewRenderer`. This plan does not repair it. It is a possible later task.

Files:
- Create: `macos/Sources/LoomingsApp/PreviewApplyBench.swift` (`enum PreviewApplyBench`, `static func run() -> Int32`)
- Modify: `macos/Sources/LoomingsApp/main.swift` (the argument `--preview-apply`)
- Modify: `macos/Sources/LoomingsApp/ReferencesView.swift` (`filterDelay` 0.06, `flushFilter()`, `applyFilter()`, test hooks `typeFilterForTesting(_:)` and `filterIsPendingForTesting`)
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (5 new checks)
- Modify: `CHANGELOG.md`, `CLAUDE.md`, `macos/ACCEPTANCE.md`

Interfaces:
- Consumes: nothing.
- Produces: nothing that a later task uses.

- [ ] Step 1: apply and check. For this task the script also runs the measurement and prints its table.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 4
```

Expected last line: `TASK 4 PASS`. Before it: `self-test: SELFTEST PASS, 598 ok`, `swift test: 308 tests passed`, and a table with the title `Preview apply (main thread), milliseconds` and 6 rows (10 KB, 100 KB and 1 MB, each with `cold` and `one block`). The numbers change with the Mac. The script checks the 6 rows, not the numbers.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 4 commit
```

Expected last line: `TASK 4 COMMITTED <hash>`. Commit message: `macos: the library filter waits 60 ms, --preview-apply measures the main-thread part of a preview update`.

## Task 5: File commands in the sidebar (improvement 4)

What the patch does: the context menu of a sidebar row gets New File, Rename and Move to Trash. New File and Rename ask for a name in a sheet. A name with no extension gets `.md`. New File never replaces a file. An empty name, a name with `/` or `:`, a name that starts with a dot and a name that is already in the folder are refused with a message. Rename and Move to Trash are off for a file that is open in a window: the document has File > Rename for that. Move to Trash uses the system Trash, so the user can put the file back. The self-test replaces the trash call, so a run puts nothing in the Trash.

Files:
- Create: `macos/Sources/LoomingsDocuments/FileNames.swift`
- Create: `macos/Tests/LoomingsDocumentsTests/FileNamesTests.swift` (3 tests: `extensions`, `refused`, `unused`)
- Create: `macos/Sources/LoomingsApp/SidebarFileCommands.swift`
- Modify: `macos/Sources/LoomingsApp/SidebarView.swift` (the menu items and their test hooks)
- Modify: `macos/Sources/LoomingsApp/EditorWindowController.swift` (`createSidebarFile(named:in:)`, `renameSidebarFile(_:to:)`, `trashSidebarFile(_:)`, the sheets)
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (11 new checks)
- Modify: `CHANGELOG.md`, `CLAUDE.md`

Interfaces:
- Consumes: nothing from the earlier tasks.
- Produces, in `LoomingsDocuments`: `FileNames.fileName(for: String, defaultExtension: String = "md") -> Result<String, FileNames.Problem>` and `FileNames.unused(_ name: String, in folder: URL, fileManager: FileManager = .default) -> String`. In `LoomingsApp`: `final class SidebarFileCommands` with `proposedName(in:) -> String`, `createFile(named:in:) -> Result<URL, Failure>`, `rename(_:to:) -> Result<URL, Failure>`, `trash(_:) -> Failure?`, `isOpen(_:) -> Bool`. No later task uses them.

- [ ] Step 1: apply and check.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 5
```

Expected last line: `TASK 5 PASS`. Before it: `self-test: SELFTEST PASS, 609 ok` and `swift test: 311 tests passed`.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 5 commit
```

Expected last line: `TASK 5 COMMITTED <hash>`. Commit message: `macos sidebar: New File, Rename and Move to Trash in the row menu`.

## Task 6: Insert Citation at the caret (improvement 5)

What the patch does: the context menu of the text gets Insert Citation when the document has a library (citation keys in the frontmatter). It opens a popover at the caret with a filter field and the entries of the library. The arrow keys move the mark, Return or a click inserts the marked entry, Escape closes the popover. The filter is the rule of citation completion (`CitationCompletion.matches`), and the insertion goes through the existing `insertCitation(key:)`, so the undo and the frontmatter rules do not change.

Files:
- Create: `macos/Sources/LoomingsApp/FilterListView.swift` (`struct FilterListRow`, `final class FilterListView`: a search field above a list; the owner filters, the view shows the rows)
- Modify: `macos/Sources/LoomingsApp/EditorWindowController.swift` (`textContextItems()`, `showCitationPicker(_:)`, `closeCitationPicker()`, test hooks `textContextTitlesForTesting` and `citationPickerForTesting`)
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (`checkCitationPicker`, 18 new checks)
- Modify: `CHANGELOG.md`, `CLAUDE.md`

Interfaces:
- Consumes: nothing from the earlier tasks.
- Produces: `FilterListView` with `reload()`, `focus()`, the search field `field`, and the test hooks `rowsForTesting`, `selectedRowForTesting`, `filterForTesting(_:)`, `moveForTesting(by:)`, `pickForTesting()`, `cancelForTesting()`. `FilterListRow` has `title` and `detail`. Task 7 uses this view in the Open Quickly panel.

- [ ] Step 1: apply and check.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 6
```

Expected last line: `TASK 6 PASS`. Before it: `self-test: SELFTEST PASS, 627 ok` and `swift test: 311 tests passed`.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 6 commit
```

Expected last line: `TASK 6 COMMITTED <hash>`. Commit message: `macos: Insert Citation in the text's context menu, with a filter popover at the caret`.

## Task 7: Open Quickly (improvement 3)

What the patch does: File > Open Quickly… (Option-Command-O), after Open…, shows a small panel with a filter field. The list has the recent documents, the shelf documents and, when the sidebar is on in Settings, the files of the folder of the window's sidebar. The panel shows at once with the recent documents; the folder and the shelf are read on another queue. The filter ignores accents and case. Return opens the marked file, Escape closes the panel.

Limits, fixed in `QuickOpen`: 2000 files, 4 folder levels, 50 results. The home folder, `/` and `/Users` are read with no sub-folders, so macOS does not ask for access to Documents or Desktop.

Files:
- Create: `macos/Sources/LoomingsDocuments/QuickOpen.swift`
- Create: `macos/Tests/LoomingsDocumentsTests/QuickOpenTests.swift` (8 tests: `levels`, `limits`, `shallowFolders`, `order`, `folderDetail`, `words`, `rank`, `emptyQuery`)
- Create: `macos/Sources/LoomingsApp/QuickOpenPanel.swift`
- Modify: `macos/Sources/LoomingsApp/AppDelegate.swift` (the menu item, `openQuickly(_:)`, `showQuickOpen(folder:recents:shelf:over:)`, test hooks `quickOpenForTesting` and `quickOpenPanelForTesting`)
- Modify: `macos/Sources/LoomingsApp/EditorWindowController.swift` (`var quickOpenFolder: URL?`)
- Modify: `macos/Sources/LoomingsApp/FilterListView.swift` (the header comment)
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift` (`checkOpenQuickly`, 13 new checks)
- Modify: `CHANGELOG.md`, `CLAUDE.md`

Interfaces:
- Consumes: `FilterListView` and `FilterListRow` from Task 6. `checkTiling` from Task 3 (the new check goes before it in `SelfTest.swift`).
- Produces, in `LoomingsDocuments`: `struct QuickOpenItem` (`url`, `title`, `detail`, `source`), `QuickOpen.fileLimit = 2000`, `QuickOpen.depthLimit = 4`, `QuickOpen.resultLimit = 50`, `QuickOpen.files(in:depth:)`, `QuickOpen.depth(for:home:) -> Int`, `QuickOpen.items(folder:folderFiles:shelf:recents:home:)`, `QuickOpen.fold(_:) -> String`, `QuickOpen.matches(_:in:limit:) -> [QuickOpenItem]`. In `LoomingsApp`: `final class QuickOpenPanel` with `show(items:over:palette:)`, `setItems(_:)`, `close()`, `isShown`.

- [ ] Step 1: apply and check.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 7
```

Expected last line: `TASK 7 PASS`. Before it: `self-test: SELFTEST PASS, 640 ok` and `swift test: 319 tests passed`.

- [ ] Step 2: commit.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && sh macos/plans/2026-11-09_improvements-1-7/task.sh 7 commit
```

Expected last line: `TASK 7 COMMITTED <hash>`. Commit message: `macos: File > Open Quickly`.

## Task 8: Final check and report

Files: none change.

- [ ] Step 1: check the history and the tree.

```sh
cd /Users/tiagojct/quarterdeck/apps/loomings && git log -7 --format='%an <%ae> | %s' && git status --short
```

Expected: 7 lines that start with `Tiago Jacinto <tiagojct@icloud.com> | `, with these subjects from the top down, and after them nothing or the one line `?? macos/plans/`.

```
macos: File > Open Quickly
macos: Insert Citation in the text's context menu, with a filter popover at the caret
macos sidebar: New File, Rename and Move to Trash in the row menu
macos: the library filter waits 60 ms, --preview-apply measures the main-thread part of a preview update
macos windows: 560 pt minimum for a half-screen tile, the title hides below 640 pt, each Split pane keeps 200 pt
macos fonts: JetBrains Mono Bold, Italic and Bold Italic, Source Serif 4 Bold Italic
macos: the References table shows the focus ring
```

- [ ] Step 2: report to the user. Give the seven commit hashes, the last self-test count (640) and the last Swift test count (319). Say that nothing is pushed and that the app in /Applications is not changed. Give the list in "Review focus" as the manual checks that remain. Do not push and do not install.

## What was measured when this plan was made

On 2026-11-09, on this Mac (macOS 15.8.2, Swift 6.1.2), from commit `746b80a`:

| State | Self-test `ok` lines | Swift tests |
|---|---|---|
| Start point | 568 | 308 |
| After Task 1 | 569 | 308 |
| After Task 2 | 580 | 308 |
| After Task 3 | 593 | 308 |
| After Task 4 | 598 | 308 |
| After Task 5 | 609 | 311 |
| After Task 6 | 627 | 311 |
| After Task 7 | 640 | 319 |

Each row had `SELFTEST PASS`, exit code 0 and no `FAIL` line. The seven patches, applied in order on a clean `746b80a`, give the same file trees as the tested ones (compared by git tree hash).

The plan was also done one time from start to end with `task.sh`, in a separate clone of the repository at `746b80a`: seven `PASS` lines, seven commits with the author and the subjects of Task 8, and a final tree hash of `13abc618ecaf0cbcc88282dfef56b4a3de0288a1`, the hash of the tested tree. The complete run took 21 minutes.

`task.sh` compares the count of `ok` lines with this table. A different count with `SELFTEST PASS` means that the code is not the tested code: stop and report.
