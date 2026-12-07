// Parser laporan "Sustainalytics ESG Risk Rating Report" (format Comprehensive).
// Masukan: pages (string[][]) dengan properti pages.columns dari pdf-text.js.

const NUM = '(-?\\d+(?:\\.\\d+)?)';
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

export function isSustainalyticsReport(pages) {
  const head = (pages[0] || []).join('\n');
  const head2 = pages.slice(0, 2).map((l) => l.join('\n')).join('\n');
  return (/Sustainalytics ESG Risk Rating Report/i.test(head) && /ESG Risk Score|ESG Risk Rating/i.test(head))
    || (/Sustainalytics/i.test(head2) && /ESG Risk (?:Rating|Score)/i.test(head2) && /Material ESG Issue|Last Update|Full Update/i.test(head2));
}

// Terima "Nov 25, 2026", "November 25 2026", "25 Nov 2026", "25-Nov-2026", "2026-11-25", "25/11/2026".
const DATE_RE = '(?:[A-Za-z]{3,9}\\.? \\d{1,2},? \\d{4}|\\d{1,2}[ -][A-Za-z]{3,9}\\.?[ -]\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\/\\d{1,2}\\/\\d{4})';
function toIsoDate(text) {
  const t = String(text || '');
  let m = /([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/.exec(t);
  if (m && MONTHS[m[1].toLowerCase()]) return `${m[3]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  m = /(\d{1,2})[ -]([A-Za-z]{3})[a-z]*\.?[ -](\d{4})/.exec(t);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return m[0];
  m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

// Cari tanggal setelah label (mis. "Last Update"), juga bila label dan tanggal terpisah baris/kolom.
function dateAfter(lines, labelRe) {
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const k = l.search(labelRe);
    if (k < 0) continue;
    const rest = l.slice(k).replace(labelRe, '');
    const d = toIsoDate((new RegExp(DATE_RE).exec(rest) || [])[0]);
    if (d) return d;
    for (let j = i + 1; j <= i + 2 && j < lines.length; j++) {
      const d2 = toIsoDate((new RegExp(DATE_RE).exec(lines[j]) || [])[0]);
      if (d2) return d2;
    }
  }
  return null;
}

export function categoryOfScore(score) {
  if (score == null || isNaN(score)) return null;
  if (score < 10) return 'Negligible';
  if (score < 20) return 'Low';
  if (score < 30) return 'Medium';
  if (score < 40) return 'High';
  return 'Severe';
}

const clean = (s) => s.replace(/\s+/g, ' ').trim();
// Nama MEI disamakan antar format ("Carbon -Products" → "Carbon - Products").
const cleanName = (s) => clean(s).replace(/\s-(?=\S)/g, ' - ').replace(/(?<=\S)-\s/g, ' - ');
const norm = (s) => clean(s).toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim();

function parseIndicatorTable(lines, start) {
  const indicators = [];
  const riskEvents = [];
  let section = 'mgmt';
  let pending = '';
  let weightedSum = null;
  const rowRe = new RegExp(`^(.+?)\\s{2,}(\\d{1,3})\\s{2,}${NUM}%\\s{2,}${NUM}$`);
  const numsRe = new RegExp(`^(\\d{1,3})\\s{2,}${NUM}%\\s{2,}${NUM}$`);
  const evRe = new RegExp(`^(.+?)\\s{2,}(None|Low|Moderate|Significant|High|Severe)\\s{2,}${NUM}%\\s{2,}${NUM}$`);
  const evCatOnly = /^(.+?)\s{2,}(None|Low|Moderate|Significant|High|Severe)$/;
  const evNums = new RegExp(`^${NUM}%\\s{2,}${NUM}$`);
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (/^Weighted Sum/.test(line)) { weightedSum = parseFloat(line.split(/\s+/).pop()); break; }
    if (/^Risk Event Indicators/.test(line)) { section = 'event'; pending = ''; continue; }
    if (/©|Page \d+ of/.test(line)) continue;
    if (section === 'mgmt') {
      let m = rowRe.exec(line);
      if (m && !/^\d/.test(m[1])) {
        indicators.push({ name: clean((pending ? pending + ' ' : '') + m[1]), raw: +m[2], weight: +m[3], weighted: +m[4] });
        pending = '';
        continue;
      }
      m = numsRe.exec(line);
      if (m) {
        let name = pending;
        const next = (lines[i + 1] || '').trim();
        if (next && !rowRe.test(next) && !numsRe.test(next) && !/^(Risk Event|Weighted Sum)/.test(next)) { name += ' ' + next; i++; }
        indicators.push({ name: clean(name), raw: +m[1], weight: +m[2], weighted: +m[3] });
        pending = '';
        continue;
      }
      pending = pending ? pending + ' ' + line : line;
    } else {
      let m = evRe.exec(line);
      if (m) { riskEvents.push({ name: clean(m[1]), category: m[2], weight: +m[3], weighted: +m[4] }); continue; }
      m = evCatOnly.exec(line);
      if (m) {
        const ev = { name: clean(m[1]), category: m[2], weight: 0, weighted: 0 };
        const n1 = (lines[i + 1] || '').trim();
        const mm = evNums.exec(n1);
        if (mm) { ev.weight = +mm[1]; ev.weighted = +mm[2]; i++; }
        const n2 = (lines[i + 1] || '').trim();
        if (/^[A-Z][a-z]+$/.test(n2) && n2.length < 12) { ev.name += ' ' + n2; i++; }
        riskEvents.push(ev);
      }
    }
  }
  return { indicators, riskEvents, weightedSum };
}

/** Bagian lampiran: alasan skor, tahun data (FY) dan metrik tiap indikator. */
function parseIndicatorDetails(pages) {
  const cols = pages.columns || pages.map((l) => ({ left: l, right: [] }));
  const all = [];
  cols.forEach((c, i) => {
    for (const l of [...c.left, ...c.right]) all.push({ t: l.trim(), page: i + 1 });
  });
  const blocks = [];
  const codeRe = /^([ESG]\.\d+(?:\.\d+)*)\s*-\s*(.+)$/;
  let cur = null;
  for (let i = 0; i < all.length; i++) {
    const { t, page } = all[i];
    if (!t || /^(Sustainalytics ESG Risk Rating Report|PT .*\(Persero\)|Appendix|Management Details|© \d{4} Sustainalytics.*|Page \d+ of \d+)$/.test(t)) continue;
    const m = codeRe.exec(t);
    if (m) {
      cur = { code: m[1], name: clean(m[2]), page, desc: [], reason: [], metrics: [], fy: null, stage: 'desc' };
      blocks.push(cur);
      continue;
    }
    if (!cur) continue;
    if (cur.stage === 'hdr') {
      // Format "Last Full Update": angka skor muncul sebelum judul kolom "Raw Score Weight Weighted Score".
      cur.stage = 'reason';
      if (/^Raw Score\s+Weight/.test(t)) continue;
    }
    if (cur.stage === 'desc') {
      if (/^Raw Score\s+Weight/.test(t)) { cur.stage = 'nums'; continue; }
      const m0 = new RegExp(`^(\\d{1,3})\\s+${NUM}%\\s+${NUM}$`).exec(t);
      if (m0) { cur.raw = +m0[1]; cur.weight = +m0[2]; cur.weighted = +m0[3]; cur.stage = 'hdr'; continue; }
      if (cur.desc.length === 0 && !/^This indicator/.test(t) && cur.name.length < 60) { cur.name = clean(cur.name + ' ' + t); continue; }
      cur.desc.push(t);
    } else if (cur.stage === 'nums') {
      const m2 = new RegExp(`^(\\d{1,3})\\s+${NUM}%\\s+${NUM}`).exec(t);
      if (m2) { cur.raw = +m2[1]; cur.weight = +m2[2]; cur.weighted = +m2[3]; cur.stage = 'reason'; }
    } else if (cur.stage === 'reason') {
      if (/^(Further Quantitative Criteria Details|Citations|Criteria|Key Elements|Assessment)/.test(t) || /^FY: \d{4}/.test(t)) {
        cur.stage = 'after';
        const fy = /FY: (\d{4})/.exec(t);
        if (fy) cur.fy = +fy[1];
        const src = /Source: ([A-Za-z][A-Za-z ]+)/.exec(t);
        if (src) cur.source = src[1].trim();
        continue;
      }
      if (/^[A-Z]{1,3}\.[A-Z0-9.]+\s*-/.test(t) || /Beta Signal|Exposure Details?|^Intensity\b/.test(t) || cur.reason.length >= 4) { cur.stage = 'after'; continue; }
      cur.reason.push(t);
    } else if (cur.stage === 'after') {
      const fy = /^FY: (\d{4})/.exec(t);
      if (fy) { cur.fy = +fy[1]; const src = /Source: ([A-Za-z][A-Za-z ]+)/.exec(t); if (src) cur.source = src[1].trim(); cur.afterCount = 0; continue; }
      if (/^Metric\s+Metric Value/.test(t) && (cur.afterCount || 0) < 3) { cur.stage = 'metrics'; continue; }
      if (/^This indicator/.test(t)) { cur.stage = 'done'; continue; }
      cur.afterCount = (cur.afterCount || 0) + 1;
    } else if (cur.stage === 'metrics') {
      if (/^(Citations|Exposure Detail|Subindustry)/.test(t) || /^[A-Z]{1,3}\.[A-Z0-9.]+\s*-/.test(t) || cur.metrics.length >= 4) { cur.stage = 'done'; continue; }
      const mm = /^(.+?)\s{2,}(.+)$/.exec(t);
      if (mm) cur.metrics.push({ name: clean(mm[1]), value: clean(mm[2].replace(/\s{2,}.*$/, '')) });
      else if (cur.metrics.length && /^([\d,.]+ )?[a-z][\w ,.]*$/.test(t) && t.length < 30) cur.metrics[cur.metrics.length - 1].value += ' ' + t;
      else cur.stage = 'done';
    }
  }
  return blocks.map((b) => ({
    code: b.code, name: b.name, page: b.page, raw: b.raw, weight: b.weight,
    description: clean(b.desc.join(' ')), reason: clean(b.reason.join(' ')), fy: b.fy, source: b.source || null, metrics: b.metrics
  })).filter((b) => b.raw != null);
}

function matchDetail(details, ind) {
  const n = norm(ind.name);
  const cands = details.filter((d) => norm(d.name) === n || norm(d.name).startsWith(n) || n.startsWith(norm(d.name)));
  if (!cands.length) return null;
  const exact = cands.filter((d) => d.raw === ind.raw && Math.abs(d.weight - ind.weight) < 0.01 && !d.used);
  const pick = exact[0] || cands.find((d) => d.raw === ind.raw && !d.used) || cands[0];
  pick.used = true;
  return pick;
}

export function parseSustainalytics(pages) {
  const warnings = [];
  const text = pages.map((l) => l.join('\n')).join('\n');
  const p1 = (pages[0] || []).join('\n');
  const r = { type: 'sustainalytics', warnings };

  r.company = clean((pages[0] || [])[1] || '');
  const sub = /^(.+?)\s{2,}(\S.+?)\s{2,}(COMPREHENSIVE|CORE)/m.exec(p1);
  if (sub) { r.subindustry = clean(sub[1]); r.country = clean(sub[2]); r.reportType = sub[3]; }

  // Skor total: beberapa varian tata letak halaman 1 (label "ESG Risk Score"/"ESG Risk Rating", angka di baris
  // yang sama atau baris berikutnya, atau angka yang diikuti kategori "… Risk").
  const sc = /ESG Risk Score[\s\S]{0,80}?\n\s*(\d{1,2}\.\d)\b(?:\s+([+-]\d+\.\d))?/.exec(p1)
    || /ESG Risk Rating[^\n]*\n\s*(\d{1,2}\.\d)\b(?:\s+([+-]\d+\.\d))?/.exec(p1)
    || /ESG Risk (?:Score|Rating)\b[^\n\d]{0,40}?(\d{1,2}\.\d)\b(?:\s+([+-]\d+\.\d))?/.exec(p1)
    || /(?:^|\n)\s*(\d{1,2}\.\d)\s*(?:([+-]\d+\.\d)\s*)?(?:\n\s*)?(?:Negligible|Low|Medium|High|Severe) Risk\b/.exec(p1);
  if (sc) { r.score = +sc[1]; if (sc[2]) r.scoreMomentum = +sc[2]; } else warnings.push('ESG risk score tidak terbaca di halaman 1.');
  const cat = /(Negligible|Low|Medium|High|Severe) Risk/.exec(p1);
  r.category = cat ? cat[1] : categoryOfScore(r.score);
  const head = (pages[0] || []).concat(pages[1] || [], pages[2] || []);
  r.fullUpdate = dateAfter(head, /Full Update(?: Date)?:?\s*/i) || dateAfter(head, /(?:Last )?Full (?:Assessment|Review)(?: Date)?:?\s*/i);
  r.lastUpdate = dateAfter(head, /Last Update[ds]?(?: Date| On)?:?\s*/i) || dateAfter(head, /(?:Rating|Report|Publication) Date:?\s*/i) || dateAfter(head, /Updated(?: On)?:?\s*/i);
  // Dekomposisi risiko tingkat perusahaan (halaman ringkasan): exposure, risiko yang tidak dapat dikelola, dst.
  r.overall = {};
  const OV = [['exposure', /^Company Exposure\s+(\d+\.\d)/], ['mrf', /^Manageable Risk Factor\s+(\d+\.\d)\s*%/], ['managed', /^Managed Risk\s+(\d+\.\d)/], ['gap', /^Management Gap\s+(\d+\.\d)/], ['unmanageable', /^Unmanageable Risk\s+(\d+\.\d)/]];
  for (const pg of pages.slice(0, 5)) for (const l of pg) for (const [k, re] of OV) {
    const m = re.exec(l.trim());
    if (m && r.overall[k] == null) r.overall[k] = k === 'mrf' ? +m[1] / 100 : +m[1];
  }
  // Riwayat perubahan skor (format dengan "Last Full Update"): tanggal, skor sebelum/sesudah, pemicu.
  r.changeLog = [];
  for (const pg of pages.slice(0, 12)) for (const l of pg) {
    const m = /^(20\d{2})\/(\d{2})\/(\d{2})\s+(\d{1,2}\.\d)\s+(\d{1,2}\.\d)\s+(-?\d+\.\d)\s+(Full Update|Partial Update|Methodology Update|Risk Event Update|Event Update)$/.exec(l.trim());
    if (m) r.changeLog.push({ date: `${m[1]}-${m[2]}-${m[3]}`, before: +m[4], after: +m[5], change: +m[6], trigger: m[7] });
  }
  // Tanpa "Last Update": bila tidak ada perubahan tercatat sesudah full update, laporan ini = kondisi full update.
  if (!r.lastUpdate && r.fullUpdate && r.changeLog.length && !r.changeLog.some((c) => c.date > r.fullUpdate)) {
    r.lastUpdate = r.fullUpdate; r.dateFrom = 'full';
  }
  if (!r.lastUpdate) r.needsDate = true;
  // Laporan sebelum Global Access hanya memuat "Last Update" (tanpa "Full Update"): format lama.
  r.legacyFormat = !r.fullUpdate && !/Full Update/i.test(head.join('\n'));

  const rank = (label) => {
    const m = new RegExp(label + '\\s+(\\d+)\\/(\\d+)\\s+(\\d+)(?:st|nd|rd|th)').exec(p1);
    return m ? { rank: +m[1], total: +m[2], percentile: +m[3] } : null;
  };
  r.rank = { universe: rank('Global Universe') };
  const ind = /INDUSTRY[\s\S]{0,200}?\n(.+?)\s{2,}(\d+)\/(\d+)\s+(\d+)(?:st|nd|rd|th)/.exec(p1);
  const rankLines = [...p1.matchAll(/(\d+)\/(\d+)\s+(\d+)(?:st|nd|rd|th)/g)].map((m) => ({ rank: +m[1], total: +m[2], percentile: +m[3] }));
  if (rankLines.length >= 3) { r.rank.industry = rankLines[1]; r.rank.subindustry = rankLines[2]; }
  else if (ind) r.rank.industry = { rank: +ind[2], total: +ind[3], percentile: +ind[4] };

  // Exposure dan management keseluruhan (halaman 2)
  const p2 = (pages[1] || []).join('\n');
  const ex = /and\s+(\d{1,3}\.\d)\s+([+-]\d+\.\d)/.exec(p2) || /\n\s*(\d{1,3}\.\d)\s+([+-]\d+\.\d)/.exec(p2);
  if (ex) r.exposure = { score: +ex[1], momentum: +ex[2] };
  const mg = [...p2.matchAll(/\n\s*(\d{1,3}\.\d)\s+([+-]\d+\.\d)\s*\n\s*(Strong|Average|Weak)/g)].pop();
  if (mg) r.management = { score: +mg[1], momentum: +mg[2], category: mg[3] };

  // Tabel MEI (halaman "Material ESG Issues")
  r.meis = [];
  const meiPage = pages.findIndex((l) => l.some((x) => /^(?:Material ESG )?Issue Name\s/.test(x.trim())));
  if (meiPage >= 0) {
    const rowRe = new RegExp(`^(.+?)\\s{2,}${NUM} (Low|Medium|High)\\s{2,}${NUM} (Strong|Average|Weak)\\s{2,}${NUM}\\s+(Negligible|Low|Medium|High|Severe)\\s{2,}${NUM}%`);
    for (const line of pages[meiPage]) {
      const m = rowRe.exec(line.trim());
      if (!m) continue;
      const row = { name: cleanName(m[1]), exposure: +m[2], exposureCat: m[3], management: +m[4], managementCat: m[5], unmanaged: +m[6], unmanagedCat: m[7], contribution: +m[8] };
      if (/^Overall$/i.test(row.name)) {
        r.exposure = Object.assign({ score: row.exposure }, r.exposure || {}, { category: row.exposureCat });
        r.management = Object.assign({ score: row.management }, r.management || {}, { category: row.managementCat });
        if (r.score == null) r.score = row.unmanaged;
      } else r.meis.push(row);
    }
  }
  if (!r.meis.length) warnings.push('Tabel Material ESG Issues tidak terbaca.');

  // Momentum: skor tahun ini dan tahun lalu
  const momPage = pages.find((l) => l.some((x) => /Momentum Details/.test(x)));
  if (momPage) {
    const yrs = momPage.map((l) => new RegExp(`^(\\d{4})\\s+${NUM}(?:\\s+\\(([+-]?\\d+\\.\\d)\\))?\\s+\\d{4}\\s+${NUM}(?:\\s+\\([+-]?\\d+\\.\\d\\))?\\s+\\d{4}\\s+${NUM}`).exec(l.trim())).filter(Boolean);
    r.history = yrs.map((m) => ({ year: +m[1], score: +m[2], exposure: +m[4], management: +m[5] }));
  }
  // Tahun edisi = tahun full update (penilaian tahunan). Label tahun di bagian Momentum mengikuti
  // tanggal last update, jadi bisa satu tahun lebih maju; riwayat momentum digeser ke tahun full update.
  r.momentumYear = (r.history && r.history.length) ? Math.max(...r.history.map((h) => h.year)) : null;
  r.editionYear = r.fullUpdate ? +r.fullUpdate.slice(0, 4) : (r.momentumYear || (r.lastUpdate ? +r.lastUpdate.slice(0, 4) : null));
  if (r.history && r.momentumYear != null) {
    const shift = r.editionYear - r.momentumYear;
    r.history = r.history.map((h) => Object.assign({}, h, { year: h.year + shift, momentumLabel: h.year }));
  }

  // Tahun data (FY) yang paling sering dipakai di laporan
  const fyCount = {};
  for (const m of text.matchAll(/FY:? ?(\d{4})/g)) fyCount[m[1]] = (fyCount[m[1]] || 0) + 1;
  const fy = Object.entries(fyCount).sort((a, b) => b[1] - a[1])[0];
  r.dataFY = fy ? +fy[0] : null;

  // Halaman per MEI: dekomposisi risiko dan indikator
  const details = parseIndicatorDetails(pages);
  let curName = null;
  r.peers = [];
  const selfRe = new RegExp((r.company || 'Pertamina').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 30), 'i');
  pages.forEach((lines, pi) => {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      // Tabel "Peers Comparison" (5 perusahaan sejenis): di halaman ringkasan untuk keseluruhan, di halaman MEI untuk isu itu.
      const pm = /^([1-9])\.\s+(.+?)\s{2,}(\d+\.\d)\s+\w+\s{2,}(\d+\.\d)\s+\w+\s{2,}(\d+\.\d)\s+\w+/.exec(l);
      if (pm) {
        const row = { rank: +pm[1], name: clean(pm[2]), exposure: +pm[3], management: +pm[4], risk: +pm[5], self: selfRe.test(pm[2]) };
        const target = curName ? r.meis.find((x) => norm(x.name) === norm(curName)) : null;
        const list = target ? (target.peers || (target.peers = [])) : r.peers;
        if (!list.some((x) => x.name === row.name)) list.push(row);
        continue;
      }
      const im = /^Issue\s{2,}(.+)$/.exec(l);
      if (im && !/^Issue (Beta|Unmanaged)/.test(l)) {
        curName = cleanName(im[1]);
        const cm = /^Contribution\s*(\d+\.\d)\s*%\s+(.*)$/.exec((lines[i + 1] || '').trim());
        const mei = r.meis.find((x) => norm(x.name) === norm(curName));
        if (mei && cm) mei.definition = clean(cm[2] + ' ' + (lines[i + 2] || '').replace(/^.*?\s{2,}/, ''));
        continue;
      }
      const mei = curName && r.meis.find((x) => norm(x.name) === norm(curName));
      if (!mei) continue;
      let m;
      if ((m = /^Company Exposure\s*(\d+\.\d)/.exec(l))) mei.exposureDetail = +m[1];
      else if ((m = /^Subindustry Issue Exposure\s+(\d+\.\d)/.exec(l))) { if (mei.subExposure == null) mei.subExposure = +m[1]; }
      else if ((m = /^Manageable Risk Factor\s*(\d+\.\d)\s*%/.exec(l))) mei.mrf = +m[1] / 100;
      else if ((m = /^Managed Risk\s+(\d+\.\d)/.exec(l))) mei.managedRisk = +m[1];
      else if ((m = /^Management Gap\s+(\d+\.\d)/.exec(l))) mei.gap = +m[1];
      else if ((m = /^Unmanageable Risk\s+(\d+\.\d)/.exec(l))) mei.unmanageable = +m[1];
      else if ((m = /^Issue Beta\s+(?:x\s+)?(\d+\.\d+)(?:\s|$)/.exec(l))) { if (mei.beta == null) mei.beta = +m[1]; }
      else if (/^Management Indicators\s+Raw Score/.test(l)) {
        const t = parseIndicatorTable(lines, i);
        mei.indicators = t.indicators;
        mei.riskEvents = t.riskEvents;
        mei.weightedSum = t.weightedSum;
        mei.page = pi + 1;
      }
    }
  });

  for (const mei of r.meis) {
    if (mei.mrf == null && mei.exposure > 0 && mei.management > 0) {
      mei.mrf = Math.min(1, (1 - mei.unmanaged / mei.exposure) / (mei.management / 100));
      mei.mrfDerived = true;
    }
    mei.indicators = mei.indicators || [];
    for (const it of mei.indicators) {
      const d = matchDetail(details, it);
      if (d) Object.assign(it, { code: d.code, reason: d.reason, description: d.description, fy: d.fy, source: d.source, metrics: d.metrics, detailPage: d.page });
    }
    const sumW = mei.indicators.reduce((a, b) => a + b.weight, 0);
    const sumWS = mei.indicators.reduce((a, b) => a + b.weighted, 0) + (mei.riskEvents || []).reduce((a, b) => a + b.weighted, 0);
    if (mei.indicators.length && Math.abs(sumW - 100) > 0.6) warnings.push(`${mei.name}: total bobot indikator ${sumW.toFixed(1)}%, bukan 100%. Cek tabel indikatornya.`);
    if (mei.weightedSum != null && Math.abs(sumWS - mei.weightedSum) > 0.6) warnings.push(`${mei.name}: jumlah skor tertimbang ${sumWS.toFixed(1)} tidak sama dengan weighted sum ${mei.weightedSum}.`);
  }
  const total = r.meis.reduce((a, b) => a + b.unmanaged, 0);
  if (r.meis.length && r.score != null && Math.abs(total - r.score) > 0.35) warnings.push(`Jumlah unmanaged risk semua MEI (${total.toFixed(1)}) berbeda dari risk score (${r.score}).`);
  // Data kuantitatif exposure (mis. Water Withdrawal - Intensity), dipakai untuk mencocokkan dengan SR.
  r.exposureMetrics = [];
  {
    let inExp = false, fy = null, src = null, mei = null;
    const meiNames = new Set((r.meis || []).map((m) => m.name));
    for (const pg of pages) {
      for (let k = 0; k < pg.length; k++) {
        const t = pg[k].trim();
        if (t === 'Exposure Details') { inExp = true; continue; }
        if (t === 'Management Details' || /^Management Indicators?$/.test(t)) { inExp = false; continue; }
        if (!inExp) continue;
        if (meiNames.has(t)) { mei = t; continue; }
        const f = /^FY: (\d{4})(?:\s+Source: ([A-Za-z ]+))?/.exec(t);
        if (f) { fy = +f[1]; src = f[2] ? f[2].trim() : null; continue; }
        if (/^Metric\s{2,}Metric Value/.test(t) && pg[k + 1]) {
          const parts = pg[k + 1].trim().split(/\s{2,}/);
          if (parts.length >= 2 && !r.exposureMetrics.some((x) => x.metric === parts[0])) r.exposureMetrics.push({ metric: parts[0], value: parts.slice(1).join(' '), fy, source: src, mei });
        }
      }
    }
  }
  // Format "Last Full Update" tidak punya blok metrik di Exposure Details; ambil dari metrik indikator (mis. intensitas).
  for (const m of r.meis) for (const it of m.indicators || []) for (const x of it.metrics || []) {
    if (!/Intensity/i.test(x.name) || r.exposureMetrics.some((e) => e.metric === x.name)) continue;
    r.exposureMetrics.push({ metric: x.name, value: x.value, fy: it.fy || null, source: it.source || null, mei: m.name, fromIndicator: true });
  }
  return r;
}
