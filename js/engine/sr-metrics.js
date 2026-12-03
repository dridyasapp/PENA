// js/engine/sr-metrics.js — Bukti angka dari Sustainability Report (SR).
//
// Membaca baris tabel SR untuk metrik yang dipakai lembaga rating, mengambil nilai per tahun dari
// setiap SR yang diunggah, lalu menghitung:
//   - perubahan tahun ke tahun (absolut dan %),
//   - penyajian kembali (restatement): nilai tahun yang sama berbeda antar-SR, beserta catatan alasannya,
//   - kecocokan dengan perubahan angka di laporan rating (rasio sama = sumber perubahan terkonfirmasi).
// Definisi metrik di bawah bersifat tetap (bagian kamus); nilainya selalu dibaca ulang dari SR.

export const SR_METRICS = [
  { id: 'ltir', label: 'LTIR (per 1 juta jam kerja)', unit: '', rows: [/^LTIR\s*[–-]\s*per 1 Juta Jam Kerja/i, /^Lost Time Injury Rate \(LTIR\)/i], lowerBetter: true,
    indicators: ['Lost-Time Incident Rate Trend', 'Lost time incident rate performance relative to peers'], meis: ['Occupational Health and Safety'] },
  { id: 'trir', label: 'TRIR (per 1 juta jam kerja)', unit: '', rows: [/^TRIR\s*[–-]\s*per 1 Juta Jam Kerja/i], lowerBetter: true,
    indicators: ['Total recordable injury rate performance relative to peers'], meis: ['Occupational Health and Safety'] },
  { id: 'far', label: 'FAR (per 100 juta jam kerja)', unit: '', rows: [/^FAR\s*[–-]\s*per 100 Juta Jam Kerja/i], lowerBetter: true,
    indicators: ['Employee Fatality Rate', 'Fatality intensity performance relative to peers'], meis: ['Occupational Health and Safety'] },
  { id: 'hours', label: 'Jam kerja (juta jam)', unit: 'juta jam', rows: [/^Jumlah Jam Kerja \(Juta Jam\)/i], context: true },
  { id: 'fatal_contractor', label: 'Fatalitas pekerja kontraktor', unit: 'orang', special: 'fatalContractor', lowerBetter: true,
    indicators: ['Contractor Fatalities'], sum3: true, meis: ['Occupational Health and Safety'] },
  { id: 'water', label: 'Total pengambilan air', unit: 'ML', rows: [/^Total Pengambilan Air(\s*\||\s*$)/i], lowerBetter: true,
    indicators: ['Water Intensity Trend', 'Water Intensity', 'Water Withdrawal - Intensity'], meis: ['Water Use - Own Operations'] },
  { id: 'ghg12', label: 'Emisi GRK Scope 1+2', unit: 'juta tCO2e', rows: [/^Total Emisi (GRK|Gas Rumah Kaca) (Cakupan|Scope) 1 (dan|&) 2/i, /^Total (Cakupan|Scope) 1 (dan|&|\+) 2/i], lowerBetter: true,
    indicators: ['Carbon Intensity', 'Carbon Intensity Trend', 'Carbon emissions performance relative to peers', 'GHG Emissions_Scope 1 & 2 - Intensity'], meis: ['Carbon - Own Operations'] },
  { id: 'nox', label: 'Emisi NOx', unit: 'ton', rows: [/^(Total )?(Emisi )?NOx\b/i], lowerBetter: true, indicators: ['NOx Intensity', 'NOx emissions performance relative to peers', 'NOx Emissions Intensity'], meis: ['Emissions, Effluents and Waste'] },
  { id: 'sox', label: 'Emisi SOx', unit: 'ton', rows: [/^(Total )?(Emisi )?SOx\b/i], lowerBetter: true, indicators: ['SOx Intensity', 'SOx emissions performance relative to peers', 'SOx Emissions Intensity'], meis: ['Emissions, Effluents and Waste'] },
  { id: 'b3', label: 'Timbulan limbah B3', unit: 'ton', rows: [/^Total (Timbulan )?Limbah B3( yang Dihasilkan)?(\s*\||\s*$)/i], lowerBetter: true,
    indicators: ['Hazardous waste performance relative to peers'] }
];

