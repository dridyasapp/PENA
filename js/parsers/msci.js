// Parser laporan "ESG Ratings Report" MSCI (ekspor MSCI ESG Manager / ONE).
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const LETTER = '(AAA|AA|A|BBB|BB|B|CCC)';
const clean = (s) => s.replace(/\s+/g, ' ').trim();

// Sisa huruf ganda dari teks tebal MSCI yang lolos dari deduplikasi glyph.
const GLYPH_FIX = [
  [/W\w*ted[ -]Average/g, 'Weighted Average'], [/Ind\w*stry\b|Ind\w*strry+\b|Industtrr?yy/g, 'Industry'], [/MMaaximum|M\w?aaximum/g, 'Maximum'],
  [/summarryy/g, 'summary'], [/\bbbelow\b/g, 'below'], [/scoreess/g, 'scores'], [/chhaannggede dbased/g, 'changed based'],
  [/chhaannggeedd/g, 'changed'], [/Ad+e+d+\b/g, 'Added'], [/Rem+o+v+e+d+\b/g, 'Removed']
];
const fixGlyphs = (l) => (/([A-Za-z])\1/.test(l) ? GLYPH_FIX.reduce((t, [re, v]) => t.replace(re, v), l) : l);

export function toIso(text) {
  const m = /([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/.exec(text || '');
  if (!m || !MONTHS[m[1].toLowerCase()]) return null;
  return `${m[3]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

export function isMsciMethodology(pages) {
  const p1 = (pages[0] || []).join(' ');
  return /MSCI/i.test(p1) && (/METHODOLOGY DOCUMENT/i.test(p1) || /ESG Ratings\s+Methodology/i.test(p1)) && !/RATING ACTION DATE/i.test(p1);
}

export function isMsciReport(pages) {
  if (isMsciMethodology(pages)) return false;
  const head = pages.slice(0, 3).map((l) => l.join(' ')).join(' ');
  return /MSCI/i.test(head) && /(RATING ACTION DATE|ESG Rating drill down|ESG Rating scorecard|Industry[- ]Adjusted Score)/i.test(head);
}

function drillValues(rest) {
  const tokens = rest.trim().split(/\s{2,}|\s(?=[-.\d])/).map((t) => t.trim()).filter(Boolean);
  const vals = [];
  for (let i = 0; i < tokens.length && vals.length < 3; i++) {
    const t = tokens[i];
    if (/^-?\d+(\.\d+)?$/.test(t)) {
      const w = tokens[i + 1] && /^\d+(\.\d+)?%$/.test(tokens[i + 1]) ? parseFloat(tokens[++i]) : null;
      vals.push({ score: +t, weight: w });
    } else if (/^(AAA|AA|A|BBB|BB|B|CCC)$/.test(t)) vals.push({ letter: t });
    else if (t === '-' && vals.length < 3) vals.push(null);
  }
  return vals;
}

const LEVEL_ROW = /^(Exposure Score|Business Segment Exposure Score|Geographic Exposure Score|Management Score|Practices Score|Performance Score|Controversies|Controversy Deduction|Description|ESG Rating Letter Grade|Industry|Ind\w*\s+M\w+imum|W\w*ted)/;
const PAGE_NOISE = /^(Page \d+ of|PT .*\([A-Z]+\)$|RATING ACTION DATE|LAST REPORT UPDATE|As of prior rating|[A-Z][a-z]{2} \d{1,2}, \d{4}\s{2,})/;
const GOV_THEMES = { BOARD: 'Board', PAY: 'Pay', 'OWNERSHIP & CONTROL': 'Ownership & Control', ACCOUNTING: 'Accounting', 'BUSINESS ETHICS': 'Business Ethics', 'TAX TRANSPARENCY': 'Tax Transparency' };
const themeKi = (t) => (/Business Ethics|Tax/.test(t) ? 'Corporate Behavior' : 'Corporate Governance');
const num = (t) => (t == null || t === '-' ? null : parseFloat(t));

// Baris sub-indikator pada tabel drill-down: tiga snapshot (prior, rating action, update terakhir).
function drillSubs(lines) {
  const out = [];
  const start = lines.findIndex((l) => /As of prior rating action date/i.test(l));
  if (start < 0) return out;
  let ki = null, level = null, last = null;
  for (let i = start; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || PAGE_NOISE.test(l)) { last = null; continue; }
    if (/^Governance Pillar Deductions/.test(l)) { last = null; continue; }
    let g = /^(Corporate Governance|Corporate Behavior) (Deductions|Score)\s{2,}/.exec(l);
    if (g) { ki = g[1]; level = g[2] === 'Deductions' ? 'themeDeduction' : 'theme'; last = null; continue; }
    if (/^Tax Transparency\s{2,}/.test(l)) {
      const t = l.split(/\s{2,}/);
      out.push({ keyIssue: 'Corporate Behavior', level: level === 'themeDeduction' ? 'themeDeduction' : 'theme', name: 'Tax Transparency', scores: [num(t[1]), num(t[2]), num(t[3])] });
      break;
    }
    let m = /^(.+?) Key Issue Score\s{2,}/.exec(l);
    if (m) { ki = clean(m[1]); level = ki === 'Corporate Governance' ? 'theme' : null; last = null; continue; }
    if (/Pillar Score\*?\s{2,}/.test(l)) { last = null; continue; }
    if (/^Practices Score/.test(l)) level = 'practice';
    else if (/^Performance Score/.test(l)) level = 'performance';
    if (LEVEL_ROW.test(l)) { last = null; continue; }
    const t = l.split(/\s{2,}/);
    if (t.length >= 4 && /^-?\d/.test(t[1]) && ki) {
      const vals = [];
      for (let k = 1; k < t.length; k++) {
        if (/%$/.test(t[k])) { if (vals.length) vals[vals.length - 1].w = parseFloat(t[k]); continue; }
        if (vals.length === 3) break;
        vals.push({ s: num(t[k]) });
      }
      last = { keyIssue: ki, level: level || 'practice', name: clean(t[0]), scores: vals.map((v) => v.s), weight: (vals[2] || vals[1] || vals[0] || {}).w ?? null };
      out.push(last);
    } else if (last && t.length === 1 && l.length < 60) {
      last.name = clean(`${last.name} ${l}`);
    } else last = null;
  }
  for (const s of out) {
    const [a, b, c] = s.scores;
    s.prior = a; s.atAction = b; s.score = c ?? b ?? a;
    s.delta = c != null && b != null ? +(c - b).toFixed(2) : null;
    s.industryAvg = null; s.deduction = null; s.note = '';
  }
  return out;
}

// Deduksi tata kelola per tema (Board, Pay, Ownership & Control, Accounting, Business Ethics, Tax).
function govDeductions(lines) {
  const out = [];
  let theme = null, inScoring = false;
  for (const raw of lines) {
    const l = raw.trim();
    if (GOV_THEMES[l]) { theme = GOV_THEMES[l]; inScoring = false; continue; }
    if (/^KEY METRICS SCORING/.test(l)) { inScoring = !!theme; continue; }
    if (!inScoring) continue;
    if (/^Page \d+ of/.test(l)) { inScoring = false; continue; }
    const m = /^([A-Z][A-Za-z0-9&,'’\/()% \-]{3,70}?)\s{2,}(-?\d+\.\d{2})(?:\s{2,}.*)?$/.exec(l);
    if (!m) continue;
    const name = clean(m[1]);
    if (name === name.toUpperCase()) continue; // judul kelompok
    const d = +m[2];
    if (d >= 0 || d < -7) continue;
    if (out.some((x) => x.name === name && x.theme === theme)) continue;
    out.push({ keyIssue: themeKi(theme), theme, level: 'deduction', name, score: null, industryAvg: null, deduction: d, note: '' });
  }
  return out;
}

// Tabel praktik Business Ethics: praktik perusahaan vs praktik terbaik.
function ethicsPractices(lines) {
  const out = [];
  const i0 = lines.findIndex((l) => /^Indicators\s{2,}Company Practice\s{2,}Best Practice\s{2,}Deduction/.test(l.trim()));
  if (i0 < 0) return out;
  let last = null;
  for (let i = i0 + 1; i < Math.min(lines.length, i0 + 40); i++) {
    const l = lines[i].trim();
    if (/^\*|^Page \d/.test(l)) break;
    const t = l.split(/\s{2,}/);
    if (t.length >= 4 && /^-?\d+\.\d{2}$/.test(t[t.length - 1])) {
      last = { name: clean(t[0]), company: clean(t[1]), best: clean(t.slice(2, -1).join(' ')), deduction: +t[t.length - 1] };
      out.push(last);
    } else if (last && /^[a-z]|^[A-Z][a-z]+$/.test(t[0]) && t[0].length < 40) {
      last.name = clean(`${last.name} ${t[0]}`);
    }
  }
  return out;
}

// Lampiran "ALL KEY METRIC & SCORE CHANGES": log perubahan metrik tata kelola.
export function parseMetricChanges(lines) {
  const out = [];
  const i0 = lines.findIndex((l) => /^ALL KEY METRIC & SCORE CHANGES/i.test(l.trim()));
  if (i0 < 0) return out;
  for (let i = i0 + 1; i < Math.min(lines.length, i0 + 80); i++) {
    const l = lines[i].trim();
    if (/^Page \d|^CEO PAY|^[A-Z ]{12,}$/.test(l) && !/^Key Metric/.test(l)) break;
    const m = /^(.+?)\s{2,}(Score Change|Flag Added|Flag Removed|[A-Z][a-z]+ (?:Added|Removed|Change))\s{2,}([A-Z][a-z]{2} \d{1,2}, \d{4})\s{2,}(-?\d+(?:\.\d+)?)(?:\s{2,}(.+))?$/.exec(l);
    if (m) out.push({ metric: clean(m[1]), change: m[2], date: toIso(m[3]), delta: +m[4], note: m[5] ? clean(m[5]) : '' });
  }
  return out;
}

function parseMsciSubIndicators(pages) {
  const lines = pages.flat();
  const subs = drillSubs(lines);
  const ded = govDeductions(lines);
  const practices = ethicsPractices(lines);
  const STEM = [['oversight', 'responsib'], ['audit'], ['train'], ['supplier'], ['whistle'], ['launder'], ['brib', 'corrupt']];
  const stems = (n) => STEM.filter((g) => g.some((w) => n.toLowerCase().includes(w))).map((g) => g[0]);
  for (const d of ded) {
    const ds = stems(d.name);
    let best = null, bestScore = 0;
    for (const p of practices) {
      if (p.used || Math.abs(p.deduction - d.deduction) > 0.001) continue;
      const sc = stems(p.name).filter((x) => ds.includes(x)).length;
      if (sc > bestScore) { best = p; bestScore = sc; }
    }
    if (best) { d.note = `Praktik: ${best.company}. Terbaik: ${best.best}.`; best.used = true; }
  }
  for (const p of practices) {
    if (p.used || p.deduction >= 0) continue;
    ded.push({ keyIssue: 'Corporate Behavior', theme: 'Business Ethics', level: 'deduction', name: p.name, score: null, industryAvg: null, deduction: p.deduction, note: `Praktik: ${p.company}. Terbaik: ${p.best}.` });
  }
  return subs.concat(ded);
}

export function parseMsci(rawPages) {
  const pages = rawPages.map((p) => p.map(fixGlyphs));
  if (rawPages.columns) pages.columns = rawPages.columns.map((c) => ({ left: (c.left || []).map(fixGlyphs), right: (c.right || []).map(fixGlyphs) }));
  const warnings = [];
  const lines = pages.flat();
  const text = lines.join('\n');
  const r = { type: 'msci', warnings };

  r.company = clean((pages[0] || [])[0] || '').replace(/\(([A-Z]+)\)$/, ' ($1)');
  r.ratingDate = toIso((/RATING ACTION DATE:?\s*([A-Za-z]+\.? \d{1,2},? \d{4})/i.exec(text) || [])[1]);
  r.updateDate = toIso((/LAST REPORT UPDATE:?\s*([A-Za-z]+\.? \d{1,2},? \d{4})/i.exec(text) || [])[1]);
  const model = /MODEL VERSION:?\s*([\d.]+)/i.exec(text);
  if (model) r.modelVersion = model[1];

  const cols = [{}, {}, {}].map(() => ({ keyIssues: [] }));
  const dateIdx = lines.findIndex((l) => /As of prior rating action date/i.test(l));
  if (dateIdx >= 0) {
    const ds = [...(lines[dateIdx + 1] || '').matchAll(/([A-Za-z]{3}\.? \d{1,2}, \d{4})/g)].map((m) => toIso(m[1]));
    ds.forEach((d, i) => { if (cols[i]) cols[i].date = d; });
  } else warnings.push('Tabel "ESG Rating drill down" tidak ditemukan.');
  const rowRe = (label) => new RegExp(`^${label}\\s{2,}(.+)$`);
  const region = dateIdx >= 0 ? lines.slice(dateIdx, dateIdx + 260) : [];
  for (const raw of region) {
    const l = raw.trim();
    let m;
    if ((m = rowRe('ESG Rating Letter Grade').exec(l))) drillValues(m[1]).forEach((v, i) => { if (v && v.letter) cols[i].letter = v.letter; });
    else if ((m = rowRe('Industry[ -]Adjusted Score').exec(l))) drillValues(m[1]).forEach((v, i) => { if (v && v.score != null) cols[i].ias = v.score; });
    else if ((m = rowRe('Ind\\w*\\s+Minimum Score').exec(l))) drillValues(m[1]).forEach((v, i) => { if (v && v.score != null) cols[i].min = v.score; });
    else if ((m = rowRe('Ind\\w*\\s+M\\w*imum Score').exec(l))) drillValues(m[1]).forEach((v, i) => { if (v && v.score != null) cols[i].max = v.score; });
    else if ((m = rowRe('W\\w*ted[ -]Average Key Issue Score').exec(l))) drillValues(m[1]).forEach((v, i) => { if (v && v.score != null) cols[i].wakis = v.score; });
    else if ((m = /^([A-Z][A-Za-z&,'’ \-]+?) (Key Issue Score|Pillar Score\*?|Score)\s{2,}(-?\d.*)$/.exec(l))) {
      const name = clean(m[1]), kind = m[2];
      if (kind === 'Score' && !/^Corporate Behavio/.test(name)) continue;
      if (/^(Exposure|Management|Practices|Performance|Business Segment Exposure|Geographic Exposure)/.test(name)) continue;
      const vals = drillValues(m[3]);
      vals.forEach((v, i) => {
        if (!v || v.score == null) return;
        const label = /Pillar/.test(kind) ? `${name} Pillar` : /^Corporate Behavio/.test(name) ? 'Corporate Behavior' : name;
        if (cols[i].keyIssues.some((k) => k.name === label)) return;
        cols[i].keyIssues.push({ name: label, weight: v.weight, score: v.score, pillar: /Pillar/.test(kind) });
      });
    }
  }
  for (const c of cols) {
    for (const k of c.keyIssues) if (k.pillar && !/^Governance/.test(k.name)) k.info = true;
  }
  r.prior = cols[0].date ? Object.assign({ kind: 'action' }, cols[0]) : null;
  r.last = cols[1].date ? Object.assign({ kind: 'action' }, cols[1]) : null;
  r.update = cols[2].date ? Object.assign({ kind: 'update' }, cols[2]) : null;
  if (r.update && r.last && r.update.letter == null) r.update.letter = r.last.letter;

  if (!r.last) {
    const ias = /Industry[- ]Adjusted Score\s+(\d+(?:\.\d+)?)/i.exec(text);
    const wakis = /W\w*ted[- ]Average Key Issue Score\s+(\d+(?:\.\d+)?)/i.exec(text);
    const letter = new RegExp(`(?:upgraded|downgraded|maintained|affirmed) (?:to |at )?'${LETTER}'`, 'i').exec(text);
    r.last = { kind: 'action', date: r.ratingDate, letter: letter ? letter[1] : null, ias: ias ? +ias[1] : null, wakis: wakis ? +wakis[1] : null, keyIssues: [] };
    warnings.push('Huruf dan skor diambil dari halaman depan. Cek tabel ekstraksi.');
  }

  const sc = lines.findIndex((l) => /^ESG Rating scorecard/.test(l.trim()));
  r.scorecard = [];
  if (sc >= 0) {
    let cur = null;
    for (let i = sc + 1; i < Math.min(lines.length, sc + 100); i++) {
      const l = lines[i].trim();
      if (/^\* denotes|^This table shows/.test(l)) break;
      const m = /^([A-Z][A-Za-z&,'’ \-]+?)\s{2,}(?:(\d+)%\s{2,})?(\d+(?:\.\d+)?)\s{2,}(\d+(?:\.\d+)?)(?:\s{2,}([▲▼]+\s?\d+(?:\.\d+)?))?(?:\s{2,}●\s*(.+))?$/.exec(l);
      if (m && !/^(KEY ISSUE|AVERAGE)/.test(m[1])) {
        cur = { name: clean(m[1]), weight: m[2] ? +m[2] : null, industryAvg: +m[3], score: +m[4], change: m[5] ? clean(m[5]) : null, notes: m[6] ? [clean(m[6])] : [] };
        r.scorecard.push(cur);
        continue;
      }
      const b = /^●\s*(.+)$/.exec(l) || /\s{2,}●\s*(.+)$/.exec(l);
      if (b && cur) cur.notes.push(clean(b[1]));
      else if (cur && cur.notes.length && /^[a-z(0-9]/.test(l) && l.length < 140) cur.notes[cur.notes.length - 1] += ' ' + l;
    }
  }

  r.subIndicators = parseMsciSubIndicators(pages);
  r.metricChanges = parseMetricChanges(lines);
  const ldu = /Last Data Update:\s*([A-Za-z]{3}\.? \d{1,2},? \d{4})/.exec(text);
  if (ldu) r.lastDataUpdate = toIso(ldu[1]);

  const notesOf = (name) => {
    const s = r.scorecard.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return s && s.notes.length ? s.notes : null;
  };
  [r.prior, r.last, r.update].forEach((snap, idx) => {
    if (!snap) return;
    // Skor sub-indikator mengikuti kolom snapshot masing-masing; deduksi hanya berlaku untuk laporan terkini.
    const isLatest = idx === 2 || (idx === 1 && !r.update);
    const subs = r.subIndicators
      .filter((sub) => sub.scores ? sub.scores[idx] != null : isLatest)
      .map((sub) => (!sub.scores ? sub : sub.level === 'themeDeduction'
        ? Object.assign({}, sub, { score: null, deduction: sub.scores[idx] })
        : Object.assign({}, sub, { score: sub.scores[idx] })));
    const hasGovKi = snap.keyIssues.some((k) => /^Corporate (Governance|Behavio)/.test(k.name));
    for (const k of snap.keyIssues) {
      const baseName = k.name.replace(/ Pillar$/, '').toLowerCase();
      const s = r.scorecard.find((x) => x.name.toLowerCase() === baseName);
      if (s && s.industryAvg != null) k.industryAvg = s.industryAvg;
      k.subIndicators = /pillar/i.test(k.name) && !/^governance/i.test(k.name) ? [] : subs.filter((sub) => sub.keyIssue.toLowerCase() === baseName || (baseName === 'governance' && !hasGovKi && /^Corporate/.test(sub.keyIssue)));
    }
    snap.subIndicators = subs;
  });
  if (r.update) for (const k of r.update.keyIssues) { const n = notesOf(k.name.replace(/ Pillar$/, '')); if (n) k.notes = n; }

  const left = (pages.columns && pages.columns[0] && pages.columns[0].left) || pages[0] || [];
  const a = left.findIndex((l) => /(upgraded|downgraded|maintained|affirmed)/i.test(l) && /'/.test(l));
  if (a >= 0) {
    const out = [];
    for (let i = a; i < left.length; i++) {
      const l = left[i].trim();
      if (/^(Disclaimer|What is an ESG Rating|Analysts:|Page \d)/.test(l)) break;
      out.push(l.replace(/^◥\s*/, '\n'));
    }
    r.summary = out.join(' ').split('\n').map(clean).filter(Boolean);
  }

  r.controversies = [];
  const ci = lines.findIndex((l) => /^Most recent controversies/.test(l.trim()));
  if (ci >= 0) {
    for (let i = ci + 1; i < Math.min(lines.length, ci + 20); i++) {
      const m = /^([A-Z][a-z]{2})-(\d{2})\s{2,}(.+?)\s{2,}(Very Severe|Severe|Moderate|Minor)\s{2,}(.+)$/.exec(lines[i].trim());
      if (m) {
        let headline = m[3];
        const next = (lines[i + 1] || '').trim();
        if (next && !/^[A-Z][a-z]{2}-\d{2}/.test(next) && !/^This table/.test(next) && next.length < 80) headline += ' ' + next;
        r.controversies.push({ year: 2000 + +m[2], month: m[1], headline: clean(headline), assessment: m[4], type: clean(m[5]) });
      }
      if (/^This table shows/.test(lines[i].trim())) break;
    }
  }

  r.history = [];
  const seen = new Set();
  const hRe = /^([A-Z][a-z]{2} \d{1,2}, \d{4})\s{2,}(ESG Rating action|Data Update: [^\s].*?|Methodology Update: [^\s].*?)\s{2,}(?:(\d+(?:\.\d+)?)\s{2,})?(?:([▲▼]+\s?\d+(?:\.\d+)?)\s{2,})?(.+)$/;
  for (let i = 0; i < lines.length; i++) {
    const m = hRe.exec(lines[i].trim());
    if (!m) continue;
    let txt = m[5];
    for (let k = i + 1; k < Math.min(lines.length, i + 4); k++) {
      const n = lines[k].trim();
      if (!n || hRe.test(n) || /^(Page \d|PT |RATING ACTION|LAST REPORT)/.test(n)) break;
      txt += ' ' + n;
    }
    const key = m[1] + m[2];
    if (seen.has(key)) continue;
    seen.add(key);
    const item = { date: toIso(m[1]), kind: /Rating action/.test(m[2]) ? 'action' : 'update', label: clean(m[2]), wakis: m[3] ? +m[3] : null, change: m[4] ? clean(m[4]) : null, text: clean(txt) };
    const lm = new RegExp(`(?:to|at) '${LETTER}'`).exec(item.text);
    if (lm) item.letter = lm[1];
    r.history.push(item);
  }
  r.history.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const ghg = lines.findIndex((l) => /GHG Emissions - metric tons CO2e/i.test(l));
  if (ghg >= 0) {
    for (let i = ghg + 1; i < Math.min(lines.length, ghg + 8); i++) {
      const m = /^(20\d{2})\s{2,}[\d,.]+/.exec(lines[i].trim());
      if (m) { r.dataFY = +m[1]; break; }
    }
  }
  if (r.dataFY == null) {
    const ys = [...text.matchAll(/^(20\d{2})\s{2,}[\d,.]+\s{2,}Reported/gm)].map((m) => +m[1]);
    if (ys.length) r.dataFY = Math.max(...ys);
  }

  r.year = r.last && r.last.date ? +r.last.date.slice(0, 4) : null;
  if (!r.last || !r.last.letter) warnings.push('Huruf rating tidak terbaca.');
  if (!r.last || r.last.ias == null) warnings.push('Industry-Adjusted Score tidak terbaca.');
  if (r.last && !r.last.keyIssues.length) warnings.push('Skor key issue tidak terbaca. Isi manual bila perlu.');
  return r;
}
