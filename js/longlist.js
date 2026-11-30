// js/longlist.js — Deteksi Otomatis Longlist dari Laporan Rating, Klasifikasi Akurat, & Tab Detail Editor per Indikator
import { susModel, msciModel, recommendationFor, msciRec } from './model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = (x, d = 1) => (x == null || x === '' || isNaN(x) ? '–' : (+x).toFixed(d));
const signed = (x, d = 1) => (x == null || isNaN(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d));

export const MSCI_SUB_CATALOG = [
  { keyIssue: 'Carbon Emissions', name: 'Target Completeness', aspect: 'Program', action: 'Tetapkan target absolut Scope 1+2 grup dengan tahun dasar & target; tambahkan target Scope 3.' },
  { keyIssue: 'Carbon Emissions', name: 'Cleaner Energy Use', aspect: 'Program', action: 'Tetapkan target porsi energi bersih & proyek EBT operasional dengan skema dan tenggat jelas.' },
  { keyIssue: 'Carbon Emissions', name: 'GHG Emissions Performance', aspect: 'Implementasi', action: 'Turunkan intensitas GHG lewat reduksi flaring, metana, dan efisiensi energi.' },
  { keyIssue: 'Carbon Emissions', name: 'Target Progress & Disclosure', aspect: 'Pengungkapan', action: 'Publikasikan baseline, target, dan realisasi penurunan emisi tahunan secara konsisten.' },
  { keyIssue: 'Carbon Emissions', name: 'Capture GHG Emissions (CCS/CCUS)', aspect: 'Pengungkapan', action: 'Ungkap portofolio CCS/CCUS: kapasitas, volume CO2, jadwal FID & operasi.' },
  { keyIssue: 'Carbon Emissions', name: 'Operational Energy Efficiency', aspect: 'Pengungkapan', action: 'Kuantifikasi penghematan energi dan reduksi emisi per program.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Environmental Policy Coverage', aspect: 'Kebijakan', action: 'Lengkapi kebijakan dampak lingkungan untuk seluruh operasi utama dan rantai pasok.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Toxic Emissions & Waste Target Status', aspect: 'Program', action: 'Tetapkan target kuantitatif pengurangan limbah B3 dan emisi udara (SOx, NOx, VOC, PM).' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Target Comprehensiveness', aspect: 'Program', action: 'Pastikan target mencakup seluruh parameter material beserta tahun dasar dan tenggat.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Environmental Impact Audits', aspect: 'Program', action: 'Jalankan audit lingkungan berkala di seluruh lokasi dan ungkap cakupan lokasinya.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Supply Chain Toxic Reduction Program', aspect: 'Program', action: 'Terapkan penapisan dan audit lingkungan berkala bagi pemasok utama.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'SOx Emissions Performance', aspect: 'Implementasi', action: 'Jalankan program reduksi SOx di kilang & pembangkit dengan target penurunan tahunan.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'NOx Emissions Performance', aspect: 'Implementasi', action: 'Terapkan low-NOx burner dan optimasi pembakaran dengan target tahunan.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'VOC Emissions Performance', aspect: 'Implementasi', action: 'Lanjutkan program LDAR (Leak Detection and Repair) dan vapor recovery.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Hazardous Waste Performance', aspect: 'Implementasi', action: 'Tetapkan target reduksi dan pemanfaatan limbah B3 serta jelaskan penyebab fluktuasi.' },
  { keyIssue: 'Toxic Emissions & Waste', name: 'Environmental Management System (EMS)', aspect: 'Pengungkapan', action: 'Ungkap % lokasi bersertifikat ISO 14001 serta cakupan EMS di seluruh grup.' },
  { keyIssue: 'Biodiversity & Land Use', name: 'Biodiversity & Reclamation Policy', aspect: 'Kebijakan', action: 'Perluas kebijakan biodiversitas dan reklamasi ke seluruh operasi grup & rantai pasok biofuel.' },
  { keyIssue: 'Biodiversity & Land Use', name: 'External Stakeholders Partnership', aspect: 'Program', action: 'Jalin kemitraan/verifikasi dengan lembaga konservasi internasional di lokasi sensitif.' },
  { keyIssue: 'Biodiversity & Land Use', name: 'Ecosystem Protection Programs', aspect: 'Program', action: 'Perluas program perlindungan ekosistem ke seluruh lokasi utama dan ungkap luasannya.' },
  { keyIssue: 'Biodiversity & Land Use', name: 'Oil Spills Performance', aspect: 'Implementasi', action: 'Pertahankan mitigasi tumpahan minyak dan ungkap volume tumpahan tahunan secara transparan.' },
  { keyIssue: 'Biodiversity & Land Use', name: 'Third-Party Biodiversity Standard', aspect: 'Pengungkapan', action: 'Adopsi dan ungkap standar pihak ketiga (mis. IFC PS6 / IPIECA) beserta cakupannya.' },
  { keyIssue: 'Health & Safety', name: 'H&S Improvement Target', aspect: 'Program', action: 'Tetapkan target kuantitatif penurunan TRIR dan LTIF tahunan (mencakup pekerja & kontraktor).' },
  { keyIssue: 'Health & Safety', name: 'Fatalities Performance', aspect: 'Implementasi', action: 'Lakukan investigasi akar masalah tiap fatalitas dan ungkap langkah korektifnya.' },
  { keyIssue: 'Health & Safety', name: 'Lost Time Incident Rate (LTIR)', aspect: 'Implementasi', action: 'Jalankan program penurunan LTIR berbasis analisis insiden kontraktor & pekerja.' },
  { keyIssue: 'Health & Safety', name: 'Total Recordable Injury Rate (TRIR)', aspect: 'Implementasi', action: 'Pertahankan tren penurunan TRIR dan tetapkan target tahunan terukur.' },
  { keyIssue: 'Health & Safety', name: 'H&S in CEO / Executive Pay', aspect: 'Pengungkapan', action: 'Masukkan dan ungkap indikator K3 sebagai komponen penilaian KPI Direksi.' },
  { keyIssue: 'Health & Safety', name: 'H&S Certification (ISO 45001)', aspect: 'Pengungkapan', action: 'Ungkap persentase lokasi operasional yang telah tersertifikasi ISO 45001.' },
  { keyIssue: 'Community Relations', name: 'Security Providers Code of Conduct', aspect: 'Kebijakan', action: 'Terapkan Voluntary Principles on Security & Human Rights di seluruh kontrak jasa pengamanan.' },
  { keyIssue: 'Community Relations', name: 'Community Impact Assessment (FPIC)', aspect: 'Kebijakan', action: 'Adopsi prinsip FPIC dan asesmen dampak sosial sebelum memasuki wilayah proyek baru.' },
  { keyIssue: 'Community Relations', name: 'Human Rights Policy Monitoring', aspect: 'Program', action: 'Tetapkan indikator, asesmen risiko HAM berkala, dan pelaporan efektivitas pemulihan HAM.' },
  { keyIssue: 'Corporate Governance', name: 'Clawbacks & Malus Policy', aspect: 'Kebijakan', action: 'Tetapkan kebijakan clawback/malus atas insentif variabel Direksi.' },
  { keyIssue: 'Corporate Governance', name: 'Pay Linked to Sustainability', aspect: 'Kebijakan', action: 'Masukkan indikator kinerja iklim dan K3 ke dalam KPI serta remunerasi Direksi.' },
  { keyIssue: 'Corporate Governance', name: 'Board Majority Independent', aspect: 'Implementasi', action: 'Tingkatkan proporsi Komisaris Independen hingga menjadi mayoritas di Dewan Komisaris.' },
  { keyIssue: 'Corporate Governance', name: 'Audit Committee Independence', aspect: 'Implementasi', action: 'Pastikan Komite Audit diketuai dan didominasi oleh anggota independen.' },
  { keyIssue: 'Corporate Governance', name: 'Audit Committee Industry Expert', aspect: 'Implementasi', action: 'Tambahkan anggota Komite Audit yang memiliki latar belakang keahlian industri energi.' },
  { keyIssue: 'Corporate Governance', name: 'Pay Committee Independence', aspect: 'Implementasi', action: 'Pastikan Komite Remunerasi dipimpin oleh anggota Komisaris Independen.' },
  { keyIssue: 'Corporate Governance', name: 'Female Directors (>= 30%)', aspect: 'Implementasi', action: 'Dorong keterwakilan perempuan di jajaran Dewan hingga mencapai minimal 30%.' },
  { keyIssue: 'Corporate Governance', name: 'Related Party Transactions', aspect: 'Pengungkapan', action: 'Ungkap kebijakan harga wajar, persetujuan komite independen, dan rincian transaksi material.' },
  { keyIssue: 'Corporate Governance', name: 'Executive Pay Disclosure', aspect: 'Pengungkapan', action: 'Ungkap rincian komponen remunerasi Direksi dan Dewan Komisaris secara transparan.' },
  { keyIssue: 'Corporate Governance', name: 'Controlling Shareholder & Gov. Intervention', aspect: 'Pengungkapan', action: 'Ungkap batas kewenangan pemegang saham pengendali dan mekanisme keputusan independen.' },
  { keyIssue: 'Corporate Governance', name: 'Board Risk Expertise & Overboarding', aspect: 'Pengungkapan', action: 'Publikasikan matriks kompetensi Dewan (termasuk manajemen risiko) serta rangkap jabatan.' },
  { keyIssue: 'Corporate Behavior', name: 'Supplier Anti-Corruption Policy', aspect: 'Kebijakan', action: 'Wajibkan kebijakan antikorupsi bagi seluruh pemasok disertai proses due diligence.' },
  { keyIssue: 'Corporate Behavior', name: 'Ethics & Anti-Corruption Training', aspect: 'Program', action: 'Wajibkan dan ungkap tingkat penyelesaian pelatihan etika/antikorupsi bagi seluruh pekerja.' },
  { keyIssue: 'Corporate Behavior', name: 'Ethics Oversight by Board Committee', aspect: 'Program', action: 'Tempatkan pengawasan program etika & kepatuhan langsung di bawah komite Dewan.' },
  { keyIssue: 'Corporate Behavior', name: 'Periodic Ethics Audits (3-Year Cycle)', aspect: 'Program', action: 'Jalankan siklus audit etika dan antikorupsi berkala minimal setiap 3 tahun.' }
];

