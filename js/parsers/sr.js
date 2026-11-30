// Parser Sustainability Report: tahun pelaporan, data kuantitatif penting, dan pencarian kutipan.
// Laporan Pertamina dua bahasa (Indonesia | Inggris) dalam satu baris, jadi pola ditulis untuk keduanya.

const toNum = (s) => parseFloat(String(s).replace(/\s/g, '').replace(/,(\d{1,2})$/, '.$1').replace(/,/g, ''));

export function isSustainabilityReport(pages) {
  const head = pages.slice(0, 6).map((l) => l.join(' ')).join(' ');
  return /(Sustainability Report|Laporan Keberlanjutan)/i.test(head) && pages.length > 30;
}

export function detectReportYear(pages) {
  const text = pages.slice(0, 40).map((l) => l.join('\n')).join('\n');
  let m = /January 1 (?:up )?to December 31,? (20\d{2})/i.exec(text) || /1 Januari (?:sampai|hingga|–|-) ?31 Desember (20\d{2})/i.exec(text);
  if (m) return +m[1];
  m = /period of\s+January 1[\s\S]{0,40}?(20\d{2})/i.exec(text) || /periode 1 Januari[\s\S]{0,40}?(20\d{2})/i.exec(text);
  if (m) return +m[1];
  const counts = {};
  for (const mm of text.matchAll(/(?:Sustainability Report|Laporan Keberlanjutan) (20\d{2})/gi)) counts[mm[1]] = (counts[mm[1]] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return top ? +top[0] : null;
}

/** Baris-baris dokumen dengan nomor halaman PDF. */
function flat(pages) {
  const out = [];
  pages.forEach((lines, i) => lines.forEach((t) => out.push({ t, page: i + 1 })));
  return out;
}

/** Cari persentase cakupan sertifikasi ISO yang berupa realisasi (bukan target). */
function isoCoverage(lines, iso) {
  const re = new RegExp(`(\\d{1,3}(?:[.,]\\d+)?)\\s*%\\s*(?:of\\s+)?([a-z\\- ]{0,30}?)(sites|operating units|facilities|locations|lokasi|unit operasi)[^.]{0,50}?ISO\\s*${iso}`, 'i');
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].t;
    if (!new RegExp(`ISO\\s*${iso}`).test(t) && !new RegExp(`ISO\\s*${iso}`).test((lines[i + 1] || {}).t || '')) continue;
    const joined = t + ' ' + ((lines[i + 1] || {}).t || '');
    const m = re.exec(joined);
    if (!m) continue;
    if (/\b(Ensure|Target|Memastikan)\b/i.test(t)) continue;
    let context = null;
    for (let k = i - 1; k >= Math.max(0, i - 25); k--) {
      if (/Realisasi|Realization|Pencapaian|Achievement/i.test(lines[k].t)) { context = 'realisasi'; break; }
      if (/\bTarget\b/i.test(lines[k].t)) { context = 'target'; break; }
    }
    if (context === 'target') continue;
    found.push({
      value: toNum(m[1]),
      highRiskOnly: /high-risk|risiko tinggi/i.test(joined),
      page: lines[i].page,
      quote: t.trim()
    });
  }
  return found.sort((a, b) => (a.highRiskOnly - b.highRiskOnly) || b.value - a.value)[0] || null;
}

/** Tabel tahunan: cari baris label, lalu baris angka di dekatnya dan header tahun di atasnya. */
function yearlyValue(lines, labelRe) {
  for (let i = 0; i < lines.length; i++) {
    if (!labelRe.test(lines[i].t)) continue;
    let nums = null;
    for (const k of [i, i - 1, i + 1, i - 2, i + 2]) {
      const t = (lines[k] || {}).t || '';
      const vals = [...t.matchAll(/(?<![\w.])(\d{1,3}(?:,\d{3})*(?:\.\d+)?)(?![\w%])/g)].map((m) => m[1]);
      if (vals.length >= 2 && !/20\d{2}\*?\s+20\d{2}/.test(t)) { nums = vals.map(toNum); break; }
    }
    if (!nums) continue;
    let years = null;
    for (let k = i - 1; k >= Math.max(0, i - 8); k--) {
      const ys = [...lines[k].t.matchAll(/\b(20\d{2})\*?/g)].map((m) => +m[1]);
      if (ys.length >= 2) { years = ys; break; }
    }
    if (!years) continue;
    const values = {};
    years.slice(0, nums.length).forEach((y, j) => { values[y] = nums[j]; });
    return { values, page: lines[i].page };
  }
  return null;
}

