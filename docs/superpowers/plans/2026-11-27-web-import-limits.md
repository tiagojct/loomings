# Web Import Limits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bound web citation and DOCX image imports before untrusted data can exhaust browser memory.

**Architecture:** A pure limits module owns exact thresholds and errors. Citation imports check bytes before reads and writes. DOCX image loading checks known bytes, decoded dimensions, and output PNG bytes while preserving the existing text fallback.

**Tech Stack:** Plain JavaScript, browser File and Image APIs, Canvas, IndexedDB, Vitest, TypeScript `checkJs`.

**Spec:** `docs/superpowers/specs/2026-11-27-web-import-limits-design.md`

## Global Constraints

- Preserve existing public APIs unless an error path must become visible.
- Keep `npm run typecheck` clean.
- Preserve existing DOCX and citation tests.
- Do not change `package.json` version numbers.
- Do not commit `macos/plans/`.
- Use no emojis.
- Add no new network requests.

## Review Focus

- A citation file over 8 MiB must fail before `arrayBuffer()` is called. Task 2 pins this with a spy.
- A citation file exactly at 8 MiB must remain accepted. Task 1 pins the boundary and Task 2 proves the import path.
- A new citation save that would exceed 32 MiB must leave the previous library unchanged. Task 2 pins this with four full files and a rejected fifth file.
- An oversized data URI or inline SVG must fail before `Image` or `URL.createObjectURL` is called. Task 3 pins both paths.
- An image over 4096 px per side or 16,777,216 pixels must fail before canvas creation. Task 3 pins both dimension checks.

---

### Task 1: Add central import limits and boundary tests

**Files:**
- Create: `src/import-limits.js`
- Create: `src/import-limits.test.js`

**Interfaces:**
- Produces: `IMPORT_LIMITS` with `citationFileBytes`, `citationLibraryBytes`, `svgBytes`, `imageDataBytes`, `imageBlobBytes`, `imageDimension`, `imagePixels`, and `docxPngBytes`.
- Produces: `ImportLimitError extends Error` with `name === 'ImportLimitError'`.
- Produces: `utf8Bytes(text: string): number`.
- Produces: `assertCitationFileBytes(name: string, bytes: number): void`.
- Produces: `assertCitationLibraryBytes(bytes: number): void`.
- Produces: `assertSvgBytes(bytes: number): void`.
- Produces: `assertImageDataBytes(bytes: number): void`.
- Produces: `assertImageBlobBytes(bytes: number): void`.
- Produces: `assertImageDimensions(width: number, height: number): void`.
- Produces: `assertDocxPngBytes(bytes: number): void`.

- [ ] **Step 1: Write failing boundary tests**

Create `src/import-limits.test.js`.

Assert these exact values:

```js
expect(IMPORT_LIMITS).toEqual({
  citationFileBytes: 8 * 1_048_576,
  citationLibraryBytes: 32 * 1_048_576,
  svgBytes: 2 * 1_048_576,
  imageDataBytes: 8 * 1_048_576,
  imageBlobBytes: 25 * 1_048_576,
  imageDimension: 4096,
  imagePixels: 16_777_216,
  docxPngBytes: 16 * 1_048_576,
});
```

For every byte assertion, prove the exact limit passes and limit plus one throws `ImportLimitError`. Prove `utf8Bytes('ção') === 5` and `utf8Bytes('cão') === 4`.

For dimensions, prove `4096 x 4096` passes, `4097 x 1` throws, and `4096 x 4097` throws. Prove a non-finite or negative dimension throws.

- [ ] **Step 2: Run the tests and verify failure**

Run: `npx vitest run src/import-limits.test.js`
Expected: FAIL because `src/import-limits.js` does not exist.

- [ ] **Step 3: Implement the limits module**

Create `src/import-limits.js` with the exact interface above. Freeze `IMPORT_LIMITS`. Format user-facing limits as whole MiB values. Include the file name in citation-file errors. Check pixel multiplication without overflowing normal JavaScript number semantics.

- [ ] **Step 4: Run the tests and typecheck**

Run:

```sh
npx vitest run src/import-limits.test.js
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/import-limits.js src/import-limits.test.js
git commit -m "feat: define bounded web import limits"
```

---

### Task 2: Enforce citation import and library limits

**Files:**
- Modify: `src/browser.js:540-684,832-861`
- Modify: `src/editor.js:2100-2107,2354-2363`
- Test: `src/browser.test.js:627-740`

**Interfaces:**
- Consumes: Task 1 limit assertions and `ImportLimitError`.
- Preserves: `saveCitationFile(...): Promise<boolean>`.
- Changes: `pickCitationFile()` rejects `ImportLimitError` for limit failures and still returns `null` for cancel, wrong type, or ordinary read failure.
- Preserves: `refreshCitationFiles(): Promise<string[]>` and keeps the old stored copy on limit failure.
- Changes: `listCitationFiles()` omits legacy records whose text exceeds 8 MiB.

- [ ] **Step 1: Write failing citation-limit tests**

Extend `src/browser.test.js`.

Add a drop test with a fake file whose `size` is `8 * 1_048_576 + 1` and whose `arrayBuffer` is a spy. Dispatch the drop and assert `onFail` receives `ImportLimitError`, `arrayBuffer` was not called, and no citation record was stored.

Add a boundary drop with `size` equal to `8 * 1_048_576`. Use content whose UTF-8 byte length equals that size. Assert the citation callback receives the text and the record is stored.

Add a library-total test. Save four valid citation records whose combined UTF-8 text is exactly 32 MiB. Assert a fifth save returns `false` and the four original records remain unchanged.

