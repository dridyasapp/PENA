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
  'Hazardous Material Spills': { terms: ['oil spill', 'tumpahan'], rec: 'Tekan jumlah dan volume tumpahan melalui program integritas aset, lalu ungkap data per wilayah.' },
  'Effluent Management': { terms: ['effluent', 'air limbah'], rec: 'Ungkap kualitas efluen terhadap baku mutu dan program pengurangannya.' },
  'Emergency Response Programme': { terms: ['emergency response', 'tanggap darurat'], rec: 'Uji program tanggap darurat secara berkala dan ungkap jumlah latihan serta hasil evaluasinya.' },
  'Non-GHG Air Emissions Programmes': { terms: ['air emission', 'emisi udara'], rec: 'Perluas program pengurangan emisi non-GRK.' },
  'Physical Climate Risk Management': { terms: ['physical risk', 'risiko fisik'], rec: 'Ungkap penilaian risiko fisik iklim per aset.' },
  'Carbon Intensity': { terms: ['emission intensity', 'intensitas emisi', 'tCO2e'], rec: 'Turunkan intensitas emisi Scope 1 dan 2 ke bawah benchmark subindustri.' },
  'Carbon Intensity Trend': { terms: ['emission intensity', 'intensitas emisi'], rec: 'Turunkan intensitas karbon tiap tahun dengan target terukur, dan jelaskan penyebab bila tren naik.' },
  'Renewable Energy Use': { terms: ['renewable energy', 'energi terbarukan'], rec: 'Naikkan porsi energi terbarukan dalam pemakaian energi primer dan ungkap angkanya.' },
  'Renewable Energy Programmes': { terms: ['renewable energy', 'energi terbarukan'], rec: 'Tetapkan target dan jadwal program energi terbarukan untuk operasi sendiri.' },
  'GHG Reduction Programme': { terms: ['emission reduction', 'penurunan emisi'], rec: 'Jalankan program penurunan GRK dengan target yang diverifikasi pihak ketiga dan ungkap realisasinya.' },
  'GHG Risk Management': { terms: ['climate risk', 'risiko iklim'], rec: 'Integrasikan risiko iklim ke manajemen risiko korporat sesuai IFRS S2 dan ungkap prosesnya.' },
  'Scope of GHG Reporting': { terms: ['Scope 1', 'Scope 2', 'Scope 3'], rec: 'Ungkap Scope 1, 2, dan 3 secara lengkap untuk seluruh grup, dengan verifikasi pihak ketiga.' },
  'Sustainable Products & Services': { terms: ['new and renewable', 'energi baru', 'biofuel', 'low carbon'], rec: 'Naikkan porsi pendapatan dari produk rendah karbon dan ungkap angkanya.' },
  'GHG Intensity - Scope 3 Category 11': { terms: ['Scope 3', 'Category 11', 'use of sold products'], rec: 'Turunkan intensitas emisi Scope 3 kategori 11 dan ungkap metodologinya.' },
  'GHG Intensity Trend - Scope 3 Category 11': { terms: ['Scope 3', 'Category 11', 'use of sold products'], rec: 'Ungkap data emisi Scope 3 kategori 11 minimal tiga tahun berturut-turut agar trennya bisa dinilai.' },
  'Contractor Fatalities': { terms: ['fatality', 'fatalitas', 'contractor'], rec: 'Prioritaskan keselamatan kontraktor: investigasi akar masalah, target fatalitas kontraktor terukur, dan pengawasan CSMS di lapangan.' },
  'Employee Fatality Rate': { terms: ['fatality rate', 'fatalitas'], rec: 'Investigasi akar masalah setiap fatalitas pekerja dan ungkap tindakan korektifnya; targetkan nol fatalitas.' },
  'Health and Safety Certifications': { terms: ['ISO 45001', 'OHSAS'], rec: 'Ungkap cakupan sertifikasi ISO 45001 untuk seluruh lokasi operasi, bukan hanya unit berisiko tinggi.' },
  'Health and Safety Management System': { terms: ['safety management system', 'SUPREME', 'sistem manajemen K3'], rec: 'Pastikan sistem manajemen K3 mencakup seluruh operasi, diaudit eksternal, dan punya target kinerja.' },
  'Lost-Time Incident Rate Trend': { terms: ['LTIR', 'LTIFR', 'lost time'], rec: 'Turunkan LTIR pekerja dan kontraktor dengan target tahunan, lalu ungkap tren 3 tahun dan penyebab kenaikannya.' },
  'Contractor Safety Programme': { terms: ['CSMS', 'contractor safety'], rec: 'Perkuat CSMS: seleksi, pengawasan lapangan, dan evaluasi kinerja K3 kontraktor, dengan data yang diungkap.' },
  'Water Intensity': { terms: ['water intensity', 'intensitas air', 'water withdrawal'], rec: 'Turunkan intensitas pengambilan air ke bawah benchmark subindustri.' },
  'Water Stewardship Commitment': { terms: ['water stewardship', 'water stress'], rec: 'Perkuat komitmen water stewardship dengan target per wilayah water stress.' },
  'Water Risk Management': { terms: ['water risk', 'risiko air'], rec: 'Petakan lokasi di wilayah water stress dan tetapkan target pengurangan pengambilan air.' },
  'Water Intensity Trend': { terms: ['water intensity', 'intensitas air'], rec: 'Turunkan intensitas air dengan target tahunan dan jelaskan penyebab bila tren naik.' },
  'Scope of Water Reporting': { terms: ['water withdrawal', 'pengambilan air'], rec: 'Ungkap pengambilan, pembuangan, dan konsumsi air per sumber dan per wilayah water stress.' },
  'Bribery & Corruption Policy': { terms: ['anti-bribery', 'anti-corruption', 'antikorupsi', 'ISO 37001'], rec: 'Perluas kebijakan antisuap: definisi konflik kepentingan, gratifikasi, dan cakupan mitra bisnis.' },
  'Bribery & Corruption Programmes': { terms: ['anti-corruption', 'ISO 37001'], rec: 'Perkuat program antikorupsi (mis. ISO 37001): penilaian risiko, pelatihan, dan audit kepatuhan berkala.' },
  'Political Involvement Policy': { terms: ['political', 'politik'], rec: 'Larang kontribusi politik secara tegas dan ungkap kebijakannya.' },
  'Transparency on Lobbying and Political Expenses': { terms: ['lobbying', 'political contribution', 'kontribusi politik'], rec: 'Ungkap pengeluaran lobi dan kontribusi politik, termasuk bila nilainya nol.' },
  'Whistleblower Programmes': { terms: ['whistleblowing', 'WBS'], rec: 'Jaga sistem whistleblowing yang independen dan ungkap jumlah laporan serta tindak lanjutnya.' },
  'Business Ethics Programme': { terms: ['code of conduct', 'pedoman perilaku'], rec: 'Perkuat program etika bisnis: pelatihan berkala, sertifikasi kepatuhan karyawan, dan pengawasan Dewan.' },
  'Transparency on Payments to Governments - Extractives': { terms: ['payments to government', 'EITI'], rec: 'Ungkap pembayaran kepada pemerintah per negara dan per jenis pembayaran.' },
  'Community Development Programmes': { terms: ['community development', 'TJSL', 'pengembangan masyarakat'], rec: 'Ungkap pemantauan dampak program pengembangan masyarakat secara terukur.' },
  'Human Rights Programme': { terms: ['human rights', 'hak asasi manusia', 'due diligence'], rec: 'Lengkapi program HAM dengan uji tuntas berkala dan pelaporan hasilnya.' },
  'Community Involvement Programmes': { terms: ['community', 'masyarakat'], rec: 'Ungkap program keterlibatan masyarakat beserta mekanisme pengaduan dan indikator dampaknya.' },
  'Critical Infrastructure Cybersecurity Programme': { terms: ['cyber', 'siber', 'OT security'], rec: 'Ungkap program keamanan siber untuk infrastruktur kritis (OT) dan sertifikasinya.' },
  'Cybersecurity Programme': { terms: ['cyber', 'ISO 27001'], rec: 'Perkuat program keamanan siber (mis. ISO 27001) dan ungkap cakupan serta hasil auditnya.' },
  'Scope of Social Supplier Standards': { terms: ['supplier', 'pemasok', 'vendor'], rec: 'Perluas standar sosial pemasok dan cakupan auditnya.' },
  'Supplier Environmental Policy': { terms: ['supplier', 'pemasok'], rec: 'Tetapkan kebijakan lingkungan untuk pemasok dan pantau kepatuhannya.' },
  'Verification of ESG Reporting': { terms: ['assurance', 'verification', 'asurans'], rec: 'Perluas cakupan asurans eksternal laporan ESG ke lebih banyak indikator.' },
  'ESG Governance': { terms: ['sustainability committee', 'komite'], rec: 'Tetapkan pengawasan ESG di tingkat Dewan dan ungkap frekuensi serta hasil pembahasannya.' },
  'Tax Disclosure': { terms: ['tax', 'pajak'], rec: 'Ungkap strategi pajak, tata kelola pajak, dan pembayaran pajak per negara.' },
  'Biodiversity Programmes': { terms: ['biodiversity', 'keanekaragaman hayati'], rec: 'Perluas program keanekaragaman hayati ke lokasi sensitif dan ungkap luasan serta hasilnya.' }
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

// Katalog sub-indikator MSCI dan tindak lanjut spesifiknya.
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
