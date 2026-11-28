# Teaching Request Queue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bound web teaching analysis to one active request and one pending request without changing report behavior.

**Architecture:** A dedicated client owns worker lifecycle and request coalescing. The editor keeps revision state and applies only the newest report. The existing worker and local analysis fallback remain unchanged.

**Tech Stack:** Plain JavaScript, Web Workers, Vitest, TypeScript `checkJs`.

**Spec:** `docs/superpowers/specs/2026-11-28-teaching-request-queue-design.md`

## Global Constraints

- Preserve existing editor behavior and public APIs.
- Keep `npm run typecheck` clean.
- Use no new network requests.
- Do not change package versions.
- Do not commit `macos/plans/`.
- Use no emojis.

## Review Focus

- Three rapid requests must produce one active and one pending worker message at most. Task 1 pins this with a fake worker.
- A stale active answer must resolve `null` and start the newest pending request. Task 1 pins this with out-of-order answers.
- Replacing a pending request must resolve the old promise with `null`. Task 1 pins this with three queued calls.
- Startup, runtime, and `postMessage` failures must use the newest fallback and ignore late answers. Task 1 pins each failure path.
- A throwing fallback must resolve `null` without an unhandled rejection. Task 1 pins this with a rejecting fallback.

---

### Task 1: Add the teaching client and bound its queue

**Files:**
- Create: `src/teaching/client.js`
- Create: `src/teaching/client.test.js`
- Create: `src/teaching/worker.test.js`

**Interfaces:**
- Consumes: `analyse(text, attached)` and `TeachingReport` from `src/teaching/report.js`.
- Consumes: `AttachedChecks` from `src/teaching/exercises.js`.
- Produces: `createTeachingClient(options)`.
- Produces: `analyse(id: number, text: string, attached: AttachedChecks|null): Promise<TeachingReport|null>`.
- Options: `spawn?: () => Worker`, `fallback?: (text: string, attached: AttachedChecks|null) => TeachingReport`.

- [ ] **Step 1: Write failing client tests**

Create a fake worker with `sent`, `onmessage`, `onerror`, `postMessage`, `terminate`, and `answer(id, report)`. Define `report(label)` as a plain `TeachingReport` with empty arrays and a `label` field for identity checks.

Test lazy startup and forwarded data:

```js
const spawn = vi.fn(fakeWorker);
const client = createTeachingClient({ spawn });
expect(spawn).not.toHaveBeenCalled();
const answer = client.analyse(7, 'text', { checks: [], after: null });
expect(spawn).toHaveBeenCalledTimes(1);
expect(w.sent[0]).toMatchObject({ id: 7, text: 'text', attached: { checks: [], after: null } });
w.answer(7, report('text'));
await expect(answer).resolves.toEqual(report('text'));
```

Test queue bounds:

```js
const first = client.analyse(1, 'a', null);
const second = client.analyse(2, 'b', null);
const third = client.analyse(3, 'c', null);
expect(w.sent.map((m) => m.id)).toEqual([1]);
w.answer(1, report('a'));
expect(w.sent.map((m) => m.id)).toEqual([1, 3]);
await expect(first).resolves.toBeNull();
await expect(second).resolves.toBeNull();
```

Assert the replaced second promise resolves `null`. Answer id 3 and assert `third` resolves with its report.

Add tests for:

- A stale active answer after a newer request exists.
- A reply whose id is not active.
- A late reply from a terminated worker instance.
- Startup failure using the fallback.
- Runtime failure terminating the worker, using the latest fallback, ignoring late answers, and not restarting.
- `postMessage` failure using the latest fallback.
- A throwing fallback resolving `null`.

- [ ] **Step 2: Write the failing worker contract test**

Create `src/teaching/worker.test.js`, following `src/citations/worker.test.js`.

Stub `self`, import the worker, and send `{id: 9, text, attached}`. Assert one reply with id 9 and a report equal to `analyse(text, attached)`. Reset modules and globals after the test.

