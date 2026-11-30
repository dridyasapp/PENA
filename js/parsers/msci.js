// Parser laporan MSCI ESG Rating perusahaan.
// Catatan: belum diuji dengan laporan MSCI asli. Pola dibuat longgar, dan semua hasil
// wajib dicek di langkah "Cek hasil ekstraksi". Data juga bisa diisi manual.

const LETTERS = ['AAA', 'AA', 'A', 'BBB', 'BB', 'B', 'CCC'];

export function isMsciMethodology(pages) {
  const head = pages.slice(0, 2).map((l) => l.join(' ')).join(' ');
  return /MSCI/i.test(head) && /ESG Ratings\s+Methodology|METHODOLOGY DOCUMENT/i.test(head);
}

export function isMsciReport(pages) {
  if (isMsciMethodology(pages)) return false;
  const head = pages.slice(0, 4).map((l) => l.join(' ')).join(' ');
  return /MSCI/i.test(head) && /(ESG Rating|Industry[- ]Adjusted|Key Issue)/i.test(head);
}

export function parseMsci(pages) {
  const warnings = ['Format laporan MSCI belum pernah diuji dengan dokumen asli. Cek semua angka di tabel ekstraksi.'];
  const text = pages.map((l) => l.join('\n')).join('\n');
  const r = { type: 'msci', warnings, keyIssues: [] };
  const letter = /(?:MSCI\s+)?ESG\s+Rating\s*[:\-]?\s*(AAA|AA|A|BBB|BB|B|CCC)\b/.exec(text) || /\bRating\s*[:\-]\s*(AAA|AA|A|BBB|BB|B|CCC)\b/.exec(text);
  if (letter) r.letter = letter[1]; else warnings.push('Huruf rating tidak terbaca.');
  const ias = /Industry[- ]Adjusted(?: ESG)? Score\s*[:\-]?\s*(\d{1,2}(?:\.\d+)?)/i.exec(text);
  if (ias) r.ias = +ias[1]; else warnings.push('Industry-Adjusted Score (IAS) tidak terbaca.');
  const wakis = /Weighted[- ]Average Key Issue Score\s*[:\-]?\s*(\d{1,2}(?:\.\d+)?)/i.exec(text) || /\bWAKIS\s*[:\-]?\s*(\d{1,2}(?:\.\d+)?)/.exec(text);
  if (wakis) r.wakis = +wakis[1];
  const date = /(?:Rating Action Date|Last Rating Action|Rating Date|Last Updated?)\s*[:\-]?\s*([A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [A-Za-z]{3,9} \d{4}|\d{4}-\d{2}-\d{2})/i.exec(text);
  if (date) r.ratingDate = date[1];
  const yearM = /(20\d{2})/.exec(r.ratingDate || '');
  if (yearM) r.year = +yearM[1];
  else {
    const counts = {};
    for (const m of text.matchAll(/\b(20[2-4]\d)\b/g)) counts[m[1]] = (counts[m[1]] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    r.year = top ? +top[0] : null;
    warnings.push('Tahun rating ditebak dari tahun yang paling sering muncul. Pastikan benar.');
  }
  for (const pillar of ['Environmental', 'Social', 'Governance']) {
    const m = new RegExp(pillar + '\\s+Pillar(?: Score)?\\s*[:\\-]?\\s*(\\d{1,2}(?:\\.\\d+)?)', 'i').exec(text);
    if (m) r[pillar.toLowerCase() + 'Pillar'] = +m[1];
  }
  const kiRe = /^([A-Z][A-Za-z&,'’\- ]{3,60}?)\s{2,}(\d{1,2}(?:\.\d+)?)\s*%\s{2,}(\d{1,2}(?:\.\d+)?)(?:\s|$)/;
  for (const l of text.split('\n')) {
    const m = kiRe.exec(l.trim());
    if (m && +m[2] <= 60 && +m[3] <= 10) r.keyIssues.push({ name: m[1].trim(), weight: +m[2], score: +m[3] });
  }
  if (!r.keyIssues.length) warnings.push('Tabel key issue (bobot dan skor) tidak terbaca. Isi manual bila perlu.');
  if (r.letter && !LETTERS.includes(r.letter)) delete r.letter;
  return r;
}
