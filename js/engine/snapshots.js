// js/engine/snapshots.js — Snapshot laporan rating: klasifikasi pembaruan penuh/parsial dan perbandingan dua laporan.
//
// Setiap laporan yang diunggah disimpan sebagai snapshot di P.snapshots (tidak menimpa laporan lain).
//   Sustainalytics: base = tanggal full update. Bila "last update" lebih baru dari full update = parsial.
//   MSCI:           base = tanggal rating action. Bila "last report update" lebih baru dari rating action = parsial.
// Perbandingan bawaan selalu laporan terbaru vs laporan dengan tanggal update tepat sebelumnya.
// Laporan MSCI memuat tiga kolom drill-down (prior action, last action, last update), sehingga snapshot
// rating action ikut terbentuk dari kolom tabel bila PDF aslinya tidak diunggah.

const round = (x, d = 2) => (x == null || isNaN(x) ? null : +(+x).toFixed(d));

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
    subs: (col.subIndicators || []).map((s) => ({ keyIssue: s.keyIssue, theme: s.theme || null, name: s.name, score: s.score ?? null, deduction: s.deduction ?? null })),
    controversies: withSubsIdx ? (r.controversies || []).map((c) => ({ headline: c.headline, assessment: c.assessment })) : null,
    metricChanges: withSubsIdx ? (r.metricChanges || []) : null,
    dataFY: withSubsIdx ? (r.dataFY ?? null) : null
  };
}

/** Tetapkan jenis (penuh/parsial) ulang untuk semua snapshot satu lembaga. */
function reclassify(P, provider) {
  // Laporan yang tanggal full update-nya tidak terbaca tercatat base = tanggalnya sendiri; perbaiki
  // memakai full update laporan lain dari edisi yang sama.
  if (provider === 'sustainalytics') {
    const reps = P.snapshots.filter((x) => x.provider === provider && x.origin === 'report' && x.base && x.base !== 'momentum' && x.base !== 'legacy');
    for (const s of reps) {
      if (s.base !== s.date) continue;
      const fixed = reps.filter((x) => x !== s && x.base !== x.date && x.base < s.date && (s.editionYear == null || x.editionYear === s.editionYear)).map((x) => x.base).sort().pop();
      if (fixed) s.base = fixed;
    }
  }
  // Penuh bila tanggal laporan = tanggal full update / rating action; selain itu parsial.
  // Jenis yang diatur pengguna di Repositori Dokumen menang atas hasil baca otomatis.
  const own = P.snapshots.filter((x) => x.provider === provider && x.origin === 'report');
  for (const s of own) {
    if (s.kindOverride === 'full') s.base = s.date;
    else if (s.kindOverride === 'legacy') s.base = 'legacy';
    else if (s.kindOverride === 'partial') {
      // Pasangkan ke full update terakhir sebelum tanggal laporan ini.
      const f = own.filter((x) => x !== s && x.date < s.date && (x.kindOverride === 'full' || (x.kindOverride == null && x.base === x.date))).map((x) => x.date).sort().pop();
      const okBase = /^\d{4}-\d{2}-\d{2}$/.test(s.base || '') && s.base < s.date;
      s.base = f && (!okBase || f > s.base) ? f : okBase ? s.base : 'unknown-full';
    }
  }
  // Laporan format lama (sebelum Global Access) tidak menyebut full update: jenisnya "format lama".
  for (const s of P.snapshots) if (s.provider === provider) s.kind = s.base === 'legacy' ? 'legacy' : s.date === s.base ? 'full' : 'partial';
}

