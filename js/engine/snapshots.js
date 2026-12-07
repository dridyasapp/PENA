// js/engine/snapshots.js — Snapshot laporan rating: klasifikasi pembaruan penuh/parsial,
// perbandingan adaptif lintas format & tanggal unik, serta generator atribusi faktor perubahan.

const round = (x, d = 2) => (x == null || isNaN(x) ? null : +(+x).toFixed(d));

const normKey = (s) => String(s || '')
  .toLowerCase()
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const ALIAS_MAP = {
  'carbon products': 'carbon products and services',
  'occupational health and safety': 'health and safety',
  'emissions effluents and waste': 'emissions effluents and waste',
  'corporate governance': 'corporate governance'
};

const canonical = (s) => {
  const n = normKey(s);
  return ALIAS_MAP[n] || n;
};

function compactSus(r) {
  return {
    score: r.score, category: r.category,
    exposure: r.exposure ? r.exposure.score : null,
    management: r.management ? r.management.score : null,
    dataFY: r.dataFY ?? null,
    rank: r.rank || null,
    exposureMetrics: r.exposureMetrics || [],
    overall: r.overall || null,
    peers: (r.peers || []).map((x) => ({ name: x.name, exposure: x.exposure, management: x.management, risk: x.risk, self: !!x.self })),
    meis: (r.meis || []).map((m) => ({
      name: m.name, exposure: m.exposure, management: m.management, unmanaged: m.unmanaged, unmanagedCat: m.unmanagedCat || null, contribution: m.contribution ?? null, page: m.page ?? null,
      beta: m.beta ?? null, mrf: m.mrf ?? null, unmanageable: m.unmanageable ?? null, gap: m.gap ?? null, subExposure: m.subExposure ?? null,
      peers: (m.peers || []).map((x) => ({ name: x.name, exposure: x.exposure, management: x.management, risk: x.risk, self: !!x.self })),
      indicators: (m.indicators || []).map((i) => ({ code: i.code || '', name: i.name, raw: i.raw, weight: i.weight, reason: i.reason || '', fy: i.fy ?? null, source: i.source || null, metrics: i.metrics || [], detailPage: i.detailPage ?? null })),
      events: (m.riskEvents || []).filter((e) => e.category && e.category !== 'None').map((e) => ({ name: e.name, category: e.category }))
    }))
  };
}

function compactMsci(col, r, withSubsIdx) {
  return {
    letter: col.letter ?? null, ias: col.ias ?? null, wakis: col.wakis ?? null, min: col.min ?? null, max: col.max ?? null,
    keyIssues: (col.keyIssues || []).map((k) => ({ name: k.name, score: k.score, weight: k.weight ?? null, exposure: k.exposure ?? null, bsExposure: k.bsExposure ?? null, geoExposure: k.geoExposure ?? null, management: k.management ?? null, industryAvg: k.industryAvg ?? null, quartile: k.quartile ?? null })),
    peers: withSubsIdx ? (r.peers || []) : null,
    subs: (col.subIndicators || []).map((s) => ({ keyIssue: s.keyIssue, theme: s.theme || null, name: s.name, score: s.score ?? null, deduction: s.deduction ?? null, fy: s.fy ?? r.dataFY ?? null, source: s.source || (r.lastDataUpdate ? `MSCI Data Update ${r.lastDataUpdate}` : 'MSCI ESG Ratings Report'), note: s.note || '' })),
    controversies: withSubsIdx ? (r.controversies || []).map((c) => ({ headline: c.headline, assessment: c.assessment })) : null,
    metricChanges: withSubsIdx ? (r.metricChanges || []) : null,
    dataFY: r.dataFY ?? null, lastDataUpdate: r.lastDataUpdate || null
  };
}

