# Web import limits design

Date: 2026-11-27

## Intent

Untrusted images and citation files can consume excessive browser memory. DOCX export currently decodes full images before allocating a canvas. Citation imports read and store complete files without size limits.

This change adds bounded imports while preserving existing fallback behavior.

## Goals

- Reject oversized citation files before reading them fully.
- Bound the total stored citation library.
- Reject oversized image data before decoding when byte size is known.
- Reject excessive image dimensions before canvas allocation.
- Bound generated DOCX PNG data.
- Show a clear message when a citation import exceeds a limit.
- Keep the existing DOCX text fallback for rejected images.

## Non-goals

- Streaming downloads or streaming image decoders.
- Changes to native import limits.
- Changes to citation parsing rules or shared fixtures.
- New network requests.
- Changes to export layout or image display width.

## Constraints

- Preserve existing public APIs unless an error path must become visible.
- Keep `npm run typecheck` clean.
- Preserve existing DOCX and citation tests.
- Do not change `package.json` version numbers.
- Do not commit `macos/plans/`.
- Use no emojis.

## Approaches considered

### 1. Central limits with preflight and post-decode checks

Chosen.

A pure limits module owns exact values and error helpers. Citation imports check file bytes before reading and stored text bytes before writing. Image export checks known byte sizes, decoded dimensions, and output PNG bytes.

This covers compression bombs and aggregate library growth without a streaming implementation.

### 2. Per-file byte limits only

Rejected.

This is simpler, but it does not bound decoded image memory or the total citation library.

### 3. Streaming reads and decoders

Rejected for this package.

This gives stronger memory control, but it adds browser compatibility and duplicate-fetch complexity.

## Limits

| Resource | Limit |
|---|---:|
| One `.bib` or `.csl` import | 8 MiB |
| Total stored citation text | 32 MiB |
| Inline SVG markup | 2 MiB |
| Image data URI, decoded bytes | 8 MiB |
| Known image blob bytes | 25 MiB |
| Image width or height | 4096 px |
| Image pixel count | 16,777,216 px |
| Generated DOCX PNG | 16 MiB |

The image dimension check uses the final canvas dimensions. SVG still uses its existing 2x scale, but the scaled result must also fit the limits.

Remote image byte size cannot be checked before the browser decodes it. Dimension and output checks still apply.

## Design

Create `src/import-limits.js`.

Export exact constants, `ImportLimitError`, UTF-8 byte counting, and assertion helpers for citation files, library totals, SVG markup, image dimensions, and output bytes.

### Citation imports

- Check `File.size` before `arrayBuffer()` when the browser provides it.
- Check decoded text bytes before storing.
- Reject a save when the total stored citation text would exceed 32 MiB.
- Filter legacy records that exceed the per-file limit when listing stored files.
- Keep the previous stored copy when a refresh exceeds a limit.
- Let `ImportLimitError` reach the picker and drop handlers so the editor can show its message.
- Keep `saveCitationFile` returning `false` for programmatic callers when a limit blocks the write.

### DOCX images

- Check inline SVG bytes before creating its blob URL.
- Estimate decoded data-URI bytes before creating an `Image`.
- Check known blob bytes when available.
- Check natural and final canvas dimensions before allocating the canvas.
- Check PNG bytes after `toBlob()`.
- Return `null` on every limit failure. The existing `[image: alt]` fallback remains unchanged.

## Tests

Add `src/import-limits.test.js` for exact boundaries and error messages.

Extend `src/browser.test.js` for:

- A citation file over 8 MiB never calls `arrayBuffer()`.
- A file exactly at 8 MiB is accepted.
- A library over 32 MiB rejects the new save.
- Picker and drop paths surface `ImportLimitError`.
- Refresh keeps the old copy when the external file grows past the limit.
- Data-URI, SVG, dimension, and PNG-output failures return `null` before forbidden allocation.

Extend `src/docx.test.js` to prove a rejected image still produces the text fallback.

Run:

```sh
npx vitest run src/import-limits.test.js src/browser.test.js src/docx.test.js
npm run typecheck
npm test
npm run build
node macos/scripts/render-web-fixtures.mjs
git diff --exit-code -- macos/Tests/LoomingsPreviewTests/Fixtures
git diff --check
```

## Approval

The user selected approach 1. Implementation waits for approval of this design.
