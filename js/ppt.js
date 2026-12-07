// js/ppt.js — PowerPoint otomatis "Update Skor Sustainalytics" dan "Update Skor MSCI".
//
// Mengikuti format deck tim (logo Danantara + Pertamina, font Tw Cen MT, judul biru tua, header tabel teal tua).
// Semua angka diambil dari snapshot laporan yang sudah dianalisis aplikasi. Bagian yang tidak bisa dibuat
// otomatis ditandai kotak kuning "Isi manual". Lampiran berisi screenshot halaman laporan lama vs baru.

import { listSnapshots, diffSnapshots, defaultPair } from './engine/snapshots.js?v=2.5.2';
import { renderEvidence, closeEvidenceDocs } from './evidence.js?v=2.4.6';
import { fmtN, fmtPct, srSentence } from './engine/sr-metrics.js?v=2.5';

const FONT = 'Tw Cen MT';
const C = { title: '002060', head: '003B4F', banner: '084A74', text: '000000', muted: '595959', red: 'C00000', green: '00B050', line: 'BFBFBF', light: 'EEF3F8', manualFill: 'FFF2A8', manualLine: 'B58900', manualText: '5C4400', hl: 'FFFF00' };
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const dLong = (d) => (d ? `${+d.slice(8, 10)} ${BULAN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '–');
const dShort = (d) => (d ? `${+d.slice(8, 10)} ${BLN[+d.slice(5, 7) - 1]} '${d.slice(2, 4)}` : '–');
const id = (n, dig = 1) => (n == null || isNaN(n) ? '–' : (+n).toFixed(dig).replace('.', ','));
const en = (n, dig = 1) => (n == null || isNaN(n) ? '–' : (+n).toFixed(dig));
const dev = (d, dig = 1) => (d == null || Math.abs(d) < 0.05 ? '0' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(dig)}`);

// ---------------------------------------------------------------- pemuatan library & aset
let pptxLib = null;
async function loadPptx() {
  if (pptxLib) return pptxLib;
  if (!window.PptxGenJS) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = new URL('../vendor/pptxgenjs/pptxgen.bundle.js', import.meta.url).href;
      s.onload = res; s.onerror = () => rej(new Error('Library PowerPoint gagal dimuat'));
      document.head.appendChild(s);
    });
  }
  pptxLib = window.PptxGenJS;
  return pptxLib;
}
const assetCache = {};
async function asset(name) {
  if (assetCache[name]) return assetCache[name];
  const r = await fetch(new URL(`../assets/${name}`, import.meta.url).href);
  const b = await r.blob();
  assetCache[name] = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
  return assetCache[name];
}

// ---------------------------------------------------------------- kerangka deck
async function newDeck(title) {
  const Pptx = await loadPptx();
  const pres = new Pptx();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = title; pres.company = 'PT Pertamina (Persero)';
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const dan = await asset('logo-danantara.png'), per = await asset('logo-pertamina.png');
  pres.defineSlideMaster({
    title: 'KONTEN',
    background: { color: 'FFFFFF' },
    objects: [
      { image: { data: dan, x: 0.2, y: 0.13, w: 1.2, h: 0.3 } },
      { image: { data: per, x: 11.78, y: 0.06, w: 1.4, h: 0.53 } },
      { text: { text: 'pertamina.com', options: { x: 0.2, y: 7.12, w: 2.5, h: 0.3, fontFace: FONT, fontSize: 10, color: '404040', margin: 0 } } }
    ],
    slideNumber: { x: 12.6, y: 7.12, w: 0.5, h: 0.3, fontFace: FONT, fontSize: 10, color: '404040', align: 'right' }
  });
  return pres;
}

function title(slide, text, opts = {}) {
  const longest = Math.max(...String(text).split('\n').map((l) => l.length));
  const size = opts.size || (longest > 62 ? 20 : longest > 52 ? 22 : 24);
  slide.addText(text, { x: 1.6, y: 0.08, w: 10.1, h: opts.h || 0.55, fontFace: FONT, fontSize: size, bold: true, color: C.title, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
}
function para(slide, runs, box) {
  slide.addText(runs, Object.assign({ fontFace: FONT, fontSize: 14, color: C.text, valign: 'top', margin: 0, isTextBox: true, paraSpaceAfter: 2 }, box));
}
function manual(slide, text, box) {
  slide.addText([{ text: 'Isi manual: ', options: { bold: true } }, { text }], Object.assign({
    fontFace: FONT, fontSize: 12, color: C.manualText, fill: { color: C.manualFill }, line: { color: C.manualLine, width: 1, dashType: 'dash' },
    valign: 'top', margin: 0.08, isTextBox: true
  }, box));
}
function sourceNote(slide, text) {
  slide.addText(text, { x: 0.45, y: 6.82, w: 10, h: 0.26, fontFace: FONT, fontSize: 9, color: C.muted, margin: 0, isTextBox: true });
}
const th = (t, o = {}) => ({ text: t, options: Object.assign({ bold: true, color: 'FFFFFF', fill: { color: C.head }, align: 'center', valign: 'middle' }, o) });
const td = (t, o = {}) => ({ text: t == null ? '' : String(t), options: Object.assign({ valign: 'middle' }, o) });
const tableBase = (o) => Object.assign({ fontFace: FONT, fontSize: 11.5, color: C.text, border: { type: 'solid', pt: 0.75, color: C.line }, margin: 0.04, autoPage: false }, o);

function cover(pres, heading, sub, coverImg) {
  const s = pres.addSlide();
  s.addImage({ data: coverImg, x: 0, y: 0, w: 13.333, h: 4.79, sizing: { type: 'cover', w: 13.333, h: 4.79 } });
  s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 13.333, h: 0.85, fill: { color: 'FFFFFF', transparency: 15 }, line: { color: 'FFFFFF', transparency: 100 } });
  return s;
}

// ---------------------------------------------------------------- Sustainalytics
function susPair(P, cmp) {
  const list = listSnapshots(P, 'sustainalytics').filter((x) => (x.meis || []).length);
  if (!list.length) return [null, null];
  let A = null, B = list[list.length - 1];
  if (cmp && cmp.a && cmp.b) {
    const a = list.find((x) => x.id === cmp.a), b = list.find((x) => x.id === cmp.b);
    if (a && b) [A, B] = a.date <= b.date ? [a, b] : [b, a];
  }
  if (!A) A = list.length > 1 ? list[list.length - 2] : null;
  return [A, B];
}

function indKey(i) { return i.code || i.name; }
function indChanges(A, B) {
  const out = [];
  for (const m of B.meis) {
    const pm = A.meis.find((x) => x.name === m.name);
    if (!pm) {
      out.push({ mei: m, pmei: { unmanaged: 0, management: 0, exposure: m.exposure, contribution: 0 }, changed: [], dU: m.unmanaged ?? 0, others: m.indicators || [], isNewMei: true });
      continue;
    }
    const prev = new Map(pm.indicators.map((i) => [indKey(i), i]));
    const changed = m.indicators.filter((i) => prev.has(indKey(i)) && prev.get(indKey(i)).raw !== i.raw).map((i) => ({ a: prev.get(indKey(i)), b: i }));
    const dU = (m.unmanaged ?? 0) - (pm.unmanaged ?? 0);
    if (changed.length || Math.abs(dU) >= 0.05) out.push({ mei: m, pmei: pm, changed, dU, others: m.indicators.filter((i) => !changed.some((c) => c.b === i)) });
  }
  return out.sort((x, y) => Math.abs(y.dU) - Math.abs(x.dU));
}
const metricOf = (i) => (i && i.metrics && i.metrics[0]) || null;
function indSentence(c) {
  const up = c.b.raw > c.a.raw;
  const ma = metricOf(c.a), mb = metricOf(c.b);
  const runs = [
    { text: `${up ? 'Kenaikan' : 'Penurunan'} Skor Manajemen pada indikator ` },
    { text: c.b.name, options: { bold: true } },
    { text: ` (semula ${c.a.raw} menjadi ${c.b.raw})` }
  ];
  if (mb) runs.push({ text: `: ${mb.name} ${ma ? `${ma.value} → ` : ''}${mb.value}${c.b.fy ? ` (FY${c.b.fy}${c.b.source ? `, ${c.b.source}` : ''})` : ''}.` });
  else runs.push({ text: '.' });
  return runs;
}

async function susUpdateSlide(pres, P, A, B, changes) {
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, `Update Skor ESG Risk Rating Sustainalytics – ${dLong(B.date)}`);
  const d = B.score - A.score;
  const worse = d > 0.05, better = d < -0.05;
  const meiNames = changes.filter((c) => Math.abs(c.dU) >= 0.05).map((c) => c.mei.name);
  const intro = !worse && !better ? [{ text: 'Tidak terjadi perubahan skor ESG Risk Rating Sustainalytics dibanding laporan sebelumnya.' }]
    : [{ text: `Terjadi perubahan risk rating Sustainalytics yang disebabkan oleh ${worse ? 'penurunan' : 'kenaikan'} skor manajemen pada aspek ` },
      ...meiNames.flatMap((n, i) => [{ text: n, options: { bold: true } }, { text: i < meiNames.length - 2 ? ', ' : i === meiNames.length - 2 ? ' dan ' : '.' }])];
  para(s, intro, { x: 0.6, y: 0.68, w: 12.1, h: 0.62, fontSize: 15 });

  s.addShape(pres.shapes.PENTAGON, { x: 0, y: 1.42, w: 5.55, h: 0.82, fill: { color: C.banner }, line: { color: C.banner } });
  s.addText(`Per ${dLong(B.date)}, skor ${B.kind === 'partial' ? 'parsial ' : ''}risk rating Sustainalytics Pertamina ${worse ? 'meningkat (memburuk)' : better ? 'menurun (membaik)' : 'tetap'} dari ${id(A.score)} menjadi ${id(B.score)}`,
    { x: 0.55, y: 1.45, w: 4.7, h: 0.76, fontFace: FONT, fontSize: 13.5, color: 'FFFFFF', valign: 'middle', margin: 0, isTextBox: true });

  const hist = listSnapshots(P, 'sustainalytics').filter((x) => x.score != null && x.date <= B.date).slice(-8);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 5.7, y: 1.32, w: 4.95, h: 1.02, fill: { color: C.light }, line: { color: C.light }, rectRadius: 0.08 });
  s.addChart(pres.charts.LINE, [{ name: 'ESG Risk Rating', labels: hist.map((x) => dShort(x.date)), values: hist.map((x) => x.score) }], {
    x: 5.75, y: 1.32, w: 4.85, h: 1.02, chartColors: ['A6A6A6'], lineSize: 1.5, lineDataSymbol: 'circle', lineDataSymbolSize: 5,
    showValue: true, dataLabelPosition: 't', dataLabelFontSize: 9, dataLabelFontFace: FONT, dataLabelColor: '404040', dataLabelFormatCode: '0.0',
    catAxisLabelFontSize: 7, catAxisLabelFontFace: FONT, catAxisLabelColor: '404040', valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
    catAxisLineShow: false, showLegend: false, valAxisMinVal: Math.floor(Math.min(...hist.map((x) => x.score)) - 1), valAxisMaxVal: Math.ceil(Math.max(...hist.map((x) => x.score)) + 1)
  });
  const nPartial = listSnapshots(P, 'sustainalytics').filter((x) => x.origin === 'report' && x.base === B.base && x.kind === 'partial').length;
  para(s, [{ text: `Sejak full update ${dLong(B.base)}, tercatat ${nPartial} pembaruan parsial pada laporan yang diunggah.` }], { x: 10.8, y: 1.4, w: 2.35, h: 0.9, fontSize: 11.5 });

  const rows = [
    [th('MEI', { rowspan: 2 }), th('ESG Risk Rating', { colspan: 2 }), th('Deviasi', { rowspan: 2 }), th('Category', { rowspan: 2 })],
    [th(dLong(A.date)), th(dLong(B.date))]
  ];
  for (const m of B.meis) {
    const pm = A.meis.find((x) => x.name === m.name) || {};
    const dd = (m.unmanaged ?? 0) - (pm.unmanaged ?? 0);
    rows.push([td(m.name), td(en(pm.unmanaged), { align: 'center' }), td(en(m.unmanaged), { align: 'center' }),
      td(dev(dd), { align: 'center', color: Math.abs(dd) < 0.05 ? C.text : dd > 0 ? C.red : C.green }), td(m.unmanagedCat || '', { align: 'center' })]);
  }
  rows.push([td('ESG Risk Rating', { bold: true, fill: { color: 'D9D9D9' } }), td(en(A.score), { bold: true, align: 'center', fill: { color: 'D9D9D9' } }), td(en(B.score), { bold: true, align: 'center', fill: { color: 'D9D9D9' } }),
    td(dev(d), { bold: true, align: 'center', color: Math.abs(d) < 0.05 ? C.text : d > 0 ? C.red : C.green, fill: { color: 'D9D9D9' } }), td(B.category || '', { bold: true, align: 'center', fill: { color: 'D9D9D9' } })]);
  s.addTable(rows, tableBase({ x: 0.45, y: 2.45, w: 6.6, colW: [2.55, 1.15, 1.15, 0.85, 0.9], fontSize: 10.5, rowH: 0.27 }));

  let y = 2.5;
  for (const c of changes.slice(0, 3)) {
    s.addText(`${c.dU > 0 ? '▲' : c.dU < 0 ? '▼' : '='} ${id(Math.abs(c.dU))}`, { x: 7.25, y, w: 0.85, h: 0.3, fontFace: FONT, fontSize: 13, bold: true, color: c.dU > 0 ? C.red : C.green, margin: 0, isTextBox: true });
    const runs = [{ text: c.mei.name, options: { bold: true, breakLine: true } }];
    c.changed.slice(0, 3).forEach((ch, i, arr) => { const r = indSentence(ch); if (i < arr.length - 1) r[r.length - 1].options = Object.assign({}, r[r.length - 1].options, { breakLine: true }); runs.push(...r); });
    if (!c.changed.length) {
      if (c.isNewMei) runs.push({ text: `MEI baru ditambahkan pada edisi ${dLong(B.date)}.` });
      else {
        const dExp = (c.mei.exposure ?? 0) - (c.pmei.exposure ?? 0);
        const dW = (c.mei.contribution ?? 0) - (c.pmei.contribution ?? 0);
        const factors = [];
        if (Math.abs(dExp) >= 0.05) factors.push(`perubahan Exposure (${en(c.pmei.exposure)} → ${en(c.mei.exposure)})`);
        if (Math.abs(dW) >= 0.5) factors.push(`pergeseran kontribusi (${en(c.pmei.contribution)}% → ${en(c.mei.contribution)}%)`);
        runs.push({ text: factors.length ? `Dipengaruhi oleh ${factors.join(' dan ')}.` : 'Perubahan berasal dari struktur/bobot indikator atau pembulatan MRF.' });
      }
    }
    const chars = runs.reduce((a, r) => a + r.text.length, 0);
    const lines = runs.filter((r) => r.options && r.options.breakLine).length + 1 + Math.ceil(chars / 78);
    const h = Math.min(2.4, 0.19 * lines + 0.05);
    if (y + h > 6.1) break;
    para(s, runs, { x: 8.1, y, w: 4.85, h, fontSize: 11, align: 'justify' });
    y += h + 0.1;
  }
  manual(s, 'konteks tambahan (mis. perubahan data exposure atau beta) yang tidak tercatat sebagai perubahan skor indikator.', { x: 8.1, y: Math.min(y, 6.15), w: 4.85, h: 0.6 });
  sourceNote(s, `Source: PT Pertamina (Persero) Sustainalytics ESG Risk Rating Report ${dLong(A.date)} & ${dLong(B.date)}`);
}

function indCard(pres, s, n, c, A, B, box) {
  const up = c.b.raw > c.a.raw;
  const mb = metricOf(c.b), ma = metricOf(c.a);
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: box.x, y: box.y, w: box.w, h: box.h, fill: { color: 'FFFFFF' }, line: { color: '9FBCE0', width: 1 }, rectRadius: 0.06 });
  s.addShape(pres.shapes.OVAL, { x: box.x + 0.1, y: box.y + 0.1, w: 0.3, h: 0.3, fill: { color: C.banner }, line: { color: C.banner } });
  s.addText(String(n), { x: box.x + 0.1, y: box.y + 0.1, w: 0.3, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', margin: 0, isTextBox: true });
  s.addText(c.b.name, { x: box.x + 0.5, y: box.y + 0.06, w: box.w - 0.6, h: 0.38, fontFace: FONT, fontSize: 17, bold: true, color: C.banner, margin: 0, valign: 'middle', isTextBox: true });
  const sent = [{ text: `Skor ${up ? 'naik' : 'menurun'}` }];
  if (mb) sent.push({ text: `, dimana data ` }, { text: `FY ${c.b.fy || '–'} ${c.b.source || ''}`.trim(), options: { bold: true } }, { text: ` menunjukkan ${mb.name} ` }, { text: mb.value, options: { bold: true } }, { text: ma ? ` (sebelumnya ${ma.value}).` : '.' });
  else sent.push({ text: `: ${c.b.reason || ''}` });
  para(s, sent, { x: box.x + 0.12, y: box.y + 0.48, w: box.w - 0.24, h: 0.55, fontSize: 11.5 });
  const rows = [
    [th('Keterangan'), th(`Skor ${en(A.score)}`), th(`Skor ${en(B.score)}`)],
    [td('Raw Score', { italic: true }), td(c.a.raw, { fill: { color: 'DDEBF7' } }), td(c.b.raw, { fill: { color: 'DDEBF7' } })],
    [td('Detail Data Kuantitatif'), td(`FY: ${c.a.fy || '-'}\nSource: ${c.a.source || '-'}`), td(`FY: ${c.b.fy || '-'}\nSource: ${c.b.source || '-'}`)],
    [td(`Metric${mb ? `\n(${mb.name})` : ''}`), td(ma ? ma.value : '-'), td(mb ? mb.value : '-', mb && (!ma || ma.value !== mb.value) ? { fill: { color: C.hl } } : {})],
    [td('Deskripsi Kualitatif', { italic: true }), td(c.a.reason || '-'), td(c.b.reason || '-')]
  ];
  s.addTable(rows, tableBase({ x: box.x + 0.1, y: box.y + 1.02, w: box.w - 0.2, colW: [1.45, (box.w - 1.65) / 2, (box.w - 1.65) / 2], fontSize: 9, rowH: 0.22, margin: 0.03 }));
}

function susDetailSlide(pres, A, B, c) {
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, `Detail Perubahan Skor Sustainalytics\n(${c.mei.name})`, { h: 0.75, size: 22 });
  const down = c.changed.filter((x) => x.b.raw < x.a.raw).map((x) => x.b.name);
  const up = c.changed.filter((x) => x.b.raw > x.a.raw).map((x) => x.b.name);
  const fy = c.changed.map((x) => x.b.fy).filter(Boolean);
  const runs = [{ text: `${c.dU > 0 ? 'Peningkatan' : 'Penurunan'} ESG Risk Rating pada aspek ${c.mei.name} (${id(c.pmei.unmanaged)} menjadi ${id(c.mei.unmanaged)}) disebabkan oleh ` }];
  if (c.dU > 0 && down.length) runs.push({ text: `penurunan skor manajemen pada indikator ${down.join(' dan ')}`, options: { bold: true } });
  else if (up.length) runs.push({ text: `kenaikan skor manajemen pada indikator ${up.join(' dan ')}`, options: { bold: true } });
  else runs.push({ text: 'perubahan exposure atau bobot indikator', options: { bold: true } });
  runs.push({ text: fy.length ? ` akibat pembaruan data menggunakan FY ${Math.max(...fy)}.` : '.' });
  para(s, runs, { x: 0.3, y: 0.88, w: 12.75, h: 0.55, fontSize: 13.5 });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 3.9, y: 1.47, w: 5.5, h: 0.32, fill: { color: C.head }, line: { color: C.head }, rectRadius: 0.16 });
  s.addText('Skor Manajemen', { x: 3.9, y: 1.47, w: 5.5, h: 0.32, fontFace: FONT, fontSize: 15, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', margin: 0, isTextBox: true });
  const cards = [...c.changed].sort((x, y) => Math.abs((y.b.raw - y.a.raw) * y.b.weight) - Math.abs((x.b.raw - x.a.raw) * x.b.weight)).slice(0, 2);
  const w = cards.length === 1 ? 12.75 : 6.3;
  cards.forEach((ch, i) => indCard(pres, s, i + 1, ch, A, B, { x: 0.3 + i * 6.45, y: 1.88, w, h: 3.0 }));

  s.addText(`Dampak terhadap Skor Manajemen ${c.mei.name}`, { x: 0.3, y: 4.95, w: 12.75, h: 0.26, fontFace: FONT, fontSize: 12, bold: true, color: C.banner, align: 'center', margin: 0, isTextBox: true });
  const rows = [[th('Indikator'), th('Bobot'), th(`Raw Score (${dShort(A.date)} → ${dShort(B.date)})`), th('Weighted Score'), th('Perubahan')]];
  for (const ch of c.changed) {
    const wa = ch.a.raw * ch.b.weight / 100, wb = ch.b.raw * ch.b.weight / 100, dw = wb - wa;
    rows.push([td(ch.b.name, { bold: true }), td(`${en(ch.b.weight)}%`, { align: 'center' }), td(`${ch.a.raw} → ${ch.b.raw}`, { align: 'center' }), td(`${en(wa)} → ${en(wb)}`, { align: 'center' }), td(`${dw > 0 ? '+' : ''}${en(dw)}`, { align: 'center', color: dw < 0 ? C.red : C.green })]);
  }
  const ow = c.others.reduce((a, i) => a + (i.weight || 0), 0);
  if (c.others.length) {
    const ws = c.others.reduce((a, i) => a + (i.raw * (i.weight || 0)) / 100, 0);
    rows.push([td(`${c.others.length} indikator lainnya`, { bold: true }), td(`${en(ow)}%`, { align: 'center' }), td('tetap', { align: 'center' }), td(`${en(ws)} → ${en(ws)}`, { align: 'center' }), td('0', { align: 'center' })]);
  }
  const dm = (c.mei.management ?? 0) - (c.pmei.management ?? 0);
  rows.push([td(`Skor Manajemen ${c.mei.name}`, { bold: true, fill: { color: 'D9D9D9' } }), td('100%', { bold: true, align: 'center', fill: { color: 'D9D9D9' } }), td('', { fill: { color: 'D9D9D9' } }),
    td(`${en(c.pmei.management)} → ${en(c.mei.management)}`, { bold: true, align: 'center', fill: { color: 'D9D9D9' } }), td(`${dm > 0 ? '+' : ''}${en(dm)}`, { bold: true, align: 'center', color: dm < 0 ? C.red : C.green, fill: { color: 'D9D9D9' } })]);
  s.addTable(rows, tableBase({ x: 0.3, y: 5.22, w: 12.75, colW: [4.2, 1.4, 2.6, 2.6, 1.95], fontSize: 10, rowH: 0.22 }));
}

function susCompareSlide(pres, A, B) {
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, `Perbandingan Report Sustainalytics – ${dShort(A.date)} vs ${dShort(B.date)}`, { size: 22 });
  const d = B.score - A.score;
  para(s, [{ text: `ESG Risk Rating ${d > 0.05 ? 'naik (memburuk)' : d < -0.05 ? 'turun (membaik)' : 'tetap'} dari ${id(A.score)} menjadi ${id(B.score)} (${B.category || ''}).` }], { x: 0.6, y: 0.75, w: 12.1, h: 0.4 });
  const rk = (x, k) => (x.rank && x.rank[k] ? `${x.rank[k].rank}/${x.rank[k].total}` : '–');
  const rows = [[th('Aspek'), th(`Report ${dLong(A.date)}`), th(`Report ${dLong(B.date)}`), th('Perubahan')],
    [td('Last Update'), td(dLong(A.date), { align: 'center' }), td(dLong(B.date), { align: 'center' }), td('Data diperbarui', { align: 'center' })],
    [td('ESG Risk Rating'), td(`${en(A.score)} (${A.category || ''})`, { align: 'center' }), td(`${en(B.score)} (${B.category || ''})`, { align: 'center' }), td(dev(d), { align: 'center', color: d > 0.05 ? C.red : d < -0.05 ? C.green : C.text })],
    [td('Exposure'), td(en(A.exposure), { align: 'center' }), td(en(B.exposure), { align: 'center' }), td(dev((B.exposure ?? 0) - (A.exposure ?? 0)), { align: 'center' })],
    [td('Management'), td(en(A.management), { align: 'center' }), td(en(B.management), { align: 'center' }), td(dev((B.management ?? 0) - (A.management ?? 0)), { align: 'center', color: (B.management ?? 0) < (A.management ?? 0) ? C.red : C.text })]];
  for (const [k, lab] of [['universe', 'Peringkat Global Universe'], ['industry', 'Peringkat Industri'], ['subindustry', 'Peringkat Subindustri']]) {
    const a = A.rank && A.rank[k], b = B.rank && B.rank[k];
    const dr = a && b ? b.rank - a.rank : null;
    rows.push([td(lab), td(rk(A, k), { align: 'center' }), td(rk(B, k), { align: 'center' }), td(dr == null || dr === 0 ? 'Tetap' : `${dr > 0 ? '▼ Turun' : '▲ Naik'} ${Math.abs(dr)} peringkat`, { align: 'center', color: dr > 0 ? C.red : dr < 0 ? C.green : C.text })]);
  }
  s.addTable(rows, tableBase({ x: 0.6, y: 1.3, w: 8.3, colW: [2.6, 2, 2, 1.7], fontSize: 12, rowH: 0.36 }));
  manual(s, 'catatan posisi relatif terhadap peers dan pengaruh pembaruan data lain.', { x: 9.15, y: 1.3, w: 3.75, h: 1.6 });
}

async function evidenceSlide(pres, heading, caption, A, B, specA, specB, onProgress) {
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, heading, { size: 20 });
  para(s, [{ text: caption }], { x: 0.8, y: 0.68, w: 11.7, h: 0.5, fontSize: 13, align: 'center' });
  onProgress && onProgress(heading);
  const imA = specA ? await renderEvidence(specA) : null;
  const imB = specB ? await renderEvidence(specB) : null;
  const single = specA && specB && specA.hash === specB.hash;
  const shots = single ? [[imB, `${dLong(B.date)} · hal. ${imB ? imB.pageNum : '–'}`]] : [[imA, `${dLong(A.date)} · hal. ${imA ? imA.pageNum : '–'}`], [imB, `${dLong(B.date)} · hal. ${imB ? imB.pageNum : '–'}`]];
  const boxW = single ? 12.3 : 6.1, top = 1.5, maxH = 5.45;
  shots.forEach(([im, cap], i) => {
    const x0 = 0.5 + i * 6.25;
    s.addText(cap, { x: x0, y: top - 0.32, w: boxW, h: 0.28, fontFace: FONT, fontSize: 12, bold: true, color: C.title, margin: 0, isTextBox: true });
    if (!im) {
      manual(s, 'halaman tidak ditemukan otomatis atau PDF laporan belum tersimpan di aplikasi. Tempel screenshot halaman laporan di sini.', { x: x0, y: top, w: boxW, h: 1.2 });
      return;
    }
    let h = maxH, w = h * im.w / im.h;
    if (w > boxW) { w = boxW; h = w * im.h / im.w; }
    s.addImage({ data: im.dataUrl, x: x0 + (boxW - w) / 2, y: top, w, h, altText: `Halaman ${im.pageNum} laporan ${cap}` });
  });
  if (single) para(s, [{ text: 'Laporan ini memuat kolom skor sebelumnya dan terkini di tabel yang sama.' }], { x: 0.5, y: 6.85, w: 8, h: 0.25, fontSize: 10, color: C.muted });
  return s;
}

// ---------------------------------------------------------------- data pendukung SR
async function srSlides(pres, A, B, c, sr, onProgress) {
  const rows = sr.srForPair(c.mei.name, A, B).filter(({ it, match }) => match || it.restated.length || (it.prev && Math.abs(it.yoyPct || 0) >= 5));
  if (!rows.length) return;
  const yrs = sr.srYears;
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, `Data Pendukung SR ${yrs.join(' & ')} (${dShort(A.date)} → ${dShort(B.date)})\n${c.mei.name}`, { h: 0.75, size: 21 });
  const ok = rows.filter((r) => r.match && r.match.ok);
  const lead = ok.length ? ok.map((r) => r.match.text).join(' ') : rows.map((r) => srSentence(r.it)).slice(0, 2).join('. ') + '.';
  para(s, [{ text: lead }], { x: 0.3, y: 0.88, w: 12.75, h: 0.62, fontSize: 13 });
  const t = [[th('Metrik SR'), th(`Nilai per tahun (SR ${yrs[yrs.length - 1]})`), th('Perubahan'), th(`Penyajian kembali (SR ${yrs[0]} → SR ${yrs[yrs.length - 1]})`), th('Cocok dengan Sustainalytics?')]];
  for (const { it, match } of rows.slice(0, 5)) {
    const ser = Object.keys(it.series).map(Number).sort((a, b) => a - b).map((y) => `${y}: ${fmtN(it.series[y])}`).join('\n');
    const yoy = it.prev ? `${it.prev.year}→${it.latest.year}: ${it.yoyPct != null ? fmtPct(it.yoyPct) : `${it.yoyAbs > 0 ? '+' : ''}${fmtN(it.yoyAbs)} ${it.def.unit}`}${it.sum3 != null ? `\n3 tahun: ${it.sum3} ${it.def.unit}` : ''}` : '–';
    const rs = it.restated.length ? it.restated.map((r) => `${r.year}: ${fmtN(r.old)} → ${fmtN(r.new)} (${fmtPct(r.pct)})`).join('\n') : 'Tidak ada';
    const mt = match ? `${match.src}: ${match.from ?? '–'} → ${match.to}\n${match.ok ? '✓ ' : match.ok === false ? '⚠ ' : ''}${match.text || ''}` : 'Tidak ada perubahan angka di laporan';
    t.push([td(`${it.def.label}\nSR ${it.srYear} hal. ${it.page}`, { bold: true }), td(ser), td(yoy, { color: it.prev && ((it.yoyAbs > 0) === !!it.def.lowerBetter) ? C.red : C.text }), td(rs), td(mt, { color: match && match.ok ? '00703C' : C.text })]);
  }
  s.addTable(t, tableBase({ x: 0.3, y: 1.6, w: 12.75, colW: [2.2, 2.0, 1.7, 3.0, 3.85], fontSize: 10 }));
  const main = (ok[0] || rows[0]).it;
  const ys = Object.keys(main.series).map(Number).sort((a, b) => a - b);
  s.addChart(pres.charts.BAR, [{ name: main.def.label, labels: ys.map(String), values: ys.map((y) => main.series[y]) }], {
    x: 0.3, y: 4.75, w: 4.6, h: 2.0, barDir: 'col', chartColors: [C.banner], showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 9, dataLabelFontFace: FONT,
    catAxisLabelFontSize: 9, catAxisLabelFontFace: FONT, valAxisHidden: true, valGridLine: { style: 'none' }, showLegend: false,
    showTitle: true, title: `${main.def.label} (SR ${main.srYear})`, titleFontSize: 10, titleFontFace: FONT, titleColor: C.banner
  });
  const notes = rows.filter((r) => r.it.restated.length && r.it.restated[0].note).map((r) => `${r.it.def.label}: "${r.it.restated[0].note}"`);
  if (notes.length) para(s, [{ text: 'Catatan penyajian kembali di SR: ', options: { bold: true } }, { text: notes.join(' ') }], { x: 5.2, y: 4.8, w: 7.85, h: 0.9, fontSize: 11 });
  manual(s, 'penjelasan penyebab dari fungsi terkait (mis. perubahan cakupan entitas, metode perhitungan, atau insiden).', { x: 5.2, y: notes.length ? 5.8 : 4.8, w: 7.85, h: 0.6 });
  sourceNote(s, `Source: Sustainability Report PT Pertamina (Persero) ${yrs.join(' & ')}; Sustainalytics ESG Risk Rating Report ${dLong(A.date)} & ${dLong(B.date)}`);

  const oldY = yrs.length > 1 ? yrs[yrs.length - 2] : null, newY = yrs[yrs.length - 1];
  const needle = (it) => (it.def.special === 'fatalContractor' ? 'Jumlah Insiden pada Pekerja Tetap dan Kontraktor' : (it.rowText || it.def.label));
  const specFor = (y, page) => (sr.srHash(y) ? { hash: sr.srHash(y), needles: [needle(main)], pageHint: page, fullRow: true } : null);
  await srEvidenceSlide(pres, `Lampiran Data Pendukung dari SR – ${main.def.label}`, `${c.mei.name}: ${srSentence(main)}`,
    oldY && main.olderSr ? [specFor(oldY, main.olderSr.page), `SR ${oldY} · hal. ${main.olderSr.page}`] : null, [specFor(newY, main.page), `SR ${newY} · hal. ${main.page}`], onProgress);
}

async function srEvidenceSlide(pres, heading, caption, left, right, onProgress) {
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, heading, { size: 20 });
  let cap0 = String(caption || '');
  if (cap0.length > 230) { const cut = cap0.indexOf(';'); cap0 = (cut > 60 && cut < 230 ? cap0.slice(0, cut) : cap0.slice(0, 225)) + ' …'; }
  para(s, [{ text: cap0 }], { x: 0.8, y: 0.68, w: 11.7, h: 0.75, fontSize: 11, align: 'center' });
  onProgress && onProgress(heading);
  const shots = [left, right].filter(Boolean);
  const boxW = shots.length === 1 ? 12.3 : 6.1, top = 1.85, maxH = 5.1;
  for (let i = 0; i < shots.length; i++) {
    const [spec, cap] = shots[i];
    const x0 = 0.5 + i * 6.25;
    s.addText(cap, { x: x0, y: top - 0.32, w: boxW, h: 0.28, fontFace: FONT, fontSize: 12, bold: true, color: C.title, margin: 0, isTextBox: true });
    const im = spec ? await renderEvidence(spec) : null;
    if (!im) { manual(s, 'PDF SR belum tersimpan di aplikasi atau baris tabel tidak ditemukan. Unggah ulang PDF SR, atau tempel cuplikan halaman di sini.', { x: x0, y: top, w: boxW, h: 1.2 }); continue; }
    let h = maxH, w = h * im.w / im.h;
    if (w > boxW) { w = boxW; h = w * im.h / im.w; }
    s.addImage({ data: im.dataUrl, x: x0 + (boxW - w) / 2, y: top, w, h, altText: cap });
  }
}

export async function buildSustainalyticsPpt(P, cmp, onProgress, sr) {
  const [A, B] = susPair(P, cmp);
  if (!B) throw new Error('Belum ada laporan Sustainalytics dengan rincian MEI.');
  if (!A) throw new Error('Perlu minimal dua laporan Sustainalytics untuk membuat Update Skor.');
  const pres = await newDeck('Update Skor Sustainalytics');
  const coverImg = await asset('cover-sus.jpg');
  const s1 = cover(pres, '', '', coverImg);
  s1.addImage({ data: await asset('logo-danantara.png'), x: 0.3, y: 0.18, w: 1.9, h: 0.475 });
  s1.addImage({ data: await asset('logo-pertamina.png'), x: 11.2, y: 0.12, w: 1.8, h: 0.68 });
  s1.addText('Update Skor Sustainalytics', { x: 0.6, y: 5.2, w: 10, h: 0.8, fontFace: FONT, fontSize: 40, color: C.banner, margin: 0, isTextBox: true });
  s1.addText(dLong(B.date), { x: 0.6, y: 6.0, w: 6, h: 0.4, fontFace: FONT, fontSize: 18, color: '404040', margin: 0, isTextBox: true });

  const changes = indChanges(A, B);
  await susUpdateSlide(pres, P, A, B, changes);
  for (const c of changes.filter((x) => x.changed.length || Math.abs(x.dU) >= 0.05).slice(0, 4)) {
    if (c.changed.length) susDetailSlide(pres, A, B, c);
    if (sr && sr.srYears.length) await srSlides(pres, A, B, c, sr, onProgress);
  }
  susCompareSlide(pres, A, B);

  const seen = new Set();
  for (const c of changes) {
    for (const ch of c.changed) {
      const k = indKey(ch.b);
      if (seen.has(k) || seen.size >= 8) continue;
      seen.add(k);
      const ma = metricOf(ch.a), mb = metricOf(ch.b);
      const spec = (snap, ind) => ({ hash: snap.doc, needles: [ind.code ? `${ind.code} - ${ind.name}` : ind.name, metricOf(ind) && metricOf(ind).name], pageHint: ind.detailPage, mustContain: ind.name });
      await evidenceSlide(pres, `Lampiran – ${ch.b.name}`,
        `${c.mei.name}: raw score ${ch.a.raw} → ${ch.b.raw}${mb ? `; ${mb.name} ${ma ? `${ma.value} → ` : ''}${mb.value}` : ''}`,
        A, B, spec(A, ch.a), spec(B, ch.b), onProgress);
    }
  }
  closeEvidenceDocs();
  return { pres, fileName: `Update_Skor_Sustainalytics_${A.date}_ke_${B.date}.pptx` };
}

// ---------------------------------------------------------------- MSCI
const PILLAR = /Pillar$/;
function msciPair(P, cmp) {
  const list = listSnapshots(P, 'msci');
  if (!list.length) return [null, null];
  if (cmp && cmp.a && cmp.b) {
    const a = list.find((x) => x.id === cmp.a), b = list.find((x) => x.id === cmp.b);
    if (a && b) return a.date <= b.date ? [a, b] : [b, a];
  }
  const [a, b] = defaultPair(P, 'msci');
  return [a, b];
}

function kiReasons(A, B, diff) {
  const out = [];
  const akis = new Map((A.keyIssues || []).map((k) => [k.name, k]));
  for (const k of B.keyIssues || []) {
    if (PILLAR.test(k.name)) continue;
    const a = akis.get(k.name);
    const dk = a && a.score != null && k.score != null ? k.score - a.score : null;
    const kids = diff.filter((r) => r.group === k.name && r.area !== 'Key Issue');
    if ((dk == null || Math.abs(dk) < 0.05) && !kids.length) continue;
    out.push({ name: k.name, a: a ? a.score : null, b: k.score, d: dk, kids });
  }
  const gov = diff.filter((r) => r.area === 'Metrik Tata Kelola');
  if (gov.length) {
    for (const g of gov) {
      const target = out.find((o) => /Corporate Governance/.test(o.name)) || out.find((o) => /Corporate/.test(o.name));
      if (target) target.kids.push(g); else out.push({ name: 'Metrik tata kelola', a: null, b: null, d: null, kids: [g] });
    }
  }
  return out.sort((x, y) => Math.abs(y.d || 0) - Math.abs(x.d || 0));
}
function kidText(r, fyB) {
  const fyTag = fyB ? ` [FY${fyB}]` : '';
  if (r.factor === 'struktur-baru') return `Item baru ditambahkan: ${r.item.replace(/ \(.*\)$/, '')} (${r.to ?? '–'})${fyTag}`;
  if (r.factor === 'struktur-hapus') return `Item dikeluarkan dari model: ${r.item.replace(/ \(.*\)$/, '')} (sebelumnya ${r.from ?? '–'})`;
  if (r.factor === 'bobot') return `Pergeseran bobot ${r.item.replace(/ \(Bobot %\)$/, '')}: ${r.from}% → ${r.to}%`;
  if (r.factor === 'benchmark') return r.note || `Rentang skor industri bergeser (${r.from} → ${r.to})`;
  if (r.area === 'Metrik Tata Kelola') return `${r.to === 'Flag Removed' ? 'Flag' : r.to === 'Flag Added' ? 'Flag' : 'Skor'} ${r.item} ${r.to === 'Flag Removed' ? 'dihapus' : r.to === 'Flag Added' ? 'ditambahkan' : 'berubah'} (${r.delta > 0 ? '+' : ''}${en(r.delta, 2)})`;
  if (r.area === 'Deduksi') return `Deduction ${r.item} ${r.dir === 'better' ? 'membaik' : 'memburuk'} (${en(r.from, 2)} → ${en(r.to, 2)})`;
  if (r.area === 'Sub-indikator') return `${r.item}: ${en(r.from)} → ${en(r.to)}`;
  if (r.area === 'Kontroversi') return `Kontroversi baru: ${r.item} (${r.to})`;
  return `${r.item}: ${r.from ?? '–'} → ${r.to ?? '–'}`;
}

function msciUpdateSlide(pres, A, B, reasons, ind) {
  const s = pres.addSlide({ masterName: 'KONTEN' });
  title(s, `Update Skor MSCI ESG Rating – ${dShort(B.date).replace("'", '20')}`);
  const dW = (B.wakis ?? 0) - (A.wakis ?? 0);
  const pillars = (B.keyIssues || []).filter((k) => PILLAR.test(k.name)).map((k) => ({ k, a: (A.keyIssues || []).find((x) => x.name === k.name) }))
    .filter((x) => x.a && Math.abs(x.k.score - x.a.score) >= 0.05).sort((x, y) => Math.abs(y.k.score - y.a.score) - Math.abs(x.k.score - x.a.score));
  const runs = [{ text: `Per ${dLong(B.date)}, ` }];
  if (Math.abs(dW) >= 0.05) runs.push({ text: `WAKIS Pertamina ${dW > 0 ? 'naik' : 'turun'} dari ${id(A.wakis)} menjadi ${id(B.wakis)}`, options: { bold: true } });
  else runs.push({ text: `WAKIS Pertamina tetap ${id(B.wakis)}`, options: { bold: true } });
  if (pillars[0]) runs.push({ text: `, didorong ${pillars[0].k.score > pillars[0].a.score ? 'kenaikan' : 'penurunan'} skor ${pillars[0].k.name} (${id(pillars[0].a.score)} → ${id(pillars[0].k.score)})` });
  runs.push({ text: `. Letter grade ${A.letter === B.letter ? 'tetap' : 'berubah menjadi'} ${B.letter || '–'}${B.kind === 'partial' ? ` karena IAS (${id(B.ias, 2)}) masih mengacu pada rating action ${dLong(B.base)}` : ''}.` });
  para(s, runs, { x: 0.45, y: 0.66, w: 12.4, h: 0.62, fontSize: 14.5 });

  if (ind && ind.ias != null) {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.45, y: 1.33, w: 6.1, h: 0.55, fill: { color: 'E2F3F3' }, line: { color: 'E2F3F3' }, rectRadius: 0.08 });
    s.addText(`Dengan skor WAKIS ${id(B.wakis)} dan skor industri tidak berubah, ESG Rating Pertamina ${ind.changes ? `berpotensi ${['CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA'].indexOf(ind.letter) > ['CCC', 'B', 'BB', 'BBB', 'A', 'AA', 'AAA'].indexOf(B.letter) ? 'meningkat' : 'menurun'} dari ${B.letter} menjadi ${ind.letter}` : `diperkirakan tetap ${B.letter}`} (IAS indikatif ${id(ind.ias, 2)}).`,
      { x: 0.55, y: 1.33, w: 5.9, h: 0.55, fontFace: FONT, fontSize: 11.5, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
  }
  const rows = [[th('Description'), th('Bobot'), th(dShort(A.date)), th(dShort(B.date)), th('Difference')]];
  const diffCell = (a, b, dig = 1) => { if (a == null || b == null) return td(''); const d = b - a; return td(Math.abs(d) < 0.005 ? '=' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(dig)}`, { align: 'center', color: Math.abs(d) < 0.005 ? C.text : d > 0 ? C.green : C.red }); };
  const hi = { fill: { color: '8FD3D6' } };
  rows.push([td('ESG Rating Letter Grade', { bold: true }), td(''), td(A.letter || '–', { align: 'center' }), td(B.letter || '–', { align: 'center' }), td(A.letter === B.letter ? '' : `${A.letter} → ${B.letter}`, { align: 'center' })]);
  rows.push([td('Industry Adjusted Score (IAS)', Object.assign({ bold: true }, hi)), td('', hi), td(en(A.ias, 2), Object.assign({ align: 'center' }, hi)), td(en(B.ias, 2), Object.assign({ align: 'center' }, hi)), diffCell(A.ias, B.ias, 2)]);
  rows.push([td('Industry Minimum Score', { bold: true }), td(''), td(en(A.min), { align: 'center' }), td(en(B.min), { align: 'center' }), diffCell(A.min, B.min)]);
  rows.push([td('Industry Maximum Score', { bold: true }), td(''), td(en(A.max), { align: 'center' }), td(en(B.max), { align: 'center' }), diffCell(A.max, B.max)]);
  rows.push([td('Weighted Average Key Issue Score (WAKIS)', Object.assign({ bold: true }, hi)), td('', hi), td(en(A.wakis), Object.assign({ align: 'center' }, hi)), td(en(B.wakis), Object.assign({ align: 'center' }, hi)), diffCell(A.wakis, B.wakis)]);
  for (const k of B.keyIssues || []) {
    const a = (A.keyIssues || []).find((x) => x.name === k.name) || {};
    const pil = PILLAR.test(k.name);
    rows.push([td(pil ? k.name : `    ${k.name}`, { bold: pil }), td(k.weight != null ? `${k.weight}%` : '', { align: 'center' }), td(en(a.score), { align: 'center', bold: pil }), td(en(k.score), { align: 'center', bold: pil }), diffCell(a.score, k.score)]);
  }
  s.addTable(rows, tableBase({ x: 0.45, y: 1.95, w: 6.1, colW: [2.75, 0.65, 0.95, 0.95, 0.8], fontSize: 10, rowH: 0.24 }));

  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.85, y: 1.12, w: 6.1, h: 0.9, fill: { color: 'FFFFFF' }, line: { color: '9FBCE0', width: 1 }, rectRadius: 0.06, shadow: { type: 'outer', color: '000000', opacity: 0.18, blur: 4, offset: 2, angle: 90 } });
  s.addText('WAKIS', { x: 7.0, y: 1.3, w: 0.95, h: 0.55, fontFace: FONT, fontSize: 14, bold: true, align: 'center', valign: 'middle', fill: { color: 'D9E7F5' }, margin: 0, isTextBox: true });
  s.addText([{ text: dLong(A.date), options: { bold: true, fontSize: 12, breakLine: true } }, { text: id(A.wakis), options: { bold: true, fontSize: 22 } }], { x: 8.05, y: 1.14, w: 1.7, h: 0.86, fontFace: FONT, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
  s.addShape(pres.shapes.LINE, { x: 9.85, y: 1.28, w: 0, h: 0.58, line: { color: C.banner, width: 1.5 } });
  s.addText([{ text: dLong(B.date), options: { bold: true, fontSize: 12, breakLine: true } }, { text: id(B.wakis), options: { bold: true, fontSize: 22 } }], { x: 9.95, y: 1.14, w: 1.7, h: 0.86, fontFace: FONT, align: 'center', valign: 'middle', margin: 0, isTextBox: true });
  s.addText(Math.abs(dW) < 0.05 ? '(Tetap)' : `(${dW > 0 ? 'Naik' : 'Turun'} ${id(Math.abs(dW))})`, { x: 11.7, y: 1.3, w: 1.2, h: 0.55, fontFace: FONT, fontSize: 15, bold: true, color: Math.abs(dW) < 0.05 ? C.text : dW > 0 ? C.green : C.red, valign: 'middle', margin: 0, isTextBox: true });

  let y = 2.15;
  for (const r of reasons) {
    const up = (r.d ?? 0) > 0 || (r.d == null && r.kids.some((k) => k.dir === 'better'));
    const bullets = r.kids.slice(0, 3).map((k) => kidText(k, B.dataFY));
    const h = 0.5 + 0.21 * bullets.reduce((a, b) => a + Math.ceil(b.length / 80), 0) + (bullets.length ? 0 : 0.21);
    if (y + h > 6.05) break;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.85, y, w: 6.1, h, fill: { color: 'FFFFFF' }, line: { color: '9FBCE0', width: 1 }, rectRadius: 0.06 });
    const runs = [{ text: `${r.name}${r.a != null ? ` (${en(r.a)} → ${en(r.b)})` : ''}`, options: { bold: true, italic: true, color: C.banner, breakLine: true } },
      { text: up ? 'Kenaikan skor' : 'Penurunan skor', options: { bold: true, color: up ? C.green : C.red } }, { text: ' karena:', options: { breakLine: true } }];
    if (bullets.length) bullets.forEach((b, i) => runs.push({ text: b, options: { bullet: true, breakLine: i < bullets.length - 1 } }));
    else runs.push({ text: 'Perubahan exposure (lihat lampiran scorecard).', options: { bullet: true } });
    para(s, runs, { x: 6.95, y: y + 0.04, w: 5.9, h: h - 0.08, fontSize: 11 });
    y += h + 0.1;
  }
  manual(s, 'penjelasan yang tidak tercatat di tabel, mis. perubahan komposisi komisaris atau eksposur lokasi bisnis.', { x: 6.85, y: Math.min(y, 6.2), w: 6.1, h: 0.55 });
}