const YEAR = /\b(20\d\d)\b\*?/g;
const parseNum = (t) => {
  const s = String(t).trim().replace(/[()]/g, '');
  if (!/^-?[\d.,]+%?$/.test(s)) return null;
  // SR memakai format Inggris (1,750,734.11); angka "0,04" (koma desimal) juga diterima.
  const v = /,\d{1,2}$/.test(s) && !/\./.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const n = parseFloat(v);
  return isNaN(n) ? null : n;
};
// Hanya segmen yang seluruhnya angka (label seperti "per 1 Juta Jam Kerja" diabaikan).
const numsOf = (line) => line.split(/\s{2,}|\t/).map((tok) => tok.trim()).filter((tok) => /^[-(]?[\d.,]+%?\)?$/.test(tok)).map(parseNum).filter((n) => n != null);

/** Cari judul kolom tahun di atas baris (maks. 25 baris). Hasil: { years, starred, hasPct } */
function headerYears(lines, i) {
  for (let k = i - 1; k >= Math.max(0, i - 25); k--) {
    const l = lines[k];
    const ys = [...l.matchAll(YEAR)].map((m) => +m[1]);
    const uniq = [...new Set(ys)];
    if (uniq.length >= 2 && !/[a-z]{4,}.*20\d\d.*[a-z]{4,}/i.test(l.replace(/\b(Jumlah|Total|Uraian|Description|Tahun|Year|Parameter|Segmen Bisnis|Kategori)\b/gi, ''))) {
      const starred = new Set([...l.matchAll(/\b(20\d\d)\*/g)].map((m) => +m[1]));
      // Tahun berjalan kadang tertulis sendiri 1–3 baris di atas ("2024" lalu "Jumlah 2023* 2022*").
      const above = [];
      for (let a = k - 1; a >= Math.max(0, k - 3); a--) { const m = /^\s*(20\d\d)\s*$/.exec(lines[a]); if (m && !uniq.includes(+m[1])) above.unshift(+m[1]); }
      const block = lines.slice(Math.max(0, k - 3), i).join(' ');
      return { years: above.concat(uniq), starred, hasPct: /%/.test(block), line: k };
    }
    // Judul tahun bisa terpisah per baris ("2024" lalu "Jumlah 2023* 2022*").
    if (uniq.length === 1 && k > 0) {
      const prev = lines.slice(Math.max(0, k - 4), k + 3).join(' ');
      const ys2 = [...new Set([...prev.matchAll(YEAR)].map((m) => +m[1]))];
      if (ys2.length >= 2) {
        const starred = new Set([...prev.matchAll(/\b(20\d\d)\*/g)].map((m) => +m[1]));
        return { years: ys2.sort((a, b) => b - a), starred, hasPct: /%/.test(lines.slice(k - 4, i).join(' ')), line: k };
      }
    }
  }
  return null;
}

function restatementNote(lines, i) {
  for (let k = i; k < Math.min(lines.length, i + 8); k++) {
    const m = /^\*\s*(Penyajian kembali[^[]*)/i.exec(lines[k].trim());
    if (m) return m[1].trim();
  }
  return '';
}

function extractRow(pages, def) {
  for (let p = 0; p < pages.length; p++) {
    const lines = pages[p];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!def.rows.some((re) => re.test(t))) continue;
      let nums = numsOf(t.replace(/^[^\d-]*?(?=\s{2,}-?\d)/, ''));
      if (!nums.length && lines[i + 1]) {
        // Subskrip "CO₂e" terbaca sebagai angka "2" di awal baris berikutnya; buang.
        const nx = /CO\s?e\b/i.test(t) ? lines[i + 1].replace(/^\s*2\s{2,}/, '') : lines[i + 1];
        nums = numsOf(nx);
      }
      const hdr = headerYears(lines, i);
      if (!hdr || nums.length < 2) continue;
      let vals = nums.slice();
      // Kolom persentase (porsi) setelah tahun berjalan: buang bila jumlah angka = tahun + 1.
      if (hdr.hasPct && vals.length === hdr.years.length + 1) vals.splice(1, 1);
      if (vals.length < hdr.years.length) continue;
      const byYear = {};
      hdr.years.forEach((y, k) => { byYear[y] = vals[k]; });
      return { page: p + 1, line: t, byYear, starred: [...hdr.starred], note: restatementNote(lines, i) };
    }
  }
  return null;
}

