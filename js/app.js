// ESG Rating Analyzer — aplikasi utama (UI taktis, inline hover/click popover & dropdown koreksi).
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
const ui = { route: 'dashboard', tab: 'sus', openSus: null, openMsci: null, batch: [], busy: false, srTexts: {}, web: null, toast: null, helpKey: null, helpAnchor: null };
const app = document.getElementById('app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (x, d = 1) => (x == null || x === '' || isNaN(x) ? '–' : (+x).toFixed(d));
const signed = (x, d = 1) => (x == null || isNaN(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d));
const persist = () => { snapshotProjections(P); saveProject(P); };

// Kamus istilah & simbol untuk pop-up awam
const HELP_TOPICS = {
  'ias-wakis': {
    title: 'Apa beda IAS dan WAKIS di MSCI?',
    body: `<p><b>WAKIS (Weighted Average Key Issue Score)</b> adalah nilai rata-rata dari seluruh isu ESG perusahaan. Nilai ini <i>dinamis</i>—langsung berubah setiap kali MSCI memperbarui data bulanan.</p>
           <p><b>IAS (Industry-Adjusted Score)</b> adalah skor akhir (skala 0–10) setelah nilai WAKIS dibandingkan dengan perusahaan sejenis di industri yang sama. <b>IAS inilah yang menentukan huruf rating (CCC sampai AAA).</b></p>
           <p><i>Kenapa bisa berbeda?</i> Karena MSCI hanya memperbarui huruf rating &amp; IAS resmi saat <b>Rating Action</b> (evaluasi tahunan), sedangkan WAKIS sudah bergerak lebih dulu mengikuti data terbaru.</p>`
  },
  'simbol-grafik': {
    title: 'Arti Simbol pada Grafik Tren',
    body: `<div class="sym-list">
      <div class="sym-item"><span class="sym-badge">●</span><div><b>Titik Penuh (Aktual):</b> Nilai resmi yang sudah disahkan oleh lembaga rating pada tanggal tersebut.</div></div>
      <div class="sym-item"><span class="sym-badge">○</span><div><b>Lingkaran Kosong (Proyeksi / Indikasi):</b> Estimasi nilai terkini berdasarkan data terbaru yang belum disahkan menjadi rating resmi.</div></div>
      <div class="sym-item"><span class="sym-badge">- - -</span><div><b>Garis Putus-putus (Target KPI):</b> Batas skor minimal/maksimal yang ditetapkan perusahaan pada menu Target KPI.</div></div>
      <div class="sym-item"><span class="sym-badge" style="color:#B45309">◆</span><div><b>Wajik Oranye (Kejadian Material):</b> Kontroversi atau insiden besar yang memengaruhi penilaian risiko perusahaan.</div></div>
    </div>`
  },
  'sus-formula': {
    title: 'Cara Membaca Skor Sustainalytics',
    body: `<p>Pada Sustainalytics, <b>semakin rendah skor, semakin baik</b> (risiko ESG semakin kecil).</p>
           <div class="sym-list">
             <div class="sym-item"><span class="sym-badge">Exp</span><div><b>Exposure:</b> Seberapa besar perusahaan terpapar risiko ESG di industrinya.</div></div>
             <div class="sym-item"><span class="sym-badge">Mgmt</span><div><b>Management:</b> Seberapa kuat kebijakan dan program perusahaan mengelola risiko tersebut (0–100).</div></div>
             <div class="sym-item"><span class="sym-badge">Unm</span><div><b>Unmanaged Risk:</b> Sisa risiko yang belum tertangani. Total dari seluruh isu inilah yang menjadi <b>ESG Risk Score</b>.</div></div>
           </div>`
  },
  'skor-indikator': {
    title: 'Skala Skor Pengelolaan (0–100)',
    body: `<p>Mengukur seberapa kuat kebijakan dan implementasi perusahaan pada indikator ini:</p>
           <div class="sym-list">
             <div class="sym-item"><span class="sym-badge" style="color:#059669">75–100</span><div><b>Optimal (Hijau):</b> Praktik sudah memenuhi standar terbaik industri.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#2563EB">40–74</span><div><b>Cukup (Biru):</b> Program berjalan, namun cakupan atau auditnya belum penuh.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#DC2626">0–39</span><div><b>Rendah (Merah):</b> Kesenjangan besar; prioritas utama untuk perbaikan skor.</div></div>
           </div>`
  },
  'msci-reconcile': {
    title: 'Kenapa Rating & IAS Terkadang Belum Sinkron?',
    body: `<p>MSCI membedakan antara <b>Update Laporan Rutin</b> dan <b>Rating Action</b> (keputusan resmi ubah huruf).</p>
           <p>Jika skor isu membaik atau memburuk di luar jadwal evaluasi tahunan, nilai <b>IAS dari WAKIS</b> akan bergeser lebih dulu sebelum huruf rating di halaman depan laporan ikut berubah. Tabel ini mengecek apakah huruf rating saat ini masih sesuai dengan batas skor metodologi MSCI (dengan buffer ±0,1).</p>`
  },
  'margin-msci': {
    title: 'Arti Margin Peringkat (Bawah / Atas)',
    body: `<p>Menunjukkan seberapa aman posisi skor perusahaan saat ini terhadap batas perubahan huruf rating MSCI:</p>
           <p><b>Angka Kiri (Batas Bawah):</b> Jarak poin sebelum rating turun satu tingkat ke huruf di bawahnya.</p>
           <p><b>Angka Kanan (Batas Atas):</b> Tambahan poin IAS yang dibutuhkan agar rating naik satu tingkat ke huruf di atasnya.</p>`
  }
};

function helpBtn(key, label = '?') {
  return `<button type="button" class="info-btn" data-act="help" data-v="${esc(key)}" title="Arahkan kursor atau klik untuk penjelasan" aria-label="Penjelasan">${esc(label)}</button>`;
}

function helpPill(key, text) {
  return `<button type="button" class="info-pill" data-act="help" data-v="${esc(key)}">ⓘ ${esc(text)}</button>`;
}

function renderPopover() {
  if (!ui.helpKey) return '';
  const item = HELP_TOPICS[ui.helpKey];
  if (!item) return '';
  return `<div class="popover-card" id="help-popover" role="dialog">
    <div class="popover-head"><span>${esc(item.title)}</span><button type="button" class="popover-close" data-act="close-help" aria-label="Tutup">&times;</button></div>
    <div class="popover-body">${item.body}</div>
  </div>`;
}

function positionPopover() {
  const pop = document.getElementById('help-popover');
  const anchor = ui.helpAnchor;
  if (!pop || !anchor || !document.body.contains(anchor)) return;
  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let top = r.bottom + 8;
  let left = r.left + (r.width / 2) - (pw / 2);
  if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 8);
  left = Math.max(12, Math.min(window.innerWidth - pw - 12, left));
  pop.style.top = `${top}px`;
  pop.style.left = `${left}px`;
}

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
    <div class="brand"><div class="logo" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg></div>
      <div><div class="brand-name">ESG Rating Analyzer</div><div class="muted small">${esc(P.settings.company)} · mode offline</div></div></div>
    <nav class="nav" aria-label="Menu utama">${nav.map(([r, l]) => `<a href="#/${r}" class="${ui.route === r ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div class="actions"><button class="btn" data-act="export-project">Ekspor Proyek</button><button class="btn primary" data-act="excel">${icon('download')}Unduh Excel</button></div>
  </div></header>`;
}

function icon(name) {
  const d = { download: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>', upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>' }[name];
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

function render() {
  const view = { dashboard: viewDashboard, dokumen: viewDocuments, target: viewTargets, pengaturan: viewSettings }[ui.route] || viewDashboard;
  const scroll = window.scrollY;
  app.innerHTML = header() + `<main class="wrap main">${view()}</main>` + renderPopover() + (ui.toast ? `<div class="toast" role="status">${esc(ui.toast)}</div>` : '');
  positionPopover();
  window.scrollTo(0, scroll);
}

// ---------------------------------------------------------------- dashboard
function viewDashboard() {
  const tabs = [['sus', 'Sustainalytics'], ['msci', 'MSCI'], ['gap', 'Analisis Gap & Aksi']];
  const body = ui.tab === 'msci' ? tabMsci() : ui.tab === 'gap' ? tabGap() : tabSus();
  return latestStrip() + `<nav class="tabs" aria-label="Tab analisa">${tabs.map(([k, l]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</nav>${body}`;
}

function emptyState(title, text) {
  return `<section class="card empty"><h2>${title}</h2><p class="muted">${text}</p><a class="btn primary" href="#/dokumen">${icon('upload')}Unggah Dokumen</a></section>`;
}

function pill(kind, text) { return `<span class="pill ${kind}">${esc(text)}</span>`; }

function tabSus() {
  const s = susModel(P);
  if (!s.eds.length) return emptyState('Belum ada data Sustainalytics', 'Unggah laporan PDF Sustainalytics atau isi angka manual di menu Dokumen Sumber.');
  const L = s.latest || s.eds[s.eds.length - 1];
  const prev = s.eds.filter((e) => e.editionYear < L.editionYear).pop();
  const shown = s.eds.slice(-3);
  const proj = s.latest && s.hasProjection ? s.proj : null;
  const evs = P.events.filter((e) => e.provider === 'Sustainalytics').map((e) => ({ x: +e.year, text: e.text }));
  const targets = Object.fromEntries(Object.entries(P.targets.sus).filter(([, v]) => v !== '' && v != null).map(([y, v]) => [+y, +v]));
  const chart = trendChart({
    kind: 'sus', color: '#5B3FA8', aria: 'Tren ESG risk score Sustainalytics',
    points: shown.map((e) => ({ x: e.editionYear, value: e.score, label: fmtNum(e.score), sub: e.dataFY ? `FY${e.dataFY}` : '' })),
    projection: proj ? { x: s.targetYear, mid: proj.mid, lo: proj.opt, hi: proj.pes, label: fmtNum(proj.mid), range: `${fmtNum(proj.opt)}–${fmtNum(proj.pes)}`, sub: s.sr ? `proyeksi SR ${s.sr.year}` : 'simulasi' } : null,
    targets, events: evs
  });

  const delta = prev && L.score != null ? L.score - prev.score : null;
  const tNext = proj ? targetStatusSus(P, s.targetYear, proj.mid) : null;
  const lower = proj ? [40, 30, 20, 10].find((b) => proj.mid >= b) : null;
  const lowerName = lower != null ? scoreCategory(lower - 0.01) : null;

  const nowY = new Date().getFullYear();
  const pending = L.editionYear < nowY;
  const srTxt = s.sr ? `SR ${s.sr.year}` : `SR ${L.dataFY + 1}`;
  const statusBar = `<div class="status-bar ${pending ? 'warn' : 'ok'}">
    <div class="status-main">
      <b>${pending ? `Full Update ${nowY} belum terbit:` : `Full Update ${L.editionYear} aktif:`}</b>
      <span>Skor resmi <b>${fmtNum(L.score)}</b> memakai data FY${L.dataFY}. Proyeksi ${s.targetYear} memakai <b>${srTxt}</b>.</span>
      ${helpPill('sus-formula', 'Arti Skor')}
    </div>
    <span class="status-meta">Update laporan: ${fmtDate(L.lastUpdate)}</span>
  </div>`;

  const cards = `
    <div class="stat"><div class="k">Risk Score · ${L.editionYear}</div><div class="v">${fmtNum(L.score)}</div><div class="d ${delta < 0 ? 'good' : delta > 0 ? 'bad' : ''}">${esc(L.category || scoreCategory(L.score))}${delta != null ? ` · ${delta < 0 ? '▲ membaik' : '▼ memburuk'} ${Math.abs(delta).toFixed(1)}` : ''}</div></div>
    <div class="stat proj-s"><div class="k">Proyeksi ${s.targetYear || ''}</div>${proj ? `<div class="v">${fmtNum(proj.mid)}</div><div class="d">${scoreCategory(proj.mid)} (${fmtNum(proj.opt)}–${fmtNum(proj.pes)})</div>` : `<div class="d">Unggah SR ${s.latest ? s.latest.dataFY + 1 : ''} untuk proyeksi.</div>`}</div>
    <div class="stat"><div class="k">Exposure / Mgmt</div><div class="v sm">${fmtNum(L.exposure && L.exposure.score)} / ${fmtNum(L.management && L.management.score)}</div><div class="d">Paparan vs Pengelolaan</div></div>
    <div class="stat ${tNext && !tNext.ok ? 'warn' : ''}"><div class="k">${tNext ? `Target ${s.targetYear}` : lowerName ? `Menuju ${lowerName}` : 'Peringkat'}</div>${tNext ? `<div class="v sm">${tNext.ok ? 'Tercapai' : 'Belum Tercapai'}</div><div class="d">Target ${fmtNum(tNext.target)} (${signed(tNext.gap)})</div>` : lowerName ? `<div class="v sm">−${(proj.mid - lower + 0.01).toFixed(1)} poin</div><div class="d">dari proyeksi saat ini</div>` : `<div class="v sm">${L.rank && L.rank.subindustry ? `${L.rank.subindustry.rank}/${L.rank.subindustry.total}` : '–'}</div><div class="d">subindustri</div>`}</div>`;

  const warn = s.latest && s.latest.warnings && s.latest.warnings.length ? `<div class="note warn-note">${s.latest.warnings.map(esc).join('<br>')}</div>` : '';
  return statusBar + warn + `<div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren ESG Risk Score</h2><div class="muted small">Semakin rendah semakin baik.</div></div>${legend('#5B3FA8')}</div>${chart}</section><aside class="stats">${cards}</aside></div>` + (s.latest ? meiTable(s) : '');
}

function legend(color) {
  return `<div class="legend"><span><i class="ln" style="background:${color}"></i>Aktual</span><span><i class="ring" style="border-color:${color}"></i>Proyeksi</span><span><i class="dash"></i>Target</span><span><i class="dia"></i>Insiden</span>${helpBtn('simbol-grafik', '?')}</div>`;
}

function meiTable(s) {
  const rows = s.proj.meis.map((m) => {
    const open = ui.openSus === m.name;
    const projTxt = m.changed ? (Math.abs(m.projOpt - m.projPes) < 0.05 ? fmtNum(m.projOpt) : `${fmtNum(m.projOpt)}–${fmtNum(m.projPes)}`) : fmtNum(m.unmanaged);
    const sigs = m.indicators.filter((i) => i.signal && i.signal.strength !== 'info');
    const dirs = new Set(sigs.filter((i) => i.signal.strength === 'kuat').map((i) => i.signal.dir));
    const label = !sigs.length ? ['na', 'Tetap'] : dirs.size > 1 ? ['mix', 'Campuran'] : dirs.has('up') ? ['up', 'Membaik'] : dirs.has('down') ? ['down', 'Memburuk'] : ['na', 'Lemah'];
    const mgmtPct = Math.min(100, Math.max(0, m.management || 0));
    const barCls = mgmtPct >= 75 ? 'high' : mgmtPct >= 40 ? 'mid' : 'low';
    return `<div class="trow-wrap"><button class="trow mei" data-act="open-sus" data-v="${esc(m.name)}" aria-expanded="${open}">
      <span class="b">${esc(m.name)}</span>
      <span class="m num">${fmtNum(m.exposure)} <span class="small">(${esc(m.exposureCat || '')})</span></span>
      <span class="bar-wrap"><span class="bar-track"><span class="bar-fill ${barCls}" style="width:${mgmtPct}%"></span></span><span class="num small b">${fmtNum(m.management, 0)}</span></span>
      <span class="b num">${fmtNum(m.unmanaged)}</span>
      <span class="m num">${fmtNum(m.contribution, 0)}%</span>
      <span><b class="proj-v num">${projTxt}</b> <span class="lbl ${label[0]}">${label[1]}</span></span>
      <span class="link">${open ? 'Tutup ▲' : 'Rincian ▼'}</span></button>
      ${open ? meiDetail(m, s) : ''}</div>`;
  }).join('');

  return `<section class="card"><div class="card-head"><div><h2>Breakdown Isu Material (MEI) · ${s.latest.editionYear}</h2><div class="muted small">Klik baris isu untuk melihat indikator spesifik dan simulasi skor.</div></div>${helpPill('sus-formula', 'Rumus Skor')}</div>
    <div class="scroll"><div class="tbl mei-grid" style="min-width:920px">
      <div class="thead mei"><span>Isu Material</span><span>Exposure</span><span>Management</span><span>Unmanaged</span><span>Bobot</span><span class="proj-h">Proyeksi ${s.targetYear}</span><span></span></div>
      ${rows}
      <div class="trow mei total"><span>Total ESG Risk Score</span><span class="num">${fmtNum(s.latest.exposure && s.latest.exposure.score)}</span><span class="num">${fmtNum(s.latest.management && s.latest.management.score)}</span><span class="num">${fmtNum(s.latest.score)}</span><span class="num">100%</span><span class="proj-v num">${s.hasProjection ? `${fmtNum(s.proj.opt)}–${fmtNum(s.proj.pes)}` : '–'}</span><span></span></div>
    </div></div></section>`;
}

function meiDetail(m, s) {
  const inds = m.indicators.filter((i) => i.raw < 100 || i.signal || i.override != null);
  const rows = inds.map((i) => {
    const rawPct = Math.min(100, Math.max(0, i.raw || 0));
    const tier = rawPct >= 75 ? ['high', 'Optimal'] : rawPct >= 40 ? ['mid', 'Cukup'] : ['low', 'Rendah'];
    const actionTxt = i.signal ? i.signal.text : recommendationFor(i);
    return `<div class="irow">
      <span class="b">${esc(i.name)}</span>
      <div class="score-cell">
        <div class="score-top"><span class="num b">${i.raw}</span><span class="score-tag ${tier[0]}">${tier[1]}</span></div>
        <div class="bar-track"><div class="bar-fill ${tier[0]}" style="width:${rawPct}%"></div></div>
      </div>
      <span class="m num">${i.weight}%</span>
      <span class="m small">${esc(i.reason || '–')}</span>
      <span class="small ${i.signal ? (i.signal.dir === 'up' ? 'good b' : i.signal.dir === 'down' ? 'bad b' : 'm') : 'm'}">${esc(actionTxt)}</span>
      <span class="num">${i.projLo === i.projHi ? i.projLo : `${i.projLo}–${i.projHi}`}</span>
      <span class="num ${i.impactOpt < -0.005 ? 'good b' : i.impactPes > 0.005 ? 'bad b' : 'm'}">${Math.abs(i.impactOpt - i.impactPes) < 0.005 ? signed(i.impactOpt, 2) : `${signed(i.impactOpt, 2)}..${signed(i.impactPes, 2)}`}</span>
      <label class="sim"><span class="sr-only">Simulasi ${esc(i.name)}</span><input type="number" min="0" max="100" step="5" placeholder="${i.raw}" value="${i.override ?? ''}" data-bind="ov-sus" data-key="${esc(i.key)}"></label>
    </div>`;
  }).join('');
  const full = m.indicators.filter((i) => i.raw >= 100 && !i.signal).map((i) => esc(i.name)).join(', ');
  const top = inds.filter((i) => i.raw < 100).sort((a, b) => a.potential - b.potential).slice(0, 2);

  return `<div class="detail">
    <div class="tactical-strip">
      <span><b>Fokus Isu:</b> ${esc(SUS_MEI[m.name] || m.definition || m.name)}</span>
      <span class="muted small">· Unmanaged: <b>${fmtNum(m.unmanaged)}</b> (MRF ${fmtNum((m.mrf ?? 1) * 100, 0)}%)</span>
    </div>
    <div class="scroll"><div class="itbl"><div class="ihead"><span>Indikator</span><span>Skor ${helpBtn('skor-indikator')}</span><span>Bobot</span><span>Temuan Penilai</span><span>Status SR / Aksi Prioritas</span><span>Proyeksi</span><span>Dampak</span><span>Simulasi</span></div>${rows || '<div class="muted small pad">Semua indikator sudah maksimal (100).</div>'}</div></div>
    ${full ? `<p class="muted small">Sudah optimal (100): ${full}.</p>` : ''}
    ${top.length ? `<div class="recs"><div class="k">Langkah Aksi Tercepat</div><ul>${top.map((i) => `<li><b>${esc(i.name)}:</b> ${esc(recommendationFor(i))}</li>`).join('')}</ul></div>` : ''}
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
  if (!m.actions.length) return emptyState('Belum ada data MSCI', 'Unggah laporan PDF MSCI atau isi skor manual di menu Dokumen Sumber.');
  const L = m.latest, U = m.latestUpdate, ind = m.ind;
  const shown = m.actions.filter((a) => a.ias != null).slice(-4);
  const checks = Object.fromEntries(m.checks.map((c) => [c.date, c]));
  const labels = {}, targets = {};
  const points = shown.map((a, i) => {
    labels[i] = fmtMonth(a.date);
    const t = P.targets.msci[a.date.slice(0, 4)];
    if (t) targets[i] = minScoreOf(t);
    const bad = checks[a.date] && checks[a.date].status === 'tidak-sesuai';
    return { x: i, value: a.ias, label: `${fmtNum(a.ias, 2)} · ${a.letter || letterFromIas(a.ias)}${bad ? '*' : ''}`, flag: bad, sub: a.dataFY ? `FY${a.dataFY}` : 'resmi' };
  });
  const hasInd = ind && ind.ias != null && U && (!L || U.date > L.date);
  let projection = null;
  if (hasInd) {
    const x = shown.length;
    labels[x] = ind.simChanged ? 'Simulasi' : `Indikasi ${fmtMonth(U.date)}`;
    const t = P.targets.msci[U.date.slice(0, 4)];
    if (t) targets[x] = minScoreOf(t);
    projection = { x, mid: ind.ias, lo: ind.lo, hi: ind.hi, label: `${fmtNum(ind.ias, 2)} · ${ind.letter}`, range: `WAKIS ${fmtNum(ind.wakis, 2)}`, sub: ind.simChanged ? 'simulasi' : 'indikasi terkini' };
  }
  const evs = P.events.filter((e) => e.provider === 'MSCI').map((e) => {
    if (projection && +U.date.slice(0, 4) === +e.year) return { x: projection.x, text: 'Kontroversi' };
    let i = -1;
    shown.forEach((a, k) => { if (+a.date.slice(0, 4) === +e.year) i = k; });
    return { x: i >= 0 ? i : null, text: 'Kontroversi' };
  }).filter((e) => e.x != null);
  const chart = trendChart({ kind: 'msci', color: '#1F3A68', aria: 'Tren MSCI ESG rating', points, projection, targets, events: evs, labels });

  const prevL = m.prev;
  const ref = hasInd ? ind.ias : L.ias;
  const refLetter = hasInd ? ind.letter : L.letter;
  const tYear = (hasInd ? U.date : L.date).slice(0, 4);
  const tS = targetStatusMsci(P, tYear, ref, refLetter);
  const safe = ref != null ? ref - minScoreOf(refLetter || letterFromIas(ref)) : null;
  const nextUp = ref != null ? THRESHOLDS.find((t) => t > ref) : null;

  const srY = years(P.sr).pop();
  const hasGapSR = L.dataFY && srY && L.dataFY < srY;
  const isStale = hasInd && ind.stale;
  const statusMsg = isStale
    ? `Rating resmi <b>${esc(L.letter)}</b> (data FY${L.dataFY}), namun skor isu terbaru (WAKIS <b>${fmtNum(ind.wakisReported, 2)}</b>) memberi indikasi naik ke <b>${esc(ind.letter)}</b>.${hasGapSR ? ` Data SR ${srY} belum masuk evaluasi.` : ''}`
    : `Rating resmi <b>${esc(L.letter)}</b> memakai data kinerja FY${L.dataFY || '–'}.${hasGapSR ? ` Evaluasi berikutnya akan memakai SR ${srY}.` : ''}`;

  const statusBar = `<div class="status-bar ${isStale || hasGapSR ? 'warn' : 'ok'}">
    <div class="status-main">
      <b>Status MSCI:</b>
      <span>${statusMsg}</span>
      ${helpPill('ias-wakis', 'Beda IAS & WAKIS')}
    </div>
    <span class="status-meta">Update: ${fmtDate(U ? U.date : L.date)}</span>
  </div>`;

  const cards = `
    <div class="stat"><div class="k">Rating Resmi · ${fmtDate(L.date)}</div><div class="v">${esc(L.letter || '–')}</div><div class="d">${prevL ? (letterIndex(L.letter) > letterIndex(prevL.letter) ? `▲ naik dari ${esc(prevL.letter)}` : letterIndex(L.letter) < letterIndex(prevL.letter) ? `▼ turun dari ${esc(prevL.letter)}` : `tetap ${esc(prevL.letter)}`) : ''} · IAS ${fmtNum(L.ias, 2)}</div></div>
    <div class="stat proj-m"><div class="k"><span>${hasInd ? (ind.simChanged ? 'Hasil Simulasi' : `Indikasi · ${fmtDate(U.date)}`) : 'Indikasi Terkini'}</span>${helpBtn('ias-wakis')}</div>${hasInd ? `<div class="v">${esc(ind.letter)}</div><div class="d">Estimasi IAS <b>${fmtNum(ind.ias, 2)}</b> (${ind.changes ? `potensi naik dari ${esc(ind.current)}` : 'huruf tetap'})</div>` : '<div class="d">Menunggu pembaruan data.</div>'}</div>
    <div class="stat ${tS && !tS.ok ? 'warn' : ''}"><div class="k">Target ${tYear}</div>${tS ? `<div class="v sm">${tS.ok ? 'Sesuai Target' : 'Belum Sesuai'}</div><div class="d">Target ${esc(tS.target)} (IAS ≥ ${tS.min.toFixed(2)})</div>` : '<div class="d">Belum diatur di menu Target KPI.</div>'}</div>
    <div class="stat ${safe != null && safe < 0.3 ? 'warn' : ''}"><div class="k"><span>Margin Peringkat</span>${helpBtn('margin-msci')}</div><div class="v sm">−${safe != null ? safe.toFixed(2) : '–'} / ${nextUp ? '+' + (nextUp - ref).toFixed(2) : '–'}</div><div class="d">Jarak turun / naik huruf</div></div>`;

  const chkRows = m.checks.filter((c) => c.ias != null).map((c) => `<div class="trow chk ${c.status === 'tidak-sesuai' ? 'hl' : ''}"><span class="b">${fmtDate(c.date)}</span><span class="b">${esc(c.letter || '–')}</span><span class="num">${fmtNum(c.ias, 2)}</span><span class="b">${esc(c.expected || '–')}</span><span class="num">${c.iasCalc != null ? c.iasCalc.toFixed(2) : '–'}</span><span class="small ${c.status === 'sesuai' ? 'good' : c.status === 'tidak-sesuai' ? 'bad' : 'muted'}">${esc(c.note)}</span></div>`).join('')
    + (hasInd && !ind.simChanged ? `<div class="trow chk ${ind.stale && ind.changes ? 'hl' : ''}"><span class="b">Update ${fmtDate(U.date)}</span><span class="b">${esc(ind.current)}</span><span class="num">${fmtNum(ind.iasReported, 2)}</span><span class="b">${esc(ind.letter)}</span><span class="num">${ind.ias.toFixed(2)}</span><span class="small ${ind.stale && ind.changes ? 'bad' : 'good'}">${ind.stale && ind.changes ? `Huruf di laporan masih ${esc(ind.current)} (statis); WAKIS terbaru setara <b>${esc(ind.letter)}</b>.` : 'Sesuai.'}</span></div>` : '');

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
      <button class="linkbtn ${sub ? 'subki' : 'b'}" data-act="open-msci" data-v="${esc(k.name)}" aria-expanded="${open}">${esc(k.name)}</button>
      <span class="m num">${k.weight != null ? fmtNum(k.weight, 0) + '%' : 'sub-pilar'}</span>
      ${acts.map((a) => `<span class="num">${fmtNum(at(a))}</span>`).join('')}${U ? `<span class="b num">${fmtNum(k.score)}</span>` : ''}
      <span>${d == null ? '–' : d > 0 ? `<span class="lbl up">▲ ${signed(d)}</span>` : d < 0 ? `<span class="lbl down">▼ ${signed(d)}</span>` : '<span class="lbl na">Tetap</span>'}</span>
      ${U ? `<span>${since == null || Math.abs(since) < 0.05 ? '<span class="lbl na">–</span>' : since > 0 ? `<span class="lbl up">▲ ${signed(since)}</span>` : `<span class="lbl down">▼ ${signed(since)}</span>`}</span>` : ''}
      ${sub ? '<span class="muted small">–</span>' : `<label class="sim"><span class="sr-only">Simulasi ${esc(k.name)}</span><input type="number" min="0" max="10" step="0.1" placeholder="${k.score}" value="${P.overrides.msci[k.name] ?? ''}" data-bind="ov-msci" data-key="${esc(k.name)}"></label>`}
    </div>${open ? msciDetail(k, L, base) : ''}</div>`;
  }).join('');

  const hist = (P.msciHistory || []).filter((h) => h.kind === 'action');
  const summary = (L.summary || []).length ? `<section class="card"><details><summary>Catatan Resmi Rating Action ${fmtDate(L.date)} (Bahasa Asli Laporan)</summary><div class="summary" style="margin-top:10px">${L.summary.map((s) => `<p>${esc(s)}</p>`).join('')}</div></details></section>` : '';

  return statusBar
    + `<div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren MSCI ESG Rating</h2><div class="muted small">Posisi Industry-Adjusted Score (0–10) terhadap pita huruf.</div></div>${legend('#1F3A68')}</div>${chart}</section><aside class="stats">${cards}</aside></div>`
    + `<section class="card"><div class="card-head"><div><h2>Breakdown Key Issue MSCI</h2><div class="muted small">Klik nama isu untuk rekomendasi aksi &amp; perbandingan industri, atau isi kolom Simulasi.</div></div></div>
      ${kis.length ? `<div class="scroll"><div class="tbl" style="min-width:960px"><div class="thead ki" style="${grid}"><span>Key Issue</span><span>Bobot</span>${acts.map((a) => `<span>${fmtMonth(a.date)}</span>`).join('')}${U ? `<span>Terkini</span>` : ''}<span>vs Sebelumnya</span>${U ? '<span>Sejak Action</span>' : ''}<span>Simulasi</span></div>${kiRows}</div></div>` : '<p class="muted">Key issue belum tersedia.</p>'}
    </section>`
    + `<section class="card"><div class="card-head"><div><h2>Rekonsiliasi Skor IAS vs Huruf Rating</h2></div><div style="display:flex;align-items:center;gap:6px">${m.checks.some((c) => c.status === 'tidak-sesuai') || (hasInd && ind.stale && ind.changes) ? pill('warn', 'Ada selisih update') : pill('ok', 'Sinkron')}${helpBtn('msci-reconcile')}</div></div>
      <div class="scroll"><div class="tbl" style="min-width:900px"><div class="thead chk"><span>Tanggal</span><span>Huruf</span><span>IAS Laporan</span><span>Huruf Seharusnya</span><span>IAS Hitung</span><span>Keterangan</span></div>${chkRows}</div></div></section>`
    + summary
    + `${hist.length ? `<section class="card"><details><summary>Riwayat Rating Action (${hist.length})</summary><div class="tbl"><div class="thead hist"><span>Tanggal</span><span>Huruf</span><span>WAKIS</span><span>Keterangan</span></div>${hist.map((h) => `<div class="trow hist"><span>${fmtDate(h.date)}</span><span class="b">${esc(h.letter || '–')}</span><span class="num">${fmtNum(h.wakis)}</span><span class="m small">${esc(h.text)}</span></div>`).join('')}</div></details></section>` : ''}`;
}