Add a legacy-record test. Write an oversized record directly with `idbSet`. Assert `listCitationFiles()` omits it.

Add a refresh test. Store a small file with a granted fake handle. Make `getFile()` return a file over 8 MiB. Assert `refreshCitationFiles()` returns no changes and the stored text stays unchanged.

- [ ] **Step 2: Run the tests and verify failure**

Run: `npx vitest run src/browser.test.js`
Expected: FAIL because oversized files are still read and stored.

- [ ] **Step 3: Enforce citation limits in the browser adapter**

Import Task 1 helpers into `src/browser.js`.

In `readCitationFile`, check `file.size` before `arrayBuffer()` when it is a finite number. Decode, then check `utf8Bytes(text)` before returning.

In `saveCitationFile`, check per-file text bytes and the total bytes of all other stored records. Return `false` on a limit failure. Use raw stored records for the total so filtered legacy records still count toward storage growth.

In `listCitationFiles`, omit records whose text exceeds the per-file limit.

In `pickCitationFile`, catch ordinary failures as before, but rethrow `ImportLimitError`.

In `refreshCitationFiles`, keep the current catch behavior so an oversized external change leaves the stored copy intact.

In `initDragDrop`, allow `ImportLimitError` to reach `onFail`.

- [ ] **Step 4: Show citation-limit errors in the editor**

In `addCitationFile`, import `ImportLimitError` from `./import-limits.js`, catch it, and call `flashStatus(err.message)`. Return without refreshing citations.

Keep the existing drop `onFail` callback. Its message already reaches the status bar.

- [ ] **Step 5: Run focused tests and typecheck**

Run:

```sh
npx vitest run src/import-limits.test.js src/browser.test.js
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/browser.js src/editor.js src/browser.test.js
git commit -m "fix: bound web citation imports"
```

---

### Task 3: Enforce DOCX image limits before allocation

**Files:**
- Modify: `src/browser.js:302-346`
- Modify: `src/docx.test.js:71-84`
- Test: `src/browser.test.js`
- Test: `src/docx.test.js`

**Interfaces:**
- Consumes: Task 1 image assertions and `ImportLimitError`.
- Preserves: `loadImageForDocx(source: {src: string, byteLength?: number} | {svg: string}): Promise<LoadedImage|null>`.
- Preserves: DOCX image fallback text when `loadImage` returns `null` or throws.

- [ ] **Step 1: Write failing image-limit tests**

Add a browser test block with a fake `Image`, fake canvas, and fake `document`.

Prove these cases:

- Inline SVG over 2 MiB returns `null`; `URL.createObjectURL` is not called.
- A base64 data URI whose decoded size is over 8 MiB returns `null`; the `Image` constructor is not called.
- A source with known `byteLength` over 25 MiB returns `null`; the `Image` constructor is not called.
- Natural dimensions of `4097 x 1` return `null`; canvas creation is not called.
- Natural dimensions of `4096 x 4097` return `null`; canvas creation is not called.
- SVG natural dimensions of `2049 x 1` return `null` because the existing 2x scale would exceed 4096 px.
- A PNG result over 16 MiB returns `null`.
- A valid 1 x 1 image still returns PNG bytes and dimensions.

Extend the DOCX fallback test with a loader that throws `ImportLimitError`. Assert the document still contains `[image: dot]`.

- [ ] **Step 2: Run the tests and verify failure**

Run: `npx vitest run src/browser.test.js src/docx.test.js`
Expected: FAIL because oversized inputs still reach decoding or canvas allocation.

- [ ] **Step 3: Add preflight and post-decode checks**

Import Task 1 helpers into `src/browser.js`.

For inline SVG, check UTF-8 bytes before creating the blob URL.

For a data URI, estimate decoded bytes before creating an `Image`. Use exact base64 length math for base64 data. For other data URIs, reject when encoded UTF-8 bytes exceed the limit, then decode and check exact bytes.

If the caller supplies `byteLength`, check it against 25 MiB before creating an `Image`.

After `decode()`, check natural dimensions. Compute final canvas dimensions with the existing SVG 2x scale and check them again before creating the canvas.

After `toBlob()`, check the PNG size. Return `null` for every limit failure. Keep the existing catch and blob URL cleanup.

- [ ] **Step 4: Run focused tests and typecheck**

Run:

```sh
npx vitest run src/import-limits.test.js src/browser.test.js src/docx.test.js
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Run full verification**

Run:

```sh
npm test
npm run build
node macos/scripts/render-web-fixtures.mjs
git diff --exit-code -- macos/Tests/LoomingsPreviewTests/Fixtures
git diff --check
```

Expected: all tests pass, the build succeeds, 12 fixtures render without changes, and whitespace checks are clean.

- [ ] **Step 6: Commit**

```bash
git add src/browser.js src/browser.test.js src/docx.test.js
git commit -m "fix: bound DOCX image imports"
```

---

## Final verification

- [ ] Run `npm test`.
- [ ] Run `npm run typecheck`.
- [ ] Run `npm run build`.
- [ ] Confirm oversized citation inputs never call `arrayBuffer()`.
- [ ] Confirm oversized data URIs and SVG never allocate images or blob URLs.
- [ ] Confirm oversized dimensions never allocate canvases.
- [ ] Run `node macos/scripts/render-web-fixtures.mjs`.
- [ ] Confirm `git diff --exit-code -- macos/Tests/LoomingsPreviewTests/Fixtures`.
- [ ] Run `git diff --check`.
- [ ] Review error messages and DOCX fallback behavior.
