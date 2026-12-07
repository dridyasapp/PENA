// ESG Rating Analyzer — Navigasi Ringkas, Repositori Dokumen, Pop-Up Anti-Kedip & Prioritas Aksi Detail Editor.
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';
import { extractPages, sha256 } from './pdf-text.js?v=2.4';
import { analyzeDocument } from './parsers/detect.js?v=2.5.2';
import { loadProject, saveProject, resetProject, exportProjectFile, importProjectFile, idbPut, idbGet, idbDel, download } from './store.js?v=2.4.6';
import { susModel, msciModel, recommendationFor, snapshotProjections, years, targetStatusSus, targetStatusMsci, msciRec, byDate, resolveSusPartial } from './model.js?v=2.4.10';
import { trendChart } from './charts.js?v=2.4.12';
import { exportExcel } from './excel.js?v=2.5.2';
import { buildSustainalyticsPpt, buildMsciPpt } from './ppt.js?v=2.5.2';
import { extractSrMetrics, compareSr, srSentence, matchRating, fmtN, fmtPct } from './engine/sr-metrics.js?v=2.5';
import { fyValues, whichSource, metricIdsFor, srScale } from './engine/fy-data.js?v=2.5';
import { scoreCategory } from './engine/sustainalytics.js?v=2.4.8';
import { LETTERS, letterFromIas, minScoreOf, THRESHOLDS, letterIndex, iasPerPoint } from './engine/msci.js?v=2.4';
import { SUS_MEI, MSCI_KI } from './data/dictionary.js?v=2.4.5';
import { addSnapshots, listSnapshots, diffSnapshots, seedSnapshots, removeSnapshotsOfDoc, normalizeSnapshots, comparePair, hasDetail, snapshotOfDoc, setSnapshotKind, setSnapshotDate } from './engine/snapshots.js?v=2.5.2';
import { renderPriorityTab, buildSusLonglist, buildMsciLonglist, getTrack, setTrack, MSCI_SUB_CATALOG } from './longlist.js?v=2.4.10';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

let P = loadProject();
if (!P.actionTracker) P.actionTracker = {};
if (seedSnapshots(P)) saveProject(P);
normalizeSnapshots(P);

const ui = {
  route: 'dashboard',
  tab: 'sus',
  gapTab: 'sus',
  editIndicatorId: null,
  aspectFilter: 'all',
  progFilter: 'all',
  cfgTab: 'docs',
  openSus: null,
  openMsci: null,
  susFilter: 'weak',
  msciFilter: 'all',
  batch: [],
  busy: false,
  srTexts: {},
  web: null,
  toast: null,
  cmp: { sustainalytics: null, msci: null }, // mode pembanding: 'full' | 'prev' (null = otomatis)
  uploadNotes: []
};
const app = document.getElementById('app');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (x, d = 1) => (x == null || x === '' || isNaN(x) ? '–' : (+x).toFixed(d));
const signed = (x, d = 1) => (x == null || isNaN(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d));
const persist = () => { snapshotProjections(P); saveProject(P); };

const HELP_TOPICS = {
  'sus-score': {
    title: 'ESG Risk Score (Sustainalytics)',
    body: `<p>Mengukur besarnya risiko ESG perusahaan yang belum terkelola. <b>Semakin rendah angkanya, semakin baik.</b></p>
           <div class="sym-list">
             <div class="sym-item"><span class="sym-badge" style="color:#047857">0–10</span><div><b>Negligible:</b> Risiko sangat kecil.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#059669">10–20</span><div><b>Low:</b> Risiko rendah, pengelolaan kuat.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#D97706">20–30</span><div><b>Medium:</b> Risiko moderat.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#DC2626">30–40</span><div><b>High:</b> Paparan tinggi, perlu mitigasi segera.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#991B1B">40+</span><div><b>Severe:</b> Risiko sangat tinggi.</div></div>
           </div>`
  },
  'sus-proj': {
    title: 'Cara Hitung Proyeksi Sustainalytics',
    body: `<p>Estimasi skor edisi berikutnya berdasarkan bukti kebijakan dan data terbaru dari <b>Sustainability Report (SR)</b> atau angka pada kolom <b>Simulasi</b>.</p>
           <p>Rentang angka (optimis–pesimis) mencerminkan potensi penurunan risiko jika indikator dengan sinyal positif diakui penilai.</p>`
  },
  'sus-exp-mgmt': {
    title: 'Exposure vs Management',
    body: `<p><b>Exposure (Paparan):</b> Seberapa besar risiko ESG melekat pada sektor bisnis perusahaan.</p>
           <p><b>Management (Pengelolaan):</b> Seberapa kuat program perusahaan meredam risiko tersebut (0–100, makin tinggi makin baik).</p>`
  },
  'sus-formula': {
    title: 'Rumus Unmanaged Risk (MEI)',
    body: `<p><b>Unmanaged Risk = Exposure × (1 − MRF × Management%)</b></p>
           <p>MRF (<i>Manageable Risk Factor</i>) adalah porsi risiko yang dapat dikendalikan manajemen. Total seluruh Unmanaged Risk = <b>ESG Risk Score</b>.</p>`
  },
  'skor-indikator': {
    title: 'Skala Skor Indikator (0–100)',
    body: `<div class="sym-list">
             <div class="sym-item"><span class="sym-badge" style="color:#059669">75–100</span><div><b>Optimal:</b> Kebijakan &amp; audit memenuhi standar terbaik.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#2563EB">40–74</span><div><b>Cukup:</b> Program berjalan namun cakupan belum penuh.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#DC2626">0–39</span><div><b>Rendah:</b> Kesenjangan besar; prioritas perbaikan utama.</div></div>
           </div>`
  },
  'gap-4-aspect': {
    title: '4 Kategori Gap Rating ESG',
    body: `<div class="sym-list">
             <div class="sym-item"><span class="sym-badge" style="color:#6B21A8">Kebijakan</span><div>Penetapan/perluasan komitmen tertulis, standar tata kelola, &amp; aturan grup.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#075985">Program</span><div>Target terukur, kajian risiko, audit berkala, &amp; inisiatif sistem baru.</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#92400E">Implementasi</span><div>Kinerja aktual lapangan (intensitas emisi, SOx/NOx, K3, komposisi dewan).</div></div>
             <div class="sym-item"><span class="sym-badge" style="color:#166534">Pengungkapan</span><div>Publikasi data, cakupan sertifikasi, &amp; verifikasi pihak ketiga di SR/web.</div></div>
           </div>`
  },
  'msci-rating': {
    title: 'Huruf Rating & IAS MSCI',
    body: `<p>MSCI menilai perusahaan dari <b>CCC</b> (terendah) hingga <b>AAA</b> (tertinggi).</p>
           <p><b>IAS (Industry-Adjusted Score, 0–10)</b> adalah skor akhir setelah nilai isu perusahaan dibandingkan dengan kompetitor sejenis di industri yang sama.</p>`
  },
  'ias-wakis': {
    title: 'Kenapa Proyeksi Bisa Beda dari Rating Resmi?',
    body: `<p><b>WAKIS</b> (rata-rata skor isu) diperbarui MSCI setiap bulan secara dinamis, sedangkan <b>Huruf Rating &amp; IAS resmi</b> hanya dikunci saat <i>Rating Action</i> tahunan.</p>
           <p>Jika WAKIS terbaru naik melewati batas industri, skor indikatif memproyeksikan kenaikan huruf pada evaluasi resmi berikutnya.</p>`
  },
  'margin-msci': {
    title: 'Jarak ke Batas Perubahan Huruf',
    body: `<p><b>Kotak Merah (Kiri):</b> Jarak poin IAS sebelum rating turun ke huruf di bawahnya.</p>
           <p><b>Kotak Hijau (Kanan):</b> Tambahan poin IAS yang dibutuhkan agar rating naik ke huruf di atasnya.</p>`
  },
  'msci-reconcile': {
    title: 'Sinkronisasi Skor IAS vs Huruf',
    body: `<p>Mengecek kesesuaian huruf rating di laporan dengan rumus metodologi MSCI (Exhibit 2, buffer ±0,1). Status <i>Ada selisih update</i> muncul jika WAKIS terbaru sudah bergeser melampaui batas huruf lama.</p>`
  },
  'exposure-panel': {
    title: 'Risk Exposure',
    body: `<p><b>Sustainalytics</b></p><ul>
      <li><b>Exposure</b>: besar risiko bawaan isu itu bagi perusahaan (subindustri × beta). Naik = memburuk.</li>
      <li><b>Beta</b>: penyesuaian exposure perusahaan terhadap rata-rata subindustri.</li>
      <li><b>Tidak dapat dikelola</b> = Exposure × (1 − MRF): risiko yang tidak bisa diturunkan lewat kebijakan atau program.</li>
      <li><b>Celah manajemen</b>: risiko yang sebenarnya bisa dikelola tetapi belum. Ini yang bisa diperbaiki perusahaan.</li>
      <li>ESG Risk Score = Tidak dapat dikelola + Celah manajemen.</li>
      <li><b>Subindustri</b>: exposure rata-rata subindustri untuk isu itu (sebelum beta perusahaan). <b>Rata-rata peer</b>: rata-rata exposure 4 perusahaan di tabel Peers Comparison (nama dan angka di tooltip).</li></ul>
      <p><b>MSCI</b></p><ul>
      <li><b>Exposure</b> (0–10): keterpaparan dari segmen bisnis dan lokasi geografis (rinci di tooltip). Naik = memburuk.</li>
      <li><b>Management</b> (0–10): kualitas pengelolaan. Skor key issue turun bila exposure naik tanpa kenaikan management.</li>
      <li><b>Rata-rata industri</b>: rata-rata skor key issue industri (bukan exposure; MSCI tidak menerbitkan rata-rata exposure). <b>Kuartil vs peer</b>: ●●●● = kuartil atas, ● = kuartil bawah, dibanding 5 peer (rincian di tooltip).</li></ul>`
  },
  'data-fy': {
    title: 'Data FY',
    body: `<p>Tahun data (FY) yang dipakai lembaga rating untuk indikator ini, beserta angkanya.</p>
      <ul><li><b>Lembaga / MSCI</b>: angka yang dikutip lembaga rating.</li>
      <li><b>SR 2025, SR 2024</b>: angka FY yang sama di setiap SR. SR tahun berikutnya bisa menyajikan kembali angka tahun sebelumnya (tanda %), "asli" = angka di SR tahun itu.</li>
      <li><b>✓</b>: angka SR yang sama dengan angka lembaga rating, jadi terlihat SR mana yang dipakai.</li>
      <li><b>FY berikutnya</b>: angka tahun terbaru di SR, kemungkinan dipakai pada pembaruan rating berikutnya.</li></ul>
      <p>Laporan Tahunan (AR) akan ditambahkan sebagai sumber dengan cara yang sama.</p>`
  },
  'tindak-lanjut': {
    title: 'Simulasi vs Tindak Lanjut',
    body: `<p><b>Simulasi</b>: angka coba-coba, tidak disimpan sebagai fakta.</p>
      <p><b>Tindak lanjut ✓</b>: skor setelah tindak lanjut terlaksana, diisi di <b>Prioritas Aksi → Sunting</b>. Dampaknya dihitung sebagai angka pasti pada proyeksi dan menggantikan simulasi.</p>
      <p>Bila laporan rating baru sudah memuat skor yang sama atau lebih baik, isian ini otomatis tidak dipakai lagi (tertulis "Tercermin di laporan").</p>`
  },
  'sr-bukti': {
    title: 'Data Pendukung Sustainability Report',
    body: `<p>Aplikasi membaca baris tabel SR untuk metrik yang dipakai lembaga rating (LTIR, TRIR, FAR, fatalitas kontraktor, pengambilan air, emisi GRK, NOx, SOx).</p>
      <div class="sym-list">
        <div class="sym-item"><span class="sym-badge">%</span><div><b>Perubahan</b>: tahun terbaru dibanding tahun sebelumnya di SR terbaru.</div></div>
        <div class="sym-item"><span class="sym-badge">R</span><div><b>Penyajian kembali</b>: data tahun yang sama berbeda antara SR lama dan SR baru, beserta catatan alasannya.</div></div>
        <div class="sym-item"><span class="sym-badge">✓</span><div><b>Cocok</b>: rasio perubahan angka di laporan rating sama dengan rasio perubahan data SR, jadi sumber perubahan skor terkonfirmasi.</div></div>
      </div>
      <p>Angka dibaca otomatis; cek ulang di halaman SR yang tercantum sebelum dipakai di laporan resmi.</p>`
  },
  'mei-apa': {
    title: 'MEI, Indikator, dan Skor Sustainalytics',
    body: `<p><b>MEI (Material ESG Issue)</b> adalah isu ESG yang material untuk subindustri migas terintegrasi, misalnya K3 atau emisi. Tiap MEI punya:</p>
      <div class="sym-list">
        <div class="sym-item"><span class="sym-badge">E</span><div><b>Exposure</b>: besar risiko bawaan isu itu bagi perusahaan.</div></div>
        <div class="sym-item"><span class="sym-badge">M</span><div><b>Management</b> (0–100): seberapa baik risiko dikelola, dihitung dari indikator di dalam MEI.</div></div>
        <div class="sym-item"><span class="sym-badge">U</span><div><b>Unmanaged</b>: risiko yang belum terkelola. Makin kecil makin baik.</div></div>
      </div>
      <p><b>Indikator</b> adalah butir penilaian (skor 0–100) di dalam MEI, mis. "Contractor Fatalities". Satu indikator bisa dipakai di beberapa MEI dengan bobot berbeda.</p>
      <p><b>ESG Risk Score</b> = jumlah Unmanaged semua MEI. Jadi indikator turun → Management MEI turun → Unmanaged naik → skor total naik (memburuk).</p>`
  },
  'target': {
    title: 'Target',
    body: `<p>Target diatur di Pengaturan → Target KPI.</p>
           <p><b>Sustainalytics:</b> sesuai bila skor proyeksi ≤ target (makin rendah makin baik).</p>
           <p><b>MSCI:</b> sesuai bila skor (IAS) ≥ batas bawah huruf target.</p>`
  },
  'jarak': {
    title: 'Jarak ke Kategori Lain',
    body: `<p>Selisih skor ke batas kategori terdekat.</p>
           <p><b>Sustainalytics:</b> skor perlu <b>turun</b> untuk pindah ke kategori lebih baik (mis. Medium → Low di bawah 20).</p>
           <p><b>MSCI:</b> angka merah = sisa poin sebelum turun huruf; angka hijau = poin yang dibutuhkan untuk naik huruf.</p>`
  },
  'msci-subscore': {
    title: 'Skor Sub-Indikator MSCI',
    body: `<p><b>Skor 0–10</b> per praktik atau kinerja, diambil dari tabel <i>ESG Rating drill down</i>. Panah menunjukkan perubahan sejak rating action terakhir.</p>
           <p><b>Angka merah</b> adalah deduksi tata kelola (Board, Pay, Ownership, Accounting, Business Ethics). Makin mendekati 0, makin baik.</p>`
  },
  'snapshot': {
    title: 'Pembaruan Penuh vs Parsial',
    body: `<div class="sym-list">
      <div class="sym-item"><span class="sym-badge">●</span><div><b>Penuh:</b> tanggal laporan sama dengan tanggal full update (Sustainalytics) atau rating action (MSCI).</div></div>
      <div class="sym-item"><span class="sym-badge">○</span><div><b>Parsial:</b> tanggal Last Update lebih baru dari full update atau rating action.</div></div>
      <div class="sym-item"><span class="sym-badge">◇</span><div><b>Format lama:</b> laporan Sustainalytics sebelum Global Access hanya mencantumkan Last Update, tanpa Full Update. Bisa dibandingkan sebagai "laporan sebelumnya", tidak dianggap full update.</div></div>
    </div>
    <p>Laporan terbaru (yang terbaca rincian indikatornya) dibandingkan dengan salah satu dari:</p><ul><li><b>Full update terakhir</b>: perubahan sejak penilaian tahunan.</li><li><b>Laporan sebelumnya</b>: perubahan antar-parsial.</li></ul><p>Bila laporan terbaru adalah full update, pilihan pertama membandingkan dengan full update sebelumnya. Laporan yang hanya terbaca skor totalnya tidak dipakai sebagai pembanding indikator.</p>`
  },
  'simbol-grafik': {
    title: 'Arti Simbol Grafik Tren',
    body: `<div class="sym-list">
      <div class="sym-item"><span class="sym-badge">●</span><div><b>Titik Penuh:</b> Nilai resmi yang telah disahkan lembaga rating.</div></div>
      <div class="sym-item"><span class="sym-badge">○</span><div><b>Lingkaran Kosong:</b> Proyeksi/indikasi terkini dari data terbaru.</div></div>
      <div class="sym-item"><span class="sym-badge">- - -</span><div><b>Garis Putus-putus:</b> Target KPI perusahaan.</div></div>
      <div class="sym-item"><span class="sym-badge" style="color:#B45309">◆</span><div><b>Wajik Oranye:</b> Kontroversi atau insiden material.</div></div>
    </div>`
  }
};

