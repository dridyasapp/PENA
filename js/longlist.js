// js/longlist.js — Analisa Distribusi Gap 4 Aspek, Longlist (<100 Sus / <10 MSCI vs Peer), & Progress Tracker
import { susModel, msciModel, recommendationFor, msciRec } from './model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (x, d = 1) => (x == null || x === '' || isNaN(x) ? '–' : (+x).toFixed(d));
const signed = (x, d = 1) => (x == null || isNaN(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d));

export function classifyAspect(name = '', reason = '') {
  const txt = `${name} ${reason}`.toLowerCase();
  if (/policy|kebijakan|code of|etika|antikorupsi|anti-corruption|clawback|malus|remunerasi|keterlibatan politik|lobby/.test(txt)) return 'Kebijakan';
  if (/program|target|audit|asesmen|assessment|asurans|assurance|pelatihan|training|water stewardship|ham|human rights|tjsl|community|ekosistem|ecosystem/.test(txt)) return 'Program';
  if (/intensit|intensity|emisi|emission|sox|nox|voc|limbah|waste|fatalit|ltir|trir|energi terbarukan|renewable|tumpahan|spill|independen|independent|perempuan|female|dewan|board|komite/.test(txt)) return 'Implementasi';
  return 'Pengungkapan';
}

const ASPECT_BADGE = {
  Kebijakan: 'asp-policy',
  Program: 'asp-program',
  Implementasi: 'asp-impl',
  Pengungkapan: 'asp-disc'
};

export const PROGRESS_OPTIONS = ['Belum Mulai', 'Dalam Proses', 'Masuk SR Berikutnya', 'Selesai'];
const PROGRESS_CLASS = {
  'Belum Mulai': 'st-none',
  'Dalam Proses': 'st-wip',
  'Masuk SR Berikutnya': 'st-sr',
  'Selesai': 'st-done'
};

export function getTrack(P, id) {
  if (!P.actionTracker) P.actionTracker = {};
  return P.actionTracker[id] || { status: 'Belum Mulai', note: '' };
}

export function setTrack(P, id, patch) {
  if (!P.actionTracker) P.actionTracker = {};
  P.actionTracker[id] = Object.assign({ status: 'Belum Mulai', note: '' }, P.actionTracker[id] || {}, patch);
}

export function buildSusLonglist(P) {
  const s = susModel(P);
  if (!s.latest) return [];
  const items = [];
  for (const m of s.proj.meis) {
    for (const ind of m.indicators || []) {
      if (ind.raw != null && ind.raw < 100) {
        const aspect = classifyAspect(ind.name, ind.reason);
        items.push({
          id: `sus::${ind.code || ind.name}::${m.name}`,
          code: ind.code || '–',
          name: ind.name,
          mei: m.name,
          raw: ind.raw,
          weight: ind.weight,
          aspect,
          practice: ind.reason || (ind.signal ? ind.signal.text : 'Belum memenuhi seluruh kriteria penilai'),
          action: recommendationFor(ind),
          potential: ind.potential
        });
      }
    }
  }
  return items.sort((a, b) => a.raw - b.raw || (a.potential || 0) - (b.potential || 0));
}

export function buildMsciLonglist(P) {
  const m = msciModel(P);
  if (!m.latest) return [];
  const base = m.latestUpdate || m.latest;
  const kis = (base.keyIssues || []).filter((k) => !k.info && (k.score == null || k.score < 10));
  return kis.map((k) => {
    const peer = k.industryAvg != null ? k.industryAvg : null;
    const diffPeer = peer != null && k.score != null ? k.score - peer : null;
    const notesTxt = (k.notes || []).join('; ');
    return {
      id: `msci::${k.name}`,
      name: k.name,
      weight: k.weight,
      score: k.score,
      peer,
      diffPeer,
      aspect: classifyAspect(k.name, notesTxt),
      practice: notesTxt || (peer != null ? (diffPeer < 0 ? `Tertinggal ${Math.abs(diffPeer).toFixed(1)} poin dari rata-rata peer` : `Setara / di atas rata-rata peer (${peer})`) : 'Perlu penguatan dokumentasi & target'),
      action: msciRec(k.name)
    };
  }).sort((a, b) => (a.diffPeer ?? 0) - (b.diffPeer ?? 0) || (a.score ?? 10) - (b.score ?? 10));
}

