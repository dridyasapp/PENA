// js/excel.js — Ekspor Laporan Excel Lengkap (Ringkasan, Grafik Gap PNG, Longlist Detail, & Log Perubahan Adaptif)
import { gapList } from './model.js?v=2.4.10';
import { changeLog } from './engine/snapshots.js?v=2.5.2';

function renderAspectChartPng(susList, msciList) {
  const aspects = ['Kebijakan', 'Program', 'Implementasi', 'Pengungkapan'];
  const sC = aspects.map((a) => susList.filter((x) => x.aspect === a).length);
  const mC = aspects.map((a) => msciList.filter((x) => x.aspect === a).length);
  const maxVal = Math.max(5, ...sC, ...mC);

  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Distribusi Gap Rating ESG per Aspek (Sustainalytics vs MSCI)', 24, 30);

  ctx.fillStyle = '#6D28D9'; ctx.fillRect(24, 44, 14, 14);
  ctx.fillStyle = '#334155'; ctx.font = '12px sans-serif'; ctx.fillText('Sustainalytics (< 100)', 44, 55);
  ctx.fillStyle = '#1D4ED8'; ctx.fillRect(210, 44, 14, 14);
  ctx.fillStyle = '#334155'; ctx.fillText('MSCI (< 10)', 230, 55);

  const left = 150, right = 710, top = 82, rowH = 54;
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

export async function exportExcel(P, extra = {}) {
  const ExcelJS = window.ExcelJS;
  if (!ExcelJS) throw new Error('Library ExcelJS belum dimuat.');

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ESG Rating Analyzer';
  wb.created = new Date();

  const susList = extra.susLonglist || [];
  const msciList = extra.msciLonglist || [];

  const wsSum = wb.addWorksheet('Analisis Gap & Grafik');
  wsSum.columns = [{ width: 24 }, { width: 22 }, { width: 18 }, { width: 18 }];
  wsSum.addRow([`ESG Rating Gap Analysis — ${P.settings.company || 'Perusahaan'}`]).font = { bold: true, size: 14 };
  wsSum.addRow([`Tanggal Ekspor: ${new Date().toLocaleDateString('id-ID')}`]);
  wsSum.addRow([]);

  const hdr = wsSum.addRow(['Aspek Tindakan', 'Sustainalytics (<100)', 'MSCI (<10)', 'Total Gap']);
  hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  hdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  const aspects = ['Kebijakan', 'Program', 'Implementasi', 'Pengungkapan'];
  aspects.forEach((a) => {
    const sC = susList.filter((x) => x.aspect === a).length;
    const mC = msciList.filter((x) => x.aspect === a).length;
    wsSum.addRow([a, sC, mC, sC + mC]);
  });
  const totRow = wsSum.addRow(['Total Indikator Gap', susList.length, msciList.length, susList.length + msciList.length]);
  totRow.font = { bold: true };

  try {
    const pngData = renderAspectChartPng(susList, msciList);
    const imgId = wb.addImage({ base64: pngData, extension: 'png' });
    wsSum.addImage(imgId, { tl: { col: 0, row: 10 }, ext: { width: 640, height: 270 } });
  } catch (e) {}

  const wsSus = wb.addWorksheet('Longlist Sustainalytics');
  wsSus.columns = [
    { header: 'Aspek', key: 'aspect', width: 16 },
    { header: 'Kode', key: 'code', width: 14 },
    { header: 'Indikator', key: 'name', width: 32 },
    { header: 'Isu Material (MEI)', key: 'mei', width: 26 },
    { header: 'Skor', key: 'raw', width: 10 },
    { header: 'Bobot (%)', key: 'weight', width: 12 },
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
      raw: g.raw, weight: g.weight, practice: g.practice, action: g.action,
      pic: g.pic || '', status: g.status || 'Belum Mulai', note: g.note || ''
    });
  });

  const wsMsci = wb.addWorksheet('Longlist MSCI');
  wsMsci.columns = [
    { header: 'Aspek', key: 'aspect', width: 16 },
    { header: 'Key Issue', key: 'keyIssue', width: 26 },
    { header: 'Sub-Indikator', key: 'name', width: 32 },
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
      aspect: g.aspect, keyIssue: g.group, name: g.name, weight: g.weight,
      score: g.deduction != null ? g.deduction : g.score, peer: g.peer, diff: g.diffPeer,
      practice: g.practice, action: g.action,
      pic: g.pic || '', status: g.status || 'Belum Mulai', note: g.note || ''
    });
  });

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

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ESG-Rating-Gap-Analysis-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
