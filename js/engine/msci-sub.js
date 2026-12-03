// Tindak lanjut per sub-indikator MSCI.
// Dua hal diputuskan di sini:
//   1. Apakah sub-indikator perlu tindak lanjut (ada deduksi, ada flag, atau skor di bawah peer).
//   2. Bila perlu, tindak lanjut yang spesifik untuk sub-indikator itu: dari katalog, aturan kata kunci,
//      atau dirangkai dari catatan penilai MSCI. Tidak pernah memakai kalimat umum key issue,
//      supaya baris-baris dalam satu key issue tidak berisi teks yang sama.
import { MSCI_SUB_CATALOG } from '../data/dictionary.js?v=2.4.5';

const norm = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9%>= ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['and', 'the', 'of', 'in', 'on', 'for', 'to', 'by', 'a', 'an', 'with', 'or', 'policy', 'performance', 'program', 'programs', 'programme']);
const tokens = (s) => norm(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w));

// Aturan kata kunci: dicocokkan ke nama sub-indikator saja (urutan = prioritas, yang spesifik di atas).
const RULES = [
  // Corporate Governance — dewan & komite
  [/ceo.*chair|chair.*ceo|combined.*chair|chair.*independ|independent chair|board chair/, 'Pisahkan peran Ketua dan CEO, atau tetapkan Ketua/Lead Independent Commissioner yang independen dan ungkap kewenangannya.'],
  [/audit committee.*(expert|financial)|financial expert/, 'Pastikan minimal satu anggota Komite Audit memiliki keahlian keuangan/industri dan ungkap profilnya.'],
  [/audit committee/, 'Pastikan Komite Audit diketuai dan didominasi anggota independen, lalu ungkap komposisinya.'],
  [/(pay|remuneration|compensation) committee/, 'Pastikan Komite Remunerasi dipimpin dan didominasi Komisaris Independen.'],
  [/nominat/, 'Pastikan Komite Nominasi dipimpin anggota independen dan ungkap proses seleksi anggota Dewan.'],
  [/female|women|gender|diversity/, 'Tingkatkan keterwakilan perempuan di Dewan Komisaris/Direksi menuju minimal 30% dan ungkap targetnya.'],
  [/overboard|outside (board|directorship)|multiple (board|directorship)|busy/, 'Batasi rangkap jabatan anggota Dewan dan ungkap seluruh jabatan di luar perusahaan.'],
  [/tenure|entrench|long.?serving/, 'Tetapkan batas masa jabatan Komisaris Independen dan ungkap masa jabatan tiap anggota.'],
  [/attendance/, 'Ungkap tingkat kehadiran rapat per anggota Dewan dan tindak lanjuti yang di bawah 75%.'],
  [/risk (expert|oversight|committee)|board.*(skill|competenc|expertise)/, 'Publikasikan matriks kompetensi Dewan, termasuk keahlian manajemen risiko, dan bentuk/pertegas komite pemantau risiko.'],
  [/board.*independ|independ.*(board|director|commissioner)|majority independent|non.?independent|insider/, 'Tingkatkan proporsi Komisaris Independen hingga mayoritas dan ungkap kriteria independensinya.'],
  // Corporate Governance — kepemilikan & kendali
  [/government|state.?owned|state ownership|\bsoe\b|political/, 'Ungkap mekanisme yang membatasi intervensi pemerintah sebagai pemegang saham (penugasan/PSO, penunjukan Dewan) serta kompensasinya bagi pemegang saham minoritas.'],
  [/controlling|concentrat|ownership|shareholder/, 'Ungkap batas kewenangan pemegang saham pengendali dan perlindungan hak pemegang saham minoritas.'],
  [/related.?party|\brpt\b/, 'Ungkap kebijakan transaksi pihak berelasi: harga wajar, persetujuan pihak independen, dan rincian transaksi material.'],
  [/voting|one share|dual.?class|golden share|multiple.?class/, 'Ungkap struktur hak suara (termasuk saham Seri A Dwiwarna) dan dampaknya pada pemegang saham minoritas.'],
  [/takeover|poison|anti.?takeover/, 'Tinjau dan ungkap ketentuan anggaran dasar yang membatasi pengambilalihan atau hak pemegang saham.'],
  // Corporate Governance — remunerasi
  [/clawback|malus/, 'Tetapkan kebijakan clawback/malus atas insentif variabel Direksi dan ungkap pemicunya.'],
  [/sustainab|esg.*pay|pay.*esg|climate.*pay|pay.*climate/, 'Masukkan indikator ESG (iklim, K3) ke KPI Direksi dan ungkap bobotnya dalam remunerasi.'],
  [/say.?on.?pay|pay.*vote|shareholder approval/, 'Mintakan persetujuan RUPS atas kebijakan remunerasi dan ungkap hasil pemungutan suaranya.'],
  [/pay.*(perform|align)|perform.*pay|incentive|bonus|long.?term/, 'Kaitkan insentif Direksi dengan target kinerja terukur dan ungkap formula serta realisasinya.'],
  [/pay|remunerat|compensat|salary/, 'Ungkap rincian komponen remunerasi tiap anggota Direksi dan Dewan Komisaris.'],
  // Corporate Governance — akuntansi & audit
  [/non.?audit|audit fee/, 'Batasi dan ungkap porsi jasa non-audit dari auditor eksternal.'],
  [/auditor|audit firm|rotation/, 'Ungkap masa penugasan auditor eksternal dan kebijakan rotasinya.'],
  [/restat|accounting|revenue recogn|financial reporting|internal control|going concern/, 'Perkuat pengendalian internal atas pelaporan keuangan dan ungkap hasil evaluasinya untuk menutup temuan akuntansi.'],
  // Corporate Behavior
  [/supplier.*(corrupt|brib|ethic)|third.?party.*(corrupt|brib)/, 'Wajibkan kebijakan antikorupsi bagi pemasok disertai due diligence dan ungkap cakupannya.'],
  [/training/, 'Wajibkan pelatihan etika/antikorupsi dan ungkap tingkat penyelesaiannya per kelompok pekerja.'],
  [/whistle|grievance|speak.?up|hotline/, 'Ungkap saluran whistleblowing yang independen, jumlah laporan, dan tindak lanjutnya.'],
  [/oversight|board.*ethic|ethic.*board/, 'Tempatkan pengawasan program etika dan kepatuhan di bawah komite Dewan dan ungkap mandatnya.'],
  [/audit.*ethic|ethic.*audit|periodic|risk assessment/, 'Jalankan audit/asesmen risiko etika dan antikorupsi berkala (maks. tiap 3 tahun) dan ungkap cakupannya.'],
  [/tax/, 'Ungkap kebijakan pajak, tarif pajak efektif, dan pembayaran pajak per negara.'],
  [/anti.?compet|antitrust|cartel/, 'Ungkap kebijakan dan pelatihan persaingan usaha sehat serta status kasus yang berjalan.'],
  [/fraud|brib|corrupt/, 'Perkuat program antikorupsi (mis. ISO 37001) dan ungkap penyelesaian kasus korupsi yang berjalan.'],
  [/ethic|code of conduct/, 'Perbarui pedoman perilaku dan ungkap cakupan penerapannya ke seluruh pekerja dan mitra.'],
  // Lingkungan & sosial
  [/scope 3|value chain emission/, 'Ungkap emisi Scope 3 per kategori material dan tetapkan targetnya.'],
  [/methane|flaring|flare/, 'Tetapkan target penurunan metana dan flaring rutin, lalu ungkap realisasinya.'],
  [/water/, 'Ungkap pengambilan air per lokasi water stress beserta target efisiensinya.'],
  [/spill/, 'Ungkap volume dan jumlah tumpahan per tahun beserta langkah pencegahannya.'],
  [/fatalit/, 'Lakukan investigasi akar masalah tiap fatalitas dan ungkap langkah korektif serta target nol fatalitas.'],
  [/ltir|ltif|lost.?time/, 'Turunkan LTIR pekerja dan kontraktor dengan target tahunan terukur.'],
  [/trir|recordable/, 'Tetapkan target TRIR tahunan untuk pekerja dan kontraktor dan ungkap realisasinya.'],
  [/contractor/, 'Ungkap data K3 kontraktor terpisah dari pekerja dan perkuat pengawasan CSMS.'],
  [/iso ?45001|ohsas/, 'Ungkap persentase lokasi operasi yang tersertifikasi ISO 45001.'],
  [/iso ?14001|\bems\b|management system/, 'Ungkap persentase lokasi yang tersertifikasi ISO 14001 dan cakupan EMS grup.'],
  [/human rights|fpic|indigenous/, 'Lakukan asesmen risiko HAM berkala dan ungkap hasil serta mekanisme pemulihannya.'],
  [/security (provider|force)/, 'Terapkan Voluntary Principles on Security & Human Rights pada kontrak jasa pengamanan.'],
  [/biodivers|ecosystem|protected area|reclamat/, 'Ungkap lokasi yang berdekatan dengan kawasan lindung dan rencana pengelolaan biodiversitasnya.'],
  [/supplier|supply chain|procure/, 'Terapkan penapisan dan audit ESG berkala bagi pemasok utama dan ungkap cakupannya.'],
  [/turnover|retention|attrition/, 'Ungkap tingkat turnover dan program retensi talenta kunci.'],
  [/union|collective|labou?r/, 'Ungkap cakupan perjanjian kerja bersama dan mekanisme hubungan industrial.'],
  [/renewable|clean|low.?carbon/, 'Tetapkan target porsi energi bersih/EBT dan ungkap kapasitas serta investasinya.'],
  [/hazardous|waste|b3/, 'Tetapkan target reduksi dan pemanfaatan limbah B3 serta ungkap realisasinya.'],
  [/sox|nox|voc|particulate|\bpm\b|air emission/, 'Tetapkan target penurunan emisi udara per parameter dan ungkap tren tahunannya.'],
  [/intensity|ghg|carbon|emission/, 'Turunkan intensitas emisi dan ungkap realisasi terhadap target tahunan.'],
  [/target/, 'Tetapkan target kuantitatif dengan tahun dasar dan tenggat, lalu ungkap progres tahunannya.'],
  [/certif/, 'Ungkap cakupan sertifikasi dalam persen lokasi atau aktivitas.'],
  [/audit/, 'Jalankan audit berkala di seluruh lokasi dan ungkap cakupan serta temuannya.']
];