// Klasifikasi cerdas: utamakan alasan penilai (reason/note) & kode indikator sebelum nama umum
export function classifyAspect(name = '', reason = '', code = '') {
  const n = name.toLowerCase();
  const r = reason.toLowerCase();
  const c = code.toUpperCase();

  // 1. Cek indikator yang secara metodologi adalah Pengungkapan (Disclosure)
  if (/^(G\.1\.1|G\.3\.2\.1|E\.1\.2|E\.1\.3|E\.1\.2\.6\.4|E\.3\.3\.2|S\.1\.6\.4|S\.3\.1\.3\.5)/.test(c)) return 'Pengungkapan';
  if (/disclos|transparen|transparansi|pengungkapan|publikasi|tidak diungkap|belum ungkap|belum diungkap|no disclosure|unclear|scope is unclear|cakupan belum|sertifikasi|certification|iso 14001|iso 45001|tren intensitas|trend|related party|executive pay|overboarding|risk expertise|controlling shareholder|government intervention|offshore well|cybersecurity|keamanan siber|ems|environmental management system/.test(`${n} ${r}`)) {
    return 'Pengungkapan';
  }

  // 2. Cek Implementasi (kinerja kuantitatif & struktur aktual)
  if (/^(E\.1\.9|E\.1\.11|E\.1\.13|E\.1\.14|E\.1\.2\.7|E\.3\.1\.1|E\.3\.3\.1|S\.2\.2\.6)/.test(c)) return 'Implementasi';
  if (/intensit|intensity|sox|nox|voc|hazardous waste|limbah b3|fatalit|ltir|trir|renewable|energi terbarukan|oil spill|tumpahan|independen|independent|female|perempuan|performance|above its subindustry|below industry/.test(`${n} ${r}`)) {
    return 'Implementasi';
  }

  // 3. Cek Program & Target
  if (/^(E\.1\.8|E\.1\.2\.7\.4|S\.4\.2\.1\.2|S\.4\.2\.11|G\.2\.2)/.test(c)) return 'Program';
  if (/program|target|audit|asesmen|assessment|asurans|assurance|pelatihan|training|water stewardship|human rights|hak asasi|community|tjsl|ekosistem|ecosystem|oversight|cleaner energy/.test(`${n} ${r}`)) {
    return 'Program';
  }

  // 4. Cek Kebijakan formal (Policy)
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
  const kis = (base.keyIssues || []).filter((k) => !k.info);
  const parsedSubs = base.subIndicators || m.latest.subIndicators || [];

  const items = [];
  const addedNames = new Set();

  for (const sub of parsedSubs) {
    if (sub.score != null && sub.score >= 10) continue;
    const parentKi = kis.find((k) => k.name.toLowerCase().includes(sub.keyIssue.toLowerCase()) || sub.keyIssue.toLowerCase().includes(k.name.toLowerCase()));
    const peer = sub.industryAvg != null ? sub.industryAvg : (parentKi ? parentKi.industryAvg : null);
    const diffPeer = peer != null && sub.score != null ? sub.score - peer : null;
    const catMatch = MSCI_SUB_CATALOG.find((c) => c.name.toLowerCase() === sub.name.toLowerCase());
    const autoAspect = catMatch ? catMatch.aspect : classifyAspect(sub.name, sub.note || '');
    const id = `msci-sub::${sub.keyIssue}::${sub.name}`;
    const tr = getTrack(P, id);
    const autoPractice = sub.note || (sub.deduction != null ? `Deduksi skor pilar ${sub.deduction.toFixed(2)} poin` : (sub.flag ? `Status evaluasi: ${sub.flag}` : (peer != null && sub.score != null ? (diffPeer < 0 ? `Tertinggal ${Math.abs(diffPeer).toFixed(1)} poin dari peer (${peer})` : `Di atas/setara peer (${peer})`) : 'Perlu penguatan dokumentasi & target')));
    const autoAction = catMatch ? catMatch.action : msciRec(sub.keyIssue);
    addedNames.add(sub.name.toLowerCase());
    items.push({
      id,
      provider: 'MSCI',
      code: 'MSCI',
      group: sub.keyIssue,
      name: sub.name,
      weight: parentKi ? parentKi.weight : null,
      score: sub.score,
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
    const catEntries = MSCI_SUB_CATALOG.filter((c) => c.keyIssue.toLowerCase() === baseKiName.toLowerCase());
    const kiNotes = (k.notes || []).join('; ');

    if (catEntries.length) {
      for (const c of catEntries) {
        if (addedNames.has(c.name.toLowerCase())) continue;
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
          name: c.name,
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
        name: k.name,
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

  // Jika sedang membuka Tab Detail & Editor Khusus untuk 1 indikator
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

  const seg = `<div class="seg" role="tablist" aria-label="Lembaga rating">
    <button role="tab" aria-selected="${sub === 'sus'}" class="${sub === 'sus' ? 'on' : ''}" data-act="gap-tab" data-v="sus">Sustainalytics (&lt; 100) <span class="cnt">${susList.length}</span></button>
    <button role="tab" aria-selected="${sub === 'msci'}" class="${sub === 'msci' ? 'on' : ''}" data-act="gap-tab" data-v="msci">MSCI (&lt; 10 vs Peer) <span class="cnt">${msciList.length}</span></button>
  </div>`;

  const fillCls = sub === 'msci' ? 'aspect-fill-msci' : 'aspect-fill-sus';
  const dashCard = `<section class="card">
    <div class="card-head">
      <div>
        <h2>Analisa Gap &amp; Progres Remediasi · ${sub === 'msci' ? 'MSCI (< 10 vs Peer)' : 'Sustainalytics (Raw Score < 100)'}</h2>
        <div class="muted small">Klik <b>Edit Detail</b> pada baris indikator untuk mengubah kategori aspek, praktik, tindak lanjut, &amp; kendala</div>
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

// Halaman / Tab Khusus Detail & Editor per Indikator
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
      <div class="muted small">Kelompok Isu: <b>${esc(item.group)}</b></div>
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
      <span><button type="button" class="linkbtn b" data-act="open-ind-detail" data-v="${esc(g.id)}">${esc(g.code !== '–' ? `${g.code} · ` : '')}${esc(g.name)}</button><br><span class="muted small">${esc(g.group)}${g.pic ? ` · PIC: <b>${esc(g.pic)}</b>` : ''}</span></span>
      <div class="score-cell">
        <div class="score-top"><span class="num b">${g.raw}</span><span class="muted small">${g.weight != null ? `(${g.weight}%)` : ''}</span></div>
        <div class="bar-track"><div class="bar-fill ${tier}" style="width:${rawPct}%"></div></div>
      </div>
      <span class="m small">${esc(g.practice)}</span>
      <span class="small b" style="color:var(--navy)">${esc(g.action)}</span>
      <span>${progressCell(P, g.id)}</span>
      <span>${noteCell(P, g.id)}</span>
      <span><button type="button" class="btn sm" data-act="open-ind-detail" data-v="${esc(g.id)}">Edit Detail</button></span>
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
      <span><button type="button" class="linkbtn b" data-act="open-ind-detail" data-v="${esc(g.id)}">${esc(g.name)}</button><br><span class="muted small">${esc(g.group)}${g.weight != null ? ` · Bobot ${fmtNum(g.weight, 0)}%` : ''}${g.pic ? ` · PIC: <b>${esc(g.pic)}</b>` : ''}</span></span>
      <div class="peer-box">
        ${scoreMain}
        ${peerBadge}
        <div class="peer-bar"><div class="peer-bar-fill" style="width:${scorePct}%;background:${isDed || (g.diffPeer != null && g.diffPeer < 0) ? '#D97706' : '#1D4ED8'}"></div></div>
      </div>
      <span class="m small">${esc(g.practice)}</span>
      <span class="small b" style="color:var(--navy)">${esc(g.action)}</span>
      <span>${progressCell(P, g.id)}</span>
      <span>${noteCell(P, g.id)}</span>
      <span><button type="button" class="btn sm" data-act="open-ind-detail" data-v="${esc(g.id)}">Edit Detail</button></span>
    </div>`;
  }).join('');
  return `<div class="scroll"><div class="tbl" style="min-width:1180px">
    <div class="thead ll-msci"><span>Aspek</span><span>Indikator &amp; Key Issue</span><span>Skor vs Peer</span><span>Temuan / Praktik Saat Ini</span><span>Prioritas Tindak Lanjut</span><span>Progres SR</span><span>Catatan &amp; Kendala</span><span>Aksi</span></div>
    ${rows}
  </div></div>`;
}
