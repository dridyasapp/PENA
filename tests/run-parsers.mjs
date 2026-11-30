// Uji parser dengan PDF asli. Dokumen perusahaan TIDAK disimpan di repo.
// Pemakaian: cd tests && npm install pdfjs-dist@4.10.38 && node run-parsers.mjs file1.pdf file2.pdf ...
import { loadPdfNode } from './node-pdf.mjs';
import { extractPages } from '../js/pdf-text.js';
import { analyzeDocument } from '../js/parsers/detect.js';

const files = process.argv.slice(2);
if (!files.length) { console.log('Berikan path PDF sebagai argumen.'); process.exit(1); }
for (const f of files) {
  const doc = await loadPdfNode(f);
  const pages = await extractPages(doc);
  const r = analyzeDocument(pages);
  console.log('\n====', f.split('/').pop(), '→', r.type, r.label || '');
  if (r.type === 'sustainalytics') {
    console.log(`  Edisi ${r.editionYear} · data FY${r.dataFY} · skor ${r.score} ${r.category} · ${r.meis.length} MEI · ${r.meis.reduce((a, m) => a + m.indicators.length, 0)} indikator`);
  } else if (r.type === 'sr') {
    console.log(`  Tahun ${r.year}`);
    console.log(JSON.stringify(r.metrics, null, 1));
  } else console.log(JSON.stringify(r, null, 1).slice(0, 800));
  for (const w of r.warnings || []) console.log('  ! ' + w);
}
