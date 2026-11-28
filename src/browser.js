// ========================================
// Loomings — browser adapter
// Everything that touches the browser's file, storage and window APIs:
// File System Access (Chromium) with input[type=file]/download fallback,
// IndexedDB for scratch/recents, document.title, window.confirm.
// editor.js never calls these APIs directly.
// ========================================

import exampleContent from '../examples/loomings.md?raw';
import { version as pkgVersion } from '../package.json';
import {
  assertCitationFileBytes, assertCitationLibraryBytes, assertDocxPngBytes,
  assertImageBlobBytes, assertImageDataBytes, assertImageDimensions, assertSvgBytes,
  ImportLimitError, utf8Bytes, IMPORT_LIMITS,
} from './import-limits.js';

export const hasFileSystemAccess = typeof window !== 'undefined' && 'showOpenFilePicker' in window && 'showSaveFilePicker' in window;

const OPEN_TYPES = {
  description: 'Markdown',
  accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.mkd', '.qmd', '.rmd', '.txt'] },
};
const OPENABLE = /\.(md|markdown|mdown|mkd|qmd|rmd|txt)$/i;

// The handle behind the currently open file (Chromium only) — paired with
// editor.js's own `currentFile` display-string. Only this module reads or
// mutates it; editor.js never sees a FileSystemFileHandle directly.
/** @type {FileSystemFileHandle|null} */
let currentFileHandle = null;

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari can abort a download whose blob URL is revoked in the same turn
  // as the click. Let the download start first.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==========================
//  IndexedDB (scratch + recents, one tiny "kv" store)
// ==========================

const DB_NAME = 'loomings-web';
const STORE = 'kv';
const DOC_CONTENT_PREFIX = 'doc_content:';
const LEGACY_SCRATCH_KEY = 'scratch';
const SCRATCH_CLIENT_STORAGE_KEY = 'loomings_scratch_client';
const SCRATCH_WINDOW_NAME_MARKER = '|loomings-scratch-tab-v1=';
/** @type {WeakMap<Window, string>} */
const scratchClientIds = new WeakMap();

/** @type {Promise<IDBDatabase>|null} */
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
    });
  }
  return dbPromise;
}

export function _resetDbForTesting() {
  if (dbPromise) {
    dbPromise.then((db) => db.close()).catch(() => {});
    dbPromise = null;
  }
}

/**
 * @param {string} key
 * @returns {Promise<any>}
 */
export async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * @param {string} key
 * @param {unknown} value
 * @returns {Promise<void>}
 */
export async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    // `tx.error` is null for an aborted-but-clean transaction, so give the
    // caller a real Error instead of rejecting with undefined.
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

/**
 * @param {string} key
 * @returns {Promise<void>}
 */
export async function idbDelete(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB delete failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

/**
 * All values whose key starts with a prefix.
 * @param {string} prefix
 * @returns {Promise<any[]>}
 */
async function idbValuesWithPrefix(prefix) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'));
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

// ==========================
//  Window-ish
// ==========================

export async function getVersion() { return pkgVersion; }

export async function openUrl(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function ask(message) {
  // Blunter than a styled dialog (blocks the main thread) but correct — a
  // custom in-page modal is a nice-to-have, not required for this to work.
  return window.confirm(message);
}

export async function setTitle(title) {
  document.title = title ? `${title} · Loomings` : 'Loomings';
}

// ==========================
//  File I/O
// ==========================

export async function saveFile(path, content, handle = currentFileHandle) {
  if (!handle) throw new Error('Loomings: no file handle for this document');
  const perm = await handle.queryPermission({ mode: 'readwrite' });
  if (perm !== 'granted') {
    const granted = await handle.requestPermission({ mode: 'readwrite' });
    if (granted !== 'granted') throw new Error('Permission to write this file was not granted');
  }
  const writable = await handle.createWritable();
  try {
    await writable.write(content);
    await writable.close();
  } catch (err) {
    try {
      await writable.abort();
    } catch (_) {
      // Preserve the write or close error if aborting also fails.
    }
    throw err;
  }
  return path;
}

export async function saveFileAs(content, suggestedName = 'untitled.md') {
  if (hasFileSystemAccess) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({ types: [OPEN_TYPES], suggestedName });
    } catch (err) {
      // Only a user cancel is silent; a blocked or failed picker must reach
      // the caller so it can be reported instead of looking like a cancel.
      if (err?.name === 'AbortError') return null;
      throw err;
    }
    const writable = await handle.createWritable();
    try {
      await writable.write(content);
      await writable.close();
    } catch (err) {
      try {
        await writable.abort();
      } catch (_) {
        // Preserve the write or close error if aborting also fails.
      }
      throw err;
    }
    return { path: handle.name, handle };
  }
  // No File System Access API (Firefox/Safari): a plain download, not an
  // in-place save. The caller surfaces this distinction to the user.
  downloadBlob(content, suggestedName, 'text/markdown');
  return null;
}

