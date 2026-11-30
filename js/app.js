// ESG Rating Analyzer — aplikasi utama (tanpa build, tanpa server, tanpa AI).
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';
import { extractPages, sha256 } from './pdf-text.js';
import { analyzeDocument } from './parsers/detect.js';
import { searchExcerpts } from './parsers/sr.js';
import { loadProject, saveProject, resetProject, exportProjectFile, importProjectFile, idbPut, idbGet } from './store.js';
import { susModel, msciModel, gapList, accuracy, recommendationFor, snapshotProjections, years, targetStatusSus, targetStatusMsci } from './model.js';
import { trendChart } from './charts.js';
import { exportExcel } from './excel.js';
import { r1, r2, scoreCategory, meiCategory } from './engine/sustainalytics.js';
import { LETTERS, letterFromIas, minScoreOf, THRESHOLDS } from './engine/msci.js';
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
  const nav = [['dashboard', 'Dashboard'], ['dokumen', 'Dokumen'], ['target', 'Target dan peristiwa'], ['pengaturan', 'Pengaturan']];
  return `<header class="top"><div class="wrap top-row">
    <div class="brand"><div class="logo" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg></div>
      <div><div class="brand-name">ESG Rating Analyzer</div><div class="muted small">${esc(P.settings.company)} · mode offline</div></div></div>
    <nav class="nav" aria-label="Menu utama">${nav.map(([r, l]) => `<a href="#/${r}" class="${ui.route === r ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div class="actions"><button class="btn" data-act="export-project">Simpan proyek</button><button class="btn primary" data-act="excel">${icon('download')}Download Excel</button></div>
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
function viewDashboard() {
  const tabs = [['sus', 'Sustainalytics'], ['msci', 'MSCI'], ['gap', 'Gap dan rekomendasi']];
  const body = ui.tab === 'msci' ? tabMsci() : ui.tab === 'gap' ? tabGap() : tabSus();
  return `<nav class="tabs" aria-label="Tab analisa">${tabs.map(([k, l]) => `<button class="tab ${ui.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${l}</button>`).join('')}</nav>${body}`;
}

function emptyState(title, text) {
  return `<section class="card empty"><h2>${title}</h2><p class="muted">${text}</p><a class="btn primary" href="#/dokumen">${icon('upload')}Upload dokumen</a></section>`;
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
    points: shown.map((e) => ({ x: e.editionYear, value: e.score, label: fmtNum(e.score), sub: e.dataFY ? `data FY${e.dataFY}` : (e.summaryOnly ? 'angka ringkas' : '') })),
    projection: proj ? { x: s.targetYear, mid: proj.mid, lo: proj.opt, hi: proj.pes, label: fmtNum(proj.mid), range: `${fmtNum(proj.opt)}–${fmtNum(proj.pes)}`, sub: s.sr ? `data FY${s.sr.year} · SR ${s.sr.year}` : 'simulasi' } : null,
    targets, events: evs
  });
  const delta = prev && L.score != null ? L.score - prev.score : null;
  const tNext = proj ? targetStatusSus(P, s.targetYear, proj.mid) : null;
  const lower = proj ? [40, 30, 20, 10].find((b) => proj.mid >= b) : null;
  const lowerName = lower != null ? scoreCategory(lower - 0.01) : null;
  const cards = `
    <div class="stat"><div class="k">Risk score ${L.editionYear}</div><div class="v serif">${fmtNum(L.score)}</div><div class="d ${delta < 0 ? 'good' : delta > 0 ? 'bad' : ''}">${esc(L.category || scoreCategory(L.score))}${delta != null ? ` · ${delta < 0 ? '▲ membaik' : delta > 0 ? '▼ memburuk' : 'tetap'} ${Math.abs(delta).toFixed(1)}` : ''}</div></div>
    <div class="stat proj-s"><div class="k">Proyeksi ${s.targetYear || ''}</div>${proj ? `<div class="v serif">${fmtNum(proj.mid)}</div><div class="d">${scoreCategory(proj.mid)} · rentang ${fmtNum(proj.opt)}–${fmtNum(proj.pes)}</div>` : `<div class="d">Upload SR tahun ${s.latest ? s.latest.dataFY + 1 : 'berikutnya'} untuk proyeksi.</div>`}</div>
    <div class="stat"><div class="k">Exposure / management</div><div class="v serif sm">${fmtNum(L.exposure && L.exposure.score)} / ${fmtNum(L.management && L.management.score)}</div><div class="d">${esc((L.exposure && L.exposure.category) || '')}${L.exposure && L.exposure.momentum != null ? ` (${signed(L.exposure.momentum)})` : ''} / ${esc((L.management && L.management.category) || '')}${L.management && L.management.momentum != null ? ` (${signed(L.management.momentum)})` : ''}</div></div>
    <div class="stat ${tNext && !tNext.ok ? 'warn' : ''}"><div class="k">${tNext ? `Target ${s.targetYear}` : lowerName ? `Menuju kategori ${lowerName}` : 'Peringkat'}</div>${tNext ? `<div class="v serif sm">${tNext.ok ? 'Diproyeksi tercapai' : 'Belum tercapai'}</div><div class="d">Target ${fmtNum(tNext.target)} · selisih ${signed(tNext.gap)}</div>` : lowerName ? `<div class="v serif sm">−${(proj.mid - lower + 0.01).toFixed(1)} lagi</div><div class="d">dari proyeksi${L.rank && L.rank.subindustry ? ` · peringkat subindustri ${L.rank.subindustry.rank}/${L.rank.subindustry.total}` : ''}</div>` : `<div class="v serif sm">${L.rank && L.rank.subindustry ? `${L.rank.subindustry.rank}/${L.rank.subindustry.total}` : '–'}</div><div class="d">subindustri</div>`}</div>`;
  const banner = `<div class="banners">${pill('info', `Sumber: ${s.latest ? `laporan Sustainalytics, update ${s.latest.lastUpdate || '-'}` : 'data manual'}`)}${s.latest ? `<span class="muted small">Edisi ${s.latest.editionYear} memakai data FY${s.latest.dataFY}${s.sr ? `. Proyeksi ${s.targetYear} memakai SR ${s.sr.year}.` : '.'}</span>` : ''}</div>`;
  const warn = s.latest && s.latest.warnings && s.latest.warnings.length ? `<div class="note warn-note">${s.latest.warnings.map(esc).join('<br>')}</div>` : '';
  return banner + warn + `<div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren ESG risk score</h2><div class="muted small">Makin rendah makin baik. Pita warna = kategori risiko.</div></div>${legend('#5B3FA8')}</div>${chart}</section><aside class="stats">${cards}</aside></div>` + (s.latest ? meiTable(s) : '');
}

