// ========================================
// Loomings — the web teaching client
// Keeps one active analysis and one replaceable pending analysis.
// ========================================

import { analyse } from './report.js';

/**
 * @typedef {import('./exercises.js').AttachedChecks} AttachedChecks
 * @typedef {import('./report.js').TeachingReport} TeachingReport
 * @typedef {{id: number, text: string, attached: AttachedChecks|null,
 *   resolve: (report: TeachingReport|null) => void}} Request
 */

function startWorker() {
  return new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
}

/**
 * @param {{spawn?: () => Worker,
 *   fallback?: (text: string, attached: AttachedChecks|null) => TeachingReport}} [options]
 * @returns {{analyse(id: number, text: string, attached: AttachedChecks|null): Promise<TeachingReport|null>}}
 */
export function createTeachingClient({ spawn = startWorker, fallback = analyse } = {}) {
  /** @type {Worker|undefined|null} undefined: not started; null: failed */
  let worker;
  /** @type {Request|null} */
  let active = null;
  /** @type {Request|null} */
  let pending = null;

  function useFallback(request) {
    try {
      request.resolve(fallback(request.text, request.attached));
    } catch {
      request.resolve(null);
    }
  }

  function fail(failedWorker) {
    if (failedWorker && worker !== failedWorker) return;

    if (worker) {
      try {
        worker.terminate();
      } catch {
        // A failed worker cannot be reused, even if termination also fails.
      }
      worker.onmessage = null;
      worker.onerror = null;
    }
    worker = null;

    const latest = pending || active;
    if (active && active !== latest) active.resolve(null);
    active = null;
    pending = null;
    if (latest) useFallback(latest);
  }

  function post(request) {
    if (!worker) return;
    try {
      worker.postMessage({
        id: request.id,
        text: request.text,
        attached: request.attached,
      });
    } catch {
      fail(worker);
    }
  }

  function start(request) {
    let started;
    try {
      started = spawn();
    } catch {
      fail(null);
      return;
    }

    worker = started;
    started.onmessage = (event) => {
      if (worker !== started) return;
      const message = event.data;
      if (!active || message.id !== active.id) return;

      const answered = active;
      active = pending;
      pending = null;
      if (active) {
        answered.resolve(null);
        post(active);
      } else {
        answered.resolve(message.report);
      }
    };
    started.onerror = () => fail(started);
    post(request);
  }

  return Object.freeze({
    analyse(id, text, attached) {
      return new Promise((resolve) => {
        const request = { id, text, attached, resolve };
        if (worker === null) {
          useFallback(request);
          return;
        }
        if (active) {
          if (pending) pending.resolve(null);
          pending = request;
          return;
        }
        active = request;
        if (worker === undefined) start(request);
        else post(request);
      });
    },
  });
}
