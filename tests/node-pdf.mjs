// Memuat PDF di Node memakai pdfjs-dist (npm install pdfjs-dist@4.10.38 di folder tests).
import { readFile } from 'node:fs/promises';

export async function loadPdfNode(path) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(await readFile(path));
  return pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
}