/** Tetapkan jenis (penuh/parsial) ulang untuk semua snapshot satu lembaga. */
function reclassify(P, provider) {
  if (provider === 'sustainalytics') {
    const reps = P.snapshots.filter((x) => x.provider === provider && x.origin === 'report' && x.base && x.base !== 'momentum' && x.base !== 'legacy');
    for (const s of reps) {
      if (s.base !== s.date) continue;
      const fixed = reps.filter((x) => x !== s && x.base !== x.date && x.base < s.date && (s.editionYear == null || x.editionYear === s.editionYear)).map((x) => x.base).sort().pop();
      if (fixed) s.base = fixed;
    }
  }
  const own = P.snapshots.filter((x) => x.provider === provider && x.origin === 'report');
  for (const s of own) {
    if (s.kindOverride === 'full') s.base = s.date;
    else if (s.kindOverride === 'legacy') s.base = 'legacy';
    else if (s.kindOverride === 'partial') {
      const f = own.filter((x) => x !== s && x.date < s.date && (x.kindOverride === 'full' || (x.kindOverride == null && x.base === x.date))).map((x) => x.date).sort().pop();
      const okBase = /^\d{4}-\d{2}-\d{2}$/.test(s.base || '') && s.base < s.date;
      s.base = f && (!okBase || f > s.base) ? f : okBase ? s.base : 'unknown-full';
    }
  }
  for (const s of P.snapshots) if (s.provider === provider) s.kind = s.base === 'legacy' ? 'legacy' : s.date === s.base ? 'full' : 'partial';
}

function upsert(P, snap) {
  const i = P.snapshots.findIndex((s) => s.provider === snap.provider && s.date === snap.date);
  if (i >= 0) {
    const old = P.snapshots[i];
    if (old.origin === 'report' && snap.origin !== 'report') return { snap: old, added: false };
    if (hasDetail(old) && !hasDetail(Object.assign({}, old, snap))) {
      const keep = { meis: old.meis, keyIssues: old.keyIssues, subs: old.subs, exposureMetrics: old.exposureMetrics };
      P.snapshots[i] = Object.assign({}, old, snap, Object.fromEntries(Object.entries(keep).filter(([, v]) => v != null)));
      return { snap: P.snapshots[i], added: false };
    }
    P.snapshots[i] = Object.assign({}, old, snap);
    return { snap: P.snapshots[i], added: false };
  }
  P.snapshots.push(snap);
  return { snap, added: true };
}

/** Simpan laporan sebagai snapshot. Hasil: snapshot utama laporan tersebut dan status penambahan. */
export function addSnapshots(P, r, meta = {}) {
  if (!Array.isArray(P.snapshots)) P.snapshots = [];
  let main = null, added = false;
  if (r.type === 'sustainalytics') {
    const date = r.lastUpdate || r.fullUpdate;
    if (!date) return null;
    const res = upsert(P, Object.assign({ id: `sus:${date}`, provider: 'sustainalytics', date, base: r.fullUpdate || (r.legacyFormat ? 'legacy' : date), editionYear: r.editionYear, origin: 'report', doc: meta.hash || null, name: meta.name || '' }, compactSus(r)));
    main = res.snap; added = res.added;
    for (const h of r.history || []) {
      if (h.year === r.editionYear || h.score == null || !r.lastUpdate) continue;
      const d = `${+r.lastUpdate.slice(0, 4) - (r.editionYear - h.year)}${r.lastUpdate.slice(4)}`;
      if (P.snapshots.some((x) => x.provider === 'sustainalytics' && x.date === d)) continue;
      P.snapshots.push({ id: `sus:${d}`, provider: 'sustainalytics', date: d, base: 'momentum', editionYear: h.year, origin: 'momentum', doc: meta.hash || null, name: meta.name || '',
        score: h.score, category: null, exposure: h.exposure ?? null, management: h.management ?? null, dataFY: null, meis: [] });
    }
    reclassify(P, 'sustainalytics');
  } else if (r.type === 'msci') {
    const cols = [r.prior, r.last, r.update];
    const mainCol = r.update && r.update.date ? 2 : 1;
    cols.forEach((c, idx) => {
      if (!c || !c.date) return;
      const isMain = idx === mainCol;
      const base = idx === 2 ? (r.last && r.last.date) || c.date : c.date;
      const snap = Object.assign({ id: `msci:${c.date}`, provider: 'msci', date: c.date, base, origin: isMain ? 'report' : 'column', doc: meta.hash || null, name: meta.name || '' }, compactMsci(c, r, isMain));
      if (idx === 2 && snap.letter == null && r.last) snap.letter = r.last.letter;
      const res = upsert(P, snap);
      if (isMain) { main = res.snap; added = res.added; }
    });
    reclassify(P, 'msci');
  }
  return main ? { snap: main, added } : null;
}

