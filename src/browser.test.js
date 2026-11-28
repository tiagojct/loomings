import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { Window } from 'happy-dom';
import {
  idbSet, idbGet, idbDelete, _resetDbForTesting,
  putDocument, getDocument, listDocuments, deleteDocument,
  saveScratch, readScratch, clearScratch,
  openHandle, openFile, openRecent, saveFile, saveFileAs, forgetFile, adoptFileHandle, hasFileHandle, downloadMarkdown,
  initDragDrop, listCitationFiles, saveCitationFile, deleteCitationFile, decodeCitationBytes, refreshCitationFiles,
  pickCitationFile, loadImageForDocx,
} from './browser.js';
import { ImportLimitError, IMPORT_LIMITS } from './import-limits.js';

function writableHandle(name, content) {
  const write = vi.fn();
  const close = vi.fn();
  const writable = { write, close };
  const createWritable = vi.fn(async () => writable);
  const handle = {
    kind: 'file',
    name,
    getFile: async () => ({ name, text: async () => content }),
    queryPermission: async () => 'granted',
    createWritable,
  };
  return { handle, createWritable, write, close };
}

describe('browser storage adapter (IndexedDB)', () => {
  beforeEach(async () => {
    _resetDbForTesting();
    // Clear test keys
    try {
      await idbDelete('test-key');
      await idbDelete('documents');
      await idbDelete('scratch');
      await idbDelete('scratch:tab-a');
      await idbDelete('scratch:tab-b');
      await idbDelete('scratch:legacy-tab');
      await idbDelete('scratch:00000000-0000-4000-8000-000000000000');
    } catch (_) {}
  });

  it('stores, retrieves, and deletes values in kv store', async () => {
    await idbSet('test-key', { foo: 'bar' });
    const val = await idbGet('test-key');
    expect(val).toEqual({ foo: 'bar' });

    await idbDelete('test-key');
    const afterDelete = await idbGet('test-key');
    expect(afterDelete).toBeNull();
  });

  it('normalizes document storage: listDocuments returns metadata without full text', async () => {
    const doc1 = await putDocument({
      id: null,
      title: 'Chapter 1',
      content: 'Call me Ishmael. A long novel begins here...',
    });
    const doc2 = await putDocument({
      id: null,
      title: 'Chapter 2',
      content: 'The carpet-bag. More content...',
    });

    const list = await listDocuments();
    expect(list.length).toBe(2);
    expect(list[0].title).toBe('Chapter 2');
    expect(list[0].id).toBe(doc2.id);
    expect(list[0].content).toBeUndefined(); // content is stripped from index

    // getDocument retrieves content on demand
    const retrieved1 = await getDocument(doc1.id);
    expect(retrieved1.title).toBe('Chapter 1');
    expect(retrieved1.content).toBe('Call me Ishmael. A long novel begins here...');

    const retrieved2 = await getDocument(doc2.id);
    expect(retrieved2.title).toBe('Chapter 2');
    expect(retrieved2.content).toBe('The carpet-bag. More content...');
  });

  it('migrates legacy documents with inline content seamlessly', async () => {
    // Simulate legacy storage format where content was stored inside documents array
    const legacyDoc = {
      id: 'legacy-1',
      title: 'Legacy Title',
      content: 'Legacy Content stored in documents array',
      created: 1000,
      updated: 2000,
    };
    await idbSet('documents', [legacyDoc]);

    const list = await listDocuments();
    expect(list.length).toBe(1);
    expect(list[0].id).toBe('legacy-1');
    expect(list[0].content).toBeUndefined();

    // getDocument should detect legacy content and migrate it
    const doc = await getDocument('legacy-1');
    expect(doc).not.toBeNull();
    expect(doc.content).toBe('Legacy Content stored in documents array');

    // Subsequent retrieval should work from normalized key
    const normalizedContent = await idbGet('doc_content:legacy-1');
    expect(normalizedContent).toBe('Legacy Content stored in documents array');
  });

  it('deletes documents and removes associated content keys', async () => {
    const doc = await putDocument({ id: null, title: 'To Delete', content: 'Soon gone' });
    expect(await getDocument(doc.id)).not.toBeNull();

    await deleteDocument(doc.id);
    expect(await getDocument(doc.id)).toBeNull();
    expect(await idbGet('doc_content:' + doc.id)).toBeNull();
    const list = await listDocuments();
    expect(list.find((d) => d.id === doc.id)).toBeUndefined();
  });

  it('keeps document metadata and content when deleting its content key fails', async () => {
    const doc = await putDocument({ id: null, title: 'Keep Me', content: 'Still here' });
    const originalDelete = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(function (key) {
      if (key === 'doc_content:' + doc.id) throw new Error('content delete failed');
      return originalDelete.call(this, key);
    });

    try {
      await expect(deleteDocument(doc.id)).rejects.toThrow('content delete failed');
    } finally {
      vi.restoreAllMocks();
    }

    expect(await getDocument(doc.id)).toEqual(expect.objectContaining({
      id: doc.id,
      title: 'Keep Me',
      content: 'Still here',
    }));
  });

  it('keeps document metadata and content when updating the index fails', async () => {
    const doc = await putDocument({ id: null, title: 'Keep Me', content: 'Still here' });
    const originalPut = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (value, key) {
      if (key === 'documents') throw new Error('index put failed');
      return originalPut.call(this, value, key);
    });

    try {
      await expect(deleteDocument(doc.id)).rejects.toThrow('index put failed');
    } finally {
      vi.restoreAllMocks();
    }

    expect(await getDocument(doc.id)).toEqual(expect.objectContaining({
      id: doc.id,
      title: 'Keep Me',
      content: 'Still here',
    }));
  });

  it('stores independent scratch drafts for separate tabs', async () => {
    await saveScratch('Draft A', 'a.md', 'tab-a');
    await saveScratch('Draft B', 'b.md', 'tab-b');

    expect(await readScratch('tab-a')).toEqual({ content: 'Draft A', current_file: 'a.md' });
    expect(await readScratch('tab-b')).toEqual({ content: 'Draft B', current_file: 'b.md' });
  });

  it('clears one tab scratch without affecting another tab', async () => {
    await saveScratch('Draft A', 'a.md', 'tab-a');
    await saveScratch('Draft B', 'b.md', 'tab-b');

    await clearScratch('tab-a');

    expect(await readScratch('tab-a')).toBeNull();
    expect(await readScratch('tab-b')).toEqual({ content: 'Draft B', current_file: 'b.md' });
  });

  it('rejects when deleting a scratch draft fails', async () => {
    const originalOpen = indexedDB.open;
    indexedDB.open = () => { throw new Error('blocked'); };
    _resetDbForTesting();
    try {
      await expect(clearScratch('tab-a')).rejects.toThrow('blocked');
    } finally {
      indexedDB.open = originalOpen;
      _resetDbForTesting();
    }
  });

  it('reads the legacy scratch draft when no tab draft exists', async () => {
    await idbSet('scratch', { content: 'Legacy draft', current_file: 'legacy.md' });

    expect(await readScratch('legacy-tab')).toEqual({
      content: 'Legacy draft',
      current_file: 'legacy.md',
    });
    expect(await readScratch('another-tab')).toBeNull();
  });

  it('handles scratch buffer operations cleanly', async () => {
    await clearScratch('tab-a');
    expect(await readScratch('tab-a')).toBeNull();

    await saveScratch('Draft text', 'notes.md', 'tab-a');
    const scratch = await readScratch('tab-a');
    expect(scratch).toEqual({ content: 'Draft text', current_file: 'notes.md' });

    await clearScratch('tab-a');
    expect(await readScratch('tab-a')).toBeNull();
  });

  it('reuses a session-scoped scratch client ID', async () => {
    const storageKey = 'loomings_scratch_client';
    const previousWindow = globalThis.window;
    const values = new Map();
    const sessionStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    };
    globalThis.window = {
      sessionStorage,
      crypto: { randomUUID: () => 'generated-client-id' },
    };
    try {
      await saveScratch('Session draft', null);
      const clientId = sessionStorage.getItem(storageKey);
      expect(clientId).toBe('generated-client-id');
      expect(await readScratch()).toEqual({ content: 'Session draft', current_file: null });
      expect(sessionStorage.getItem(storageKey)).toBe(clientId);
    } finally {
      const clientId = sessionStorage.getItem(storageKey);
      if (clientId) await clearScratch(clientId);
      globalThis.window = previousWindow;
    }
  });

  it('generates a UUID when randomUUID is unavailable', async () => {
    const previousWindow = globalThis.window;
    const values = new Map();
    const sessionStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    };
    globalThis.window = {
      sessionStorage,
      crypto: { getRandomValues: (bytes) => bytes.fill(0) },
    };
    try {
      await saveScratch('Fallback draft', null);
      expect(sessionStorage.getItem('loomings_scratch_client')).toBe('00000000-0000-4000-8000-000000000000');
    } finally {
      await clearScratch('00000000-0000-4000-8000-000000000000');
      globalThis.window = previousWindow;
    }
  });

  it.each(['read', 'write'])('uses an in-memory scratch ID when sessionStorage %s throws', async (failure) => {
    const previousWindow = globalThis.window;
    const sessionStorage = {
      getItem: () => {
        if (failure === 'read') throw new Error('sessionStorage blocked');
        return null;
      },
      setItem: () => {
        if (failure === 'write') throw new Error('sessionStorage blocked');
      },
    };
    globalThis.window = {
      sessionStorage,
      crypto: { randomUUID: () => `memory-${failure}` },
    };
    try {
      await saveScratch('Memory draft', null);
      await saveScratch('Other tab draft', null, 'other-tab');

      expect(await readScratch()).toEqual({ content: 'Memory draft', current_file: null });
      expect(await readScratch('other-tab')).toEqual({ content: 'Other tab draft', current_file: null });

      await clearScratch();
      expect(await readScratch()).toBeNull();
      expect(await readScratch('other-tab')).toEqual({ content: 'Other tab draft', current_file: null });
    } finally {
      await idbDelete(`scratch:memory-${failure}`);
      await clearScratch('other-tab');
      globalThis.window = previousWindow;
    }
  });

  it('separates scratch drafts when a new tab inherits sessionStorage', async () => {
    const previousWindow = globalThis.window;
    const storageKey = 'loomings_scratch_client';
    const makeWindow = (values, opener = null, navigationType = 'navigate') => ({
      sessionStorage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
      },
      crypto: { randomUUID: () => 'opened-client-id' },
      performance: { getEntriesByType: () => [{ type: navigationType }] },
      opener,
    });
    const openerValues = new Map([[storageKey, 'shared-client-id']]);
    const openedValues = new Map(openerValues);
    const openerWindow = makeWindow(openerValues);
    const openedWindow = makeWindow(openedValues, {});
    try {
      globalThis.window = openerWindow;
      await saveScratch('Opener draft', null);

      globalThis.window = openedWindow;
      await saveScratch('Opened tab draft', null);
      expect(openedValues.get(storageKey)).toBe('opened-client-id');

      globalThis.window = makeWindow(new Map(openedValues), {}, 'reload');
      expect(await readScratch()).toEqual({ content: 'Opened tab draft', current_file: null });
      await clearScratch();

      globalThis.window = openerWindow;
      expect(await readScratch()).toEqual({ content: 'Opener draft', current_file: null });
    } finally {
      await idbDelete('scratch:shared-client-id');
      await idbDelete('scratch:opened-client-id');
      globalThis.window = previousWindow;
    }
  });

  it('keeps scratch identity across opener tabs, later navigations, and reloads', async () => {
    const previousWindow = globalThis.window;
    const storageKey = 'loomings_scratch_client';
    const clientToken = '00000000-0000-4000-8000-000000000001';
    const sharedToken = '00000000-0000-4000-8000-000000000010';
    const tokens = [clientToken, '00000000-0000-4000-8000-000000000002'];
    const makeWindow = (values, name, opener = null, navigationType = 'navigate') => ({
      sessionStorage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
      },
      crypto: { randomUUID: () => tokens.shift() },
      performance: { getEntriesByType: () => [{ type: navigationType }] },
      name,
      opener,
    });
    const openerValues = new Map([[storageKey, sharedToken]]);
    const openedValues = new Map(openerValues);
    const openerWindow = makeWindow(openerValues, 'opener-window-name');
    const openedWindow = makeWindow(openedValues, 'opened-window-name', {});
    try {
      globalThis.window = openerWindow;
      await saveScratch('Opener draft', null);
      expect(openerWindow.name).toBe('opener-window-name|loomings-scratch-tab-v1=' + sharedToken);

      globalThis.window = openedWindow;
      await saveScratch('Opened tab draft', null);
      const openedName = 'opened-window-name|loomings-scratch-tab-v1=' + clientToken;
      expect(openedWindow.name).toBe(openedName);
      expect(openedWindow.name).not.toContain('Opened tab draft');

      const laterNavigation = makeWindow(new Map(openedValues), openedName, {}, 'navigate');
      globalThis.window = laterNavigation;
      expect(await readScratch()).toEqual({ content: 'Opened tab draft', current_file: null });
      expect(laterNavigation.name).toBe(openedName);

      globalThis.window = makeWindow(new Map(openedValues), openedName, {}, 'reload');
      expect(await readScratch()).toEqual({ content: 'Opened tab draft', current_file: null });
      await clearScratch();

      globalThis.window = openerWindow;
      expect(await readScratch()).toEqual({ content: 'Opener draft', current_file: null });
    } finally {
      await idbDelete('scratch:00000000-0000-4000-8000-000000000010');
      await idbDelete('scratch:00000000-0000-4000-8000-000000000001');
      await idbDelete('scratch:00000000-0000-4000-8000-000000000002');
      globalThis.window = previousWindow;
    }
  });

  it('returns a handle from openHandle without adopting it', async () => {
    const previous = writableHandle('previous.md', '# previous');
    const next = writableHandle('next.md', '# next');

    adoptFileHandle(previous.handle);
    const payload = await openHandle(next.handle);

    expect(payload).toEqual({ path: 'next.md', content: '# next', handle: next.handle });
    expect(hasFileHandle()).toBe(true);
    await saveFile('previous.md', 'text');
    expect(previous.createWritable).toHaveBeenCalledOnce();
    expect(previous.write).toHaveBeenCalledWith('text');
    expect(next.createWritable).not.toHaveBeenCalled();
    expect(next.write).not.toHaveBeenCalled();
    forgetFile();
  });

  it('adopts a handle only when explicitly requested', async () => {
    const handle = {
      kind: 'file',
      name: 'notes.md',
      getFile: async () => ({ name: 'notes.md', text: async () => '# notes' }),
    };

    forgetFile();
    adoptFileHandle(handle);
    expect(hasFileHandle()).toBe(true);
  });

  it('keeps the save target when the active handle changes during permission lookup', async () => {
    let releasePermission;
    const permissionPending = new Promise((resolve) => { releasePermission = resolve; });
    const target = writableHandle('target.md', '# target');
    target.handle.queryPermission = vi.fn(() => permissionPending);
    const replacement = writableHandle('replacement.md', '# replacement');

    adoptFileHandle(target.handle);
    const saving = saveFile('target.md', 'saved text');
    adoptFileHandle(replacement.handle);
    releasePermission('granted');
    await saving;

    expect(target.createWritable).toHaveBeenCalledOnce();
    expect(target.write).toHaveBeenCalledWith('saved text');
    expect(replacement.createWritable).not.toHaveBeenCalled();
    forgetFile();
  });

  it('writes Save As to the picked handle and returns it without adopting it', async () => {
    const picked = writableHandle('picked.md', '');
    const previousWindow = globalThis.window;
    globalThis.window = {
      showOpenFilePicker: vi.fn(),
      showSaveFilePicker: vi.fn(async () => picked.handle),
    };
    vi.resetModules();
    try {
      const browser = await import('./browser.js');
      const result = await browser.saveFileAs('saved text', 'suggested.md');

      expect(picked.createWritable).toHaveBeenCalledOnce();
      expect(picked.write).toHaveBeenCalledWith('saved text');
      expect(picked.close).toHaveBeenCalledOnce();
      expect(browser.hasFileHandle()).toBe(false);
      expect(result).toEqual({ path: 'picked.md', handle: picked.handle });
    } finally {
      globalThis.window = previousWindow;
      vi.resetModules();
    }
  });

  it('aborts a writable stream when writing fails', async () => {
    const abort = vi.fn();
    const write = vi.fn(async () => { throw new Error('write failed'); });
    const close = vi.fn();
    const handle = {
      kind: 'file',
      name: 'notes.md',
      queryPermission: async () => 'granted',
      createWritable: async () => ({ write, close, abort }),
    };

    adoptFileHandle(handle);
    await expect(saveFile('notes.md', 'text')).rejects.toThrow('write failed');

    expect(abort).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    forgetFile();
  });

  it('aborts a writable stream when closing fails', async () => {
    const abort = vi.fn();
    const write = vi.fn();
    const close = vi.fn(async () => { throw new Error('close failed'); });
    const handle = {
      kind: 'file',
      name: 'notes.md',
      queryPermission: async () => 'granted',
      createWritable: async () => ({ write, close, abort }),
    };

    adoptFileHandle(handle);
    await expect(saveFile('notes.md', 'text')).rejects.toThrow('close failed');

    expect(write).toHaveBeenCalledWith('text');
    expect(abort).toHaveBeenCalledOnce();
    forgetFile();
  });

  it('closes the writable stream after a successful save', async () => {
    const target = writableHandle('notes.md', '');
    adoptFileHandle(target.handle);

    await saveFile('notes.md', 'text');

    expect(target.write).toHaveBeenCalledWith('text');
    expect(target.close).toHaveBeenCalledOnce();
    forgetFile();
  });

  it('does not change the active handle when a file could not be read', async () => {
    // A file can vanish between the picker and the read. If the handle is
    // adopted first, the next Save writes the previous document's text into
    // whatever file the handle now points at.
    const failedWrite = vi.fn();
    const failedCreateWritable = vi.fn(async () => ({ write: failedWrite, close: vi.fn() }));
    const halfOpen = {
      kind: 'file',
      name: 'notes.md',
      getFile: async () => ({ name: 'notes.md', text: async () => { throw new Error('unreadable'); } }),
      queryPermission: async () => 'granted',
      createWritable: failedCreateWritable,
    };

    const previous = writableHandle('previous.md', '# previous');
    adoptFileHandle(previous.handle);
    await expect(openHandle(halfOpen)).rejects.toThrow('unreadable');

    await saveFile('previous.md', 'text');
    expect(previous.createWritable).toHaveBeenCalledOnce();
    expect(previous.write).toHaveBeenCalledWith('text');
    expect(failedCreateWritable).not.toHaveBeenCalled();
    expect(failedWrite).not.toHaveBeenCalled();
    forgetFile();
  });

  it('returns a recent file handle without adopting it', async () => {
    const previous = writableHandle('previous.md', '# previous');
    const recentFile = writableHandle('recent.md', '# recent');
    const recent = {
      ...recentFile.handle,
      requestPermission: async () => 'granted',
    };

    adoptFileHandle(previous.handle);
    const payload = await openRecent({ name: 'recent.md', handle: recent });

    expect(payload).toEqual({ path: 'recent.md', content: '# recent', handle: recent });
    await saveFile('previous.md', 'text');
    expect(previous.createWritable).toHaveBeenCalledOnce();
    expect(previous.write).toHaveBeenCalledWith('text');
    expect(recentFile.createWritable).not.toHaveBeenCalled();
    expect(recentFile.write).not.toHaveBeenCalled();
    forgetFile();
  });

  it('does not leave content behind when the document index cannot be written', async () => {
    const realPut = IDBObjectStore.prototype.put;
    /** @type {IDBValidKey[]} */
    const keys = [];
    let calls = 0;
    IDBObjectStore.prototype.put = function (value, key) {
      calls++;
      keys.push(key);
      if (calls === 2) throw new Error('quota');
      return realPut.call(this, value, key);
    };
    try {
      await expect(putDocument({ id: null, title: 'Orphan', content: 'text' })).rejects.toThrow('quota');
    } finally {
      IDBObjectStore.prototype.put = realPut;
    }
    expect(keys).toHaveLength(2);
    expect(await idbGet(keys[0])).toBeNull();
  });

  it('reports whether a handle has been adopted', async () => {
    forgetFile();
    expect(hasFileHandle()).toBe(false);

    const handle = {
      kind: 'file',
      name: 'notes.md',
      getFile: async () => ({ name: 'notes.md', text: async () => '# notes' }),
    };
    await openHandle(handle);
    expect(hasFileHandle()).toBe(false);
    adoptFileHandle(handle);
    expect(hasFileHandle()).toBe(true);

    forgetFile();
    expect(hasFileHandle()).toBe(false);
  });

  it('resolves null when the fallback picker is cancelled and removes the input', async () => {
    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    try {
      const pending = openFile();
      const input = win.document.querySelector('input[type="file"]');
      expect(input).not.toBeNull();
      input.dispatchEvent(new win.Event('cancel'));
      await expect(pending).resolves.toBeNull();
      expect(win.document.querySelector('input[type="file"]')).toBeNull();
    } finally {
      globalThis.document = previous;
    }
  });
});

