// js/excel.js — Ekspor Laporan Excel Lengkap & Analisa Grafik Prioritas Aksi (PNG Tersemat)
import { gapList } from './model.js?v=2.4.10';
import { changeLog } from './engine/snapshots.js?v=2.5.2';

function renderAspectChartPng(susList, msciList) {
  const aspects = ['Kebijakan', 'Program', 'Implementasi', 'Pengungkapan'];
  const sC = aspects.map((a) => susList.filter((x) => x.aspect === a).length);
  const mC = aspects.map((a) => msciList.filter((x) => x.aspect === a).length);
  const maxVal = Math.max(5, ...sC, ...mC);

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 310;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('1. Distribusi Gap Rating ESG per Aspek (Sustainalytics vs MSCI)', 24, 28);

  ctx.fillStyle = '#6D28D9'; ctx.fillRect(24, 42, 14, 14);
  ctx.fillStyle = '#334155'; ctx.font = '12px sans-serif'; ctx.fillText(`Sustainalytics (${susList.length} indikator)`, 44, 53);
  ctx.fillStyle = '#1D4ED8'; ctx.fillRect(240, 42, 14, 14);
  ctx.fillStyle = '#334155'; ctx.fillText(`MSCI (${msciList.length} sub-indikator)`, 260, 53);

  const left = 150, right = 700, top = 78, rowH = 52;
  aspects.forEach((asp, idx) => {
    const y = top + idx * rowH;
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(asp, 24, y + 22);

    const wS = ((right - left) * sC[idx]) / maxVal;
    const wM = ((right - left) * mC[idx]) / maxVal;

    ctx.fillStyle = '#6D28D9';
    ctx.fillRect(left, y, Math.max(2, wS), 16);
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(String(sC[idx]), left + wS + 6, y + 12);

    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(left, y + 20, Math.max(2, wM), 16);
    ctx.fillText(String(mC[idx]), left + wM + 6, y + 32);
  });

  return canvas.toDataURL('image/png');
}