export function listSnapshots(P, provider) {
  return (P.snapshots || []).filter((s) => s.provider === provider).sort((a, b) => a.date.localeCompare(b.date));
}

export function hasDetail(x) {
  if (!x || x.origin === 'momentum') return false;
  return x.provider === 'msci' ? (x.keyIssues || []).length > 0 : (x.meis || []).length > 0;
}

export function comparePair(P, provider, mode) {
  const l = listSnapshots(P, provider).filter(hasDetail);
  const B = l[l.length - 1] || null;
  const before = B ? l.filter((x) => x.date < B.date) : [];
  const full = before.filter((x) => x.kind === 'full').pop() || null;
  const prev = before[before.length - 1] || null;
  const can = { full: !!full, prev: !!prev };
  const m = mode === 'prev' ? 'prev' : mode === 'full' ? 'full' : (full ? 'full' : 'prev');
  const A = m === 'full' ? full : prev;
  return { a: A, b: B, mode: m, can, full, prev };
}

export function defaultPair(P, provider) {
  const r = comparePair(P, provider);
  return [r.a, r.b];
}

function push(out, area, item, from, to, opts = {}) {
  const a = from == null ? null : from, b = to == null ? null : to;
  if (a === b) return;
  const num = typeof a === 'number' || typeof b === 'number';
  const delta = num && a != null && b != null ? round(b - a) : null;
  if (num && delta != null && Math.abs(delta) < 0.005) return;
  let dir = 'info';
  if (delta != null) dir = (opts.lowerBetter ? delta < 0 : delta > 0) ? 'better' : 'worse';
  else if (opts.dir) dir = opts.dir;
  out.push({
    area,
    item,
    from: a,
    to: b,
    delta,
    dir,
    group: opts.group || '',
    factor: opts.factor || 'kinerja',
    note: opts.note || ''
  });
}

const LETTERS = ['CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA'];