function msciDetail(k, L, base) {
  const m2 = msciModel(P);
  const min = base.min ?? L.min, max = base.max ?? L.max;
  const per = iasPerPoint(k.weight, min, max);
  const gapAvg = k.industryAvg != null ? k.score - k.industryAvg : null;
  return `<div class="detail">
    <div class="tactical-strip">
      <span><b>Definisi:</b> ${esc(MSCI_KI[k.name] || k.name)}</span>
      ${k.industryAvg != null ? `<span class="pill ${gapAvg >= 0 ? 'ok' : 'warn'}">Industri: ${k.industryAvg} (${signed(gapAvg)})</span>` : ''}
      ${per != null ? `<span class="muted small">· +1 poin isu = <b>+${per.toFixed(2)} IAS</b></span>` : ''}
    </div>
    <div class="recs"><div class="k">Aksi Prioritas</div><p>${esc(msciRec(k.name))}</p></div>
    ${(m2.srSignals[k.name] || []).length ? `<div class="recs"><div class="k">Sinyal dari SR ${m2.srNew}</div><ul>${m2.srSignals[k.name].map((x) => `<li class="${x.dir === 'up' ? 'good' : x.dir === 'down' ? 'bad' : ''}">${esc(x.text)}</li>`).join('')}</ul></div>` : ''}
    ${(k.notes || []).length ? `<div class="recs"><div class="k">Catatan MSCI</div><ul>${k.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
  </div>`;
}

function tabGap() {
  const all = gapList(P);
  const acc = accuracy(P);
  if (!all.length && !acc.length) return emptyState('Belum ada data untuk dianalisis', 'Unggah laporan rating dan Sustainability Report terlebih dahulu.');
  const sub = ui.gapTab || 'sus';
  const seg = `<div class="seg" role="tablist" aria-label="Lembaga rating">${[['sus', 'Sustainalytics'], ['msci', 'MSCI']].map(([k, l]) => `<button role="tab" aria-selected="${sub === k}" class="${sub === k ? 'on' : ''}" data-act="gap-tab" data-v="${k}">${l} <span class="cnt">${all.filter((g) => g.provider === (k === 'sus' ? 'Sustainalytics' : 'MSCI')).length}</span></button>`).join('')}</div>`;
  const accRows = (prov) => acc.filter((a) => a.provider === prov);
  const accCard = (prov) => accRows(prov).length ? `<section class="card"><h2>Akurasi Proyeksi ${prov}</h2><div class="tbl"><div class="thead acc"><span>Lembaga</span><span>Periode</span><span>Proyeksi</span><span>Aktual</span><span>Selisih</span><span>Status</span></div>${accRows(prov).map((a) => `<div class="trow acc"><span>${a.provider}</span><span>${esc(a.year)}</span><span class="num">${esc(a.projected)}</span><span class="num">${esc(a.actual)}</span><span class="num">${signed(a.diff, 2)}</span><span>${a.inRange ? pill('ok', 'Akurat') : pill('warn', 'Melenceng')}</span></div>`).join('')}</div></section>` : '';
  return seg + (sub === 'msci' ? gapMsci(all.filter((g) => g.provider === 'MSCI')) + accCard('MSCI') : gapSus(all.filter((g) => g.provider === 'Sustainalytics')) + accCard('Sustainalytics'));
}

const PRIO_CLS = { Tinggi: 'warn', 'Quick win': 'ok', Sedang: 'neutral', Rendah: 'neutral' };

function gapSus(list) {
  if (!list.length) return emptyState('Belum ada data Sustainalytics', 'Unggah laporan Sustainalytics untuk melihat prioritas aksi.');
  const s = susModel(P);
  const rows = list.map((g) => `<div class="trow gap"><span>${pill(PRIO_CLS[g.priority], g.priority)}</span><span class="b">${esc(g.name)}<br><span class="muted small">${esc(g.meis.join(', '))}</span></span><span class="num b">${esc(g.raw.join(', '))}</span><span class="m small">${esc(g.reason || '–')}</span><span class="small ${g.signal ? (g.signal.dir === 'up' ? 'good' : g.signal.dir === 'down' ? 'bad' : 'm') : 'muted'}">${g.signal ? esc(g.signal.text) : '–'}</span><span class="b num">${g.potential != null ? signed(g.potential, 2) : '–'}</span><span class="small">${esc(g.rec)}</span></div>`).join('');
  return `<section class="card"><div class="card-head"><div><h2>Prioritas Aksi Sustainalytics · ${s.latest ? s.latest.editionYear : ''}</h2><div class="muted small">Diurutkan berdasarkan dampak penurunan skor risiko terbesar.</div></div></div>
    <div class="scroll"><div class="tbl" style="min-width:1040px"><div class="thead gap"><span>Prioritas</span><span>Indikator</span><span>Skor</span><span>Temuan</span><span>Sinyal SR</span><span>Potensi</span><span>Rekomendasi Aksi</span></div>${rows}</div></div></section>`;
}

function gapMsci(list) {
  if (!list.length) return emptyState('Belum ada data MSCI', 'Unggah laporan MSCI untuk melihat prioritas aksi.');
  const m = msciModel(P);
  const rows = list.map((g) => `<div class="trow gapm"><span>${pill(PRIO_CLS[g.priority], g.priority)}</span><span class="b">${esc(g.name)}</span><span class="m num">${g.weight != null ? fmtNum(g.weight, 0) + '%' : 'sub'}</span><span class="b num">${fmtNum(g.score)}</span>
    <span>${g.delta == null || Math.abs(g.delta) < 0.05 ? '<span class="lbl na">–</span>' : g.delta > 0 ? `<span class="lbl up">▲ ${signed(g.delta)}</span>` : `<span class="lbl down">▼ ${signed(g.delta)}</span>`}</span>
    <span class="num">${g.industryAvg != null ? `${fmtNum(g.industryAvg)} <span class="${g.gapAvg < 0 ? 'bad' : 'good'} small">(${signed(g.gapAvg)})</span>` : '–'}</span>
    <span class="m small">${g.perPoint != null ? `+${g.perPoint.toFixed(2)} IAS/poin${g.gainToAvg ? `<br><b class="good">+${g.gainToAvg.toFixed(2)}</b> ke rata-rata` : ''}` : 'via Governance'}</span>
    <span class="m small">${[...g.notes.map((n) => `• ${esc(n)}`), ...g.justification.map((t) => esc(t))].join('<br>') || '–'}</span><span class="small">${esc(g.rec)}</span></div>`).join('');
  return `<section class="card"><div class="card-head"><div><h2>Prioritas Aksi MSCI · ${esc(m.latest.letter || '–')}</h2><div class="muted small">Fokus pada isu berbobot besar yang masih di bawah rata-rata industri.</div></div></div>
    <div class="scroll"><div class="tbl" style="min-width:1060px"><div class="thead gapm"><span>Prioritas</span><span>Key Issue</span><span>Bobot</span><span>Skor</span><span>Tren</span><span>Industri</span><span>Dampak IAS</span><span>Catatan</span><span>Rekomendasi Aksi</span></div>${rows}</div></div></section>`;
}

// ---------------------------------------------------------------- dokumen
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
  return `<section class="latest" aria-label="Ringkasan dokumen aktif">
    ${L.sus ? item('Sustainalytics · Update Terakhir', fmtDate(L.sus.update), `Edisi ${L.sus.edition} · Basis data FY${L.sus.fy}`) : item('Sustainalytics', 'Belum ada', 'Unggah PDF di menu Dokumen')}
    ${L.msci ? item('MSCI · Update Terakhir', L.msci.update ? fmtDate(L.msci.update) : '–', `Rating ${esc(L.msci.letter || '–')} (${fmtDate(L.msci.action)}) · Basis FY${L.msci.fy || '–'}`) : item('MSCI', 'Belum ada', 'Unggah PDF di menu Dokumen')}
    ${item('Sustainability Report', L.sr ? `SR ${L.sr}` : 'Belum ada', L.sr ? `Data Kinerja FY${L.sr}` : 'Unggah SR di menu Dokumen')}
  </section>`;
}

function docStatus(d, latest) {
  if (d.provider === 'unknown') return ['warn', 'Tidak relevan'];
  if (d.provider === 'methodology') return ['neutral', 'Referensi'];
  if (d.provider === 'sr') return years(P.sr).pop() === d.year ? ['ok', 'Terbaru'] : ['neutral', 'Pembanding'];
  const top = d.provider === 'sustainalytics' ? latest.sus && latest.sus.doc : latest.msci && latest.msci.doc;
  return top && top.name === d.name ? ['ok', 'Terbaru'] : ['neutral', 'Arsip'];
}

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
  const batch = ui.batch.map((b) => `<div class="drow"><span class="fname">${esc(b.name)}</span><span>${esc(b.label || '…')}</span><span>${esc(b.yearText || '')}</span><span class="${b.state === 'error' || b.state === 'dup' ? 'bad' : b.state === 'ok' ? 'good' : 'muted'}">${esc(b.status)}</span></div>${b.notes && b.notes.length ? `<div class="dnotes">${b.notes.map(esc).join('<br>')}</div>` : ''}`).join('');
  return `<div class="page-head"><h1>Dokumen Sumber</h1><span class="muted small">Semua file diproses lokal di browser Anda.</span></div>
    ${latestStrip()}
    <div class="row">
      <section class="grow">
        <label class="drop" id="drop" tabindex="0">${icon('upload')}<b>Unggah Dokumen PDF</b><span class="muted small">Laporan Sustainalytics, MSCI, atau Sustainability Report (deteksi otomatis).</span><span class="link">Pilih File PDF</span><input type="file" id="file" accept="application/pdf" multiple hidden></label>
        ${ui.batch.length ? `<div class="card tight"><div class="drow head"><span>File</span><span>Jenis</span><span>Tahun</span><span>Status</span></div>${batch}</div>` : ''}
      </section>
      <section class="card side">${coverage()}</section>
    </div>
    ${extractionCheck()}
    ${docsTable()}`;
}

function docsTable() {
  const latest = latestReports();
  const docs = Object.entries(P.docs).map(([h, d]) => [h, docInfo(d)]).sort((a, b) => (b[1].updateDate || b[1].addedAt || '').localeCompare(a[1].updateDate || a[1].addedAt || ''));
  const irrelevant = docs.filter(([, d]) => d.provider === 'unknown').length;
  return `<section class="card"><div class="card-head"><div><h2>Daftar Dokumen</h2></div>${irrelevant ? `<button class="btn sm danger" data-act="del-irrelevant">Hapus ${irrelevant} Tidak Relevan</button>` : ''}</div>
    ${docs.length ? `<div class="scroll"><div class="tbl" style="min-width:860px"><div class="thead docs"><span>File</span><span>Jenis</span><span>Update</span><span>Tanggal Rating</span><span>Status</span><span></span></div>${docs.map(([h, d]) => { const st = docStatus(d, latest); return `<div class="trow docs"><span class="fname">${esc(d.name)}</span><span>${esc(d.label || d.type)}</span><span class="b">${d.updateDate ? fmtDate(d.updateDate) : d.provider === 'sr' ? `FY${d.year}` : '–'}</span><span class="m">${d.ratingDate ? fmtDate(d.ratingDate) : '–'}</span><span>${pill(st[0], st[1])}</span><button class="btn sm ghost" data-act="del-doc" data-v="${h}">Hapus</button></div>`; }).join('')}</div></div>` : '<p class="muted">Belum ada dokumen.</p>'}</section>`;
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
  return `<h2>Kelengkapan Data</h2><p class="muted small">Matriks ketersediaan laporan per tahun.</p>
    ${all.length ? `<div class="covgrid" style="grid-template-columns:1.6fr repeat(${all.length},minmax(0,1fr))"><span></span>${all.map((y) => `<span class="muted small c">${y}</span>`).join('')}
    ${row('Sustainability Report', (y) => (P.sr[y] ? cell('yes', 'Ada') : cell('no', '–')))}
    ${row('Sustainalytics', (y) => (P.sus[y] ? (P.sus[y].summaryOnly ? `<span class="cov yes">Ada*</span>` : cell('yes', 'Ada')) : s.latest && y === s.targetYear && s.hasProjection ? `<span class="cov proj-s">Proy.</span>` : cell('no', '–')))}
    ${row('MSCI', (y) => { const n = byDate(P.msci).filter((a) => a.date.startsWith(String(y))); return n.length ? `<span class="cov yes">${esc(n[n.length - 1].letter || '?')}</span>` : byDate(P.msciUpdates).some((u) => u.date.startsWith(String(y))) ? cell('proj-m', 'Ind.') : cell('no', '–'); })}</div>` : '<p class="muted">Belum ada data.</p>'}`;
}

function extractionCheck() {
  const susYears = years(P.sus);
  const susRows = susYears.map((y) => {
    const e = P.sus[y];
    return `<div class="trow ex"><span class="b">${y}</span>
      ${inp(`sus.${y}.score`, e.score, 'Risk score')}${inp(`sus.${y}.exposure.score`, e.exposure && e.exposure.score, 'Exposure')}${inp(`sus.${y}.management.score`, e.management && e.management.score, 'Management')}${inp(`sus.${y}.dataFY`, e.dataFY, 'FY', 1)}
      <span class="muted small">${esc(e.source || 'PDF')}</span><button class="btn sm ghost" data-act="del-sus" data-v="${y}">Hapus</button></div>`;
  }).join('');
  const msciList = [...byDate(P.msci).map((e) => ({ e, store: 'msci' })), ...byDate(P.msciUpdates).map((e) => ({ e, store: 'msciUpdates' }))].sort((x, y) => x.e.date.localeCompare(y.e.date));
  const msciRows = msciList.map(({ e, store }) => {
    const key = `${store}.${e.date}`;
    return `<div class="trow exm"><span class="b">${store === 'msci' ? 'Action' : 'Update'}<br><span class="muted small">${esc(e.date)}</span></span>
      <label class="fld"><select data-bind="field" data-path="${key}.letter" data-type="text"><option value="">–</option>${LETTERS.slice().reverse().map((l) => `<option ${e.letter === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${inp(`${key}.ias`, e.ias, 'IAS')}${inp(`${key}.wakis`, e.wakis, 'WAKIS')}${inp(`${key}.min`, e.min, 'Min')}${inp(`${key}.max`, e.max, 'Max')}
      <span class="muted small">${esc(e.source || '')}</span><button class="btn sm ghost" data-act="del-msci" data-store="${store}" data-v="${esc(e.date)}">Hapus</button></div>`;
  }).join('');
  return `<section class="card"><div class="card-head"><div><h2>Koreksi &amp; Input Manual Data</h2><div class="muted small">Klik bagian di bawah untuk membuka tabel koreksi atau input manual.</div></div><div class="form-row"><button class="btn sm" data-act="add-sus">+ Sustainalytics</button><button class="btn sm" data-act="add-msci">+ MSCI</button></div></div>
    <details class="fold-card"><summary>Data Sustainalytics (${susYears.length} edisi)</summary><div class="fold-body">${susRows ? `<div class="scroll"><div class="tbl" style="min-width:780px"><div class="thead ex"><span>Tahun</span><span>Risk Score</span><span>Exposure</span><span>Management</span><span>Data FY</span><span>Sumber</span><span></span></div>${susRows}</div></div>` : '<p class="muted small">Belum ada data.</p>'}</div></details>
    <details class="fold-card"><summary>Data MSCI (${msciList.length} riwayat)</summary><div class="fold-body">${msciRows ? `<div class="scroll"><div class="tbl" style="min-width:860px"><div class="thead exm"><span>Tanggal</span><span>Huruf</span><span>IAS</span><span>WAKIS</span><span>Min</span><span>Max</span><span>Sumber</span><span></span></div>${msciRows}</div></div>` : '<p class="muted small">Belum ada data.</p>'}</div></details>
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
  const to = Math.max(now + 3, ...(ys.length ? ys : [now]));
  const rows = Array.from({ length: to - from + 1 }, (_, i) => from + i).map((y) => {
    const t = P.targets.msci[y] || '';
    const ts = P.targets.sus[y] ?? '';
    return `<div class="trow tgt"><span class="b">${y}</span>
      <label class="fld"><select data-bind="target-msci" data-v="${y}"><option value="">–</option>${LETTERS.slice().reverse().map((l) => `<option ${t === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <span class="muted small">${t ? `IAS ≥ ${minScoreOf(t).toFixed(2)}` : ''}</span>
      <label class="fld"><input type="number" step="0.1" min="0" value="${ts}" placeholder="Skor maks." data-bind="target-sus" data-v="${y}"></label>
      <span class="muted small">${ts !== '' ? scoreCategory(+ts) : ''}</span></div>`;
  }).join('');
  const ev = P.events.slice().sort((a, b) => a.year - b.year).map((e) => `<div class="trow evt"><span>${e.year}</span><span>${esc(e.provider)}</span><span>${esc(e.text)}</span><span>${pill(e.source === 'Manual' ? 'neutral' : 'info', e.source)}</span><button class="btn sm ghost" data-act="del-event" data-v="${esc(e.id)}">Hapus</button></div>`).join('');
  return `<div class="page-head"><h1>Target KPI &amp; Kejadian Material</h1></div>
    <section class="card"><h2>Target Tahunan</h2>
      <div class="scroll"><div class="tbl" style="min-width:600px"><div class="thead tgt"><span>Tahun</span><span>Target MSCI</span><span>Batas IAS</span><span>Target Sustainalytics</span><span>Kategori</span></div>${rows}</div></div></section>
    <section class="card"><h2>Kejadian Material / Kontroversi</h2>
      <div class="form-row"><label class="fld"><span>Tahun</span><input type="number" id="ev-year" value="${now}"></label><label class="fld"><span>Lembaga</span><select id="ev-prov"><option>Sustainalytics</option><option>MSCI</option></select></label><label class="fld grow"><span>Kejadian</span><input id="ev-text" placeholder="Contoh: Kebijakan dekarbonisasi baru"></label><button class="btn" data-act="add-event">Tambah</button></div>
      ${ev ? `<div class="tbl"><div class="thead evt"><span>Tahun</span><span>Lembaga</span><span>Kejadian</span><span>Sumber</span><span></span></div>${ev}</div>` : '<p class="muted small">Belum ada kejadian material.</p>'}</section>`;
}

// ---------------------------------------------------------------- pengaturan
function viewSettings() {
  return `<div class="page-head"><h1>Pengaturan</h1></div>
    <section class="card"><h2>Profil Perusahaan</h2><div class="form-row"><label class="fld grow"><span>Nama Perusahaan</span><input value="${esc(P.settings.company)}" data-bind="company"></label><label class="fld grow"><span>Situs Web</span><input value="${esc(P.settings.website)}" data-bind="website"></label></div></section>
    <section class="card"><h2>Cadangan Data Proyek</h2><p class="muted small">Simpan atau pulihkan data proyek dalam format JSON.</p>
      <div class="form-row"><button class="btn primary" data-act="export-project">Ekspor Proyek (.json)</button><label class="btn">Impor Proyek<input type="file" id="import" accept="application/json" hidden></label><button class="btn danger" data-act="reset">Hapus Semua Data</button></div>
      <p class="muted small">Terakhir disimpan: ${P.updatedAt ? new Date(P.updatedAt).toLocaleString('id-ID') : '–'}</p></section>`;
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
      if (P.docs[hash] || seen.has(hash)) { Object.assign(b, { status: 'Duplikat', state: 'dup', label: P.docs[hash] ? P.docs[hash].label : 'File sama' }); render(); continue; }
      seen.add(hash);
      b.status = 'Membaca PDF…'; render();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
      const pages = await extractPages(doc, (d, t) => { if (d % 10 === 0 || d === t) { b.status = `Halaman ${d}/${t}`; render(); } });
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
    if (P.sus[y] && !P.sus[y].summaryOnly && !confirm(`Data Sustainalytics ${y} sudah ada. Ganti?`)) { Object.assign(b, { status: 'Dibatalkan', state: 'dup', label: 'Sustainalytics' }); return; }
    P.sus[y] = Object.assign({}, r, { source: `Laporan PDF (${name})` });
    for (const h of r.history || []) {
      if (h.year !== y && (!P.sus[h.year] || P.sus[h.year].summaryOnly)) P.sus[h.year] = { editionYear: h.year, score: h.score, category: scoreCategory(h.score), exposure: { score: h.exposure }, management: { score: h.management }, summaryOnly: true, dataFY: r.dataFY != null ? r.dataFY - (y - h.year) : null, source: `Ringkasan ${y}` };
    }
    for (const mei of r.meis) for (const ev of mei.riskEvents || []) {
      if (['Significant', 'High', 'Severe'].includes(ev.category) && !P.events.some((e) => e.text.includes(ev.name) && +e.year === y)) P.events.push({ id: crypto.randomUUID(), year: y, provider: 'Sustainalytics', text: `${ev.name}: ${ev.category}`, source: 'Laporan Sustainalytics', docHash: hash });
    }
    Object.assign(doc, { label: `Sustainalytics ${y}`, year: y, provider: 'sustainalytics', updateDate: r.lastUpdate, ratingDate: r.fullUpdate });
    Object.assign(b, { label: `Sustainalytics ${y}`, yearText: `FY${r.dataFY}`, status: `Terbaca (${r.meis.length} MEI)`, state: 'ok' });
  } else if (r.type === 'msci') {
    const src = `Laporan PDF (${name})`;
    const upd = r.updateDate || r.ratingDate;
    for (const snap of [r.prior, r.last]) {
      if (!snap || !snap.date) continue;
      const old = P.msci[snap.date];
      if (old && old.fromUpdate && old.fromUpdate > upd) continue;
      P.msci[snap.date] = Object.assign({}, old || {}, { date: snap.date, letter: snap.letter, ias: snap.ias, min: snap.min, max: snap.max, wakis: snap.wakis, keyIssues: snap.keyIssues, source: src, fromUpdate: upd }, snap === r.last && r.dataFY ? { dataFY: r.dataFY } : {});
    }
    if (r.last && r.last.date && r.summary) P.msci[r.last.date].summary = r.summary;
    if (r.update && r.update.date) {
      P.msciUpdates[r.update.date] = Object.assign({}, r.update, { ratingDate: r.ratingDate, modelVersion: r.modelVersion, dataFY: r.dataFY, source: src });
    }
    for (const h of r.history || []) if (!P.msciHistory.some((x) => x.date === h.date && x.label === h.label)) P.msciHistory.push(Object.assign({ src: name }, h));
    P.msciHistory.sort((x, y) => x.date.localeCompare(y.date));
    for (const h of (r.history || []).filter((x) => x.kind === 'action' && x.letter && !P.msci[x.date])) P.msci[h.date] = { date: h.date, letter: h.letter, ias: null, wakis: h.wakis, keyIssues: [], source: `Riwayat ${src}`, fromUpdate: upd };
    for (const c of r.controversies || []) {
      const text = `Kontroversi ${c.assessment}: ${c.headline}`;
      if (!P.events.some((e) => e.provider === 'MSCI' && e.text === text)) P.events.push({ id: crypto.randomUUID(), year: c.year, provider: 'MSCI', text, source: 'Laporan MSCI', docHash: hash });
    }
    Object.assign(doc, { label: `MSCI · update ${upd || '-'}`, year: r.year, provider: 'msci', updateDate: r.updateDate, ratingDate: r.ratingDate });
    Object.assign(b, { label: `MSCI ESG Ratings`, yearText: r.last ? `${r.last.letter || '?'}` : '', status: 'Terbaca', state: 'ok' });
  } else if (r.type === 'sr') {
    const y = r.year;
    if (!y) throw new Error('Tahun SR tidak terbaca');
    P.sr[y] = { year: y, pageCount: r.pageCount, metrics: r.metrics, name };
    await idbPut(`sr:${y}`, pages.map((l) => l.slice()));
    ui.srTexts[y] = pages;
    Object.assign(doc, { label: `Sustainability Report ${y}`, year: y, provider: 'sr' });
    Object.assign(b, { label: `Sustainability Report`, yearText: `FY${y}`, status: 'Terbaca', state: 'ok' });
  } else if (r.type === 'methodology') {
    P.methodology[r.provider] = { label: r.label, version: r.version, name };
    Object.assign(doc, { label: `${r.label} ${r.version || ''}`.trim(), provider: 'methodology', methodologyOf: r.provider });
    Object.assign(b, { label: `${r.label}`, yearText: '–', status: 'Referensi', state: 'ok' });
  } else {
    Object.assign(doc, { label: 'Tidak dikenali', provider: 'unknown' });
    Object.assign(b, { label: 'Tidak dikenali', status: 'Format tidak didukung', state: 'error' });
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
  if (!e.target.closest('#help-popover') && !e.target.closest('[data-act="help"]') && ui.helpKey) {
    ui.helpKey = null; ui.helpAnchor = null; render();
  }
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act, v = t.dataset.v;
  if (act === 'help') {
    e.stopPropagation();
    if (ui.helpKey === v && ui.helpAnchor === t) { ui.helpKey = null; ui.helpAnchor = null; }
    else { ui.helpKey = v; ui.helpAnchor = t; }
    render();
    return;
  }
  else if (act === 'close-help') { ui.helpKey = null; ui.helpAnchor = null; render(); return; }
  else if (act === 'tab') { ui.tab = v; render(); }
  else if (act === 'gap-tab') { ui.gapTab = v; render(); }
  else if (act === 'open-sus') { ui.openSus = ui.openSus === v ? null : v; render(); }
  else if (act === 'open-msci') { ui.openMsci = ui.openMsci === v ? null : v; render(); }
  else if (act === 'excel') { try { await exportExcel(P); toast('Laporan Excel dibuat.'); } catch (err) { toast('Gagal: ' + err.message); } }
  else if (act === 'export-project') { exportProjectFile(P); }
  else if (act === 'reset') { if (confirm('Hapus semua data proyek?')) { P = await resetProject(); ui.srTexts = {}; ui.batch = []; render(); } }
  else if (act === 'add-sus') {
    const y = +prompt('Tahun rating Sustainalytics:', String(new Date().getFullYear() - 2));
    if (!y) return;
    const score = parseFloat(prompt(`Risk score ${y}:`, ''));
    P.sus[y] = Object.assign(P.sus[y] || {}, { editionYear: y, score: isNaN(score) ? null : score, category: scoreCategory(score), summaryOnly: true, source: 'Manual' });
    persist(); render();
  } else if (act === 'add-msci') {
    const d = prompt('Tanggal rating action (YYYY-MM-DD):', `${new Date().getFullYear()}-01-01`);
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) { if (d) toast('Format harus YYYY-MM-DD.'); return; }
    P.msci[d] = P.msci[d] || { date: d, letter: '', ias: null, wakis: null, min: null, max: null, keyIssues: [], source: 'Manual' };
    persist(); render();
  } else if (act === 'del-sus') { if (confirm(`Hapus Sustainalytics ${v}?`)) { delete P.sus[v]; persist(); render(); } }
  else if (act === 'del-msci') { if (confirm(`Hapus MSCI ${v}?`)) { delete P[t.dataset.store || 'msci'][v]; persist(); render(); } }
  else if (act === 'del-doc') {
    const d = P.docs[v];
    if (!d || !confirm(`Hapus "${d.name}"?`)) return;
    deleteDoc(v); persist(); toast('Dokumen dihapus.');
  } else if (act === 'del-irrelevant') {
    const list = Object.entries(P.docs).filter(([, d]) => docInfo(d).provider === 'unknown');
    list.forEach(([h]) => deleteDoc(h));
    persist(); toast(`${list.length} dokumen dihapus.`);
  } else if (act === 'add-event') {
    const text = document.getElementById('ev-text').value.trim();
    if (!text) return;
    P.events.push({ id: crypto.randomUUID(), year: +document.getElementById('ev-year').value, provider: document.getElementById('ev-prov').value, text, source: 'Manual' });
    persist(); render();
  } else if (act === 'del-event') { P.events = P.events.filter((x) => x.id !== v); persist(); render(); }
});

document.addEventListener('mouseover', (e) => {
  const btn = e.target.closest('[data-act="help"]');
  if (btn && (ui.helpKey !== btn.dataset.v || ui.helpAnchor !== btn)) {
    ui.helpKey = btn.dataset.v;
    ui.helpAnchor = btn;
    render();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.helpKey) { ui.helpKey = null; ui.helpAnchor = null; render(); }
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'file') { handleFiles(t.files); t.value = ''; return; }
  if (t.id === 'import') {
    try { P = await importProjectFile(t.files[0]); saveProject(P); await loadTexts(); toast('Proyek dimuat.'); render(); } catch (err) { toast(err.message); }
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
  }
  persist();
  render();
});

app.addEventListener('dragover', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
app.addEventListener('dragleave', (e) => { const d = e.target.closest('#drop'); if (d) d.classList.remove('over'); });
app.addEventListener('drop', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.remove('over'); handleFiles(e.dataTransfer.files); } });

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
  } catch (e) {}
}

saveProject(P);
route();
Promise.all([loadTexts(), loadWebsite()]).then(render);