- [ ] **Step 3: Run the tests and verify failure**

Run:

```sh
npx vitest run src/teaching/client.test.js src/teaching/worker.test.js
```

Expected: client tests fail because `src/teaching/client.js` does not exist. The worker contract test passes.

- [ ] **Step 4: Implement the teaching client**

Create `src/teaching/client.js` with the exact interface above.

Use one `active` request and one `pending` request. Replace pending requests and resolve their old promises with `null`. Start the worker lazily. Match replies by worker instance and request id.

When an active answer arrives, resolve it with `null` if a newer request exists, then start the pending request. Otherwise resolve it with the report.

Treat startup, runtime, and `postMessage` failures as worker lifecycle failures. Terminate a running worker, detach handlers, ignore late answers, and use the fallback for the latest request. Do not restart automatically.

Catch fallback exceptions and resolve `null`. Leave `src/teaching/worker.js` unchanged.

- [ ] **Step 5: Run focused tests and typecheck**

Run:

```sh
npx vitest run src/teaching/client.test.js src/teaching/worker.test.js src/teaching/report.test.js
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/teaching/client.js src/teaching/client.test.js src/teaching/worker.test.js
git commit -m "feat: bound web teaching requests"
```

---

### Task 2: Use the teaching client in the editor

**Files:**
- Modify: `src/editor.js:16,1995-2057`
- Modify: `src/boot-safari.test.js:44-53`
- Test: `src/teaching/client.test.js`
- Test: `src/teaching/worker.test.js`

**Interfaces:**
- Consumes: `createTeachingClient()` and `analyse(id, text, attached)` from Task 1.
- Preserves: `scheduleTeaching`, `teachingRevision`, `applyTeaching`, note rendering, and fix guards.
- Produces: asynchronous `runTeaching()` with unchanged call sites.

- [ ] **Step 1: Add the boot-boundary regression test**

In `src/boot-safari.test.js`, add:

```js
expect(modules).toContain(join(here, 'teaching', 'client.js'));
expect(modules).not.toContain(join(here, 'teaching', 'worker.js'));
```

Run: `npx vitest run src/boot-safari.test.js`
Expected: FAIL because the editor does not import the teaching client.

- [ ] **Step 2: Replace direct worker management with the client**

In `src/editor.js`, replace the `analyse` import from `./teaching/report.js` with `createTeachingClient` from `./teaching/client.js`.

Create one module-level `teachingClient` before `runTeaching`. Remove `teachingWorker` and `startTeachingWorker`.

- [ ] **Step 3: Make `runTeaching` use the bounded client**

Keep the timer reset and 400 ms debounce unchanged.

Capture `id = teachingRevision`, `text = getText()`, and `attached = attachedChecks`. Call `teachingClient.analyse(id, text, attached)`. When the promise resolves, apply the report only if it is non-null and `id === teachingRevision`.

Keep `applyTeaching`, `refreshNotes`, `updateExercise`, section status, and fix guards unchanged. Do not add a loading state or change worker restart policy.

- [ ] **Step 4: Run focused tests and typecheck**

Run:

```sh
npx vitest run src/teaching/client.test.js src/teaching/worker.test.js src/teaching/report.test.js src/boot-safari.test.js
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
git add src/editor.js src/boot-safari.test.js
git commit -m "fix: apply latest bounded teaching report"
```

---

## Final verification

- [ ] Run `npm test`.
- [ ] Run `npm run typecheck`.
- [ ] Run `npm run build`.
- [ ] Confirm rapid edits create one active and one pending teaching request at most.
- [ ] Confirm stale and replaced requests resolve `null`.
- [ ] Confirm worker failures use the newest local fallback.
- [ ] Confirm the editor still rejects reports from older revisions.
- [ ] Run `node macos/scripts/render-web-fixtures.mjs`.
- [ ] Confirm `git diff --exit-code -- macos/Tests/LoomingsPreviewTests/Fixtures`.
- [ ] Run `git diff --check`.
