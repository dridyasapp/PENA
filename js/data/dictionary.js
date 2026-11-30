// Kamus penjelasan, kata kunci pencarian SR, dan rekomendasi.
// Bisa ditambah kapan saja tanpa mengubah kode lain. Kunci memakai nama asli dari laporan.

export const SUS_MEI = {
  'Carbon - Products and Services': 'Risiko dari emisi gas rumah kaca saat produk energi yang dijual dipakai konsumen (Scope 3 hilir).',
  'Carbon - Own Operations': 'Risiko dari emisi Scope 1 dan 2 serta pemakaian energi di operasi sendiri.',
  'Emissions, Effluents and Waste': 'Risiko dari emisi non-GRK (NOx, SOx, VOC), limbah cair, tumpahan, dan limbah padat.',
  'Occupational Health and Safety': 'Risiko keselamatan dan kesehatan kerja karyawan serta kontraktor.',
  'Water Use - Own Operations': 'Risiko dari pemakaian air di operasi sendiri, terutama di wilayah water stress.',
  'Business Ethics': 'Risiko dari korupsi, suap, lobi, dan perilaku bisnis tidak etis.',
  'Community Relations': 'Risiko dari hubungan dengan masyarakat sekitar wilayah operasi, termasuk hak asasi manusia.',
  'Data Privacy and Cybersecurity': 'Risiko dari kebocoran data dan serangan siber, termasuk infrastruktur kritis.',
  'Stakeholder Governance': 'Risiko dari tata kelola ESG, pelaporan, dan standar rantai pasok terhadap pemangku kepentingan.',
  'Land Use and Biodiversity': 'Risiko dari dampak operasi terhadap lahan dan keanekaragaman hayati.',
  'Human Capital': 'Risiko dari pengelolaan tenaga kerja: retensi, pengembangan, keberagaman, dan hubungan industrial.',
  'Corporate Governance': 'Risiko dari struktur dewan, hak pemegang saham, remunerasi, dan audit.',
  'Product Governance': 'Risiko dari kualitas, keamanan produk, dan praktik pemasaran.',
  'Bribery and Corruption': 'Risiko dari praktik suap dan korupsi.',
  'Access to Basic Services': 'Risiko terkait akses masyarakat ke layanan dasar seperti energi.',
  'E&S Impact of Products and Services': 'Risiko dari dampak lingkungan dan sosial produk serta layanan.'
};