function helpBtn(key, label = '?') {
  return `<button type="button" class="info-btn" data-act="help" data-v="${esc(key)}" aria-label="Penjelasan">${esc(label)}</button>`;
}

function helpPill(key, text) {
  return `<button type="button" class="info-pill" data-act="help" data-v="${esc(key)}">ⓘ ${esc(text)}</button>`;
}

let popEl = null;
let popHideTimer = null;
let activeHelpKey = null;

function ensurePopover() {
  if (popEl) return popEl;
  popEl = document.createElement('div');
  popEl.className = 'popover-card';
  popEl.id = 'help-popover';
  popEl.setAttribute('role', 'dialog');
  popEl.innerHTML = `<div class="popover-head"><span id="pop-title"></span><button type="button" class="popover-close" id="pop-close" aria-label="Tutup">&times;</button></div><div class="popover-body" id="pop-body"></div>`;
  document.body.appendChild(popEl);
  popEl.addEventListener('mouseenter', () => clearTimeout(popHideTimer));
  popEl.addEventListener('mouseleave', () => { popHideTimer = setTimeout(hidePopover, 180); });
  popEl.querySelector('#pop-close').addEventListener('click', hidePopover);
  return popEl;
}

function showPopover(key, anchor) {
  clearTimeout(popHideTimer);
  const item = HELP_TOPICS[key];
  if (!item || !anchor) return;
  const el = ensurePopover();
  if (activeHelpKey !== key) {
    el.querySelector('#pop-title').textContent = item.title;
    el.querySelector('#pop-body').innerHTML = item.body;
    activeHelpKey = key;
  }
  el.classList.add('open');
  const r = anchor.getBoundingClientRect();
  const pw = el.offsetWidth || 330;
  const ph = el.offsetHeight || 160;
  let top = r.bottom + 8;
  let left = r.left + (r.width / 2) - (pw / 2);
  if (top + ph > window.innerHeight - 12) top = Math.max(12, r.top - ph - 8);
  left = Math.max(12, Math.min(window.innerWidth - pw - 12, left));
  el.style.top = `${top}px`;
  el.style.left = `${left}px`;
}

function hidePopover() {
  if (popEl) popEl.classList.remove('open');
  activeHelpKey = null;
}

function toast(msg, ms = 4500) {
  ui.toast = msg;
  render();
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { ui.toast = null; render(); }, ms);
}

async function forceAppUpdate() {
  toast('Membersihkan cache & memuat versi terbaru…');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) {}
  const url = new URL(location.href);
  url.searchParams.set('v', String(Date.now()));
  location.replace(url.toString());
}

