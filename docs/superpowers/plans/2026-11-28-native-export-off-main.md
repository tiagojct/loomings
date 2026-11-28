# Native Export Off the Main Actor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move HTML and DOCX rendering and file writes off the main actor without changing export output or AppKit print behavior.

**Architecture:** A serial background queue consumes immutable export-page snapshots. The main actor captures theme and paper state, then handles completion, alerts, and citation status after the background write.

**Tech Stack:** Swift 5, AppKit, Dispatch, cmark-gfm, native DOCX writer, Swift Testing.

**Spec:** `docs/superpowers/specs/2026-11-28-native-export-off-main-design.md`

## Global Constraints

- Keep Swift 5 language mode.
- Preserve public APIs.
- Keep AppKit access on the main actor.
- Keep `swift test --package-path macos` green.
- Do not change web release numbering.
- Do not commit `macos/plans/`.
- Use no emojis.

## Review Focus

- A blocked export queue must not block the main run loop. Task 1 pins this with a queue blocker and a main-queue tick.
- HTML and DOCX completions must remain asynchronous and run exactly once. Task 1 checks both completions.
- A theme change after export starts must not change the HTML palette. Task 1 captures the palette before dispatch.
- A window closed during export must still get its file. Existing self-test export checks retain this contract.
- Citation status must appear after the asynchronous write, not before it. Task 1 preserves the status handoff order.

---

### Task 1: Move HTML and DOCX export work to a serial queue

**Files:**
- Modify: `macos/Sources/LoomingsApp/EditorWindowController.swift:774-854,1759-1792,1867-1929`
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift:1184-1205`
- Test: `macos/Tests/LoomingsDocxTests/DocxExportTests.swift`
- Test: `macos/Tests/LoomingsPreviewTests/PreviewHTMLTests.swift`

**Interfaces:**
- Produces: private serial `exportQueue: DispatchQueue`.
- Produces: `ExportPage: Sendable`.
- Produces: `documentHTML(_ page: ExportPage, palette: ResolvedPalette?) -> String`.
- Changes: `withExportPage(..., _ body: @escaping (ExportPage, @escaping () -> Void) -> Void)`.
- Preserves: `exportHTML(to:completion:)` and `exportDocx(to:completion:)` signatures.
- Produces: `blockExportQueueForTesting(_ seconds: TimeInterval)`.

- [ ] **Step 1: Add the failing self-test regression and queue hook**

Add the serial export queue and `blockExportQueueForTesting` without changing export behavior.

Add a self-test after the existing HTML export check:

- Create temporary HTML and DOCX URLs.
- Block the export queue for 0.5 seconds.
- Start both exports with completion flags.
- Assert both flags are false immediately.
- Schedule a main-queue tick and pump until it runs.
- Assert the tick ran while the export queue was blocked.
- Wait for both completions and assert both files exist.

Run the build and self-test. Expected: the immediate-completion assertions fail because exports still run synchronously.

- [ ] **Step 2: Implement immutable snapshots and the completion handoff**

Make `ExportPage` conform to `Sendable`.

Refactor `withExportPage` so its body receives the page and a `done` closure. `done` shows the citation status sheet. With `statusFirst`, show the sheet before the body. Otherwise, the body calls `done` when its work finishes.

Update PDF and print call sites to call `done` after their main-actor work.

- [ ] **Step 3: Move HTML and DOCX work off the main actor**

For HTML, capture the page and `ThemeManager.shared.resolved()` palette on the main actor. On `exportQueue`, render, build, encode, and write atomically. Return to the main actor to call completion and `done` once. Present write errors on the main actor.

For DOCX, capture the page and `DocxExport.Paper.current` on the main actor. On `exportQueue`, generate and write atomically. Return to the main actor for completion, `done`, and errors.

Keep save panels, PDF layout, print operations, alerts, and status sheets on the main actor.

Use weak UI references but keep the page, URL, and completion in the background closure so a closed window does not cancel the file write.

- [ ] **Step 4: Build and run the self-test**

Run:

```sh
./macos/scripts/build-app.sh
caffeinate -di macos/dist/Loomings.app/Contents/MacOS/Loomings --self-test
```

Expected: `SELFTEST PASS`, including the blocked-queue regression and all existing export checks.

- [ ] **Step 5: Run focused and full Swift tests**

Run:

```sh
swift test --package-path macos --filter 'DocxExportTests|PreviewHTMLTests'
swift test --package-path macos
git diff --check
```

Expected: all tests pass and whitespace checks are clean.

- [ ] **Step 6: Commit**

```bash
git add macos/Sources/LoomingsApp/EditorWindowController.swift macos/Sources/LoomingsApp/SelfTest.swift
git commit -m "fix: move native HTML and DOCX export off main actor"
```

---

## Final verification

- [ ] Run `swift test --package-path macos`.
- [ ] Run `./macos/scripts/build-app.sh`.
- [ ] Run the native `--self-test`.
- [ ] Confirm HTML and DOCX exports do not block the main run loop.
- [ ] Confirm completions run once on the main actor.
- [ ] Confirm PDF and print remain on the main actor.
- [ ] Confirm closed-window exports still write files.
- [ ] Confirm citation status appears after the write.
- [ ] Run `git diff --check`.
