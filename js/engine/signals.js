// Membaca data SR terbaru lalu menerjemahkannya jadi perkiraan skor indikator Sustainalytics.
// lo = skor pesimis, hi = skor optimis. strength "kuat" masuk rentang proyeksi,
// "lemah" hanya ditampilkan sebagai potensi tambahan karena tergantung benchmark yang tidak kita ketahui.

const num = (s) => {
  const m = /(-?[\d,]+(?:\.\d+)?)/.exec(String(s || ''));
  return m ? parseFloat(m[1].replace(/,/g, '')) : null;
};
const pct = (a, b) => (b ? ((a - b) / b) * 100 : null);
const fmt = (x, d = 2) => (x == null ? '–' : x.toLocaleString('id-ID', { maximumFractionDigits: d }));
const clamp = (x) => Math.max(0, Math.min(100, x));

/** Pilih SR dasar proyeksi: tahun data rating + 1, atau SR terbaru yang lebih baru. */
export function pickSr(srByYear, dataFY) {
  const years = Object.keys(srByYear).map(Number).sort((a, b) => a - b);
  if (!years.length || dataFY == null) return { latest: null, previous: null };
  const newer = years.filter((y) => y > dataFY);
  const latest = newer.length ? srByYear[newer[newer.length - 1]] : null;
  const previous = srByYear[dataFY] || null;
  return { latest, previous };
}

export function buildSignals(edition, latestSr, previousSr) {
  const signals = {};
  if (!edition || !latestSr) return signals;
  const M = latestSr.metrics || {};
  const P = (previousSr && previousSr.metrics) || {};
  const y = latestSr.year;
  const src = (page) => `SR ${y} hal. ${page}`;

  for (const mei of edition.meis || []) {
    for (const ind of mei.indicators || []) {
      const key = `${mei.name}|${ind.name}`;
      const metricVal = num(((ind.metrics || [])[0] || {}).value);
      let s = null;

      if (/^EMS Certification$/i.test(ind.name) && M.iso14001) {
        const v = M.iso14001.value;
        const fresh = previousSr && !P.iso14001 ? ` Angka cakupan baru muncul di SR ${y}.` : '';
        if (v >= 90 && ind.raw < 75) s = { lo: 75, hi: 100, dir: 'up' };
        else if (v >= 50 && ind.raw < 50) s = { lo: 50, hi: 75, dir: 'up' };
        if (s) Object.assign(s, { strength: 'kuat', text: `${fmt(v)}% lokasi bersertifikat ISO 14001 (${src(M.iso14001.page)}).${fresh}` });
      }

      if (/^Health and Safety Certifications$/i.test(ind.name) && M.iso45001) {
        const v = M.iso45001.value;
        if (v >= 90 && ind.raw < 50) {
          s = M.iso45001.highRiskOnly ? { lo: 50, hi: 100 } : { lo: 75, hi: 100 };
          Object.assign(s, { dir: 'up', strength: 'kuat', text: `${fmt(v)}% ${M.iso45001.highRiskOnly ? 'unit operasi risiko tinggi' : 'lokasi'} bersertifikat ISO 45001 (${src(M.iso45001.page)}).` });
        }
      }

      if (/^Contractor Fatalities$/i.test(ind.name) && M.fatalities) {
        const c = M.fatalities.contractor;
        const yrs = Object.keys(c).map(Number).sort((a, b) => b - a).slice(0, 3);
        const sum3 = yrs.reduce((a, k) => a + c[k], 0);
        const old = metricVal;
        const detail = yrs.sort((a, b) => a - b).map((k) => `${k}: ${c[k]}`).join(', ');
        if (old != null) {
          if (sum3 >= old * 1.5 && sum3 > old) s = { lo: Math.max(0, ind.raw - 50), hi: Math.max(0, ind.raw - 50), dir: 'down' };
          else if (sum3 > old) s = { lo: Math.max(0, ind.raw - 50), hi: ind.raw, dir: 'down' };
          else if (sum3 <= old * 0.5) s = { lo: ind.raw, hi: clamp(ind.raw + 50), dir: 'up' };
          if (s) Object.assign(s, { strength: 'kuat', text: `Fatalitas kontraktor 3 tahun: ${sum3} (${detail}), sebelumnya ${old} di laporan rating (${src(M.fatalities.page)}).` });
        }
      }

      if (/^Employee Fatality Rate$/i.test(ind.name) && M.fatalities) {
        const e = M.fatalities.employee;
        if (e[y] > 0 && ind.raw >= 50) s = { lo: Math.max(0, ind.raw - 50), hi: ind.raw, dir: 'down', strength: 'lemah', text: `${e[y]} fatalitas pekerja di ${y} (${src(M.fatalities.page)}).` };
      }

      for (const [re, key2, label] of [[/^NOx Intensity$/i, 'noxIntensity', 'NOx'], [/^SOx Intensity$/i, 'soxIntensity', 'SOx']]) {
        if (!re.test(ind.name) || !M[key2]) continue;
        const vals = M[key2].values;
        const cur = vals[y];
        const base = metricVal != null ? metricVal : vals[y - 1];
        const ch = pct(cur, base);
        if (cur == null || ch == null) continue;
        const txt = `Intensitas ${label} ${fmt(base)} → ${fmt(cur)} ton/juta USD (${ch > 0 ? '+' : ''}${fmt(ch, 0)}%, ${src(M[key2].page)}).`;
        if (ch > -15 && ch < 10) s = { lo: ind.raw, hi: ind.raw, dir: 'flat', strength: 'info', text: txt + ' Belum ada perubahan berarti dibanding angka di laporan rating.' };
        if (ch <= -15) s = { lo: ind.raw, hi: clamp(ind.raw + 50), dir: 'up', strength: 'lemah', text: txt + ' Naik-tidaknya skor tergantung benchmark subindustri.' };
        else if (ch >= 10) s = { lo: Math.max(0, ind.raw - 50), hi: ind.raw, dir: 'down', strength: 'lemah', text: txt };
      }

      if (s) signals[key] = Object.assign({ srYear: y }, s);
    }
  }
  return signals;
}