export async function buildMsciPpt(P, cmp, ind, onProgress) {
  const [A, B] = msciPair(P, cmp);
  if (!B) throw new Error('Belum ada laporan MSCI.');
  if (!A) throw new Error('Perlu minimal dua titik data MSCI untuk membuat Update Skor.');
  const pres = await newDeck('Update Skor MSCI ESG Rating');
  const s1 = cover(pres, '', '', await asset('cover-sus.jpg'));
  s1.addImage({ data: await asset('logo-danantara.png'), x: 0.3, y: 0.18, w: 1.9, h: 0.475 });
  s1.addImage({ data: await asset('logo-pertamina.png'), x: 11.2, y: 0.12, w: 1.8, h: 0.68 });
  s1.addText('Update Skor MSCI ESG Rating Pertamina', { x: 0.6, y: 5.2, w: 12, h: 0.8, fontFace: FONT, fontSize: 36, bold: true, color: C.title, margin: 0, isTextBox: true });
  s1.addText(dLong(B.date), { x: 0.6, y: 6.0, w: 6, h: 0.4, fontFace: FONT, fontSize: 18, color: '404040', margin: 0, isTextBox: true });

  const diff = diffSnapshots(A, B);
  const reasons = kiReasons(A, B, diff);
  msciUpdateSlide(pres, A, B, reasons, ind);

  let n = 0;
  for (const r of reasons) {
    const items = r.kids.length ? r.kids.slice(0, 3) : [null];
    for (const k of items) {
      if (n++ >= 8) break;
      const needle = k ? k.item.replace(/ \([^)]*\)$/, '') : `${r.name} Key Issue Score`;
      const inDrill = !k || k.area === 'Sub-indikator';
      const spec = (snap) => ({ hash: snap.doc, needles: [needle], fullRow: true, from: 3, mustContain: inDrill ? 'As of prior rating action' : null });
      const cap = k ? `${r.name}: ${kidText(k, B.dataFY)}` : `${r.name}: skor key issue ${en(r.a)} → ${en(r.b)} (basis FY${B.dataFY || '–'})`;
      await evidenceSlide(pres, `Lampiran ESG Rating Scorecard – ${r.name}`, cap, A, B, A.doc ? spec(A) : null, B.doc ? spec(B) : null, onProgress);
    }
  }
  closeEvidenceDocs();
  return { pres, fileName: `Update_Skor_MSCI_${A.date}_ke_${B.date}.pptx` };
}