/** Tabel insiden: fatalitas pekerja dan kontraktor per tahun. */
function fatalities(lines) {
  const start = lines.findIndex((l) => /Number of Incidents involving|Jumlah Insiden pada Pekerja/i.test(l.t));
  if (start < 0) return null;
  const out = { employee: {}, contractor: {}, page: lines[start].page };
  let label = null;
  let year = null;
  let pendingEmp = null;
  for (let i = start + 1; i < Math.min(lines.length, start + 60); i++) {
    const t = lines[i].t.trim();
    if (/^(Pekerja Kontraktor|Contractor Employee)/i.test(t)) { label = 'con'; continue; }
    if (/^(Pekerja PERTAMINA|PERTAMINA Employee|Pekerja Tetap|Permanent Employee)/i.test(t)) { label = 'emp'; continue; }
    const y = /^(20\d{2})$/.exec(t);
    if (y) {
      year = +y[1];
      if (pendingEmp != null) { out.employee[year] = pendingEmp; pendingEmp = null; }
      continue;
    }
    const nums = t.split(/\s+/);
    if (nums.length >= 4 && nums.every((n) => /^\d+$/.test(n))) {
      if (label === 'emp') pendingEmp = +nums[0];
      else if (label === 'con' && year) out.contractor[year] = +nums[0];
      continue;
    }
    if (Object.keys(out.contractor).length >= 3 && t.length > 40) break;
  }
  return Object.keys(out.contractor).length ? out : null;
}

export function parseSustainabilityReport(pages) {
  const lines = flat(pages);
  const r = { type: 'sr', year: detectReportYear(pages), pageCount: pages.length, metrics: {} };
  r.metrics.iso14001 = isoCoverage(lines, '14001');
  r.metrics.iso45001 = isoCoverage(lines, '45001');
  r.metrics.soxIntensity = yearlyValue(lines, /SOx Emission Intensity|Intensitas Emisi SOx/i);
  r.metrics.noxIntensity = yearlyValue(lines, /NOx Emission Intensity|Intensitas Emisi NOx/i);
  r.metrics.soxLoad = yearlyValue(lines, /^SOx\s{2,}[\d,.]+/);
  r.metrics.noxLoad = yearlyValue(lines, /^NOx\s{2,}[\d,.]+/);
  r.metrics.fatalities = fatalities(lines);
  return r;
}

/** Cari kutipan untuk kata kunci. Mengembalikan baris dengan nomor halaman PDF. */
export function searchExcerpts(pages, terms, max = 2) {
  if (!pages || !terms || !terms.length) return [];
  const res = [];
  const lower = terms.map((t) => t.toLowerCase());
  pages.forEach((lines, pi) => {
    lines.forEach((t, li) => {
      const low = t.toLowerCase();
      const hits = lower.filter((w) => low.includes(w)).length;
      if (!hits || t.length < 50) return;
      const both = t + ' ' + (lines[li + 1] || '');
      if (/\.{6,}|GRI \d|Jelaskan|Describe|\(a\)|\(b\)/.test(both)) return;
      let score = hits * 10 + Math.min(t.length, 160) / 40;
      if (/\b(Ensure|Target|Memastikan)\b/.test(t)) score -= 8;
      if (/\d/.test(t)) score += 2;
      if (/%/.test(t)) score += 1;
      res.push({ page: pi + 1, score, text: (t + ' ' + (lines[li + 1] || '')).replace(/\s{2,}/g, ' | ').slice(0, 260) });
    });
  });
  res.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const r of res) {
    if (picked.some((p) => Math.abs(p.page - r.page) < 2)) continue;
    picked.push(r);
    if (picked.length >= max) break;
  }
  return picked;
}
