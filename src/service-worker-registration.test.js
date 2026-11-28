import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchServiceWorkerRegistration } from './service-worker-registration.js';

function makeWorker(state = 'installing') {
  const listeners = new Map();
  return {
    state,
    addEventListener: vi.fn((type, listener) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    }),
    changeState(state) {
      this.state = state;
      for (const listener of listeners.get('statechange') || []) listener();
    },
  };
}

function makeRegistration(installing = null, waiting = null) {
  const listeners = new Map();
  return {
    installing,
    waiting,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    emit(type) {
      for (const listener of listeners.get(type) || []) listener();
    },
  };
}

describe('service worker registration watcher', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('observes the installing worker found by updatefound', () => {
    const registration = makeRegistration();
    const worker = makeWorker();
    const onUpdateReady = vi.fn();
    watchServiceWorkerRegistration(registration, onUpdateReady);

    registration.installing = worker;
    registration.emit('updatefound');
    worker.changeState('installed');

    expect(onUpdateReady).toHaveBeenCalledOnce();
    expect(onUpdateReady).toHaveBeenCalledWith(worker);
  });

  it('observes a worker that is already installing', () => {
    const worker = makeWorker();
    const onUpdateReady = vi.fn();
    watchServiceWorkerRegistration(makeRegistration(worker), onUpdateReady);

    worker.changeState('installed');

    expect(onUpdateReady).toHaveBeenCalledWith(worker);
  });

  it('reports an installed worker once when the page has a controller', () => {
    const worker = makeWorker();
    const onUpdateReady = vi.fn();
    watchServiceWorkerRegistration(makeRegistration(worker), onUpdateReady);

    worker.changeState('installed');
    worker.changeState('installed');

    expect(onUpdateReady).toHaveBeenCalledOnce();
  });

  it('does not report an installed worker when the page has no controller', () => {
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    const worker = makeWorker();
    const onUpdateReady = vi.fn();
    watchServiceWorkerRegistration(makeRegistration(worker), onUpdateReady);

    worker.changeState('installed');

    expect(onUpdateReady).not.toHaveBeenCalled();
  });

  it('does not attach duplicate state listeners when watched twice', () => {
    const worker = makeWorker();
    const registration = makeRegistration(worker);
    const onUpdateReady = vi.fn();
    watchServiceWorkerRegistration(registration, onUpdateReady);
    watchServiceWorkerRegistration(registration, onUpdateReady);

    expect(worker.addEventListener).toHaveBeenCalledTimes(1);
  });

  it('reports an already-waiting worker when the page has a controller', () => {
    const worker = makeWorker('installed');
    const onUpdateReady = vi.fn();

    watchServiceWorkerRegistration(makeRegistration(null, worker), onUpdateReady);

    expect(onUpdateReady).toHaveBeenCalledOnce();
    expect(onUpdateReady).toHaveBeenCalledWith(worker);
  });

  it('does not report an already-waiting worker without a controller', () => {
    vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
    const worker = makeWorker('installed');
    const onUpdateReady = vi.fn();

    watchServiceWorkerRegistration(makeRegistration(null, worker), onUpdateReady);

    expect(onUpdateReady).not.toHaveBeenCalled();
  });

  it('reports an already-waiting worker only once across repeated observation', () => {
    const worker = makeWorker('installed');
    const registration = makeRegistration(null, worker);
    const onUpdateReady = vi.fn();

    watchServiceWorkerRegistration(registration, onUpdateReady);
    watchServiceWorkerRegistration(registration, onUpdateReady);

    expect(onUpdateReady).toHaveBeenCalledOnce();
  });
});
