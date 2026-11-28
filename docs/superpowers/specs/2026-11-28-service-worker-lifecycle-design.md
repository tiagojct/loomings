# Service worker lifecycle repair design

Date: 2026-11-28

## Intent

The service worker calls `skipWaiting()` during install. A new worker can activate while old pages still use the previous build. Cache writes are not tied to the fetch event and failures are not contained.

This change keeps updates waiting for explicit user approval. It also makes cache writes awaitable and harmless when storage fails.

## Goals

- Keep a new worker in the waiting state while an old client is open.
- Notify the editor when an update is installed.
- Let the user activate the waiting worker and reload.
- Await shell and asset cache writes inside their fetch events.
- Contain quota and cache-write failures without failing the network response.
- Preserve offline fallback and versioned registration URLs.

## Non-goals

- Automatic silent reloads.
- Changes to precache contents or cache versioning.
- Changes to navigation network-first or asset cache-first strategy.
- Background sync or periodic updates.
- New UI components.

## Constraints

- Preserve existing browser APIs unless a callback gains the installing worker.
- Keep `npm run typecheck` clean.
- Add no network endpoints.
- Do not change package versions.
- Do not commit `macos/plans/`.
- Use no emojis.

## Approaches considered

### 1. Waiting worker plus explicit activation message

Chosen.

Install no longer calls `skipWaiting()`. The worker accepts `SKIP_WAITING`. The editor asks the user to reload, sends the message, and reloads on `controllerchange`.

This avoids mixed asset versions and preserves user control.

### 2. Automatic activation and reload

Rejected.

It can interrupt writing and hide the update notice.

### 3. Keep `skipWaiting()` and only fix cache writes

Rejected.

It leaves the mixed-version lifecycle defect intact.

## Design

### Worker template

Remove `skipWaiting()` from the install event. Keep precaching in `event.waitUntil()`.

Add a message listener. For `{type: 'SKIP_WAITING'}`, call `self.skipWaiting()`.

Add a cache-write helper that catches storage errors. Use `event.waitUntil()` for shell and asset writes. A failed cache write must not reject the fetched response.

Keep activation cleanup and `clients.claim()` unchanged.

### Registration watcher

Create `src/service-worker-registration.js`.

Export `watchServiceWorkerRegistration(registration, onUpdateReady)`.

Attach to `updatefound` and to an already-installing worker. When a worker reaches `installed` and the page has a controller, call `onUpdateReady(worker)` once for that worker.

`registerServiceWorker` uses this helper. The versioned `sw.js?v=` URL remains unchanged.

### Editor prompt

Change the editor callback to receive the installing worker. Use the existing browser confirmation helper to ask whether to reload.

If accepted, register a one-shot `controllerchange` listener and post `SKIP_WAITING` to the worker. If declined, leave the worker waiting.

The pagehide scratch flush already protects unsaved text during reload.

## Tests

Extend `src/sw.test.js` to prove:

- Install precaches but does not call `skipWaiting()`.
- `SKIP_WAITING` calls `skipWaiting()`.
- A failed shell cache write still returns the network response.
- A failed asset cache write still returns the network response.
- Cache writes appear in `event.waitUntil()`.

Add `src/service-worker-registration.test.js` with fake registration and worker objects:

- An update found while a controller exists reports the installed worker once.
- An already-installing worker is observed.
- No callback fires without a controller.
- Repeated installed state changes do not duplicate the callback.

Run:

```sh
npx vitest run src/sw.test.js src/service-worker-registration.test.js src/browser.test.js
npm run typecheck
npm test
npm run build
git diff --check
```

## Risks and mitigations

- **User declines:** The worker stays waiting and the current app remains usable.
- **Reload loses unsaved text:** The existing pagehide scratch flush runs before reload.
- **Cache quota failures:** Writes are contained and the network response still succeeds.
- **Duplicate prompts:** Report each installing worker once.
- **Old clients keep assets:** Activation waits until the user accepts and the worker calls `skipWaiting()`.

## Approval

The user delegated the remaining decisions. This design is approved by that delegation.
