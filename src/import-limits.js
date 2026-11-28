const MIB = 1_048_576;

export const IMPORT_LIMITS = Object.freeze({
  citationFileBytes: 8 * MIB,
  citationLibraryBytes: 32 * MIB,
  svgBytes: 2 * MIB,
  imageDataBytes: 8 * MIB,
  imageBlobBytes: 25 * MIB,
  imageDimension: 4096,
  imagePixels: 16_777_216,
  docxPngBytes: 16 * MIB,
});

export class ImportLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ImportLimitError';
  }
}

/**
 * @param {string} text
 * @returns {number}
 */
export function utf8Bytes(text) {
  return new TextEncoder().encode(text).byteLength;
}

/**
 * @param {string} label
 * @param {number} bytes
 * @param {number} limit
 */
function assertBytes(label, bytes, limit) {
  if (!Number.isFinite(bytes) || bytes < 0 || bytes > limit) {
    throw new ImportLimitError(`${label} exceeds the ${limit / MIB} MiB limit.`);
  }
}

/**
 * @param {string} name
 * @param {number} bytes
 * @returns {void}
 */
export function assertCitationFileBytes(name, bytes) {
  assertBytes(`Citation file "${name}"`, bytes, IMPORT_LIMITS.citationFileBytes);
}

/**
 * @param {number} bytes
 * @returns {void}
 */
export function assertCitationLibraryBytes(bytes) {
  assertBytes('Citation library', bytes, IMPORT_LIMITS.citationLibraryBytes);
}

/**
 * @param {number} bytes
 * @returns {void}
 */
export function assertSvgBytes(bytes) {
  assertBytes('SVG image', bytes, IMPORT_LIMITS.svgBytes);
}

/**
 * @param {number} bytes
 * @returns {void}
 */
export function assertImageDataBytes(bytes) {
  assertBytes('Image data', bytes, IMPORT_LIMITS.imageDataBytes);
}

/**
 * @param {number} bytes
 * @returns {void}
 */
export function assertImageBlobBytes(bytes) {
  assertBytes('Image blob', bytes, IMPORT_LIMITS.imageBlobBytes);
}

/**
 * @param {number} width
 * @param {number} height
 * @returns {void}
 */
export function assertImageDimensions(width, height) {
  if (
    !Number.isFinite(width)
    || !Number.isFinite(height)
    || !Number.isInteger(width)
    || !Number.isInteger(height)
    || width < 0
    || height < 0
    || width > IMPORT_LIMITS.imageDimension
    || height > IMPORT_LIMITS.imageDimension
    || (width !== 0 && height > Math.floor(IMPORT_LIMITS.imagePixels / width))
  ) {
    throw new ImportLimitError(
      `Image dimensions exceed the ${IMPORT_LIMITS.imageDimension} px or ${IMPORT_LIMITS.imagePixels.toLocaleString('en-US')} pixel limit.`,
    );
  }
}

/**
 * @param {number} bytes
 * @returns {void}
 */
export function assertDocxPngBytes(bytes) {
  assertBytes('DOCX PNG image', bytes, IMPORT_LIMITS.docxPngBytes);
}
