// Turunan data untuk tampilan dan Excel: edisi terurut, proyeksi, cek huruf, dan daftar prioritas.
import { project, scoreCategory } from './engine/sustainalytics.js';
import { buildSignals, pickSr } from './engine/signals.js';
import { checkConsistency, projectIas, letterFromIas, minScoreOf } from './engine/msci.js';
import { SUS_IND, genericRecommendation } from './data/dictionary.js';

export const years = (obj) => Object.keys(obj || {}).map(Number).sort((a, b) => a - b);

export function susEditions(p) {
  return years(p.sus).map((y) => p.sus[y]);
}

/** Edisi Sustainalytics lengkap terbaru (punya tabel MEI). */
export function latestFullSus(p) {
  const list = susEditions(p).filter((e) => e.meis && e.meis.length);
  return list[list.length - 1] || null;
}

export function susModel(p) {
  const eds = susEditions(p);
  const latest = latestFullSus(p);
  if (!latest) return { eds, latest: null };
  const { latest: sr, previous: srPrev } = pickSr(p.sr, latest.dataFY);
  const signals = buildSignals(latest, sr, srPrev);
  const proj = project(latest, signals, p.overrides.sus || {});
  const targetYear = latest.editionYear + 1;
  const hasProjection = !!sr || proj.changed;
  const prev = eds.filter((e) => e.editionYear < latest.editionYear).pop() || null;
  return { eds, latest, prev, sr, srPrev, signals, proj, targetYear, hasProjection };
}

export function msciEditions(p) {
  return years(p.msci).map((y) => p.msci[y]);
}

export function msciModel(p) {
  const eds = msciEditions(p);
  const checks = eds.map((e, i) => checkConsistency(e, eds[i - 1]));
  const latest = eds[eds.length - 1] || null;
  const proj = latest ? projectIas(eds, p.overrides.msci || {}) : null;
  return { eds, checks, latest, proj, targetYear: latest ? latest.year + 1 : null };
}

/** Simpan snapshot proyeksi agar bisa dibandingkan saat rating resmi keluar. */
export function snapshotProjections(p) {
  const s = susModel(p);
  if (s.latest && s.hasProjection && !p.sus[s.targetYear]) {
    p.projections.sus[s.targetYear] = { lo: +s.proj.opt.toFixed(2), hi: +s.proj.pes.toFixed(2), mid: +s.proj.mid.toFixed(2), basedOnSr: s.sr ? s.sr.year : null, fromEdition: s.latest.editionYear, savedAt: new Date().toISOString() };
  }
  const m = msciModel(p);
  if (m.latest && m.proj && m.proj.ias != null && m.proj.changed && !p.msci[m.targetYear]) {
    p.projections.msci[m.targetYear] = { ias: +m.proj.ias.toFixed(2), letter: m.proj.letter, savedAt: new Date().toISOString() };
  }
}

export function accuracy(p) {
  const rows = [];
  for (const y of years(p.projections.sus)) {
    const pr = p.projections.sus[y], act = p.sus[y];
    if (act && act.score != null) rows.push({ provider: 'Sustainalytics', year: y, projected: `${pr.mid} (${pr.lo}–${pr.hi})`, actual: act.score, diff: +(act.score - pr.mid).toFixed(2), inRange: act.score >= pr.lo - 0.05 && act.score <= pr.hi + 0.05 });
  }
  for (const y of years(p.projections.msci)) {
    const pr = p.projections.msci[y], act = p.msci[y];
    if (act && act.ias != null) rows.push({ provider: 'MSCI', year: y, projected: `${pr.ias} (${pr.letter})`, actual: `${act.ias} (${act.letter || letterFromIas(act.ias)})`, diff: +(act.ias - pr.ias).toFixed(2), inRange: (act.letter || letterFromIas(act.ias)) === pr.letter });
  }
  return rows;
}

export function recommendationFor(ind) {
  return (SUS_IND[ind.name] && SUS_IND[ind.name].rec) || genericRecommendation(ind.name, ind.reason);
}

/** Daftar prioritas: indikator Sustainalytics di bawah 100, digabung per nama indikator. */
export function gapList(p) {
  const s = susModel(p);
  const rows = [];
  if (s.latest) {
    const byName = {};
    for (const mei of s.proj.meis) {
      for (const ind of mei.indicators) {
        if (ind.raw >= 100 && !(ind.signal && ind.signal.dir === 'down')) continue;
        const g = byName[ind.name] || (byName[ind.name] = { provider: 'Sustainalytics', name: ind.name, meis: [], raw: [], potential: 0, impactOpt: 0, impactPes: 0, signal: null, reason: ind.reason, rec: recommendationFor(ind) });
        g.meis.push(mei.name);
        g.raw.push(ind.raw);
        g.potential += ind.potential;
        g.impactOpt += ind.impactOpt;
        g.impactPes += ind.impactPes;
        if (ind.signal && (!g.signal || g.signal.strength === 'info')) g.signal = ind.signal;
      }
    }
    for (const g of Object.values(byName)) {
      let priority = 'Rendah';
      if (g.signal && g.signal.dir === 'down' && g.signal.strength === 'kuat') priority = 'Tinggi';
      else if (g.signal && g.signal.dir === 'up' && g.signal.strength === 'kuat') priority = 'Quick win';
      else if (g.potential <= -0.4) priority = 'Sedang';
      g.priority = priority;
      rows.push(g);
    }
  }
  const m = msciModel(p);
  if (m.eds.length >= 2) {
    const [a, b] = m.eds.slice(-2);
    for (const ki of b.keyIssues || []) {
      const prev = (a.keyIssues || []).find((k) => k.name === ki.name);
      if (prev && ki.score < prev.score) rows.push({ provider: 'MSCI', name: ki.name, meis: [], raw: [ki.score], potential: null, priority: 'Sedang', reason: `Skor turun ${prev.score} → ${ki.score} (${a.year} → ${b.year}).`, rec: 'Tinjau komentar MSCI untuk key issue ini dan tutup kekurangan pengungkapannya.', signal: null });
    }
  }
  const order = { Tinggi: 0, 'Quick win': 1, Sedang: 2, Rendah: 3 };
  return rows.sort((x, y) => order[x.priority] - order[y.priority] || (x.potential ?? 0) - (y.potential ?? 0));
}

export function targetStatusSus(p, year, value) {
  const t = p.targets.sus[year];
  if (t == null || value == null) return null;
  return { target: +t, ok: value <= +t, gap: value - t };
}

export function targetStatusMsci(p, year, ias, letter) {
  const t = p.targets.msci[year];
  if (!t) return null;
  const min = minScoreOf(t);
  const l = letter || letterFromIas(ias);
  const idx = ['CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA'];
  return { target: t, min, ok: idx.indexOf(l) >= idx.indexOf(t), gap: ias != null ? ias - min : null };
}

export { scoreCategory };