export async function openFile() {
  if (hasFileSystemAccess) {
    let handle;
    try {
      [handle] = await window.showOpenFilePicker({ types: [OPEN_TYPES] });
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      throw err;
    }
    const file = await handle.getFile();
    const content = await file.text();
    return { path: file.name, content, handle };
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,.mdown,.mkd,.qmd,.rmd,.txt';
    input.style.display = 'none';
    /** @param {{path: string, content: string, handle: null}|null} payload */
    const done = (payload) => { input.remove(); resolve(payload); };
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) { done(null); return; }
      try {
        done({ path: file.name, content: await file.text(), handle: null });
      } catch (err) {
        input.remove();
        reject(err);
      }
    });
    // Safari and Firefox fire cancel when the writer dismisses the picker.
    // Without it this promise and its input would stay behind forever.
    input.addEventListener('cancel', () => done(null));
    document.body.appendChild(input);
    input.click();
  });
}

// Reads a handle that arrived from outside the picker without changing the
// active save target. The editor adopts it after confirming the load.
export async function openHandle(handle) {
  if (!handle || handle.kind !== 'file' || !OPENABLE.test(handle.name)) return null;
  const file = await handle.getFile();
  const content = await file.text();
  return { path: file.name, content, handle };
}

// Makes a confirmed file load the target of later in-place saves.
export function adoptFileHandle(handle) { currentFileHandle = handle; }

// Detaches the buffer from any file handle — used when loading content
// that has no file behind it (example, lesson, shared link).
export function forgetFile() { currentFileHandle = null; }

// True while the open file can be written in place. A file opened through the
// fallback picker (Safari, Firefox) has no handle, so Save must not pretend to
// write it to disk.
export function hasFileHandle() { return currentFileHandle !== null; }

export async function openExample() {
  return { path: '', content: exampleContent };
}

export async function downloadHtml(content, suggestedName) {
  downloadBlob(content, suggestedName, 'text/html');
  return suggestedName;
}