/** Daftar perubahan dari snapshot a ke snapshot b (lembaga sama) beserta deteksi faktor perubahan. */
export function diffSnapshots(a, b) {
  const out = [];
  if (!a || !b) return out;
  if (b.provider === 'sustainalytics') {
    push(out, 'Skor', 'ESG Risk Score', a.score, b.score, { lowerBetter: true, factor: 'total' });
    push(out, 'Skor', 'Kategori risiko', a.category, b.category, { factor: 'total' });
    push(out, 'Skor', 'Exposure', a.exposure, b.exposure, { lowerBetter: true, factor: 'exposure' });
    push(out, 'Skor', 'Management', a.management, b.management, { factor: 'kinerja' });
    if (a.overall && b.overall) {
      push(out, 'Skor', 'Risiko tidak dapat dikelola', a.overall.unmanageable, b.overall.unmanageable, { lowerBetter: true, factor: 'exposure' });
      push(out, 'Skor', 'Celah manajemen', a.overall.gap, b.overall.gap, { lowerBetter: true, factor: 'kinerja' });
    }

    const am = new Map((a.meis || []).map((m) => [canonical(m.name), m]));
    const bm = new Map((b.meis || []).map((m) => [canonical(m.name), m]));

    // 1. MEI yang dihapus pada laporan baru
    for (const [keyM, p] of am) {
      if (!bm.has(keyM)) {
        out.push({
          area: 'MEI', item: `${p.name} (Dihapus dari cakupan)`, from: p.unmanaged, to: null,
          delta: p.unmanaged != null ? round(-p.unmanaged) : null, dir: 'better', group: p.name,
          factor: 'struktur-hapus', note: `MEI ini dinilai pada ${a.date} (Unmanaged ${p.unmanaged}), namun tidak lagi menjadi isu material pada ${b.date}.`
        });
      }
    }

    // 2. MEI bertahan dan MEI baru
    for (const m of b.meis || []) {
      const keyM = canonical(m.name);
      const p = am.get(keyM);
      if (!p) {
        out.push({
          area: 'MEI', item: `${m.name} (MEI Baru)`, from: null, to: m.unmanaged,
          delta: m.unmanaged, dir: 'worse', group: m.name,
          factor: 'struktur-baru', note: `Isu material baru yang ditambahkan pada edisi ${b.date}, menyumbang +${m.unmanaged} poin risiko.`
        });
        continue;
      }

      push(out, 'MEI', `${m.name} · Unmanaged Risk`, p.unmanaged, m.unmanaged, { lowerBetter: true, group: m.name, factor: 'total' });
      push(out, 'MEI', `${m.name} · Exposure`, p.exposure, m.exposure, { lowerBetter: true, group: m.name, factor: 'exposure' });
      push(out, 'MEI', `${m.name} · Management`, p.management, m.management, { group: m.name, factor: 'kinerja' });
      if (p.contribution != null && m.contribution != null && Math.abs(m.contribution - p.contribution) >= 0.5) {
        push(out, 'MEI', `${m.name} · Kontribusi (%)`, p.contribution, m.contribution, { lowerBetter: true, group: m.name, factor: 'bobot' });
      }

      const aiByCode = new Map((p.indicators || []).filter((i) => i.code).map((i) => [i.code, i]));
      const aiByName = new Map((p.indicators || []).map((i) => [canonical(i.name), i]));
      const matchedPrev = new Set();

      for (const i of m.indicators || []) {
        const q = (i.code && aiByCode.get(i.code)) || aiByName.get(canonical(i.name));
        const label = `${i.code ? i.code + ' ' : ''}${i.name}`;
        if (q) {
          matchedPrev.add(q);
          if (q.raw !== i.raw) {
            const note = i.reason && i.reason !== q.reason
              ? `Penilai (${b.date}): ${i.reason}`
              : (i.reason || '');
            push(out, 'Indikator', label, q.raw, i.raw, { group: m.name, factor: 'kinerja', note });
          }
          if (q.weight != null && i.weight != null && Math.abs(i.weight - q.weight) >= 0.5) {
            push(out, 'Bobot Indikator', `${label} (Bobot %)`, q.weight, i.weight, { group: m.name, factor: 'bobot', note: `Bobot penilaian bergeser dari ${q.weight}% menjadi ${i.weight}%.` });
          }
        } else {
          out.push({
            area: 'Indikator', item: `${label} (Indikator Baru)`, from: null, to: i.raw,
            delta: null, dir: 'info', group: m.name, factor: 'struktur-baru',
            note: `Indikator baru (bobot ${i.weight ?? '–'}%, skor ${i.raw}). ${i.reason || ''}`.trim()
          });
        }
      }

      for (const q of p.indicators || []) {
        if (!matchedPrev.has(q)) {
          const label = `${q.code ? q.code + ' ' : ''}${q.name}`;
          out.push({
            area: 'Indikator', item: `${label} (Dihapus)`, from: q.raw, to: null,
            delta: null, dir: 'info', group: m.name, factor: 'struktur-hapus',
            note: `Indikator ini ada pada ${a.date} (skor ${q.raw}, bobot ${q.weight ?? '–'}%) tetapi tidak lagi dipakai pada ${b.date}.`
          });
        }
      }

      for (const x of (b.exposureMetrics || []).filter((e) => canonical(e.mei) === keyM)) {
        const px = (a.exposureMetrics || []).find((e) => canonical(e.metric) === canonical(x.metric));
        const nv = (v) => String(v || '').replace(/,/g, '').trim();
        if (px && nv(px.value) !== nv(x.value)) {
          out.push({ area: 'Data exposure', item: `${x.metric} FY${x.fy || ''}`, from: px.value, to: x.value, delta: null, dir: 'info', group: m.name, factor: 'exposure' });
        }
      }

      const ae = new Map((p.events || []).map((e) => [canonical(e.name), e]));
      for (const e of m.events || []) {
        const pe = ae.get(canonical(e.name));
        if (!pe || pe.category !== e.category) {
          push(out, 'Insiden', e.name, pe ? pe.category : 'None', e.category, { dir: 'worse', group: m.name, factor: 'insiden' });
        }
      }
      for (const [nk, pe] of ae) {
        if (!(m.events || []).some((e) => canonical(e.name) === nk)) {
          push(out, 'Insiden', pe.name, pe.category, 'None', { dir: 'better', group: m.name, factor: 'insiden' });
        }
      }
    }
  } else {
    const li = (x) => LETTERS.indexOf(x);
    if (a.letter !== b.letter) {
      push(out, 'Rating', 'Huruf rating', a.letter, b.letter, { dir: li(b.letter) > li(a.letter) ? 'better' : 'worse', factor: 'total' });
    }
    push(out, 'Rating', 'Industry-Adjusted Score', a.ias, b.ias, { factor: 'total' });
    push(out, 'Rating', 'WAKIS', a.wakis, b.wakis, { factor: 'kinerja' });

    if (a.min != null && b.min != null && (Math.abs(a.min - b.min) >= 0.05 || Math.abs((a.max || 0) - (b.max || 0)) >= 0.05)) {
      out.push({
        area: 'Benchmark Industri', item: 'Rentang Skor Industri (Min–Max)',
        from: `${a.min}–${a.max}`, to: `${b.min}–${b.max}`, delta: null, dir: 'info', group: 'Kalibrasi Industri',
        factor: 'benchmark',
        note: `Batas skor peer industri bergeser dari ${a.min}–${a.max} menjadi ${b.min}–${b.max}, yang memengaruhi konversi WAKIS ke IAS.`
      });
    }

    const ak = new Map((a.keyIssues || []).map((k) => [canonical(k.name), k]));
    const bk = new Map((b.keyIssues || []).map((k) => [canonical(k.name), k]));

    for (const [nk, p] of ak) {
      if (!bk.has(nk)) {
        out.push({
          area: 'Key Issue', item: `${p.name} (Dihapus)`, from: p.score, to: null,
          delta: null, dir: 'info', group: p.name.replace(/ Pillar$/, ''), factor: 'struktur-hapus',
          note: `Key Issue ini dinilai pada ${a.date} (skor ${p.score}, bobot ${p.weight ?? '–'}%), namun dikeluarkan dari model pada ${b.date}.`
        });
      }
    }

    for (const k of b.keyIssues || []) {
      const nk = canonical(k.name);
      const p = ak.get(nk);
      const grp = k.name.replace(/ Pillar$/, '');
      if (!p) {
        out.push({
          area: 'Key Issue', item: `${k.name} (Key Issue Baru)`, from: null, to: k.score,
          delta: null, dir: 'info', group: grp, factor: 'struktur-baru',
          note: `Key Issue baru ditambahkan pada ${b.date} dengan skor ${k.score} dan bobot ${k.weight ?? '–'}%.`
        });
        continue;
      }
      push(out, 'Key Issue', k.name, p.score, k.score, { group: grp, factor: 'kinerja' });
      if (p.weight != null && k.weight != null && Math.abs(p.weight - k.weight) >= 0.5) {
        push(out, 'Bobot Key Issue', `${k.name} (Bobot %)`, p.weight, k.weight, { group: grp, factor: 'bobot', note: `Bobot isu berubah dari ${p.weight}% menjadi ${k.weight}%.` });
      }
      if (!/Pillar$/.test(k.name)) {
        if (p.exposure != null && k.exposure != null) push(out, 'Key Issue', `${k.name} · Exposure`, p.exposure, k.exposure, { lowerBetter: true, group: k.name, factor: 'exposure' });
        if (p.management != null && k.management != null) push(out, 'Key Issue', `${k.name} · Management`, p.management, k.management, { group: k.name, factor: 'kinerja' });
      }
    }

    const subKey = (s) => `${canonical(s.keyIssue)}::${canonical(s.name)}`;
    const as = new Map((a.subs || []).map((s) => [subKey(s), s]));
    const bs = new Map((b.subs || []).map((s) => [subKey(s), s]));

    for (const [sk, p] of as) {
      if (!bs.has(sk)) {
        out.push({
          area: 'Sub-indikator', item: `${p.name} (Dihapus)`, from: p.deduction ?? p.score, to: null,
          delta: null, dir: 'info', group: p.keyIssue, factor: 'struktur-hapus',
          note: `Sub-indikator pada ${a.date} yang tidak lagi muncul pada ${b.date}.`
        });
      }
    }

    for (const s of b.subs || []) {
      const sk = subKey(s);
      const p = as.get(sk);
      if (!p) {
        out.push({
          area: 'Sub-indikator', item: `${s.name} (Baru)`, from: null, to: s.deduction ?? s.score,
          delta: null, dir: 'info', group: s.keyIssue, factor: 'struktur-baru',
          note: `Sub-indikator baru pada ${b.date}.`
        });
        continue;
      }
      if (s.deduction != null || p.deduction != null) {
        push(out, 'Deduksi', s.theme ? `${s.name} (${s.theme})` : s.name, p.deduction, s.deduction, { group: s.keyIssue, factor: 'kinerja' });
      } else {
        push(out, 'Sub-indikator', s.name, p.score, s.score, { group: s.keyIssue, factor: 'kinerja' });
      }
    }

    const ac = new Set((a.controversies || []).map((c) => canonical(c.headline)));
    for (const c of b.controversies || []) {
      if (a.controversies && !ac.has(canonical(c.headline))) {
        out.push({ area: 'Kontroversi', item: c.headline, from: null, to: c.assessment, delta: null, dir: 'worse', group: 'Kontroversi', factor: 'insiden' });
      }
    }
    for (const m of b.metricChanges || []) {
      if (m.date > a.date && m.date <= b.date) {
        out.push({ area: 'Metrik Tata Kelola', item: m.metric, from: null, to: m.change, delta: m.delta, dir: m.delta > 0 ? 'better' : m.delta < 0 ? 'worse' : 'info', group: 'Metrik tata kelola', factor: 'kinerja', note: m.note || '' });
      }
    }
  }
  return out;
}