function header() {
  const nav = [['dashboard', 'Dashboard'], ['pengaturan', 'Pengaturan']];
  return `<header class="top"><div class="wrap top-row">
    <div class="brand"><div class="logo" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg></div>
      <div><div class="brand-name">ESG Rating Analyzer</div><div class="muted small">${esc(P.settings.company)}</div></div></div>
    <nav class="nav" aria-label="Menu utama">${nav.map(([r, l]) => `<a href="#/${r}" class="${ui.route === r ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div class="actions">
      <button class="btn update-btn" data-act="force-update" title="Muat ulang versi terbaru dari GitHub tanpa cache">${icon('refresh')}Muat Ulang</button>
      <button class="btn" data-act="export-project">Save All Data</button>
      <button class="btn primary" data-act="excel">${icon('download')}Unduh Excel</button>
    </div>
  </div></header>`;
}

function icon(name) {
  const d = {
    download: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
    upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>'
  }[name];
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

function render(preserveFocus = false) {
  let focusInfo = null;
  if (preserveFocus && document.activeElement && document.activeElement.dataset.bind) {
    focusInfo = {
      bind: document.activeElement.dataset.bind,
      key: document.activeElement.dataset.key || document.activeElement.dataset.path || document.activeElement.dataset.v,
      pos: document.activeElement.selectionStart
    };
  }
  const view = ui.route === 'pengaturan' ? viewSettings : viewDashboard;
  const scroll = window.scrollY;
  app.innerHTML = header() + `<main class="wrap main">${view()}</main>` + (ui.toast ? `<div class="toast" role="status">${esc(ui.toast)}</div>` : '');
  window.scrollTo(0, scroll);
  if (focusInfo) {
    const sel = `[data-bind="${focusInfo.bind}"][data-key="${CSS.escape(focusInfo.key || '')}"], [data-bind="${focusInfo.bind}"][data-path="${CSS.escape(focusInfo.key || '')}"], [data-bind="${focusInfo.bind}"][data-v="${CSS.escape(focusInfo.key || '')}"]`;
    const el = document.querySelector(sel);
    if (el) {
      el.focus();
      try { if (focusInfo.pos != null) el.setSelectionRange(focusInfo.pos, focusInfo.pos); } catch (e) {}
    }
  }
}

function viewDashboard() {
  const tabs = [['sus', 'Sustainalytics'], ['msci', 'MSCI'], ['gap', 'Prioritas Aksi']];
  const body = ui.tab === 'msci' ? tabMsci() : ui.tab === 'gap' ? renderPriorityTab(P, ui) : tabSus();
  return latestStrip() + `<nav class="tabs" aria-label="Tab analisis">${tabs.map(([k, l]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</nav>${body}`;
}

function emptyState(title, text) {
  return `<section class="card empty"><h2>${title}</h2><p class="muted">${text}</p><a class="btn primary" href="#/pengaturan/docs">${icon('upload')}Buka Repositori Dokumen</a></section>`;
}

function pill(kind, text) { return `<span class="pill ${kind}">${esc(text)}</span>`; }

function tabSus() {
  const s = susModel(P);
  if (!s.eds.length) return emptyState('Belum ada data Sustainalytics', 'Unggah laporan PDF Sustainalytics atau isi angka manual di menu Pengaturan → Repositori Dokumen.');
  const L = s.latest || s.eds[s.eds.length - 1];
  // Pembaruan parsial: last update lebih baru dari full update. Bandingkan juga dengan laporan tepat sebelumnya.
  const isPartial = !!(L.lastUpdate && L.fullUpdate && L.lastUpdate > L.fullUpdate);
  const snaps = listSnapshots(P, 'sustainalytics').filter((x) => x.score != null);
  const prevSnap = snaps.filter((x) => L.lastUpdate && x.date < L.lastUpdate).pop() || null;
  const dSnap = prevSnap && L.score != null ? L.score - prevSnap.score : null;
  // Perubahan per MEI dan per indikator dibanding laporan sebelumnya yang punya rincian MEI.
  // Tanda perubahan mengikuti pembanding yang dipilih di Riwayat Pembaruan (bawaan: laporan sebelumnya).
  const withMei = snaps.filter((x) => (x.meis || []).length);
  const pr = pairSel('sustainalytics');
  const cmpA = pr.a, cmpB = pr.b;
  s.chg = cmpA && cmpB ? Object.assign(susChangeMap(cmpA), { to: cmpB, toMap: susChangeMap(cmpB), latest: cmpB.date === L.lastUpdate }) : null;
  s.hist = snaps.filter(hasDetail);
  const prev = s.eds.filter((e) => e.editionYear < L.editionYear).pop();
  const shown = s.eds.slice(-3);
  const proj = s.latest && s.hasProjection ? s.proj : null;
  const evs = P.events.filter((e) => e.provider === 'Sustainalytics').map((e) => ({ x: +e.year, text: e.text }));
  const targets = Object.fromEntries(Object.entries(P.targets.sus).filter(([, v]) => v !== '' && v != null).map(([y, v]) => [+y, +v]));
  // Grafik memakai semua laporan (full update dan parsial) agar setiap pembaruan terlihat.
  // Tanpa snapshot (mis. data manual), grafik kembali ke satu titik per tahun edisi.
  // Titik Momentum (perkiraan skor 12 bulan sebelumnya) hanya dipakai bila laporan asli belum cukup.
  const realSnaps = snaps.filter((x) => x.origin !== 'momentum');
  const tl = (realSnaps.length >= 2 ? realSnaps : snaps).slice(-6);
  const labels = {}, targetsX = {};
  let points, projX;
  if (tl.length >= 2) {
    points = tl.map((x, i) => {
      labels[i] = fmtMonth(x.date);
      const ed = x.editionYear ?? (x.base && x.base !== 'momentum' ? +x.base.slice(0, 4) : null);
      return { x: i, value: x.score, label: fmtNum(x.score), sub: x.origin === 'momentum' ? 'riwayat' : x.kind === 'full' ? 'full update' : x.kind === 'legacy' ? 'format lama' : 'parsial' };
    });
    projX = tl.length;
    if (proj) labels[projX] = `Proyeksi ${s.targetYear}`;
    if (proj && targets[s.targetYear] != null) targetsX[projX] = targets[s.targetYear];
    if (targets[L.editionYear] != null) targetsX[tl.length - 1] = targets[L.editionYear];
  } else {
    points = shown.map((e) => ({ x: e.editionYear, value: e.score, label: fmtNum(e.score), sub: e === L && isPartial ? `parsial ${fmtMonth(L.lastUpdate)}` : e.dataFY ? `FY${e.dataFY}` : '' }));
    projX = s.targetYear;
    Object.assign(targetsX, targets);
  }
  const evX = (yr) => { if (tl.length < 2) return yr; let k = -1; tl.forEach((x, i) => { if ((x.editionYear ?? +x.date.slice(0, 4)) === yr) k = i; }); return k >= 0 ? k : null; };
  const chart = trendChart({
    kind: 'sus', color: '#6D28D9', aria: 'Tren ESG risk score Sustainalytics per laporan',
    points, labels: tl.length >= 2 ? labels : undefined,
    projection: proj ? { x: projX, mid: proj.mid, lo: proj.opt, hi: proj.pes, label: fmtNum(proj.mid), range: `${fmtNum(proj.opt)}–${fmtNum(proj.pes)}`, sub: s.proj.hasSim ? 'simulasi' : s.proj.hasConfirmed ? 'tindak lanjut' : s.sr ? `SR ${s.sr.year}` : 'simulasi' } : null,
    targets: targetsX, events: evs.map((e) => ({ x: evX(e.x), text: e.text })).filter((e) => e.x != null)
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
      <b>${pending ? `Menunggu Full Update ${nowY}` : `Full Update ${L.editionYear} Aktif`}</b>${isPartial ? `<span>· Pembaruan parsial <b>${fmtDate(L.lastUpdate)}</b></span>` : ''}
      <span>· Basis data FY${L.dataFY} · Proyeksi ${s.targetYear} memakai <b>${srTxt}</b></span>
      ${helpPill('sus-score', 'Cara Baca Skor')}
    </div>
    <span class="muted small">Update: ${fmtDate(L.lastUpdate)}</span>
  </div>`;

  const deltaBadge = delta == null
    ? `<span class="kpi-badge neutral">${esc(L.category || scoreCategory(L.score))}</span>`
    : delta < 0
      ? `<span class="kpi-badge up">▲ Membaik ${Math.abs(delta).toFixed(1)} poin</span>`
      : delta > 0
        ? `<span class="kpi-badge down">▼ Memburuk ${Math.abs(delta).toFixed(1)} poin</span>`
        : `<span class="kpi-badge neutral">Tetap · ${esc(L.category || '')}</span>`;

  const cards = `
    <div class="kpi-card sus">
      <div class="kpi-top"><span>Rating ${L.editionYear}${isPartial ? ` · parsial ${fmtDate(L.lastUpdate)}` : ''}</span>${helpBtn('snapshot')}</div>
      <div class="kpi-hero"><span class="kpi-num">${fmtNum(L.score)}</span><span class="kpi-unit">/ 100</span></div>
      ${deltaBadge}
      ${dSnap != null && Math.abs(dSnap) >= 0.05 ? `<div class="kpi-sub">vs update ${fmtDate(prevSnap.date)}: <b class="${dSnap < 0 ? 'good' : 'bad'}">${dSnap < 0 ? '▲ Membaik' : '▼ Memburuk'} ${Math.abs(dSnap).toFixed(1)}</b></div>` : prevSnap ? `<div class="kpi-sub">vs update ${fmtDate(prevSnap.date)}: tetap</div>` : ''}
      <div class="kpi-sub"><b>${esc(L.category || scoreCategory(L.score))}</b> · Exposure ${fmtNum(L.exposure && L.exposure.score)} · Mgmt ${fmtNum(L.management && L.management.score)} ${helpBtn('sus-exp-mgmt')}</div>
    </div>
    <div class="kpi-card sus-proj">
      <div class="kpi-top"><span>Proyeksi ${s.targetYear || ''}</span>${helpBtn('sus-proj')}</div>
      ${proj ? `
        <div class="kpi-hero"><span class="kpi-num">${fmtNum(proj.mid)}</span><span class="kpi-unit">${scoreCategory(proj.mid)}</span></div>
        <span class="kpi-badge accent-sus">Rentang ${fmtNum(proj.opt)} – ${fmtNum(proj.pes)}</span>
        <div class="kpi-sub">Basis ${srTxt}</div>
      ` : `<div class="kpi-hero"><span class="kpi-num md">–</span></div><div class="kpi-sub">Unggah ${srTxt} untuk proyeksi</div>`}
    </div>
    <div class="kpi-card ${tNext ? (tNext.ok ? 'good' : 'warn') : 'sus'}">
      <div class="kpi-top"><span>Target ${s.targetYear || ''}</span>${helpBtn('target')}</div>
      ${tNext ? `
        <div class="kpi-hero"><span class="kpi-num md">${fmtNum(tNext.target)}</span><span class="kpi-unit">maks</span></div>
        <span class="kpi-badge ${tNext.ok ? 'up' : 'down'}">${tNext.ok ? '✓ Sesuai target' : `Belum sesuai target · selisih ${signed(tNext.gap)}`}</span>
        <div class="kpi-sub">Dibandingkan dengan proyeksi ${s.targetYear}</div>
      ` : `<div class="kpi-hero"><span class="kpi-num md">–</span></div><div class="kpi-sub">Atur di Pengaturan → Target KPI</div>`}
    </div>
    <div class="kpi-card sus">
      <div class="kpi-top"><span>Jarak ke Kategori Lain</span>${helpBtn('jarak')}</div>
      ${proj && lowerName ? `
        <div class="kpi-hero"><span class="kpi-num md">${(proj.mid - lower + 0.01).toFixed(1)}</span><span class="kpi-unit">poin</span></div>
        <span class="kpi-badge neutral">Ke ${esc(lowerName)} bila skor turun</span>
        <div class="kpi-sub">Dari proyeksi ${fmtNum(proj.mid)}${L.rank && L.rank.subindustry ? ` · peringkat subindustri ${L.rank.subindustry.rank}/${L.rank.subindustry.total}` : ''}</div>
      ` : `<div class="kpi-hero"><span class="kpi-num md">–</span></div><div class="kpi-sub">Menunggu proyeksi</div>`}
    </div>`;

  const warn = s.latest && s.latest.warnings && s.latest.warnings.length ? `<div class="warn-note">${s.latest.warnings.map(esc).join('<br>')}</div>` : '';
  return statusBar + warn + `<div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren Rating Sustainalytics</h2><div class="muted small">Skor 0–100, makin rendah makin baik</div></div>${legend('#6D28D9')}</div>${chart}</section><aside class="stats">${cards}</aside></div>` + compareCard('sustainalytics') + (L.meisFrom ? `<div class="warn-note">Laporan ${fmtDate(L.lastUpdate)} hanya memuat skor total. Rincian MEI di bawah dari laporan ${fmtDate(L.meisFrom)}.</div>` : '') + (s.latest ? meiTable(s) : '');
}

function legend(color) {
  return `<div class="legend"><span><i class="ln" style="background:${color}"></i>Aktual</span><span><i class="ring" style="border-color:${color}"></i>Proyeksi</span><span><i class="dash"></i>Target</span><span><i class="dia"></i>Insiden</span>${helpBtn('simbol-grafik')}</div>`;
}

function susChangeMap(prev) {
  const mei = {}, ind = {};
  for (const m of prev.meis || []) {
    mei[m.name] = { unmanaged: m.unmanaged, management: m.management };
    for (const i of m.indicators || []) ind[`${m.name}::${i.code || i.name}`] = i.raw;
  }
  return { date: prev.date, mei, ind };
}
function chgArrow(delta, lowerBetter, digits = 1) {
  if (delta == null || Math.abs(delta) < 0.05) return '';
  const better = lowerBetter ? delta < 0 : delta > 0;
  return `<span class="chg ${better ? 'up' : 'down'}" title="${better ? 'Membaik' : 'Memburuk'}">${better ? '▲' : '▼'} ${signed(delta, digits)}</span>`;
}

// ---------------------------------------------------------------- data pendukung SR
function srAnalysis() {
  const ys = Object.keys(ui.srTexts).sort();
  const key = ys.join(',');
  if (ui._srKey !== key) {
    const by = {};
    for (const y of ys) by[y] = { year: +y, metrics: extractSrMetrics(ui.srTexts[y]) };
    ui._srCmp = compareSr(by); ui._srBy = by; ui._srKey = key;
  }
  return ui._srCmp || [];
}

// ---------------------------------------------------------------- data FY per indikator
/** Dokumen sumber perusahaan yang sudah diunggah, per jenis. Laporan Tahunan (AR) menyusul dengan bentuk yang sama. */
function srcDocs() { srAnalysis(); return { SR: ui._srBy || {} }; }

/**
 * Sel "Data FY": tahun data yang dipakai lembaga rating, angka lembaga rating, dan angka FY yang sama di SR
 * (SR terbaru dan SR tahun itu bila disajikan kembali). ✓ = angka SR yang sama dengan angka lembaga rating.
 *  rating: [{ id?, label, text, value? }]
 */
function fyCell(fy, ids, rating) {
  if (!fy) return '<span class="muted small">–</span>';
  const docs = srcDocs();
  const line = (k, v, cls = '', title = '') => `<div class="fy-l ${cls}"${title ? ` title="${esc(title)}"` : ''}><span class="k">${esc(k)}</span><span>${v}</span></div>`;
  let h = `<span class="fy-chip" title="Tahun data yang dipakai lembaga rating">FY${fy}</span>`;
  for (const r of rating.filter((x) => !x.id && x.text)) h += line(r.label, esc(r.text));
  let any = false;
  for (const id of ids) {
    const fv = fyValues(docs, id, fy);
    const own = rating.filter((x) => x.id === id && x.text);
    if (!fv.values.length && !own.length) continue;
    if (ids.length > 1) h += `<div class="fy-sub">${esc(fv.def.label)}</div>`;
    for (const r of own) h += line(r.label, esc(r.text));
    if (!fv.values.length) continue;
    any = true;
    const rv = (own[0] || {}).value;
    const w = whichSource(fv, rv);
    const unit = fv.def.unit ? ` ${fv.def.unit}` : '';
    for (const v of fv.values) {
      const tag = fv.restated && v === fv.latest ? ` <span class="sr-rs" title="Disajikan kembali di ${v.kind} ${v.year}">${fmtPct(fv.pct)}</span>` : fv.restated && v === fv.original ? ' <span class="muted">asli</span>' : '';
      const hit = w.all.includes(v);
      h += line(`${v.kind} ${v.year}`, `${fmtN(v.value)}${esc(unit)}${tag}${hit ? ' ✓' : ''}`, hit ? 'hit' : '', `${v.kind} ${v.year} hal. ${v.page}${v.note ? ' · ' + v.note : ''}${hit ? ' · sama dengan angka lembaga rating' : ''}`);
    }
    if (fv.next) h += `<div class="fy-next" title="Kemungkinan dipakai pada pembaruan rating berikutnya">FY${fv.next.fy} (${fv.next.kind} ${fv.next.year}): ${fmtN(fv.next.value)}${esc(unit)}</div>`;
  }
  if (ids.length && !any && !Object.keys(docs.SR).length) h += '<div class="muted small">Unggah SR untuk melihat angkanya.</div>';
  return h;
}

/** Temuan SR yang relevan untuk satu MEI, dicocokkan dengan perubahan angka antara dua laporan rating. */
function srForPair(meiName, prevSnap, toSnap) {
  const mT = toSnap && toSnap.meis.find((x) => x.name === meiName);
  const indNames = mT ? mT.indicators.map((i) => i.name) : [];
  const items = srAnalysis().filter((it) => !it.def.context && ((it.def.meis || []).includes(meiName) || indNames.some((n) => (it.def.indicators || []).includes(n))));
  return items.map((it) => {
    let match = null;
    const pi = prevSnap && prevSnap.meis.find((x) => x.name === meiName);
    // 1) Data exposure (angka absolut, mis. Water Withdrawal - Intensity) paling bisa dibandingkan dengan SR.
    for (const nm of it.def.indicators || []) {
      const ea = prevSnap && (prevSnap.exposureMetrics || []).find((x) => x.metric === nm), eb = toSnap && (toSnap.exposureMetrics || []).find((x) => x.metric === nm);
      if (ea && eb && ea.value !== eb.value) { match = Object.assign({ from: ea.value, to: eb.value, src: `${nm} (exposure FY${eb.fy || ''})` }, matchRating(it, ea.value, eb.value) || {}); break; }
    }
    // 2) Metric indikator management; indikator tren (%) tidak dibandingkan rasionya.
    if (!match) for (const nm of it.def.indicators || []) {
      const ia = pi && pi.indicators.find((x) => x.name === nm), ib = mT && mT.indicators.find((x) => x.name === nm);
      const ma = ia && ia.metrics && ia.metrics[0], mb = ib && ib.metrics && ib.metrics[0];
      if (!mb) continue;
      if (it.def.sum3) { match = Object.assign({ from: ma && ma.value, to: mb.value, src: nm }, matchRating(it, ma && ma.value, mb.value) || {}); break; }
      if (ma && ma.value !== mb.value) {
        const trend = /Trend/i.test(nm);
        match = trend ? { from: ma.value, to: mb.value, src: nm, ok: null, text: `Indikator tren (perbandingan terhadap rata-rata 3 tahun); lihat nilai per tahun di SR.` }
          : Object.assign({ from: ma.value, to: mb.value, src: nm }, matchRating(it, ma.value, mb.value) || {});
        break;
      }
    }
    return { it, match };
  });
}
function srForMei(s, m) {
  const prevSnap = s.chg && s.hist ? s.hist.find((x) => x.date === s.chg.date) : null;
  const toSnap = s.chg ? s.chg.to : (s.hist || [])[s.hist.length - 1];
  return srForPair(m.name, prevSnap, toSnap);
}

function srBox(s, m) {
  const rows = srForMei(s, m);
  if (!rows.length) return '';
  const yrs = Object.keys(ui.srTexts).sort();
  const years = [...new Set(rows.flatMap(({ it }) => Object.keys(it.series).map(Number)))].sort((a, b) => a - b).slice(-4);
  const body = rows.map(({ it, match }) => {
    const rsBy = Object.fromEntries(it.restated.map((r) => [r.year, r]));
    const yc = years.map((y) => {
      const v = it.series[y], r = rsBy[y];
      return `<td class="num">${v == null ? '<span class="muted">–</span>' : `<b>${fmtN(v)}</b>`}${r ? `<div class="sr-rs" title="Disajikan kembali di SR ${it.srYear}">semula ${fmtN(r.old)} <b>${fmtPct(r.pct)}</b></div>` : ''}</td>`;
    }).join('');
    const mult = it.prev && it.prev.value ? it.latest.value / it.prev.value : null;
    const worse = (it.yoyAbs > 0) === !!it.def.lowerBetter;
    const yoy = it.prev ? `<b class="${it.yoyAbs === 0 ? '' : worse ? 'bad' : 'good'}">${it.yoyPct != null ? fmtPct(it.yoyPct) : `${it.yoyAbs > 0 ? '+' : ''}${fmtN(it.yoyAbs)}`}</b>${mult && mult >= 1.9 ? ` <span class="muted">×${mult.toFixed(1).replace('.', ',')}</span>` : ''}<div class="muted">${it.prev.year}→${it.latest.year}</div>${it.sum3 != null ? `<div class="muted">3 tahun: ${it.sum3}</div>` : ''}` : '<span class="muted">–</span>';
    const st = !match ? '<span class="muted">Tidak ada perubahan angka</span>'
      : `<div class="small">${esc(match.src)}: <b>${esc(String(match.from ?? '–'))}</b> → <b>${esc(String(match.to))}</b></div><div class="${match.ok ? 'good' : match.ok === false ? 'warn-t' : 'muted'}">${match.ok ? '✓' : match.ok === false ? '⚠' : 'ℹ'} ${esc(match.short || match.text || '')}</div>`;
    const note = it.restated.length && it.restated[0].note ? `<tr class="sr-note"><td colspan="${years.length + 3}">Catatan penyajian kembali SR ${it.srYear}: ${esc(it.restated[0].note)}</td></tr>` : '';
    return `<tr><td><b>${esc(it.def.label)}</b><div class="muted">${it.def.unit ? `${esc(it.def.unit)} · ` : ''}SR ${it.srYear} hal. ${it.page}</div></td>${yc}<td>${yoy}</td><td>${st}</td></tr>${note}`;
  }).join('');
  return `<div class="sr-ev"><div class="sr-ev-head"><b>Data Pendukung Sustainability Report (SR ${yrs.join(' & ')})</b> ${helpBtn('sr-bukti')}</div>
    <div class="scroll"><table class="sr-tbl"><thead><tr><th>Metrik</th>${years.map((y) => `<th class="num">${y}</th>`).join('')}<th>Perubahan</th><th>Lembaga rating</th></tr></thead><tbody>${body}</tbody></table></div>
    <div class="muted small sr-leg">Angka per tahun dari SR terbaru. <span class="sr-rs">semula …</span> = data tahun itu disajikan kembali (berbeda dari SR sebelumnya).</div></div>`;
}

// Riwayat skor satu indikator di semua laporan yang tersimpan (full update dan parsial).
// Riwayat skor indikator sebagai teks (untuk tooltip).
function indHistoryText(s, m, i) {
  if (!s.hist || s.hist.length < 2) return '';
  const k = i.code || i.name;
  const pts = s.hist.map((x) => { const mm = (x.meis || []).find((y) => y.name === m.name); const ii = mm && mm.indicators.find((y) => (y.code || y.name) === k); return ii ? `${fmtDate(x.date)}${x.kind === 'full' ? ' (full update)' : ''}: ${ii.raw}` : null; }).filter(Boolean);
  return pts.length < 2 ? '' : `Riwayat skor — ${pts.join(' → ')}`;
}

function indHistory(s, m, i) {
  if (!s.hist || s.hist.length < 2) return '';
  const k = i.code || i.name;
  const pts = s.hist.map((x) => { const mm = (x.meis || []).find((y) => y.name === m.name); const ii = mm && mm.indicators.find((y) => (y.code || y.name) === k); return ii ? { d: x.date, v: ii.raw, kind: x.kind } : null; }).filter(Boolean);
  if (pts.length < 2) return '';
  return `<div class="ind-hist" title="Skor indikator di setiap laporan">${pts.map((p, j) => `<span class="${j && p.v !== pts[j - 1].v ? (p.v > pts[j - 1].v ? 'good' : 'bad') : ''}">${esc(fmtMonth(p.d))}${p.kind === 'full' ? '●' : ''}: <b>${p.v}</b></span>`).join('<span class="muted">→</span>')}</div>`;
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
    const pm = s.chg && s.chg.mei[m.name];
    const cm = s.chg && s.chg.toMap.mei[m.name];
    const nChg = s.chg ? m.indicators.filter((i) => { const k = `${m.name}::${i.code || i.name}`; const v = s.chg.ind[k], w = s.chg.toMap.ind[k]; return v != null && w != null && v !== w; }).length : 0;
    return `<div class="trow-wrap"><button class="trow mei ${nChg ? 'changed' : ''}" data-act="open-sus" data-v="${esc(m.name)}" aria-expanded="${open}">
      <span class="b">${esc(m.name)}${nChg ? `<span class="chg-count">${nChg} indikator berubah</span>` : ''}</span>
      <span class="m num">${fmtNum(m.exposure)} <span class="small">(${esc(m.exposureCat || '')})</span></span>
      <span class="bar-wrap"><span class="bar-track"><span class="bar-fill ${barCls}" style="width:${mgmtPct}%"></span></span><span class="num small b">${fmtNum(m.management, 0)}</span>${pm && cm ? chgArrow(cm.management - pm.management, false) : ''}</span>
      <span class="b num">${fmtNum(m.unmanaged)}${pm && cm ? chgArrow(cm.unmanaged - pm.unmanaged, true) : ''}</span>
      <span class="m num">${fmtNum(m.contribution, 0)}%</span>
      <span><b class="proj-v num">${projTxt}</b> <span class="lbl ${label[0]}">${label[1]}</span></span>
      <span class="link">${open ? 'Tutup ▲' : 'Rincian ▼'}</span></button>
      ${open ? meiDetail(m, s) : ''}</div>`;
  }).join('');

  return `<section class="card"><div class="card-head"><div><h2>Breakdown Isu Material (MEI) · ${s.latest.editionYear} ${helpBtn('mei-apa')}</h2><div class="muted small">${s.chg ? `Tanda ▲ membaik / ▼ memburuk: laporan ${fmtDate(s.chg.date)} → ${fmtDate(s.chg.to.date)}${s.chg.latest ? '' : ' (bukan laporan terbaru; angka tabel tetap laporan terbaru)'}. Ubah pembanding di Riwayat Pembaruan. ` : ''}Klik baris untuk melihat indikatornya.</div></div>${helpPill('sus-formula', 'Rumus Skor')}</div>
    <div class="scroll"><div class="tbl mei-grid" style="min-width:920px">
      <div class="thead mei"><span>Isu Material</span><span>Exposure</span><span>Management</span><span>Unmanaged</span><span>Bobot</span><span class="proj-h">Proyeksi ${s.targetYear}</span><span></span></div>
      ${rows}
      <div class="trow mei total"><span>Total ESG Risk Score</span><span class="num">${fmtNum(s.latest.exposure && s.latest.exposure.score)}</span><span class="num">${fmtNum(s.latest.management && s.latest.management.score)}</span><span class="num">${fmtNum(s.latest.score)}</span><span class="num">100%</span><span class="proj-v num">${s.hasProjection ? `${fmtNum(s.proj.opt)}–${fmtNum(s.proj.pes)}` : '–'}</span><span></span></div>
    </div></div></section>`;
}

function meiDetail(m, s) {
  const prevRaw = (i) => (s.chg ? s.chg.ind[`${m.name}::${i.code || i.name}`] : undefined);
  const toRaw = (i) => (s.chg ? s.chg.toMap.ind[`${m.name}::${i.code || i.name}`] : undefined);
  const changed = (i) => { const v = prevRaw(i), w = toRaw(i); return v != null && w != null && v !== w; };
  const allInds = m.indicators.filter((i) => i.raw < 100 || i.signal || i.override != null || changed(i))
    .sort((a, b) => (changed(b) - changed(a)) || (a.raw - b.raw));
  const weakInds = allInds.filter((i) => i.raw < 75 || (i.signal && i.signal.dir === 'down') || i.override != null || changed(i));
  const shownInds = ui.susFilter === 'weak' && weakInds.length ? weakInds : allInds;

  const rows = shownInds.map((i) => {
    const rawPct = Math.min(100, Math.max(0, i.raw || 0));
    const tier = rawPct >= 75 ? ['high', 'Optimal'] : rawPct >= 40 ? ['mid', 'Cukup'] : ['low', 'Rendah'];
    const tr = getTrack(P, `sus::${i.code || i.name}::${m.name}`);
    const actionTxt = tr.action != null ? tr.action : i.signal ? i.signal.text : recommendationFor(i);
    const hist = indHistoryText(s, m, i);
    const d = changed(i) ? toRaw(i) - prevRaw(i) : 0;
    const imp = (v) => (Math.abs(v) < 0.005 ? '0.00' : signed(v, 2));
    const one = Math.abs(i.impactOpt - i.impactPes) < 0.005;
    const sigCls = i.signal ? (i.signal.dir === 'up' ? 'good' : i.signal.dir === 'down' ? 'bad' : '') : '';
    const simCell = i.confirmed != null ? `<span class="conf-v" title="Skor setelah tindak lanjut (Prioritas Aksi)">✓ ${i.confirmed}</span>`
      : tr.score != null && tr.score !== '' ? `<span class="conf-v old" title="Skor tindak lanjut sudah termuat di laporan rating">Tercermin</span>`
      : `<label class="sim"><span class="sr-only">Simulasi ${esc(i.name)}</span><input type="number" min="0" max="100" step="5" placeholder="${i.raw}" value="${i.override ?? ''}" data-bind="ov-sus" data-key="${esc(i.key)}"></label>`;
    return `<div class="irow">
      <div class="i-name"><b>${esc(i.name)}</b>${i.code ? `<span class="muted">${esc(i.code)}</span>` : ''}</div>
      <div class="i-score"${hist ? ` title="${esc(hist)}"` : ''}>
        <div class="i-score-top"><span class="num b">${i.raw}</span><span class="score-tag ${tier[0]}">${tier[1]}</span></div>
        <div class="bar-track"><div class="bar-fill ${tier[0]}" style="width:${rawPct}%"></div></div>
        ${changed(i) ? `<div class="i-chg ${d > 0 ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${d > 0 ? '+' : ''}${d} <span class="muted">dari ${prevRaw(i)}</span></div>` : ''}
      </div>
      <span class="num m">${i.weight}%</span>
      <div class="i-fy">${fyCell(i.fy, metricIdsFor(i.name, (i.metrics || []).map((x) => x.name)), (i.metrics || []).slice(0, 2).map((x) => ({ label: 'Lembaga', text: `${x.name}: ${x.value}` })))}</div>
      <div class="i-txt m" title="${esc(i.reason || '')}">${esc(i.reason || '–')}</div>
      <div class="i-act">
        <div class="i-txt ${sigCls}" title="${esc(actionTxt)}">${esc(actionTxt)}</div>
        ${i.raw < 100 ? `<div class="trk"><span class="st ${tr.status === 'Selesai' ? 'done' : tr.status && tr.status !== 'Belum Mulai' ? 'prog' : ''}">${esc(tr.status || 'Belum Mulai')}</span><button type="button" class="linkbtn small" data-act="goto-aksi" data-v="sus|sus::${esc(i.code || i.name)}::${esc(m.name)}">Sunting →</button></div>` : ''}
      </div>
      <span class="num">${i.projLo === i.projHi ? i.projLo : `${i.projLo}–${i.projHi}`}</span>
      <div class="num i-imp ${i.impactOpt < -0.005 ? 'good' : i.impactPes > 0.005 ? 'bad' : 'm'}">${one ? `<b>${imp(i.impactOpt)}</b>` : `<b>${imp(i.impactOpt)}</b><span class="muted">s.d. ${imp(i.impactPes)}</span>`}</div>
      <div class="i-sim">${simCell}</div>
    </div>`;
  }).join('');

  const top = allInds.filter((i) => i.raw < 100).sort((a, b) => a.potential - b.potential).slice(0, 2);
  const filterControls = `<div class="filter-bar">
    <button type="button" class="${ui.susFilter === 'weak' ? 'on' : ''}" data-act="sus-filter" data-v="weak">Perlu Perbaikan (${weakInds.length})</button>
    <button type="button" class="${ui.susFilter === 'all' ? 'on' : ''}" data-act="sus-filter" data-v="all">Semua (${allInds.length})</button>
  </div>`;

  return `<div class="detail">
    <div class="tactical-strip">
      <div><b>Fokus:</b> ${esc(SUS_MEI[m.name] || m.definition || m.name)} <span class="muted small">· Unmanaged: <b>${fmtNum(m.unmanaged)}</b> (MRF ${fmtNum((m.mrf ?? 1) * 100, 0)}%)</span></div>
      ${filterControls}
    </div>
    <div class="scroll"><div class="itbl"><div class="ihead"><span>Indikator ${helpBtn('mei-apa')}</span><span>Skor ${helpBtn('skor-indikator')}</span><span class="num">Bobot</span><span>Data FY ${helpBtn('data-fy')}</span><span>Temuan Penilai</span><span>Tindak Lanjut</span><span class="num">Proyeksi</span><span class="num">Dampak</span><span>Simulasi ${helpBtn('tindak-lanjut')}</span></div>${rows || '<div class="muted small pad">Semua indikator sudah optimal.</div>'}</div></div>
    ${srBox(s, m)}
    ${top.length ? `<div class="recs"><div class="k">Aksi Tercepat</div><ul>${top.map((i) => { const tr = getTrack(P, `sus::${i.code || i.name}::${m.name}`); return `<li><b>${esc(i.name)}:</b> ${esc(tr.action != null ? tr.action : recommendationFor(i))}</li>`; }).join('')}</ul></div>` : ''}
  </div>`;
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fmtMonth = (d) => (d ? `${BULAN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '–');
const fmtDate = (d) => (d ? `${+d.slice(8, 10)} ${BULAN[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '–');

function tabMsci() {
  const m = msciModel(P);
  if (!m.actions.length) return emptyState('Belum ada data MSCI', 'Unggah laporan PDF MSCI atau isi skor manual di menu Pengaturan → Repositori Dokumen.');
  const L = m.latest, U = m.latestUpdate, ind = m.ind;
  const shown = m.actions.filter((a) => a.ias != null).slice(-4);
  const checks = Object.fromEntries(m.checks.map((c) => [c.date, c]));
  const labels = {}, targets = {};
  const points = shown.map((a, i) => {
    labels[i] = fmtMonth(a.date);
    const t = P.targets.msci[a.date.slice(0, 4)];
    if (t) targets[i] = minScoreOf(t);
    const bad = checks[a.date] && checks[a.date].status === 'tidak-sesuai';
    return { x: i, value: a.ias, label: `${fmtNum(a.ias, 2)} · ${a.letter || letterFromIas(a.ias)}${bad ? '*' : ''}`, flag: bad, sub: a.dataFY ? `FY${a.dataFY}` : 'data FY –' };
  });
  const hasInd = ind && ind.ias != null && U && (!L || U.date > L.date);
  let projection = null;
  if (hasInd) {
    const x = shown.length;
    labels[x] = ind.simChanged ? (ind.hasSim ? 'Simulasi' : 'Tindak lanjut') : `${fmtMonth(U.date)} · proyeksi`;
    const t = P.targets.msci[U.date.slice(0, 4)];
    if (t) targets[x] = minScoreOf(t);
    projection = { x, mid: ind.ias, lo: ind.lo, hi: ind.hi, label: `${fmtNum(ind.ias, 2)} · ${ind.letter}`, range: `WAKIS ${fmtNum(ind.wakis, 2)}`, sub: ind.simChanged ? (ind.hasSim ? 'simulasi' : 'setelah tindak lanjut') : `update ${fmtMonth(U.date)}` };
  }
  const evs = P.events.filter((e) => e.provider === 'MSCI').map((e) => {
    if (projection && +U.date.slice(0, 4) === +e.year) return { x: projection.x, text: 'Kontroversi' };
    let i = -1;
    shown.forEach((a, k) => { if (+a.date.slice(0, 4) === +e.year) i = k; });
    return { x: i >= 0 ? i : null, text: 'Kontroversi' };
  }).filter((e) => e.x != null);
  const chart = trendChart({ kind: 'msci', color: '#1D4ED8', aria: 'Tren MSCI ESG rating', points, projection, targets, events: evs, labels });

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
    ? `Resmi <b>${esc(L.letter)}</b> (FY${L.dataFY}) · WAKIS terbaru <b>${fmtNum(ind.wakisReported, 2)}</b> memproyeksikan naik ke <b>${esc(ind.letter)}</b>`
    : `Rating resmi <b>${esc(L.letter)}</b> (data FY${L.dataFY || '–'})${hasGapSR ? ` · SR ${srY} belum masuk evaluasi` : ''}`;

  const statusBar = `<div class="status-bar ${isStale || hasGapSR ? 'warn' : 'ok'}">
    <div class="status-main">
      <b>Status MSCI:</b>
      <span>${statusMsg}</span>
      ${helpPill('ias-wakis', 'Beda IAS & WAKIS')}
    </div>
    <span class="muted small">Update: ${fmtDate(U ? U.date : L.date)}</span>
  </div>`;

  const ratingBadge = prevL
    ? (letterIndex(L.letter) > letterIndex(prevL.letter)
      ? `<span class="kpi-badge up">▲ Membaik dari ${esc(prevL.letter)}</span>`
      : letterIndex(L.letter) < letterIndex(prevL.letter)
        ? `<span class="kpi-badge down">▼ Memburuk dari ${esc(prevL.letter)}</span>`
        : `<span class="kpi-badge neutral">Tetap ${esc(prevL.letter)}</span>`)
    : `<span class="kpi-badge neutral">Rating Resmi</span>`;

  const cards = `
    <div class="kpi-card msci">
      <div class="kpi-top"><span>Rating ${(L.date || '').slice(0, 4)}</span>${helpBtn('msci-rating')}</div>
      <div class="kpi-hero"><span class="kpi-num">${esc(L.letter || '–')}</span><span class="kpi-unit">IAS ${fmtNum(L.ias, 2)}</span></div>
      ${ratingBadge}
      <div class="kpi-sub">Rating action ${fmtDate(L.date)} · data FY${L.dataFY || '–'}</div>
    </div>
    <div class="kpi-card msci-proj">
      <div class="kpi-top"><span>${hasInd && ind.simChanged ? (ind.hasSim ? 'Proyeksi (Simulasi)' : 'Proyeksi (Tindak Lanjut)') : `Proyeksi ${tYear}`}</span>${helpBtn('ias-wakis')}</div>
      ${hasInd ? `
        <div class="kpi-hero"><span class="kpi-num">${esc(ind.letter)}</span><span class="kpi-unit">IAS ${fmtNum(ind.ias, 2)}</span></div>
        <span class="kpi-badge ${ind.changes ? 'up' : 'accent-msci'}">${ind.changes ? `▲ Potensi membaik dari ${esc(ind.current)}` : 'Tetap'}</span>
        <div class="kpi-sub">Dari update ${fmtDate(U.date)} · WAKIS ${fmtNum(ind.wakis, 2)}</div>
      ` : `<div class="kpi-hero"><span class="kpi-num md">–</span></div><div class="kpi-sub">Menunggu laporan update</div>`}
    </div>
    <div class="kpi-card ${tS ? (tS.ok ? 'good' : 'warn') : 'msci'}">
      <div class="kpi-top"><span>Target ${tYear}</span>${helpBtn('target')}</div>
      ${tS ? `
        <div class="kpi-hero"><span class="kpi-num">${esc(tS.target)}</span><span class="kpi-unit">≥ ${tS.min.toFixed(2)}</span></div>
        <span class="kpi-badge ${tS.ok ? 'up' : 'down'}">${tS.ok ? '✓ Sesuai target' : 'Belum sesuai target'}</span>
        <div class="kpi-sub">Skor minimal huruf target</div>
      ` : `<div class="kpi-hero"><span class="kpi-num md">–</span></div><div class="kpi-sub">Atur di Pengaturan → Target KPI</div>`}
    </div>
    <div class="kpi-card ${safe != null && safe < 0.3 ? 'warn' : 'msci'}">
      <div class="kpi-top"><span>Jarak ke Kategori Lain</span>${helpBtn('jarak')}</div>
      <div class="margin-pills">
        <div class="m-pill down"><b>−${safe != null ? safe.toFixed(2) : '–'}</b><span>Turun</span></div>
        <div class="m-pill up"><b>${nextUp ? '+' + (nextUp - ref).toFixed(2) : '–'}</b><span>Naik</span></div>
      </div>
      <div class="kpi-sub">Poin skor ke huruf di bawah / di atas</div>
    </div>`;

  const chkRows = m.checks.filter((c) => c.ias != null).map((c) => `<div class="trow chk ${c.status === 'tidak-sesuai' ? 'hl' : ''}"><span class="b">${fmtDate(c.date)}</span><span class="b">${esc(c.letter || '–')}</span><span class="num">${fmtNum(c.ias, 2)}</span><span class="b">${esc(c.expected || '–')}</span><span class="num">${c.iasCalc != null ? c.iasCalc.toFixed(2) : '–'}</span><span class="small ${c.status === 'sesuai' ? 'good' : c.status === 'tidak-sesuai' ? 'bad' : 'muted'}">${esc(c.note)}</span></div>`).join('')
    + (hasInd && !ind.simChanged ? `<div class="trow chk ${ind.stale && ind.changes ? 'hl' : ''}"><span class="b">Update ${fmtDate(U.date)}</span><span class="b">${esc(ind.current)}</span><span class="num">${fmtNum(ind.iasReported, 2)}</span><span class="b">${esc(ind.letter)}</span><span class="num">${ind.ias.toFixed(2)}</span><span class="small ${ind.stale && ind.changes ? 'bad' : 'good'}">${ind.stale && ind.changes ? `Huruf laporan masih ${esc(ind.current)} (statis); WAKIS terbaru setara <b>${esc(ind.letter)}</b>.` : 'Sesuai.'}</span></div>` : '');

  const base = U || L;
  const allKis = (base.keyIssues || []).filter((k) => !k.info);
  const weakKis = allKis.filter((k) => (k.industryAvg != null && k.score < k.industryAvg) || k.score < 5 || P.overrides.msci[k.name] != null);
  const kis = ui.msciFilter === 'weak' && weakKis.length ? weakKis : allKis;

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
      <span class="m num">${k.weight != null ? fmtNum(k.weight, 0) + '%' : 'sub'}</span>
      ${acts.map((a) => `<span class="num">${fmtNum(at(a))}</span>`).join('')}${U ? `<span class="b num">${fmtNum(k.score)}</span>` : ''}
      <span>${d == null ? '–' : d > 0 ? `<span class="lbl up">▲ ${signed(d)}</span>` : d < 0 ? `<span class="lbl down">▼ ${signed(d)}</span>` : '<span class="lbl na">Tetap</span>'}</span>
      ${U ? `<span>${since == null || Math.abs(since) < 0.05 ? '<span class="lbl na">–</span>' : since > 0 ? `<span class="lbl up">▲ ${signed(since)}</span>` : `<span class="lbl down">▼ ${signed(since)}</span>`}</span>` : ''}
      ${sub ? '<span class="muted small">–</span>' : m.conf && m.conf[k.name] != null ? `<span class="conf-v" title="Skor setelah tindak lanjut, diisi di Prioritas Aksi">${fmtNum(m.conf[k.name])} ✓</span>` : `<label class="sim"><span class="sr-only">Simulasi ${esc(k.name)}</span><input type="number" min="0" max="10" step="0.1" placeholder="${k.score}" value="${P.overrides.msci[k.name] ?? ''}" data-bind="ov-msci" data-key="${esc(k.name)}"></label>`}
    </div>${open ? msciDetail(k, L, base) : ''}</div>`;
  }).join('');

  const msciFilterCtrl = allKis.length ? `<div class="filter-bar">
    <button type="button" class="${ui.msciFilter === 'weak' ? 'on' : ''}" data-act="msci-filter" data-v="weak">Perlu Perbaikan (${weakKis.length})</button>
    <button type="button" class="${ui.msciFilter === 'all' ? 'on' : ''}" data-act="msci-filter" data-v="all">Semua (${allKis.length})</button>
  </div>` : '';

  const hist = (P.msciHistory || []).filter((h) => h.kind === 'action');
  const isReconcileWarn = m.checks.some((c) => c.status === 'tidak-sesuai') || (hasInd && ind.stale && ind.changes);

  return statusBar
    + `<div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren Rating MSCI</h2><div class="muted small">Skor 0–10 (IAS), makin tinggi makin baik</div></div>${legend('#1D4ED8')}</div>${chart}</section><aside class="stats">${cards}</aside></div>`
    + compareCard('msci')
    + `<section class="card"><div class="card-head"><div><h2>Breakdown Key Issue MSCI</h2><div class="muted small">Klik nama isu untuk rincian sub-indikator, perbandingan industri, &amp; simulasi</div></div>${msciFilterCtrl}</div>
      ${kis.length ? `<div class="scroll"><div class="tbl" style="min-width:960px"><div class="thead ki" style="${grid}"><span>Key Issue</span><span>Bobot</span>${acts.map((a) => `<span>${fmtMonth(a.date)}</span>`).join('')}${U ? `<span>Terkini</span>` : ''}<span>vs Sebelumnya</span>${U ? '<span>Sejak Action</span>' : ''}<span>Simulasi</span></div>${kiRows}</div></div>` : '<p class="muted">Key issue belum tersedia.</p>'}
    </section>`
    + `<details class="fold-card"><summary><span>Rekonsiliasi Skor IAS vs Huruf Rating ${isReconcileWarn ? '· <span class="bad">Ada selisih update</span>' : '· <span class="good">Sinkron</span>'}</span>${helpBtn('msci-reconcile')}</summary><div class="fold-body">
      <div class="scroll"><div class="tbl" style="min-width:900px"><div class="thead chk"><span>Tanggal</span><span>Huruf</span><span>IAS Laporan</span><span>Huruf Seharusnya</span><span>IAS Hitung</span><span>Keterangan</span></div>${chkRows}</div></div>
    </div></details>`
    + `${(L.summary || []).length ? `<details class="fold-card"><summary>Catatan Resmi Rating Action ${fmtDate(L.date)}</summary><div class="fold-body summary">${L.summary.map((s) => `<p>${esc(s)}</p>`).join('')}</div></details>` : ''}`
    + `${hist.length ? `<details class="fold-card"><summary>Riwayat Rating Action (${hist.length})</summary><div class="fold-body"><div class="tbl"><div class="thead hist"><span>Tanggal</span><span>Huruf</span><span>WAKIS</span><span>Keterangan</span></div>${hist.map((h) => `<div class="trow hist"><span>${fmtDate(h.date)}</span><span class="b">${esc(h.letter || '–')}</span><span class="num">${fmtNum(h.wakis)}</span><span class="m small">${esc(h.text)}</span></div>`).join('')}</div></div></details>` : ''}`;
}

// ---------------------------------------------------------------- snapshot & perbandingan laporan
const AREA_ORDER = ['Rating', 'Skor', 'Key Issue', 'Sub-indikator', 'Deduksi', 'Metrik Tata Kelola', 'MEI', 'Indikator', 'Insiden', 'Kontroversi'];
function fmtVal(v) { return v == null ? '–' : typeof v === 'number' ? fmtNum(v, Number.isInteger(Math.round(v * 1000) / 100) ? 1 : 2) : esc(v); }

// Perubahan dikelompokkan: ringkasan skor total, lalu per MEI (Sustainalytics) atau per key issue (MSCI).
// Panel Risk Exposure: exposure dan risiko yang tidak dapat dikelola per MEI / key issue untuk pasangan Dari → Ke.
function exposurePanel(prov, A, B) {
  const ab = (a, b, lowerBetter = true, d = 1) => {
    if (a == null && b == null) return '<span class="muted">–</span>';
    const dl = a != null && b != null ? +(b - a).toFixed(2) : null;
    const cls = dl == null || Math.abs(dl) < 0.005 ? '' : (lowerBetter ? dl > 0 : dl < 0) ? 'bad' : 'good';
    return `<span class="ex-ab">${a == null ? '–' : fmtNum(a, d)} → <b>${b == null ? '–' : fmtNum(b, d)}</b></span>${dl != null && Math.abs(dl) >= 0.005 ? ` <span class="ex-d ${cls}">${dl > 0 ? '▲ +' : '▼ '}${fmtNum(dl, d)}</span>` : ''}`;
  };
  if (prov === 'sustainalytics') {
    const am = new Map((A.meis || []).map((m) => [m.name, m]));
    const rows = (B.meis || []).map((m) => ({ m, p: am.get(m.name) || {} }))
      .sort((x, y) => Math.abs((y.m.exposure ?? 0) - (y.p.exposure ?? 0)) - Math.abs((x.m.exposure ?? 0) - (x.p.exposure ?? 0)) || (y.m.exposure ?? 0) - (x.m.exposure ?? 0));
    if (!rows.length) return '';
    const up = rows.filter(({ m, p }) => m.exposure != null && p.exposure != null && m.exposure > p.exposure).length;
    const oa = A.overall || {}, ob = B.overall || {};
    let lead = '';
    if (oa.unmanageable != null && ob.unmanageable != null && oa.gap != null && ob.gap != null) {
      const du = ob.unmanageable - oa.unmanageable, dg = ob.gap - oa.gap;
      const why = Math.abs(du) < 0.05 && Math.abs(dg) < 0.05 ? '' : Math.abs(du) >= Math.abs(dg)
        ? `Perubahan skor terutama dari <b>risiko yang tidak dapat dikelola</b> (exposure naik/turun), bukan dari kinerja pengelolaan.`
        : `Perubahan skor terutama dari <b>celah manajemen</b>, yaitu risiko yang seharusnya bisa dikelola perusahaan.`;
      lead = `<div class="ex-lead">ESG Risk Score ${ab(A.score, B.score)} = Tidak dapat dikelola ${ab(oa.unmanageable, ob.unmanageable)} + Celah manajemen ${ab(oa.gap, ob.gap)}${oa.exposure != null ? ` · Exposure ${ab(oa.exposure, ob.exposure)}` : ''}</div>${why ? `<div class="muted small">${why}</div>` : ''}`;
    }
    // Pembanding: exposure subindustri (sebelum beta) dan rata-rata peer di tabel Peers Comparison (tanpa perusahaan sendiri).
    const peerAvg = (list) => { const o = (list || []).filter((x) => !x.self && x.exposure != null); return o.length ? { v: o.reduce((t, x) => t + x.exposure, 0) / o.length, n: o.length, tip: o.map((x) => `${x.name}: ${x.exposure}`).join(' · ') } : null; };
    const vs = (own, ref) => own == null || ref == null ? '' : ` <span class="ex-d ${own > ref + 0.05 ? 'bad' : own < ref - 0.05 ? 'good' : ''}">${own > ref + 0.05 ? 'di atas' : own < ref - 0.05 ? 'di bawah' : 'setara'}</span>`;
    const pa = peerAvg(B.peers);
    if (pa && ob.exposure != null) lead += `<div class="muted small" title="${esc(pa.tip)}">Exposure perusahaan ${fmtNum(ob.exposure)} vs rata-rata ${pa.n} peer ${fmtNum(pa.v)}${vs(ob.exposure, pa.v)}.</div>`;
    const body = rows.map(({ m, p }) => {
      const pm = peerAvg(m.peers);
      return `<tr><td>${esc(m.name)}</td><td>${ab(p.exposure, m.exposure)}</td><td>${m.subExposure != null ? `${fmtNum(m.subExposure)}${vs(m.exposure, m.subExposure)}` : '<span class="muted">–</span>'}</td><td${pm ? ` title="${esc(pm.tip)}"` : ''}>${pm ? `${fmtNum(pm.v)}${vs(m.exposure, pm.v)}` : '<span class="muted">–</span>'}</td><td>${ab(p.beta, m.beta, true, 2)}</td><td>${ab(p.unmanageable, m.unmanageable)}</td><td>${ab(p.gap, m.gap)}</td></tr>`;
    }).join('');
    return `<details class="ex-panel" open><summary><b>Risk Exposure</b> <span class="muted small">${up} isu material exposure naik</span> ${helpBtn('exposure-panel')}</summary>${lead}
      <div class="scroll"><table class="ex-tbl"><thead><tr><th>Isu Material</th><th>Exposure</th><th>Subindustri</th><th>Rata-rata peer</th><th>Beta</th><th>Tidak dapat dikelola</th><th>Celah manajemen</th></tr></thead><tbody>${body}</tbody></table></div></details>`;
  }
  const ak = new Map((A.keyIssues || []).map((k) => [k.name, k]));
  const rows = (B.keyIssues || []).filter((k) => !/Pillar$/.test(k.name) && (k.exposure != null || (ak.get(k.name) || {}).exposure != null)).map((k) => ({ k, p: ak.get(k.name) || {} }))
    .sort((x, y) => Math.abs((y.k.exposure ?? 0) - (y.p.exposure ?? 0)) - Math.abs((x.k.exposure ?? 0) - (x.p.exposure ?? 0)) || (y.k.exposure ?? 0) - (x.k.exposure ?? 0));
  if (!rows.length) return '';
  const up = rows.filter(({ k, p }) => k.exposure != null && p.exposure != null && k.exposure > p.exposure).length;
  const Q = ['', 'kuartil bawah', 'kuartil 2', 'kuartil 3', 'kuartil atas'];
  const peers = (B.peers || []).filter((x) => !x.self);
  const body = rows.map(({ k, p }) => {
    const tip = peers.map((x) => `${x.name}: ${'●'.repeat(x.quartiles[k.name] || 0)}`).join(' · ');
    const avg = k.industryAvg != null ? `${fmtNum(k.industryAvg)} <span class="ex-d ${k.score > k.industryAvg + 0.05 ? 'good' : k.score < k.industryAvg - 0.05 ? 'bad' : ''}">${k.score > k.industryAvg + 0.05 ? 'di atas' : k.score < k.industryAvg - 0.05 ? 'di bawah' : 'setara'}</span>` : '<span class="muted">–</span>';
    return `<tr><td>${esc(k.name)}</td><td title="Segmen bisnis ${fmtNum(p.bsExposure)} → ${fmtNum(k.bsExposure)} · Geografis ${fmtNum(p.geoExposure)} → ${fmtNum(k.geoExposure)}">${ab(p.exposure, k.exposure)}</td><td>${ab(p.management, k.management, false)}</td><td>${ab(p.score, k.score, false)}</td><td>${avg}</td><td${tip ? ` title="${esc(tip)}"` : ''}>${k.quartile ? `<span class="q-dots">${'●'.repeat(k.quartile)}</span> ${Q[k.quartile]}` : '<span class="muted">–</span>'}</td></tr>`;
  }).join('');
  return `<details class="ex-panel" open><summary><b>Risk Exposure</b> <span class="muted small">${up} key issue exposure naik</span> ${helpBtn('exposure-panel')}</summary>
    <div class="muted small">MSCI tidak menerbitkan rata-rata exposure industri; pembanding yang tersedia adalah rata-rata skor key issue industri dan kuartil terhadap ${peers.length || 5} peer.</div>
    <div class="scroll"><table class="ex-tbl"><thead><tr><th>Key Issue</th><th>Exposure</th><th>Management</th><th>Skor Key Issue</th><th>Rata-rata industri (skor)</th><th>Kuartil vs peer</th></tr></thead><tbody>${body}</tbody></table></div></details>`;
}

function diffGrouped(rows, prov, x, y) {
  const lab = (r) => r.dir === 'info' ? '<span class="lbl na">Berubah</span>' : `<span class="lbl ${r.dir === 'better' ? 'up' : 'down'}">${r.dir === 'better' ? '▲ Membaik' : '▼ Memburuk'}${r.delta != null ? ' ' + signed(r.delta, Number.isInteger(Math.round(r.delta * 1000) / 100) ? 1 : 2) : ''}</span>`;
  const sumArea = prov === 'msci' ? 'Rating' : 'Skor';
  const ORDER = ['ESG Risk Score', 'Kategori risiko', 'Exposure', 'Management', 'Risiko tidak dapat dikelola', 'Celah manajemen', 'Huruf rating', 'Industry-Adjusted Score', 'WAKIS'];
  const summary = rows.filter((r) => r.area === sumArea).sort((p, q) => ORDER.indexOf(p.item) - ORDER.indexOf(q.item));
  const groups = new Map();
  for (const r of rows) {
    if (r.area === sumArea) continue;
    const g = r.group || r.item;
    if (!groups.has(g)) groups.set(g, { name: g, head: null, kids: [] });
    const G = groups.get(g);
    const isHead = prov === 'msci' ? r.area === 'Key Issue' : (r.area === 'MEI' && / · Unmanaged Risk$/.test(r.item));
    if (isHead) G.head = r; else G.kids.push(r);
  }
  const AREA_LABEL = { MEI: 'Komponen MEI', Indikator: 'Indikator', Insiden: 'Insiden', 'Sub-indikator': 'Sub-indikator', Deduksi: 'Deduksi', 'Metrik Tata Kelola': 'Metrik tata kelola', Kontroversi: 'Kontroversi' };
  const list = [...groups.values()].sort((p, q) => Math.abs((q.head && q.head.delta) || 0) - Math.abs((p.head && p.head.delta) || 0) || q.kids.length - p.kids.length);
  const sumHtml = summary.length ? `<div class="cmp-kpis">${summary.map((r) => `<div class="cmp-kpi"><div class="k">${esc(r.item)}</div><div class="v">${fmtVal(r.from)} → <b>${fmtVal(r.to)}</b></div>${lab(r)}</div>`).join('')}</div>` : '';
  const grpHtml = list.map((G) => {
    const key = `${prov}|${G.name}`;
    const open = ui.cmpOpen === key;
    const nb = G.kids.filter((r) => r.dir === 'better').length, nw = G.kids.filter((r) => r.dir === 'worse').length;
    const headTxt = G.head ? `${prov === 'msci' ? 'Skor' : 'Unmanaged'} ${fmtVal(G.head.from)} → <b>${fmtVal(G.head.to)}</b> ${lab(G.head)}` : '';
    const kids = G.kids.map((r) => `<div class="cmp-kid"><span class="small muted">${esc(AREA_LABEL[r.area] || r.area)}</span><span>${esc(r.area === 'MEI' ? r.item.split(' · ').pop() : r.item)}</span><span class="num">${fmtVal(r.from)}</span><span class="num b">${fmtVal(r.to)}</span><span>${lab(r)}</span></div>`).join('');
    const jump = prov === 'sustainalytics' ? `<button type="button" class="linkbtn small" data-act="goto-sus" data-v="${esc(G.name)}">Lihat MEI ini di breakdown ↓</button>`
      : `<button type="button" class="linkbtn small" data-act="goto-msci" data-v="${esc(G.name)}">Lihat key issue ini di breakdown ↓</button>`;
    return `<div class="cmp-grp ${open ? 'open' : ''}">
      <button type="button" class="cmp-grp-head" data-act="cmp-open" data-v="${esc(key)}" aria-expanded="${open}">
        <span class="b">${esc(G.name)}</span><span class="small">${headTxt}</span>
        <span class="small muted">${G.kids.length ? `${G.kids.length} rincian${nw ? ` · <span class="bad b">${nw} memburuk</span>` : ''}${nb ? ` · <span class="good b">${nb} membaik</span>` : ''}` : ''}</span>
        <span class="link small">${open ? 'Tutup ▲' : 'Rincian ▼'}</span></button>
      ${open ? `<div class="cmp-kids"><div class="cmp-kid head"><span>Jenis</span><span>Item</span><span>${esc(fmtDate(x.date))}</span><span>${esc(fmtDate(y.date))}</span><span>Perubahan</span></div>${kids || '<div class="muted small pad">Tidak ada rincian.</div>'}<div class="pad">${jump}</div></div>` : ''}
    </div>`;
  }).join('');
  const title = prov === 'msci' ? `Per key issue ${helpBtn('ias-wakis')}` : `Per MEI ${helpBtn('mei-apa')}`;
  return sumHtml + (list.length ? `<div class="cmp-grp-title">${title}</div>${grpHtml}` : '');
}

// Pasangan pembanding: pilihan pengguna (Dari/Ke), bawaan = laporan terbaru vs full update terakhir (atau laporan sebelumnya).
function pairSel(prov) {
  const list = listSnapshots(P, prov).filter(hasDetail);
  const sel = ui.cmp[prov];
  let a = sel && sel.a ? list.find((x) => x.id === sel.a) : null, b = sel && sel.b ? list.find((x) => x.id === sel.b) : null;
  if (!a || !b) { const d = comparePair(P, prov); a = a || d.a; b = b || d.b; if (a && b && a.id === b.id) a = d.a; }
  if (a && b && a.date > b.date) [a, b] = [b, a];
  return { a, b, list };
}
const pairIds = (prov) => { const r = pairSel(prov); return r.a && r.b && r.a.id !== r.b.id ? { a: r.a.id, b: r.b.id } : null; };

function compareCard(prov) {
  const list = listSnapshots(P, prov);
  if (!list.length) return '';
  const pr = pairSel(prov);
  const A = pr.a, B = pr.b;
  const color = prov === 'msci' ? '#1D4ED8' : '#6D28D9';
  const label = (x) => prov === 'msci' ? (x.letter ? `${x.letter} · WAKIS ${fmtNum(x.wakis)}` : `WAKIS ${fmtNum(x.wakis)}`) : `${fmtNum(x.score)} ${x.category || ''}`;
  const fullName = prov === 'msci' ? 'rating action' : 'full update';
  // Titik riwayat: hanya laporan asli (titik Momentum tidak ditampilkan agar tidak membingungkan).
  const shownList = list.filter((x) => x.origin !== 'momentum');
  const dots = shownList.map((x) => `<span class="snap-dot ${x.kind} ${B && x.id === B.id ? 'is-b' : ''} ${A && x.id === A.id ? 'is-a' : ''} ${hasDetail(x) ? '' : 'no-detail'}" title="${esc(fmtDate(x.date))}${hasDetail(x) ? '' : ' · hanya skor total'}">
      <i style="border-color:${color};${x.kind === 'full' ? `background:${color}` : ''}"></i><span class="d">${esc(fmtDate(x.date))}</span><span class="v">${esc(label(x))}</span></span>`).join('<span class="snap-line"></span>');
  const kindTxt = (x) => (x.kind === 'full' ? (prov === 'msci' ? 'rating action' : 'full update') : x.kind === 'legacy' ? 'format lama' : 'parsial');
  // Dropdown Dari/Ke: semua laporan urut waktu, dikelompokkan per rating (full update / rating action) beserta parsialnya.
  const groups = [];
  for (const x of shownList) {
    const key = x.kind === 'legacy' ? 'legacy' : x.kind === 'full' ? x.date : /^\d{4}-\d{2}-\d{2}$/.test(x.base || '') ? x.base : 'lain';
    let g = groups.find((q) => q.key === key);
    if (!g) groups.push(g = { key, items: [] });
    g.items.push(x);
  }
  const gLabel = (g) => g.key === 'legacy' ? 'Format lama (sebelum Global Access)' : g.key === 'lain' ? 'Lainnya'
    : `Rating ${g.key.slice(0, 4)} · ${fullName} ${fmtDate(g.key)}`;
  const optTxt = (x) => `${fmtDate(x.date)} · ${kindTxt(x)} · ${label(x).trim()}${hasDetail(x) ? '' : ' (skor saja)'}`;
  const opts = (sel) => groups.map((g) => `<optgroup label="${esc(gLabel(g))}">${g.items.map((x) => `<option value="${esc(x.id)}" ${sel && x.id === sel.id ? 'selected' : ''} ${hasDetail(x) ? '' : 'disabled'}>${esc(optTxt(x))}</option>`).join('')}</optgroup>`).join('');
  const seg = pr.list.length >= 2 ? `<div class="cmp-pick"><label>Dari <select data-bind="cmp-a" data-key="${prov}">${opts(A)}</select></label><span class="muted">→</span><label>Ke <select data-bind="cmp-b" data-key="${prov}">${opts(B)}</select></label></div>` : '';
  const missFull = B && B.kind === 'partial' && /^\d{4}-\d{2}-\d{2}$/.test(B.base || '') && !shownList.some((x) => x.date === B.base) ? `<div class="muted small">Laporan ${fullName} ${esc(fmtDate(B.base))} belum diunggah.</div>` : '';
  const scoreOnly = shownList.filter((x) => !hasDetail(x));
  const soNote = scoreOnly.length ? `<div class="warn-note small">Hanya skor total terbaca (tanpa rincian indikator): ${scoreOnly.map((x) => `${esc(fmtDate(x.date))} (${esc(label(x))})`).join(', ')}. Laporan ini tidak dipakai sebagai pembanding indikator.</div>` : '';
  let body;
  if (!A || !B || A.id === B.id) body = `<p class="muted small">${!B ? 'Belum ada laporan dengan rincian indikator.' : A && A.id === B.id ? 'Pilih dua laporan yang berbeda.' : 'Perbandingan muncul setelah ada laporan kedua.'}</p>`;
  else {
    const rows = diffSnapshots(A, B).sort((p, q) => AREA_ORDER.indexOf(p.area) - AREA_ORDER.indexOf(q.area) || Math.abs(q.delta || 0) - Math.abs(p.delta || 0));
    const better = rows.filter((r) => r.dir === 'better').length, worse = rows.filter((r) => r.dir === 'worse').length;
    body = `<div class="cmp-sum"><span class="cmp-range"><b>${esc(fmtDate(A.date))}</b> <span class="muted">${kindTxt(A)}</span> → <b>${esc(fmtDate(B.date))}</b> <span class="muted">${kindTxt(B)}</span></span>`
      + (rows.length ? `<span class="pill neutral">${rows.length} perubahan</span><span class="pill ok">${better} membaik</span><span class="pill warn">${worse} memburuk</span></div>` + diffGrouped(rows, prov, A, B)
        : '</div><p class="muted small">Tidak ada perubahan di antara dua laporan ini.</p>');
    body = body.replace('</div>', `</div>${exposurePanel(prov, A, B)}`);
  }
  return `<section class="card"><div class="card-head"><div><h2>Riwayat Pembaruan ${helpBtn('snapshot')}</h2><div class="muted small">${shownList.length} laporan · ● ${fullName} ○ parsial${shownList.some((x) => x.kind === 'legacy') ? ' ◇ format lama' : ''}</div></div>
      ${A && B && A.id !== B.id ? `<button type="button" data-act="ppt" data-v="${prov}" class="btn primary small" title="PPT memakai pembanding yang dipilih" ${ui.pptBusy ? 'disabled' : ''}>${ui.pptBusy === prov ? 'Menyusun…' : 'Unduh PPT'}</button>` : ''}</div>
    ${seg}${missFull}<div class="snap-line-wrap">${dots}</div>${soNote}${body}</section>`;
}

function msciDetail(k, L, base) {
  const m2 = msciModel(P);
  const min = base.min ?? L.min, max = base.max ?? L.max;
  const per = iasPerPoint(k.weight, min, max);
  const gapAvg = k.industryAvg != null ? k.score - k.industryAvg : null;
  const baseKiName = k.name.replace(/ Pillar$/, '');

  const extractedSubs = k.subIndicators || [];
  const hasDed = extractedSubs.some((s) => s.level === 'deduction');
  const ll = new Map(buildMsciLonglist(P).map((x) => [x.id, x]));
  const subRows = [];
  for (const s of extractedSubs) {
    if (/^theme/.test(s.level || '') && hasDed) continue;
    if (s.deduction != null && s.deduction >= 0) continue;
    const item = ll.get(`msci-sub::${s.keyIssue}::${s.name}`);
    const full = s.score != null && s.score >= 10;
    subRows.push({
      name: s.name,
      group: s.theme || ({ practice: 'Praktik', performance: 'Kinerja', theme: 'Tema', themeDeduction: 'Tema' }[s.level] || ''),
      score: s.score, delta: s.delta, weight: s.weight, deduction: s.deduction,
      note: item ? item.practice : (s.note || ''),
      action: full ? '' : item ? item.action : msciRec(k.name),
      edited: item && item.edited, id: item ? item.id : null, status: item ? item.status : null
    });
  }
  if (!extractedSubs.length) {
    for (const c of MSCI_SUB_CATALOG.filter((x) => x.keyIssue.toLowerCase() === baseKiName.toLowerCase())) {
      const item = ll.get(`msci-sub::${baseKiName}::${c.name}`);
      subRows.push({ name: c.name, group: 'Katalog', score: null, delta: null, weight: null, deduction: null, note: item ? item.practice : '', action: item ? item.action : c.action, edited: item && item.edited, id: item ? item.id : null, status: item ? item.status : null });
    }
  }
  subRows.sort((x, y) => (x.deduction ?? x.score ?? 99) - (y.deduction ?? y.score ?? 99));

  const cols = 'grid-template-columns:1.5fr .6fr .7fr minmax(170px,1.2fr) 1.4fr 1.7fr';
  const tables = (m2.latestUpdate && m2.latestUpdate.dataTables) || (m2.latest && m2.latest.dataTables) || {};
  const msciFy = (name) => {
    const ids = metricIdsFor(name).filter((id) => tables[id]);
    if (!ids.length) return '<span class="muted small">–</span>';
    const fy = Math.max(...ids.flatMap((id) => Object.keys(tables[id].byYear).map(Number)));
    return fyCell(fy, ids, ids.map((id) => ({ id, label: 'MSCI', value: tables[id].byYear[fy], text: tables[id].byYear[fy] != null ? `${fmtN(tables[id].byYear[fy])} ${tables[id].unit}` : '' })));
  };
  const subTableHtml = subRows.length ? `
    <div class="scroll"><div class="itbl" style="min-width:1080px">
      <div class="ihead" style="${cols}"><span>Sub-Indikator</span><span>Kelompok</span><span>Skor ${helpBtn('msci-subscore')}</span><span>Data FY ${helpBtn('data-fy')}</span><span>Kondisi</span><span>Tindak Lanjut</span></div>
      ${subRows.map((sr) => {
        const valTxt = sr.deduction != null
          ? `<span class="bad b">${sr.deduction.toFixed(2)}</span>`
          : sr.score != null ? `<b>${fmtNum(sr.score)}</b>${sr.delta ? ` <span class="small ${sr.delta > 0 ? 'good' : 'bad'}">${sr.delta > 0 ? '▲' : '▼'} ${Math.abs(sr.delta).toFixed(1)}</span>` : ''}${sr.weight != null ? `<div class="muted small">bobot ${fmtNum(sr.weight)}%</div>` : ''}` : '<span class="muted small">–</span>';
        return `<div class="irow" style="${cols}">
          <span class="b">${esc(sr.name)}</span>
          <span class="small muted">${esc(sr.group)}</span>
          <span class="num small">${valTxt}</span>
          <div class="i-fy">${msciFy(sr.name)}</div>
          <span class="m small">${esc(sr.note || '–')}</span>
          <span class="small" style="color:var(--navy)">${sr.action ? esc(sr.action) + (sr.edited ? ' <span class="pill neutral">Disunting</span>' : '') : '<span class="good">Sudah optimal</span>'}${sr.id ? `<div class="trk"><span class="st ${sr.status === 'Selesai' ? 'done' : sr.status && sr.status !== 'Belum Mulai' ? 'prog' : ''}">${esc(sr.status || 'Belum Mulai')}</span><button type="button" class="linkbtn small" data-act="goto-aksi" data-v="msci|${esc(sr.id)}">Sunting tindak lanjut →</button></div>` : ''}</span>
        </div>`;
      }).join('')}
    </div></div>
    <div class="muted small" style="margin-top:6px">Skor key issue setelah tindak lanjut diisi di Prioritas Aksi; dampaknya langsung dihitung di WAKIS/IAS.</div>` : '';

  return `<div class="detail">
    <div class="tactical-strip">
      <div><b>Definisi:</b> ${esc(MSCI_KI[k.name] || k.name)}</div>
      <div style="display:flex;align-items:center;gap:6px">
        ${k.industryAvg != null ? `<span class="pill ${gapAvg >= 0 ? 'ok' : 'warn'}">Industri: ${k.industryAvg} (${signed(gapAvg)})</span>` : ''}
        ${per != null ? `<span class="muted small">+1 poin = <b>+${per.toFixed(2)} IAS</b></span>` : ''}
      </div>
    </div>
    ${subTableHtml}
    ${(m2.srSignals[k.name] || []).length ? `<div class="recs"><div class="k">Sinyal dari SR ${m2.srNew}</div><ul>${m2.srSignals[k.name].map((x) => `<li class="${x.dir === 'up' ? 'good' : x.dir === 'down' ? 'bad' : ''}">${esc(x.text)}</li>`).join('')}</ul></div>` : ''}
    ${(k.notes || []).length ? `<div class="recs"><div class="k">Ringkasan Catatan MSCI</div><ul>${k.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------- dokumen & pengaturan gabungan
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
  const item = (title, main, sub, badge) => `<div class="lr"><div><div class="k">${title}</div><div class="b">${main}</div><div class="muted small">${sub}</div></div>${badge || ''}</div>`;
  return `<section class="latest" aria-label="Ringkasan dokumen aktif">
    ${L.sus ? item('Sustainalytics', fmtDate(L.sus.update), `Edisi ${L.sus.edition} · FY${L.sus.fy}`, pill('neutral', `FY${L.sus.fy}`)) : item('Sustainalytics', 'Belum ada', 'Unggah PDF di Pengaturan')}
    ${L.msci ? item('MSCI', L.msci.update ? fmtDate(L.msci.update) : '–', `Rating ${esc(L.msci.letter || '–')} · FY${L.msci.fy || '–'}`, pill('info', esc(L.msci.letter || '–'))) : item('MSCI', 'Belum ada', 'Unggah PDF di Pengaturan')}
    ${item('Sustainability Report', L.sr ? `SR ${L.sr}` : 'Belum ada', L.sr ? `Kinerja FY${L.sr}` : 'Unggah SR di Pengaturan', L.sr ? pill('ok', 'Aktif') : '')}
  </section>`;
}

function docStatus(d, latest) {
  if (d.provider === 'unknown') return ['warn', 'Tidak relevan'];
  if (d.provider === 'methodology') return ['neutral', 'Referensi'];
  if (d.provider === 'sr') return years(P.sr).pop() === d.year ? ['ok', 'Aktif'] : ['neutral', 'Historis'];
  const top = d.provider === 'sustainalytics' ? latest.sus && latest.sus.doc : latest.msci && latest.msci.doc;
  return top && top.name === d.name ? ['ok', 'Aktif'] : ['neutral', 'Arsip'];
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
  removeSnapshotsOfDoc(P, hash);
  idbDel(`pdf:${hash}`);
  ui.cmp = { sustainalytics: null, msci: null };
  delete P.docs[hash];
  return removed;
}

function viewSettings() {
  const subTabs = [
    ['docs', 'Repositori Dokumen'],
    ['targets', 'Target KPI & Kejadian'],
    ['general', 'Profil & Cadangan']
  ];
  const subNav = `<div class="tabs" role="tablist" aria-label="Submenu pengaturan">${subTabs.map(([k, l]) => `<button class="tab ${ui.cfgTab === k ? 'on' : ''}" data-act="cfg-tab" data-v="${k}">${l}</button>`).join('')}</div>`;
  const body = ui.cfgTab === 'targets' ? panelTargets() : ui.cfgTab === 'general' ? panelGeneral() : panelDocuments();
  return `<div class="page-head"><h1>Pengaturan &amp; Konfigurasi Data</h1><span class="muted small">Kelola sumber laporan, target KPI tahunan, dan cadangan proyek</span></div>${subNav}${body}`;
}

function panelDocuments() {
  const batch = ui.batch.map((b) => `<div class="drow"><span class="fname">${esc(b.name)}</span><span>${esc(b.label || '…')}</span><span>${esc(b.yearText || '')}</span><span class="${b.state === 'error' || b.state === 'dup' ? 'bad' : b.state === 'ok' ? 'good' : 'muted'}">${esc(b.status)}</span></div>${b.notes && b.notes.length ? `<div class="dnotes">${b.notes.map(esc).join('<br>')}</div>` : ''}`).join('');
  return `<div class="row">
      <section class="grow">
        <label class="drop" id="drop" tabindex="0">${icon('upload')}<b>Unggah Laporan PDF</b><span class="muted small">Mendukung laporan Sustainalytics, MSCI ESG Ratings, dan Sustainability Report</span><span class="link">Pilih Berkas PDF</span><input type="file" id="file" accept="application/pdf" multiple hidden></label>
        ${ui.batch.length ? `<div class="card tight"><div class="drow head"><span>Berkas</span><span>Kategori</span><span>Periode</span><span>Status</span></div>${batch}</div>` : ''}
      </section>
      <section class="card side">${coverage()}</section>
    </div>
    ${extractionCheck()}
    ${docsTable()}`;
}

function docsTable() {
  const latest = latestReports();
  const docs = Object.entries(P.docs).map(([h, d]) => [h, docInfo(d)]).sort((a, b) => (b[1].addedAt || b[1].updateDate || '').localeCompare(a[1].addedAt || a[1].updateDate || ''));
  const irrelevant = docs.filter(([, d]) => d.provider === 'unknown').length;
  return `<section class="card"><div class="card-head"><div><h2>Daftar Dokumen Terunggah</h2><div class="muted small">Riwayat berkas laporan dan tanggal pembaruan data</div></div>${irrelevant ? `<button class="btn sm danger" data-act="del-irrelevant">Hapus ${irrelevant} Tidak Relevan</button>` : ''}</div>
    ${docs.length ? `<div class="scroll"><div class="tbl" style="min-width:940px"><div class="thead docs"><span>Nama Berkas</span><span>Kategori</span><span>Tgl. Unggah</span><span>Tgl. Laporan</span><span>Tgl. Rating</span><span>Status</span><span></span></div>${docs.map(([h, d]) => {
      const st = docStatus(d, latest);
      const uploadedAt = d.addedAt ? fmtDate(d.addedAt.slice(0, 10)) : '–';
      const sn = ['sustainalytics', 'msci'].includes(d.provider) ? snapshotOfDoc(P, h) : null;
      const isM = d.provider === 'msci';
      const kindSel = sn ? `<select class="doc-kind" data-bind="doc-kind" data-key="${h}" aria-label="Jenis laporan" title="Jenis laporan; ubah bila hasil baca salah">
          ${[['', `Otomatis (${(isM ? { full: 'rating action', partial: 'update' } : { full: 'full update', partial: 'parsial', legacy: 'format lama' })[sn.autoBase === undefined ? sn.kind : (sn.autoBase === 'legacy' ? 'legacy' : sn.autoBase === sn.date ? 'full' : 'partial')] || sn.kind})`], ...(isM ? [['full', 'Rating action'], ['partial', 'Update']] : [['full', 'Full update'], ['partial', 'Parsial'], ['legacy', 'Format lama']])].map(([v, t]) => `<option value="${v}" ${(sn.kindOverride || '') === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>` : '';
      const dateCell = sn && !isM ? `<input type="date" class="doc-date" value="${esc(sn.date)}" data-bind="doc-date" data-key="${h}" aria-label="Tanggal laporan" title="Tanggal laporan; ubah bila salah baca">` : (d.updateDate ? fmtDate(d.updateDate) : d.provider === 'sr' ? `FY${d.year}` : '–');
      return `<div class="trow docs"><span class="fname b">${esc(d.name)}</span><span class="small">${esc(d.label || d.type)}${kindSel}</span><span class="num small m">${uploadedAt}</span><span class="num b">${dateCell}</span><span class="num m small">${d.ratingDate ? fmtDate(d.ratingDate) : '–'}</span><span>${pill(st[0], st[1])}</span><button class="btn sm ghost" data-act="del-doc" data-v="${h}">Hapus</button></div>`;
    }).join('')}</div></div>` : '<p class="muted">Belum ada berkas yang diunggah.</p>'}</section>`;
}

function coverage() {
  const msciYears = byDate(P.msci).map((a) => +a.date.slice(0, 4));
  const ys = [...years(P.sr), ...years(P.sus), ...msciYears];
  const s = susModel(P);
  if (s.latest) ys.push(s.targetYear);
  const span = ys.length ? Math.min(6, Math.max(...ys) - Math.min(...ys) + 1) : 0;
  const all = ys.length ? Array.from({ length: span }, (_, i) => Math.max(...ys) - span + 1 + i) : [];

  const block = (state, tip, code = '') => `<span class="cov-block ${state}" title="${esc(tip)}">${esc(code)}</span>`;
  const row = (label, fn) => `<span class="cov-l">${label}</span>${all.map(fn).join('')}`;

  return `<h2>Kelengkapan Data</h2>
    <div class="cov-legend">
      <span><i class="cov-dot ready"></i>Tersedia</span>
      <span><i class="cov-dot est"></i>Estimasi / Proyeksi</span>
      <span><i class="cov-dot empty"></i>Belum Tersedia</span>
    </div>
    ${all.length ? `<div class="covgrid" style="grid-template-columns:1.7fr repeat(${all.length},minmax(0,1fr))"><span></span>${all.map((y) => `<span class="muted small c num">${y}</span>`).join('')}
      ${row('Sustainability Report', (y) => (P.sr[y] ? block('ready', `SR ${y} tersedia`, '✓') : block('empty', `SR ${y} belum tersedia`)))}
      ${row('Sustainalytics', (y) => {
        if (P.sus[y]) return block('ready', P.sus[y].summaryOnly ? `Data ringkas ${y} tersedia` : `Laporan Sustainalytics ${y} tersedia`, '✓');
        if (s.latest && y === s.targetYear && s.hasProjection) return block('est', `Proyeksi skor ${y} aktif`, '•');
        return block('empty', `Data ${y} belum tersedia`);
      })}
      ${row('MSCI', (y) => {
        const n = byDate(P.msci).filter((a) => a.date.startsWith(String(y)));
        if (n.length) {
          const lastLetter = n[n.length - 1].letter || '✓';
          return block('ready', `Rating resmi ${y}: ${lastLetter}`, lastLetter);
        }
        if (byDate(P.msciUpdates).some((u) => u.date.startsWith(String(y)))) {
          return block('est', `Indikasi pembaruan ${y}`, '•');
        }
        return block('empty', `Data ${y} belum tersedia`);
      })}
    </div>` : '<p class="muted small">Unggah dokumen untuk melihat matriks ketersediaan data.</p>'}`;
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
  return `<section class="card"><div class="card-head"><div><h2>Koreksi &amp; Input Manual Data</h2><div class="muted small">Buka lipatan di bawah untuk menyesuaikan angka ekstraksi atau menambah data historis</div></div><div class="form-row"><button class="btn sm" data-act="add-sus">+ Sustainalytics</button><button class="btn sm" data-act="add-msci">+ MSCI</button></div></div>
    <details class="fold-card"><summary>Data Sustainalytics (${susYears.length} edisi)</summary><div class="fold-body">${susRows ? `<div class="scroll"><div class="tbl" style="min-width:780px"><div class="thead ex"><span>Tahun</span><span>Risk Score</span><span>Exposure</span><span>Management</span><span>Data FY</span><span>Sumber</span><span></span></div>${susRows}</div></div>` : '<p class="muted small">Belum ada data.</p>'}</div></details>
    <details class="fold-card"><summary>Data MSCI (${msciList.length} riwayat)</summary><div class="fold-body">${msciRows ? `<div class="scroll"><div class="tbl" style="min-width:860px"><div class="thead exm"><span>Tanggal</span><span>Huruf</span><span>IAS</span><span>WAKIS</span><span>Min</span><span>Max</span><span>Sumber</span><span></span></div>${msciRows}</div></div>` : '<p class="muted small">Belum ada data.</p>'}</div></details>
  </section>`;
}

function inp(path, value, label, step) {
  return `<label class="fld"><span class="sr-only">${esc(label || path)}</span><input type="number" step="${step || 'any'}" value="${value ?? ''}" placeholder="${esc(label || '')}" data-bind="field" data-path="${esc(path)}"></label>`;
}

function panelTargets() {
  const ys = [...years(P.sus), ...byDate(P.msci).map((a) => +a.date.slice(0, 4)), ...years(P.targets.sus), ...years(P.targets.msci)];
  const now = new Date().getFullYear();
  const from = Math.max(ys.length ? Math.min(...ys) : now - 2, now - 3);
  const to = Math.max(now + 3, ...(ys.length ? ys : [now]));
  const rows = Array.from({ length: to - from + 1 }, (_, i) => from + i).map((y) => {
    const t = P.targets.msci[y] || '';
    const ts = P.targets.sus[y] ?? '';
    return `<div class="trow tgt"><span class="b num">${y}</span>
      <label class="fld"><select data-bind="target-msci" data-v="${y}"><option value="">–</option>${LETTERS.slice().reverse().map((l) => `<option ${t === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <span class="muted small num">${t ? `IAS ≥ ${minScoreOf(t).toFixed(2)}` : ''}</span>
      <label class="fld"><input type="number" step="0.1" min="0" value="${ts}" placeholder="Skor maks." data-bind="target-sus" data-v="${y}"></label>
      <span class="muted small">${ts !== '' ? scoreCategory(+ts) : ''}</span></div>`;
  }).join('');
  const ev = P.events.slice().sort((a, b) => a.year - b.year).map((e) => `<div class="trow evt"><span class="num">${e.year}</span><span>${esc(e.provider)}</span><span>${esc(e.text)}</span><span>${pill(e.source === 'Manual' ? 'neutral' : 'info', e.source)}</span><button class="btn sm ghost" data-act="del-event" data-v="${esc(e.id)}">Hapus</button></div>`).join('');
  return `<section class="card"><h2>Target KPI Tahunan</h2><div class="muted small" style="margin-bottom:10px">Target ini ditampilkan sebagai garis acuan pada grafik tren dashboard</div>
      <div class="scroll"><div class="tbl" style="min-width:600px"><div class="thead tgt"><span>Tahun</span><span>Target MSCI</span><span>Batas IAS</span><span>Target Sustainalytics</span><span>Kategori</span></div>${rows}</div></div></section>
    <section class="card"><h2>Kejadian Material &amp; Kontroversi</h2>
      <div class="form-row"><label class="fld"><span>Tahun</span><input type="number" id="ev-year" value="${now}"></label><label class="fld"><span>Lembaga</span><select id="ev-prov"><option>Sustainalytics</option><option>MSCI</option></select></label><label class="fld grow"><span>Keterangan Kejadian</span><input id="ev-text" placeholder="Contoh: Kebijakan dekarbonisasi baru"></label><button class="btn" data-act="add-event">Tambah</button></div>
      ${ev ? `<div class="tbl"><div class="thead evt"><span>Tahun</span><span>Lembaga</span><span>Kejadian</span><span>Sumber</span><span></span></div>${ev}</div>` : '<p class="muted small">Belum ada kejadian material.</p>'}</section>`;
}

function panelGeneral() {
  return `<section class="card"><h2>Profil Perusahaan</h2><div class="form-row"><label class="fld grow"><span>Nama Perusahaan</span><input value="${esc(P.settings.company)}" data-bind="company"></label><label class="fld grow"><span>Situs Web</span><input value="${esc(P.settings.website)}" data-bind="website"></label></div></section>
    <section class="card"><h2>Cadangan Data Proyek</h2><p class="muted small">Simpan atau pulihkan seluruh data proyek dalam format JSON</p>
      <div class="form-row"><button class="btn primary" data-act="export-project">Save All Data</button><label class="btn">Impor Proyek<input type="file" id="import" accept="application/json" hidden></label><button class="btn danger" data-act="reset">Hapus Semua Data</button></div>
      <p class="muted small">Terakhir disimpan: ${P.updatedAt ? new Date(P.updatedAt).toLocaleString('id-ID') : '–'}</p></section>`;
}

// ---------------------------------------------------------------- upload
async function handleFiles(files) {
  if (ui.busy) return;
  ui.busy = true;
  const list = [...files].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  ui.batch = list.map((f) => ({ name: f.name, status: 'Menunggu', state: 'wait' }));
  ui.uploadNotes = [];
  render();
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    const f = list[i], b = ui.batch[i];
    try {
      const buf = await f.arrayBuffer();
      const hash = await sha256(buf);
      // Berkas lama yang belum punya snapshot (diunggah sebelum v2.4 atau sempat tertimpa) boleh diproses ulang.
      const known = P.docs[hash];
      // Laporan rating lama tanpa PDF tersimpan juga diproses ulang agar screenshot bukti tersedia.
      const needsSnap = known && ['sustainalytics', 'msci', 'sr'].includes(known.provider) && (known.provider === 'sr' ? !(await idbGet(`pdf:${hash}`)) : (!(P.snapshots || []).some((x) => x.doc === hash) || !(await idbGet(`pdf:${hash}`))));
      if ((known && !needsSnap) || seen.has(hash)) { Object.assign(b, { status: 'Duplikat', state: 'dup', label: P.docs[hash] ? P.docs[hash].label : 'Berkas sama' }); render(); continue; }
      seen.add(hash);
      b.status = 'Membaca PDF…'; render();
      const keep = buf.slice(0); // pdf.js memindahkan buffer ke worker; simpan salinan untuk bukti PPT
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
      const pages = await extractPages(doc, (d, t) => { if (d % 10 === 0 || d === t) { b.status = `Halaman ${d}/${t}`; render(); } });
      const r = analyzeDocument(pages);
      await commit(r, pages, f.name, hash, b);
      if (r.type === 'sustainalytics' || r.type === 'msci' || r.type === 'sr') await idbPut(`pdf:${hash}`, keep);
      if (/^(Halaman|Membaca)/.test(b.status)) b.status = 'Selesai dibaca';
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
  if (ui.uploadNotes.length) toast(ui.uploadNotes.join(' | '), 9000);
}

// Samakan data edisi (dipakai Dashboard) dengan jenis/tanggal laporan yang diubah pengguna.
function syncSusEdition(hash, oldDate, sn) {
  const fullDate = sn.kind === 'full' ? sn.date : /^\d{4}-\d{2}-\d{2}$/.test(sn.base || '') ? sn.base : null;
  const d = P.docs[hash];
  if (d) { d.updateDate = sn.date; d.ratingDate = fullDate; }
  for (const [y, e] of Object.entries(P.sus)) {
    if (!e || e.summaryOnly || e.lastUpdate !== oldDate) continue;
    e.lastUpdate = sn.date;
    if (fullDate) e.fullUpdate = fullDate; else if (sn.kind === 'legacy') e.fullUpdate = null;
    // Full update menentukan tahun edisi.
    const ny = sn.kind === 'full' ? +sn.date.slice(0, 4) : null;
    if (ny && ny !== +y && (!P.sus[ny] || P.sus[ny].summaryOnly || (P.sus[ny].lastUpdate || '') <= sn.date)) {
      P.sus[ny] = Object.assign({}, e, { editionYear: ny }); delete P.sus[y];
      sn.editionYear = ny;
      if (d) { d.year = ny; d.label = `Sustainalytics ${ny}`; }
    }
  }
  // Laporan lain ikut menyesuaikan pasangan full update-nya.
  for (const [y, e] of Object.entries(P.sus)) {
    if (!e || e.summaryOnly || !e.lastUpdate) continue;
    const x = (P.snapshots || []).find((q) => q.provider === 'sustainalytics' && q.origin === 'report' && q.date === e.lastUpdate);
    if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.base || '')) continue;
    e.fullUpdate = x.base;
    const ny = +x.base.slice(0, 4);
    if (ny !== +y && (!P.sus[ny] || P.sus[ny].summaryOnly || (P.sus[ny].lastUpdate || '') <= e.lastUpdate)) {
      P.sus[ny] = Object.assign({}, e, { editionYear: ny }); delete P.sus[y]; x.editionYear = ny;
    }
  }
}

// Simpan laporan sebagai snapshot dan catat ringkasan perubahan terhadap laporan sebelumnya.
function noteSnapshot(r, name, hash, b) {
  const res = addSnapshots(P, r, { name, hash });
  if (!res) return;
  const prov = r.type;
  const list = listSnapshots(P, prov);
  const i = list.indexOf(res.snap);
  const prev = i > 0 ? list[i - 1] : null;
  const n = prev ? diffSnapshots(prev, res.snap).length : 0;
  const kind = res.snap.kind === 'partial' ? 'Pembaruan parsial' : res.snap.kind === 'legacy' ? 'Laporan format lama' : 'Pembaruan penuh';
  b.status += ` · ${kind} ${fmtDate(res.snap.date)}${prev ? `: ${n} perubahan` : ''}`;
  if (res.added) ui.uploadNotes.push(`${prov === 'msci' ? 'MSCI' : 'Sustainalytics'} · ${kind} ${fmtDate(res.snap.date)}${prev ? ` · ${n} perubahan vs ${fmtDate(prev.date)}` : ''}`);
  ui.cmp[prov] = null; // pembanding kembali otomatis
}

async function commit(r, pages, name, hash, b) {
  const doc = { name, type: r.type, addedAt: new Date().toISOString() };
  b.notes = [];
  if (r.type === 'sustainalytics') {
    if (!r.lastUpdate) {
      // Tanggal laporan wajib ada agar laporan bisa diurutkan. Format "Last Full Update" tidak mencantumkan
      // tanggal laporan, jadi diambil dari nama berkas unduhan Sustainalytics: ..._MM_DD_YYYY.pdf.
      const nm = name.replace(/^[0-9a-f]{8}-/i, '');
      const fA = /(?:^|[_\s-])(\d{1,2})[_.-](\d{1,2})[_.-](20\d{2})(?=\D|$)/.exec(nm); // MM_DD_YYYY
      const fB = /(?:^|\D)(\d{2})(\d{2})(20\d{2})(?=\D|$)/.exec(nm);                    // DDMMYYYY
      const ok = (y, mo, d) => +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
      const auto = fA ? (ok(fA[3], fA[1], fA[2]) || ok(fA[3], fA[2], fA[1])) : fB ? ok(fB[3], fB[2], fB[1]) : null;
      if (auto && (!r.fullUpdate || auto >= r.fullUpdate)) {
        r.lastUpdate = auto;
        b.notes.push(`Tanggal laporan ${fmtDate(auto)} diambil dari nama berkas. Ubah di Daftar Dokumen bila keliru.`);
      } else {
        const v = prompt(`Tanggal laporan ${name} tidak tercantum di dokumen.\nIsi tanggal laporan ini (YYYY-MM-DD):`, auto || new Date().toISOString().slice(0, 10));
        if (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim())) r.lastUpdate = v.trim();
      }
    } else if (r.dateFrom === 'full') b.notes.push(`Tidak ada perubahan sesudah full update ${fmtDate(r.fullUpdate)}; laporan ini dicatat sebagai full update.`);
    if (r.score == null) {
      const v = prompt(`ESG Risk Score (rating) pada ${name} tidak terbaca.\nIsi skornya (mis. 24.1):`, '');
      if (v && !isNaN(parseFloat(v.replace(',', '.')))) { r.score = parseFloat(v.replace(',', '.')); r.category = scoreCategory(r.score); }
    }
    const resolved = resolveSusPartial(P, r);
    const y = r.editionYear;
    if (y == null || r.score == null) { Object.assign(b, { status: 'Tahun edisi atau skor tidak terbaca', state: 'err', label: 'Sustainalytics' }); return; }
    // Laporan lama tetap disimpan sebagai snapshot, tetapi tidak menggantikan data edisi yang lebih baru.
    const cur = P.sus[y];
    const isOlder = cur && !cur.summaryOnly && cur.lastUpdate && r.lastUpdate && cur.lastUpdate > r.lastUpdate;
    const sameNoDetail = cur && cur.lastUpdate === r.lastUpdate && !(r.meis || []).length && (cur.meis || []).length && !cur.meisFrom;
    if (sameNoDetail) b.notes.push('Laporan tanggal ini sudah tersimpan lengkap; rincian yang ada dipertahankan.');
    else if (!isOlder) P.sus[y] = Object.assign({}, resolved, { source: `Laporan PDF (${name})` });
    else b.notes.push(`Laporan ini lebih lama dari data aktif (${fmtDate(cur.lastUpdate)}); disimpan di riwayat pembaruan.`);
    for (const h of r.history || []) {
      if (h.year !== y && (!P.sus[h.year] || P.sus[h.year].summaryOnly)) P.sus[h.year] = { editionYear: h.year, score: h.score, category: scoreCategory(h.score), exposure: { score: h.exposure }, management: { score: h.management }, summaryOnly: true, dataFY: r.dataFY != null ? r.dataFY - (y - h.year) : null, source: `Ringkasan ${y}` };
    }
    for (const mei of r.meis) for (const ev of mei.riskEvents || []) {
      if (['Significant', 'High', 'Severe'].includes(ev.category) && !P.events.some((e) => e.text.includes(ev.name) && +e.year === y)) P.events.push({ id: crypto.randomUUID(), year: y, provider: 'Sustainalytics', text: `${ev.name}: ${ev.category}`, source: 'Laporan Sustainalytics', docHash: hash });
    }
    Object.assign(doc, { label: `Sustainalytics ${y}`, year: y, provider: 'sustainalytics', updateDate: r.lastUpdate, ratingDate: r.fullUpdate });
    Object.assign(b, { label: `Sustainalytics ${y}`, yearText: `FY${r.dataFY ?? '–'}`, status: r.meis.length ? `Terbaca (${r.meis.length} MEI)` : 'Terbaca (skor saja)', state: 'ok' });
    noteSnapshot(r, name, hash, b);
  } else if (r.type === 'msci') {
    const src = `Laporan PDF (${name})`;
    const upd = r.updateDate || r.ratingDate;
    for (const snap of [r.prior, r.last]) {
      if (!snap || !snap.date) continue;
      const old = P.msci[snap.date];
      if (old && old.fromUpdate && old.fromUpdate > upd) continue;
      P.msci[snap.date] = Object.assign({}, old || {}, { date: snap.date, letter: snap.letter, ias: snap.ias, min: snap.min, max: snap.max, wakis: snap.wakis, keyIssues: snap.keyIssues, subIndicators: snap.subIndicators, source: src, fromUpdate: upd }, snap === r.last && r.dataFY ? { dataFY: r.dataFY } : {}, snap === r.last && !r.update && r.dataTables ? { dataTables: r.dataTables } : {});
    }
    if (r.last && r.last.date && r.summary) P.msci[r.last.date].summary = r.summary;
    if (r.update && r.update.date) {
      P.msciUpdates[r.update.date] = Object.assign({}, r.update, { ratingDate: r.ratingDate, modelVersion: r.modelVersion, dataFY: r.dataFY, subIndicators: r.subIndicators, dataTables: r.dataTables || {}, source: src });
    }
    for (const h of r.history || []) if (!P.msciHistory.some((x) => x.date === h.date && x.label === h.label)) P.msciHistory.push(Object.assign({ src: name }, h));
    P.msciHistory.sort((x, y) => x.date.localeCompare(y.date));
    for (const h of (r.history || []).filter((x) => x.kind === 'action' && x.letter && !P.msci[x.date])) P.msci[h.date] = { date: h.date, letter: h.letter, ias: null, wakis: h.wakis, keyIssues: [], source: `Riwayat ${src}`, fromUpdate: upd };
    for (const c of r.controversies || []) {
      const text = `Kontroversi ${c.assessment}: ${c.headline}`;
      if (!P.events.some((e) => e.provider === 'MSCI' && e.text === text)) P.events.push({ id: crypto.randomUUID(), year: c.year, provider: 'MSCI', text, source: 'Laporan MSCI', docHash: hash });
    }
    Object.assign(doc, { label: `MSCI · update ${upd ? fmtDate(upd) : '–'}`, year: r.year, provider: 'msci', updateDate: r.updateDate, ratingDate: r.ratingDate, lastDataUpdate: r.lastDataUpdate || null });
    Object.assign(b, { label: `MSCI ESG Ratings`, yearText: r.last && r.last.letter ? r.last.letter : '–', status: `Terbaca (${(r.subIndicators || []).length} sub-indikator)`, state: 'ok' });
    noteSnapshot(r, name, hash, b);
  } else if (r.type === 'sr') {
    const y = r.year;
    if (!y) throw new Error('Tahun SR tidak terbaca');
    P.sr[y] = { year: y, pageCount: r.pageCount, metrics: r.metrics, name, hash };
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
  if (!e.target.closest('#help-popover') && !e.target.closest('[data-act="help"]')) hidePopover();
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const act = t.dataset.act, v = t.dataset.v;
  if (act === 'force-update') { await forceAppUpdate(); return; }
  else if (act === 'help') {
    e.stopPropagation();
    if (activeHelpKey === v) hidePopover();
    else showPopover(v, t);
    return;
  }
  else if (act === 'tab') { ui.tab = v; ui.editIndicatorId = null; render(); }
  else if (act === 'cfg-tab') { ui.cfgTab = v; render(); }
  else if (act === 'gap-tab') { ui.gapTab = v; ui.editIndicatorId = null; ui.aspectFilter = 'all'; ui.progFilter = 'all'; render(); }
  else if (act === 'open-ind-detail') { if (v) { ui.editIndicatorId = v; render(); } }
  else if (act === 'close-ind-detail') { ui.editIndicatorId = null; render(); }
  else if (act === 'reset-ind-detail') {
    if (P.actionTracker && P.actionTracker[v]) {
      const keepStatus = P.actionTracker[v].status;
      const keepNote = P.actionTracker[v].note;
      const keepScore = P.actionTracker[v].score;
      P.actionTracker[v] = { status: keepStatus || 'Belum Mulai', note: keepNote || '' };
      if (keepScore != null) P.actionTracker[v].score = keepScore;
      persist();
      toast('Teks dikembalikan ke bawaan laporan.');
      render();
    }
  }
  else if (act === 'asp-filter') { ui.aspectFilter = v; render(); }
  else if (act === 'prog-filter') { ui.progFilter = v; render(); }
  else if (act === 'sus-filter') { ui.susFilter = v; render(); }
  else if (act === 'msci-filter') { ui.msciFilter = v; render(); }
  else if (act === 'open-sus') { ui.openSus = ui.openSus === v ? null : v; render(); }
  else if (act === 'cmp-all') { ui.cmpAll = ui.cmpAll === v ? null : v; render(); }
  else if (act === 'goto-aksi') {
    const [sub, id] = [v.slice(0, v.indexOf('|')), v.slice(v.indexOf('|') + 1)];
    ui.tab = 'gap'; ui.gapTab = sub; ui.editIndicatorId = id; render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  else if (act === 'goto-sus' || act === 'goto-msci') {
    const isSus = act === 'goto-sus';
    const sel = isSus ? '.trow.mei[data-act="open-sus"]' : '[data-act="open-msci"]';
    if (isSus) ui.openSus = v;
    else { const b0 = [...document.querySelectorAll(sel)].find((b) => (b.dataset.v || '').startsWith(v)); ui.openMsci = b0 ? b0.dataset.v : v; }
    render();
    const target = [...document.querySelectorAll(sel)].find((b) => (b.dataset.v || '').startsWith(v));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  else if (act === 'ppt') {
    if (ui.pptBusy) return;
    ui.pptBusy = v; render();
    (async () => {
      try {
        const step = (h) => { ui.toast = `Menyusun PPT · ${h}`; render(); };
        const out = v === 'msci' ? await buildMsciPpt(P, pairIds('msci'), msciModel(P).ind, step) : await buildSustainalyticsPpt(P, pairIds('sustainalytics'), step, { srForPair, srYears: Object.keys(ui.srTexts).sort(), srHash: (y) => P.sr[y] && P.sr[y].hash });
        // Hapus entri folder di ZIP agar file bisa dibuka/co-edit lewat OneDrive/SharePoint.
        const raw = await out.pres.write({ outputType: 'blob' });
        const zin = await window.JSZip.loadAsync(raw), zout = new window.JSZip();
        for (const [path, f] of Object.entries(zin.files)) if (!f.dir) zout.file(path, await f.async('uint8array'), { createFolders: false });
        download(await zout.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), out.fileName);
        toast(`PPT tersimpan: ${out.fileName}. Kotak kuning "Isi manual" perlu dilengkapi.`, 8000);
      } catch (e) {
        console.error(e);
        toast(`PPT gagal dibuat: ${e.message}`, 8000);
      } finally { ui.pptBusy = null; render(); }
    })();
  }
  else if (act === 'cmp-open') { ui.cmpOpen = ui.cmpOpen === v ? null : v; render(); }
  else if (act === 'open-msci') { ui.openMsci = ui.openMsci === v ? null : v; render(); }
  else if (act === 'excel') {
    try {
      await exportExcel(P, {
        susLonglist: buildSusLonglist(P),
        msciLonglist: buildMsciLonglist(P),
        getTrack: (id) => getTrack(P, id)
      });
      toast('Laporan Excel & Longlist dibuat.');
    } catch (err) { toast('Gagal: ' + err.message); }
  }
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
    persist(); toast(`${list.length} berkas dihapus.`);
  } else if (act === 'add-event') {
    const text = document.getElementById('ev-text').value.trim();
    if (!text) return;
    P.events.push({ id: crypto.randomUUID(), year: +document.getElementById('ev-year').value, provider: document.getElementById('ev-prov').value, text, source: 'Manual' });
    persist(); render();
  } else if (act === 'del-event') { P.events = P.events.filter((x) => x.id !== v); persist(); render(); }
});

document.addEventListener('mouseover', (e) => {
  const btn = e.target.closest('[data-act="help"]');
  if (btn) showPopover(btn.dataset.v, btn);
});

document.addEventListener('mouseout', (e) => {
  const btn = e.target.closest('[data-act="help"]');
  if (btn && !btn.contains(e.relatedTarget)) {
    popHideTimer = setTimeout(hidePopover, 180);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hidePopover();
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'file') { handleFiles(t.files); t.value = ''; return; }
  if (t.id === 'import') {
    try { P = await importProjectFile(t.files[0]); if (!P.actionTracker) P.actionTracker = {}; seedSnapshots(P); saveProject(P); await loadTexts(); toast('Proyek dimuat.'); render(); } catch (err) { toast(err.message); }
    return;
  }
  const b = t.dataset.bind;
  if (!b) return;
  if (b === 'track-status') {
    setTrack(P, t.dataset.key, { status: t.value });
    persist(); render();
    return;
  }
  if (b === 'cmp-a' || b === 'cmp-b') {
    const prov = t.dataset.key, cur = pairSel(prov);
    const sel = { a: cur.a && cur.a.id, b: cur.b && cur.b.id };
    sel[b === 'cmp-a' ? 'a' : 'b'] = t.value;
    ui.cmp[prov] = sel; ui.cmpOpen = null; render();
    return;
  }
  if (b === 'doc-kind' || b === 'doc-date') {
    const h = t.dataset.key, sn = snapshotOfDoc(P, h);
    if (!sn) return;
    const oldDate = sn.date;
    const res = b === 'doc-kind' ? setSnapshotKind(P, h, t.value || null) : setSnapshotDate(P, h, t.value);
    if (!res) { toast('Tanggal itu sudah dipakai laporan lain. Hapus salah satu laporan bila dobel.', 6000); render(); return; }
    if (res.provider === 'sustainalytics') syncSusEdition(h, oldDate, res);
    ui.cmp[res.provider] = null; ui.cmpOpen = null;
    persist(); render();
    const isMs = res.provider === 'msci';
    toast(b === 'doc-kind' ? `Jenis laporan ${fmtDate(res.date)}: ${res.kind === 'full' ? (isMs ? 'rating action' : 'full update') : res.kind === 'legacy' ? 'format lama' : (isMs ? 'update' : 'parsial')}.` : `Tanggal laporan diubah ke ${fmtDate(res.date)}.`);
    return;
  }
  if (b === 'track-score') {
    const max = +t.max || 100;
    const val = t.value === '' ? null : Math.max(0, Math.min(max, +t.value));
    setTrack(P, t.dataset.key, { score: val, scoreAt: val == null ? null : new Date().toISOString().slice(0, 10) });
    // Skor tindak lanjut menggantikan simulasi untuk indikator yang sama.
    if (val != null && t.dataset.ov) { const [grp, k] = t.dataset.ov.split('§'); if (P.overrides[grp]) delete P.overrides[grp][k]; }
    persist(); render();
    toast(val == null ? 'Skor tindak lanjut dihapus.' : 'Skor tindak lanjut tersimpan. Dampak dihitung di Dashboard.');
    return;
  }
  if (b === 'track-note') {
    setTrack(P, t.dataset.key, { note: t.value.trim() });
    persist(); toast('Catatan progres tersimpan.');
    return;
  }
  if (b === 'ind-aspect') {
    setTrack(P, t.dataset.key, { aspect: t.value });
    persist(); render();
    return;
  }
  if (b === 'ind-pic') {
    setTrack(P, t.dataset.key, { pic: t.value.trim() });
    persist(); toast('Fungsi terkait / PIC tersimpan.');
    return;
  }
  if (b === 'ind-practice') {
    setTrack(P, t.dataset.key, { practice: t.value.trim() });
    persist(); toast('Temuan praktik tersimpan.');
    return;
  }
  if (b === 'ind-action') {
    setTrack(P, t.dataset.key, { action: t.value.trim() });
    persist(); toast('Tindak lanjut tersimpan.');
    return;
  }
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
  render(true);
});

app.addEventListener('dragover', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
app.addEventListener('dragleave', (e) => { const d = e.target.closest('#drop'); if (d) d.classList.remove('over'); });
app.addEventListener('drop', (e) => { const d = e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.remove('over'); handleFiles(e.dataTransfer.files); } });

function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
  const r = parts[0];
  if (r === 'dokumen' || r === 'target') {
    ui.route = 'pengaturan';
    ui.cfgTab = r === 'dokumen' ? 'docs' : 'targets';
  } else if (r === 'pengaturan') {
    ui.route = 'pengaturan';
    if (parts[1] && ['docs', 'targets', 'general'].includes(parts[1])) ui.cfgTab = parts[1];
  } else {
    ui.route = 'dashboard';
  }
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