// Tindak lanjut khusus per sub-indikator drill-down MSCI (nama asli laporan). Dicek sebelum katalog dan aturan umum.
export const SUB_ACTIONS = [
  [/carbon emissions target progress/, 'Program', 'Publikasikan baseline, target, dan realisasi penurunan emisi tahunan agar progres target dapat dinilai.'],
  [/carbon emissions target comprehensiveness/, 'Program', 'Tetapkan target absolut Scope 1+2 seluruh grup dengan tahun dasar dan tenggat; tambahkan target Scope 3.'],
  [/capture ghg/, 'Pengungkapan', 'Ungkap portofolio CCS/CCUS: kapasitas, volume CO2 tertangkap, serta jadwal FID dan operasi.'],
  [/energy consumption management/, 'Pengungkapan', 'Kuantifikasi penghematan energi dan reduksi emisi per program efisiensi.'],
  [/cleaner sources of energy/, 'Program', 'Tetapkan target porsi energi bersih pada operasi sendiri dan ungkap realisasinya.'],
  [/carbon emissions performance/, 'Implementasi', 'Turunkan intensitas GRK melalui reduksi flaring, metana, dan efisiensi energi.'],
  [/third-party engagement or standard.*biodiversity/, 'Kebijakan', 'Adopsi standar pihak ketiga (mis. IFC PS6/IPIECA) untuk dampak biodiversitas dan ungkap cakupannya.'],
  [/external stakeholder groups.*biodiversity/, 'Program', 'Jalin kemitraan atau verifikasi dengan lembaga konservasi internasional di lokasi sensitif.'],
  [/programs to protect ecosystems/, 'Program', 'Perluas program perlindungan ekosistem ke seluruh lokasi utama dan ungkap luasannya.'],
  [/biodiversity and land reclamation policy/, 'Kebijakan', 'Perluas kebijakan biodiversitas dan reklamasi ke seluruh operasi grup dan rantai pasok.'],
  [/biodiversity impact assessments/, 'Program', 'Lakukan dan ungkap asesmen dampak biodiversitas untuk setiap lokasi operasi.'],
  [/oil spills performance/, 'Implementasi', 'Pertahankan mitigasi tumpahan minyak dan ungkap jumlah serta volume tumpahan tahunan.'],
  [/toxic emissions & waste target progress/, 'Program', 'Ungkap realisasi tahunan terhadap target emisi udara dan limbah B3.'],
  [/toxic emissions & waste target comprehensiveness/, 'Program', 'Tetapkan target kuantitatif limbah B3 dan emisi udara (SOx, NOx, VOC, PM) dengan tahun dasar.'],
  [/toxic emissions of supply chain/, 'Program', 'Terapkan penapisan dan audit lingkungan berkala bagi pemasok utama.'],
  [/policies to address environmental impacts/, 'Kebijakan', 'Lengkapi kebijakan dampak lingkungan untuk seluruh operasi utama dan rantai pasok.'],
  [/environmental management system|certified environmental/, 'Pengungkapan', 'Ungkap persentase lokasi bersertifikat ISO 14001 dan cakupan EMS grup.'],
  [/environmental impact audits/, 'Program', 'Jalankan audit lingkungan berkala di seluruh lokasi dan ungkap cakupannya.'],
  [/voc emissions performance/, 'Implementasi', 'Lanjutkan program LDAR dan vapor recovery; ungkap tren emisi VOC.'],
  [/sox emissions performance/, 'Implementasi', 'Jalankan program reduksi SOx di kilang dan pembangkit dengan target tahunan.'],
  [/nox emissions performance/, 'Implementasi', 'Terapkan low-NOx burner dan optimasi pembakaran dengan target tahunan.'],
  [/hazardous waste performance/, 'Implementasi', 'Tetapkan target reduksi dan pemanfaatan limbah B3 serta jelaskan fluktuasinya.'],
  [/health and safety performance is a factor in ceo/, 'Kebijakan', 'Masukkan indikator K3 sebagai komponen KPI dan remunerasi Direksi, lalu ungkap bobotnya.'],
  [/evaluation of health & safety certification/, 'Pengungkapan', 'Ungkap persentase lokasi operasi yang tersertifikasi ISO 45001.'],
  [/target to improve health and safety/, 'Program', 'Tetapkan target kuantitatif TRIR/LTIF tahunan untuk pekerja dan kontraktor.'],
  [/total recordable injury rate/, 'Implementasi', 'Pertahankan tren penurunan TRIR dan tetapkan target tahunan terukur.'],
  [/lost time incident rate/, 'Implementasi', 'Jalankan program penurunan LTIR berbasis analisis insiden pekerja dan kontraktor.'],
  [/fatality intensity/, 'Implementasi', 'Investigasi akar masalah tiap fatalitas, terutama kontraktor, dan ungkap langkah korektifnya.'],
  [/community impact assessment/, 'Program', 'Terapkan prinsip FPIC dan asesmen dampak sosial sebelum memasuki wilayah proyek baru.'],
  [/effectiveness of its human rights/, 'Program', 'Tetapkan indikator dan asesmen risiko HAM berkala, lalu laporkan efektivitas kebijakan HAM.'],
  [/contract security providers/, 'Kebijakan', 'Terapkan Voluntary Principles on Security & Human Rights pada seluruh kontrak jasa pengamanan.'],
  [/^executives on board/, 'Implementasi', 'Kurangi rangkap eksekutif di Dewan atau ungkap mekanisme independensi pengawasan.'],
  [/risk management expertise/, 'Pengungkapan', 'Publikasikan matriks kompetensi Dewan, termasuk keahlian manajemen risiko.'],
  [/^corruption risk exposure/, 'Implementasi', 'Perkuat program antikorupsi (mis. ISO 37001) dan ungkap penyelesaian kasus.']
];
export function subAction(name) {
  const n = String(name || '').toLowerCase();
  const r = SUB_ACTIONS.find(([re]) => re.test(n));
  return r ? { aspect: r[1], action: r[2] } : null;
}