export async function downloadDocx(blob, suggestedName) {
  downloadBlob(blob, suggestedName, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  return suggestedName;
}

/**
 * Counts the decoded octets in a non-base64 data URI payload without building
 * a second string or byte array.
 *
 * @param {string} payload
 * @returns {number}
 */
function dataUriDecodedBytes(payload) {
  let bytes = 0;
  for (let i = 0; i < payload.length;) {
    if (payload.charCodeAt(i) === 0x25) {
      const escaped = payload.slice(i + 1, i + 3);
      if (!/^[\da-f]{2}$/i.test(escaped)) throw new URIError('Malformed data URI escape.');
      bytes++;
      i += 3;
      continue;
    }
    const point = payload.codePointAt(i) ?? 0;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    i += point > 0xffff ? 2 : 1;
  }
  return bytes;
}

/**
 * Loads an image for the DOCX export and returns it as PNG bytes with its size
 * in pixels. An SVG source (a rendered diagram) is drawn at twice its size.
 * Null when the image cannot load, or when the browser taints the canvas (an
 * image from another origin without CORS).
 *
 * @param {{src: string, byteLength?: number} | {svg: string}} source
 * @returns {Promise<{data: Uint8Array, type: 'png', width: number, height: number}|null>}
 */
export async function loadImageForDocx(source) {
  let url = '';
  let revoke = false;
  try {
    if ('svg' in source) {
      assertSvgBytes(utf8Bytes(source.svg));
      let markup = source.svg;
      if (!/<svg[^>]*\sxmlns=/.test(markup)) markup = markup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      assertSvgBytes(utf8Bytes(markup));
      url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
      revoke = true;
    } else {
      if (source.byteLength !== undefined) assertImageBlobBytes(source.byteLength);
      url = source.src;
      if (/^data:/i.test(url)) {
        const comma = url.indexOf(',');
        if (comma < 0) throw new URIError('Malformed data URI.');
        const metadata = url.slice(0, comma);
        const payload = url.slice(comma + 1);
        if (/;base64$/i.test(metadata)) {
          const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
          assertImageDataBytes(Math.floor(payload.length * 3 / 4) - padding);
        } else {
          assertImageDataBytes(utf8Bytes(payload));
          assertImageDataBytes(dataUriDecodedBytes(payload));
        }
      }
    }
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const scale = 'svg' in source ? 2 : 1;
    const width = img.naturalWidth || 300;
    const height = img.naturalHeight || 150;
    assertImageDimensions(width, height);
    const canvasWidth = width * scale;
    const canvasHeight = height * scale;
    assertImageDimensions(canvasWidth, canvasHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    /** @type {Blob|null} */
    const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) return null;
    assertDocxPngBytes(png.size);
    return { data: new Uint8Array(await png.arrayBuffer()), type: 'png', width, height };
  } catch (_) {
    return null;
  } finally {
    if (revoke) URL.revokeObjectURL(url);
  }
}

export async function downloadMarkdown(content, suggestedName) {
  downloadBlob(content, suggestedName, 'text/markdown');
  return suggestedName;
}

// ==========================
//  Recents (Chromium only — handles are structured-cloneable into IndexedDB)
// ==========================

export async function addRecent(filePath) {
  if (!currentFileHandle) return;
  try {
    const recents = (await idbGet('recents')) || [];
    const next = [
      { name: filePath, handle: currentFileHandle, lastOpened: Date.now() },
      ...recents.filter((r) => r.name !== filePath),
    ].slice(0, 10);
    await idbSet('recents', next);
  } catch (_) {
    // Recents are a convenience: losing one must never fail the open/save
    // that triggered it, nor surface as an unhandled rejection.
  }
}

export async function getRecents() {
  try {
    return (await idbGet('recents')) || [];
  } catch (_) {
    return [];
  }
}

// Reconnects a stored recent — requestPermission needs the click that
// triggered this call, so callers must invoke it directly from a click
// handler, not after an intervening await. Returns null when the file is
// gone or permission was declined, and drops the dead entry so the menu
// stops offering a row that can never open.
export async function openRecent(entry) {
  const forget = async () => {
    try {
      const recents = (await idbGet('recents')) || [];
      await idbSet('recents', recents.filter((r) => r.name !== entry.name));
    } catch (_) {}
  };
  try {
    const granted = await entry.handle.requestPermission({ mode: 'readwrite' });
    if (granted !== 'granted') {
      await forget();
      return null;
    }
    const file = await entry.handle.getFile();
    const content = await file.text();
    return { path: file.name, content, handle: entry.handle };
  } catch (_) {
    // Revoked permission, a moved file, or a handle the browser no longer
    // accepts — all of them mean this row is finished.
    await forget();
    return null;
  }
}

// ==========================
//  Documents kept in this browser (IndexedDB)
//  {id, title, content, created, updated} — the only save target on
//  browsers without the File System Access API, and a drafts shelf on
//  the others. Newest first.
// ==========================

export async function listDocuments() {
  try {
    const raw = (await idbGet('documents')) || [];
    return raw.map((d) => ({
      id: d.id,
      title: d.title,
      created: d.created,
      updated: d.updated,
    }));
  } catch (_) {
    return [];
  }
}

export async function getDocument(id) {
  const meta = (await listDocuments()).find((d) => d.id === id);
  if (!meta) return null;
  let content = null;
  try {
    content = await idbGet(DOC_CONTENT_PREFIX + id);
  } catch (_) {}

  if (content === null) {
    try {
      const raw = (await idbGet('documents')) || [];
      const legacy = raw.find((d) => d.id === id);
      if (legacy && legacy.content !== undefined) {
        content = legacy.content;
        idbSet(DOC_CONTENT_PREFIX + id, content).catch(() => {});
      }
    } catch (_) {}
  }
  return { ...meta, content: content ?? '' };
}

export async function putDocument({ id, title, content }) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    // One transaction for the text and the index: a failure in either must
    // not leave content that no document points at.
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const docsRequest = store.get('documents');
    /** @type {any} */
    let result = null;
    docsRequest.onerror = () => reject(docsRequest.error);
    docsRequest.onsuccess = () => {
      try {
        const raw = docsRequest.result || [];
        const now = Date.now();
        const existing = id ? raw.find((d) => d.id === id) : null;
        const docId = existing ? existing.id : (crypto.randomUUID ? crypto.randomUUID() : String(now) + Math.random().toString(16).slice(2));
        const docMeta = {
          id: docId,
          title,
          created: existing ? existing.created : now,
          updated: now,
        };
        store.put(content, DOC_CONTENT_PREFIX + docId);
        const next = [
          docMeta,
          ...raw.filter((d) => d.id !== docId).map((d) => ({
            id: d.id,
            title: d.title,
            created: d.created,
            updated: d.updated,
          })),
        ];
        store.put(next, 'documents');
        result = { ...docMeta, content };
      } catch (err) {
        try { tx.abort(); } catch (_) {}
        reject(err);
      }
    };
    tx.oncomplete = () => resolve(result);
    // `tx.error` is null for an aborted-but-clean transaction, so give the
    // caller a real Error instead of rejecting with undefined.
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function deleteDocument(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const docsRequest = store.get('documents');
    docsRequest.onerror = () => reject(docsRequest.error || new Error('IndexedDB read failed'));
    docsRequest.onsuccess = () => {
      try {
        const raw = docsRequest.result || [];
        store.delete(DOC_CONTENT_PREFIX + id);
        store.put(raw.filter((d) => d.id !== id), 'documents');
      } catch (err) {
        try { tx.abort(); } catch (_) {}
        reject(err);
      }
    };
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

// ==========================
//  Citation files (.bib and .csl) kept in this browser
//  Key `citation-file:<name>`. A record is {name, kind, text, handle?,
//  encodingNote?, saved}. Listing and storage failures are contained.
//  Picker imports reject with ImportLimitError when a configured limit fails.
// ==========================

const CITATION_PREFIX = 'citation-file:';
const CITATION_FILE = /\.(bib|csl)$/i;
const CITATION_TYPES = { description: 'Citation files', accept: { 'text/plain': ['.bib', '.csl'] } };

/**
 * Decodes the bytes of a citation file. UTF-8 first, then windows-1252.
 * A BOM is removed.
 *
 * @param {ArrayBuffer|Uint8Array} bytes
 * @returns {{text: string, encodingNote: boolean}}
 */
export function decodeCitationBytes(bytes) {
  let text;
  let encodingNote = false;
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length >= 2 && ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff))) {
    const text16 = new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b);
    return { text: text16.charCodeAt(0) === 0xfeff ? text16.slice(1) : text16, encodingNote: false };
  }
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (_) {
    text = new TextDecoder('windows-1252').decode(bytes);
    encodingNote = true;
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return { text, encodingNote };
}