// terms: kata kunci untuk mencari kutipan di SR (Inggris dan Indonesia).
// rec: rekomendasi bila skor indikator di bawah 100.
export const SUS_IND = {
  'EMS Certification': { terms: ['ISO 14001', 'certified', 'bersertifikat'], rec: 'Ungkap cakupan sertifikasi ISO 14001 dalam persen aktivitas atau lokasi, bukan hanya jumlah sertifikat.' },
  'Environmental Management System': { terms: ['environmental management system', 'sistem manajemen lingkungan'], rec: 'Lengkapi EMS dengan audit eksternal, target terukur, dan pengawasan direksi.' },
  'Environmental Policy': { terms: ['environmental policy', 'kebijakan lingkungan'], rec: 'Perkuat kebijakan lingkungan dengan komitmen yang terukur dan cakupan seluruh operasi.' },
  'NOx Intensity': { terms: ['NOx', 'nitrogen oxide'], rec: 'Turunkan intensitas NOx ke bawah benchmark subindustri dan ungkap tren tahunannya.' },
  'SOx Intensity': { terms: ['SOx', 'sulphur', 'sulfur'], rec: 'Tetapkan target penurunan intensitas SOx dan jelaskan penyebab kenaikannya.' },
  'Offshore Well Management': { terms: ['well integrity', 'offshore'], rec: 'Ungkap program integritas sumur lepas pantai, inspeksi peralatan kritis, dan pengawasan direksi.' },
  'Hazardous Material Spills': { terms: ['oil spill', 'tumpahan'], rec: 'Pertahankan volume tumpahan rendah dan ungkap data per wilayah.' },
  'Effluent Management': { terms: ['effluent', 'air limbah'], rec: 'Ungkap kualitas efluen terhadap baku mutu dan program pengurangannya.' },
  'Emergency Response Programme': { terms: ['emergency response', 'tanggap darurat'], rec: 'Pertahankan dan uji program tanggap darurat secara berkala.' },
  'Non-GHG Air Emissions Programmes': { terms: ['air emission', 'emisi udara'], rec: 'Perluas program pengurangan emisi non-GRK.' },
  'Physical Climate Risk Management': { terms: ['physical risk', 'risiko fisik'], rec: 'Ungkap penilaian risiko fisik iklim per aset.' },
  'Carbon Intensity': { terms: ['emission intensity', 'intensitas emisi', 'tCO2e'], rec: 'Turunkan intensitas emisi Scope 1 dan 2 ke bawah benchmark subindustri.' },
  'Carbon Intensity Trend': { terms: ['emission intensity', 'intensitas emisi'], rec: 'Pertahankan tren penurunan intensitas karbon.' },
  'Renewable Energy Use': { terms: ['renewable energy', 'energi terbarukan'], rec: 'Naikkan porsi energi terbarukan dalam pemakaian energi primer dan ungkap angkanya.' },
  'Renewable Energy Programmes': { terms: ['renewable energy', 'energi terbarukan'], rec: 'Tetapkan target dan jadwal program energi terbarukan untuk operasi sendiri.' },
  'GHG Reduction Programme': { terms: ['emission reduction', 'penurunan emisi'], rec: 'Pertahankan program penurunan GRK dengan target yang diverifikasi.' },
  'GHG Risk Management': { terms: ['climate risk', 'risiko iklim'], rec: 'Pertahankan integrasi risiko iklim dalam manajemen risiko perusahaan.' },
  'Scope of GHG Reporting': { terms: ['Scope 1', 'Scope 2', 'Scope 3'], rec: 'Pertahankan cakupan pelaporan GRK.' },
  'Sustainable Products & Services': { terms: ['new and renewable', 'energi baru', 'biofuel', 'low carbon'], rec: 'Naikkan porsi pendapatan dari produk rendah karbon dan ungkap angkanya.' },
  'GHG Intensity - Scope 3 Category 11': { terms: ['Scope 3', 'Category 11', 'use of sold products'], rec: 'Turunkan intensitas emisi Scope 3 kategori 11 dan ungkap metodologinya.' },
  'GHG Intensity Trend - Scope 3 Category 11': { terms: ['Scope 3', 'Category 11', 'use of sold products'], rec: 'Ungkap data emisi Scope 3 kategori 11 minimal tiga tahun berturut-turut agar trennya bisa dinilai.' },
  'Contractor Fatalities': { terms: ['fatality', 'fatalitas', 'contractor'], rec: 'Prioritaskan keselamatan kontraktor: investigasi akar masalah, target fatalitas kontraktor terukur, dan pengawasan CSMS di lapangan.' },
  'Employee Fatality Rate': { terms: ['fatality rate', 'fatalitas'], rec: 'Pertahankan nol fatalitas pekerja.' },
  'Health and Safety Certifications': { terms: ['ISO 45001', 'OHSAS'], rec: 'Ungkap cakupan sertifikasi ISO 45001 untuk seluruh lokasi operasi, bukan hanya unit berisiko tinggi.' },
  'Health and Safety Management System': { terms: ['safety management system', 'SUPREME', 'sistem manajemen K3'], rec: 'Pertahankan sistem manajemen K3.' },
  'Lost-Time Incident Rate Trend': { terms: ['LTIR', 'LTIFR', 'lost time'], rec: 'Pertahankan tren penurunan LTIR.' },
  'Contractor Safety Programme': { terms: ['CSMS', 'contractor safety'], rec: 'Pertahankan program keselamatan kontraktor.' },
  'Water Intensity': { terms: ['water intensity', 'intensitas air', 'water withdrawal'], rec: 'Turunkan intensitas pengambilan air ke bawah benchmark subindustri.' },
  'Water Stewardship Commitment': { terms: ['water stewardship', 'water stress'], rec: 'Perkuat komitmen water stewardship dengan target per wilayah water stress.' },
  'Water Risk Management': { terms: ['water risk', 'risiko air'], rec: 'Pertahankan penilaian risiko air.' },
  'Water Intensity Trend': { terms: ['water intensity', 'intensitas air'], rec: 'Pertahankan tren penurunan intensitas air.' },
  'Scope of Water Reporting': { terms: ['water withdrawal', 'pengambilan air'], rec: 'Pertahankan cakupan pelaporan air.' },
  'Bribery & Corruption Policy': { terms: ['anti-bribery', 'anti-corruption', 'antikorupsi', 'ISO 37001'], rec: 'Perluas kebijakan antisuap: definisi konflik kepentingan, gratifikasi, dan cakupan mitra bisnis.' },
  'Bribery & Corruption Programmes': { terms: ['anti-corruption', 'ISO 37001'], rec: 'Pertahankan program antikorupsi.' },
  'Political Involvement Policy': { terms: ['political', 'politik'], rec: 'Larang kontribusi politik secara tegas dan ungkap kebijakannya.' },
  'Transparency on Lobbying and Political Expenses': { terms: ['lobbying', 'political contribution', 'kontribusi politik'], rec: 'Ungkap pengeluaran lobi dan kontribusi politik, termasuk bila nilainya nol.' },
  'Whistleblower Programmes': { terms: ['whistleblowing', 'WBS'], rec: 'Pertahankan sistem whistleblowing dan ungkap jumlah laporan serta tindak lanjutnya.' },
  'Business Ethics Programme': { terms: ['code of conduct', 'pedoman perilaku'], rec: 'Pertahankan program etika bisnis.' },
  'Transparency on Payments to Governments - Extractives': { terms: ['payments to government', 'EITI'], rec: 'Pertahankan transparansi pembayaran kepada pemerintah.' },
  'Community Development Programmes': { terms: ['community development', 'TJSL', 'pengembangan masyarakat'], rec: 'Ungkap pemantauan dampak program pengembangan masyarakat secara terukur.' },
  'Human Rights Programme': { terms: ['human rights', 'hak asasi manusia', 'due diligence'], rec: 'Lengkapi program HAM dengan uji tuntas berkala dan pelaporan hasilnya.' },
  'Community Involvement Programmes': { terms: ['community', 'masyarakat'], rec: 'Pertahankan program keterlibatan masyarakat.' },
  'Critical Infrastructure Cybersecurity Programme': { terms: ['cyber', 'siber', 'OT security'], rec: 'Ungkap program keamanan siber untuk infrastruktur kritis (OT) dan sertifikasinya.' },
  'Cybersecurity Programme': { terms: ['cyber', 'ISO 27001'], rec: 'Pertahankan program keamanan siber.' },
  'Scope of Social Supplier Standards': { terms: ['supplier', 'pemasok', 'vendor'], rec: 'Perluas standar sosial pemasok dan cakupan auditnya.' },
  'Supplier Environmental Policy': { terms: ['supplier', 'pemasok'], rec: 'Tetapkan kebijakan lingkungan untuk pemasok dan pantau kepatuhannya.' },
  'Verification of ESG Reporting': { terms: ['assurance', 'verification', 'asurans'], rec: 'Perluas cakupan asurans eksternal laporan ESG ke lebih banyak indikator.' },
  'ESG Governance': { terms: ['sustainability committee', 'komite'], rec: 'Pertahankan tata kelola ESG di tingkat dewan.' },
  'Tax Disclosure': { terms: ['tax', 'pajak'], rec: 'Pertahankan pengungkapan pajak.' },
  'Biodiversity Programmes': { terms: ['biodiversity', 'keanekaragaman hayati'], rec: 'Pertahankan program keanekaragaman hayati.' }
};

