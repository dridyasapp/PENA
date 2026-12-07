// Rumus Sustainalytics ESG Risk Ratings (Metodologi v3.1):
//   Manageable Risk = Exposure × MRF
//   Managed Risk    = Manageable Risk × Management Score
//   Unmanaged Risk  = Exposure − Managed Risk
// Management score MEI = Σ (skor indikator × bobot). Risk score = Σ unmanaged risk semua MEI.

export const MEI_BANDS = [[2, 'Negligible'], [4, 'Low'], [6, 'Medium'], [8, 'High'], [Infinity, 'Severe']];
export const SCORE_BANDS = [[10, 'Negligible'], [20, 'Low'], [30, 'Medium'], [40, 'High'], [Infinity, 'Severe']];

export const scoreCategory = (s) => (s == null ? null : SCORE_BANDS.find(([max]) => s < max)[1]);
export const meiCategory = (s) => (s == null ? null : MEI_BANDS.find(([max]) => s < max)[1]);

/** Perubahan unmanaged risk bila skor indikator berubah. Bernilai negatif = risiko turun (membaik). */
export function indicatorImpact(mei, indicator, newRaw) {
  const dMgmt = ((newRaw - indicator.raw) * indicator.weight) / 100; // poin management (0–100)
  return -(mei.exposure * (mei.mrf ?? 1) * dMgmt) / 100;
}

/** Dampak maksimum bila indikator dinaikkan ke 100. */
export function potentialToMax(mei, indicator) {
  return indicatorImpact(mei, indicator, 100);
}

/**
 * Hitung proyeksi. signals: { [key]: { lo, hi, strength } } dengan key = `${mei}|${indicator}`.
 * lo = skor indikator skenario pesimis, hi = skenario optimis.
 * overrides: { [key]: raw } dari simulator pengguna (menimpa sinyal).
 * confirmed: { [key]: raw } dari skor tindak lanjut pasti di Prioritas Aksi (menimpa simulasi & sinyal).
 */
export function project(edition, signals = {}, overrides = {}, confirmed = {}) {
  const meis = edition.meis.map((mei) => {
    let dOpt = 0, dPes = 0, dWeakOpt = 0, dWeakPes = 0;
    const indicators = (mei.indicators || []).map((ind) => {
      const key = `${mei.name}|${ind.name}`;
      const sig = signals[key];
      const ov = overrides[key];
      const conf = confirmed[key];
      let lo = ind.raw, hi = ind.raw, source = null;
      if (conf != null && conf !== '') { lo = hi = +conf; source = 'tindak-lanjut'; }
      else if (ov != null && ov !== '') { lo = hi = +ov; source = 'simulasi'; }
      else if (sig && sig.strength === 'kuat') { lo = sig.lo; hi = sig.hi; source = 'sinyal'; }
      const impHi = indicatorImpact(mei, ind, hi);
      const impLo = indicatorImpact(mei, ind, lo);
      dOpt += Math.min(impHi, impLo);
      dPes += Math.max(impHi, impLo);
      if (sig && sig.strength === 'lemah' && source == null) {
        const a = indicatorImpact(mei, ind, sig.hi), b = indicatorImpact(mei, ind, sig.lo);
        dWeakOpt += Math.min(a, b);
        dWeakPes += Math.max(a, b);
      }
      return Object.assign({}, ind, {
        key,
        signal: sig || null,
        override: ov,
        confirmed: conf ?? null,
        projLo: lo,
        projHi: hi,
        impactOpt: Math.min(impHi, impLo),
        impactPes: Math.max(impHi, impLo),
        source,
        potential: potentialToMax(mei, ind)
      });
    });
    const opt = Math.max(0, mei.unmanaged + dOpt);
    const pes = Math.max(0, mei.unmanaged + dPes);
    return Object.assign({}, mei, { indicators, projOpt: opt, projPes: pes, weakOpt: dWeakOpt, weakPes: dWeakPes, changed: Math.abs(dOpt) > 0.005 || Math.abs(dPes) > 0.005 });
  });
  const base = edition.score ?? meis.reduce((a, m) => a + m.unmanaged, 0);
  const sumBase = meis.reduce((a, m) => a + m.unmanaged, 0);
  const opt = base + meis.reduce((a, m) => a + (m.projOpt - m.unmanaged), 0);
  const pes = base + meis.reduce((a, m) => a + (m.projPes - m.unmanaged), 0);
  const weakOpt = meis.reduce((a, m) => a + m.weakOpt, 0);
  const weakPes = meis.reduce((a, m) => a + m.weakPes, 0);
  const hasSim = meis.some((m) => m.indicators.some((i) => i.source === 'simulasi'));
  const hasConfirmed = meis.some((m) => m.indicators.some((i) => i.source === 'tindak-lanjut'));
  return { meis, base, sumBase, opt, pes, mid: (opt + pes) / 2, weakOpt, weakPes, changed: meis.some((m) => m.changed), hasSim, hasConfirmed };
}

export const r1 = (x) => (x == null || isNaN(x) ? '–' : (Math.round(x * 10) / 10).toFixed(1));
export const r2 = (x) => (x == null || isNaN(x) ? '–' : (Math.round(x * 100) / 100).toFixed(2));