/** @param {string} name @returns {'bib'|'csl'|null} */
function citationKind(name) {
  const m = CITATION_FILE.exec(name);
  return m ? /** @type {'bib'|'csl'} */ (m[1].toLowerCase()) : null;
}

/** @param {File} file */
async function readCitationFile(file) {
  if (Number.isFinite(file.size)) assertCitationFileBytes(file.name, file.size);
  const decoded = decodeCitationBytes(await file.arrayBuffer());
  assertCitationFileBytes(file.name, utf8Bytes(decoded.text));
  return decoded;
}

/**
 * @returns {Promise<{name: string, kind: 'bib'|'csl', text: string, handle?: any, encodingNote?: boolean, saved: number}[]>}
 */
export async function listCitationFiles() {
  try {
    const all = await idbValuesWithPrefix(CITATION_PREFIX);
    return all
      .filter((r) => (
        r
        && typeof r.name === 'string'
        && typeof r.text === 'string'
        && utf8Bytes(r.text) <= IMPORT_LIMITS.citationFileBytes
      ))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (_) {
    return [];
  }
}

/**
 * Stores one citation in a single transaction. The transaction reads the
 * current library before checking capacity and writing, so concurrent saves
 * cannot both consume the same remaining space.
 *
 * @param {{name: string, kind: 'bib'|'csl', text: string, handle?: any, encodingNote?: boolean}} file
 * @returns {Promise<void>}
 */
async function storeCitationFile({ name, kind, text, handle, encodingNote }) {
  assertCitationFileBytes(name, utf8Bytes(text));
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.getAll(IDBKeyRange.bound(CITATION_PREFIX, CITATION_PREFIX + '\uffff'));
    /** @type {unknown} */
    let failure = null;
    req.onsuccess = () => {
      try {
        const all = req.result ?? [];
        const lower = name.toLowerCase();
        const otherBytes = all.reduce((total, old) => {
          if (
            !old
            || typeof old.name !== 'string'
            || old.name.toLowerCase() === lower
            || typeof old.text !== 'string'
          ) return total;
          return total + utf8Bytes(old.text);
        }, 0);
        assertCitationLibraryBytes(otherBytes + utf8Bytes(text));

        /** @type {any} */
        const record = { name, kind, text, saved: Date.now() };
        if (handle) record.handle = handle;
        if (encodingNote) record.encodingNote = true;
        try {
          store.put(record, CITATION_PREFIX + name);
        } catch (err) {
          // A handle the browser cannot clone: keep the text without it.
          if (!handle) throw err;
          delete record.handle;
          store.put(record, CITATION_PREFIX + name);
        }
        // Keep case-insensitive replacement atomic with the new write.
        for (const old of all) {
          if (
            old
            && typeof old.name === 'string'
            && old.name !== name
            && old.name.toLowerCase() === lower
          ) store.delete(CITATION_PREFIX + old.name);
        }
      } catch (err) {
        failure = err;
        tx.abort();
      }
    };
    req.onerror = () => {
      failure = req.error || new Error('Citation library read failed');
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(failure || tx.error || new Error('Citation library write failed'));
    tx.onabort = () => reject(failure || tx.error || new Error('Citation library write aborted'));
  });
}

