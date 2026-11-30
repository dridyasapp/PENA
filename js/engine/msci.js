// Aturan MSCI ESG Ratings Methodology (Maret 2026) dan catatan di laporan MSCI:
// - Exhibit 2: IAS 0–10 dibagi tujuh bagian sama, masing-masing satu huruf.
// - Bagian 3.6.3: buffer ±0.1 di tiap batas. Selama IAS masih di zona buffer, huruf lama dipertahankan.
// - Appendix 5: IAS = 10 × (WAKIS − minimum industri) / (maksimum industri − minimum industri), dibatasi 0–10.
// - Catatan laporan: WAKIS dinamis (ikut tanggal update), IAS statis (ikut tanggal rating action).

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

/** Huruf berikutnya dengan aturan buffer: huruf lama dipertahankan bila IAS belum melewati batas ± 0.1. */
export function letterWithBuffer(ias, currentLetter) {
  const raw = letterFromIas(ias);
  if (!currentLetter || raw === currentLetter) return raw;
  const ci = letterIndex(currentLetter), ri = letterIndex(raw);
  if (ri > ci) { const t = THRESHOLDS[ci]; return ias >= t + BUFFER ? raw : currentLetter; }
  const t = THRESHOLDS[ci - 1];
  return ias <= t - BUFFER ? raw : currentLetter;
}

export function iasFromWakis(wakis, min, max) {
  if ([wakis, min, max].some((v) => v == null || isNaN(v)) || max <= min) return null;
  return Math.max(0, Math.min(10, (10 * (wakis - min)) / (max - min)));
}

/** WAKIS dari key issue berbobot (E & S key issue + Governance Pillar). null bila bobot tidak lengkap. */
export function computeWakis(keyIssues, overrides = {}) {
  let sw = 0, s = 0;
  for (const k of keyIssues || []) {
    if (k.info || k.weight == null || !+k.weight) continue;
    const v = overrides[k.name] != null && overrides[k.name] !== '' ? +overrides[k.name] : +k.score;
    if (isNaN(v)) continue;
    sw += +k.weight; s += +k.weight * v;
  }
  return sw >= 95 ? s / sw : null;
}

/** Cek satu rating action: huruf vs IAS (dengan buffer), dan IAS vs hitungan dari WAKIS. */
export function checkAction(a, prev) {
  const out = { date: a.date, letter: a.letter, ias: a.ias, expected: letterFromIas(a.ias), iasCalc: iasFromWakis(a.wakis, a.min, a.max) };
  if (a.ias == null || !a.letter) { out.status = 'kurang'; out.note = 'IAS atau huruf belum ada, tidak bisa dicek.'; return out; }
  if (out.expected === a.letter) { out.status = 'sesuai'; out.note = 'Huruf sesuai hitungan IAS.'; }
  else {
    const near = THRESHOLDS.some((t) => Math.abs(a.ias - t) <= BUFFER + 1e-9);
    const keptPrev = prev && prev.letter === a.letter;
    if (near && keptPrev && Math.abs(letterIndex(a.letter) - letterIndex(out.expected)) === 1) {
      out.status = 'buffer';
      out.note = `Masih wajar: IAS ${a.ias} ada di zona buffer ±0.1, jadi huruf lama ${a.letter} dipertahankan (metodologi bagian 3.6.3).`;
    } else {
      out.status = 'tidak-sesuai';
      const why = near && !keptPrev ? `Bukan efek buffer, karena huruf sebelumnya ${prev ? prev.letter : 'tidak diketahui'}` : 'IAS jauh dari batas rating, jadi bukan efek buffer';
      out.note = `IAS ${a.ias} seharusnya ${out.expected}, laporan menulis ${a.letter}. ${why}; kemungkinan IAS di laporan belum diperbarui atau ada penyesuaian komite (bagian 3.6.4).`;
    }
  }
  if (out.iasCalc != null && Math.abs(out.iasCalc - a.ias) > 0.3) out.extra = `IAS dihitung dari WAKIS ${a.wakis} dan batas industri ${a.min}–${a.max} = ${out.iasCalc.toFixed(2)}, berbeda dari IAS di laporan (${a.ias}).`;
  return out;
}

/**
 * Indikasi dari update terakhir: WAKIS sudah diperbarui, IAS belum. Hitung IAS indikatif dan huruf
 * yang akan didapat bila rating action dilakukan sekarang. overrides = simulasi skor key issue.
 */
export function indication(update, lastAction, overrides = {}) {
  if (!update) return null;
  const calc = computeWakis(update.keyIssues);
  const wakis = calc != null ? calc : update.wakis;
  const wakisSim = computeWakis(update.keyIssues, overrides);
  const simChanged = wakisSim != null && calc != null && Math.abs(wakisSim - calc) > 1e-6;
  const w = simChanged ? wakisSim : wakis;
  const min = update.min ?? (lastAction && lastAction.min), max = update.max ?? (lastAction && lastAction.max);
  const ias = iasFromWakis(w, min, max);
  if (ias == null) return { wakis: w, ias: null, simChanged };
  const half = calc != null && !simChanged ? 0.02 : 0.05; // WAKIS laporan dibulatkan 1 desimal
  const lo = iasFromWakis(w - half, min, max), hi = iasFromWakis(w + half, min, max);
  const current = (lastAction && lastAction.letter) || update.letter;
  const letter = letterWithBuffer(ias, current);
  const stale = update.ias != null && lastAction && update.ias === lastAction.ias && Math.abs(ias - update.ias) > 0.1;
  return { date: update.date, ratingDate: lastAction && lastAction.date, wakis: w, wakisReported: update.wakis, wakisCalc: calc, ias, lo, hi, letter, rawLetter: letterFromIas(ias), current, changes: letter !== current, stale, iasReported: update.ias, min, max, simChanged };
}

/** Dampak ke IAS bila skor key issue naik 1 poin. */
export function iasPerPoint(weight, min, max) {
  if (weight == null || min == null || max == null || max <= min) return null;
  return (weight / 100) * 10 / (max - min);
}
