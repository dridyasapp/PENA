// Parser laporan "ESG Ratings Report" MSCI (ekspor MSCI ESG Manager / ONE).
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const LETTER = '(AAA|AA|A|BBB|BB|B|CCC)';
const clean = (s) => s.replace(/\s+/g, ' ').trim();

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

function parseMsciSubIndicators(pages) {
  const subItems = [];
  const seen = new Set();
  const lines = pages.flat().map((l) => l.trim()).filter(Boolean);

  let currentKi = null;
  const knownKis = [
    'Carbon Emissions', 'Toxic Emissions & Waste', 'Biodiversity & Land Use',
    'Water Stress', 'Health & Safety', 'Community Relations',
    'Human Capital Development', 'Corporate Governance', 'Corporate Behavior'
  ];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const kiMatch = knownKis.find((k) => new RegExp(`^${k.replace('&', '(?:&|and)')}(?:\s+Key Issue|\s+Pillar|\s+Details|\s+Scorecard)?$`, 'i').exec(l));
    if (kiMatch) { currentKi = kiMatch; continue; }
    if (/^Corporate Governance/i.test(l) && l.length < 45) currentKi = 'Corporate Governance';
    if (/^Corporate Behavior/i.test(l) && l.length < 45) currentKi = 'Corporate Behavior';

    const mPeer = /^([A-Z][A-Za-z0-9&,'’\/() \-]{3,65}?)\s{2,}(\d+(?:\.\d+)?)\s{2,}(\d+(?:\.\d+)?)(?:\s{2,}(.+))?$/.exec(l);
    if (mPeer && currentKi) {
      const name = clean(mPeer[1]);
      if (!/^(Key Issue|Score|Weight|Industry|Average|Total|Pillar|As of|Page|Year|20\d\d)/i.test(name)) {
        const score = +mPeer[2], peer = +mPeer[3];
        if (score <= 10 && peer <= 10) {
          const key = `${currentKi}::${name}`;
          if (!seen.has(key)) {
            seen.add(key);
            const nextNote = mPeer[4] ? clean(mPeer[4]) : ((lines[i + 1] && /^[•●-]/.test(lines[i + 1])) ? clean(lines[i + 1].replace(/^[•●-]\s*/, '')) : '');
            subItems.push({ keyIssue: currentKi, name, score, industryAvg: peer, deduction: null, note: nextNote });
          }
          continue;
        }
      }
    }

    const mDed = /^([A-Z][A-Za-z0-9&,'’\/() \-]{3,65}?)\s{2,}(-\d+(?:\.\d+)?)(?:\s{2,}(.+))?$/.exec(l);
    if (mDed) {
      const name = clean(mDed[1]), ded = +mDed[2];
      if (ded < 0 && ded >= -5 && !/^(Change|Diff|Total|Net)/i.test(name)) {
        const ki = currentKi && /Behavior|Governance/i.test(currentKi) ? currentKi : (/ethic|corrupt|bribe|whistle|fraud|anti-competitive/i.test(name) ? 'Corporate Behavior' : 'Corporate Governance');
        const key = `${ki}::${name}`;
        if (!seen.has(key)) {
          seen.add(key);
          const nextNote = mDed[3] ? clean(mDed[3]) : ((lines[i + 1] && /^[•●-]/.test(lines[i + 1])) ? clean(lines[i + 1].replace(/^[•●-]\s*/, '')) : '');
          subItems.push({ keyIssue: ki, name, score: null, industryAvg: null, deduction: ded, note: nextNote });
        }
        continue;
      }
    }

    const mFlag = /^([A-Z][A-Za-z0-9&,'’\/() \-]{4,60}?)\s{2,}(Flag|Deduction|Below Average|Laggard|Moderate|Limited|No Evidence|Partial)(?:\s{2,}(.+))?$/i.exec(l);
    if (mFlag && currentKi) {
      const name = clean(mFlag[1]);
      const key = `${currentKi}::${name}`;
      if (!seen.has(key) && !/^(Status|Assessment|Rating)/i.test(name)) {
        seen.add(key);
        subItems.push({ keyIssue: currentKi, name, score: null, industryAvg: null, deduction: null, flag: clean(mFlag[2]), note: mFlag[3] ? clean(mFlag[3]) : '' });
      }
    }
  }
  return subItems;
}

export function parseMsci(pages) {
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
  const rowRe = (label) => new RegExp(`^${label}\s{2,}(.+)$`);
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

  const notesOf = (name) => {
    const s = r.scorecard.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return s && s.notes.length ? s.notes : null;
  };
  for (const snap of [r.prior, r.last, r.update]) {
    if (!snap) continue;
    for (const k of snap.keyIssues) {
      const baseName = k.name.replace(/ Pillar$/, '').toLowerCase();
      const s = r.scorecard.find((x) => x.name.toLowerCase() === baseName);
      if (s && s.industryAvg != null) k.industryAvg = s.industryAvg;
      k.subIndicators = r.subIndicators.filter((sub) => sub.keyIssue.toLowerCase().includes(baseName) || baseName.includes(sub.keyIssue.toLowerCase()));
    }
    snap.subIndicators = r.subIndicators;
  }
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
