# Service Worker Lifecycle Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep service-worker updates waiting for user approval and contain cache-write failures.

**Architecture:** The worker no longer skips waiting during install. A registration watcher reports the installed worker once. The editor asks before activation and reloads after `controllerchange`.

**Tech Stack:** Plain JavaScript, Web Workers, Cache API, Vitest, TypeScript `checkJs`.

**Spec:** `docs/superpowers/specs/2026-11-28-service-worker-lifecycle-design.md`

## Global Constraints

- Preserve existing browser APIs unless a callback gains the installing worker.
- Keep `npm run typecheck` clean.
- Add no network endpoints.
- Do not change package versions.
- Do not commit `macos/plans/`.
- Use no emojis.

## Review Focus

- Install must not activate a new worker over an open client. Task 1 asserts `skipWaiting` is not called.
- The user must be able to activate the waiting worker explicitly. Task 1 tests `SKIP_WAITING`; Task 2 tests the editor handoff.
- Quota or cache-write failures must not reject successful network responses. Task 1 tests shell and asset failures.
- Cache writes must remain attached to their fetch event lifecycle. Task 1 checks `event.waitUntil()`.
- Repeated worker state changes must not produce duplicate update prompts. Task 2 watches each worker once.

---

### Task 1: Repair worker install and cache-write lifecycles

**Files:**
- Modify: `src/sw-template.js:13-55`
- Test: `src/sw.test.js:17-174`

**Interfaces:**
- Produces: worker message handler for `{type: 'SKIP_WAITING'}`.
- Produces: internal contained cache-write helper.
- Preserves: precache, activation cleanup, navigation, and asset strategies.

- [ ] **Step 1: Write failing service-worker tests**

Extend the fake worker with spies for `skipWaiting`, message listeners, and controllable cache-write failures.

Add tests proving:

- Install precaches the build and does not call `skipWaiting`.
- A `SKIP_WAITING` message calls `skipWaiting`.
- A shell cache `put` rejection still returns the network response.
- An asset cache `put` rejection still returns the network response.
- Shell and asset cache writes are registered through `event.waitUntil()`.

Run: `npx vitest run src/sw.test.js`
Expected: FAIL because install skips waiting, no message handler exists, and cache writes are not awaited or contained.

- [ ] **Step 2: Implement the worker lifecycle changes**

Remove `skipWaiting()` from install. Keep `cache.addAll(PRECACHE)` inside `event.waitUntil()`.

Add a message listener that calls `skipWaiting()` only for `{type: 'SKIP_WAITING'}`.

Add a cache-write helper that catches storage errors. Use it for shell and asset writes, and pass each write promise to `event.waitUntil()`.

Keep network-first navigation, cache-first assets, offline shell fallback, activation cleanup, and `clients.claim()` unchanged.

- [ ] **Step 3: Run focused tests and typecheck**

Run:

```sh
npx vitest run src/sw.test.js
npm run typecheck
```

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/sw-template.js src/sw.test.js
git commit -m "fix: keep service worker updates waiting"
```

---

### Task 2: Report waiting workers and activate only after confirmation

**Files:**
- Create: `src/service-worker-registration.js`
- Create: `src/service-worker-registration.test.js`
- Modify: `src/browser.js:939-954`
- Modify: `src/editor.js:2638`

**Interfaces:**
- Produces: `watchServiceWorkerRegistration(registration, onUpdateReady)`.
- Produces: callback `onUpdateReady(worker: ServiceWorker)`.
- Preserves: `registerServiceWorker(onUpdateReady)` and the versioned registration URL.

- [ ] **Step 1: Write failing registration tests**

Create fake registration and worker objects.

Test that:

- `updatefound` observes the installing worker.
- An already-installing worker is observed immediately.
- The callback fires once when the worker reaches `installed` and a controller exists.
- No callback fires without a controller.
- Repeated `installed` state changes do not duplicate the callback.
- A second watcher call does not watch the same worker twice.

Run: `npx vitest run src/service-worker-registration.test.js`
Expected: FAIL because the module does not exist.

- [ ] **Step 2: Implement the registration watcher**

Create `src/service-worker-registration.js` with a module-level `WeakSet` of watched workers.

Export `watchServiceWorkerRegistration(registration, onUpdateReady)`. Attach to `updatefound` and to `registration.installing` when already present. For each new worker, attach one state-change listener. Report only the first installed transition while `navigator.serviceWorker.controller` exists.

- [ ] **Step 3: Integrate registration and editor confirmation**

Update `registerServiceWorker` to call the watcher. Pass the installing worker to `onUpdateReady`.

In the editor, use `ask` to confirm reload. If accepted, add a one-shot `controllerchange` listener that reloads the page, then post `{type: 'SKIP_WAITING'}` to the worker. If confirmation fails or is declined, leave the worker waiting.

Keep the existing pagehide scratch flush. Do not add a loading indicator or automatic silent reload.

- [ ] **Step 4: Run focused tests and typecheck**

Run:

```sh
npx vitest run src/sw.test.js src/service-worker-registration.test.js src/browser.test.js
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Run full verification**

Run:

```sh
npm test
npm run build
git diff --check
```

Expected: all tests pass, the build succeeds, and whitespace checks are clean.

- [ ] **Step 6: Commit**

```bash
git add src/service-worker-registration.js src/service-worker-registration.test.js src/browser.js src/editor.js
git commit -m "fix: activate service worker updates after confirmation"
```

---

## Final verification

- [ ] Run `npm test`.
- [ ] Run `npm run typecheck`.
- [ ] Run `npm run build`.
- [ ] Confirm install leaves the worker waiting.
- [ ] Confirm `SKIP_WAITING` activates only on request.
- [ ] Confirm cache-write failures do not reject network responses.
- [ ] Confirm update callbacks fire once per worker.
- [ ] Confirm the editor asks before activation and reload.
- [ ] Run `git diff --check`.