/**
 * Import callers preserve limit errors while containing ordinary storage errors.
 *
 * @param {{name: string, kind: 'bib'|'csl', text: string, handle?: any, encodingNote?: boolean}} file
 * @returns {Promise<boolean>}
 */
async function saveImportedCitationFile(file) {
  try {
    await storeCitationFile(file);
    return true;
  } catch (err) {
    if (err instanceof ImportLimitError) throw err;
    return false;
  }
}

/**
 * @param {{name: string, kind: 'bib'|'csl', text: string, handle?: any, encodingNote?: boolean}} file
 * @returns {Promise<boolean>} false when storage fails or an import limit is reached
 * Import callers surface limit failures as ImportLimitError; this public API returns false.
 */
export async function saveCitationFile({ name, kind, text, handle, encodingNote }) {
  try {
    await storeCitationFile({ name, kind, text, handle, encodingNote });
    return true;
  } catch (_) {
    return false;
  }
}

/** @param {string} name @returns {Promise<boolean>} */
export async function deleteCitationFile(name) {
  try {
    await idbDelete(CITATION_PREFIX + name);
    return true;
  } catch (_) {
    return false;
  }
}

// Reads the stored handles again. It never asks for permission: a handle
// without granted read permission is skipped. Returns the changed names.
export async function refreshCitationFiles() {
  /** @type {string[]} */
  const changed = [];
  for (const rec of await listCitationFiles()) {
    if (!rec.handle) continue;
    try {
      if ((await rec.handle.queryPermission({ mode: 'read' })) !== 'granted') continue;
      const { text, encodingNote } = await readCitationFile(await rec.handle.getFile());
      if (text === rec.text) continue;
      const saved = await saveCitationFile({ name: rec.name, kind: rec.kind, text, handle: rec.handle, encodingNote });
      if (saved) changed.push(rec.name);
    } catch (_) {
      // A moved or deleted file: keep the stored copy.
    }
  }
  return changed;
}