export function renderPriorityTab(P, ui) {
  const susList = buildSusLonglist(P);
  const msciList = buildMsciLonglist(P);
  if (!susList.length && !msciList.length) {
    return `<section class="card empty"><h2>Belum ada data indikator untuk dianalisis</h2><p class="muted">Unggah laporan Sustainalytics atau MSCI di menu Pengaturan → Repositori Dokumen.</p><a class="btn primary" href="#/pengaturan/docs">Buka Repositori Dokumen</a></section>`;
  }

  const sub = ui.gapTab || 'sus';
  const activeList = sub === 'msci' ? msciList : susList;
  const aspects = ['Kebijakan', 'Program', 'Implementasi', 'Pengungkapan'];
  const counts = Object.fromEntries(aspects.map((a) => [a, activeList.filter((x) => x.aspect === a).length]));
  const maxC = Math.max(1, ...Object.values(counts));

  const trackCounts = { 'Belum Mulai': 0, 'Dalam Proses': 0, 'Masuk SR Berikutnya': 0, 'Selesai': 0 };
  activeList.forEach((x) => {
    const st = getTrack(P, x.id).status;
    trackCounts[st] = (trackCounts[st] || 0) + 1;
  });

  const seg = `<div class="seg" role="tablist" aria-label="Lembaga rating">
    <button role="tab" aria-selected="${sub === 'sus'}" class="${sub === 'sus' ? 'on' : ''}" data-act="gap-tab" data-v="sus">Sustainalytics (&lt; 100) <span class="cnt">${susList.length}</span></button>
    <button role="tab" aria-selected="${sub === 'msci'}" class="${sub === 'msci' ? 'on' : ''}" data-act="gap-tab" data-v="msci">MSCI (&lt; 10 vs Peer) <span class="cnt">${msciList.length}</span></button>
  </div>`;

  const fillCls = sub === 'msci' ? 'aspect-fill-msci' : 'aspect-fill-sus';
  const dashCard = `<section class="card">
    <div class="card-head">
      <div>
        <h2>Analisa Gap &amp; Progres Remediasi · ${sub === 'msci' ? 'MSCI (< 10)' : 'Sustainalytics (Raw Score < 100)'}</h2>
        <div class="muted small">Pengelompokan otomatis ke 4 aspek tindakan serta pelacakan kesiapan SR berikutnya</div>
      </div>
      <button type="button" class="info-pill" data-act="help" data-v="gap-4-aspect">ⓘ Arti 4 Aspek Gap</button>
    </div>
    <div class="gap-dash-grid">
      <div>
        <div class="small b muted" style="margin-bottom:6px">Distribusi Indikator per Aspek Tindakan</div>
        <div class="aspect-bars">
          ${aspects.map((a) => {
            const c = counts[a];
            const pct = Math.round((c / maxC) * 100);
            return `<div class="aspect-row">
              <div class="aspect-meta"><span class="b">${a}</span><span class="num b">${c} indikator</span></div>
              <div class="aspect-track"><div class="${fillCls}" style="width:${pct}%"></div></div>
            </div>`;
          }).join('')}
        </div>
      </div>
      <div class="aspect-pills">
        <div class="aspect-box"><span class="t">Total Gap Aktif</span><span class="n">${activeList.length}</span><span class="d">${sub === 'msci' ? 'Isu skor < 10' : 'Indikator skor < 100'}</span></div>
        <div class="aspect-box"><span class="t">Masuk SR Berikutnya</span><span class="n" style="color:var(--msci)">${trackCounts['Masuk SR Berikutnya']}</span><span class="d">Siap diungkapkan</span></div>
        <div class="aspect-box"><span class="t">Dalam Proses</span><span class="n" style="color:var(--bad)">${trackCounts['Dalam Proses']}</span><span class="d">Sedang dikerjakan</span></div>
        <div class="aspect-box"><span class="t">Selesai / Terungkap</span><span class="n" style="color:var(--good)">${trackCounts['Selesai']}</span><span class="d">Gap tertutup</span></div>
      </div>
    </div>
  </section>`;

  const filtered = activeList.filter((item) => {
    if (ui.aspectFilter !== 'all' && item.aspect !== ui.aspectFilter) return false;
    if (ui.progFilter !== 'all' && getTrack(P, item.id).status !== ui.progFilter) return false;
    return true;
  });

  const filterRow = `<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-bottom:12px">
    <div class="filter-bar">
      ${['all', ...aspects].map((a) => `<button type="button" class="${ui.aspectFilter === a ? 'on' : ''}" data-act="asp-filter" data-v="${a}">${a === 'all' ? `Semua Aspek (${activeList.length})` : `${a} (${counts[a]})`}</button>`).join('')}
    </div>
    <div class="filter-bar">
      ${['all', ...PROGRESS_OPTIONS].map((st) => `<button type="button" class="${ui.progFilter === st ? 'on' : ''}" data-act="prog-filter" data-v="${st}">${st === 'all' ? 'Semua Status' : st}</button>`).join('')}
    </div>
  </div>`;

  const tableHtml = sub === 'msci' ? renderMsciTable(P, filtered) : renderSusTable(P, filtered);
  return seg + dashCard + `<section class="card">${filterRow}${tableHtml}</section>`;
}