export const MSCI_KI = {
  'Carbon Emissions': 'Menilai intensitas emisi gas rumah kaca dan kekuatan strategi pengurangan emisi dibanding peer industri.',
  'Product Carbon Footprint': 'Menilai jejak karbon produk sepanjang siklus hidupnya.',
  'Biodiversity & Land Use': 'Menilai dampak operasi terhadap keanekaragaman hayati dan pengelolaan lahan.',
  'Biodiversity and Land Use': 'Menilai dampak operasi terhadap keanekaragaman hayati dan pengelolaan lahan.',
  'Toxic Emissions & Waste': 'Menilai emisi beracun, limbah berbahaya, dan praktik pengelolaannya.',
  'Toxic Emissions and Waste': 'Menilai emisi beracun, limbah berbahaya, dan praktik pengelolaannya.',
  'Water Stress': 'Menilai risiko kelangkaan air di lokasi operasi dan efisiensi pemakaian air.',
  'Health & Safety': 'Menilai pengelolaan keselamatan kerja karyawan dan kontraktor.',
  'Health and Safety': 'Menilai pengelolaan keselamatan kerja karyawan dan kontraktor.',
  'Human Capital Development': 'Menilai kemampuan menarik, mempertahankan, dan mengembangkan talenta.',
  'Labor Management': 'Menilai hubungan kerja, kondisi kerja, dan pengelolaan tenaga kerja.',
  'Community Relations': 'Menilai hubungan dengan masyarakat sekitar dan pengelolaan dampak sosial.',
  'Opportunities in Renewable Energy': 'Menilai peluang bisnis dari energi terbarukan.',
  'Opportunities in Clean Tech': 'Menilai peluang bisnis dari teknologi bersih.',
  'Corporate Governance': 'Menilai struktur dewan, kepemilikan, remunerasi, dan akuntansi.',
  'Corporate Behavior': 'Menilai etika bisnis, antikorupsi, dan transparansi pajak.',
  'Business Ethics': 'Menilai etika bisnis dan antikorupsi.',
  'Privacy & Data Security': 'Menilai perlindungan data dan keamanan siber.',
  'Supply Chain Labor Standards': 'Menilai standar ketenagakerjaan di rantai pasok.',
  'Raw Material Sourcing': 'Menilai pengadaan bahan baku yang bertanggung jawab.',
  'Governance Pillar': 'Skor tata kelola absolut 0–10 dari pengurangan (deduction) Key Metric Corporate Governance (dewan, remunerasi, kepemilikan, akuntansi) dan Corporate Behavior (etika bisnis, transparansi pajak). Bobot minimal 33%.',
  'Environmental Pillar': 'Rata-rata tertimbang key issue lingkungan.',
  'Social Pillar': 'Rata-rata tertimbang key issue sosial.'
};