describe('downloads', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps the blob URL alive past the click that starts the download', async () => {
    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    vi.useFakeTimers();
    const anchor = win.document.createElement('a');
    vi.spyOn(anchor, 'click').mockImplementation(() => {});
    vi.spyOn(win.document, 'createElement').mockReturnValue(anchor);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:loomings-test');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    try {
      await downloadMarkdown('# hi', 'notes.md');
      expect(anchor.click).toHaveBeenCalled();
      // Safari can cancel the download when the URL is revoked in the same turn.
      expect(revoke).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(revoke).toHaveBeenCalledWith('blob:loomings-test');
    } finally {
      globalThis.document = previous;
    }
  });
});

describe('DOCX image imports', () => {
  function installImageEnvironment({ width = 1, height = 1, pngBytes = 3 } = {}) {
    const previousImage = Object.getOwnPropertyDescriptor(globalThis, 'Image');
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    class FakeImage {
      constructor() {
        this.naturalWidth = width;
        this.naturalHeight = height;
        this.decode = vi.fn(async () => {});
      }
    }
    const png = {
      size: pngBytes,
      arrayBuffer: vi.fn(async () => new Uint8Array([1, 2, 3]).buffer),
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      })),
      toBlob: vi.fn((callback) => callback(png)),
    };
    const createElement = vi.fn((name) => name === 'canvas' ? canvas : null);
    Object.defineProperty(globalThis, 'Image', { configurable: true, value: vi.fn(FakeImage) });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement } });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:docx-image');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    return {
      canvas,
      createElement,
      Image: globalThis.Image,
      png,
      restore() {
        if (previousImage) Object.defineProperty(globalThis, 'Image', previousImage);
        else delete globalThis.Image;
        if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
        else delete globalThis.document;
        vi.restoreAllMocks();
      },
    };
  }

  it('rejects an oversized inline SVG before creating a blob URL', async () => {
    const browser = installImageEnvironment();
    try {
      const result = await loadImageForDocx({ svg: 'x'.repeat(IMPORT_LIMITS.svgBytes + 1) });
      expect(result).toBeNull();
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    } finally {
      browser.restore();
    }
  });

  it('rejects an oversized base64 data URI before constructing an image', async () => {
    const browser = installImageEnvironment();
    const encodedBytes = 4 * Math.ceil((IMPORT_LIMITS.imageDataBytes + 1) / 3);
    try {
      const result = await loadImageForDocx({
        src: `data:image/png;base64,${'A'.repeat(encodedBytes)}`,
      });
      expect(result).toBeNull();
      expect(browser.Image).not.toHaveBeenCalled();
    } finally {
      browser.restore();
    }
  });

  it('rejects a known oversized image before constructing an image', async () => {
    const browser = installImageEnvironment();
    try {
      const result = await loadImageForDocx({
        src: 'https://example.org/image.png',
        byteLength: IMPORT_LIMITS.imageBlobBytes + 1,
      });
      expect(result).toBeNull();
      expect(browser.Image).not.toHaveBeenCalled();
    } finally {
      browser.restore();
    }
  });

  it.each([[4097, 1], [4096, 4097]])(
    'rejects natural dimensions %s x %s before creating a canvas',
    async (width, height) => {
      const browser = installImageEnvironment({ width, height });
      try {
        const result = await loadImageForDocx({ src: 'https://example.org/image.png' });
        expect(result).toBeNull();
        expect(browser.createElement).not.toHaveBeenCalled();
      } finally {
        browser.restore();
      }
    },
  );

  it('rejects scaled SVG dimensions beyond the canvas limit', async () => {
    const browser = installImageEnvironment({ width: 2049, height: 1 });
    try {
      const result = await loadImageForDocx({ svg: '<svg/>' });
      expect(result).toBeNull();
      expect(browser.createElement).not.toHaveBeenCalled();
    } finally {
      browser.restore();
    }
  });

  it('rejects an oversized PNG before reading its bytes', async () => {
    const browser = installImageEnvironment({ pngBytes: IMPORT_LIMITS.docxPngBytes + 1 });
    try {
      const result = await loadImageForDocx({ src: 'https://example.org/image.png' });
      expect(result).toBeNull();
      expect(browser.png.arrayBuffer).not.toHaveBeenCalled();
    } finally {
      browser.restore();
    }
  });

  it('returns PNG bytes and natural dimensions for a valid image', async () => {
    const browser = installImageEnvironment();
    try {
      await expect(loadImageForDocx({ src: 'https://example.org/image.png' })).resolves.toEqual({
        data: new Uint8Array([1, 2, 3]),
        type: 'png',
        width: 1,
        height: 1,
      });
      expect(browser.canvas.width).toBe(1);
      expect(browser.canvas.height).toBe(1);
    } finally {
      browser.restore();
    }
  });
});

