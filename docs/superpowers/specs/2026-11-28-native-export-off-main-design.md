# Native export off the main actor design

Date: 2026-11-28

## Intent

HTML and DOCX exports render and write synchronously on the main actor. A large document can freeze the window after the citation wait finishes. PDF and print need AppKit and must stay on the main actor.

This change moves pure HTML and DOCX work to a serial background queue. It keeps panels, alerts, status sheets, PDF layout, and printing on the main actor.

## Goals

- Render and write HTML off the main actor.
- Generate and write DOCX off the main actor.
- Serialize heavy exports to avoid memory spikes.
- Snapshot text, citation output, paths, theme, and paper before dispatch.
- Return completion, errors, and status sheets on the main actor.
- Preserve export output and citation status behavior.
- Keep exports working after their window closes.

## Non-goals

- Moving AppKit PDF layout or print panels off the main actor.
- Cancelling exports already in progress.
- Changing export formats or citation rules.
- Adding progress UI.
- Changing public export APIs.

## Constraints

- Keep Swift 5 language mode.
- Preserve public APIs.
- Keep AppKit access on the main actor.
- Keep `swift test --package-path macos` green.
- Do not change web release numbering.
- Do not commit `macos/plans/`.
- Use no emojis.

## Approaches considered

### 1. Serial export queue with immutable snapshots

Chosen.

A user-initiated serial queue performs HTML rendering, DOCX generation, and file writes. The main actor captures all required state and handles completion, alerts, and status sheets.

This bounds memory and keeps output deterministic.

### 2. One detached task per export

Rejected.

Concurrent large exports would compete for memory and disk. Ordering would also become unpredictable.

### 3. Move all export work off the main actor

Rejected.

PDF and print use AppKit, theme state, and modal panels. Moving them off the main actor would violate actor isolation.

## Design

Add a private serial `DispatchQueue` named `eu.tiagojacinto.loomings.export` with user-initiated quality of service.

Make the export page snapshot `Sendable`. It already contains only value data: strings, URLs, and booleans.

### HTML

Capture the export page and resolved palette on the main actor. On the export queue:

1. Render Markdown to HTML.
2. Build the standalone HTML document.
3. Encode UTF-8 data.
4. Write atomically to the requested URL.

Return to the main actor for completion, error alerts, and the citation status sheet.

### DOCX

Capture the export page and paper size on the main actor. On the export queue:

1. Generate the DOCX package.
2. Write atomically to the requested URL.

Return to the main actor for completion, error alerts, and the citation status sheet.

### PDF and print

Keep `Handout.view`, `Handout.writePDF`, `NSPrintOperation`, save panels, and alerts on the main actor. The citation wait and export page snapshot remain unchanged.

### Completion and status

Refactor the export callback handoff so the citation status sheet appears after the asynchronous HTML or DOCX write finishes. Completion must run on the main actor exactly once.

A background closure captures the immutable page and URL. It uses a weak window-controller reference for UI work. The file write does not depend on the window remaining open.

## Tests

Extend the native self-test with a blocked export queue:

- Block the export queue, start HTML and DOCX exports, and assert neither completion runs immediately.
- Pump the main run loop and assert it remains responsive.
- Release the queue and assert both completions run.
- Keep existing HTML, DOCX, PDF, citation-status, late-report, and closed-window export checks.

Run:

```sh
swift test --package-path macos --filter 'DocxExportTests|PreviewHTMLTests'
swift test --package-path macos
./macos/scripts/build-app.sh
caffeinate -di macos/dist/Loomings.app/Contents/MacOS/Loomings --self-test
git diff --check
```

## Risks and mitigations

- **Theme changes during export:** Capture the resolved palette before dispatch.
- **Window closes during export:** Keep the page and URL in the background closure; use weak UI references.
- **Multiple exports:** Serialize them on one queue.
- **Completion on a background thread:** Hop to the main actor before UI and completion.
- **Citation status appears too early:** Pass an explicit completion handoff through the export-page helper.

## Approval

The user delegated the remaining decisions. This design is approved by that delegation.