/**
 * Narasi penjelasan otomatis tentang MENGAPA skor berubah antara dua laporan unik (a -> b),
 * memisahkan faktor kinerja vs perubahan struktur/metodologi/bobot/benchmark.
 */
export function explainDiff(a, b, rows) {
  if (!a || !b) return [];
  const notes = [];
  const added = rows.filter((r) => r.factor === 'struktur-baru');
  const removed = rows.filter((r) => r.factor === 'struktur-hapus');
  const reweighted = rows.filter((r) => r.factor === 'bobot');
  const bench = rows.find((r) => r.factor === 'benchmark');
  const betterInd = rows.filter((r) => (r.area === 'Indikator' || r.area === 'Sub-indikator' || r.area === 'Deduksi') && r.dir === 'better');
  const worseInd = rows.filter((r) => (r.area === 'Indikator' || r.area === 'Sub-indikator' || r.area === 'Deduksi') && r.dir === 'worse');

  if (a.kind === 'legacy' || b.kind === 'legacy') {
    notes.push(`Perbandingan lintas format laporan (${a.kind === 'legacy' ? 'Format Lama' : 'Global Access'} → ${b.kind === 'legacy' ? 'Format Lama' : 'Global Access'}): perbedaan skor sebagian dipengaruhi pembaruan metodologi.`);
  }
  if (added.length || removed.length) {
    const parts = [];
    if (added.length) parts.push(`${added.length} item baru ditambahkan (${added.slice(0, 2).map((x) => x.item.replace(/ \(.*\)$/, '')).join(', ')}${added.length > 2 ? ', dll.' : ''})`);
    if (removed.length) parts.push(`${removed.length} item dihapus dari cakupan`);
    notes.push(`Perubahan Struktur Penilaian: ${parts.join(' dan ')}.`);
  }
  if (reweighted.length) {
    notes.push(`Pergeseran Bobot: ${reweighted.length} isu/indikator mengalami penyesuaian bobot penilaian.`);
  }
  if (bench) {
    notes.push(bench.note);
  }
  if (betterInd.length || worseInd.length) {
    const topUp = [...betterInd].sort((x, y) => Math.abs(y.delta || 0) - Math.abs(x.delta || 0))[0];
    const topDn = [...worseInd].sort((x, y) => Math.abs(y.delta || 0) - Math.abs(x.delta || 0))[0];
    const p = [];
    if (topUp) p.push(`kenaikan tertinggi pada "${topUp.item}" (${topUp.from} → ${topUp.to})`);
    if (topDn) p.push(`penurunan terdalam pada "${topDn.item}" (${topDn.from} → ${topDn.to})`);
    notes.push(`Faktor Kinerja Indikator: ${betterInd.length} indikator membaik dan ${worseInd.length} memburuk, terutama ${p.join(' serta ')}.`);
  }
  return notes;
}