describe('citation files', () => {
  beforeEach(async () => {
    _resetDbForTesting();
    for (const f of await listCitationFiles()) await deleteCitationFile(f.name);
  });

  function prepareCitationPicker(win, file) {
    const input = win.document.createElement('input');
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    vi.spyOn(input, 'click').mockImplementation(() => {
      input.dispatchEvent(new win.Event('change'));
    });
    vi.spyOn(win.document, 'createElement').mockReturnValue(input);
    return input;
  }

  it('saves, lists and deletes', async () => {
    await saveCitationFile({ name: 'refs.bib', kind: 'bib', text: '@a{}' });
    await saveCitationFile({ name: 'x.csl', kind: 'csl', text: '<style/>' });
    const list = await listCitationFiles();
    expect(list.map((f) => f.name).sort()).toEqual(['refs.bib', 'x.csl']);
    expect(list.find((f) => f.name === 'refs.bib').text).toBe('@a{}');
    await deleteCitationFile('refs.bib');
    expect((await listCitationFiles()).map((f) => f.name)).toEqual(['x.csl']);
  });

  it('replaces a file with the same name', async () => {
    await saveCitationFile({ name: 'refs.bib', kind: 'bib', text: 'one' });
    await saveCitationFile({ name: 'refs.bib', kind: 'bib', text: 'two' });
    const list = await listCitationFiles();
    expect(list).toHaveLength(1);
    expect(list[0].text).toBe('two');
  });

  it('contains a failed write', async () => {
    const orig = indexedDB.open;
    indexedDB.open = () => { throw new Error('blocked'); };
    _resetDbForTesting();
    try {
      expect(await saveCitationFile({ name: 'a.bib', kind: 'bib', text: 'x' })).toBe(false);
      expect(await listCitationFiles()).toEqual([]);
      await expect(deleteCitationFile('a.bib')).resolves.toBe(false);
    } finally {
      indexedDB.open = orig;
      _resetDbForTesting();
    }
  });

  it('decodes utf-8, strips a BOM and falls back to windows-1252', () => {
    expect(decodeCitationBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toEqual({ text: 'a', encodingNote: false });
    expect(decodeCitationBytes(new TextEncoder().encode('ção'))).toEqual({ text: 'ção', encodingNote: false });
    expect(decodeCitationBytes(new Uint8Array([0x61, 0xe7]))).toEqual({ text: 'aç', encodingNote: true });
  });

  it('refreshes a stored handle when permission is granted and the text changed', async () => {
    const mk = (perm, text) => ({
      kind: 'file', name: 'r.bib',
      queryPermission: async () => perm,
      getFile: async () => ({ arrayBuffer: async () => new TextEncoder().encode(text).buffer }),
    });
    // Real handles clone into IndexedDB. A fake with functions does not, so keep it by reference.
    const realClone = globalThis.structuredClone;
    globalThis.structuredClone = (v) => (v && typeof v === 'object' && 'handle' in v ? { ...realClone({ ...v, handle: undefined }), handle: v.handle } : realClone(v));
    try {
    await saveCitationFile({ name: 'r.bib', kind: 'bib', text: 'old', handle: mk('granted', 'new') });
    await saveCitationFile({ name: 's.bib', kind: 'bib', text: 'same', handle: mk('granted', 'same') });
    await saveCitationFile({ name: 'p.bib', kind: 'bib', text: 'old', handle: mk('prompt', 'new') });
    const changed = await refreshCitationFiles();
    expect(changed).toEqual(['r.bib']);
    expect((await listCitationFiles()).find((f) => f.name === 'r.bib').text).toBe('new');
    expect((await listCitationFiles()).find((f) => f.name === 'p.bib').text).toBe('old');
    } finally {
      globalThis.structuredClone = realClone;
      // The fake handles do not clone, so remove them before another list.
      for (const n of ['r.bib', 's.bib', 'p.bib']) await deleteCitationFile(n);
    }
  });

  it('replaces a record whose name differs only in case', async () => {
    await saveCitationFile({ name: 'Refs.bib', kind: 'bib', text: 'one' });
    await saveCitationFile({ name: 'refs.bib', kind: 'bib', text: 'two' });
    const list = await listCitationFiles();
    expect(list.map((f) => f.name)).toEqual(['refs.bib']);
  });

  it('rejects an oversized dropped citation before reading it', async () => {
    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    const result = new Promise((resolve) => {
      initDragDrop(
        () => {},
        (err) => resolve({ error: err }),
        (citation) => resolve({ citation }),
      );
    });
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(0));
    try {
      const ev = new win.Event('drop', { cancelable: true });
      ev.dataTransfer = {
        items: [{ kind: 'file' }],
        files: [{ name: 'large.bib', size: IMPORT_LIMITS.citationFileBytes + 1, arrayBuffer }],
      };
      document.dispatchEvent(ev);
      const outcome = await result;

      expect(outcome.error).toBeInstanceOf(ImportLimitError);
      expect(arrayBuffer).not.toHaveBeenCalled();
      expect(await listCitationFiles()).toEqual([]);
    } finally {
      globalThis.document = previous;
    }
  });

  it('accepts a dropped citation exactly at the per-file byte limit', async () => {
    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    const result = new Promise((resolve) => {
      initDragDrop(
        () => {},
        (err) => resolve({ error: err }),
        (citation) => resolve({ citation }),
      );
    });
    const text = 'a'.repeat(IMPORT_LIMITS.citationFileBytes);
    const arrayBuffer = vi.fn(async () => new TextEncoder().encode(text).buffer);
    try {
      const ev = new win.Event('drop', { cancelable: true });
      ev.dataTransfer = {
        items: [{ kind: 'file' }],
        files: [{ name: 'limit.bib', size: IMPORT_LIMITS.citationFileBytes, arrayBuffer }],
      };
      document.dispatchEvent(ev);
      const outcome = await result;

      expect(outcome.error).toBeUndefined();
      expect(outcome.citation).toEqual({
        name: 'limit.bib', kind: 'bib', text, encodingNote: false, stored: true,
      });
      expect((await listCitationFiles()).map(({ name, text: saved }) => [name, saved])).toEqual([['limit.bib', text]]);
    } finally {
      globalThis.document = previous;
    }
  });

  it('does not grow the citation library past its total byte limit', async () => {
    const text = 'x'.repeat(IMPORT_LIMITS.citationFileBytes);
    for (let i = 0; i < 4; i += 1) {
      expect(await saveCitationFile({ name: `refs-${i}.bib`, kind: 'bib', text })).toBe(true);
    }
    const before = (await listCitationFiles()).map(({ name, text }) => [name, text]);

    expect(await saveCitationFile({ name: 'fifth.bib', kind: 'bib', text: 'x' })).toBe(false);
    expect((await listCitationFiles()).map(({ name, text }) => [name, text])).toEqual(before);
  });

  it('rejects a picked citation when it would exceed the library limit', async () => {
    const text = 'x'.repeat(IMPORT_LIMITS.citationFileBytes);
    for (let i = 0; i < 4; i += 1) {
      expect(await saveCitationFile({ name: `picker-${i}.bib`, kind: 'bib', text })).toBe(true);
    }

    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    const input = prepareCitationPicker(win, {
      name: 'picker-fifth.bib',
      size: 1,
      arrayBuffer: async () => new TextEncoder().encode('x').buffer,
    });
    try {
      await expect(pickCitationFile()).rejects.toBeInstanceOf(ImportLimitError);
    } finally {
      input.click.mockRestore();
      win.document.createElement.mockRestore();
      globalThis.document = previous;
    }
  });

  it('keeps concurrent citation saves within the library limit', async () => {
    const text = 'x'.repeat(IMPORT_LIMITS.citationFileBytes);
    for (let i = 0; i < 3; i += 1) {
      expect(await saveCitationFile({ name: `base-${i}.bib`, kind: 'bib', text })).toBe(true);
    }

    const results = await Promise.all([
      saveCitationFile({ name: 'concurrent-a.bib', kind: 'bib', text }),
      saveCitationFile({ name: 'concurrent-b.bib', kind: 'bib', text }),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await listCitationFiles()).toHaveLength(4);
  });

  it('rejects a picked citation whose decoded text exceeds the per-file limit', async () => {
    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    const bytes = new Uint8Array((IMPORT_LIMITS.citationFileBytes / 2) + 1).fill(0xe9);
    const arrayBuffer = vi.fn(async () => bytes.buffer);
    const input = prepareCitationPicker(win, {
      name: 'decoded-too-large.bib',
      size: bytes.byteLength,
      arrayBuffer,
    });
    try {
      await expect(pickCitationFile()).rejects.toBeInstanceOf(ImportLimitError);
      expect(arrayBuffer).toHaveBeenCalledOnce();
      expect(await listCitationFiles()).toEqual([]);
    } finally {
      input.click.mockRestore();
      win.document.createElement.mockRestore();
      globalThis.document = previous;
    }
  });

  it('returns null when picking a citation fails for an ordinary read error', async () => {
    const win = new Window();
    const previous = globalThis.document;
    globalThis.document = win.document;
    const input = prepareCitationPicker(win, {
      name: 'unreadable.bib',
      size: 1,
      arrayBuffer: async () => { throw new Error('read failed'); },
    });
    try {
      await expect(pickCitationFile()).resolves.toBeNull();
    } finally {
      input.click.mockRestore();
      win.document.createElement.mockRestore();
      globalThis.document = previous;
    }
  });

  it('omits oversized legacy citation records from the library', async () => {
    try {
      await idbSet('citation-file:legacy.bib', {
        name: 'legacy.bib',
        kind: 'bib',
        text: 'x'.repeat(IMPORT_LIMITS.citationFileBytes + 1),
        saved: Date.now(),
      });

      expect(await listCitationFiles()).toEqual([]);
    } finally {
      await deleteCitationFile('legacy.bib');
    }
  });

  it('keeps the stored citation when a refreshed file exceeds the per-file limit', async () => {
    const file = {
      size: IMPORT_LIMITS.citationFileBytes + 1,
      arrayBuffer: vi.fn(async () => new TextEncoder().encode('new').buffer),
    };
    const handle = {
      kind: 'file',
      name: 'refresh.bib',
      queryPermission: async () => 'granted',
      getFile: async () => file,
    };
    const realClone = globalThis.structuredClone;
    globalThis.structuredClone = (v) => (
      v && typeof v === 'object' && 'handle' in v
        ? { ...realClone({ ...v, handle: undefined }), handle: v.handle }
        : realClone(v)
    );
    try {
      await saveCitationFile({ name: 'refresh.bib', kind: 'bib', text: 'old', handle });

      expect(await refreshCitationFiles()).toEqual([]);
      expect((await listCitationFiles()).find((record) => record.name === 'refresh.bib').text).toBe('old');
      expect(file.arrayBuffer).not.toHaveBeenCalled();
    } finally {
      globalThis.structuredClone = realClone;
      await deleteCitationFile('refresh.bib');
    }
  });

  it('keeps the old record when the replacing write fails', async () => {
    await saveCitationFile({ name: 'Refs.bib', kind: 'bib', text: 'old' });
    const realPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new Error('quota'); };
    try {
      expect(await saveCitationFile({ name: 'refs.bib', kind: 'bib', text: 'new' })).toBe(false);
    } finally {
      IDBObjectStore.prototype.put = realPut;
    }
    expect((await listCitationFiles()).map((f) => [f.name, f.text])).toEqual([['Refs.bib', 'old']]);
  });

  it('decodes a UTF-16 BOM as UTF-16', () => {
    const le = new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0xe7, 0x00]);
    const be = new Uint8Array([0xfe, 0xff, 0x00, 0x61, 0x00, 0xe7]);
    expect(decodeCitationBytes(le)).toEqual({ text: 'a\u00e7', encodingNote: false });
    expect(decodeCitationBytes(be)).toEqual({ text: 'a\u00e7', encodingNote: false });
  });

  it('drop: a .bib goes to the citation callback, a document keeps its path', async () => {
    const win = new Window();
    const docs = [];
    const cites = [];
    globalThis.document = win.document;
    initDragDrop((d) => docs.push(d), (e) => { throw e; }, (c) => cites.push(c));
    const drop = (file) => {
      const ev = new win.Event('drop', { cancelable: true });
      ev.dataTransfer = { items: [{ kind: 'file' }], files: [file] };
      document.dispatchEvent(ev);
      return new Promise((r) => setTimeout(r, 30));
    };
    const mkFile = (name, text) => ({ name, text: async () => text, arrayBuffer: async () => new TextEncoder().encode(text).buffer });
    await drop(mkFile('drop.bib', '@a{}'));
    await drop(mkFile('note.md', '# hi'));
    expect(cites).toEqual([{ name: 'drop.bib', kind: 'bib', text: '@a{}', encodingNote: false, stored: true }]);
    expect(docs).toEqual([{ path: 'note.md', content: '# hi', handle: null }]);
    expect((await listCitationFiles()).map((f) => f.name)).toContain('drop.bib');
  });
});
