// Ekspor laporan lengkap ke Excel (.xlsx) memakai ExcelJS (vendor/exceljs).
import { susModel, msciModel, gapList, accuracy, recommendationFor, years } from './model.js';
import { letterFromIas, indication, iasFromWakis } from './engine/msci.js';
import { scoreCategory } from './engine/sustainalytics.js';
import { download } from './store.js';

const NAVY = 'FF1B2A4A';
const HEAD = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }, alignment: { vertical: 'middle', wrapText: true } };

function sheet(wb, name, columns) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).eachCell((c) => Object.assign(c, HEAD));
  ws.getRow(1).height = 30;
  return ws;
}

const wrap = (ws) => ws.eachRow((row, i) => { if (i > 1) row.alignment = { vertical: 'top', wrapText: true }; });

export async function exportExcel(p) {
  if (!globalThis.ExcelJS) throw new Error('Library ExcelJS belum termuat.');
  const wb = new globalThis.ExcelJS.Workbook();
  wb.creator = 'ESG Rating Analyzer';
  wb.created = new Date();
  const s = susModel(p);
  const m = msciModel(p);

  // 1. Ringkasan
  const ws1 = sheet(wb, 'Ringkasan', [['Bagian', 'a', 34], ['Nilai', 'b', 26], ['Keterangan', 'c', 70]]);
  ws1.addRow({ a: 'Perusahaan', b: p.settings.company });
  ws1.addRow({ a: 'Dibuat', b: new Date().toLocaleString('id-ID') });
  if (s.latest) {
    ws1.addRow({ a: `Sustainalytics risk score (full update ${s.latest.editionYear})`, b: s.latest.score, c: `${s.latest.category} · full update ${s.latest.fullUpdate || '-'} · data FY${s.latest.dataFY} · pembaruan terakhir ${s.latest.lastUpdate || '-'}${s.latest.editionYear < new Date().getFullYear() ? ` · full update ${new Date().getFullYear()} belum terbit` : ''}` });
    if (s.hasProjection) ws1.addRow({ a: `Proyeksi Sustainalytics ${s.targetYear}`, b: +s.proj.mid.toFixed(2), c: `Rentang ${s.proj.opt.toFixed(2)}–${s.proj.pes.toFixed(2)} · ${scoreCategory(s.proj.mid)} · dasar SR ${s.sr ? s.sr.year : '-'} · estimasi, bukan nilai resmi` });
  }
  if (m.latest) {
    ws1.addRow({ a: `MSCI rating action ${m.latest.date}`, b: m.latest.letter || '-', c: `IAS ${m.latest.ias ?? '-'} · WAKIS ${m.latest.wakis ?? '-'}${m.latest.dataFY ? ` · data FY${m.latest.dataFY}` : ''}${m.srNew ? ` · belum mencerminkan SR ${m.srNew}` : ''}` });
    if (m.ind && m.ind.ias != null) ws1.addRow({ a: m.ind.simChanged ? 'Proyeksi MSCI (simulasi)' : `Indikasi MSCI per update ${m.latestUpdate.date}`, b: m.ind.letter, c: `IAS indikatif ${m.ind.ias.toFixed(2)} dari WAKIS ${m.ind.wakis.toFixed(2)} dan batas industri ${m.ind.min}–${m.ind.max}${m.ind.stale ? ' · IAS di laporan belum diperbarui sejak rating action' : ''} · estimasi` });
  }
  ws1.addRow({});
  ws1.addRow({ a: 'Catatan', c: 'Proyeksi adalah estimasi internal berdasarkan metodologi publik (Sustainalytics v3.1, MSCI Maret 2026) dan data SR terbaru. Exposure, benchmark subindustri, dan risk event dianggap tetap.' });
  ws1.getColumn('a').font = { bold: true };
  wrap(ws1);

  // 2. Sustainalytics per edisi
  const ws2 = sheet(wb, 'Sustainalytics', [['Tahun rating', 'y', 13], ['Risk score', 's', 12], ['Kategori', 'c', 13], ['Exposure', 'e', 11], ['Management', 'm', 13], ['Tahun data', 'fy', 11], ['Full update', 'fu', 13], ['Last update', 'lu', 13], ['Sumber', 'src', 30]]);
  for (const e of s.eds) ws2.addRow({ y: e.editionYear, s: e.score, c: e.category || scoreCategory(e.score), e: e.exposure && e.exposure.score, m: e.management && e.management.score, fy: e.dataFY ? `FY${e.dataFY}` : '', fu: e.fullUpdate, lu: e.lastUpdate, src: e.source || 'Laporan PDF' });
  if (s.latest) {
    ws2.addRow({});
    const h = ws2.addRow(['MEI ' + s.latest.editionYear, 'Exposure', 'MRF', 'Management', 'Unmanaged (laporan)', 'Unmanaged (rumus)', 'Kontribusi %', 'Proyeksi optimis', 'Proyeksi pesimis']);
    h.eachCell((c) => Object.assign(c, HEAD));
    const first = h.number + 1;
    for (const mei of s.proj.meis) {
      const r = ws2.addRow([mei.name, mei.exposure, +(mei.mrf ?? 1).toFixed(4), mei.management, mei.unmanaged, null, mei.contribution, +mei.projOpt.toFixed(2), +mei.projPes.toFixed(2)]);
      r.getCell(6).value = { formula: `B${r.number}*(1-C${r.number}*D${r.number}/100)`, result: +(mei.exposure * (1 - (mei.mrf ?? 1) * mei.management / 100)).toFixed(2) };
      r.getCell(3).numFmt = '0.0%';
      r.getCell(6).numFmt = '0.00';
    }
    const last = ws2.lastRow.number;
    const t = ws2.addRow(['Total', null, null, null, { formula: `SUM(E${first}:E${last})` }, { formula: `SUM(F${first}:F${last})` }, null, { formula: `SUM(H${first}:H${last})` }, { formula: `SUM(I${first}:I${last})` }]);
    t.font = { bold: true };
    ws2.addRow(['Unmanaged (rumus) = Exposure × (1 − MRF × Management). Proyeksi dihitung dari selisih terhadap angka laporan.']);
  }

  // 3. Indikator Sustainalytics
  const ws3 = sheet(wb, 'Indikator Sustainalytics', [['MEI', 'mei', 28], ['Indikator', 'n', 34], ['Skor', 'raw', 8], ['Bobot %', 'w', 9], ['Tertimbang', 'ws', 11], ['Tahun data', 'fy', 10], ['Alasan di laporan', 'why', 55], ['Metrik di laporan', 'met', 30], ['Sinyal SR', 'sig', 60], ['Kekuatan sinyal', 'st', 12], ['Proyeksi skor', 'ps', 12], ['Dampak ke risk score', 'imp', 16], ['Potensi bila skor 100', 'pot', 16], ['Rekomendasi', 'rec', 60]]);
  if (s.latest) {
    for (const mei of s.proj.meis) for (const ind of mei.indicators) {
      ws3.addRow({ mei: mei.name, n: ind.name, raw: ind.raw, w: ind.weight, ws: ind.weighted, fy: ind.fy ? `FY${ind.fy}` : '', why: ind.reason || '', met: (ind.metrics || []).map((x) => `${x.name}: ${x.value}`).join('; '), sig: ind.signal ? ind.signal.text : '', st: ind.signal ? ind.signal.strength : '', ps: ind.projLo === ind.projHi ? ind.projLo : `${ind.projLo}–${ind.projHi}`, imp: ind.impactOpt === ind.impactPes ? +ind.impactOpt.toFixed(2) : `${ind.impactOpt.toFixed(2)} s.d. ${ind.impactPes.toFixed(2)}`, pot: +ind.potential.toFixed(2), rec: ind.raw < 100 ? recommendationFor(ind) : '' });
    }
  }
  wrap(ws3);
  ws3.autoFilter = 'A1:N1';

  // 4. MSCI
  const ws4 = sheet(wb, 'MSCI', [['Jenis', 'k', 16], ['Tanggal', 'd', 13], ['Huruf di laporan', 'l', 14], ['IAS di laporan', 'ias', 13], ['Huruf menurut IAS', 'exp', 16], ['WAKIS', 'w', 9], ['Min. industri', 'mn', 12], ['Maks. industri', 'mx', 13], ['IAS dari WAKIS', 'ic', 14], ['Status', 'st', 16], ['Keterangan', 'note', 80]]);
  const stLabel = { sesuai: 'Sesuai', buffer: 'Efek buffer', 'tidak-sesuai': 'Belum mutakhir', kurang: 'Data kurang' };
  m.checks.forEach((c, i) => { const a = m.actions[i]; const r = ws4.addRow({ k: 'Rating action', d: a.date, l: a.letter, ias: a.ias, exp: c.expected, w: a.wakis, mn: a.min, mx: a.max, st: a.ias == null ? 'Riwayat' : (stLabel[c.status] || c.status), note: a.ias == null ? 'Dari riwayat rating action di laporan; IAS dan batas industri tidak dimuat.' : [c.note, c.extra].filter(Boolean).join(' ') }); if (a.wakis != null && a.min != null && a.max != null) r.getCell('ic').value = { formula: `MAX(0,MIN(10,10*(F${r.number}-G${r.number})/(H${r.number}-G${r.number})))`, result: c.iasCalc }; });
  for (const u of m.updates) {
    const before = m.actions.filter((a) => a.date <= u.date).pop();
    const ind = indication(u, before);
    const r = ws4.addRow({ k: 'Update laporan', d: u.date, l: u.letter, ias: u.ias, exp: ind && ind.rawLetter, w: u.wakis, mn: u.min, mx: u.max, st: ind && ind.stale ? (ind.changes ? 'Belum mutakhir' : 'IAS statis') : 'Sesuai', note: ind && ind.ias != null ? `WAKIS dihitung dari key issue ${ind.wakisCalc != null ? ind.wakisCalc.toFixed(2) : '-'}; IAS indikatif ${ind.ias.toFixed(2)} → ${ind.letter} (dengan buffer). IAS di laporan statis sejak rating action ${before ? before.date : '-'}.` : '' });
    if (u.wakis != null && u.min != null && u.max != null) r.getCell('ic').value = { formula: `MAX(0,MIN(10,10*(F${r.number}-G${r.number})/(H${r.number}-G${r.number})))`, result: iasFromWakis(u.wakis, u.min, u.max) };
  }
  ws4.addRow({});
  const kh = ws4.addRow(['Tanggal', 'Jenis', 'Key issue', 'Bobot %', 'Skor', 'Rata-rata industri', 'Simulasi', 'Catatan MSCI']);
  kh.eachCell((c) => Object.assign(c, HEAD));
  for (const [kind, list] of [['Rating action', m.actions], ['Update laporan', m.updates]]) {
    for (const e of list) for (const k of e.keyIssues || []) if (!k.info) ws4.addRow([e.date, kind, k.name, k.weight, k.score, k.industryAvg ?? '', e === m.latestUpdate ? (p.overrides.msci[k.name] ?? '') : '', (k.notes || []).join(' ')]);
  }
  if (m.latest && (m.latest.summary || []).length) {
    ws4.addRow({});
    ws4.addRow([`Ringkasan rating action ${m.latest.date}`]).font = { bold: true };
    for (const t of m.latest.summary) ws4.addRow([t]);
  }
  const hist = (p.msciHistory || []).filter((h) => h.kind === 'action');
  if (hist.length) {
    ws4.addRow({});
    const hh = ws4.addRow(['Tanggal', 'Huruf', 'WAKIS', 'Riwayat rating action']);
    hh.eachCell((c) => Object.assign(c, HEAD));
    for (const h of hist) ws4.addRow([h.date, h.letter || '', h.wakis, h.text]);
  }
  ws4.addRow({});
  ws4.addRow(['Dasar: MSCI ESG Ratings Methodology Maret 2026 — Exhibit 2 (IAS ke huruf), bagian 3.6.3 (buffer ±0.1), Appendix 5 (IAS = 10 × (WAKIS − min) / (maks − min)).']);
  wrap(ws4);

  // 5. Gap dan rekomendasi, dipisah per lembaga
  const gaps = gapList(p);
  const ws5 = sheet(wb, 'Gap Sustainalytics', [['Prioritas', 'p', 11], ['Indikator', 'n', 34], ['MEI terkait', 'm', 40], ['Skor saat ini', 'raw', 12], ['Justifikasi Sustainalytics', 'why', 50], ['Indikasi dari SR', 'sig', 55], ['Potensi bila 100', 'pot', 14], ['Rekomendasi', 'rec', 60]]);
  for (const g of gaps.filter((x) => x.provider === 'Sustainalytics')) ws5.addRow({ p: g.priority, n: g.name, m: g.meis.join(', '), raw: g.raw.join(', '), why: g.reason || '', sig: g.signal ? g.signal.text : '', pot: g.potential != null ? +g.potential.toFixed(2) : '', rec: g.rec });
  wrap(ws5);
  ws5.autoFilter = 'A1:H1';
  const ws5b = sheet(wb, 'Gap MSCI', [['Prioritas', 'p', 11], ['Key Issue', 'n', 28], ['Bobot %', 'w', 9], ['Skor terkini', 's', 12], ['Skor saat rating action', 'a', 18], ['Perubahan', 'd', 11], ['Rata-rata industri', 'avg', 15], ['Selisih dari rata-rata', 'ga', 16], ['Dampak ke IAS per +1 poin', 'pp', 18], ['Tambahan IAS bila setara rata-rata', 'gain', 22], ['Justifikasi & catatan MSCI', 'why', 70], ['Indikasi dari SR terbaru', 'sr', 60], ['Rekomendasi', 'rec', 60]]);
  for (const g of gaps.filter((x) => x.provider === 'MSCI')) ws5b.addRow({ p: g.priority, n: g.name, w: g.weight ?? 'bagian Governance', s: g.score, a: g.atAction ?? '', d: g.delta != null ? +g.delta.toFixed(2) : '', avg: g.industryAvg ?? '', ga: g.gapAvg != null ? +g.gapAvg.toFixed(2) : '', pp: g.perPoint != null ? +g.perPoint.toFixed(3) : '', gain: g.gainToAvg != null ? +g.gainToAvg.toFixed(2) : '', why: [...(g.notes || []), ...(g.justification || [])].join(' '), sr: (g.srSignals || []).map((x) => x.text).join(' '), rec: g.rec });
  wrap(ws5b);
  ws5b.autoFilter = 'A1:M1';

  // 6. Proyeksi dan akurasi
  const ws6 = sheet(wb, 'Akurasi Proyeksi', [['Lembaga', 'pv', 16], ['Tahun', 'y', 9], ['Proyeksi', 'pr', 22], ['Aktual', 'ac', 16], ['Selisih', 'd', 10], ['Dalam rentang', 'in', 14]]);
  for (const a of accuracy(p)) ws6.addRow({ pv: a.provider, y: a.year, pr: a.projected, ac: a.actual, d: a.diff, in: a.inRange ? 'Ya' : 'Tidak' });
  for (const y of years(p.projections.sus)) if (!p.sus[y]) ws6.addRow({ pv: 'Sustainalytics', y, pr: `${p.projections.sus[y].mid} (${p.projections.sus[y].lo}–${p.projections.sus[y].hi})`, ac: 'Belum keluar' });

  // 7. Target dan kejadian material
  const ws7 = sheet(wb, 'Target & Kejadian', [['Jenis', 'k', 14], ['Lembaga', 'pv', 16], ['Tahun', 'y', 9], ['Nilai', 'v', 14], ['Keterangan', 'note', 60]]);
  for (const y of years(p.targets.msci)) ws7.addRow({ k: 'Target', pv: 'MSCI', y, v: p.targets.msci[y], note: 'Huruf minimal' });
  for (const y of years(p.targets.sus)) ws7.addRow({ k: 'Target', pv: 'Sustainalytics', y, v: +p.targets.sus[y], note: `Skor maksimal · ${scoreCategory(+p.targets.sus[y])}` });
  for (const e of p.events) ws7.addRow({ k: 'Kejadian material', pv: e.provider, y: e.year, note: `${e.text} (${e.source})` });

  // 8. Dokumen
  const ws8 = sheet(wb, 'Dokumen', [['File', 'n', 60], ['Jenis', 't', 30], ['Tahun', 'y', 10], ['Ditambahkan', 'd', 22], ['SHA-256', 'h', 70]]);
  for (const [h, d] of Object.entries(p.docs)) ws8.addRow({ n: d.name, t: d.label || d.type, y: d.year || '', d: d.addedAt ? new Date(d.addedAt).toLocaleString('id-ID') : '', h });

  const buf = await wb.xlsx.writeBuffer();
  const name = `Laporan-ESG-${(p.settings.company || '').replace(/[^a-z0-9]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
}

export { letterFromIas };
