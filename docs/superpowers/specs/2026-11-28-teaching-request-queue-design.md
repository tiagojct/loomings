# Teaching request queue design

Date: 2026-11-28

## Intent

The teaching worker receives every analysis request. The editor drops stale answers, but the worker still processes obsolete requests in order. Fast typing can therefore build a long queue.

This change bounds the queue to one active request and one pending request. It preserves the latest report, revision guards, debounce, and local fallback.

## Goals

- Keep at most one active and one pending teaching request.
- Replace an older pending request with the newest one.
- Resolve superseded promises with `null`.
- Apply only the newest report.
- Preserve the 400 ms debounce.
- Preserve main-thread analysis when no worker can run.
- Contain worker startup, runtime, and post failures.
- Avoid automatic worker restart after a failure.

## Non-goals

- Cancelling an already-running worker analysis.
- Changing teaching rules or report contents.
- Changing citation or preview queues.
- Adding a loading indicator.
- Changing lesson checks or revision semantics.

## Constraints

- Preserve existing editor behavior and public APIs.
- Keep `npm run typecheck` clean.
- Use no new network requests.
- Do not change package versions.
- Do not commit `macos/plans/`.
- Use no emojis.

## Approaches considered

### 1. Dedicated teaching client

Chosen.

A small client owns worker lifecycle and request coalescing. The editor keeps only revision state and report application. Tests can drive the queue with a fake worker.

### 2. Queue inside `editor.js`

Rejected.

This reduces file count but mixes concurrency state into the large editor module. It also makes direct queue tests impractical.

### 3. Restart the worker on each new request

Rejected.

This can cancel old work, but repeated startup cost and loss of a warm worker outweigh the benefit.

## Design

Create `src/teaching/client.js`.

Export `createTeachingClient({spawn, fallback})`.

The default spawn creates the existing module worker. The default fallback calls `analyse(text, attached)`.

The client exposes:

- `analyse(id: number, text: string, attached: AttachedChecks|null): Promise<TeachingReport|null>`.

The caller supplies the editor revision as `id`. The client uses it to match worker replies. It does not own document revision state.

### Queue behavior

- Start the worker on first use.
- Send the first request immediately.
- If a request is active, keep only the newest pending request.
- Resolve a replaced pending promise with `null`.
- When the active answer arrives, discard it if a newer request exists.
- Start the pending request after the active answer.
- Resolve the newest active promise with its report.
- Ignore replies whose id or worker instance is not current.

### Failure behavior

If worker startup or `postMessage` fails, use the fallback for the latest request. If a running worker fails, terminate it, ignore late answers, and use the fallback for the latest request. Do not restart it automatically.

If the fallback throws, resolve `null`. No failure may become an unhandled rejection.

### Editor integration

Replace `teachingWorker` and `startTeachingWorker` with one module-level `teachingClient`.

`runTeaching` captures `teachingRevision`, text, and attached checks. It awaits `teachingClient.analyse`. It applies the report only when the id still equals `teachingRevision`.

Keep `scheduleTeaching`, the 400 ms delay, `applyTeaching`, note rendering, and fix guards unchanged.

### Worker

Keep `src/teaching/worker.js` unchanged. Add a focused test that proves one message still returns `{id, report}` with the same report as `analyse`.

## Tests

Add `src/teaching/client.test.js` with a fake worker:

- Lazy startup and forwarded id, text, and attached checks.
- One active and one pending message at most.
- A third request replaces the pending request.
- Replaced pending and stale active promises resolve `null`.
- The newest report resolves normally.
- Startup failure uses the fallback.
- Runtime failure terminates, falls back for the latest request, ignores late answers, and does not restart.
- `postMessage` failure uses the latest fallback.
- Fallback exceptions resolve `null`.
- Replies from an old worker instance are ignored.

Extend `src/boot-safari.test.js` to require `teaching/client.js` in boot modules and exclude `teaching/worker.js`.

Run:

```sh
npx vitest run src/teaching/client.test.js src/teaching/worker.test.js src/teaching/report.test.js src/boot-safari.test.js
npm run typecheck
npm test
npm run build
node macos/scripts/render-web-fixtures.mjs
git diff --exit-code -- macos/Tests/LoomingsPreviewTests/Fixtures
git diff --check
```

## Approval

The user selected approach 1. Implementation waits for approval of this design.
