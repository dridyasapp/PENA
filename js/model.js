// Turunan data untuk tampilan dan Excel: edisi terurut, proyeksi, cek huruf, dan daftar prioritas.
import { project, scoreCategory } from './engine/sustainalytics.js?v=2.4.8';
import { buildSignals, pickSr, msciSrSignals } from './engine/signals.js?v=2.4';
import { checkAction, indication, letterFromIas, minScoreOf, letterIndex, iasPerPoint } from './engine/msci.js?v=2.4';
import { SUS_IND, MSCI_REC, genericRecommendation } from './data/dictionary.js?v=2.4.5';

export const years = (obj) => Object.keys(obj || {}).map(Number).sort((a, b) => a - b);

export function susEditions(p) {
  return years(p.sus).map((y) => p.sus[y]);
}

/** Edisi Sustainalytics lengkap terbaru berdasarkan tanggal lastUpdate (bukan sekadar urutan tahun). */
export function latestFullSus(p) {
  const list = susEditions(p).filter((e) => e && !e.summaryOnly && e.meis && e.meis.length);
  if (!list.length) return null;
  return list.sort((a, b) => (a.lastUpdate || `${a.editionYear}-01-01`).localeCompare(b.lastUpdate || `${b.editionYear}-01-01`)).pop();
}

/**
 * Skor indikator setelah tindak lanjut yang diisi di Prioritas Aksi (bukan simulasi).
 * Diabaikan bila laporan rating yang lebih baru sudah memuat skor yang sama atau lebih baik.
 */
export function confirmedSus(p, latest) {
  const out = {}, T = p.actionTracker || {};
  for (const m of latest.meis || []) for (const i of m.indicators || []) {
    const tr = T[`sus::${i.code || i.name}::${m.name}`];
    if (!tr || tr.score == null || tr.score === '') continue;
    if (+tr.score === i.raw || (i.raw > +tr.score)) continue;
    out[`${m.name}|${i.name}`] = +tr.score;
  }
  return out;
}

/** Skor key issue MSCI setelah tindak lanjut (Prioritas Aksi). */
export function confirmedMsci(p, keyIssues) {
  const out = {}, T = p.actionTracker || {};
  for (const k of keyIssues || []) {
    const tr = T[`msci-ki::${k.name}`];
    if (!tr || tr.score == null || tr.score === '' || +tr.score <= +k.score) continue;
    out[k.name] = +tr.score;
  }
  return out;
}

export function susModel(p) {
  const eds = susEditions(p);
  const latest = latestFullSus(p);
  if (!latest) return { eds, latest: null };
  const { latest: sr, previous: srPrev } = pickSr(p.sr, latest.dataFY);
  const signals = buildSignals(latest, sr, srPrev);
  const proj = project(latest, signals, p.overrides.sus || {}, confirmedSus(p, latest));
  const targetYear = latest.editionYear + 1;
  const hasProjection = !!sr || proj.changed;
  const prev = eds.filter((e) => e.editionYear < latest.editionYear).pop() || null;
  return { eds, latest, prev, sr, srPrev, signals, proj, targetYear, hasProjection };
}

export const byDate = (obj) => Object.values(obj || {}).filter((x) => x && x.date).sort((a, b) => a.date.localeCompare(b.date));

