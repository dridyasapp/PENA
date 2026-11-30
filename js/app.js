// ESG Rating Analyzer — aplikasi utama (tanpa build, tanpa server, tanpa AI).
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';
import { extractPages, sha256 } from './pdf-text.js';
import { analyzeDocument } from './parsers/detect.js';
import { searchExcerpts } from './parsers/sr.js';
import { loadProject, saveProject, resetProject, exportProjectFile, importProjectFile, idbPut, idbGet } from './store.js';
import { susModel, msciModel, gapList, accuracy, recommendationFor, snapshotProjections, years, targetStatusSus, targetStatusMsci, msciRec, byDate } from './model.js';
import { trendChart } from './charts.js';
import { exportExcel } from './excel.js';
import { r1, r2, scoreCategory, meiCategory } from './engine/sustainalytics.js';
import { LETTERS, letterFromIas, minScoreOf, THRESHOLDS, letterIndex, iasPerPoint, indication } from './engine/msci.js';
import { SUS_MEI, MSCI_KI, termsFor } from './data/dictionary.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

let P = loadProject();
const ui = { route: 'dashboard', tab: 'sus', openSus: null, openMsci: null, batch: [], busy: false, srTexts: {}, web: null, toast: null };
const app = document.getElementById('app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (x, d = 1) => (x == null || x === '' || isNaN(x) ? '–' : (+x).toFixed(d));
const signed = (x, d = 1) => (x == null || isNaN(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d));
const persist = () => { snapshotProjections(P); saveProject(P); };

function toast(msg) {
  ui.toast = msg;
  render();
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { ui.toast = null; render(); }, 4500);
}

