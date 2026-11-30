// Alat bantu: tulis teks hasil ekstraksi ke file .txt untuk dicek manual.
// Pemakaian: node tests/dump-text.mjs dokumen.pdf keluaran.txt
import { readFile, writeFile } from 'node:fs/promises';
import { loadPdfNode } from './node-pdf.mjs';
import { extractPages } from '../js/pdf-text.js';

const [, , input, output] = process.argv;
const doc = await loadPdfNode(input);
const pages = await extractPages(doc);
await writeFile(output, pages.map((l, i) => `=== Halaman ${i + 1}\n` + l.join('\n')).join('\n'));
if (process.argv[4] === '--columns') await writeFile(output.replace(/\.txt$/, '') + '.cols.txt', pages.columns.map((c, i) => `=== Halaman ${i + 1} kiri\n${c.left.join('\n')}\n=== Halaman ${i + 1} kanan\n${c.right.join('\n')}`).join('\n'));
console.log(`${pages.length} halaman ditulis ke ${output}`);