/** Cari entri katalog yang sesuai: nama sama persis, atau kemiripan token ≥ 60% dalam key issue yang sama. */
export function matchCatalog(name, keyIssue) {
  const n = norm(name);
  const ki = norm(keyIssue).replace(/ pillar$/, '');
  const exact = MSCI_SUB_CATALOG.find((c) => norm(c.name) === n);
  if (exact) return exact;
  const t = tokens(name);
  if (!t.length) return null;
  let best = null, bestScore = 0;
  for (const c of MSCI_SUB_CATALOG) {
    const ct = tokens(c.name);
    const hit = t.filter((w) => ct.some((x) => x === w || (w.length > 4 && x.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)))))).length;
    let score = hit / Math.max(t.length, ct.length);
    if (ki && norm(c.keyIssue) !== ki && !ki.includes(norm(c.keyIssue)) && !norm(c.keyIssue).includes(ki)) score *= 0.7;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return bestScore >= 0.6 ? best : null;
}

function ruleAction(name) {
  const n = norm(name);
  const r = RULES.find(([re]) => re.test(n));
  return r ? r[1] : null;
}

/** Tindak lanjut dirangkai dari catatan penilai bila tidak ada katalog/aturan yang cocok. */
function noteAction(sub) {
  const name = sub.name;
  const note = String(sub.note || '');
  const n = note.toLowerCase();
  if (/no evidence|not disclos|does not disclose|lack of disclosure|unclear|insufficient|limited disclosure/.test(n)) return `Ungkap bukti ${name} secara eksplisit di SR/website (kebijakan, cakupan, dan data kuantitatif).`;
  if (/no (formal )?(policy|target)|has not (set|adopted|established)|lacks? (a )?(policy|target)/.test(n)) return `Tetapkan dan publikasikan kebijakan/target formal untuk ${name}.`;
  if (/increas|rose|higher|worsen|deteriorat/.test(n)) return `Jelaskan penyebab memburuknya ${name} dan tetapkan target perbaikan tahunan.`;
  if (sub.deduction != null) return `Tutup temuan MSCI pada ${name} agar deduksi ${Math.abs(sub.deduction).toFixed(2)} poin hilang${note ? `: ${note}` : '.'}`;
  if (sub.score != null && sub.industryAvg != null) return `Naikkan ${name} dari ${(+sub.score).toFixed(1)} ke atas rata-rata industri ${(+sub.industryAvg).toFixed(1)}${note ? ` dengan menjawab catatan MSCI: ${note}` : '.'}`;
  if (sub.flag) return `Tindak lanjuti status "${sub.flag}" pada ${name}${note ? `: ${note}` : ' dengan bukti kebijakan dan data pendukung.'}`;
  return `Lengkapi kebijakan, program, dan data ${name} di SR berikutnya.`;
}

