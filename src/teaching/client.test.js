import { describe, it, expect, vi } from 'vitest';
import { createTeachingClient } from './client.js';

const report = (label) => ({ issues: [], results: [], notes: [], sections: [], label });

function fakeWorker() {
  return {
    sent: [],
    onmessage: null,
    onerror: null,
    terminated: false,
    postMessage(message) {
      this.sent.push(message);
    },
    terminate() {
      this.terminated = true;
    },
    answer(id, next) {
      this.onmessage?.({ data: { id, report: next } });
    },
  };
}

describe('teaching client', () => {
  it('starts lazily and forwards the request to the worker', async () => {
    const worker = fakeWorker();
    const spawn = vi.fn(() => worker);
    const client = createTeachingClient({ spawn });
    const expected = report('text');

    expect(spawn).not.toHaveBeenCalled();
    const answer = client.analyse(7, 'text', { checks: [], after: null });

    expect(spawn).toHaveBeenCalledTimes(1);
    expect(worker.sent).toEqual([{ id: 7, text: 'text', attached: { checks: [], after: null } }]);
    worker.answer(7, expected);
    await expect(answer).resolves.toBe(expected);
  });

  it('keeps only one pending request and resolves the replaced request as null', async () => {
    const worker = fakeWorker();
    const client = createTeachingClient({ spawn: () => worker });
    const first = client.analyse(1, 'a', null);
    const second = client.analyse(2, 'b', null);
    const third = client.analyse(3, 'c', null);

    expect(worker.sent.map((message) => message.id)).toEqual([1]);
    worker.answer(1, report('a'));
    expect(worker.sent.map((message) => message.id)).toEqual([1, 3]);
    await expect(first).resolves.toBeNull();
    await expect(second).resolves.toBeNull();

    const expected = report('c');
    worker.answer(3, expected);
    await expect(third).resolves.toBe(expected);
  });

  it('drops an active answer when a newer request is waiting', async () => {
    const worker = fakeWorker();
    const client = createTeachingClient({ spawn: () => worker });
    const active = client.analyse(1, 'old', null);
    const pending = client.analyse(2, 'new', null);

    worker.answer(1, report('old'));

    await expect(active).resolves.toBeNull();
    expect(worker.sent.map((message) => message.id)).toEqual([1, 2]);
    const expected = report('new');
    worker.answer(2, expected);
    await expect(pending).resolves.toBe(expected);
  });

  it('ignores a reply whose id is not active', async () => {
    const worker = fakeWorker();
    const client = createTeachingClient({ spawn: () => worker });
    let settled = false;
    const answer = client.analyse(4, 'current', null).then((value) => {
      settled = true;
      return value;
    });

    worker.answer(3, report('wrong'));
    await Promise.resolve();
    expect(settled).toBe(false);

    const expected = report('current');
    worker.answer(4, expected);
    await expect(answer).resolves.toBe(expected);
  });

  it('uses the analysis fallback when the worker cannot start', async () => {
    const spawn = vi.fn(() => {
      throw new Error('worker unavailable');
    });
    const fallback = vi.fn(() => report('fallback'));
    const client = createTeachingClient({ spawn, fallback });
    const attached = { checks: [], after: null };

    await expect(client.analyse(8, 'text', attached)).resolves.toEqual(report('fallback'));
    expect(fallback).toHaveBeenCalledWith('text', attached);
    await client.analyse(9, 'later', null);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledTimes(2);
  });

  it('uses the default analysis fallback when the worker cannot start', async () => {
    const client = createTeachingClient({
      spawn: () => {
        throw new Error('worker unavailable');
      },
    });

    await expect(client.analyse(1, 'plain text', null)).resolves.toEqual({
      issues: [],
      results: [],
      notes: [],
      sections: [],
    });
  });

  it('terminates a failed worker and falls back only for the latest request', async () => {
    const worker = fakeWorker();
    const staleReport = report('stale');
    const expected = report('latest');
    const laterExpected = report('later');
    const fallback = vi.fn((text) => text === 'latest' ? expected : text === 'later' ? laterExpected : report(text));
    const spawn = vi.fn(() => worker);
    const client = createTeachingClient({ spawn, fallback });
    const active = client.analyse(1, 'old', null);
    const latest = client.analyse(2, 'latest', { checks: [], after: null });
    const lateAnswer = worker.onmessage;

    worker.onerror?.({ message: 'worker crashed' });

    await expect(active).resolves.toBeNull();
    await expect(latest).resolves.toBe(expected);
    expect(worker.terminated).toBe(true);
    expect(worker.onmessage).toBeNull();
    expect(worker.onerror).toBeNull();
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith('latest', { checks: [], after: null });

    lateAnswer?.({ data: { id: 1, report: staleReport } });
    await expect(client.analyse(3, 'later', null)).resolves.toBe(laterExpected);
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('falls back when posting fails and does not restart the worker', async () => {
    const worker = fakeWorker();
    worker.postMessage = () => {
      throw new Error('post failed');
    };
    const expected = report('fallback');
    const fallback = vi.fn(() => expected);
    const spawn = vi.fn(() => worker);
    const client = createTeachingClient({ spawn, fallback });

    await expect(client.analyse(5, 'text', null)).resolves.toBe(expected);
    expect(worker.terminated).toBe(true);
    expect(fallback).toHaveBeenCalledWith('text', null);
    await client.analyse(6, 'later', null);
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('resolves null when the fallback throws', async () => {
    const fallback = vi.fn(() => {
      throw new Error('analysis failed');
    });
    const client = createTeachingClient({
      spawn: () => {
        throw new Error('worker unavailable');
      },
      fallback,
    });

    await expect(client.analyse(1, 'text', null)).resolves.toBeNull();
  });
});