export function msciModel(p) {
  const actions = byDate(p.msci);
  const updates = byDate(p.msciUpdates);
  const checks = actions.map((a, i) => checkAction(a, actions[i - 1]));
  const latest = actions[actions.length - 1] || null;
  const prev = actions[actions.length - 2] || null;
  const candidates = updates.filter((u) => !latest || u.date >= latest.date);
  let latestUpdate = candidates[candidates.length - 1] || null;
  if (latestUpdate && !(latestUpdate.keyIssues || []).length) {
    const withKi = [...candidates].reverse().find((u) => (u.keyIssues || []).length);
    if (withKi) {
      latestUpdate = Object.assign({}, withKi, latestUpdate, {
        keyIssues: withKi.keyIssues,
        subIndicators: withKi.subIndicators,
        keyIssuesFrom: withKi.date
      });
    }
  }
  const conf = latestUpdate ? confirmedMsci(p, latestUpdate.keyIssues) : {};
  const ind = latestUpdate ? indication(latestUpdate, latest, Object.assign({}, p.overrides.msci || {}, conf)) : null;
  if (ind) {
    const ov = p.overrides.msci || {};
    ind.confirmed = conf;
    ind.hasConfirmed = Object.keys(conf).length > 0;
    ind.hasSim = Object.keys(ov).some((k) => ov[k] !== '' && ov[k] != null && !(k in conf));
  }
  const srYears = years(p.sr);
  const srNew = latest && latest.dataFY ? srYears.filter((y) => y > latest.dataFY).pop() : null;
  const srSignals = srNew ? msciSrSignals(p.sr[srNew]) : {};
  return { actions, updates, checks, latest, prev, latestUpdate, ind, conf, eds: actions, srNew, srSignals };
}

/** Simpan snapshot proyeksi agar bisa dibandingkan saat rating resmi keluar. */
export function snapshotProjections(p) {
  const s = susModel(p);
  if (s.latest && s.hasProjection && !p.sus[s.targetYear]) {
    p.projections.sus[s.targetYear] = { lo: +s.proj.opt.toFixed(2), hi: +s.proj.pes.toFixed(2), mid: +s.proj.mid.toFixed(2), basedOnSr: s.sr ? s.sr.year : null, fromEdition: s.latest.editionYear, savedAt: new Date().toISOString() };
  }
}

