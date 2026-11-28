import { describe, expect, it } from 'vitest';
import {
  IMPORT_LIMITS,
  ImportLimitError,
  assertCitationFileBytes,
  assertCitationLibraryBytes,
  assertDocxPngBytes,
  assertImageBlobBytes,
  assertImageDataBytes,
  assertImageDimensions,
  assertSvgBytes,
  utf8Bytes,
} from './import-limits.js';

describe('import limits', () => {
  it('publishes the central byte and image limits', () => {
    expect(IMPORT_LIMITS).toEqual({
      citationFileBytes: 8 * 1_048_576,
      citationLibraryBytes: 32 * 1_048_576,
      svgBytes: 2 * 1_048_576,
      imageDataBytes: 8 * 1_048_576,
      imageBlobBytes: 25 * 1_048_576,
      imageDimension: 4096,
      imagePixels: 16_777_216,
      docxPngBytes: 16 * 1_048_576,
    });
  });

  it('counts UTF-8 bytes rather than JavaScript characters', () => {
    expect(utf8Bytes('ção')).toBe(5);
    expect(utf8Bytes('cão')).toBe(4);
  });

  it.each([
    ['citation files', 8 * 1_048_576, (bytes) => assertCitationFileBytes('refs.bib', bytes)],
    ['citation libraries', 32 * 1_048_576, assertCitationLibraryBytes],
    ['SVG files', 2 * 1_048_576, assertSvgBytes],
    ['image data', 8 * 1_048_576, assertImageDataBytes],
    ['image blobs', 25 * 1_048_576, assertImageBlobBytes],
    ['DOCX PNG images', 16 * 1_048_576, assertDocxPngBytes],
  ])('accepts the exact %s byte limit and rejects one byte more', (_name, limit, assertBytes) => {
    expect(() => assertBytes(limit)).not.toThrow();
    expect(() => assertBytes(limit + 1)).toThrow(ImportLimitError);
    expect(() => assertBytes(limit + 1)).toThrow(`${limit / 1_048_576} MiB`);
  });

  it.each([
    ['citation files', (bytes) => assertCitationFileBytes('refs.bib', bytes)],
    ['citation libraries', assertCitationLibraryBytes],
    ['SVG files', assertSvgBytes],
    ['image data', assertImageDataBytes],
    ['image blobs', assertImageBlobBytes],
    ['DOCX PNG images', assertDocxPngBytes],
  ].flatMap(([assertionName, assertBytes]) => [
    ['NaN', Number.NaN],
    ['positive infinity', Number.POSITIVE_INFINITY],
    ['negative one', -1],
    ['negative infinity', Number.NEGATIVE_INFINITY],
  ].map(([invalidName, bytes]) => [assertionName, invalidName, assertBytes, bytes])))(
    'rejects %s byte counts of %s with ImportLimitError',
    (_assertionName, _invalidName, assertBytes, bytes) => {
      expect(() => assertBytes(bytes)).toThrow(ImportLimitError);
    },
  );

  it('includes the citation filename in an over-limit error', () => {
    try {
      assertCitationFileBytes('references.bib', 8 * 1_048_576 + 1);
      throw new Error('Expected the citation file limit to reject the file.');
    } catch (error) {
      expect(error).toBeInstanceOf(ImportLimitError);
      expect(error.name).toBe('ImportLimitError');
      expect(error.message).toMatch(/references\.bib/);
    }
  });

  it('accepts the maximum image dimensions and rejects either exceeded edge', () => {
    expect(() => assertImageDimensions(4096, 4096)).not.toThrow();
    expect(() => assertImageDimensions(4097, 1)).toThrow(ImportLimitError);
    expect(() => assertImageDimensions(4096, 4097)).toThrow(ImportLimitError);
  });

  it.each([
    [Number.POSITIVE_INFINITY, 1],
    [1, Number.NaN],
    [-1, 1],
    [1, -1],
  ])('rejects invalid image dimensions %s x %s', (width, height) => {
    expect(() => assertImageDimensions(width, height)).toThrow(ImportLimitError);
  });
});