/**
 * Lets the user pick a .bib or .csl file and stores it.
 * @returns {Promise<{name: string, kind: 'bib'|'csl', text: string, encodingNote: boolean, stored: boolean}|null>}
 *   null on cancel, wrong type, or ordinary picker/read failure. Rejects with ImportLimitError
 *   when file or library limits fail. stored is false when storage fails.
 */
export async function pickCitationFile() {
  try {
    /** @type {any} */
    let handle = null;
    /** @type {File|null} */
    let file = null;
    if (hasFileSystemAccess) {
      try {
        [handle] = await window.showOpenFilePicker({ types: [CITATION_TYPES] });
      } catch (err) {
        if (err?.name === 'AbortError') return null;
        throw err;
      }
      file = await handle.getFile();
    } else {
      file = await new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.bib,.csl';
        input.style.display = 'none';
        const done = (/** @type {File|null} */ f) => { input.remove(); resolve(f); };
        input.addEventListener('change', () => done(input.files?.[0] ?? null));
        input.addEventListener('cancel', () => done(null));
        document.body.appendChild(input);
        input.click();
      });
    }
    if (!file) return null;
    const kind = citationKind(file.name);
    if (!kind) return null;
    const { text, encodingNote } = await readCitationFile(file);
    const stored = await saveImportedCitationFile({ name: file.name, kind, text, handle, encodingNote });
    return { name: file.name, kind, text, encodingNote, stored };
  } catch (err) {
    if (err instanceof ImportLimitError) throw err;
    return null;
  }
}

// ==========================
//  Scratch (crash recovery)
// ==========================

function createScratchClientId() {
  const crypto = window.crypto;
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function scratchClientIdFromWindowName(name) {
  const markerAt = name.lastIndexOf(SCRATCH_WINDOW_NAME_MARKER);
  if (markerAt === -1) return null;
  const clientId = name.slice(markerAt + SCRATCH_WINDOW_NAME_MARKER.length);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId)
    ? clientId
    : null;
}

function storeScratchClientIdInWindowName(page, clientId) {
  const name = typeof page.name === 'string' ? page.name : '';
  const markerAt = name.lastIndexOf(SCRATCH_WINDOW_NAME_MARKER);
  const existingClientId = scratchClientIdFromWindowName(name);
  const unrelatedName = existingClientId ? name.slice(0, markerAt) : name;
  page.name = unrelatedName + SCRATCH_WINDOW_NAME_MARKER + clientId;
}

function scratchClientId() {
  const page = window;
  const activeClientId = scratchClientIds.get(page);
  if (activeClientId) return activeClientId;

  let storage;
  try {
    storage = page.sessionStorage;
    const storedClientId = storage.getItem(SCRATCH_CLIENT_STORAGE_KEY);
    const namedClientId = scratchClientIdFromWindowName(page.name || '');
    if (namedClientId) {
      if (storedClientId !== namedClientId) {
        try {
          storage.setItem(SCRATCH_CLIENT_STORAGE_KEY, namedClientId);
        } catch (_) {
          const clientId = createScratchClientId();
          scratchClientIds.set(page, clientId);
          return clientId;
        }
      }
      scratchClientIds.set(page, namedClientId);
      return namedClientId;
    }

    const copiedFromOpener = Boolean(page.opener && storedClientId);
    const clientId = storedClientId && !copiedFromOpener ? storedClientId : createScratchClientId();
    if (clientId !== storedClientId) storage.setItem(SCRATCH_CLIENT_STORAGE_KEY, clientId);
    storeScratchClientIdInWindowName(page, clientId);
    scratchClientIds.set(page, clientId);
    return clientId;
  } catch (_) {
    const clientId = createScratchClientId();
    scratchClientIds.set(page, clientId);
    return clientId;
  }
}

