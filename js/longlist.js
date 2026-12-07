// js/longlist.js — Deteksi Otomatis Longlist dari Laporan Rating, Klasifikasi Akurat, & Tab Detail Editor per Indikator
import { susModel, msciModel, recommendationFor, msciRec } from './model.js?v=2.4.10';
import { MSCI_SUB_CATALOG } from './data/dictionary.js?v=2.4.5';
import { msciSubFollowUp, matchCatalog, subAction } from './engine/msci-sub.js?v=2.4.5';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (x, d = 1) => (x == null || x === '' || isNaN(x) ? '–' : (+x).toFixed(d));
const signed = (x, d = 1) => (x == null || isNaN(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d));

export { MSCI_SUB_CATALOG };

export function classifyAspect(name = '', reason = '', code = '') {
  const n = name.toLowerCase();
  const r = reason.toLowerCase();
  const c = code.toUpperCase();

  if (/^(G\.1\.1|G\.3\.2\.1|E\.1\.2|E\.1\.3|E\.1\.2\.6\.4|E\.3\.3\.2|S\.1\.6\.4|S\.3\.1\.3\.5)/.test(c)) return 'Pengungkapan';
  if (/disclos|transparen|transparansi|pengungkapan|publikasi|tidak diungkap|belum ungkap|belum diungkap|no disclosure|unclear|scope is unclear|cakupan belum|sertifikasi|certification|iso 14001|iso 45001|tren intensitas|trend|related party|executive pay|overboarding|risk expertise|controlling shareholder|government intervention|offshore well|cybersecurity|keamanan siber|ems|environmental management system/.test(`${n} ${r}`)) {
    return 'Pengungkapan';
  }

  if (/^(E\.1\.9|E\.1\.11|E\.1\.13|E\.1\.14|E\.1\.2\.7|E\.3\.1\.1|E\.3\.3\.1|S\.2\.2\.6)/.test(c)) return 'Implementasi';
  if (/intensit|intensity|sox|nox|voc|hazardous waste|limbah b3|fatalit|ltir|trir|renewable|energi terbarukan|oil spill|tumpahan|independen|independent|female|perempuan|performance|above its subindustry|below industry/.test(`${n} ${r}`)) {
    return 'Implementasi';
  }

  if (/^(E\.1\.8|E\.1\.2\.7\.4|S\.4\.2\.1\.2|S\.4\.2\.11|G\.2\.2)/.test(c)) return 'Program';
  if (/program|target|audit|asesmen|assessment|asurans|assurance|pelatihan|training|water stewardship|human rights|hak asasi|community|tjsl|ekosistem|ecosystem|oversight|cleaner energy/.test(`${n} ${r}`)) {
    return 'Program';
  }

  if (/^(E\.2\.1|S\.2\.1|G\.3\.1)/.test(c)) return 'Kebijakan';
  if (/policy|kebijakan|code of|clawback|malus|remunerasi|keterlibatan politik|lobby|fpic|security providers/.test(n)) {
    return 'Kebijakan';
  }

  return 'Pengungkapan';
}

export const ASPECT_OPTIONS = ['Kebijakan', 'Program', 'Implementasi', 'Pengungkapan'];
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
  return P.actionTracker[id] || {};
}

export function setTrack(P, id, patch) {
  if (!P.actionTracker) P.actionTracker = {};
  P.actionTracker[id] = Object.assign({}, P.actionTracker[id] || {}, patch);
}