function progressCell(P, id) {
  const tr = getTrack(P, id);
  const cls = PROGRESS_CLASS[tr.status] || 'st-none';
  return `<select class="prog-sel ${cls}" data-bind="track-status" data-key="${esc(id)}" aria-label="Status progres">
    ${PROGRESS_OPTIONS.map((opt) => `<option value="${esc(opt)}" ${tr.status === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
  </select>`;
}

function noteCell(P, id) {
  const tr = getTrack(P, id);
  return `<input type="text" class="note-inp" placeholder="Tambah catatan / kendala / PIC..." value="${esc(tr.note)}" data-bind="track-note" data-key="${esc(id)}">`;
}

function renderSusTable(P, list) {
  if (!list.length) return '<p class="muted small">Tidak ada indikator yang cocok dengan filter yang dipilih.</p>';
  const rows = list.map((g) => {
    const rawPct = Math.min(100, Math.max(0, g.raw || 0));
    const tier = rawPct >= 75 ? 'high' : rawPct >= 40 ? 'mid' : 'low';
    return `<div class="trow ll-sus">
      <span><span class="pill ${ASPECT_BADGE[g.aspect]}">${esc(g.aspect)}</span></span>
      <span><b class="b">${esc(g.code !== '–' ? `${g.code} · ` : '')}${esc(g.name)}</b><br><span class="muted small">${esc(g.mei)}</span></span>
      <div class="score-cell">
        <div class="score-top"><span class="num b">${g.raw}</span><span class="muted small">${g.weight != null ? `(${g.weight}%)` : ''}</span></div>
        <div class="bar-track"><div class="bar-fill ${tier}" style="width:${rawPct}%"></div></div>
      </div>
      <span class="m small">${esc(g.practice)}</span>
      <span class="small b" style="color:var(--navy)">${esc(g.action)}</span>
      <span>${progressCell(P, g.id)}</span>
      <span>${noteCell(P, g.id)}</span>
    </div>`;
  }).join('');
  return `<div class="scroll"><div class="tbl" style="min-width:1120px">
    <div class="thead ll-sus"><span>Aspek</span><span>Kode &amp; Indikator</span><span>Skor (Bobot)</span><span>Temuan / Praktik Saat Ini</span><span>Prioritas Tindak Lanjut</span><span>Progres SR</span><span>Catatan &amp; Kendala</span></div>
    ${rows}
  </div></div>`;
}

function renderMsciTable(P, list) {
  if (!list.length) return '<p class="muted small">Tidak ada indikator MSCI di bawah 10 yang cocok dengan filter.</p>';
  const rows = list.map((g) => {
    const scorePct = g.score != null ? Math.min(100, Math.max(0, g.score * 10)) : 0;
    const peerBadge = g.peer != null
      ? `<span class="small ${g.diffPeer < 0 ? 'bad b' : 'good b'}">Peer: ${fmtNum(g.peer)} (${signed(g.diffPeer)})</span>`
      : `<span class="muted small">Peer: –</span>`;
    return `<div class="trow ll-msci">
      <span><span class="pill ${ASPECT_BADGE[g.aspect]}">${esc(g.aspect)}</span></span>
      <span><b class="b">${esc(g.name)}</b><br><span class="muted small">Bobot: ${g.weight != null ? fmtNum(g.weight, 0) + '%' : 'sub-pilar'}</span></span>
      <div class="peer-box">
        <span class="num b" style="font-size:14px">${g.score != null ? fmtNum(g.score) : '–'} <span class="muted small">/ 10</span></span>
        ${peerBadge}
        <div class="peer-bar"><div class="peer-bar-fill" style="width:${scorePct}%;background:${g.diffPeer != null && g.diffPeer < 0 ? '#D97706' : '#1D4ED8'}"></div></div>
      </div>
      <span class="m small">${esc(g.practice)}</span>
      <span class="small b" style="color:var(--navy)">${esc(g.action)}</span>
      <span>${progressCell(P, g.id)}</span>
      <span>${noteCell(P, g.id)}</span>
    </div>`;
  }).join('');
  return `<div class="scroll"><div class="tbl" style="min-width:1120px">
    <div class="thead ll-msci"><span>Aspek</span><span>Key Issue</span><span>Skor vs Peer</span><span>Temuan / Praktik Saat Ini</span><span>Prioritas Tindak Lanjut</span><span>Progres SR</span><span>Catatan &amp; Kendala</span></div>
    ${rows}
  </div></div>`;
}