export function accuracy(p) {
  const rows = [];
  for (const y of years(p.projections.sus)) {
    const pr = p.projections.sus[y], act = p.sus[y];
    if (act && act.score != null) rows.push({ provider: 'Sustainalytics', year: y, projected: `${pr.mid} (${pr.lo}–${pr.hi})`, actual: act.score, diff: +(act.score - pr.mid).toFixed(2), inRange: act.score >= pr.lo - 0.05 && act.score <= pr.hi + 0.05 });
  }
  const m = msciModel(p);
  for (const u of m.updates) {
    const next = m.actions.find((a) => a.date > u.date);
    const before = m.actions.filter((a) => a.date <= u.date).pop();
    if (!next || !before) continue;
    const ind = indication(u, before);
    if (!ind || ind.ias == null) continue;
    rows.push({ provider: 'MSCI', year: next.date, projected: `${ind.ias.toFixed(2)} (${ind.letter}) dari update ${u.date}`, actual: `${next.ias ?? '–'} (${next.letter})`, diff: next.ias != null ? +(next.ias - ind.ias).toFixed(2) : null, inRange: ind.letter === next.letter });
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
  const src = m.latestUpdate || m.latest;
  if (src && m.latest) {
    const min = src.min ?? m.latest.min, max = src.max ?? m.latest.max;
    for (const k of src.keyIssues || []) {
      if (k.info) continue;
      const atAction = (m.latest.keyIssues || []).find((x) => x.name === k.name);
      const delta = atAction ? k.score - atAction.score : null;
      const gapAvg = k.industryAvg != null ? k.score - k.industryAvg : null;
      const per = iasPerPoint(k.weight, min, max);
      const topic = KI_TOPIC.find(([re]) => re.test(k.name));
      const sentences = (m.latest.summary || []).flatMap((t) => t.split(/(?<=\.)\s+(?=[A-Z])/));
      const neg = (t) => (/however|lack|lag|no evidence|limited|concern|exposed/i.test(t) ? 0 : 1);
      const justification = topic ? sentences.filter((t) => topic[1].test(t)).sort((a, b) => neg(a) - neg(b)).slice(0, 2) : [];
      let priority = 'Rendah';
      if ((delta != null && delta <= -0.3) || (gapAvg != null && gapAvg <= -1 && (k.weight == null || k.weight >= 10 || /Governance/.test(k.name)))) priority = 'Tinggi';
      else if (gapAvg != null && gapAvg < 0) priority = 'Sedang';
      rows.push({ provider: 'MSCI', name: k.name, meis: [], raw: [k.score], weight: k.weight, score: k.score, atAction: atAction ? atAction.score : null, delta, industryAvg: k.industryAvg ?? null, gapAvg, perPoint: per,
        gainToAvg: per != null && gapAvg != null && gapAvg < 0 ? -gapAvg * per : null, potential: null,
        priority, notes: k.notes || [], justification, srSignals: m.srSignals[k.name] || [], srYear: m.srNew, actionDate: m.latest.date, updateDate: m.latestUpdate ? m.latestUpdate.date : null,
        reason: [delta != null && delta < 0 ? `Turun ${Math.abs(delta).toFixed(1)} sejak rating action ${m.latest.date}.` : '', gapAvg != null && gapAvg < 0 ? `Di bawah rata-rata industri (${k.industryAvg}).` : '', ...(k.notes || [])].filter(Boolean).join(' '),
        rec: msciRec(k.name), signal: null });
    }
  }
  const order = { Tinggi: 0, 'Quick win': 1, Sedang: 2, Rendah: 3 };
  return rows.sort((x, y) => order[x.priority] - order[y.priority] || (x.potential ?? 0) - (y.potential ?? 0) || (y.gainToAvg ?? 0) - (x.gainToAvg ?? 0));
}

export function targetStatusSus(p, year, value) {
  const t = p.targets.sus[year];
  if (t == null || value == null) return null;
  return { target: +t, ok: value <= +t, gap: value - t };
}

const KI_TOPIC = [[/Health/i, /safety|fatalit/i], [/Carbon/i, /GHG|carbon|decarboni/i], [/Biodiversity/i, /biodiversity|oil spill/i], [/Community/i, /communit/i], [/Toxic/i, /toxic|waste|spill/i], [/Governance/i, /governance|board|state-owned|government/i], [/Behavio/i, /ethic|corrupt/i]];

export function msciRec(name) {
  return MSCI_REC[name] || `Tinjau catatan MSCI untuk ${name} dan pastikan data pendukung terbaru ada di SR dan website berikutnya.`;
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

/**
 * Lengkapi laporan Sustainalytics parsial yang tidak memuat tanggal full update atau tabel MEI.
 * - Full update / tahun edisi diambil dari edisi tersimpan terbaru yang full update-nya <= last update laporan ini.
 * - Bila tabel MEI tidak terbaca, rincian MEI diambil dari edisi tersimpan, dan skor utama memakai laporan ini.
 * Mengembalikan objek edisi yang siap disimpan di P.sus[editionYear].
 */
export function resolveSusPartial(p, r) {
  const eds = Object.values(p.sus || {}).filter((e) => e && !e.summaryOnly && e.fullUpdate);
  if (!r.fullUpdate && r.lastUpdate && !r.legacyFormat) {
    const base = eds.filter((e) => e.fullUpdate <= r.lastUpdate).sort((a, b) => a.fullUpdate.localeCompare(b.fullUpdate)).pop();
    if (base) {
      r.fullUpdate = base.fullUpdate;
      r.editionYear = base.editionYear;
      if (r.dataFY == null) r.dataFY = base.dataFY;
      r.history = [];
      r.warnings = (r.warnings || []).concat(`Tanggal full update tidak terbaca; memakai full update ${base.fullUpdate} dari laporan sebelumnya.`);
    }
  }
  const cur = p.sus[r.editionYear];
  if ((!r.meis || !r.meis.length) && cur && cur.meis && cur.meis.length) {
    return Object.assign({}, cur, {
      score: r.score ?? cur.score,
      category: r.category || cur.category,
      exposure: r.exposure && r.exposure.score != null ? r.exposure : cur.exposure,
      management: r.management && r.management.score != null ? r.management : cur.management,
      lastUpdate: r.lastUpdate,
      fullUpdate: r.fullUpdate || cur.fullUpdate,
      meisFrom: cur.meisFrom || cur.lastUpdate,
      warnings: (r.warnings || []).concat(`Rincian MEI belum ada di laporan ini; memakai rincian dari laporan ${cur.lastUpdate}.`)
    });
  }
  return Object.assign({}, r, { meisFrom: null });
}