export function buildSusLonglist(P) {
  const s = susModel(P);
  if (!s.latest) return [];
  const items = [];
  for (const m of s.proj.meis) {
    for (const ind of m.indicators || []) {
      if (ind.raw != null && ind.raw < 100) {
        const id = `sus::${ind.code || ind.name}::${m.name}`;
        const tr = getTrack(P, id);
        const autoAspect = classifyAspect(ind.name, ind.reason || '', ind.code || '');
        const autoPractice = ind.reason || (ind.signal ? ind.signal.text : 'Belum memenuhi seluruh kriteria penilai');
        const autoAction = recommendationFor(ind);
        items.push({
          id,
          provider: 'Sustainalytics',
          code: ind.code || '–',
          name: ind.name,
          group: m.name,
          fy: ind.fy ?? s.latest.dataFY ?? null,
          dataSource: ind.source || 'Sustainalytics ESG Risk Rating Report',
          raw: ind.raw,
          weight: ind.weight,
          aspect: tr.aspect || autoAspect,
          aspectEdited: !!tr.aspect,
          practice: tr.practice != null ? tr.practice : autoPractice,
          action: tr.action != null ? tr.action : autoAction,
          pic: tr.pic || '',
          status: tr.status || 'Belum Mulai',
          note: tr.note || '',
          edited: !!(tr.aspect || tr.practice != null || tr.action != null || tr.pic),
          potential: ind.potential,
          score: tr.score ?? null,
          confirmed: ind.confirmed ?? null,
          impact: ind.source === 'tindak-lanjut' ? ind.impactOpt : null,
          ovKey: `sus§${m.name}|${ind.name}`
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
  const kis = (base.keyIssues || []).filter((k) => !k.info);
  const parsedSubs = base.subIndicators || m.latest.subIndicators || [];

  const items = [];
  const addedNames = new Set();

  const hasDeductions = parsedSubs.some((s) => s.level === 'deduction');
  const kiWithSubs = new Set();
  for (const sub of parsedSubs) {
    if (sub.score != null && sub.score >= 10) continue;
    if (sub.deduction != null && sub.deduction >= 0) continue;
    if (/^theme/.test(sub.level || '') && hasDeductions) continue;
    kiWithSubs.add(sub.keyIssue.toLowerCase());
    const parentKi = kis.find((k) => k.name.toLowerCase() === sub.keyIssue.toLowerCase())
      || kis.find((k) => /^Corporate/.test(sub.keyIssue) && /^Governance/.test(k.name))
      || kis.find((k) => k.name.toLowerCase().includes(sub.keyIssue.toLowerCase()));
    const peer = sub.industryAvg != null ? sub.industryAvg : null;
    const diffPeer = peer != null && sub.score != null ? sub.score - peer : null;
    const sa = subAction(sub.name);
    const catMatch = sa ? null : matchCatalog(sub.name, sub.keyIssue);
    const autoAspect = sa ? sa.aspect : catMatch ? catMatch.aspect : classifyAspect(sub.name, sub.note || '');
    const id = `msci-sub::${sub.keyIssue}::${sub.name}`;
    const tr = getTrack(P, id);
    const trend = sub.delta ? ` ${sub.delta > 0 ? 'Naik' : 'Turun'} ${Math.abs(sub.delta).toFixed(1)} sejak rating action.` : '';
    const autoPractice = sub.note
      || (sub.deduction != null ? `Deduksi ${sub.deduction.toFixed(2)} poin${sub.theme ? ` (tema ${sub.theme})` : ''}.`
        : sub.score != null ? `${sub.score <= 0 ? 'Belum memenuhi kriteria MSCI.' : sub.score < 5 ? 'Di bawah separuh skor maksimal.' : 'Sebagian kriteria terpenuhi.'}${trend}`
          : 'Perlu penguatan dokumentasi dan target.');
    const fu = msciSubFollowUp(sub, parentKi);
    const autoAction = (sa && sa.action) || fu.action || (catMatch && catMatch.action) || msciRec(sub.keyIssue);
    addedNames.add(`${sub.keyIssue.toLowerCase()}::${sub.name.toLowerCase()}`);
    items.push({
      id,
      provider: 'MSCI',
      code: 'MSCI',
      group: sub.theme ? `${sub.keyIssue} · ${sub.theme}` : sub.keyIssue,
      fy: sub.fy ?? base.dataFY ?? m.latest.dataFY ?? null,
      dataSource: sub.source || 'MSCI ESG Rating Report',
      kiName: parentKi ? parentKi.name : null, kiScore: parentKi ? parentKi.score : null,
      name: sub.name,
      weight: sub.weight != null ? sub.weight : (parentKi ? parentKi.weight : null),
      score: sub.score,
      delta: sub.delta ?? null,
      deduction: sub.deduction,
      flag: sub.flag,
      peer,
      diffPeer,
      aspect: tr.aspect || autoAspect,
      aspectEdited: !!tr.aspect,
      practice: tr.practice != null ? tr.practice : autoPractice,
      action: tr.action != null ? tr.action : autoAction,
      pic: tr.pic || '',
      status: tr.status || 'Belum Mulai',
      note: tr.note || '',
      edited: !!(tr.aspect || tr.practice != null || tr.action != null || tr.pic)
    });
  }

  for (const k of kis) {
    if (k.score != null && k.score >= 10) continue;
    const baseKiName = k.name.replace(/ Pillar$/, '');
    if (kiWithSubs.has(baseKiName.toLowerCase()) || (/^Governance/.test(baseKiName) && [...kiWithSubs].some((x) => x.startsWith('corporate')))) continue;
    const catEntries = MSCI_SUB_CATALOG.filter((c) => c.keyIssue.toLowerCase() === baseKiName.toLowerCase());
    const kiNotes = (k.notes || []).join('; ');

    if (catEntries.length) {
      for (const c of catEntries) {
        if (addedNames.has(`${baseKiName.toLowerCase()}::${c.name.toLowerCase()}`)) continue;
        const matchedNote = (k.notes || []).find((n) => c.name.toLowerCase().split(' ').some((w) => w.length > 4 && n.toLowerCase().includes(w)));
        const peer = k.industryAvg != null ? k.industryAvg : null;
        const diffPeer = peer != null && k.score != null ? k.score - peer : null;
        const id = `msci-sub::${baseKiName}::${c.name}`;
        const tr = getTrack(P, id);
        const autoPractice = matchedNote || kiNotes || (peer != null ? `Skor isu ${fmtNum(k.score)} vs rata-rata peer ${fmtNum(peer)}` : 'Evaluasi komponen utama pada Key Issue ini');
        items.push({
          id,
          provider: 'MSCI',
          code: 'MSCI',
          group: baseKiName,
          fy: base.dataFY ?? m.latest.dataFY ?? null,
          dataSource: 'MSCI ESG Rating Report',
          name: c.name,
          kiName: k.name, kiScore: k.score,
          weight: k.weight,
          score: k.score,
          deduction: null,
          flag: null,
          peer,
          diffPeer,
          aspect: tr.aspect || c.aspect,
          aspectEdited: !!tr.aspect,
          practice: tr.practice != null ? tr.practice : autoPractice,
          action: tr.action != null ? tr.action : c.action,
          pic: tr.pic || '',
          status: tr.status || 'Belum Mulai',
          note: tr.note || '',
          edited: !!(tr.aspect || tr.practice != null || tr.action != null || tr.pic)
        });
      }
    } else {
      const peer = k.industryAvg != null ? k.industryAvg : null;
      const diffPeer = peer != null && k.score != null ? k.score - peer : null;
      const id = `msci::${k.name}`;
      const tr = getTrack(P, id);
      const autoPractice = kiNotes || (peer != null ? `Skor ${fmtNum(k.score)} vs peer ${fmtNum(peer)}` : 'Perlu peningkatan skor Key Issue');
      items.push({
        id,
        provider: 'MSCI',
        code: 'MSCI',
        group: baseKiName,
        fy: base.dataFY ?? m.latest.dataFY ?? null,
        dataSource: 'MSCI ESG Rating Report',
        name: k.name,
        kiName: k.name, kiScore: k.score,
        weight: k.weight,
        score: k.score,
        deduction: null,
        flag: null,
        peer,
        diffPeer,
        aspect: tr.aspect || classifyAspect(k.name, kiNotes),
        aspectEdited: !!tr.aspect,
        practice: tr.practice != null ? tr.practice : autoPractice,
        action: tr.action != null ? tr.action : msciRec(k.name),
        pic: tr.pic || '',
        status: tr.status || 'Belum Mulai',
        note: tr.note || '',
        edited: !!(tr.aspect || tr.practice != null || tr.action != null || tr.pic)
      });
    }
  }

  return items;
}

export function renderPriorityTab(P, ui) {
  const susList = buildSusLonglist(P);
  const msciList = buildMsciLonglist(P);
  if (!susList.length && !msciList.length) {
    return `<section class="card empty"><h2>Belum ada data indikator untuk dianalisis</h2><p class="muted">Unggah laporan Sustainalytics atau MSCI di menu Pengaturan → Repositori Dokumen.</p><a class="btn primary" href="#/pengaturan/docs">Buka Repositori Dokumen</a></section>`;
  }

  const sub = ui.gapTab || 'sus';
  const activeList = sub === 'msci' ? msciList : susList;

  if (ui.editIndicatorId) {
    const idx = activeList.findIndex((x) => x.id === ui.editIndicatorId);
    if (idx >= 0) {
      return renderIndicatorDetailPage(P, activeList, idx);
    }
  }

  const counts = Object.fromEntries(ASPECT_OPTIONS.map((a) => [a, activeList.filter((x) => x.aspect === a).length]));
  const maxC = Math.max(1, ...Object.values(counts));

  const trackCounts = { 'Belum Mulai': 0, 'Dalam Proses': 0, 'Masuk SR Berikutnya': 0, 'Selesai': 0 };
  activeList.forEach((x) => {
    trackCounts[x.status] = (trackCounts[x.status] || 0) + 1;
  });

  const seg = `<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">
    <div class="seg" style="margin-bottom:0" role="tablist" aria-label="Lembaga rating">
      <button role="tab" aria-selected="${sub === 'sus'}" class="${sub === 'sus' ? 'on' : ''}" data-act="gap-tab" data-v="sus">Sustainalytics (skor &lt; 100) <span class="cnt">${susList.length}</span></button>
      <button role="tab" aria-selected="${sub === 'msci'}" class="${sub === 'msci' ? 'on' : ''}" data-act="gap-tab" data-v="msci">MSCI (skor &lt; 10) <span class="cnt">${msciList.length}</span></button>
    </div>
    <button type="button" class="btn primary sm" data-act="excel-priority" title="Unduh seluruh data Prioritas Aksi beserta grafik analisa gap & progres SR dalam Excel">📊 Unduh Excel Prioritas Aksi &amp; Grafik</button>
  </div>`;

  const fillCls = sub === 'msci' ? 'aspect-fill-msci' : 'aspect-fill-sus';
  const dashCard = `<section class="card">
    <div class="card-head">
      <div>
        <h2>Analisis Gap &amp; Progres Remediasi · ${sub === 'msci' ? 'MSCI (skor < 10)' : 'Sustainalytics (skor < 100)'}</h2>
        <div class="muted small">Klik <b>Sunting</b> untuk mengubah aspek, kondisi, tindak lanjut, dan catatan</div>
      </div>
      <button type="button" class="info-pill" data-act="help" data-v="gap-4-aspect">ⓘ Arti 4 Aspek Gap</button>
    </div>
    <div class="gap-dash-grid">
      <div>
        <div class="small b muted" style="margin-bottom:6px">Distribusi Indikator per Aspek Tindakan</div>
        <div class="aspect-bars">
          ${ASPECT_OPTIONS.map((a) => {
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
        <div class="aspect-box"><span class="t">Total Gap Indikator</span><span class="n">${activeList.length}</span><span class="d">${sub === 'msci' ? 'Sub-indikator & deduksi' : 'Indikator skor < 100'}</span></div>
        <div class="aspect-box"><span class="t">Masuk SR Berikutnya</span><span class="n" style="color:var(--msci)">${trackCounts['Masuk SR Berikutnya']}</span><span class="d">Siap diungkapkan</span></div>
        <div class="aspect-box"><span class="t">Dalam Proses</span><span class="n" style="color:var(--bad)">${trackCounts['Dalam Proses']}</span><span class="d">Sedang dikerjakan</span></div>
        <div class="aspect-box"><span class="t">Selesai / Terungkap</span><span class="n" style="color:var(--good)">${trackCounts['Selesai']}</span><span class="d">Gap tertutup</span></div>
      </div>
    </div>
  </section>`;

  const filtered = activeList.filter((item) => {
    if (ui.aspectFilter !== 'all' && item.aspect !== ui.aspectFilter) return false;
    if (ui.progFilter !== 'all' && item.status !== ui.progFilter) return false;
    return true;
  });

  const filterRow = `<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-bottom:12px">
    <div class="filter-bar">
      ${['all', ...ASPECT_OPTIONS].map((a) => `<button type="button" class="${ui.aspectFilter === a ? 'on' : ''}" data-act="asp-filter" data-v="${a}">${a === 'all' ? `Semua Aspek (${activeList.length})` : `${a} (${counts[a]})`}</button>`).join('')}
    </div>
    <div class="filter-bar">
      ${['all', ...PROGRESS_OPTIONS].map((st) => `<button type="button" class="${ui.progFilter === st ? 'on' : ''}" data-act="prog-filter" data-v="${st}">${st === 'all' ? 'Semua Status' : st}</button>`).join('')}
    </div>
  </div>`;

  const tableHtml = sub === 'msci' ? renderMsciTable(P, filtered) : renderSusTable(P, filtered);
  return seg + dashCard + `<section class="card">${filterRow}${tableHtml}</section>`;
}

function renderIndicatorDetailPage(P, list, idx) {
  const item = list[idx];
  const prevItem = idx > 0 ? list[idx - 1] : null;
  const nextItem = idx < list.length - 1 ? list[idx + 1] : null;
  const isSus = item.provider === 'Sustainalytics';

  const scoreSummary = isSus
    ? `<span class="pill neutral">Skor Saat Ini: <b>${item.raw} / 100</b>${item.weight != null ? ` · Bobot ${item.weight}%` : ''}</span>`
    : `<span class="pill neutral">${item.deduction != null ? `Deduksi: <b>${item.deduction.toFixed(2)} pt</b>` : `Skor: <b>${fmtNum(item.score)} / 10</b>`}${item.peer != null ? ` · Peer Industri: <b>${fmtNum(item.peer)}</b>` : ''}</span>`;

  return `<section class="card">
    <div class="detail-editor-head">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn sm" data-act="close-ind-detail">← Kembali ke Daftar Longlist</button>
        <span class="muted small b">Indikator ${idx + 1} dari ${list.length} (${esc(item.provider)})</span>
      </div>
      <div style="display:flex;gap:6px">
        <button type="button" class="btn sm" data-act="open-ind-detail" data-v="${prevItem ? esc(prevItem.id) : ''}" ${!prevItem ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>← Sebelumnya</button>
        <button type="button" class="btn sm" data-act="open-ind-detail" data-v="${nextItem ? esc(nextItem.id) : ''}" ${!nextItem ? 'disabled style="opacity:.4;cursor:not-allowed"' : ''}>Berikutnya →</button>
      </div>
    </div>

    <div style="margin-bottom:18px">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
        <span class="pill ${ASPECT_BADGE[item.aspect]}">${esc(item.aspect)}</span>
        ${scoreSummary}
        ${item.edited ? '<span class="edited-tag">Telah Disesuaikan Manual</span>' : ''}
      </div>
      <h2 style="font-size:20px;margin-bottom:4px">${esc(item.code !== '–' && item.code !== 'MSCI' ? `${item.code} · ` : '')}${esc(item.name)}</h2>
      <div class="muted small">Kelompok Isu: <b>${esc(item.group)}</b> · Sumber Data Penilai: <b>${item.fy ? `FY${item.fy}` : '–'}</b> (${esc(item.dataSource || 'Laporan Rating')})</div>
    </div>

    <div class="editor-grid">
      <div class="editor-field">
        <label for="ed-aspect">Kategori Aspek Tindakan (Dapat Diubah)</label>
        <select id="ed-aspect" data-bind="ind-aspect" data-key="${esc(item.id)}">
          ${ASPECT_OPTIONS.map((a) => `<option value="${a}" ${item.aspect === a ? 'selected' : ''}>${a}</option>`).join('')}
        </select>
      </div>
      <div class="editor-field">
        <label for="ed-status">Status Progres SR</label>
        <select id="ed-status" class="prog-sel ${PROGRESS_CLASS[item.status] || 'st-none'}" style="height:38px" data-bind="track-status" data-key="${esc(item.id)}">
          ${PROGRESS_OPTIONS.map((opt) => `<option value="${esc(opt)}" ${item.status === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
        </select>
      </div>
      ${scoreField(P, item)}
      <div class="editor-field">
        <label for="ed-pic">Fungsi Terkait / PIC (Pemetaan Awal)</label>
        <input id="ed-pic" type="text" placeholder="Contoh: HSSE, Corporate Secretary, Compliance, Sustainability..." value="${esc(item.pic)}" data-bind="ind-pic" data-key="${esc(item.id)}">
      </div>
      <div class="editor-field">
        <label for="ed-note">Catatan Progres &amp; Kendala Lapangan</label>
        <input id="ed-note" type="text" placeholder="Contoh: Data sedang dikumpulkan dari subholding, target masuk SR 2026..." value="${esc(item.note)}" data-bind="track-note" data-key="${esc(item.id)}">
      </div>
      <div class="editor-field">
        <label for="ed-practice">Temuan / Praktik Perusahaan Saat Ini</label>
        <textarea id="ed-practice" data-bind="ind-practice" data-key="${esc(item.id)}">${esc(item.practice)}</textarea>
      </div>
      <div class="editor-field">
        <label for="ed-action">Detail Prioritas Tindak Lanjut (Opportunity for Improvement)</label>
        <textarea id="ed-action" data-bind="ind-action" data-key="${esc(item.id)}">${esc(item.action)}</textarea>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px;padding-top:14px;border-top:1px solid var(--line-soft)">
      <button type="button" class="btn sm ghost" data-act="reset-ind-detail" data-v="${esc(item.id)}">Kembalikan ke Teks Bawaan Laporan</button>
      <button type="button" class="btn primary sm" data-act="close-ind-detail">Simpan &amp; Kembali ke Tabel</button>
    </div>
  </section>`;
}

function scoreField(P, item) {
  if (item.provider === 'Sustainalytics') {
    const v = item.score ?? '';
    const info = item.confirmed != null
      ? `<span class="good b">Dipakai di Dashboard.</span> Dampak ke ESG Risk Score: <b>${signed(item.impact || 0, 2)}</b>.`
      : v !== '' ? 'Laporan rating sudah memuat skor ini atau lebih baik; isian tidak dipakai lagi.'
        : 'Isi bila tindak lanjut sudah terlaksana. Kosongkan bila belum.';
    return `<div class="editor-field">
        <label for="ed-score">Skor Indikator Setelah Tindak Lanjut (0–100)</label>
        <input id="ed-score" type="number" min="0" max="100" step="5" placeholder="Skor laporan: ${item.raw}" value="${esc(String(v))}" data-bind="track-score" data-key="${esc(item.id)}" data-ov="${esc(item.ovKey)}">
        <div class="muted small" style="margin-top:4px">${info}</div>
      </div>`;
  }
  if (!item.kiName) return '';
  const id = `msci-ki::${item.kiName}`, tr = getTrack(P, id), v = tr.score ?? '';
  const used = v !== '' && +v > +item.kiScore;
  return `<div class="editor-field">
      <label for="ed-score">Skor Key Issue ${esc(item.kiName)} Setelah Tindak Lanjut (0–10)</label>
      <input id="ed-score" type="number" min="0" max="10" step="0.1" placeholder="Skor laporan: ${item.kiScore ?? '–'}" value="${esc(String(v))}" data-bind="track-score" data-key="${esc(id)}" data-ov="${esc(`msci§${item.kiName}`)}">
      <div class="muted small" style="margin-top:4px">${used ? '<span class="good b">Dipakai di Dashboard</span> untuk WAKIS dan IAS indikatif.' : v !== '' ? 'Laporan sudah memuat skor ini atau lebih baik; isian tidak dipakai lagi.' : 'Berlaku untuk seluruh key issue. Isi bila tindak lanjut sudah terlaksana.'}</div>
    </div>`;
}

function progressCell(P, id) {
  const tr = getTrack(P, id);
  const st = tr.status || 'Belum Mulai';
  const cls = PROGRESS_CLASS[st] || 'st-none';
  return `<select class="prog-sel ${cls}" data-bind="track-status" data-key="${esc(id)}" aria-label="Status progres">
    ${PROGRESS_OPTIONS.map((opt) => `<option value="${esc(opt)}" ${st === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
  </select>`;
}

function noteCell(P, id) {
  const tr = getTrack(P, id);
  return `<input type="text" class="note-inp" placeholder="Catatan / kendala..." value="${esc(tr.note || '')}" data-bind="track-note" data-key="${esc(id)}">`;
}

function renderSusTable(P, list) {
  if (!list.length) return '<p class="muted small">Tidak ada indikator yang cocok dengan filter yang dipilih.</p>';
  const rows = list.map((g) => {
    const rawPct = Math.min(100, Math.max(0, g.raw || 0));
    const tier = rawPct >= 75 ? 'high' : rawPct >= 40 ? 'mid' : 'low';
    return `<div class="trow ll-sus">
      <span><span class="pill ${ASPECT_BADGE[g.aspect]}">${esc(g.aspect)}</span>${g.aspectEdited ? '<span class="edited-tag">edit</span>' : ''}</span>
      <span><button type="button" class="linkbtn b" data-act="open-ind-detail" data-v="${esc(g.id)}">${esc(g.code !== '–' ? `${g.code} · ` : '')}${esc(g.name)}</button><br><span class="muted small">${esc(g.group)} · <b>${g.fy ? `FY${g.fy}` : '–'}</b> (${esc(g.dataSource || 'Sustainalytics')})${g.pic ? ` · PIC: <b>${esc(g.pic)}</b>` : ''}</span></span>
      <div class="score-cell">
        <div class="score-top"><span class="num b">${g.raw}</span>${g.confirmed != null ? ` <span class="conf-v" title="Skor setelah tindak lanjut">→ ${g.confirmed} ✓</span>` : ''}<span class="muted small">${g.weight != null ? `(${g.weight}%)` : ''}</span></div>
        <div class="bar-track"><div class="bar-fill ${tier}" style="width:${rawPct}%"></div></div>
      </div>
      <span class="m small">${esc(g.practice)}</span>
      <span class="small b" style="color:var(--navy)">${esc(g.action)}</span>
      <span>${progressCell(P, g.id)}</span>
      <span>${noteCell(P, g.id)}</span>
      <span><button type="button" class="btn sm" data-act="open-ind-detail" data-v="${esc(g.id)}">Sunting</button></span>
    </div>`;
  }).join('');
  return `<div class="scroll"><div class="tbl" style="min-width:1180px">
    <div class="thead ll-sus"><span>Aspek</span><span>Kode &amp; Indikator</span><span>Skor (Bobot)</span><span>Temuan / Praktik Saat Ini</span><span>Prioritas Tindak Lanjut</span><span>Progres SR</span><span>Catatan &amp; Kendala</span><span>Aksi</span></div>
    ${rows}
  </div></div>`;
}

function renderMsciTable(P, list) {
  if (!list.length) return '<p class="muted small">Tidak ada indikator MSCI di bawah 10 yang cocok dengan filter.</p>';
  const rows = list.map((g) => {
    const isDed = g.deduction != null;
    const scorePct = g.score != null ? Math.min(100, Math.max(0, g.score * 10)) : (isDed ? Math.max(10, 100 + g.deduction * 30) : 40);
    const peerBadge = g.peer != null
      ? `<span class="small ${g.diffPeer != null && g.diffPeer < 0 ? 'bad b' : 'good b'}">Peer: ${fmtNum(g.peer)}${g.diffPeer != null ? ` (${signed(g.diffPeer)})` : ''}</span>`
      : (isDed ? `<span class="small bad b">Deduksi: ${g.deduction.toFixed(2)}</span>` : `<span class="muted small">${g.flag ? esc(g.flag) : 'Sub-indikator'}</span>`);
    const scoreMain = isDed
      ? `<span class="num b bad" style="font-size:13.5px">${g.deduction.toFixed(2)} pt</span>`
      : `<span class="num b" style="font-size:14px">${g.score != null ? fmtNum(g.score) : '–'} <span class="muted small">/ 10</span></span>`;

    return `<div class="trow ll-msci">
      <span><span class="pill ${ASPECT_BADGE[g.aspect]}">${esc(g.aspect)}</span>${g.aspectEdited ? '<span class="edited-tag">edit</span>' : ''}</span>
      <span><button type="button" class="linkbtn b" data-act="open-ind-detail" data-v="${esc(g.id)}">${esc(g.name)}</button><br><span class="muted small">${esc(g.group)} · <b>${g.fy ? `FY${g.fy}` : '–'}</b> (${esc(g.dataSource || 'MSCI')})${g.weight != null ? ` · Bobot ${fmtNum(g.weight, 0)}%` : ''}${g.pic ? ` · PIC: <b>${esc(g.pic)}</b>` : ''}</span></span>
      <div class="peer-box">
        ${scoreMain}
        ${peerBadge}
        <div class="peer-bar"><div class="peer-bar-fill" style="width:${scorePct}%;background:${isDed || (g.diffPeer != null && g.diffPeer < 0) ? '#D97706' : '#1D4ED8'}"></div></div>
      </div>
      <span class="m small">${esc(g.practice)}</span>
      <span class="small b" style="color:var(--navy)">${esc(g.action)}</span>
      <span>${progressCell(P, g.id)}</span>
      <span>${noteCell(P, g.id)}</span>
      <span><button type="button" class="btn sm" data-act="open-ind-detail" data-v="${esc(g.id)}">Sunting</button></span>
    </div>`;
  }).join('');
  return `<div class="scroll"><div class="tbl" style="min-width:1180px">
    <div class="thead ll-msci"><span>Aspek</span><span>Indikator &amp; Key Issue</span><span>Skor</span><span>Temuan / Praktik Saat Ini</span><span>Prioritas Tindak Lanjut</span><span>Progres SR</span><span>Catatan &amp; Kendala</span><span>Aksi</span></div>
    ${rows}
  </div></div>`;
}