/** Semua perubahan antar-snapshot berurutan, untuk Excel "Log Perubahan". */
export function changeLog(P) {
  const rows = [];
  for (const prov of ['sustainalytics', 'msci']) {
    const l = listSnapshots(P, prov).filter(hasDetail);
    for (let i = 1; i < l.length; i++) for (const d of diffSnapshots(l[i - 1], l[i])) rows.push(Object.assign({ provider: prov, fromDate: l[i - 1].date, toDate: l[i].date, kind: l[i].kind }, d));
  }
  return rows;
}

export function snapshotOfDoc(P, hash) {
  return (P.snapshots || []).find((x) => x.doc === hash && x.origin === 'report') || null;
}

export function setSnapshotKind(P, hash, kind) {
  const s = snapshotOfDoc(P, hash);
  if (!s) return null;
  if (kind) s.kindOverride = kind; else { delete s.kindOverride; if (s.autoBase !== undefined) { s.base = s.autoBase; delete s.autoBase; } }
  if (kind && s.autoBase === undefined) s.autoBase = s.base;
  reclassify(P, s.provider);
  return s;
}

export function setSnapshotDate(P, hash, date) {
  const s = snapshotOfDoc(P, hash);
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (P.snapshots.some((x) => x !== s && x.provider === s.provider && x.date === date && x.origin !== 'momentum')) return null;
  P.snapshots = P.snapshots.filter((x) => !(x.provider === s.provider && x.date === date && x.origin === 'momentum'));
  const wasFull = s.base === s.date;
  s.date = date; s.id = `${s.provider === 'msci' ? 'msci' : 'sus'}:${date}`;
  if (wasFull && s.base !== 'legacy') s.base = date;
  reclassify(P, s.provider);
  return s;
}