/**
 * Indikasi dari SR terbaru untuk key issue MSCI (kualitatif, tanpa angka proyeksi, karena
 * MSCI tidak memublikasikan ambang skor per metrik). Dipakai bila SR lebih baru dari data FY rating MSCI.
 */
export function msciSrSignals(sr) {
  const out = {};
  if (!sr || !sr.metrics) return out;
  const M = sr.metrics, y = sr.year;
  const add = (k, dir, text) => (out[k] = out[k] || []).push({ dir, text });
  if (M.fatalities) {
    const c = M.fatalities.contractor, e = M.fatalities.employee;
    if (c[y] != null && c[y - 1] != null && c[y] !== c[y - 1]) add('Health & Safety', c[y] > c[y - 1] ? 'down' : 'up', `Fatalitas kontraktor ${y}: ${c[y]} (${y - 1}: ${c[y - 1]}); fatalitas pekerja ${y}: ${e[y] ?? '–'} (SR ${y} hal. ${M.fatalities.page}). MSCI membandingkan tingkat fatalitas dengan rata-rata industri.`);
  }
  if (M.iso45001) add('Health & Safety', 'up', `${String(M.iso45001.value).replace('.', ',')}% ${M.iso45001.highRiskOnly ? 'unit operasi risiko tinggi' : 'lokasi'} bersertifikat ISO 45001 (SR ${y} hal. ${M.iso45001.page}).`);
  const ch = (k) => { const v = M[k] && M[k].values; return v && v[y] != null && v[y - 1] ? ((v[y] - v[y - 1]) / v[y - 1]) * 100 : null; };
  const sox = ch('soxIntensity'), nox = ch('noxIntensity');
  if (sox != null || nox != null) {
    const parts = [sox != null ? `SOx ${sox > 0 ? '+' : ''}${sox.toFixed(0)}%` : null, nox != null ? `NOx ${nox > 0 ? '+' : ''}${nox.toFixed(0)}%` : null].filter(Boolean).join(', ');
    const dir = (sox ?? 0) > 5 && (nox ?? 0) < -5 ? 'flat' : (sox ?? 0) + (nox ?? 0) > 0 ? 'down' : 'up';
    add('Toxic Emissions & Waste', dir, `Perubahan intensitas emisi ${y} dibanding ${y - 1}: ${parts} (SR ${y} hal. ${(M.soxIntensity || M.noxIntensity).page}).`);
  }
  if (M.iso14001) add('Biodiversity & Land Use', 'up', `${String(M.iso14001.value).replace('.', ',')}% lokasi bersertifikat ISO 14001 (SR ${y} hal. ${M.iso14001.page}), mendukung penilaian sistem manajemen lingkungan.`);
  return out;
}