function renderProgressChartPng(susList, msciList) {
  const statuses = ['Belum Mulai', 'Dalam Proses', 'Masuk SR Berikutnya', 'Selesai'];
  const colors = ['#94A3B8', '#D97706', '#2563EB', '#059669'];
  const sC = statuses.map((st) => susList.filter((x) => (x.status || 'Belum Mulai') === st).length);
  const mC = statuses.map((st) => msciList.filter((x) => (x.status || 'Belum Mulai') === st).length);
  const totals = statuses.map((_, i) => sC[i] + mC[i]);
  const maxVal = Math.max(5, ...totals);

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('2. Status Progres Tindak Lanjut & Kesiapan SR (Gabungan)', 24, 28);

  const left = 185, right = 690, top = 56, rowH = 54;
  statuses.forEach((st, idx) => {
    const y = top + idx * rowH;
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(st, 24, y + 22);

    const w = ((right - left) * totals[idx]) / maxVal;
    ctx.fillStyle = colors[idx];
    ctx.fillRect(left, y + 6, Math.max(3, w), 24);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${totals[idx]} item (Sus: ${sC[idx]}, MSCI: ${mC[idx]})`, left + w + 8, y + 22);
  });

  return canvas.toDataURL('image/png');
}

function renderTopImpactChartPng(susList) {
  const top = [...susList]
    .filter((x) => x.potential != null && x.potential < 0)
    .sort((a, b) => a.potential - b.potential)
    .slice(0, 8);

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('3. Top Indikator Sustainalytics dengan Potensi Penurunan Risiko Terbesar', 24, 28);

  if (!top.length) {
    ctx.fillStyle = '#64748B';
    ctx.font = '13px sans-serif';
    ctx.fillText('Belum ada data potensi penurunan risiko.', 24, 64);
    return canvas.toDataURL('image/png');
  }

  const maxAbs = Math.max(0.2, ...top.map((x) => Math.abs(x.potential)));
  const left = 290, right = 685, topY = 52, rowH = 34;
  top.forEach((item, idx) => {
    const y = topY + idx * rowH;
    const label = `${item.code !== '–' ? item.code + ' ' : ''}${item.name}`.slice(0, 38);
    ctx.fillStyle = '#1E293B';
    ctx.font = '12px sans-serif';
    ctx.fillText(label, 24, y + 17);

    const w = ((right - left) * Math.abs(item.potential)) / maxAbs;
    ctx.fillStyle = '#0D9488';
    ctx.fillRect(left, y + 4, Math.max(3, w), 18);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`${item.potential.toFixed(2)} pt (skor ${item.raw})`, left + w + 6, y + 17);
  });

  return canvas.toDataURL('image/png');
}

export async function exportExcel(P, extra = {}) {
  const ExcelJS = window.ExcelJS;
  if (!ExcelJS) throw new Error('Library ExcelJS belum dimuat.');

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ESG Rating Analyzer';
  wb.created = new Date();

  const susList = extra.susLonglist || [];
  const msciList = extra.msciLonglist || [];
  const priorityOnly = !!extra.priorityOnly;

  // Sheet 1: Dashboard Analisa Prioritas Aksi & Grafik
  const wsSum = wb.addWorksheet('Analisa & Grafik Prioritas');
  wsSum.columns = [{ width: 26 }, { width: 22 }, { width: 18 }, { width: 18 }, { width: 22 }, { width: 22 }];
  wsSum.addRow([`Analisa Prioritas Aksi & Gap Rating ESG — ${P.settings.company || 'Perusahaan'}`]).font = { bold: true, size: 14 };
  wsSum.addRow([`Tanggal Ekspor: ${new Date().toLocaleDateString('id-ID')}`]);
  wsSum.addRow([]);

  const hdr = wsSum.addRow(['Aspek Tindakan', 'Sustainalytics (<100)', 'MSCI (<10)', 'Total Gap', 'Selesai / Masuk SR', 'Persentase Progres']);
  hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  hdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };

  const aspects = ['Kebijakan', 'Program', 'Implementasi', 'Pengungkapan'];
  aspects.forEach((a) => {
    const sItems = susList.filter((x) => x.aspect === a);
    const mItems = msciList.filter((x) => x.aspect === a);
    const tot = sItems.length + mItems.length;
    const doneOrSr = [...sItems, ...mItems].filter((x) => x.status === 'Selesai' || x.status === 'Masuk SR Berikutnya').length;
    const pct = tot ? `${Math.round((doneOrSr / tot) * 100)}%` : '0%';
    wsSum.addRow([a, sItems.length, mItems.length, tot, doneOrSr, pct]);
  });
  const allCombined = [...susList, ...msciList];
  const allDone = allCombined.filter((x) => x.status === 'Selesai' || x.status === 'Masuk SR Berikutnya').length;
  const totRow = wsSum.addRow(['Total Indikator Gap', susList.length, msciList.length, allCombined.length, allDone, allCombined.length ? `${Math.round((allDone / allCombined.length) * 100)}%` : '0%']);
  totRow.font = { bold: true };
  totRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };

  try {
    const img1 = wb.addImage({ base64: renderAspectChartPng(susList, msciList), extension: 'png' });
    wsSum.addImage(img1, { tl: { col: 0, row: 10 }, ext: { width: 620, height: 255 } });

    const img2 = wb.addImage({ base64: renderProgressChartPng(susList, msciList), extension: 'png' });
    wsSum.addImage(img2, { tl: { col: 0, row: 24 }, ext: { width: 620, height: 245 } });

    const img3 = wb.addImage({ base64: renderTopImpactChartPng(susList), extension: 'png' });
    wsSum.addImage(img3, { tl: { col: 0, row: 38 }, ext: { width: 620, height: 280 } });
  } catch (e) {}

  // Sheet 2: Longlist Sustainalytics
  const wsSus = wb.addWorksheet('Prioritas Sustainalytics');
  wsSus.columns = [
    { header: 'Aspek', key: 'aspect', width: 16 },
    { header: 'Kode', key: 'code', width: 14 },
    { header: 'Indikator', key: 'name', width: 32 },
    { header: 'Isu Material (MEI)', key: 'mei', width: 26 },
    { header: 'Tahun Data (FY)', key: 'fy', width: 15 },
    { header: 'Sumber Data Penilai', key: 'dataSource', width: 28 },
    { header: 'Skor', key: 'raw', width: 10 },
    { header: 'Bobot (%)', key: 'weight', width: 12 },
    { header: 'Potensi Turun Risiko', key: 'potential', width: 18 },
    { header: 'Praktik / Temuan Saat Ini', key: 'practice', width: 42 },
    { header: 'Prioritas Tindak Lanjut', key: 'action', width: 42 },
    { header: 'Fungsi Terkait / PIC', key: 'pic', width: 22 },
    { header: 'Status Progres SR', key: 'status', width: 22 },
    { header: 'Catatan & Kendala', key: 'note', width: 36 }
  ];
  wsSus.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  wsSus.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4C1D95' } };
  susList.forEach((g) => {
    wsSus.addRow({
      aspect: g.aspect, code: g.code, name: g.name, mei: g.group,
      fy: g.fy ? `FY${g.fy}` : '–', dataSource: g.dataSource || 'Sustainalytics',
      raw: g.raw, weight: g.weight, potential: g.potential != null ? +g.potential.toFixed(2) : null,
      practice: g.practice, action: g.action,
      pic: g.pic || '', status: g.status || 'Belum Mulai', note: g.note || ''
    });
  });
  wsSus.views = [{ state: 'frozen', ySplit: 1 }];
  wsSus.autoFilter = { from: 'A1', to: 'N1' };

  // Sheet 3: Longlist MSCI
  const wsMsci = wb.addWorksheet('Prioritas MSCI');
  wsMsci.columns = [
    { header: 'Aspek', key: 'aspect', width: 16 },
    { header: 'Key Issue', key: 'keyIssue', width: 26 },
    { header: 'Sub-Indikator', key: 'name', width: 32 },
    { header: 'Tahun Data (FY)', key: 'fy', width: 15 },
    { header: 'Sumber Data Penilai', key: 'dataSource', width: 28 },
    { header: 'Bobot (%)', key: 'weight', width: 12 },
    { header: 'Skor / Deduksi', key: 'score', width: 16 },
    { header: 'Rata-rata Peer Industri', key: 'peer', width: 20 },
    { header: 'Selisih vs Peer', key: 'diff', width: 16 },
    { header: 'Praktik / Catatan MSCI', key: 'practice', width: 42 },
    { header: 'Prioritas Tindak Lanjut', key: 'action', width: 42 },
    { header: 'Fungsi Terkait / PIC', key: 'pic', width: 22 },
    { header: 'Status Progres SR', key: 'status', width: 22 },
    { header: 'Catatan & Kendala', key: 'note', width: 36 }
  ];
  wsMsci.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  wsMsci.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  msciList.forEach((g) => {
    wsMsci.addRow({
      aspect: g.aspect, keyIssue: g.group, name: g.name,
      fy: g.fy ? `FY${g.fy}` : '–', dataSource: g.dataSource || 'MSCI ESG Rating Report',
      weight: g.weight, score: g.deduction != null ? g.deduction : g.score, peer: g.peer, diff: g.diffPeer,
      practice: g.practice, action: g.action,
      pic: g.pic || '', status: g.status || 'Belum Mulai', note: g.note || ''
    });
  });
  wsMsci.views = [{ state: 'frozen', ySplit: 1 }];
  wsMsci.autoFilter = { from: 'A1', to: 'N1' };

  // Sheet 4: Prioritas Ringkas (Quick Wins & High Priority)
  const wsGap = wb.addWorksheet('Prioritas Ringkas');
  wsGap.columns = [
    { header: 'Lembaga', key: 'provider', width: 16 },
    { header: 'Prioritas', key: 'priority', width: 14 },
    { header: 'Isu / Indikator', key: 'name', width: 34 },
    { header: 'Rekomendasi', key: 'rec', width: 50 }
  ];
  wsGap.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  wsGap.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  const edited = new Map();
  for (const x of susList.concat(msciList)) if (x.edited && x.action) { const k = `${x.provider}::${x.name}`; if (!edited.has(k)) edited.set(k, x.action); }
  gapList(P).forEach((g) => wsGap.addRow({ provider: g.provider, priority: g.priority, name: g.name, rec: edited.get(`${g.provider}::${g.name}`) || g.rec }));

  if (!priorityOnly) {
    const wsLog = wb.addWorksheet('Log Perubahan');
    wsLog.columns = [
      { header: 'Lembaga', key: 'provider', width: 16 },
      { header: 'Dari', key: 'from', width: 13 },
      { header: 'Ke', key: 'to', width: 13 },
      { header: 'Jenis', key: 'kind', width: 11 },
      { header: 'Faktor', key: 'factor', width: 22 },
      { header: 'Area', key: 'area', width: 18 },
      { header: 'Item', key: 'item', width: 42 },
      { header: 'Kelompok', key: 'group', width: 26 },
      { header: 'Sebelum', key: 'a', width: 14 },
      { header: 'Sesudah', key: 'b', width: 14 },
      { header: 'Selisih', key: 'delta', width: 10 },
      { header: 'Arah', key: 'dir', width: 11 },
      { header: 'Penjelasan / Faktor Perubahan', key: 'note', width: 54 }
    ];
    wsLog.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsLog.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    const DIR = { better: 'Membaik', worse: 'Memburuk', info: 'Berubah' };
    const FACTOR = {
      total: 'Skor Total',
      kinerja: 'Kinerja Aktual',
      exposure: 'Paparan (Exposure)',
      'struktur-baru': 'Item Baru (Metodologi)',
      'struktur-hapus': 'Item Dihapus (Metodologi)',
      bobot: 'Pergeseran Bobot',
      benchmark: 'Kalibrasi Industri',
      insiden: 'Insiden / Kontroversi'
    };
    for (const r of changeLog(P).reverse()) {
      const row = wsLog.addRow({
        provider: r.provider === 'msci' ? 'MSCI' : 'Sustainalytics',
        from: r.fromDate,
        to: r.toDate,
        kind: r.kind === 'partial' ? 'Parsial' : r.kind === 'legacy' ? 'Format lama' : 'Penuh',
        factor: FACTOR[r.factor] || 'Kinerja Aktual',
        area: r.area,
        item: r.item,
        group: r.group || '',
        a: r.from,
        b: r.to,
        delta: r.delta,
        dir: DIR[r.dir] || 'Berubah',
        note: r.note || ''
      });
      if (r.dir !== 'info') row.getCell('dir').font = { color: { argb: r.dir === 'better' ? 'FF047857' : 'FFB91C1C' }, bold: true };
    }
    wsLog.views = [{ state: 'frozen', ySplit: 1 }];
    wsLog.autoFilter = { from: 'A1', to: 'M1' };
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const prefix = priorityOnly ? 'Prioritas-Aksi-Analisa-ESG' : 'ESG-Rating-Gap-Analysis';
  a.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