// Tabel "Jumlah Insiden pada Pekerja Tetap dan Kontraktor": tahun, lalu baris "Pekerja Kontraktor" dan angkanya.
function extractFatalContractor(pages) {
  for (let p = 0; p < pages.length; p++) {
    const lines = pages[p];
    const start = lines.findIndex((l) => /Jumlah Insiden pada Pekerja Tetap dan Kontraktor/i.test(l));
    if (start < 0) continue;
    const byYear = {};
    let year = null;
    for (let i = start; i < Math.min(lines.length, start + 60); i++) {
      const t = lines[i].trim();
      const y = /^(20\d\d)$/.exec(t);
      if (y) {
        year = +y[1];
        // Baris kontraktor bisa muncul sebelum atau sesudah baris tahun.
        for (let k = Math.max(start, i - 3); k <= i + 4 && k < lines.length; k++) {
          if (/^Pekerja Kontraktor/i.test(lines[k].trim())) {
            const n = numsOf(lines[k].replace(/^Pekerja Kontraktor/i, '')).concat(numsOf(lines[k + 1] || ''));
            if (n.length) { byYear[year] = n[0]; break; }
          }
        }
      }
    }
    if (Object.keys(byYear).length) return { page: p + 1, line: 'Pekerja Kontraktor (kolom Fatalitas)', byYear, starred: [], note: '' };
  }
  return null;
}

/** Ekstrak semua metrik dari satu SR. srPages = array halaman (array baris). */
export function extractSrMetrics(srPages) {
  const out = {};
  if (!srPages) return out;
  for (const d of SR_METRICS) {
    const r = d.special === 'fatalContractor' ? extractFatalContractor(srPages) : extractRow(srPages, d);
    if (r) out[d.id] = r;
  }
  return out;
}

const pct = (a, b) => (a == null || b == null || a === 0 ? null : ((b - a) / Math.abs(a)) * 100);

/**
 * Bandingkan metrik dari dua SR (mis. SR 2024 dan SR 2025).
 * Hasil per metrik: { def, latest:{year,value}, prev:{year,value}, yoyPct, yoyAbs, sum3, restated:[{year, old, new, pct, note}], pages }
 */
export function compareSr(srByYear) {
  const ys = Object.keys(srByYear).map(Number).sort((a, b) => a - b);
  if (!ys.length) return [];
  const newest = srByYear[ys[ys.length - 1]], older = ys.length > 1 ? srByYear[ys[ys.length - 2]] : null;
  const res = [];
  for (const d of SR_METRICS) {
    const n = newest.metrics[d.id];
    if (!n) continue;
    const yrs = Object.keys(n.byYear).map(Number).sort((a, b) => b - a);
    const y0 = yrs[0], y1 = yrs[1];
    const item = { def: d, srYear: newest.year, page: n.page, rowText: n.line.split(/\s{2,}/)[0].split(' | ')[0], latest: { year: y0, value: n.byYear[y0] }, prev: y1 ? { year: y1, value: n.byYear[y1] } : null, series: n.byYear, restated: [], note: n.note };
    if (item.prev) { item.yoyAbs = item.latest.value - item.prev.value; item.yoyPct = pct(item.prev.value, item.latest.value); }
    if (d.sum3) item.sum3 = yrs.slice(0, 3).reduce((a, y) => a + (n.byYear[y] || 0), 0);
    const o = older && older.metrics[d.id];
    if (o) {
      item.olderSr = { year: older.year, page: o.page, series: o.byYear };
      for (const y of Object.keys(o.byYear).map(Number)) {
        if (n.byYear[y] == null || o.byYear[y] == null) continue;
        const a = o.byYear[y], b = n.byYear[y];
        if (Math.abs(b - a) > Math.max(1e-9, Math.abs(a) * 0.0005)) item.restated.push({ year: y, old: a, new: b, abs: b - a, pct: pct(a, b), ratio: a ? b / a : null, note: n.note || '' });
      }
    }
    res.push(item);
  }
  return res;
}

