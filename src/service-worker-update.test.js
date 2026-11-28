import { describe, expect, it, vi } from 'vitest';
import { confirmServiceWorkerUpdate } from './service-worker-update.js';

function makeServiceWorkerContainer(operations = []) {
  const listeners = new Set();
  return {
    addEventListener: vi.fn((_type, listener) => {
      operations.push('listener');
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type, listener) => {
      listeners.delete(listener);
    }),
    emit(type) {
      if (type !== 'controllerchange') return;
      for (const listener of [...listeners]) listener();
    },
    listenerCount() {
      return listeners.size;
    },
  };
}

function makeWorker(operations = []) {
  return {
    postMessage: vi.fn((message) => {
      operations.push('message');
      return message;
    }),
  };
}

describe('service worker update confirmation', () => {
  it('registers the reload listener before requesting activation', async () => {
    const operations = [];
    const serviceWorker = makeServiceWorkerContainer(operations);
    const worker = makeWorker(operations);
    const confirm = vi.fn(async (message) => {
      operations.push('confirm');
      return message === 'Reload Loomings?';
    });

    const accepted = await confirmServiceWorkerUpdate(worker, 'Reload Loomings?', {
      confirm,
      serviceWorker,
      reload: vi.fn(),
    });

    expect(accepted).toBe(true);
    expect(operations.indexOf('listener')).toBeLessThan(operations.indexOf('message'));
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('does not activate when confirmation is declined', async () => {
    const serviceWorker = makeServiceWorkerContainer();
    const worker = makeWorker();

    const accepted = await confirmServiceWorkerUpdate(worker, 'Reload Loomings?', {
      confirm: async () => false,
      serviceWorker,
      reload: vi.fn(),
    });

    expect(accepted).toBe(false);
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(serviceWorker.addEventListener).not.toHaveBeenCalled();
  });

  it('leaves the worker waiting when confirmation rejects', async () => {
    const serviceWorker = makeServiceWorkerContainer();
    const worker = makeWorker();

    const accepted = await confirmServiceWorkerUpdate(worker, 'Reload Loomings?', {
      confirm: async () => { throw new Error('confirmation failed'); },
      serviceWorker,
      reload: vi.fn(),
    });

    expect(accepted).toBe(false);
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(serviceWorker.addEventListener).not.toHaveBeenCalled();
  });

  it('removes the reload listener when the activation message fails', async () => {
    const serviceWorker = makeServiceWorkerContainer();
    const worker = makeWorker();
    worker.postMessage.mockImplementation(() => { throw new Error('message failed'); });
    const reload = vi.fn();

    await expect(confirmServiceWorkerUpdate(worker, 'Reload Loomings?', {
      confirm: async () => true,
      serviceWorker,
      reload,
    })).resolves.toBe(false);

    expect(serviceWorker.removeEventListener).toHaveBeenCalledOnce();
    expect(serviceWorker.listenerCount()).toBe(0);
    serviceWorker.emit('controllerchange');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads exactly once after controllerchange', async () => {
    const serviceWorker = makeServiceWorkerContainer();
    const worker = makeWorker();
    const reload = vi.fn();

    await confirmServiceWorkerUpdate(worker, 'Reload Loomings?', {
      confirm: async () => true,
      serviceWorker,
      reload,
    });

    serviceWorker.emit('controllerchange');
    serviceWorker.emit('controllerchange');

    expect(reload).toHaveBeenCalledOnce();
    expect(serviceWorker.listenerCount()).toBe(0);
  });
});