async function moveLegacyScratch(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.get(LEGACY_SCRATCH_KEY);
    let scratch = null;
    req.onsuccess = () => {
      scratch = req.result ?? null;
      if (scratch !== null) {
        store.put(scratch, key);
        store.delete(LEGACY_SCRATCH_KEY);
      }
    };
    tx.oncomplete = () => resolve(scratch);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB scratch migration failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB scratch migration aborted'));
  });
}

export async function saveScratch(content, currentFile, clientId = scratchClientId()) {
  await idbSet(`scratch:${clientId}`, { content, current_file: currentFile });
}
export async function readScratch(clientId = scratchClientId()) {
  try {
    const key = `scratch:${clientId}`;
    const scratch = await idbGet(key);
    return scratch ?? await moveLegacyScratch(key);
  } catch (_) {
    return null;
  }
}
export async function clearScratch(clientId = scratchClientId()) {
  await idbDelete(`scratch:${clientId}`);
}

// ==========================
//  Installed app: files opened from the OS, offline shell
// ==========================

// When the PWA is registered as a handler for .md files (manifest
// file_handlers), the OS hands them over through launchQueue.
export function initLaunchQueue(onFile, onFail) {
  const queue = window.launchQueue;
  if (!queue) return;
  queue.setConsumer(async (params) => {
    for (const handle of params.files || []) {
      try {
        const payload = await openHandle(handle);
        if (payload) onFile(payload);
      } catch (err) {
        if (onFail) onFail(err);
      }
    }
  });
}

export function registerServiceWorker(onUpdateReady) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // Versioned URL: the CDN in front of the site caches .js for a year, so
  // a bare sw.js would keep serving the previous release's worker. A new
  // URL per version is a new cache key; same scope, so it replaces the
  // old registration.
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js?v=${encodeURIComponent(pkgVersion)}`).then((reg) => {
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) onUpdateReady?.();
      });
    });
  }).catch(() => {});
}

// ==========================
//  Drag-and-drop to open
// ==========================

export function initDragDrop(onFile, onFail, onCitationFile) {
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', async (e) => {
    e.preventDefault(); // otherwise the browser navigates the tab to the file
    const item = e.dataTransfer?.items?.[0];
    try {
      const first = e.dataTransfer?.files?.[0];
      // A .bib or .csl file goes to the citation store. A document keeps its path.
      if (first && citationKind(first.name) && onCitationFile) {
        const kind = /** @type {'bib'|'csl'} */ (citationKind(first.name));
        /** @type {any} */
        let handle = null;
        if (item?.kind === 'file' && item.getAsFileSystemHandle) {
          try { handle = await item.getAsFileSystemHandle(); } catch (_) {}
          if (handle && handle.kind !== 'file') handle = null;
        }
        const { text, encodingNote } = await readCitationFile(handle ? await handle.getFile() : first);
        const stored = await saveImportedCitationFile({ name: first.name, kind, text, handle, encodingNote });
        onCitationFile({ name: first.name, kind, text, encodingNote, stored });
        return;
      }
      if (item?.kind === 'file' && item.getAsFileSystemHandle) {
        const payload = await openHandle(await item.getAsFileSystemHandle());
        if (payload) onFile(payload);
        return;
      }
      const file = first;
      if (!file || !OPENABLE.test(file.name)) return;
      onFile({ path: file.name, content: await file.text(), handle: null });
    } catch (err) { if (onFail) onFail(err); }
  });
}