export function removeSnapshotsOfDoc(P, hash) {
  if (!Array.isArray(P.snapshots)) return;
  P.snapshots = P.snapshots.filter((s) => s.doc !== hash);
  reclassify(P, 'sustainalytics'); reclassify(P, 'msci');
}

export function seedSnapshots(P) {
  if (Array.isArray(P.snapshots)) return false;
  P.snapshots = [];
  for (const y of Object.keys(P.sus || {})) {
    const d = P.sus[y];
    if (d && !d.summaryOnly && (d.lastUpdate || d.fullUpdate)) addSnapshots(P, Object.assign({ type: 'sustainalytics' }, d));
  }
  for (const d of Object.values(P.msci || {})) {
    if (!d || !d.date || !(d.keyIssues || []).length) continue;
    P.snapshots.push(Object.assign({ id: `msci:${d.date}`, provider: 'msci', date: d.date, base: d.date, origin: 'column', doc: null, name: '' }, compactMsci(d, {}, false)));
  }
  for (const u of Object.values(P.msciUpdates || {})) {
    if (!u || !u.date) continue;
    upsert(P, Object.assign({ id: `msci:${u.date}`, provider: 'msci', date: u.date, base: u.ratingDate || u.date, origin: 'report', doc: null, name: '' }, compactMsci(u, u, true)));
  }
  reclassify(P, 'sustainalytics'); reclassify(P, 'msci');
  return true;
}

export function normalizeSnapshots(P) {
  if (!Array.isArray(P.snapshots)) return;
  reclassify(P, 'sustainalytics'); reclassify(P, 'msci');
}

export function presetPair(P, provider, mode, toId) {
  const l = listSnapshots(P, provider);
  if (!l.length) return null;
  const B = l.find((x) => x.id === toId) || l[l.length - 1];
  const before = l.filter((x) => x.date < B.date);
  if (mode === 'prev') return before.length ? { a: before[before.length - 1].id, b: B.id } : null;
  if (mode === 'full') { const f = before.filter((x) => x.kind === 'full').pop(); return f ? { a: f.id, b: B.id } : null; }
  if (mode === 'fullfull') { const f = l.filter((x) => x.kind === 'full'); return f.length >= 2 ? { a: f[f.length - 2].id, b: f[f.length - 1].id } : null; }
  return null;
}