/** Ambil angka metrik dari teks laporan rating ("9,687.1 m3/US$m", "20%", "18 Fatalities"). */
export function ratingValue(s) {
  const m = /-?[\d,]*\.?\d+/.exec(String(s || ''));
  return m ? parseFloat(m[0].replace(/,/g, '')) : null;
}

/**
 * Cocokkan perubahan angka di laporan rating (a → b) dengan temuan SR.
 * Hasil: { kind: 'restatement'|'yoy'|'sum3', ok: bool, text }
 */
export function matchRating(item, a, b) {
  const va = ratingValue(a), vb = ratingValue(b);
  if (item.def.sum3 && vb != null && item.sum3 != null) {
    const ok = Math.abs(item.sum3 - vb) < 0.5;
    return { kind: 'sum3', ok, text: `Jumlah 3 tahun di SR ${item.srYear}: ${Object.keys(item.series).map(Number).sort((x, y) => y - x).slice(0, 3).map((y) => item.series[y]).join(' + ')} = ${item.sum3} ${item.def.unit}${ok ? ', sama dengan angka lembaga rating' : `, berbeda dengan angka lembaga rating (${vb})`}.` };
  }
  if (va != null && vb != null && va !== 0) {
    const r = vb / va;
    // Toleransi mengikuti pembulatan angka lembaga rating (mis. 1,6 → 2,1 hanya 1 desimal).
    const da = (/[\d,]*\.(\d+)/.exec(String(a)) || [, ''])[1].length, db = (/[\d,]*\.(\d+)/.exec(String(b)) || [, ''])[1].length;
    const tol = Math.max(0.005, (0.5 * 10 ** -da) / Math.abs(va) + (0.5 * 10 ** -db) / Math.abs(vb));
    const hit = item.restated.find((x) => x.ratio && Math.abs(x.ratio - r) <= tol * r);
    if (hit) return { kind: 'restatement', ok: true, text: `Perubahan ${fmtPct((r - 1) * 100)} di lembaga rating sejalan dengan penyajian kembali data ${hit.year} di SR ${item.srYear}: ${fmtN(hit.old)} → ${fmtN(hit.new)} ${item.def.unit} (${fmtPct(hit.pct)}). Sumber perubahan adalah koreksi/perluasan data, bukan kinerja tahun berjalan.` };
    return { kind: 'none', ok: false, text: `Perubahan ${fmtPct((r - 1) * 100)} di lembaga rating tidak sama dengan perubahan data di SR; cek sumber data lembaga rating.` };
  }
  return null;
}

export const fmtN = (n) => (n == null ? '–' : Math.abs(n) >= 100 ? n.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : n.toLocaleString('id-ID', { maximumFractionDigits: 2 }));
export const fmtPct = (p) => (p == null ? '–' : `${p > 0 ? '+' : ''}${p.toFixed(1).replace('.', ',')}%`);

/** Kalimat ringkas temuan SR untuk satu metrik. */
export function srSentence(item) {
  const parts = [];
  if (item.prev) {
    const ratio = item.prev.value ? item.latest.value / item.prev.value : null;
    const big = ratio && ratio >= 1.9 && ratio <= 2.1 ? ' (naik dua kali lipat)' : ratio && ratio >= 2.9 && ratio <= 3.1 ? ' (naik tiga kali lipat)' : '';
    parts.push(`${item.def.label} ${item.latest.year}: ${fmtN(item.latest.value)} ${item.def.unit} vs ${item.prev.year}: ${fmtN(item.prev.value)} (${fmtPct(item.yoyPct)})${big}`.replace(/\s+\(/, ' ('));
  }
  if (item.sum3 != null) parts.push(`jumlah 3 tahun ${item.sum3} ${item.def.unit}`);
  for (const r of item.restated) parts.push(`data ${r.year} disajikan kembali di SR ${item.srYear}: ${fmtN(r.old)} → ${fmtN(r.new)} ${item.def.unit} (${fmtPct(r.pct)})${r.note ? ` – ${r.note}` : ''}`);
  return parts.join('; ');
}
