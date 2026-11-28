# Native preview image loading design

Date: 2026-11-28

## Intent

The native preview starts one global-queue task for each unique image. Active work is unbounded. A result can still update an attachment after the document or image source changes.

This change bounds concurrency, cancels obsolete pending work, and rejects stale completions.

## Goals

- Run at most four image loads at once.
- Keep one task per unique image source.
- Cancel pending tasks no longer needed by the current preview.
- Ignore active results whose task is no longer current.
- Preserve cache behavior and the 64-image cache cap.
- Preserve remote blocking and missing-image placeholders.
- Keep PDF image resolution unchanged.

## Non-goals

- Interrupting a synchronous `PreviewImageLoader.load` already in progress.
- Prefetching off-screen images.
- Changing image size or decode limits.
- Changing remote-image policy.
- Adding a public scheduler API.

## Constraints

- Keep Swift 5 language mode.
- Preserve public APIs.
- Keep AppKit work on the main actor.
- Keep `swift test --package-path macos` green.
- Do not change web release numbering.
- Do not commit `macos/plans/`.
- Use no emojis.

## Approaches considered

### 1. OperationQueue with per-task tokens

Chosen.

An `OperationQueue` caps active loads at four. A dictionary tracks each task by a unique token. Rendering removes and cancels tasks absent from the new image set. Completions apply only when their token is still current.

This uses standard AppKit concurrency and keeps the change local to `PreviewTextView`.

### 2. Pure scheduler module in `LoomingsPreview`

Rejected.

This would isolate scheduling tests, but it adds a public cross-layer abstraction for one view's needs.

### 3. Semaphore on the global queue

Rejected.

A semaphore bounds active work but does not manage pending cancellation, deduplication, or stale completion identity.

## Design

### Queue and task identity

Add a private `OperationQueue` with:

- `maxConcurrentOperationCount = 4`.
- `qualityOfService = .userInitiated`.

Replace `imageTasks: Set<String>` with a dictionary from task key to task record. Each record contains a `UUID` token and a `BlockOperation`.

Build the task key from:

- `allowImagePaths`.
- The raw image source.
- `PreviewImageLoader.cacheKey(raw, baseURL:)`.

The raw source prevents two spellings of the same local path from applying a result to the wrong attachment.

### Render update

`loadImages` first collects the current image requests and applies cache hits.

It then cancels and removes tasks whose keys are absent from the current request set. It starts only missing keys. Tasks that remain current keep their token and are not restarted.

A cache hit still applies immediately on the main actor.

### Completion

Each operation captures its token, task key, raw source, base URL, and path policy.

After loading, it checks cancellation. On the main actor, it verifies that the dictionary still maps the task key to the same token. Only then does it remove the task and apply the image or placeholder.

A stale active result is ignored. A stale pending operation is cancelled before it starts.

`deinit` cancels all queued operations.

### Test hooks

Add internal test-only hooks to `PreviewTextView`:

- An injectable image loader closure.
- The current image task count.
- The queue operation count.

Production uses `PreviewImageLoader.load` by default.

## Tests

Extend the native self-test with two regressions:

1. **Concurrency bound:** six distinct images use a blocking loader. Assert no more than four loads run at once, all six eventually start, and all tasks finish.
2. **Stale completion:** start a local image load, change the file's cache key, and render the same source again. Let the new load finish, then release the old load. Assert the attachment keeps the new image.

Keep existing image loader, resolver, PDF, remote-blocking, and cache tests unchanged.

Run:

```sh
swift test --package-path macos --filter 'ImageLoaderTests|PreviewImageResolverTests|PreviewHTMLTests'
swift test --package-path macos
./macos/scripts/build-app.sh
caffeinate -di macos/dist/Loomings.app/Contents/MacOS/Loomings --self-test
git diff --check
```

## Risks and mitigations

- **Cancelled active work still consumes one slot:** The operation finishes, then the queue starts the next pending task.
- **Pending queue growth:** Tasks are deduplicated and removed when absent from the current preview.
- **Wrong attachment update:** Task keys include the raw source and completion checks the token.
- **Cache growth:** The existing 64-image cap remains.
- **AppKit actor isolation:** Loading stays off the main actor. Attachment updates stay on the main actor.

## Approval

The user selected approach 1. Implementation waits for approval of this design.
