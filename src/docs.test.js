import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import { FAMILY_ORDER } from './palettes.js';

// The landing page is hand-written and hand-cache-busted, which is exactly how
// it has broken before: a reference to a file that moved, a ?v= that stopped
// matching, a font that never shipped. These checks are cheap and read-only.
const root = fileURLToPath(new URL('..', import.meta.url));
const docs = join(root, 'docs');
const html = readFileSync(join(docs, 'index.html'), 'utf8');
const css = readFileSync(join(docs, 'style.css'), 'utf8');

describe('landing page references', () => {
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  const local = refs.filter((ref) =>
    !/^(https?:|mailto:|#)/.test(ref) && !ref.startsWith('/app/')
  );

  it('every local file it references exists', () => {
    for (const ref of local) {
      const path = ref.split('?')[0];
      const file = join(docs, path);
      expect(existsSync(file), `${ref} -> docs/${path}`).toBe(true);
    }
  });

  it('every local stylesheet or script is cache-busted with a version', () => {
    for (const ref of local) {
      if (!['.css', '.js'].includes(extname(ref.split('?')[0]))) continue;
      expect(ref, ref).toMatch(/\?v=\d+\.\d+\.\d+$/);
    }
  });

  it('the social card is referenced and exists', () => {
    expect(html).toMatch(/og:image" content="[^"]*assets\/og\.png\?v=\d+\.\d+\.\d+"/);
    expect(existsSync(join(docs, 'assets/og.png'))).toBe(true);
  });
});

describe('landing page fonts', () => {
  // The landing page imports the shared design, which declares its own
  // self-hosted faces. No hosted font service is involved.
  const importRef = css.match(/@import url\("(\/vendor\/[^"?]+)(?:\?[^"]*)?"\)/);

  it('imports the shared design layer', () => {
    expect(importRef).not.toBeNull();
    expect(existsSync(join(root, importRef[1].replace('/vendor/', 'vendor/')))).toBe(true);
    expect(css).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/);
  });

  // index.css of the package pulls its parts in with plain relative @imports,
  // which no ?v= can reach. The landing page imports the same parts itself, in
  // the same order, each cache-busted, so a design fix is a new URL at release.
  it('imports each part of the shared layer, in order, with a version', () => {
    const index = readFileSync(join(root, 'vendor/tryworks-design/css/index.css'), 'utf8');
    const parts = [...index.matchAll(/@import url\("([^"]+)"\)/g)].map((m) => m[1]);
    const imports = [...css.matchAll(/@import url\("([^"]+)"\)/g)].map((m) => m[1]);
    expect(imports.map((ref) => ref.split('?')[0]))
      .toEqual(parts.map((part) => `/vendor/tryworks-design/css/${part}`));
    for (const ref of imports) expect(ref, ref).toMatch(/\?v=\d+\.\d+\.\d+$/);
  });

  it('every face the shared layer declares ships with the vendor copy', () => {
    const tokens = readFileSync(join(root, 'vendor/tryworks-design/css/tokens.css'), 'utf8');
    const urls = [...tokens.matchAll(/url\("\.\.\/fonts\/([^"]+)"\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThanOrEqual(4);
    for (const url of urls) {
      expect(existsSync(join(root, 'vendor/tryworks-design/fonts', url)), url).toBe(true);
    }
  });
});

describe('landing page colour cards', () => {
  const cards = [...html.matchAll(/class="binding" href="\/app\/\?theme=([a-z]+)"/g)].map((m) => m[1]);

  it('offers exactly the families the editor ships', () => {
    expect(cards).toHaveLength(FAMILY_ORDER.length);
    expect([...cards].sort()).toEqual([...FAMILY_ORDER].sort());
  });

  it('gives every card an accessible name', () => {
    const labels = [...html.matchAll(/class="binding"[^>]*aria-label="Open the editor in ([^"]+)"/g)];
    expect(labels).toHaveLength(FAMILY_ORDER.length);
  });
});

describe('landing page version', () => {
  it('shows the version in package.json', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(html).toContain(`· v${pkg.version} ·`);
  });
});
