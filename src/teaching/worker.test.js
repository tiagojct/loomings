import { afterEach, describe, it, expect, vi } from 'vitest';
import { analyse } from './report.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('teaching worker', () => {
  it('answers an analysis message with its id and report', async () => {
    const postMessage = vi.fn();
    const self = { postMessage, onmessage: null };
    vi.stubGlobal('self', self);
    await import('./worker.js');
    const text = '# Heading\n\nSome text.';
    const attached = { checks: [], after: null };

    self.onmessage({ data: { id: 9, text, attached } });

    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ id: 9, report: analyse(text, attached) });
  });
});