/** Apakah key issue secara keseluruhan masih perlu perbaikan (dipakai untuk sub-indikator katalog tanpa data). */
export function msciKiNeedsAction(k) {
  if (!k || k.score == null) return false;
  if (k.score >= 10) return false;
  if (k.industryAvg != null) return k.score < k.industryAvg;
  return k.score < 5;
}

/**
 * Putuskan tindak lanjut untuk satu sub-indikator.
 * sub: { name, keyIssue, score, industryAvg, deduction, flag, note, fromCatalog }
 * ki:  key issue induk (untuk sub katalog tanpa data)
 * Hasil: { need, action, why }. Bila need = false, action kosong.
 */
export function msciSubFollowUp(sub, ki) {
  let need, why;
  if (sub.deduction != null) {
    need = sub.deduction < 0;
    why = need ? `Deduksi ${sub.deduction.toFixed(2)} pt` : 'Tanpa deduksi';
  } else if (sub.flag) {
    need = true; why = `Status: ${sub.flag}`;
  } else if (sub.score != null) {
    if (sub.score >= 10) { need = false; why = 'Skor maksimal'; }
    else if (sub.industryAvg != null) { need = sub.score < sub.industryAvg; why = need ? `Di bawah peer (${(+sub.industryAvg).toFixed(1)})` : 'Setara/di atas peer'; }
    else { need = sub.score < 5; why = need ? 'Skor rendah' : 'Skor memadai'; }
  } else {
    // Sub-indikator katalog tanpa skor sendiri: ikuti posisi key issue, atau ada catatan MSCI yang menyinggungnya.
    need = !!sub.note || msciKiNeedsAction(ki);
    why = need ? (sub.note ? 'Disinggung catatan MSCI' : 'Key issue di bawah peer') : 'Key issue setara/di atas peer';
  }
  if (!need) return { need: false, action: '', why };
  const sa = subAction(sub.name);
  const cat = sa ? null : matchCatalog(sub.name, sub.keyIssue || (ki && ki.name) || '');
  const action = (sa && sa.action) || (cat && cat.action) || ruleAction(sub.name) || noteAction(sub);
  return { need: true, action, why, catalog: cat || null };
}

const GENERIC = new Set(['board', 'emissions', 'emission', 'company', 'target', 'targets', 'committee', 'management', 'industry', 'score', 'data', 'disclosure', 'rate', 'total', 'energy']);
/** Catatan MSCI yang benar-benar menyinggung sub-indikator: minimal 2 kata kunci khas (atau 1 bila namanya hanya 1 kata khas). */
export function noteForSub(name, notes) {
  const t = tokens(name).filter((w) => w.length > 2 && !GENERIC.has(w));
  if (!t.length) return '';
  const need = Math.min(2, t.length);
  return (notes || []).find((n) => {
    const nn = norm(n);
    return t.filter((w) => nn.includes(w.length > 5 ? w.slice(0, 5) : w)).length >= need;
  }) || '';
}
