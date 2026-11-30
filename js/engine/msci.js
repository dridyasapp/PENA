// Aturan MSCI ESG Ratings Methodology (Maret 2026):
// - Exhibit 2: IAS 0–10 dibagi tujuh bagian sama, masing-masing satu huruf.
// - Bagian 3.6.3: buffer ±0.1 di tiap batas. Selama IAS masih di zona buffer, huruf lama dipertahankan.
// - WAKIS = rata-rata tertimbang skor key issue E dan S serta Governance Pillar Score.

export const LETTERS = ['CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA'];
export const THRESHOLDS = [10 / 7, 20 / 7, 30 / 7, 40 / 7, 50 / 7, 60 / 7]; // 1.429 … 8.571
export const BUFFER = 0.1;

export function letterFromIas(ias) {
  if (ias == null || isNaN(ias)) return null;
  let i = 0;
  while (i < THRESHOLDS.length && ias >= THRESHOLDS[i]) i++;
  return LETTERS[i];
}

export const letterIndex = (l) => LETTERS.indexOf(l);
export const minScoreOf = (l) => (letterIndex(l) <= 0 ? 0 : THRESHOLDS[letterIndex(l) - 1]);

/** Bandingkan huruf di laporan dengan hitungan dari IAS, termasuk aturan buffer. */
export function checkConsistency(edition, previous) {
  const out = { year: edition.year, letter: edition.letter, ias: edition.ias, expected: letterFromIas(edition.ias) };
  if (edition.ias == null || !edition.letter) { out.status = 'kurang'; out.note = 'IAS atau huruf belum ada, tidak bisa dicek.'; return out; }
  if (out.expected === edition.letter) { out.status = 'sesuai'; out.note = 'Sesuai'; }
  else {
    const near = THRESHOLDS.some((t) => Math.abs(edition.ias - t) <= BUFFER + 1e-9);
    const keptPrev = previous && previous.letter === edition.letter;
    const diff = Math.abs(letterIndex(edition.letter) - letterIndex(out.expected));
    if (near && keptPrev && diff === 1) {
      out.status = 'buffer';
      out.note = `Masih wajar: IAS ${edition.ias} ada di zona buffer ±0.1, jadi huruf lama ${edition.letter} dipertahankan (metodologi bagian 3.6.3).`;
    } else {
      out.status = 'tidak-sesuai';
      const why = [];
      if (near && !keptPrev) why.push(`bukan efek buffer, karena huruf sebelumnya ${previous ? previous.letter : 'tidak diketahui'} (buffer hanya mempertahankan huruf lama)`);
      else if (!near) why.push('IAS jauh dari batas rating, jadi bukan efek buffer');
      why.push('kemungkinan WAKIS/IAS di laporan belum diperbarui setelah rating action, atau ada penyesuaian komite (bagian 3.6.4)');
      const txt = why.join('; ');
      out.note = `Belum update dari hitungan huruf: IAS ${edition.ias} seharusnya ${out.expected}, laporan menulis ${edition.letter}. ${txt.charAt(0).toUpperCase() + txt.slice(1)}.`;
    }
  }
  if (edition.wakis != null && edition.keyIssues && edition.keyIssues.length) {
    const w = computeWakis(edition.keyIssues);
    if (w != null) {
      out.wakisCalc = w;
      if (Math.abs(w - edition.wakis) > 0.15) out.wakisNote = `WAKIS dihitung ulang ${w.toFixed(2)}, laporan ${edition.wakis}. Skor key issue atau bobot mungkin belum diperbarui.`;
    }
  }
  return out;
}

export function computeWakis(keyIssues, overrides = {}) {
  let sw = 0, s = 0;
  for (const k of keyIssues) {
    const w = +k.weight;
    const v = overrides[k.name] != null && overrides[k.name] !== '' ? +overrides[k.name] : +k.score;
    if (isNaN(w) || isNaN(v) || !w) continue;
    sw += w; s += w * v;
  }
  return sw ? s / sw : null;
}

/** Perkiraan IAS dari perubahan WAKIS memakai kemiringan dua edisi terakhir (bila tersedia). */
export function projectIas(editions, overrides) {
  const list = editions.filter((e) => e.ias != null);
  const latest = list[list.length - 1];
  if (!latest || !latest.keyIssues || !latest.keyIssues.length) return null;
  const wNow = computeWakis(latest.keyIssues);
  const wNew = computeWakis(latest.keyIssues, overrides);
  if (wNow == null || wNew == null) return null;
  const withW = list.filter((e) => e.wakis != null);
  let slope = null;
  if (withW.length >= 2) {
    const a = withW[withW.length - 2], b = withW[withW.length - 1];
    if (Math.abs(b.wakis - a.wakis) > 0.05) slope = (b.ias - a.ias) / (b.wakis - a.wakis);
  }
  const res = { wakisNow: wNow, wakisNew: wNew, changed: Math.abs(wNew - wNow) > 0.001 };
  if (slope != null && slope > 0) {
    res.ias = Math.max(0, Math.min(10, latest.ias + slope * (wNew - wNow)));
    res.letter = letterFromIas(res.ias);
    res.slope = slope;
  }
  return res;
}
