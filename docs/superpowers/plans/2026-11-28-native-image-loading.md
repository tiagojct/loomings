# Native Preview Image Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bound native preview image loading to four active operations and reject stale completions.

**Architecture:** `PreviewTextView` owns an `OperationQueue` and a token-keyed task dictionary. Each render cancels tasks absent from the current image set. A completion applies only when its token remains current.

**Tech Stack:** Swift 5, AppKit, `OperationQueue`, Swift Testing, native self-test.

**Spec:** `docs/superpowers/specs/2026-11-28-native-image-loading-design.md`

## Global Constraints

- Keep Swift 5 language mode.
- Preserve public APIs.
- Keep AppKit work on the main actor.
- Keep `swift test --package-path macos` green.
- Do not change web release numbering.
- Do not commit `macos/plans/`.
- Use no emojis.

## Review Focus

- Six unique images plus one duplicate must create six tasks and at most four active loads. Task 1 pins this with a blocking loader.
- A second render of the same image set must reuse the cache and start no new loads. Task 1 pins the loader call count.
- Pending tasks absent from a new render must never start. Task 1 cancels two pending tasks and checks the started set.
- A changed file cache key must remove the old task and ignore its late result. Task 1 renders the same source after changing the file date.
- Missing and blocked images must keep their existing placeholders. Existing loader and resolver suites retain this contract.

---

### Task 1: Bound image loads and reject stale completions

**Files:**
- Modify: `macos/Sources/LoomingsApp/PreviewTextView.swift:12-14,159-163,402-441`
- Modify: `macos/Sources/LoomingsApp/SelfTest.swift:1114-1208`
- Test: `macos/Tests/LoomingsPreviewTests/ImageLoaderTests.swift`
- Test: `macos/Tests/LoomingsPreviewTests/PreviewImageResolverTests.swift`

**Interfaces:**
- Consumes: `PreviewImageLoader.load`, `PreviewImageLoader.cacheKey`, and `PreviewImageResult`.
- Produces: private `ImageTask` record with `token: UUID` and `operation: BlockOperation`.
- Produces: private `imageTasks: [String: ImageTask]`.
- Produces: private `imageQueue: OperationQueue` with `maxConcurrentOperationCount = 4`.
- Produces: internal `imageLoaderForTesting: ((String, URL?, Bool) -> PreviewImageResult)?`.
- Produces: internal `imageTaskCountForTesting: Int`.
- Produces: internal `imageQueueOperationCountForTesting: Int`.

- [ ] **Step 1: Add test hooks and failing self-test regressions**

Add the injectable loader and task-count hooks to `PreviewTextView` without changing load behavior. The queue-count hook can return zero until Task 1 implementation lands.

Add a self-test section after the existing preview render checks.

Test concurrency, deduplication, and cache reuse:

- Build Markdown with six distinct local image paths and one repeated path.
- Use a loader that blocks on a semaphore and records active and started counts under a lock.
- Render the document and wait until four loads start.
- Assert `imageTaskCountForTesting == 6`.
- Assert `imageQueueOperationCountForTesting == 6`.
- Assert the maximum active count is four.
- Release all six operations and wait for completion.
- Assert all six unique sources started and no task remains.
- Render the same source again and assert the loader call count stays at six.

Test pending cancellation:

- Use a new blocking loader and six distinct paths.
- Wait until four loads start.
- Render an empty document.
- Assert `imageTaskCountForTesting == 0` immediately.
- Release the gates and assert no further source starts.

Test stale completion:

- Write a small PNG to a temporary file.
- Use a loader whose first call blocks and returns an old image, and whose second call returns a new image.
- Render `![old](image.png)` and wait for the first call.
- Change the file's modification date so `PreviewImageLoader.cacheKey` changes.
- Render the same source again and wait until the attachment uses the new image.
- Release the old call and pump the run loop.
- Assert the attachment still uses the new image and no task remains.

- [ ] **Step 2: Build and run the self-test to verify failure**

Run:

```sh
./macos/scripts/build-app.sh
caffeinate -di macos/dist/Loomings.app/Contents/MacOS/Loomings --self-test
```

Expected: the new image-loading checks fail because concurrency is unbounded, stale tasks remain, or old results overwrite the new image.

- [ ] **Step 3: Implement the bounded queue and task tokens**

Add the private `OperationQueue` with four concurrent operations and user-initiated quality of service.

Replace the task set with the token-keyed dictionary. Build each task key from `allowImagePaths`, the raw source, and the cache key.

Rewrite `loadImages` to:

1. Collect current image requests and apply cache hits.
2. Cancel and remove dictionary tasks absent from the current key set.
3. Start only missing keys.
4. Keep current tasks and their tokens unchanged.

Each operation captures its token and task key. It checks cancellation after loading. On the main actor, it verifies that the dictionary still maps the key to the same token before removing the task or applying a result.

Use `imageLoaderForTesting` when present; otherwise call `PreviewImageLoader.load`.

Cancel all operations in `deinit`. Keep the 64-image cache cap and existing placeholder paths unchanged.

- [ ] **Step 4: Build and run the self-test to verify success**

Run:

```sh
./macos/scripts/build-app.sh
caffeinate -di macos/dist/Loomings.app/Contents/MacOS/Loomings --self-test
```

Expected: `SELFTEST PASS`, including all three new image-loading checks.

- [ ] **Step 5: Run focused and full Swift tests**

Run:

```sh
swift test --package-path macos --filter 'ImageLoaderTests|PreviewImageResolverTests|PreviewHTMLTests'
swift test --package-path macos
git diff --check
```

Expected: all tests pass and whitespace checks are clean.

- [ ] **Step 6: Commit**

```bash
git add macos/Sources/LoomingsApp/PreviewTextView.swift macos/Sources/LoomingsApp/SelfTest.swift
git commit -m "fix: bound native preview image loading"
```

---

## Final verification

- [ ] Run `swift test --package-path macos`.
- [ ] Run `./macos/scripts/build-app.sh`.
- [ ] Run the native `--self-test` on an awake, unlocked Mac.
- [ ] Confirm at most four image loads run at once.
- [ ] Confirm duplicate image sources create one task.
- [ ] Confirm unchanged renders reuse cached images.
- [ ] Confirm removed pending tasks never start.
- [ ] Confirm stale completions cannot replace current images.
- [ ] Run `git diff --check`.