// ---------------------------------------------------------------- tata letak
function header() {
  const nav = [['dashboard', 'Dashboard'], ['dokumen', 'Dokumen Sumber'], ['target', 'Target KPI'], ['pengaturan', 'Pengaturan']];
  return `<header class="top"><div class="wrap top-row">
    <div class="brand"><div class="logo" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg></div>
      <div><div class="brand-name">ESG Rating Analyzer</div><div class="muted small">${esc(P.settings.company)} · mode offline</div></div></div>
    <nav class="nav" aria-label="Menu utama">${nav.map(([r, l]) => `<a href="#/${r}" class="${ui.route === r ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div class="actions"><button class="btn" data-act="export-project">Ekspor Proyek</button><button class="btn primary" data-act="excel">${icon('download')}Unduh Laporan Excel</button></div>
  </div></header>`;
}

function icon(name) {
  const d = { download: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>', upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>' }[name];
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

function render() {
  const view = { dashboard: viewDashboard, dokumen: viewDocuments, target: viewTargets, pengaturan: viewSettings }[ui.route] || viewDashboard;
  const scroll = window.scrollY;
  app.innerHTML = header() + `<main class="wrap main">${view()}</main>` + (ui.toast ? `<div class="toast" role="status">${esc(ui.toast)}</div>` : '');
  window.scrollTo(0, scroll);
}

// ---------------------------------------------------------------- dashboard
/** Status penilaian tahunan Sustainalytics: apakah full update tahun berjalan sudah terbit. */
function fullUpdateNote(s) {
  const L = s.latest;
  const nowY = new Date().getFullYear();
  const pending = L.editionYear < nowY;
  const partial = L.lastUpdate && L.fullUpdate && L.lastUpdate > L.fullUpdate;
  const srTxt = s.sr ? `SR ${s.sr.year} (data FY${s.sr.year})` : `SR ${L.dataFY + 1}`;
  return `<div class="note ${pending ? 'warn-note' : ''}"><b>${pending ? `Full update ${nowY} belum terbit.` : `Full update ${L.editionYear} sudah terbit.`}</b> Nilai saat ini berasal dari full update ${fmtDate(L.fullUpdate)} (data FY${L.dataFY}, Sustainability Report ${L.dataFY})${partial ? `, ditambah pembaruan parsial (risk event, data, atau metodologi) sampai ${fmtDate(L.lastUpdate)}` : ''}. ${pending ? `Full update ${L.editionYear + 1} akan memakai ${srTxt}; itulah yang diproyeksikan di bawah.` : `Proyeksi berikutnya memakai ${srTxt}.`}</div>`;
}

// ---------------------------------------------------------------- dashboard
function viewDashboard() {
  const tabs = [['sus', 'Sustainalytics'], ['msci', 'MSCI'], ['gap', 'Analisis Gap & Rekomendasi']];
  const body = ui.tab === 'msci' ? tabMsci() : ui.tab === 'gap' ? tabGap() : tabSus();
  return latestStrip() + `<nav class="tabs" aria-label="Tab analisa">${tabs.map(([k, l]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</nav>${body}`;
}

function emptyState(title, text) {
  return `<section class="card empty"><h2>${title}</h2><p class="muted">${text}</p><a class="btn primary" href="#/dokumen">${icon('upload')}Unggah Dokumen</a></section>`;
}

function pill(kind, text) { return `<span class="pill ${kind}">${esc(text)}</span>`; }

function tabSus() {
  const s = susModel(P);
  if (!s.eds.length) return emptyState('Belum ada data Sustainalytics', 'Upload laporan "Sustainalytics ESG Risk Rating Report" (PDF), atau isi angka edisi lama secara manual di halaman Dokumen.');
  const L = s.latest || s.eds[s.eds.length - 1];
  const prev = s.eds.filter((e) => e.editionYear < L.editionYear).pop();
  const shown = s.eds.slice(-3);
  const proj = s.latest && s.hasProjection ? s.proj : null;
  const evs = P.events.filter((e) => e.provider === 'Sustainalytics').map((e) => ({ x: +e.year, text: e.text }));
  const targets = Object.fromEntries(Object.entries(P.targets.sus).filter(([, v]) => v !== '' && v != null).map(([y, v]) => [+y, +v]));
  const chart = trendChart({
    kind: 'sus', color: '#5B3FA8', aria: 'Tren ESG risk score Sustainalytics',
    points: shown.map((e) => ({ x: e.editionYear, value: e.score, label: fmtNum(e.score), sub: e.dataFY ? `FY${e.dataFY}${e.summaryOnly ? ' · ringkas' : ''}` : (e.summaryOnly ? 'ringkasan momentum' : '') })),
    projection: proj ? { x: s.targetYear, mid: proj.mid, lo: proj.opt, hi: proj.pes, label: fmtNum(proj.mid), range: `${fmtNum(proj.opt)}–${fmtNum(proj.pes)}`, sub: s.sr ? `data FY${s.sr.year} · SR ${s.sr.year}` : 'simulasi' } : null,
    targets, events: evs
  });
  const delta = prev && L.score != null ? L.score - prev.score : null;
  const tNext = proj ? targetStatusSus(P, s.targetYear, proj.mid) : null;
  const lower = proj ? [40, 30, 20, 10].find((b) => proj.mid >= b) : null;
  const lowerName = lower != null ? scoreCategory(lower - 0.01) : null;
  const cards = `
    <div class="stat"><div class="k">Risk Score · Full Update ${L.editionYear}</div><div class="v serif">${fmtNum(L.score)}</div><div class="d ${delta < 0 ? 'good' : delta > 0 ? 'bad' : ''}">${esc(L.category || scoreCategory(L.score))}${delta != null ? ` · ${delta < 0 ? '▲ membaik' : delta > 0 ? '▼ memburuk' : 'tetap'} ${Math.abs(delta).toFixed(1)}` : ''}</div></div>
    <div class="stat proj-s"><div class="k">Proyeksi ${s.targetYear || ''}</div>${proj ? `<div class="v serif">${fmtNum(proj.mid)}</div><div class="d">${scoreCategory(proj.mid)} · rentang ${fmtNum(proj.opt)}–${fmtNum(proj.pes)}</div>` : `<div class="d">Upload SR tahun ${s.latest ? s.latest.dataFY + 1 : 'berikutnya'} untuk proyeksi.</div>`}</div>
    <div class="stat"><div class="k">Exposure / Management</div><div class="v serif sm">${fmtNum(L.exposure && L.exposure.score)} / ${fmtNum(L.management && L.management.score)}</div><div class="d">${esc((L.exposure && L.exposure.category) || '')}${L.exposure && L.exposure.momentum != null ? ` (${signed(L.exposure.momentum)})` : ''} / ${esc((L.management && L.management.category) || '')}${L.management && L.management.momentum != null ? ` (${signed(L.management.momentum)})` : ''}</div></div>
    <div class="stat ${tNext && !tNext.ok ? 'warn' : ''}"><div class="k">${tNext ? `Target ${s.targetYear}` : lowerName ? `Jarak ke Kategori ${lowerName}` : 'Peringkat'}</div>${tNext ? `<div class="v serif sm">${tNext.ok ? 'Diproyeksi tercapai' : 'Belum tercapai'}</div><div class="d">Target ${fmtNum(tNext.target)} · selisih ${signed(tNext.gap)}</div>` : lowerName ? `<div class="v serif sm">${(proj.mid - lower + 0.01).toFixed(1)} poin</div><div class="d">penurunan yang dibutuhkan dari proyeksi${L.rank && L.rank.subindustry ? ` · peringkat subindustri ${L.rank.subindustry.rank}/${L.rank.subindustry.total}` : ''}</div>` : `<div class="v serif sm">${L.rank && L.rank.subindustry ? `${L.rank.subindustry.rank}/${L.rank.subindustry.total}` : '–'}</div><div class="d">subindustri</div>`}</div>`;
  const banner = `<div class="banners">${pill('info', `Sumber: ${s.latest ? `laporan Sustainalytics, pembaruan ${fmtDate(s.latest.lastUpdate)}` : 'data manual'}`)}</div>` + (s.latest ? fullUpdateNote(s) : '');
  const warn = s.latest && s.latest.warnings && s.latest.warnings.length ? `<div class="note warn-note">${s.latest.warnings.map(esc).join('<br>')}</div>` : '';
  return banner + warn + `<div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren ESG Risk Score</h2><div class="muted small">Makin rendah makin baik. Pita warna = kategori risiko.</div></div>${legend('#5B3FA8')}</div>${chart}</section><aside class="stats">${cards}</aside></div>` + (s.latest ? meiTable(s) : '');
}

function legend(color) {
  return `<div class="legend"><span><i class="ln" style="background:${color}"></i>Aktual</span><span><i class="ring" style="border-color:${color}"></i>Proyeksi</span><span><i class="dash"></i>Target KPI</span><span><i class="dia"></i>Kejadian material</span></div>`;
}

function meiTable(s) {
  const rows = s.proj.meis.map((m) => {
    const open = ui.openSus === m.name;
    const projTxt = m.changed ? (Math.abs(m.projOpt - m.projPes) < 0.05 ? fmtNum(m.projOpt) : `${fmtNum(m.projOpt)}–${fmtNum(m.projPes)}`) : fmtNum(m.unmanaged);
    const sigs = m.indicators.filter((i) => i.signal && i.signal.strength !== 'info');
    const dirs = new Set(sigs.filter((i) => i.signal.strength === 'kuat').map((i) => i.signal.dir));
    const label = !sigs.length ? ['na', 'Belum ada indikasi'] : dirs.size > 1 ? ['mix', 'Indikasi campuran'] : dirs.has('up') ? ['up', 'Berpotensi membaik'] : dirs.has('down') ? ['down', 'Berpotensi memburuk'] : ['na', 'Indikasi lemah'];
    return `<div class="trow-wrap"><button class="trow mei" data-act="open-sus" data-v="${esc(m.name)}" aria-expanded="${open}">
      <span class="b">${esc(m.name)}</span><span class="m">${fmtNum(m.exposure)} ${esc(m.exposureCat || '')}</span><span class="m">${fmtNum(m.management)}</span><span class="b">${fmtNum(m.unmanaged)}</span><span class="m">${fmtNum(m.contribution)}%</span>
      <span><b class="proj-v">${projTxt}</b> <span class="lbl ${label[0]}">${label[1]}</span></span><span class="link">${open ? 'Tutup' : 'Detail'}</span></button>
      ${open ? meiDetail(m, s) : ''}</div>`;
  }).join('');
  const weak = Math.abs(s.proj.weakOpt) > 0.005 || Math.abs(s.proj.weakPes) > 0.005 ? ` Sinyal lemah (tidak masuk rentang) bisa menggeser ${signed(s.proj.weakOpt, 2)} s.d. ${signed(s.proj.weakPes, 2)} poin.` : '';
  return `<section class="card"><div class="card-head"><h2>Material ESG Issues (MEI) · ${s.latest.editionYear}</h2><div class="muted small">Unmanaged risk = exposure × (1 − MRF × management). Jumlah semua MEI = risk score.</div></div>
    <div class="scroll"><div class="tbl mei-grid" style="min-width:980px">
      <div class="thead mei"><span>Material ESG Issue</span><span>Exposure</span><span>Management</span><span>Unmanaged</span><span>Kontribusi</span><span class="proj-h">Proyeksi ${s.targetYear}</span><span></span></div>
      ${rows}
      <div class="trow mei total"><span>Total = ESG Risk Score</span><span>${fmtNum(s.latest.exposure && s.latest.exposure.score)}</span><span>${fmtNum(s.latest.management && s.latest.management.score)}</span><span>${fmtNum(s.latest.score)}</span><span>100%</span><span class="proj-v">${s.hasProjection ? `${fmtNum(s.proj.opt)}–${fmtNum(s.proj.pes)}` : '–'}</span><span></span></div>
    </div></div>
    <div class="note">Cara proyeksi: skor indikator yang punya sinyal kuat di SR ${s.sr ? s.sr.year : 'terbaru'} (atau yang kamu isi di kolom simulasi) dihitung ulang dengan rumus metodologi Sustainalytics. Exposure, risk event, dan benchmark subindustri dianggap tetap, jadi hasilnya estimasi.${weak}</div></section>`;
}

function meiDetail(m, s) {
  const inds = m.indicators.filter((i) => i.raw < 100 || i.signal || i.override != null);
  const rows = inds.map((i) => `<div class="irow">
      <span class="b">${esc(i.name)}</span><span>${i.raw}</span><span class="m">${i.weight}%</span>
      <span class="m">${esc(i.reason || '–')}${(i.metrics || []).length ? `<br><span class="muted small">${esc(i.metrics.map((x) => `${x.name}: ${x.value}`).join('; '))}${i.fy ? ` (FY${i.fy})` : ''}</span>` : ''}</span>
      <span class="${i.signal ? (i.signal.dir === 'up' ? 'good' : i.signal.dir === 'down' ? 'bad' : 'm') : 'muted it'}">${i.signal ? esc(i.signal.text) + (i.signal.strength === 'lemah' ? ' <em class="muted">(sinyal lemah)</em>' : '') : 'Tidak ada sinyal otomatis'}</span>
      <span>${i.projLo === i.projHi ? i.projLo : `${i.projLo}–${i.projHi}`}</span>
      <span class="${i.impactOpt < -0.005 ? 'good b' : i.impactPes > 0.005 ? 'bad b' : 'm'}">${Math.abs(i.impactOpt - i.impactPes) < 0.005 ? signed(i.impactOpt, 2) : `${signed(i.impactOpt, 2)} s.d. ${signed(i.impactPes, 2)}`}</span>
      <label class="sim"><span class="sr-only">Simulasi skor ${esc(i.name)}</span><input type="number" min="0" max="100" step="5" placeholder="${i.raw}" value="${i.override ?? ''}" data-bind="ov-sus" data-key="${esc(i.key)}"></label>
    </div>`).join('');
  const full = m.indicators.filter((i) => i.raw >= 100 && !i.signal).map((i) => esc(i.name)).join(', ');
  const sr = s.sr ? ui.srTexts[s.sr.year] : null;
  const top = inds.filter((i) => i.raw < 100).sort((a, b) => a.potential - b.potential).slice(0, 2);
  const excerpts = sr ? top.flatMap((i) => searchExcerpts(sr, termsFor(i.name), 1).map((x) => ({ ...x, ind: i.name }))) : [];
  const web = ui.web ? top.flatMap((i) => webExcerpts(termsFor(i.name)).map((x) => ({ ...x, ind: i.name }))) : [];
  return `<div class="detail">
    <p>${esc(SUS_MEI[m.name] || m.definition || '')} <span class="muted">Exposure ${fmtNum(m.exposure)} · MRF ${fmtNum((m.mrf ?? 1) * 100, 0)}%${m.mrfDerived ? ' (dihitung)' : ''} · management ${fmtNum(m.management)} → unmanaged ${fmtNum(m.unmanaged)}.</span></p>
    ${(m.riskEvents || []).filter((e) => e.category !== 'None').length ? `<p class="small">Risk event: ${m.riskEvents.filter((e) => e.category !== 'None').map((e) => `${esc(e.name)} (${esc(e.category)})`).join(', ')}</p>` : ''}
    <div class="scroll"><div class="itbl"><div class="ihead"><span>Indikator Manajemen</span><span>Skor</span><span>Bobot</span><span>Justifikasi Lembaga Rating</span><span>Indikasi di SR ${s.sr ? s.sr.year : ''}</span><span>Skor Proyeksi</span><span>Dampak ke Risk Score</span><span>Simulasi</span></div>${rows || '<div class="muted small pad">Semua indikator sudah 100.</div>'}</div></div>
    ${full ? `<p class="muted small">Sudah 100: ${full}.</p>` : ''}
    ${excerpts.length || web.length ? `<div class="excerpts"><div class="k">Praktik Eksisting (kutipan otomatis)</div>${[...excerpts.map((x) => `<blockquote><span class="src">${esc(x.ind)} · SR ${s.sr.year} hal. ${x.page}</span>${esc(x.text)}</blockquote>`), ...web.map((x) => `<blockquote><span class="src">${esc(x.ind)} · web</span>${esc(x.text)} <a href="${esc(x.url)}" target="_blank" rel="noopener">buka</a></blockquote>`)].join('')}</div>` : (s.sr && !sr ? '<p class="muted small">Teks SR belum dimuat untuk kutipan. Upload ulang SR bila kutipan tidak muncul.</p>' : '')}
    ${top.length ? `<div class="recs"><div class="k">Rekomendasi</div><ul>${top.map((i) => `<li><b>${esc(i.name)}</b>: ${esc(recommendationFor(i))}</li>`).join('')}</ul></div>` : ''}
  </div>`;
}

function webExcerpts(terms) {
  if (!ui.web || !ui.web.pages) return [];
  const lower = terms.map((t) => t.toLowerCase());
  for (const pg of ui.web.pages) {
    const hit = (pg.text || '').split(/(?<=[.!?])\s+/).find((sent) => lower.some((t) => sent.toLowerCase().includes(t)) && sent.length > 60);
    if (hit) return [{ url: pg.url, text: hit.slice(0, 240) }];
  }
  return [];
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fmtMonth = (d) => (d ? `${BULAN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '–');
const fmtDate = (d) => (d ? `${+d.slice(8, 10)} ${BULAN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '–');
const KI_TOPIC = [[/Health/i, /safety|fatalit/i], [/Carbon/i, /GHG|carbon|decarboni/i], [/Biodiversity/i, /biodiversity|oil spill/i], [/Community/i, /communit/i], [/Toxic/i, /toxic|waste|spill/i], [/Governance/i, /governance|board|state-owned|government/i], [/Behavio/i, /ethic|corrupt/i]];

function tabMsci() {
  const m = msciModel(P);
  if (!m.actions.length) return emptyState('Belum ada data MSCI', 'Upload laporan MSCI "ESG Ratings Report" perusahaan (PDF), atau isi huruf rating, IAS, dan WAKIS secara manual di halaman Dokumen.');
  const L = m.latest, U = m.latestUpdate, ind = m.ind;
  const shown = m.actions.filter((a) => a.ias != null).slice(-4);
  const checks = Object.fromEntries(m.checks.map((c) => [c.date, c]));
  const labels = {}, targets = {};
  const points = shown.map((a, i) => {
    labels[i] = fmtMonth(a.date);
    const t = P.targets.msci[a.date.slice(0, 4)];
    if (t) targets[i] = minScoreOf(t);
    const bad = checks[a.date] && checks[a.date].status === 'tidak-sesuai';
    return { x: i, value: a.ias, label: `${fmtNum(a.ias, 2)} · ${a.letter || letterFromIas(a.ias)}${bad ? '*' : ''}`, flag: bad, sub: a.dataFY ? `data FY${a.dataFY}` : 'rating action' };
  });
  const hasInd = ind && ind.ias != null && U && (!L || U.date > L.date);
  let projection = null;
  if (hasInd) {
    const x = shown.length;
    labels[x] = ind.simChanged ? 'Simulasi' : `Indikasi ${fmtMonth(U.date)}`;
    const t = P.targets.msci[U.date.slice(0, 4)];
    if (t) targets[x] = minScoreOf(t);
    projection = { x, mid: ind.ias, lo: ind.lo, hi: ind.hi, label: `${fmtNum(ind.ias, 2)} · ${ind.letter}`, range: `WAKIS ${fmtNum(ind.wakis, 2)}`, sub: ind.simChanged ? 'dari kolom simulasi' : 'dari WAKIS terbaru' };
  }
  const evs = P.events.filter((e) => e.provider === 'MSCI').map((e) => {
    if (projection && +U.date.slice(0, 4) === +e.year) return { x: projection.x, text: e.text };
    let i = -1;
    shown.forEach((a, k) => { if (+a.date.slice(0, 4) === +e.year) i = k; });
    return { x: i >= 0 ? i : null, text: e.text };
  }).filter((e) => e.x != null);
  const chart = trendChart({ kind: 'msci', color: '#1F3A68', aria: 'Tren MSCI ESG rating per rating action', points, projection, targets, events: evs, labels });
  const prevL = m.prev;
  const ref = hasInd ? ind.ias : L.ias;
  const refLetter = hasInd ? ind.letter : L.letter;
  const tYear = (hasInd ? U.date : L.date).slice(0, 4);
  const tS = targetStatusMsci(P, tYear, ref, refLetter);
  const safe = ref != null ? ref - minScoreOf(refLetter || letterFromIas(ref)) : null;
  const nextUp = ref != null ? THRESHOLDS.find((t) => t > ref) : null;
  const cards = `
    <div class="stat"><div class="k">Rating Terakhir · ${fmtDate(L.date)}</div><div class="v serif">${esc(L.letter || '–')}</div><div class="d">${prevL ? (letterIndex(L.letter) > letterIndex(prevL.letter) ? `▲ naik dari ${esc(prevL.letter)}` : letterIndex(L.letter) < letterIndex(prevL.letter) ? `▼ turun dari ${esc(prevL.letter)}` : `tetap ${esc(prevL.letter)}`) : ''} · IAS ${fmtNum(L.ias, 2)}</div></div>
    <div class="stat proj-m"><div class="k">${hasInd ? (ind.simChanged ? 'Proyeksi Simulasi' : `Indikasi Terkini · ${fmtDate(U.date)}`) : 'Indikasi Terkini'}</div>${hasInd ? `<div class="v serif">${esc(ind.letter)}</div><div class="d">IAS indikatif ${fmtNum(ind.ias, 2)} (${fmtNum(ind.lo, 2)}–${fmtNum(ind.hi, 2)}) · ${ind.changes ? `berpotensi berubah dari ${esc(ind.current)}` : 'huruf tetap'}</div>` : '<div class="d">Belum ada update laporan setelah rating action terakhir.</div>'}</div>
    <div class="stat ${tS && !tS.ok ? 'warn' : ''}"><div class="k">Target ${tYear}</div>${tS ? `<div class="v serif sm">${tS.ok ? (hasInd ? 'Diproyeksi sesuai' : 'Sesuai target') : 'Belum sesuai'}</div><div class="d">Target ${esc(tS.target)} (IAS ≥ ${tS.min.toFixed(2)})</div>` : '<div class="d">Target belum ditetapkan di halaman Target KPI.</div>'}</div>
    <div class="stat ${safe != null && safe < 0.3 ? 'warn' : ''}"><div class="k">Margin Peringkat (Bawah / Atas)</div><div class="v serif sm">${safe != null ? safe.toFixed(2) : '–'} / ${nextUp ? '+' + (nextUp - ref).toFixed(2) : '–'}</div><div class="d">poin IAS ke huruf bawah / atas${hasInd ? ' (dari IAS indikatif)' : ''}</div></div>`;
  const srY = years(P.sr).pop();
  const fyNote = L.dataFY ? `<div class="note ${srY && L.dataFY < srY ? 'warn-note' : ''}"><b>${srY && L.dataFY < srY ? `Rating MSCI belum mencerminkan SR ${srY}.` : `Rating MSCI memakai data FY${L.dataFY}.`}</b> Rating action ${fmtDate(L.date)} memakai data kinerja FY${L.dataFY} (Sustainability Report ${L.dataFY}).${srY && L.dataFY < srY ? ` Rating action berikutnya diperkirakan memakai SR ${srY}; indikasi dari SR ${srY} ditampilkan di detail key issue dan Analisis Gap MSCI.` : ''}</div>` : '';
  const staleNote = hasInd && ind.stale ? `<div class="note warn-note"><b>WAKIS telah diperbarui, IAS belum.</b> IAS di laporan (${fmtNum(ind.iasReported, 2)}) masih nilai saat rating action ${fmtDate(ind.ratingDate)}, sedangkan WAKIS sudah diperbarui ke ${fmtNum(ind.wakisReported, 1)} per ${fmtDate(U.date)}${ind.wakisCalc != null ? ` (dihitung dari key issue: ${ind.wakisCalc.toFixed(2)})` : ''}. Dengan batas industri ${ind.min}–${ind.max}, IAS indikatif ${ind.ias.toFixed(2)} → <b>${esc(ind.letter)}</b>${ind.changes ? ` (${letterIndex(ind.letter) > letterIndex(ind.current) ? 'naik' : 'turun'} dari ${esc(ind.current)} bila rating action dilakukan dengan data ini)` : ''}. Sesuai catatan MSCI di laporan: WAKIS dinamis mengikuti tanggal update, IAS statis mengikuti tanggal rating.</div>` : '';
  const chkRows = m.checks.filter((c) => c.ias != null).map((c) => `<div class="trow chk ${c.status === 'tidak-sesuai' ? 'hl' : ''}"><span class="b">${fmtDate(c.date)}</span><span>${esc(c.letter || '–')}</span><span>${fmtNum(c.ias, 2)}</span><span>${esc(c.expected || '–')}</span><span>${c.iasCalc != null ? c.iasCalc.toFixed(2) : '–'}</span><span class="${c.status === 'sesuai' ? 'good' : c.status === 'tidak-sesuai' ? 'bad' : 'muted'}">${c.status === 'tidak-sesuai' ? '<b>Rating belum mutakhir terhadap IAS.</b> ' : ''}${esc(c.note)}${c.extra ? `<br>${esc(c.extra)}` : ''}</span></div>`).join('')
    + (hasInd && !ind.simChanged ? `<div class="trow chk ${ind.stale && ind.changes ? 'hl' : ''}"><span class="b">Update ${fmtDate(U.date)}</span><span>${esc(ind.current)}</span><span>${fmtNum(ind.iasReported, 2)}</span><span>${esc(ind.rawLetter)}</span><span>${ind.ias.toFixed(2)}</span><span class="${ind.stale && ind.changes ? 'bad' : ind.stale ? '' : 'good'}">${ind.stale ? (ind.changes ? `<b>Rating belum mutakhir terhadap IAS.</b> IAS di laporan masih ${fmtNum(ind.iasReported, 2)} (statis sejak ${fmtDate(ind.ratingDate)}), sedangkan WAKIS terbaru menghasilkan IAS ${ind.ias.toFixed(2)} = ${esc(ind.letter)}. Huruf ${esc(ind.current)} di laporan belum mencerminkan skor terbaru.` : `IAS belum diperbarui sejak ${fmtDate(ind.ratingDate)}, tetapi hitungan dari WAKIS terbaru masih memberi huruf ${esc(ind.letter)}.`) : 'Sesuai.'}</span></div>` : '');
  const base = U || L;
  const kis = (base.keyIssues || []).filter((k) => !k.info);
  const acts = m.actions.filter((a) => (a.keyIssues || []).length).slice(-3);
  const grid = `grid-template-columns:2fr .6fr ${acts.map(() => '.6fr').join(' ')} ${U ? '.7fr' : ''} 1.1fr ${U ? '1fr' : ''} .8fr`;
  const kiRows = kis.map((k) => {
    const at = (a) => ((a.keyIssues || []).find((x) => x.name === k.name) || {}).score;
    const cur = at(L), pv = prevL ? at(prevL) : null;
    const d = cur != null && pv != null ? cur - pv : null;
    const since = U && cur != null ? k.score - cur : null;
    const open = ui.openMsci === k.name;
    const sub = k.weight == null;
    return `<div class="trow-wrap"><div class="trow ki" style="${grid}">
      <button class="linkbtn ${sub ? 'subki' : 'b'}" data-act="open-msci" data-v="${esc(k.name)}" aria-expanded="${open}">${esc(k.name)}</button><span class="m">${k.weight != null ? fmtNum(k.weight, 0) + '%' : 'bagian Governance'}</span>
      ${acts.map((a) => `<span>${fmtNum(at(a))}</span>`).join('')}${U ? `<span class="b">${fmtNum(k.score)}</span>` : ''}
      <span>${d == null ? '–' : d > 0 ? `<span class="lbl up">▲ Membaik ${signed(d)}</span>` : d < 0 ? `<span class="lbl down">▼ Menurun ${signed(d)}</span>` : '<span class="lbl na">Tetap</span>'}</span>
      ${U ? `<span>${since == null || Math.abs(since) < 0.05 ? '<span class="lbl na">–</span>' : since > 0 ? `<span class="lbl up">▲ ${signed(since)}</span>` : `<span class="lbl down">▼ ${signed(since)}</span>`}</span>` : ''}
      ${sub ? '<span class="muted small">–</span>' : `<label class="sim"><span class="sr-only">Simulasi skor ${esc(k.name)}</span><input type="number" min="0" max="10" step="0.1" placeholder="${k.score}" value="${P.overrides.msci[k.name] ?? ''}" data-bind="ov-msci" data-key="${esc(k.name)}"></label>`}
    </div>${open ? msciDetail(k, L, base) : ''}</div>`;
  }).join('');
  const hist = (P.msciHistory || []).filter((h) => h.kind === 'action');
  const summary = (L.summary || []).length ? `<section class="card"><h2>Ringkasan Rating Action ${fmtDate(L.date)}</h2><div class="summary">${L.summary.map((s) => `<p>${esc(s)}</p>`).join('')}</div><p class="muted small">Ringkasan dari laporan MSCI (bahasa asli).</p></section>` : '';
  return fyNote + `<div class="banners">${pill('info', `Sumber: ${esc(L.source || 'laporan MSCI')}`)}${U ? `<span class="muted small">Rating action terakhir ${fmtDate(L.date)} · update laporan ${fmtDate(U.date)}${U.modelVersion ? ` · model ${esc(U.modelVersion)}` : ''}</span>` : ''}</div>${staleNote}
    <div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren MSCI ESG Rating</h2><div class="muted small">Industry-Adjusted Score per rating action. Pita warna = batas tiap huruf.</div></div>${legend('#1F3A68')}</div>${chart}${points.some((p) => p.flag) ? '<div class="small bad">* Huruf di laporan tidak sesuai hitungan IAS. Lihat rekonsiliasi di bawah.</div>' : ''}</section><aside class="stats">${cards}</aside></div>
    <section class="card"><div class="card-head"><h2>Rekonsiliasi Rating terhadap Skor IAS</h2>${m.checks.some((c) => c.status === 'tidak-sesuai') || (hasInd && ind.stale && ind.changes) ? pill('warn', 'Terdapat rating belum mutakhir') : pill('ok', 'Seluruhnya sesuai')}</div>
      <div class="scroll"><div class="tbl" style="min-width:960px"><div class="thead chk"><span>Tanggal</span><span>Rating di Laporan</span><span>IAS di Laporan</span><span>Rating sesuai IAS</span><span>IAS dari WAKIS</span><span>Status</span></div>${chkRows}</div></div>
      <div class="note">Dasar: tabel IAS ke huruf (Exhibit 2), buffer ±0.1 (bagian 3.6.3), dan rumus IAS = 10 × (WAKIS − minimum industri) / (maksimum − minimum) (Appendix 5) di MSCI ESG Ratings Methodology Maret 2026. Batas minimum dan maksimum industri diambil dari tabel ESG Rating drill down di laporan.</div></section>
    <section class="card"><div class="card-head"><h2>Key Issue MSCI</h2><div class="muted small">Label "vs aksi sebelumnya" membandingkan rating action ${fmtDate(L.date)} dengan ${prevL ? fmtDate(prevL.date) : 'sebelumnya'}. Isi kolom simulasi untuk proyeksi.</div></div>
      ${kis.length ? `<div class="scroll"><div class="tbl" style="min-width:1000px"><div class="thead ki" style="${grid}"><span>Key Issue</span><span>Bobot</span>${acts.map((a) => `<span>${fmtMonth(a.date)}</span>`).join('')}${U ? `<span>Update ${fmtMonth(U.date)}</span>` : ''}<span>vs Rating Action Sebelumnya</span>${U ? '<span>Perubahan sejak Rating Action</span>' : ''}<span>Simulasi</span></div>${kiRows}</div></div>` : '<p class="muted">Key issue belum ada. Tambahkan di halaman Dokumen (bagian data MSCI).</p>'}
    </section>${summary}
    ${hist.length ? `<section class="card"><details><summary>Riwayat rating action sejak ${esc(hist[0].date.slice(0, 4))} (${hist.length})</summary><div class="tbl"><div class="thead hist"><span>Tanggal</span><span>Huruf</span><span>WAKIS</span><span>Keterangan</span></div>${hist.map((h) => `<div class="trow hist"><span>${fmtDate(h.date)}</span><span class="b">${esc(h.letter || '–')}</span><span>${fmtNum(h.wakis)}</span><span class="m">${esc(h.text)}</span></div>`).join('')}</div></details></section>` : ''}`;
}

function msciDetail(k, L, base) {
  const m2 = msciModel(P);
  const srYear = years(P.sr).pop();
  const sr = srYear ? ui.srTexts[srYear] : null;
  const ex = sr ? searchExcerpts(sr, k.name.replace(/Pillar/, '').split(/[\s&]+/).filter((w) => w.length > 3), 2) : [];
  const topic = KI_TOPIC.find(([re]) => re.test(k.name));
  const paras = topic ? (L.summary || []).filter((s) => topic[1].test(s)) : [];
  const min = base.min ?? L.min, max = base.max ?? L.max;
  const per = iasPerPoint(k.weight, min, max);
  return `<div class="detail"><p>${esc(MSCI_KI[k.name] || 'Penjelasan belum ada di kamus. Tambahkan di js/data/dictionary.js.')}${per != null ? ` <span class="muted">Setiap kenaikan 1 poin skor menambah IAS sekitar ${per.toFixed(2)}.</span>` : ''}${k.industryAvg != null ? ` <span class="muted">Rata-rata industri ${k.industryAvg}.</span>` : ''}</p>
    ${(k.notes || []).length ? `<div class="recs"><div class="k">Catatan MSCI</div><ul>${k.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
    ${(m2.srSignals[k.name] || []).length ? `<div class="recs"><div class="k">Indikasi dari SR ${m2.srNew} (belum tercermin di rating)</div><ul>${m2.srSignals[k.name].map((x) => `<li class="${x.dir === 'up' ? 'good' : x.dir === 'down' ? 'bad' : ''}">${esc(x.text)}</li>`).join('')}</ul></div>` : ''}
    ${paras.length ? `<div class="excerpts"><div class="k">Justifikasi MSCI pada rating action ${fmtDate(L.date)}</div>${paras.map((p) => `<blockquote><span class="src">Laporan MSCI</span>${esc(p)}</blockquote>`).join('')}</div>` : ''}
    ${ex.length ? `<div class="excerpts"><div class="k">Praktik Eksisting (kutipan otomatis)</div>${ex.map((x) => `<blockquote><span class="src">SR ${srYear} hal. ${x.page}</span>${esc(x.text)}</blockquote>`).join('')}</div>` : ''}
    <div class="recs"><div class="k">Rekomendasi</div><p>${esc(msciRec(k.name))}</p></div></div>`;
}

function tabGap() {
  const all = gapList(P);
  const acc = accuracy(P);
  if (!all.length && !acc.length) return emptyState('Belum ada data untuk dianalisis', 'Unggah laporan rating dan Sustainability Report terlebih dahulu.');
  const sub = ui.gapTab || 'sus';
  const seg = `<div class="seg" role="tablist" aria-label="Lembaga rating">${[['sus', 'Sustainalytics'], ['msci', 'MSCI']].map(([k, l]) => `<button role="tab" aria-selected="${sub === k}" class="${sub === k ? 'on' : ''}" data-act="gap-tab" data-v="${k}">${l} <span class="cnt">${all.filter((g) => g.provider === (k === 'sus' ? 'Sustainalytics' : 'MSCI')).length}</span></button>`).join('')}</div>`;
  const accRows = (prov) => acc.filter((a) => a.provider === prov);
  const accCard = (prov) => accRows(prov).length ? `<section class="card"><h2>Akurasi Proyeksi ${prov}</h2><div class="tbl"><div class="thead acc"><span>Lembaga</span><span>Periode</span><span>Proyeksi / Indikasi</span><span>Aktual</span><span>Selisih</span><span>Dalam Rentang</span></div>${accRows(prov).map((a) => `<div class="trow acc"><span>${a.provider}</span><span>${esc(a.year)}</span><span>${esc(a.projected)}</span><span>${esc(a.actual)}</span><span>${signed(a.diff, 2)}</span><span>${a.inRange ? pill('ok', 'Ya') : pill('warn', 'Tidak')}</span></div>`).join('')}</div></section>` : '';
  return seg + (sub === 'msci' ? gapMsci(all.filter((g) => g.provider === 'MSCI')) + accCard('MSCI') : gapSus(all.filter((g) => g.provider === 'Sustainalytics')) + accCard('Sustainalytics'))
    + '<div class="note">Mode offline: kutipan SR dicari dengan kata kunci, dan rekomendasi diambil dari pustaka rekomendasi (js/data/dictionary.js).</div>';
}

const PRIO_CLS = { Tinggi: 'warn', 'Quick win': 'ok', Sedang: 'neutral', Rendah: 'neutral' };

function gapSus(list) {
  if (!list.length) return emptyState('Belum ada data Sustainalytics', 'Unggah laporan Sustainalytics ESG Risk Rating untuk melihat analisis gap.');
  const s = susModel(P);
  const count = (p) => list.filter((g) => g.priority === p).length;
  const rows = list.map((g) => `<div class="trow gap"><span>${pill(PRIO_CLS[g.priority], g.priority)}</span><span class="b">${esc(g.name)}<br><span class="muted small">${esc(g.meis.join(', '))}</span></span><span>${esc(g.raw.join(', '))}</span><span class="m">${esc(g.reason || '–')}</span><span class="${g.signal ? (g.signal.dir === 'up' ? 'good' : g.signal.dir === 'down' ? 'bad' : 'm') : 'muted'}">${g.signal ? esc(g.signal.text) : '–'}</span><span class="b">${g.potential != null ? signed(g.potential, 2) : '–'}</span><span>${esc(g.rec)}</span></div>`).join('');
  return `<section class="card"><div class="card-head"><div><h2>Analisis Gap Sustainalytics</h2><div class="muted small">Edisi ${s.latest ? s.latest.editionYear : '–'} · ${count('Tinggi')} prioritas tinggi, ${count('Quick win')} quick win, ${count('Sedang')} sedang. Potensi = perubahan risk score bila skor indikator menjadi 100 (negatif = risiko turun).</div></div></div>
    <div class="scroll"><div class="tbl" style="min-width:1100px"><div class="thead gap"><span>Prioritas</span><span>Indikator</span><span>Skor</span><span>Justifikasi Sustainalytics</span><span>Indikasi dari SR</span><span>Potensi</span><span>Rekomendasi</span></div>${rows}</div></div>
    <div class="note">Tinggi = indikasi memburuk dari SR terbaru. Quick win = data di SR sudah mendukung skor lebih tinggi. Sedang = potensi penurunan risk score ≥ 0,4 poin.</div></section>`;
}

function gapMsci(list) {
  if (!list.length) return emptyState('Belum ada data MSCI', 'Unggah laporan MSCI ESG Ratings Report untuk melihat analisis gap.');
  const m = msciModel(P);
  const ind = m.ind;
  const rows = list.map((g) => `<div class="trow gapm"><span>${pill(PRIO_CLS[g.priority], g.priority)}</span><span class="b">${esc(g.name)}</span><span class="m">${g.weight != null ? fmtNum(g.weight, 0) + '%' : 'bagian Governance'}</span><span class="b">${fmtNum(g.score)}</span>
    <span>${g.delta == null || Math.abs(g.delta) < 0.05 ? '<span class="lbl na">–</span>' : g.delta > 0 ? `<span class="lbl up">▲ ${signed(g.delta)}</span>` : `<span class="lbl down">▼ ${signed(g.delta)}</span>`}</span>
    <span>${g.industryAvg != null ? `${fmtNum(g.industryAvg)} <span class="${g.gapAvg < 0 ? 'bad' : 'good'} small">(${signed(g.gapAvg)})</span>` : '–'}</span>
    <span class="m">${g.perPoint != null ? `+${g.perPoint.toFixed(2)} per +1 poin${g.gainToAvg ? `<br><b class="good">+${g.gainToAvg.toFixed(2)}</b> bila setara rata-rata industri` : ''}` : 'Melalui Governance Pillar'}</span>
    <span class="m">${[...g.notes.map((n) => `• ${esc(n)}`), ...g.justification.map((t) => esc(t))].join('<br>') || '–'}${g.srSignals.length ? `<div class="srsig"><b>Indikasi SR ${g.srYear}:</b> ${g.srSignals.map((x) => `<span class="${x.dir === 'up' ? 'good' : x.dir === 'down' ? 'bad' : ''}">${esc(x.text)}</span>`).join(' ')}</div>` : ''}</span><span>${esc(g.rec)}</span></div>`).join('');
  return `<section class="card"><div class="card-head"><div><h2>Analisis Gap MSCI</h2><div class="muted small">Rating action ${fmtDate(m.latest.date)} (${esc(m.latest.letter || '–')})${m.latestUpdate ? ` · data key issue per ${fmtDate(m.latestUpdate.date)}` : ''}${ind && ind.ias != null ? ` · IAS indikatif ${ind.ias.toFixed(2)} (${esc(ind.letter)})` : ''}. Dampak ke IAS dihitung dari bobot key issue dan batas industri.</div></div></div>
    <div class="scroll"><div class="tbl" style="min-width:1120px"><div class="thead gapm"><span>Prioritas</span><span>Key Issue</span><span>Bobot</span><span>Skor Terkini</span><span>Sejak Rating Action</span><span>Rata-rata Industri</span><span>Dampak ke IAS</span><span>Justifikasi & Catatan MSCI</span><span>Rekomendasi</span></div>${rows}</div></div>
    <div class="note">Tinggi = skor turun ≥ 0,3 sejak rating action, atau tertinggal ≥ 1 poin dari rata-rata industri pada key issue berbobot besar. Sedang = di bawah rata-rata industri. Rendah = setara atau di atas rata-rata; fokus mempertahankan.</div></section>`;
}

// ---------------------------------------------------------------- dokumen
/** Lengkapi info dokumen lama (sebelum versi ini) dari data yang tersimpan. */
function docInfo(d) {
  const provider = d.provider || ({ sustainalytics: 'sustainalytics', msci: 'msci', sr: 'sr', methodology: 'methodology' }[d.type] || 'unknown');
  let updateDate = d.updateDate || null, ratingDate = d.ratingDate || null;
  if (provider === 'sustainalytics' && !updateDate && P.sus[d.year]) { updateDate = P.sus[d.year].lastUpdate; ratingDate = P.sus[d.year].fullUpdate; }
  if (provider === 'msci' && !updateDate) {
    updateDate = (/update (\d{4}-\d{2}-\d{2})/.exec(d.label || '') || [])[1] || null;
    const u = byDate(P.msciUpdates).find((x) => (x.source || '').includes(d.name));
    if (u) { updateDate = updateDate || u.date; ratingDate = u.ratingDate; }
  }
  return Object.assign({}, d, { provider, updateDate, ratingDate });
}

function latestReports() {
  const docs = Object.values(P.docs).map(docInfo);
  const pick = (prov) => docs.filter((d) => d.provider === prov && d.updateDate).sort((a, b) => b.updateDate.localeCompare(a.updateDate))[0] || null;
  const s = susModel(P), m = msciModel(P);
  return {
    sus: s.latest ? { update: s.latest.lastUpdate, full: s.latest.fullUpdate, edition: s.latest.editionYear, fy: s.latest.dataFY, doc: pick('sustainalytics') } : null,
    msci: m.latest ? { update: m.latestUpdate ? m.latestUpdate.date : null, action: m.latest.date, letter: m.latest.letter, fy: m.latest.dataFY, doc: pick('msci') } : null,
    sr: years(P.sr).pop() || null
  };
}

function latestStrip() {
  const L = latestReports();
  if (!L.sus && !L.msci && !L.sr) return '';
  const item = (title, main, sub) => `<div class="lr"><div class="k">${title}</div><div class="b">${main}</div><div class="muted small">${sub}</div></div>`;
  return `<section class="latest" aria-label="Laporan terakhir">
    ${L.sus ? item('Sustainalytics · Pembaruan Terakhir', fmtDate(L.sus.update), `Full update ${L.sus.edition} (${fmtDate(L.sus.full)}) · data FY${L.sus.fy}${L.sus.edition < new Date().getFullYear() ? ` · full update ${new Date().getFullYear()} belum terbit` : ''}`) : item('Sustainalytics', 'Belum ada', 'Upload laporan di halaman Dokumen')}
    ${L.msci ? item('MSCI · Pembaruan Terakhir', L.msci.update ? fmtDate(L.msci.update) : '–', `Rating action ${fmtDate(L.msci.action)} (${esc(L.msci.letter || '–')})${L.msci.fy ? ` · data FY${L.msci.fy}` : ''}`) : item('MSCI', 'Belum ada', 'Upload laporan di halaman Dokumen')}
    ${item('Sustainability Report Terbaru', L.sr ? `SR ${L.sr}` : 'Belum ada', L.sr ? `Data FY${L.sr}` : 'Upload SR di halaman Dokumen')}
  </section>`;
}

function docStatus(d, latest) {
  if (d.provider === 'unknown') return ['warn', 'Tidak relevan'];
  if (d.provider === 'methodology') return ['neutral', 'Referensi'];
  if (d.provider === 'sr') return years(P.sr).pop() === d.year ? ['ok', 'Terbaru'] : ['neutral', 'Pembanding'];
  const top = d.provider === 'sustainalytics' ? latest.sus && latest.sus.doc : latest.msci && latest.msci.doc;
  return top && top.name === d.name ? ['ok', 'Terbaru'] : ['neutral', 'Arsip · data historis'];
}

/** Hapus satu dokumen beserta data yang berasal darinya. */
function deleteDoc(hash) {
  const d = docInfo(P.docs[hash] || {});
  if (!d.name) return;
  const from = (src) => typeof src === 'string' && src.includes(d.name);
  const removed = [];
  if (d.provider === 'sustainalytics') {
    for (const y of years(P.sus)) if (from(P.sus[y].source)) {
      delete P.sus[y]; removed.push(`Sustainalytics ${y}`);
      for (const x of years(P.sus)) if (P.sus[x].summaryOnly && P.sus[x].source === `Angka ringkas di laporan ${y}`) { delete P.sus[x]; removed.push(`angka ringkas ${x}`); }
    }
  } else if (d.provider === 'msci') {
    for (const st of ['msci', 'msciUpdates']) for (const k of Object.keys(P[st])) if (from(P[st][k].source)) { delete P[st][k]; removed.push(`${st === 'msci' ? 'rating action' : 'update'} ${k}`); }
    const others = Object.entries(P.docs).some(([h, x]) => h !== hash && docInfo(x).provider === 'msci');
    P.msciHistory = P.msciHistory.filter((h) => (h.src ? h.src !== d.name : others));
  } else if (d.provider === 'sr') {
    for (const y of years(P.sr)) if (P.sr[y].name === d.name) { delete P.sr[y]; delete ui.srTexts[y]; removed.push(`SR ${y}`); }
  } else if (d.provider === 'methodology') {
    for (const k of Object.keys(P.methodology)) if (P.methodology[k].name === d.name) { delete P.methodology[k]; removed.push(`metodologi ${k}`); }
  }
  const provName = { sustainalytics: 'Sustainalytics', msci: 'MSCI' }[d.provider];
  const stillHas = Object.entries(P.docs).some(([h, x]) => h !== hash && docInfo(x).provider === d.provider);
  P.events = P.events.filter((e) => !(e.docHash === hash || (!e.docHash && provName && e.provider === provName && /^Laporan /.test(e.source || '') && !stillHas)));
  delete P.docs[hash];
  return removed;
}

function viewDocuments() {
  const docs = Object.entries(P.docs).sort((a, b) => (b[1].addedAt || '').localeCompare(a[1].addedAt || ''));
  const batch = ui.batch.map((b) => `<div class="drow"><span class="fname">${esc(b.name)}</span><span>${esc(b.label || '…')}</span><span>${esc(b.yearText || '')}</span><span class="${b.state === 'error' || b.state === 'dup' ? 'bad' : b.state === 'ok' ? 'good' : 'muted'}">${esc(b.status)}</span></div>${b.notes && b.notes.length ? `<div class="dnotes">${b.notes.map(esc).join('<br>')}</div>` : ''}`).join('');
  return `<div class="page-head"><h1>Dokumen Sumber & Pembaruan Data</h1><span class="muted small">Dokumen diproses di browser dan tidak dikirim ke mana pun.</span></div>
    ${latestStrip()}
    <div class="row">
      <section class="grow">
        <label class="drop" id="drop" tabindex="0">${icon('upload')}<b>Unggah Dokumen PDF</b><span class="muted small">Laporan Sustainalytics, laporan MSCI, Sustainability Report, dan dokumen metodologi. Jenis dan tahun dideteksi otomatis.</span><span class="link b">Pilih File</span><input type="file" id="file" accept="application/pdf" multiple hidden></label>
        ${ui.batch.length ? `<div class="card tight"><div class="drow head"><span>File</span><span>Jenis Dokumen</span><span>Tahun</span><span>Status</span></div>${batch}</div>` : ''}
      </section>
      <section class="card side">${coverage()}</section>
    </div>
    ${websiteCard()}
    ${extractionCheck()}
    ${docsTable()}`;
}

function docsTable() {
  const latest = latestReports();
  const docs = Object.entries(P.docs).map(([h, d]) => [h, docInfo(d)]).sort((a, b) => (b[1].updateDate || b[1].addedAt || '').localeCompare(a[1].updateDate || a[1].addedAt || ''));
  const irrelevant = docs.filter(([, d]) => d.provider === 'unknown').length;
  return `<section class="card"><div class="card-head"><div><h2>Daftar Dokumen</h2><div class="muted small">Tanggal update dibaca dari isi laporan. Menghapus dokumen juga menghapus data yang berasal darinya.</div></div>${irrelevant ? `<button class="btn sm danger" data-act="del-irrelevant">Hapus ${irrelevant} Dokumen Tidak Relevan</button>` : ''}</div>
    ${docs.length ? `<div class="scroll"><div class="tbl" style="min-width:900px"><div class="thead docs"><span>File</span><span>Jenis</span><span>Pembaruan Laporan</span><span>Tanggal Rating</span><span>Status</span><span></span></div>${docs.map(([h, d]) => { const st = docStatus(d, latest); return `<div class="trow docs"><span class="fname">${esc(d.name)}</span><span>${esc(d.label || d.type)}</span><span class="b">${d.updateDate ? fmtDate(d.updateDate) : d.provider === 'sr' ? `FY${d.year}` : '–'}</span><span class="m">${d.ratingDate ? fmtDate(d.ratingDate) : '–'}</span><span>${pill(st[0], st[1])}</span><button class="btn sm ghost" data-act="del-doc" data-v="${h}">Hapus</button></div>`; }).join('')}</div></div>` : '<p class="muted">Belum ada dokumen.</p>'}</section>`;
}

function coverage() {
  const msciYears = byDate(P.msci).map((a) => +a.date.slice(0, 4));
  const ys = [...years(P.sr), ...years(P.sus), ...msciYears];
  const s = susModel(P);
  if (s.latest) ys.push(s.targetYear);
  const span = ys.length ? Math.min(6, Math.max(...ys) - Math.min(...ys) + 1) : 0;
  const all = ys.length ? Array.from({ length: span }, (_, i) => Math.max(...ys) - span + 1 + i) : [];
  const cell = (kind, txt) => `<span class="cov ${kind}">${txt}</span>`;
  const row = (label, fn) => `<span class="cov-l">${label}</span>${all.map(fn).join('')}`;
  return `<h2>Kelengkapan Data</h2><p class="muted small">Tahun data dibaca dari tiap laporan. Kolom bertambah sendiri saat ada dokumen tahun baru.</p>
    ${all.length ? `<div class="covgrid" style="grid-template-columns:1.6fr repeat(${all.length},minmax(0,1fr))"><span></span>${all.map((y) => `<span class="muted small c">${y}</span>`).join('')}
    ${row('Sustainability Report', (y) => (P.sr[y] ? cell('yes', 'Ada') : cell('no', '–')))}
    ${row('Sustainalytics', (y) => (P.sus[y] ? (P.sus[y].summaryOnly ? `<span class="cov yes" title="Hanya angka ringkas dari bagian momentum laporan tahun berikutnya">Ada*</span>` : cell('yes', 'Ada')) : s.latest && y === s.targetYear && s.hasProjection ? `<span class="cov proj-s" title="Proyeksi full update berikutnya dari SR terbaru">Proy.</span>` : cell('no', '–')))}
    ${row('MSCI', (y) => { const n = byDate(P.msci).filter((a) => a.date.startsWith(String(y))); return n.length ? `<span class="cov yes" title="${esc(n.map((a) => `${fmtDate(a.date)}: ${a.letter || '?'}`).join(' · '))}">${esc(n[n.length - 1].letter || '?')}${n.length > 1 ? `<sup>${n.length}×</sup>` : ''}</span>` : byDate(P.msciUpdates).some((u) => u.date.startsWith(String(y))) ? cell('proj-m', 'Indikasi') : cell('no', '–'); })}</div>` : '<p class="muted">Belum ada data.</p>'}
    <p class="muted small">Metodologi: ${P.methodology.sustainalytics ? `Sustainalytics v${esc(P.methodology.sustainalytics.version)}` : 'Sustainalytics belum diunggah'} · ${P.methodology.msci ? `MSCI ${esc(P.methodology.msci.version)}` : 'MSCI belum diunggah'}</p>
    <p class="muted small">* Angka ringkas dari laporan tahun berikutnya. Untuk MSCI ditampilkan rating terakhir di tahun tersebut; angka kecil menunjukkan jumlah rating action. Arahkan kursor untuk detail.</p>`;
}

function websiteCard() {
  const w = ui.web;
  return `<section class="card"><h2>Situs Web Perusahaan</h2><p class="muted small">Cukup ketik alamatnya. Isi website diambil oleh GitHub Actions (browser tidak bisa membaca website lain secara langsung), lalu dipakai untuk mencari kutipan existing practice.</p>
    <div class="form-row"><label class="fld grow"><span>Alamat Situs Web</span><input value="${esc(P.settings.website)}" data-bind="website"></label></div>
    <p class="small">${w && w.pages ? `<span class="good">${w.pages.length} halaman terbaca</span> · diambil ${esc(w.fetchedAt ? new Date(w.fetchedAt).toLocaleString('id-ID') : '-')} dari ${esc(w.base || '')}` : '<span class="muted">Belum ada data website. Jalankan workflow “Ambil isi website” di tab Actions repo GitHub. Alamatnya diatur di file config/website.json:</span>'}</p>
    ${w && w.pages ? '' : `<pre class="code">${esc(JSON.stringify({ base: P.settings.website, paths: ['/', '/id/keberlanjutan', '/id/tata-kelola'], maxPages: 25 }, null, 2))}</pre>`}</section>`;
}

function extractionCheck() {
  const susRows = years(P.sus).map((y) => {
    const e = P.sus[y];
    return `<div class="trow ex"><span class="b">${y}${e.summaryOnly ? ' <span class="muted small">(ringkas)</span>' : ''}</span>
      ${inp(`sus.${y}.score`, e.score, 'Risk score')}${inp(`sus.${y}.exposure.score`, e.exposure && e.exposure.score, 'Exposure')}${inp(`sus.${y}.management.score`, e.management && e.management.score, 'Management')}${inp(`sus.${y}.dataFY`, e.dataFY, 'Tahun data FY', 1)}
      <span class="muted small">${esc(e.source || 'Laporan PDF')}</span><button class="btn sm ghost" data-act="del-sus" data-v="${y}">Hapus</button></div>`;
  }).join('');
  const meiRows = (() => {
    const s = susModel(P);
    if (!s.latest) return '';
    const y = s.latest.editionYear;
    return `<details><summary>Angka MEI edisi ${y} (${s.latest.meis.length} MEI, ${s.latest.meis.reduce((a, m) => a + m.indicators.length, 0)} indikator)</summary><div class="scroll"><div class="tbl" style="min-width:820px"><div class="thead mex"><span>MEI</span><span>Exposure</span><span>MRF %</span><span>Management</span><span>Unmanaged</span><span>Kontribusi %</span></div>
      ${s.latest.meis.map((m, i) => `<div class="trow mex"><span>${esc(m.name)}</span>${inp(`sus.${y}.meis.${i}.exposure`, m.exposure)}${inp(`sus.${y}.meis.${i}.mrfPct`, m.mrf != null ? +(m.mrf * 100).toFixed(1) : '')}${inp(`sus.${y}.meis.${i}.management`, m.management)}${inp(`sus.${y}.meis.${i}.unmanaged`, m.unmanaged)}${inp(`sus.${y}.meis.${i}.contribution`, m.contribution)}</div>`).join('')}</div></div></details>`;
  })();
  const msciList = [...byDate(P.msci).map((e) => ({ e, store: 'msci' })), ...byDate(P.msciUpdates).map((e) => ({ e, store: 'msciUpdates' }))].sort((x, y) => x.e.date.localeCompare(y.e.date));
  const msciRows = msciList.map(({ e, store }) => {
    const key = `${store}.${e.date}`;
    const y = e.date;
    return `<div class="msci-ed"><div class="trow exm"><span class="b">${store === 'msci' ? 'Rating action' : 'Update laporan'}<br><span class="muted small">${esc(e.date)}</span></span>
      <label class="fld"><span class="sr-only">Huruf ${y}</span><select data-bind="field" data-path="${key}.letter" data-type="text"><option value="">–</option>${LETTERS.slice().reverse().map((l) => `<option ${e.letter === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${inp(`${key}.ias`, e.ias, 'IAS')}${inp(`${key}.wakis`, e.wakis, 'WAKIS')}${inp(`${key}.min`, e.min, 'Min. industri')}${inp(`${key}.max`, e.max, 'Maks. industri')}
      <span class="muted small">${esc(e.source || '')}</span><button class="btn sm ghost" data-act="del-msci" data-store="${store}" data-v="${esc(e.date)}">Hapus</button></div>
      <details ${ui.openKi === key ? 'open' : ''}><summary>Key issue (${(e.keyIssues || []).length})</summary>
        ${(e.keyIssues || []).map((k, i) => `<div class="trow kix"><label class="fld"><span class="sr-only">Nama key issue</span><input value="${esc(k.name)}" data-bind="field" data-path="${key}.keyIssues.${i}.name" data-type="text"></label>${inp(`${key}.keyIssues.${i}.weight`, k.weight, 'Bobot %')}${inp(`${key}.keyIssues.${i}.score`, k.score, 'Skor')}<button class="btn sm ghost" data-act="del-ki" data-store="${store}" data-y="${esc(e.date)}" data-v="${i}">Hapus</button></div>`).join('')}
        <div class="form-row"><button class="btn sm" data-act="add-ki" data-store="${store}" data-v="${esc(e.date)}">Tambah Key Issue</button></div>
      </details></div>`;
  }).join('');
  const srRows = years(P.sr).map((y) => {
    const m = P.sr[y].metrics || {};
    const f = m.fatalities;
    return `<div class="trow srx"><span class="b">SR ${y}</span><span>${inp(`sr.${y}.metrics.iso14001.value`, m.iso14001 && m.iso14001.value, 'ISO 14001 %')}</span><span>${inp(`sr.${y}.metrics.iso45001.value`, m.iso45001 && m.iso45001.value, 'ISO 45001 %')}</span>
      <span class="small">${f ? `Fatalitas kontraktor: ${Object.entries(f.contractor).map(([k, v]) => `${k}: ${v}`).join(', ')}` : '<span class="muted">Fatalitas: tidak terbaca</span>'}</span>
      <span class="small">${m.noxIntensity ? `NOx ${Object.entries(m.noxIntensity.values).map(([k, v]) => `${k}: ${v}`).join(', ')}` : '<span class="muted">Intensitas NOx: –</span>'}</span>
      <button class="btn sm ghost" data-act="del-sr" data-v="${y}">Hapus</button></div>`;
  }).join('');
  return `<section class="card"><div class="card-head"><div><h2>Verifikasi Data Ekstraksi</h2><div class="muted small">Semua angka bisa diedit. Perubahan langsung dipakai di dashboard dan Excel.</div></div><div class="form-row"><button class="btn sm" data-act="add-sus">Input Manual Sustainalytics</button><button class="btn sm" data-act="add-msci">Input Manual MSCI</button></div></div>
    <h3>Sustainalytics</h3>${susRows ? `<div class="scroll"><div class="tbl" style="min-width:820px"><div class="thead ex"><span>Tahun Rating</span><span>Risk Score</span><span>Exposure</span><span>Management</span><span>Tahun Data</span><span>Sumber</span><span></span></div>${susRows}</div></div>${meiRows}` : '<p class="muted small">Belum ada.</p>'}
    <h3>MSCI</h3>${msciRows ? `<div class="scroll"><div class="tbl" style="min-width:960px"><div class="thead exm"><span>Jenis & Tanggal</span><span>Huruf</span><span>IAS</span><span>WAKIS</span><span>Min. Industri</span><span>Maks. Industri</span><span>Sumber</span><span></span></div>${msciRows}</div></div>` : '<p class="muted small">Belum ada. Laporan MSCI bisa diupload, atau isi manual.</p>'}
    <h3>Sustainability Report</h3>${srRows ? `<div class="scroll"><div class="tbl" style="min-width:900px">${srRows}</div></div>` : '<p class="muted small">Belum ada.</p>'}
  </section>`;
}

function inp(path, value, label, step) {
  return `<label class="fld"><span class="sr-only">${esc(label || path)}</span><input type="number" step="${step || 'any'}" value="${value ?? ''}" placeholder="${esc(label || '')}" data-bind="field" data-path="${esc(path)}"></label>`;
}

// ---------------------------------------------------------------- target
function viewTargets() {
  const ys = [...years(P.sus), ...byDate(P.msci).map((a) => +a.date.slice(0, 4)), ...years(P.targets.sus), ...years(P.targets.msci)];
  const now = new Date().getFullYear();
  const from = Math.max(ys.length ? Math.min(...ys) : now - 2, now - 3);
  const to = Math.max(now + 3, ...(ys.length ? ys : [now])) ;
  const rows = Array.from({ length: to - from + 1 }, (_, i) => from + i).map((y) => {
    const t = P.targets.msci[y] || '';
    const ts = P.targets.sus[y] ?? '';
    return `<div class="trow tgt"><span class="b">${y}</span>
      <label class="fld"><span class="sr-only">Target MSCI ${y}</span><select data-bind="target-msci" data-v="${y}"><option value="">–</option>${LETTERS.slice().reverse().map((l) => `<option ${t === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <span class="muted">${t ? `IAS ≥ ${minScoreOf(t).toFixed(2)}` : ''}</span>
      <label class="fld"><span class="sr-only">Target Sustainalytics ${y}</span><input type="number" step="0.1" min="0" value="${ts}" placeholder="Skor maks." data-bind="target-sus" data-v="${y}"></label>
      <span class="muted">${ts !== '' ? scoreCategory(+ts) : ''}</span></div>`;
  }).join('');
  const ev = P.events.slice().sort((a, b) => a.year - b.year).map((e) => `<div class="trow evt"><span>${e.year}</span><span>${esc(e.provider)}</span><span>${esc(e.text)}</span><span>${pill(e.source === 'Manual' ? 'neutral' : 'info', e.source)}</span><button class="btn sm ghost" data-act="del-event" data-v="${esc(e.id)}">Hapus</button></div>`).join('');
  return `<div class="page-head"><h1>Target KPI & Kejadian Material</h1><span class="muted small">Rentang tahun menyesuaikan data secara otomatis.</span></div>
    <section class="card"><h2>Target Tahunan</h2><p class="muted small">MSCI: tetapkan rating minimal; batas IAS terisi otomatis sesuai metodologi MSCI. Sustainalytics: tetapkan risk score maksimal; kategori risiko terisi otomatis.</p>
      <div class="scroll"><div class="tbl" style="min-width:640px"><div class="thead tgt"><span>Tahun</span><span>Target MSCI</span><span></span><span>Target Sustainalytics</span><span></span></div>${rows}</div></div></section>
    <section class="card"><h2>Kejadian Material</h2><p class="muted small">Ditampilkan sebagai penanda pada grafik tren. Risk event kategori Significant ke atas dari Sustainalytics dan kontroversi dari MSCI ditambahkan otomatis.</p>
      <div class="form-row"><label class="fld"><span>Tahun</span><input type="number" id="ev-year" value="${now}"></label><label class="fld"><span>Lembaga</span><select id="ev-prov"><option>Sustainalytics</option><option>MSCI</option></select></label><label class="fld grow"><span>Kejadian</span><input id="ev-text" placeholder="Kebijakan antikorupsi baru"></label><button class="btn" data-act="add-event">Tambah Kejadian</button></div>
      ${ev ? `<div class="tbl"><div class="thead evt"><span>Tahun</span><span>Lembaga</span><span>Kejadian</span><span>Sumber</span><span></span></div>${ev}</div>` : '<p class="muted small">Belum ada kejadian material.</p>'}</section>`;
}

// ---------------------------------------------------------------- pengaturan
function viewSettings() {
  return `<div class="page-head"><h1>Pengaturan</h1></div>
    <section class="card"><h2>Profil Perusahaan</h2><div class="form-row"><label class="fld grow"><span>Nama Perusahaan</span><input value="${esc(P.settings.company)}" data-bind="company"></label><label class="fld grow"><span>Situs Web</span><input value="${esc(P.settings.website)}" data-bind="website"></label></div></section>
    <section class="card"><h2>Berkas Proyek</h2><p class="muted small">Data tersimpan di browser ini saja. Untuk berbagi dengan tim atau pindah komputer, simpan file proyek lalu buka di komputer lain. File proyek tidak berisi PDF; teks SR untuk kutipan perlu upload ulang SR-nya.</p>
      <div class="form-row"><button class="btn primary" data-act="export-project">Ekspor Proyek (.json)</button><label class="btn">Impor Proyek<input type="file" id="import" accept="application/json" hidden></label><button class="btn danger" data-act="reset">Hapus Seluruh Data</button></div>
      <p class="muted small">Terakhir disimpan: ${P.updatedAt ? new Date(P.updatedAt).toLocaleString('id-ID') : '–'}</p></section>
    <section class="card"><h2>Metodologi Perhitungan</h2><ul class="small">
      <li>Sustainalytics: unmanaged risk = exposure × (1 − MRF × management); risk score = jumlah unmanaged risk semua MEI (Metodologi ESG Risk Ratings v3.1).</li>
      <li>MSCI: huruf dari IAS dengan tujuh batas sama besar dan buffer ±0.1 (ESG Ratings Methodology Maret 2026, Exhibit 2 dan bagian 3.6.3).</li>
      <li>Proyeksi adalah estimasi internal, bukan nilai resmi lembaga rating.</li></ul></section>`;
}

// ---------------------------------------------------------------- upload
async function handleFiles(files) {
  if (ui.busy) return;
  ui.busy = true;
  const list = [...files].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  ui.batch = list.map((f) => ({ name: f.name, status: 'Menunggu', state: 'wait' }));
  render();
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    const f = list[i], b = ui.batch[i];
    try {
      const buf = await f.arrayBuffer();
      const hash = await sha256(buf);
      if (P.docs[hash] || seen.has(hash)) { Object.assign(b, { status: 'Duplikat, diabaikan', state: 'dup', label: P.docs[hash] ? P.docs[hash].label : 'Sama dengan file lain di upload ini' }); render(); continue; }
      seen.add(hash);
      b.status = 'Membaca PDF…'; render();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
      const pages = await extractPages(doc, (d, t) => { if (d % 10 === 0 || d === t) { b.status = `Membaca halaman ${d}/${t}`; render(); } });
      const r = analyzeDocument(pages);
      await commit(r, pages, f.name, hash, b);
      doc.destroy();
    } catch (e) {
      console.error(e);
      Object.assign(b, { status: 'Gagal: ' + e.message, state: 'error' });
    }
    render();
  }
  persist();
  ui.busy = false;
  render();
}

async function commit(r, pages, name, hash, b) {
  const doc = { name, type: r.type, addedAt: new Date().toISOString() };
  b.notes = [];
  if (r.type === 'sustainalytics') {
    const y = r.editionYear;
    if (P.sus[y] && !P.sus[y].summaryOnly && !confirm(`Data Sustainalytics ${y} sudah ada. Ganti dengan file ini?`)) { Object.assign(b, { status: 'Dibatalkan', state: 'dup', label: 'Sustainalytics' }); return; }
    const proj = P.projections.sus[y];
    P.sus[y] = Object.assign({}, r, { source: `Laporan PDF (${name})` });
    for (const h of r.history || []) {
      if (h.year !== y && (!P.sus[h.year] || P.sus[h.year].summaryOnly)) P.sus[h.year] = { editionYear: h.year, score: h.score, category: scoreCategory(h.score), exposure: { score: h.exposure }, management: { score: h.management }, summaryOnly: true, dataFY: r.dataFY != null ? r.dataFY - (y - h.year) : null, source: `Angka ringkas di laporan ${y}` };
    }
    for (const mei of r.meis) for (const ev of mei.riskEvents || []) {
      if (['Significant', 'High', 'Severe'].includes(ev.category) && !P.events.some((e) => e.text.includes(ev.name) && +e.year === y)) P.events.push({ id: crypto.randomUUID(), year: y, provider: 'Sustainalytics', text: `${ev.name}: ${ev.category}`, source: 'Laporan Sustainalytics', docHash: hash });
    }
    Object.assign(doc, { label: `Sustainalytics ESG Risk ${y}`, year: y, provider: 'sustainalytics', updateDate: r.lastUpdate, ratingDate: r.fullUpdate });
    Object.assign(b, { label: `Sustainalytics ESG Risk ${y} · update ${r.lastUpdate || '-'}`, yearText: `data FY${r.dataFY}`, status: `Terbaca · ${r.meis.length} MEI, ${r.meis.reduce((a, m) => a + m.indicators.length, 0)} indikator`, state: r.warnings.length ? 'warn' : 'ok' });
    if (proj) b.notes.push(`Proyeksi ${y} sebelumnya ${proj.mid} (${proj.lo}–${proj.hi}), aktual ${r.score}: selisih ${signed(r.score - proj.mid, 2)}, ${r.score >= proj.lo - 0.05 && r.score <= proj.hi + 0.05 ? 'dalam rentang' : 'di luar rentang'}. Proyeksi berikutnya (${y + 1}) aktif setelah SR ${r.dataFY + 1} diupload.`);
    b.notes.push(...r.warnings);
  } else if (r.type === 'msci') {
    const src = `Laporan PDF (${name})`;
    const upd = r.updateDate || r.ratingDate;
    for (const snap of [r.prior, r.last]) {
      if (!snap || !snap.date) continue;
      const old = P.msci[snap.date];
      if (old && old.fromUpdate && old.fromUpdate > upd) continue; // data dari laporan yang lebih baru dipertahankan
      P.msci[snap.date] = Object.assign({}, old || {}, { date: snap.date, letter: snap.letter, ias: snap.ias, min: snap.min, max: snap.max, wakis: snap.wakis, keyIssues: snap.keyIssues, source: src, fromUpdate: upd }, snap === r.last && r.dataFY ? { dataFY: r.dataFY } : {});
    }
    if (r.last && r.last.date && r.summary) P.msci[r.last.date].summary = r.summary;
    if (r.update && r.update.date) {
      const before = P.msciUpdates[r.update.date];
      P.msciUpdates[r.update.date] = Object.assign({}, r.update, { ratingDate: r.ratingDate, modelVersion: r.modelVersion, dataFY: r.dataFY, source: src });
      if (before) b.notes.push(`Update ${r.update.date} sudah ada dan diganti dengan file ini.`);
    }
    for (const h of r.history || []) if (!P.msciHistory.some((x) => x.date === h.date && x.label === h.label)) P.msciHistory.push(Object.assign({ src: name }, h));
    P.msciHistory.sort((x, y) => x.date.localeCompare(y.date));
    for (const h of (r.history || []).filter((x) => x.kind === 'action' && x.letter && !P.msci[x.date])) P.msci[h.date] = { date: h.date, letter: h.letter, ias: null, wakis: h.wakis, keyIssues: [], source: `Riwayat di ${src}`, fromUpdate: upd };
    for (const c of r.controversies || []) {
      const text = `Kontroversi ${c.assessment}: ${c.headline}`;
      if (!P.events.some((e) => e.provider === 'MSCI' && e.text === text)) P.events.push({ id: crypto.randomUUID(), year: c.year, provider: 'MSCI', text, source: 'Laporan MSCI', docHash: hash });
    }
    Object.assign(doc, { label: `MSCI ESG Ratings Report · update ${upd || '-'}`, year: r.year, provider: 'msci', updateDate: r.updateDate, ratingDate: r.ratingDate });
    const ind = r.update && r.last ? indication(r.update, r.last) : null;
    Object.assign(b, { label: `MSCI ESG Ratings Report · rating ${r.ratingDate || '-'} · update ${r.updateDate || '-'}`, yearText: r.last ? `${r.last.letter || '?'} · IAS ${r.last.ias ?? '?'}` : '', status: `Terbaca · ${r.prior ? 2 : 1} rating action, ${(r.update && r.update.keyIssues.length) || 0} key issue${(r.history || []).length ? `, riwayat ${r.history.filter((h) => h.kind === 'action').length} rating action` : ''}`, state: r.warnings.length ? 'warn' : 'ok' });
    if (ind && ind.ias != null && ind.stale) b.notes.push(`IAS di laporan (${r.update.ias}) masih nilai rating action ${r.ratingDate}. Dari WAKIS terbaru, IAS indikatif ${ind.ias.toFixed(2)} → ${ind.letter}${ind.changes ? ` (berbeda dari ${ind.current})` : ''}.`);
    b.notes.push(...r.warnings);
  } else if (r.type === 'sr') {
    const y = r.year;
    if (!y) throw new Error('Tahun SR tidak terbaca');
    P.sr[y] = { year: y, pageCount: r.pageCount, metrics: r.metrics, name };
    await idbPut(`sr:${y}`, pages.map((l) => l.slice()));
    ui.srTexts[y] = pages;
    const found = Object.entries(r.metrics).filter(([, v]) => v).map(([k]) => ({ iso14001: 'ISO 14001', iso45001: 'ISO 45001', soxIntensity: 'intensitas SOx', noxIntensity: 'intensitas NOx', soxLoad: 'beban SOx', noxLoad: 'beban NOx', fatalities: 'fatalitas' }[k]));
    Object.assign(doc, { label: `Sustainability Report ${y}`, year: y, provider: 'sr' });
    Object.assign(b, { label: `Sustainability Report · ${r.pageCount} hal.`, yearText: `FY${y}`, status: `Terbaca · data: ${found.join(', ') || 'tidak ada data kuantitatif yang dikenali'}`, state: 'ok' });
  } else if (r.type === 'methodology') {
    P.methodology[r.provider] = { label: r.label, version: r.version, name };
    Object.assign(doc, { label: `${r.label} ${r.version || ''}`.trim(), provider: 'methodology', methodologyOf: r.provider });
    Object.assign(b, { label: `${r.label} ${r.version || ''}`, yearText: '–', status: 'Dicatat sebagai dasar hitung', state: 'ok' });
  } else {
    Object.assign(doc, { label: 'Tidak dikenali', provider: 'unknown' });
    Object.assign(b, { label: 'Tidak dikenali', status: 'Bukan laporan Sustainalytics, MSCI, atau Sustainability Report', state: 'error' });
  }
  P.docs[hash] = doc;
}

// ---------------------------------------------------------------- event
function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (o[keys[i]] == null) o[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    o = o[keys[i]];
  }
  const last = keys[keys.length - 1];
  if (last === 'mrfPct') { o.mrf = value === '' ? null : +value / 100; o.mrfDerived = false; return; }
  o[last] = value;
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act, v = t.dataset.v;
  if (act === 'tab') { ui.tab = v; render(); }
  else if (act === 'gap-tab') { ui.gapTab = v; render(); }
  else if (act === 'open-sus') { ui.openSus = ui.openSus === v ? null : v; render(); }
  else if (act === 'open-msci') { ui.openMsci = ui.openMsci === v ? null : v; render(); }
  else if (act === 'excel') { try { await exportExcel(P); toast('Laporan Excel telah dibuat.'); } catch (err) { console.error(err); toast('Gagal membuat Excel: ' + err.message); } }
  else if (act === 'export-project') { exportProjectFile(P); }
  else if (act === 'reset') { if (confirm('Hapus semua data proyek di browser ini? Tindakan ini tidak bisa dibatalkan.')) { P = await resetProject(); ui.srTexts = {}; ui.batch = []; render(); } }
  else if (act === 'add-sus') {
    const y = +prompt('Tahun rating Sustainalytics (misalnya 2024):', String(new Date().getFullYear() - 2));
    if (!y) return;
    const score = parseFloat(prompt(`Risk score ${y}:`, ''));
    P.sus[y] = Object.assign(P.sus[y] || {}, { editionYear: y, score: isNaN(score) ? null : score, category: scoreCategory(score), summaryOnly: true, source: 'Diisi manual' });
    persist(); render();
  } else if (act === 'add-msci') {
    const d = prompt('Tanggal rating action MSCI (format YYYY-MM-DD):', `${new Date().getFullYear()}-01-01`);
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) { if (d) toast('Format tanggal harus YYYY-MM-DD.'); return; }
    P.msci[d] = P.msci[d] || { date: d, letter: '', ias: null, wakis: null, min: null, max: null, keyIssues: [], source: 'Diisi manual' };
    persist(); render();
  } else if (act === 'add-ki') { const st = P[t.dataset.store][v]; (st.keyIssues = st.keyIssues || []).push({ name: 'Key issue baru', weight: null, score: null }); ui.openKi = `${t.dataset.store}.${v}`; persist(); render(); }
  else if (act === 'del-ki') { P[t.dataset.store][t.dataset.y].keyIssues.splice(+v, 1); ui.openKi = `${t.dataset.store}.${t.dataset.y}`; persist(); render(); }
  else if (act === 'del-sus') { if (confirm(`Hapus data Sustainalytics ${v}?`)) { delete P.sus[v]; persist(); render(); } }
  else if (act === 'del-msci') { if (confirm(`Hapus data MSCI ${v}?`)) { delete P[t.dataset.store || 'msci'][v]; persist(); render(); } }
  else if (act === 'del-doc') {
    const d = P.docs[v];
    if (!d || !confirm(`Hapus "${d.name}" beserta data yang berasal darinya?`)) return;
    const removed = deleteDoc(v);
    persist(); toast(removed && removed.length ? `Dihapus: ${removed.join(', ')}` : 'Dokumen dihapus.');
  } else if (act === 'del-irrelevant') {
    const list = Object.entries(P.docs).filter(([, d]) => docInfo(d).provider === 'unknown');
    if (!confirm(`Hapus ${list.length} dokumen yang tidak dikenali?`)) return;
    list.forEach(([h]) => deleteDoc(h));
    persist(); toast(`${list.length} dokumen dihapus.`);
  }
  else if (act === 'del-sr') { if (confirm(`Hapus data SR ${v}?`)) { delete P.sr[v]; delete ui.srTexts[v]; persist(); render(); } }
  else if (act === 'add-event') {
    const text = document.getElementById('ev-text').value.trim();
    if (!text) { toast('Isi uraian kejadian terlebih dahulu.'); return; }
    P.events.push({ id: crypto.randomUUID(), year: +document.getElementById('ev-year').value, provider: document.getElementById('ev-prov').value, text, source: 'Manual' });
    persist(); render();
  } else if (act === 'del-event') { P.events = P.events.filter((x) => x.id !== v); persist(); render(); }
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'file') { handleFiles(t.files); t.value = ''; return; }
  if (t.id === 'import') {
    try { P = await importProjectFile(t.files[0]); saveProject(P); await loadTexts(); toast('Proyek dibuka.'); render(); } catch (err) { toast(err.message); }
    return;
  }
  const b = t.dataset.bind;
  if (!b) return;
  const num = t.value === '' ? '' : (t.dataset.type === 'text' || t.tagName === 'SELECT' ? t.value : +t.value);
  if (b === 'ov-sus') { if (t.value === '') delete P.overrides.sus[t.dataset.key]; else P.overrides.sus[t.dataset.key] = Math.max(0, Math.min(100, +t.value)); }
  else if (b === 'ov-msci') { if (t.value === '') delete P.overrides.msci[t.dataset.key]; else P.overrides.msci[t.dataset.key] = Math.max(0, Math.min(10, +t.value)); }
  else if (b === 'target-msci') { if (t.value) P.targets.msci[t.dataset.v] = t.value; else delete P.targets.msci[t.dataset.v]; }
  else if (b === 'target-sus') { if (t.value === '') delete P.targets.sus[t.dataset.v]; else P.targets.sus[t.dataset.v] = +t.value; }
  else if (b === 'company') P.settings.company = t.value;
  else if (b === 'website') P.settings.website = t.value;
  else if (b === 'field') {
    setPath(P, t.dataset.path, num === '' ? null : num);
    const [kind, y] = t.dataset.path.split('.');
    if (kind === 'sus' && P.sus[y]) P.sus[y].category = scoreCategory(P.sus[y].score);
    if (kind === 'msci' || kind === 'msciUpdates') ui.openKi = `${kind}.${y}`;
  }
  persist();
  render();
});

app.addEventListener('dragover', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
app.addEventListener('dragleave', (e) => { const d = e.target.closest('#drop'); if (d) d.classList.remove('over'); });
app.addEventListener('drop', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.remove('over'); handleFiles(e.dataTransfer.files); } });
app.addEventListener('keydown', (e) => { if (e.target.id === 'drop' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); document.getElementById('file').click(); } });

function route() {
  const r = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/')[0];
  ui.route = ['dashboard', 'dokumen', 'target', 'pengaturan'].includes(r) ? r : 'dashboard';
  render();
}
window.addEventListener('hashchange', route);

async function loadTexts() {
  for (const y of years(P.sr)) if (!ui.srTexts[y]) { const t = await idbGet(`sr:${y}`); if (t) ui.srTexts[y] = t; }
}

async function loadWebsite() {
  try {
    const res = await fetch('data/website/index.json', { cache: 'no-store' });
    if (res.ok) ui.web = await res.json();
  } catch (e) { /* belum ada data website */ }
}

saveProject(P);
route();
Promise.all([loadTexts(), loadWebsite()]).then(render);