function upsert(P, snap) {
  const i = P.snapshots.findIndex((s) => s.provider === snap.provider && s.date === snap.date);
  if (i >= 0) {
    const old = P.snapshots[i];
    // Snapshot dari laporan asli tidak ditimpa oleh data kolom laporan lain.
    if (old.origin === 'report' && snap.origin !== 'report') return { snap: old, added: false };
    // Laporan untuk tanggal yang sama tanpa rincian tidak menghapus rincian yang sudah ada.
    if (hasDetail(old) && !hasDetail(Object.assign({}, old, snap))) {
      const keep = { meis: old.meis, keyIssues: old.keyIssues, subs: old.subs, exposureMetrics: old.exposureMetrics };
      P.snapshots[i] = Object.assign({}, old, snap, Object.fromEntries(Object.entries(keep).filter(([, v]) => v != null)));
      return { snap: P.snapshots[i], added: false };
    }
    // Laporan lebih baru untuk tanggal yang sama tetap mengganti isi (mis. revisi teks).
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
    // Momentum di laporan memuat skor ~12 bulan sebelumnya; simpan sebagai titik riwayat (tanpa rincian MEI).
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

/** Laporan yang punya rincian (MEI / key issue) dan bukan titik Momentum: bisa dibandingkan per indikator. */
export function hasDetail(x) {
  if (!x || x.origin === 'momentum') return false;
  return x.provider === 'msci' ? (x.keyIssues || []).length > 0 : (x.meis || []).length > 0;
}

/**
 * Pasangan pembanding. "Ke" selalu laporan terbaru yang punya rincian.
 *  full : vs full update / rating action terakhir sebelum "Ke" (bila "Ke" sendiri full update: full update sebelumnya)
 *  prev : vs laporan dengan rincian tepat sebelum "Ke" (antar-parsial)
 * Hasil: { a, b, mode, can: { full, prev } }
 */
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

/** Snapshot pembanding bawaan (lihat comparePair). */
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
  // Arah: "better" bila perubahan menguntungkan perusahaan.
  let dir = 'info';
  if (delta != null) dir = (opts.lowerBetter ? delta < 0 : delta > 0) ? 'better' : 'worse';
  else if (opts.dir) dir = opts.dir;
  out.push({ area, item, from: a, to: b, delta, dir, group: opts.group || '' });
}

const LETTERS = ['CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA'];

/** Daftar perubahan dari snapshot a ke snapshot b (lembaga sama). */
export function diffSnapshots(a, b) {
  const out = [];
  if (!a || !b) return out;
  if (b.provider === 'sustainalytics') {
    push(out, 'Skor', 'ESG Risk Score', a.score, b.score, { lowerBetter: true });
    push(out, 'Skor', 'Kategori risiko', a.category, b.category);
    push(out, 'Skor', 'Exposure', a.exposure, b.exposure, { lowerBetter: true });
    push(out, 'Skor', 'Management', a.management, b.management);
    // Dekomposisi: ESG Risk Score = risiko yang tidak dapat dikelola + celah manajemen.
    if (a.overall && b.overall) {
      push(out, 'Skor', 'Risiko tidak dapat dikelola', a.overall.unmanageable, b.overall.unmanageable, { lowerBetter: true });
      push(out, 'Skor', 'Celah manajemen', a.overall.gap, b.overall.gap, { lowerBetter: true });
    }
    const am = new Map((a.meis || []).map((m) => [m.name, m]));
    for (const m of b.meis || []) {
      const p = am.get(m.name);
      if (!p) { out.push({ area: 'MEI', item: m.name, from: null, to: m.unmanaged, delta: null, dir: 'info', group: 'MEI baru' }); continue; }
      push(out, 'MEI', `${m.name} · Unmanaged Risk`, p.unmanaged, m.unmanaged, { lowerBetter: true, group: m.name });
      push(out, 'MEI', `${m.name} · Exposure`, p.exposure, m.exposure, { lowerBetter: true, group: m.name });
      push(out, 'MEI', `${m.name} · Management`, p.management, m.management, { group: m.name });
      const ai = new Map((p.indicators || []).map((i) => [i.code || i.name, i]));
      for (const i of m.indicators || []) {
        const q = ai.get(i.code || i.name);
        if (q) push(out, 'Indikator', `${i.code ? i.code + ' ' : ''}${i.name}`, q.raw, i.raw, { group: m.name });
        else out.push({ area: 'Indikator', item: `${i.code ? i.code + ' ' : ''}${i.name}`, from: null, to: i.raw, delta: null, dir: 'info', group: `${m.name} · indikator baru` });
      }
      for (const x of (b.exposureMetrics || []).filter((e) => e.mei === m.name)) {
        const px = (a.exposureMetrics || []).find((e) => e.metric === x.metric);
        const nv = (v) => String(v || '').replace(/,/g, '').trim();
        if (px && nv(px.value) !== nv(x.value)) out.push({ area: 'Data exposure', item: `${x.metric} FY${x.fy || ''}`, from: px.value, to: x.value, delta: null, dir: 'info', group: m.name });
      }
      const ae = new Map((p.events || []).map((e) => [e.name, e.category]));
      for (const e of m.events || []) if (ae.get(e.name) !== e.category) push(out, 'Insiden', e.name, ae.get(e.name) || 'None', e.category, { dir: 'worse', group: m.name });
      for (const [n, c] of ae) if (!(m.events || []).some((e) => e.name === n)) push(out, 'Insiden', n, c, 'None', { dir: 'better', group: m.name });
    }
  } else {
    const li = (x) => LETTERS.indexOf(x);
    if (a.letter !== b.letter) push(out, 'Rating', 'Huruf rating', a.letter, b.letter, { dir: li(b.letter) > li(a.letter) ? 'better' : 'worse' });
    push(out, 'Rating', 'Industry-Adjusted Score', a.ias, b.ias);
    push(out, 'Rating', 'WAKIS', a.wakis, b.wakis);
    const ak = new Map((a.keyIssues || []).map((k) => [k.name, k]));
    for (const k of b.keyIssues || []) {
      const p = ak.get(k.name) || {};
      push(out, 'Key Issue', k.name, p.score, k.score, { group: k.name.replace(/ Pillar$/, '') });
      if (!/Pillar$/.test(k.name)) {
        if (p.exposure != null && k.exposure != null) push(out, 'Key Issue', `${k.name} · Exposure`, p.exposure, k.exposure, { lowerBetter: true, group: k.name });
        if (p.management != null && k.management != null) push(out, 'Key Issue', `${k.name} · Management`, p.management, k.management, { group: k.name });
      }
    }
    const key = (s) => `${s.keyIssue}::${s.name}`;
    const as = new Map((a.subs || []).map((s) => [key(s), s]));
    for (const s of b.subs || []) {
      const p = as.get(key(s));
      if (!p) continue;
      if (s.deduction != null || p.deduction != null) push(out, 'Deduksi', s.theme ? `${s.name} (${s.theme})` : s.name, p.deduction, s.deduction, { group: s.keyIssue });
      else push(out, 'Sub-indikator', s.name, p.score, s.score, { group: s.keyIssue });
    }
    const ac = new Set((a.controversies || []).map((c) => c.headline));
    for (const c of b.controversies || []) if (a.controversies && !ac.has(c.headline)) out.push({ area: 'Kontroversi', item: c.headline, from: null, to: c.assessment, delta: null, dir: 'worse', group: 'Kontroversi' });
    for (const m of b.metricChanges || []) {
      if (m.date > a.date && m.date <= b.date) out.push({ area: 'Metrik Tata Kelola', item: m.metric, from: null, to: m.change, delta: m.delta, dir: m.delta > 0 ? 'better' : m.delta < 0 ? 'worse' : 'info', group: 'Metrik tata kelola', note: m.note || '' });
    }
  }
  return out;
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

/** Snapshot laporan asli milik satu dokumen. */
export function snapshotOfDoc(P, hash) {
  return (P.snapshots || []).find((x) => x.doc === hash && x.origin === 'report') || null;
}

/** Atur jenis laporan secara manual: 'full' | 'partial' | 'legacy' | null (otomatis). */
export function setSnapshotKind(P, hash, kind) {
  const s = snapshotOfDoc(P, hash);
  if (!s) return null;
  if (kind) s.kindOverride = kind; else { delete s.kindOverride; if (s.autoBase !== undefined) { s.base = s.autoBase; delete s.autoBase; } }
  if (kind && s.autoBase === undefined) s.autoBase = s.base;
  reclassify(P, s.provider);
  return s;
}

/** Ubah tanggal laporan (bila salah baca). Hasil: snapshot, atau null bila tanggal sudah dipakai laporan lain. */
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

/** Hapus snapshot milik satu dokumen. */
export function removeSnapshotsOfDoc(P, hash) {
  if (!Array.isArray(P.snapshots)) return;
  P.snapshots = P.snapshots.filter((s) => s.doc !== hash);
  reclassify(P, 'sustainalytics'); reclassify(P, 'msci');
}

/** Bentuk snapshot dari data proyek lama (sebelum fitur snapshot ada). */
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

/** Rapikan klasifikasi snapshot yang tersimpan (dipanggil saat aplikasi dibuka). */
export function normalizeSnapshots(P) {
  if (!Array.isArray(P.snapshots)) return;
  reclassify(P, 'sustainalytics'); reclassify(P, 'msci');
}

/**
 * Pasangan pembanding cepat.
 *  prev     : laporan tepat sebelum "Ke"
 *  full     : full update terakhir sebelum "Ke" (mis. full update tahun lalu)
 *  fullfull : dua full update terakhir
 */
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