export const MSCI_REC = {
  'Carbon Emissions': 'Ungkap rekam jejak pencapaian target GRK tahun demi tahun dan verifikasi pihak ketiga; MSCI mencatat belum ada bukti track record pencapaian target.',
  'Biodiversity & Land Use': 'Pertahankan dan publikasikan biodiversity impact assessment per wilayah operasi; pastikan kontroversi lingkungan yang sudah selesai terdokumentasi.',
  'Toxic Emissions & Waste': 'Ungkap intensitas emisi beracun dan limbah B3 beserta target penurunannya; skor masih di kisaran rata-rata industri.',
  'Community Relations': 'Pertahankan program pengembangan masyarakat dan kebijakan HAM; skor sudah di posisi teratas.',
  'Health & Safety': 'Turunkan fatalitas, terutama kontraktor, dan ungkap tren LTIFR/fatality rate per 100.000 pekerja dibanding rata-rata industri.',
  'Governance Pillar': 'Kurangi deduction Corporate Governance dan Corporate Behavior: komposisi dewan independen, pengawasan etika di tingkat dewan, dan cakupan pelatihan antikorupsi.',
  'Corporate Governance': 'Perkuat independensi dewan dari manajemen dan ungkap kebijakan pengelolaan intervensi pemerintah sebagai pemegang saham.',
  'Corporate Behavior': 'Ungkap cakupan pelatihan etika bisnis dan antikorupsi untuk karyawan dan pemasok, serta penyelesaian kontroversi korupsi yang sedang berjalan.'
};

/** Rekomendasi umum dari kalimat alasan di laporan, bila indikator tidak ada di kamus. */
export function genericRecommendation(name, reason) {
  const r = (reason || '').toLowerCase();
  if (/insufficient|not disclosed|unclear|no evidence|does not disclose/.test(r)) return `Lengkapi pengungkapan data untuk ${name} di Sustainability Report berikutnya.`;
  if (/well above|above its subindustry/.test(r)) return `Perbaiki kinerja ${name} sampai di bawah benchmark subindustri, lalu ungkap trennya.`;
  if (/has not obtained|has no /.test(r)) return `Penuhi persyaratan ${name} dan ungkap buktinya.`;
  if (/weak|adequate/.test(r)) return `Perkuat cakupan dan isi ${name} agar dinilai strong.`;
  return `Tinjau kriteria ${name} di laporan rating dan tutup kekurangannya.`;
}

export function termsFor(name) {
  if (SUS_IND[name]) return SUS_IND[name].terms;
  return name.split(/[\s\-&]+/).filter((w) => w.length > 4).slice(0, 3);
}