function legend(color) {
  return `<div class="legend"><span><i class="ln" style="background:${color}"></i>Aktual</span><span><i class="ring" style="border-color:${color}"></i>Proyeksi</span><span><i class="dash"></i>Target KPI</span><span><i class="dia"></i>Peristiwa</span></div>`;
}

function meiTable(s) {
  const rows = s.proj.meis.map((m) => {
    const open = ui.openSus === m.name;
    const projTxt = m.changed ? (Math.abs(m.projOpt - m.projPes) < 0.05 ? fmtNum(m.projOpt) : `${fmtNum(m.projOpt)}–${fmtNum(m.projPes)}`) : fmtNum(m.unmanaged);
    const sigs = m.indicators.filter((i) => i.signal && i.signal.strength !== 'info');
    const dirs = new Set(sigs.filter((i) => i.signal.strength === 'kuat').map((i) => i.signal.dir));
    const label = !sigs.length ? ['na', 'Belum ada sinyal'] : dirs.size > 1 ? ['mix', 'Sinyal campuran'] : dirs.has('up') ? ['up', 'Potensi membaik'] : dirs.has('down') ? ['down', 'Potensi memburuk'] : ['na', 'Sinyal lemah'];
    return `<div class="trow-wrap"><button class="trow mei" data-act="open-sus" data-v="${esc(m.name)}" aria-expanded="${open}">
      <span class="b">${esc(m.name)}</span><span class="m">${fmtNum(m.exposure)} ${esc(m.exposureCat || '')}</span><span class="m">${fmtNum(m.management)}</span><span class="b">${fmtNum(m.unmanaged)}</span><span class="m">${fmtNum(m.contribution)}%</span>
      <span><b class="proj-v">${projTxt}</b> <span class="lbl ${label[0]}">${label[1]}</span></span><span class="link">${open ? 'Tutup' : 'Detail'}</span></button>
      ${open ? meiDetail(m, s) : ''}</div>`;
  }).join('');
  const weak = Math.abs(s.proj.weakOpt) > 0.005 || Math.abs(s.proj.weakPes) > 0.005 ? ` Sinyal lemah (tidak masuk rentang) bisa menggeser ${signed(s.proj.weakOpt, 2)} s.d. ${signed(s.proj.weakPes, 2)} poin.` : '';
  return `<section class="card"><div class="card-head"><h2>Material ESG issue (MEI) · ${s.latest.editionYear}</h2><div class="muted small">Unmanaged risk = exposure × (1 − MRF × management). Jumlah semua MEI = risk score.</div></div>
    <div class="scroll"><div class="tbl mei-grid" style="min-width:980px">
      <div class="thead mei"><span>Material ESG issue</span><span>Exposure</span><span>Management</span><span>Unmanaged</span><span>Kontribusi</span><span class="proj-h">Proyeksi ${s.targetYear}</span><span></span></div>
      ${rows}
      <div class="trow mei total"><span>Total = ESG risk score</span><span>${fmtNum(s.latest.exposure && s.latest.exposure.score)}</span><span>${fmtNum(s.latest.management && s.latest.management.score)}</span><span>${fmtNum(s.latest.score)}</span><span>100%</span><span class="proj-v">${s.hasProjection ? `${fmtNum(s.proj.opt)}–${fmtNum(s.proj.pes)}` : '–'}</span><span></span></div>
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
    <div class="scroll"><div class="itbl"><div class="ihead"><span>Indikator management</span><span>Skor</span><span>Bobot</span><span>Alasan di laporan</span><span>Sinyal di SR ${s.sr ? s.sr.year : ''}</span><span>Proyeksi skor</span><span>Dampak ke risk score</span><span>Simulasi</span></div>${rows || '<div class="muted small pad">Semua indikator sudah 100.</div>'}</div></div>
    ${full ? `<p class="muted small">Sudah 100: ${full}.</p>` : ''}
    ${excerpts.length || web.length ? `<div class="excerpts"><div class="k">Existing practice (kutipan otomatis)</div>${[...excerpts.map((x) => `<blockquote><span class="src">${esc(x.ind)} · SR ${s.sr.year} hal. ${x.page}</span>${esc(x.text)}</blockquote>`), ...web.map((x) => `<blockquote><span class="src">${esc(x.ind)} · web</span>${esc(x.text)} <a href="${esc(x.url)}" target="_blank" rel="noopener">buka</a></blockquote>`)].join('')}</div>` : (s.sr && !sr ? '<p class="muted small">Teks SR belum dimuat untuk kutipan. Upload ulang SR bila kutipan tidak muncul.</p>' : '')}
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

function tabMsci() {
  const m = msciModel(P);
  if (!m.eds.length) return emptyState('Belum ada data MSCI', 'Upload laporan MSCI ESG Rating perusahaan (PDF), atau isi huruf rating, IAS, dan WAKIS secara manual di halaman Dokumen.');
  const L = m.latest;
  const shown = m.eds.slice(-3);
  const checks = Object.fromEntries(m.checks.map((c) => [c.year, c]));
  const targets = Object.fromEntries(Object.entries(P.targets.msci).filter(([, v]) => v).map(([y, v]) => [+y, minScoreOf(v)]));
  const hasProj = m.proj && m.proj.ias != null && m.proj.changed;
  const chart = trendChart({
    kind: 'msci', color: '#1F3A68', aria: 'Tren MSCI ESG rating',
    points: shown.filter((e) => e.ias != null).map((e) => ({ x: e.year, value: e.ias, label: `${fmtNum(e.ias)} · ${e.letter || letterFromIas(e.ias)}${checks[e.year] && checks[e.year].status === 'tidak-sesuai' ? '*' : ''}`, flag: checks[e.year] && checks[e.year].status === 'tidak-sesuai', sub: e.ratingDate || '' })),
    projection: hasProj ? { x: m.targetYear, mid: m.proj.ias, lo: m.proj.ias, hi: m.proj.ias, label: `${fmtNum(m.proj.ias)} · ${m.proj.letter}`, sub: 'simulasi key issue' } : null,
    targets, events: P.events.filter((e) => e.provider === 'MSCI').map((e) => ({ x: +e.year, text: e.text }))
  });
  const prevE = m.eds[m.eds.length - 2];
  const tS = targetStatusMsci(P, L.year, L.ias, L.letter);
  const safe = L.ias != null ? L.ias - minScoreOf(L.letter || letterFromIas(L.ias)) : null;
  const nextUp = L.ias != null ? THRESHOLDS.find((t) => t > L.ias) : null;
  const bad = m.checks.filter((c) => c.status === 'tidak-sesuai').length;
  const cards = `
    <div class="stat"><div class="k">Rating ${L.year}</div><div class="v serif">${esc(L.letter || letterFromIas(L.ias) || '–')}</div><div class="d">${prevE ? (LETTERS.indexOf(L.letter) > LETTERS.indexOf(prevE.letter) ? `▲ naik dari ${esc(prevE.letter)}` : LETTERS.indexOf(L.letter) < LETTERS.indexOf(prevE.letter) ? `▼ turun dari ${esc(prevE.letter)}` : 'tetap') : ''}</div></div>
    <div class="stat proj-m"><div class="k">Proyeksi ${m.targetYear}</div>${hasProj ? `<div class="v serif">${esc(m.proj.letter)}</div><div class="d">IAS ${fmtNum(m.proj.ias, 2)} dari simulasi</div>` : `<div class="d">${m.proj && m.proj.changed ? `WAKIS simulasi ${fmtNum(m.proj.wakisNew, 2)} (dari ${fmtNum(m.proj.wakisNow, 2)}). IAS butuh WAKIS dua edisi.` : 'Isi kolom simulasi di tabel key issue untuk proyeksi.'}</div>`}</div>
    <div class="stat"><div class="k">Status target ${L.year}</div>${tS ? `<div class="v serif sm">${tS.ok ? 'Sesuai target' : 'Belum sesuai'}</div><div class="d">Target ${esc(tS.target)} (IAS ≥ ${tS.min.toFixed(2)})</div>` : '<div class="d">Target belum diisi.</div>'}</div>
    <div class="stat ${safe != null && safe < 0.3 ? 'warn' : ''}"><div class="k">Batas aman / jarak naik</div><div class="v serif sm">${safe != null ? safe.toFixed(2) : '–'} / ${nextUp ? '+' + (nextUp - L.ias).toFixed(2) : '–'}</div><div class="d">poin IAS ke huruf bawah / atas</div></div>`;
  const checkRows = m.checks.map((c, i) => `<div class="trow chk ${c.status === 'tidak-sesuai' ? 'hl' : ''}"><span class="b">${c.year}</span><span>${esc(c.letter || '–')}</span><span>${fmtNum(c.ias, 2)}</span><span>${esc(c.expected || '–')}</span><span>${c.wakisCalc != null ? fmtNum(c.wakisCalc, 2) : fmtNum(m.eds[i].wakis, 2)}</span><span class="${c.status === 'sesuai' ? 'good' : c.status === 'buffer' ? '' : c.status === 'kurang' ? 'muted' : 'bad'}">${c.status === 'tidak-sesuai' ? '<b>Belum update dari hitungan huruf.</b> ' : ''}${esc(c.status === 'tidak-sesuai' ? c.note.replace(/^Belum update dari hitungan huruf: /, '') : c.note)}${c.wakisNote ? `<br>${esc(c.wakisNote)}` : ''}</span></div>`).join('');
  const kis = (L.keyIssues || []);
  const kiRows = kis.map((k) => {
    const hist = shown.map((e) => ((e.keyIssues || []).find((x) => x.name === k.name) || {}).score);
    const prevS = prevE && ((prevE.keyIssues || []).find((x) => x.name === k.name) || {}).score;
    const d = prevS != null ? k.score - prevS : null;
    const open = ui.openMsci === k.name;
    return `<div class="trow-wrap"><div class="trow ki">
      <button class="linkbtn b" data-act="open-msci" data-v="${esc(k.name)}" aria-expanded="${open}">${esc(k.name)}</button><span class="m">${fmtNum(k.weight)}%</span>
      ${shown.map((_, j) => `<span>${fmtNum(hist[j])}</span>`).join('')}
      <span>${d == null ? '–' : d > 0 ? `<span class="lbl up">▲ Membaik ${signed(d)}</span>` : d < 0 ? `<span class="lbl down">▼ Menurun ${signed(d)}</span>` : '<span class="lbl na">Tetap</span>'}</span>
      <label class="sim"><span class="sr-only">Simulasi skor ${esc(k.name)}</span><input type="number" min="0" max="10" step="0.1" placeholder="${k.score}" value="${P.overrides.msci[k.name] ?? ''}" data-bind="ov-msci" data-key="${esc(k.name)}"></label>
    </div>${open ? msciDetail(k) : ''}</div>`;
  }).join('');
  return `<div class="banners">${pill('info', `Sumber: ${esc(L.source || 'laporan MSCI')}`)}</div>
    <div class="row"><section class="card chart-card"><div class="card-head"><div><h2>Tren MSCI ESG rating</h2><div class="muted small">Industry-Adjusted Score (0–10). Pita warna = batas tiap huruf.</div></div>${legend('#1F3A68')}</div>${chart}${bad ? '<div class="small bad">* Huruf di laporan tidak sesuai hitungan IAS. Lihat cek di bawah.</div>' : ''}</section><aside class="stats">${cards}</aside></div>
    <section class="card ${bad ? 'warn-border' : ''}"><div class="card-head"><h2>Cek huruf rating vs hitungan skor</h2>${bad ? pill('warn', `${bad} tahun tidak sesuai`) : pill('ok', 'Semua sesuai')}</div>
      <div class="scroll"><div class="tbl" style="min-width:900px"><div class="thead chk"><span>Tahun</span><span>Huruf di laporan</span><span>IAS</span><span>Huruf menurut IAS</span><span>WAKIS</span><span>Status</span></div>${checkRows}</div></div>
      <div class="note">Dasar: tabel IAS ke huruf (Exhibit 2) dan buffer ±0.1 di tiap batas (bagian 3.6.3) di MSCI ESG Ratings Methodology Maret 2026. IAS tidak bisa dihitung ulang dari WAKIS karena batas minimum dan maksimum industri tidak dimuat di laporan perusahaan.</div></section>
    <section class="card"><div class="card-head"><h2>Key issue MSCI · ${L.year}</h2><div class="muted small">Label membandingkan ${L.year} dengan ${prevE ? prevE.year : 'tahun sebelumnya'}. Isi kolom simulasi untuk proyeksi.</div></div>
      ${kis.length ? `<div class="scroll"><div class="tbl" style="min-width:900px"><div class="thead ki" style="grid-template-columns:2fr .6fr ${shown.map(() => '.55fr').join(' ')} 1.2fr .8fr"><span>Key issue</span><span>Bobot</span>${shown.map((e) => `<span>${e.year}</span>`).join('')}<span>vs tahun lalu</span><span>Simulasi</span></div>${kiRows.replace(/class="trow ki"/g, `class="trow ki" style="grid-template-columns:2fr .6fr ${shown.map(() => '.55fr').join(' ')} 1.2fr .8fr"`)}</div></div>` : '<p class="muted">Key issue belum ada. Tambahkan di halaman Dokumen (bagian data MSCI).</p>'}
    </section>`;
}

function msciDetail(k) {
  const s = susModel(P);
  const srYear = years(P.sr).pop();
  const sr = srYear ? ui.srTexts[srYear] : null;
  const ex = sr ? searchExcerpts(sr, k.name.split(/[\s&]+/).filter((w) => w.length > 3), 2) : [];
  return `<div class="detail"><p>${esc(MSCI_KI[k.name] || 'Penjelasan belum ada di kamus. Tambahkan di js/data/dictionary.js.')}</p>
    ${ex.length ? `<div class="excerpts"><div class="k">Existing practice (kutipan otomatis)</div>${ex.map((x) => `<blockquote><span class="src">SR ${srYear} hal. ${x.page}</span>${esc(x.text)}</blockquote>`).join('')}</div>` : ''}
    <div class="recs"><div class="k">Rekomendasi</div><p>Tinjau komentar MSCI untuk ${esc(k.name)} dan pastikan data pendukung terbaru ada di SR berikutnya.</p></div></div>`;
}

function tabGap() {
  const list = gapList(P);
  const acc = accuracy(P);
  if (!list.length && !acc.length) return emptyState('Belum ada data untuk dianalisa', 'Upload laporan rating dan Sustainability Report terlebih dulu.');
  const cls = { Tinggi: 'warn', 'Quick win': 'ok', Sedang: 'neutral', Rendah: 'neutral' };
  const rows = list.map((g) => `<div class="trow gap"><span>${pill(cls[g.priority], g.priority)}</span><span class="b">${esc(g.name)}<br><span class="muted small">${esc(g.provider)}${g.meis.length ? ' · ' + esc(g.meis.join(', ')) : ''}</span></span><span>${esc(g.raw.join(', '))}</span><span class="m">${esc(g.reason || '–')}</span><span class="${g.signal ? (g.signal.dir === 'up' ? 'good' : g.signal.dir === 'down' ? 'bad' : 'm') : 'muted'}">${g.signal ? esc(g.signal.text) : '–'}</span><span class="b">${g.potential != null ? signed(g.potential, 2) : '–'}</span><span>${esc(g.rec)}</span></div>`).join('');
  return `<section class="card"><div class="card-head"><div><h2>Prioritas perbaikan untuk rating berikutnya</h2><div class="muted small">Tinggi = sinyal memburuk. Quick win = data di SR sudah mendukung skor lebih tinggi. Potensi = perubahan risk score bila skor indikator jadi 100.</div></div></div>
    <div class="scroll"><div class="tbl" style="min-width:1100px"><div class="thead gap"><span>Prioritas</span><span>Indikator</span><span>Skor</span><span>Alasan di laporan</span><span>Sinyal SR</span><span>Potensi</span><span>Rekomendasi</span></div>${rows}</div></div></section>
    ${acc.length ? `<section class="card"><h2>Akurasi proyeksi</h2><div class="tbl"><div class="thead acc"><span>Lembaga</span><span>Tahun</span><span>Proyeksi</span><span>Aktual</span><span>Selisih</span><span>Dalam rentang</span></div>${acc.map((a) => `<div class="trow acc"><span>${a.provider}</span><span>${a.year}</span><span>${esc(a.projected)}</span><span>${esc(a.actual)}</span><span>${signed(a.diff, 2)}</span><span>${a.inRange ? pill('ok', 'Ya') : pill('warn', 'Tidak')}</span></div>`).join('')}</div></section>` : ''}
    <div class="note">Mode offline: kutipan SR dicari dengan kata kunci, dan rekomendasi diambil dari pustaka rekomendasi (js/data/dictionary.js).</div>`;
}

// ---------------------------------------------------------------- dokumen
function viewDocuments() {
  const docs = Object.entries(P.docs).sort((a, b) => (b[1].addedAt || '').localeCompare(a[1].addedAt || ''));
  const batch = ui.batch.map((b) => `<div class="drow"><span class="fname">${esc(b.name)}</span><span>${esc(b.label || '…')}</span><span>${esc(b.yearText || '')}</span><span class="${b.state === 'error' || b.state === 'dup' ? 'bad' : b.state === 'ok' ? 'good' : 'muted'}">${esc(b.status)}</span></div>${b.notes && b.notes.length ? `<div class="dnotes">${b.notes.map(esc).join('<br>')}</div>` : ''}`).join('');
  return `<div class="page-head"><h1>Dokumen dan pembaruan data</h1><span class="muted small">Dokumen diproses di browser dan tidak dikirim ke mana pun.</span></div>
    <div class="row">
      <section class="grow">
        <label class="drop" id="drop" tabindex="0">${icon('upload')}<b>Seret semua PDF sekaligus</b><span class="muted small">Laporan Sustainalytics, laporan MSCI, Sustainability Report, dan dokumen metodologi. Jenis dan tahun dideteksi otomatis.</span><span class="link b">Pilih file</span><input type="file" id="file" accept="application/pdf" multiple hidden></label>
        ${ui.batch.length ? `<div class="card tight"><div class="drow head"><span>File</span><span>Terdeteksi sebagai</span><span>Tahun</span><span>Status</span></div>${batch}</div>` : ''}
      </section>
      <section class="card side">${coverage()}</section>
    </div>
    ${websiteCard()}
    ${extractionCheck()}
    <section class="card"><h2>Riwayat dokumen</h2>${docs.length ? `<div class="scroll"><div class="tbl" style="min-width:760px"><div class="thead docs"><span>File</span><span>Jenis</span><span>Tahun</span><span>Ditambahkan</span></div>${docs.map(([, d]) => `<div class="trow docs"><span class="fname">${esc(d.name)}</span><span>${esc(d.label || d.type)}</span><span>${esc(d.year || '–')}</span><span class="muted">${d.addedAt ? new Date(d.addedAt).toLocaleString('id-ID') : ''}</span></div>`).join('')}</div></div>` : '<p class="muted">Belum ada dokumen.</p>'}</section>`;
}

function coverage() {
  const ys = [...years(P.sr), ...years(P.sus), ...years(P.msci)];
  const s = susModel(P);
  if (s.latest) ys.push(s.targetYear);
  const all = ys.length ? Array.from({ length: Math.min(8, Math.max(...ys) - Math.min(...ys) + 1) }, (_, i) => Math.max(...ys) - Math.min(7, Math.max(...ys) - Math.min(...ys)) + i) : [];
  const cell = (kind, txt) => `<span class="cov ${kind}">${txt}</span>`;
  const row = (label, fn) => `<span class="cov-l">${label}</span>${all.map(fn).join('')}`;
  return `<h2>Kelengkapan data</h2><p class="muted small">Tahun data dibaca dari tiap laporan. Kolom bertambah sendiri saat ada dokumen tahun baru.</p>
    ${all.length ? `<div class="covgrid" style="grid-template-columns:1.6fr repeat(${all.length},minmax(0,1fr))"><span></span>${all.map((y) => `<span class="muted small c">${y}</span>`).join('')}
    ${row('Sustainability Report', (y) => (P.sr[y] ? cell('yes', 'Ada') : cell('no', '–')))}
    ${row('Sustainalytics', (y) => (P.sus[y] ? cell('yes', P.sus[y].summaryOnly ? 'Ringkas' : 'Ada') : s.latest && y === s.targetYear && s.hasProjection ? cell('proj-s', 'Proyeksi') : cell('no', '–')))}
    ${row('MSCI', (y) => (P.msci[y] ? cell('yes', 'Ada') : cell('no', '–')))}</div>` : '<p class="muted">Belum ada data.</p>'}
    <p class="muted small">Metodologi: ${P.methodology.sustainalytics ? `Sustainalytics v${esc(P.methodology.sustainalytics.version)}` : 'Sustainalytics belum diupload'} · ${P.methodology.msci ? `MSCI ${esc(P.methodology.msci.version)}` : 'MSCI belum diupload'}</p>`;
}

function websiteCard() {
  const w = ui.web;
  return `<section class="card"><h2>Website perusahaan</h2><p class="muted small">Cukup ketik alamatnya. Isi website diambil oleh GitHub Actions (browser tidak bisa membaca website lain secara langsung), lalu dipakai untuk mencari kutipan existing practice.</p>
    <div class="form-row"><label class="fld grow"><span>Alamat website</span><input value="${esc(P.settings.website)}" data-bind="website"></label></div>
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
  const msciRows = years(P.msci).map((y) => {
    const e = P.msci[y];
    return `<div class="msci-ed"><div class="trow ex"><span class="b">${y}</span>
      <label class="fld"><span class="sr-only">Huruf ${y}</span><select data-bind="field" data-path="msci.${y}.letter"><option value="">–</option>${LETTERS.slice().reverse().map((l) => `<option ${e.letter === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${inp(`msci.${y}.ias`, e.ias, 'IAS')}${inp(`msci.${y}.wakis`, e.wakis, 'WAKIS')}<label class="fld"><span class="sr-only">Tanggal rating ${y}</span><input value="${esc(e.ratingDate || '')}" placeholder="Tanggal rating" data-bind="field" data-path="msci.${y}.ratingDate" data-type="text"></label>
      <span class="muted small">${esc(e.source || '')}</span><button class="btn sm ghost" data-act="del-msci" data-v="${y}">Hapus</button></div>
      <details ${ui.openKi === y ? 'open' : ''}><summary>Key issue ${y} (${(e.keyIssues || []).length})</summary>
        ${(e.keyIssues || []).map((k, i) => `<div class="trow kix"><label class="fld"><span class="sr-only">Nama key issue</span><input value="${esc(k.name)}" data-bind="field" data-path="msci.${y}.keyIssues.${i}.name" data-type="text"></label>${inp(`msci.${y}.keyIssues.${i}.weight`, k.weight, 'Bobot %')}${inp(`msci.${y}.keyIssues.${i}.score`, k.score, 'Skor')}<button class="btn sm ghost" data-act="del-ki" data-y="${y}" data-v="${i}">Hapus</button></div>`).join('')}
        <div class="form-row"><button class="btn sm" data-act="add-ki" data-v="${y}">Tambah key issue</button>${(e.keyIssues || []).length === 0 && P.msci[y - 1] && (P.msci[y - 1].keyIssues || []).length ? `<button class="btn sm" data-act="copy-ki" data-v="${y}">Salin daftar dari ${y - 1}</button>` : ''}</div>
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
  return `<section class="card"><div class="card-head"><div><h2>Cek hasil ekstraksi</h2><div class="muted small">Semua angka bisa diedit. Perubahan langsung dipakai di dashboard dan Excel.</div></div><div class="form-row"><button class="btn sm" data-act="add-sus">Tambah edisi Sustainalytics manual</button><button class="btn sm" data-act="add-msci">Tambah edisi MSCI manual</button></div></div>
    <h3>Sustainalytics</h3>${susRows ? `<div class="scroll"><div class="tbl" style="min-width:820px"><div class="thead ex"><span>Tahun rating</span><span>Risk score</span><span>Exposure</span><span>Management</span><span>Tahun data</span><span>Sumber</span><span></span></div>${susRows}</div></div>${meiRows}` : '<p class="muted small">Belum ada.</p>'}
    <h3>MSCI</h3>${msciRows ? `<div class="scroll"><div class="tbl" style="min-width:820px"><div class="thead ex"><span>Tahun</span><span>Huruf</span><span>IAS</span><span>WAKIS</span><span>Tanggal</span><span>Sumber</span><span></span></div>${msciRows}</div></div>` : '<p class="muted small">Belum ada. Laporan MSCI bisa diupload, atau isi manual.</p>'}
    <h3>Sustainability Report</h3>${srRows ? `<div class="scroll"><div class="tbl" style="min-width:900px">${srRows}</div></div>` : '<p class="muted small">Belum ada.</p>'}
  </section>`;
}

function inp(path, value, label, step) {
  return `<label class="fld"><span class="sr-only">${esc(label || path)}</span><input type="number" step="${step || 'any'}" value="${value ?? ''}" placeholder="${esc(label || '')}" data-bind="field" data-path="${esc(path)}"></label>`;
}

// ---------------------------------------------------------------- target
function viewTargets() {
  const ys = [...years(P.sus), ...years(P.msci), ...years(P.targets.sus), ...years(P.targets.msci)];
  const now = new Date().getFullYear();
  const from = ys.length ? Math.min(...ys) : now - 2;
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
  return `<div class="page-head"><h1>Target KPI dan penanda peristiwa</h1><span class="muted small">Tahun bertambah otomatis mengikuti data.</span></div>
    <section class="card"><h2>Target per tahun</h2><p class="muted small">MSCI: pilih huruf minimal (skor minimal terisi dari batas MSCI). Sustainalytics: isi skor maksimal (kategori terisi otomatis).</p>
      <div class="scroll"><div class="tbl" style="min-width:640px"><div class="thead tgt"><span>Tahun</span><span>Target MSCI</span><span></span><span>Target Sustainalytics</span><span></span></div>${rows}</div></div></section>
    <section class="card"><h2>Penanda peristiwa</h2><p class="muted small">Muncul sebagai titik di grafik tren. Risk event Significant ke atas dari laporan Sustainalytics ditambahkan otomatis.</p>
      <div class="form-row"><label class="fld"><span>Tahun</span><input type="number" id="ev-year" value="${now}"></label><label class="fld"><span>Grafik</span><select id="ev-prov"><option>Sustainalytics</option><option>MSCI</option></select></label><label class="fld grow"><span>Peristiwa</span><input id="ev-text" placeholder="Kebijakan antikorupsi baru"></label><button class="btn" data-act="add-event">Tambah peristiwa</button></div>
      ${ev ? `<div class="tbl"><div class="thead evt"><span>Tahun</span><span>Grafik</span><span>Peristiwa</span><span>Sumber</span><span></span></div>${ev}</div>` : '<p class="muted small">Belum ada peristiwa.</p>'}</section>`;
}

// ---------------------------------------------------------------- pengaturan
function viewSettings() {
  return `<div class="page-head"><h1>Pengaturan</h1></div>
    <section class="card"><h2>Perusahaan</h2><div class="form-row"><label class="fld grow"><span>Nama perusahaan</span><input value="${esc(P.settings.company)}" data-bind="company"></label><label class="fld grow"><span>Website</span><input value="${esc(P.settings.website)}" data-bind="website"></label></div></section>
    <section class="card"><h2>File proyek</h2><p class="muted small">Data tersimpan di browser ini saja. Untuk berbagi dengan tim atau pindah komputer, simpan file proyek lalu buka di komputer lain. File proyek tidak berisi PDF; teks SR untuk kutipan perlu upload ulang SR-nya.</p>
      <div class="form-row"><button class="btn primary" data-act="export-project">Simpan proyek (.json)</button><label class="btn">Buka proyek<input type="file" id="import" accept="application/json" hidden></label><button class="btn danger" data-act="reset">Hapus semua data</button></div>
      <p class="muted small">Terakhir disimpan: ${P.updatedAt ? new Date(P.updatedAt).toLocaleString('id-ID') : '–'}</p></section>
    <section class="card"><h2>Tentang perhitungan</h2><ul class="small">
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
      if (h.year !== y && (!P.sus[h.year] || P.sus[h.year].summaryOnly)) P.sus[h.year] = { editionYear: h.year, score: h.score, category: scoreCategory(h.score), exposure: { score: h.exposure }, management: { score: h.management }, summaryOnly: true, source: `Angka ringkas di laporan ${y}` };
    }
    for (const mei of r.meis) for (const ev of mei.riskEvents || []) {
      if (['Significant', 'High', 'Severe'].includes(ev.category) && !P.events.some((e) => e.text.includes(ev.name) && +e.year === y)) P.events.push({ id: crypto.randomUUID(), year: y, provider: 'Sustainalytics', text: `${ev.name}: ${ev.category}`, source: 'Laporan Sustainalytics' });
    }
    Object.assign(doc, { label: `Sustainalytics ESG Risk ${y}`, year: y });
    Object.assign(b, { label: `Sustainalytics ESG Risk ${y} · update ${r.lastUpdate || '-'}`, yearText: `data FY${r.dataFY}`, status: `Terbaca · ${r.meis.length} MEI, ${r.meis.reduce((a, m) => a + m.indicators.length, 0)} indikator`, state: r.warnings.length ? 'warn' : 'ok' });
    if (proj) b.notes.push(`Proyeksi ${y} sebelumnya ${proj.mid} (${proj.lo}–${proj.hi}), aktual ${r.score}: selisih ${signed(r.score - proj.mid, 2)}, ${r.score >= proj.lo - 0.05 && r.score <= proj.hi + 0.05 ? 'dalam rentang' : 'di luar rentang'}. Proyeksi berikutnya (${y + 1}) aktif setelah SR ${r.dataFY + 1} diupload.`);
    b.notes.push(...r.warnings);
  } else if (r.type === 'msci') {
    const y = r.year || new Date().getFullYear();
    if (P.msci[y] && !confirm(`Data MSCI ${y} sudah ada. Ganti dengan file ini?`)) { Object.assign(b, { status: 'Dibatalkan', state: 'dup', label: 'MSCI' }); return; }
    P.msci[y] = { year: y, letter: r.letter, ias: r.ias, wakis: r.wakis, ratingDate: r.ratingDate, keyIssues: r.keyIssues, source: `Laporan PDF (${name})` };
    Object.assign(doc, { label: `MSCI ESG Rating ${y}`, year: y });
    Object.assign(b, { label: `MSCI ESG Rating ${y}`, yearText: String(y), status: `Terbaca · ${r.letter || '?'} · IAS ${r.ias ?? '?'} · ${r.keyIssues.length} key issue`, state: 'warn' });
    if (P.projections.msci[y]) b.notes.push(`Proyeksi ${y}: ${P.projections.msci[y].ias} (${P.projections.msci[y].letter}), aktual ${r.ias ?? '?'} (${r.letter || '?'}).`);
    b.notes.push(...r.warnings);
  } else if (r.type === 'sr') {
    const y = r.year;
    if (!y) throw new Error('Tahun SR tidak terbaca');
    P.sr[y] = { year: y, pageCount: r.pageCount, metrics: r.metrics, name };
    await idbPut(`sr:${y}`, pages.map((l) => l.slice()));
    ui.srTexts[y] = pages;
    const found = Object.entries(r.metrics).filter(([, v]) => v).map(([k]) => ({ iso14001: 'ISO 14001', iso45001: 'ISO 45001', soxIntensity: 'intensitas SOx', noxIntensity: 'intensitas NOx', soxLoad: 'beban SOx', noxLoad: 'beban NOx', fatalities: 'fatalitas' }[k]));
    Object.assign(doc, { label: `Sustainability Report ${y}`, year: y });
    Object.assign(b, { label: `Sustainability Report · ${r.pageCount} hal.`, yearText: `FY${y}`, status: `Terbaca · data: ${found.join(', ') || 'tidak ada data kuantitatif yang dikenali'}`, state: 'ok' });
  } else if (r.type === 'methodology') {
    P.methodology[r.provider] = { label: r.label, version: r.version, name };
    Object.assign(doc, { label: `${r.label} ${r.version || ''}`.trim() });
    Object.assign(b, { label: `${r.label} ${r.version || ''}`, yearText: '–', status: 'Dicatat sebagai dasar hitung', state: 'ok' });
  } else {
    Object.assign(doc, { label: 'Tidak dikenali' });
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
  else if (act === 'open-sus') { ui.openSus = ui.openSus === v ? null : v; render(); }
  else if (act === 'open-msci') { ui.openMsci = ui.openMsci === v ? null : v; render(); }
  else if (act === 'excel') { try { await exportExcel(P); toast('Excel dibuat.'); } catch (err) { console.error(err); toast('Gagal membuat Excel: ' + err.message); } }
  else if (act === 'export-project') { exportProjectFile(P); }
  else if (act === 'reset') { if (confirm('Hapus semua data proyek di browser ini? Tindakan ini tidak bisa dibatalkan.')) { P = await resetProject(); ui.srTexts = {}; ui.batch = []; render(); } }
  else if (act === 'add-sus') {
    const y = +prompt('Tahun rating Sustainalytics (misalnya 2024):', String(new Date().getFullYear() - 2));
    if (!y) return;
    const score = parseFloat(prompt(`Risk score ${y}:`, ''));
    P.sus[y] = Object.assign(P.sus[y] || {}, { editionYear: y, score: isNaN(score) ? null : score, category: scoreCategory(score), summaryOnly: true, source: 'Diisi manual' });
    persist(); render();
  } else if (act === 'add-msci') {
    const y = +prompt('Tahun rating MSCI (misalnya 2025):', String(new Date().getFullYear()));
    if (!y) return;
    P.msci[y] = P.msci[y] || { year: y, letter: '', ias: null, wakis: null, keyIssues: [], source: 'Diisi manual' };
    persist(); render();
  } else if (act === 'add-ki') { const y = +v; (P.msci[y].keyIssues = P.msci[y].keyIssues || []).push({ name: 'Key issue baru', weight: null, score: null }); ui.openKi = y; persist(); render(); }
  else if (act === 'copy-ki') { const y = +v; P.msci[y].keyIssues = P.msci[y - 1].keyIssues.map((k) => ({ name: k.name, weight: k.weight, score: null })); ui.openKi = y; persist(); render(); }
  else if (act === 'del-ki') { const y = +t.dataset.y; P.msci[y].keyIssues.splice(+v, 1); ui.openKi = y; persist(); render(); }
  else if (act === 'del-sus') { if (confirm(`Hapus data Sustainalytics ${v}?`)) { delete P.sus[v]; persist(); render(); } }
  else if (act === 'del-msci') { if (confirm(`Hapus data MSCI ${v}?`)) { delete P.msci[v]; persist(); render(); } }
  else if (act === 'del-sr') { if (confirm(`Hapus data SR ${v}?`)) { delete P.sr[v]; delete ui.srTexts[v]; persist(); render(); } }
  else if (act === 'add-event') {
    const text = document.getElementById('ev-text').value.trim();
    if (!text) { toast('Isi teks peristiwa dulu.'); return; }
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
    if (kind === 'msci') ui.openKi = +y;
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

route();
Promise.all([loadTexts(), loadWebsite()]).then(render);
