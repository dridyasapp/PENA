// Penyimpanan proyek: data hasil ekstraksi di localStorage, teks SR di IndexedDB.
// File PDF tidak pernah disimpan atau dikirim ke mana pun.

const KEY = 'esg-rating-analyzer:project:v1';

export function emptyProject() {
  return {
    version: 1,
    schema: 2,
    settings: { company: 'PT Pertamina (Persero)', website: 'https://www.pertamina.com' },
    docs: {},            // hash → { name, type, label, year, addedAt, duplicateOf }
    sus: {},             // tahun edisi → hasil parser Sustainalytics (atau ringkas)
    msci: {},            // tanggal rating action (YYYY-MM-DD) → { date, letter, ias, min, max, wakis, keyIssues[], summary[], source }
    msciUpdates: {},     // tanggal update laporan → { date, ratingDate, letter, ias, min, max, wakis, keyIssues[] }
    msciHistory: [],     // riwayat rating action dan data update dari bagian Recent developments
    sr: {},              // tahun → { year, pageCount, metrics, name }
    methodology: {},     // provider → { label, version, name }
    targets: { msci: {}, sus: {} },
    events: [],          // { id, year, provider, text, source }
    overrides: { sus: {}, msci: {} },
    projections: { sus: {}, msci: {} },
    snapshots: [],
    actionTracker: {},
    updatedAt: null
  };
}

export function loadProject() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyProject();
    const data = JSON.parse(raw);
    return migrate(Object.assign(emptyProject(), data, { schema: data.schema || 1 }));
  } catch (e) {
    console.warn('Proyek tersimpan tidak bisa dibaca', e);
    return emptyProject();
  }
}

/** Data lama (MSCI per tahun) dipindah ke format per tanggal rating action. */
export function migrate(p) {
  const fixed = {};
  for (const [k, v] of Object.entries(p.msci || {})) {
    const date = v.date || (/^\d{4}-\d{2}-\d{2}$/.test(k) ? k : `${v.year || k}-12-31`);
    fixed[date] = Object.assign({}, v, { date });
  }
  p.msci = fixed;
  if (!p.schema || p.schema < 2) {
    // v1.5: edisi Sustainalytics memakai tahun full update, bukan label tahun momentum.
    const sus = {};
    const shiftOf = {};
    for (const [k, v] of Object.entries(p.sus || {})) {
      if (v.summaryOnly || !v.fullUpdate) continue;
      const y = +v.fullUpdate.slice(0, 4);
      shiftOf[k] = y - +k;
      sus[y] = Object.assign({}, v, { editionYear: y, momentumYear: v.momentumYear || +k });
    }
    for (const [k, v] of Object.entries(p.sus || {})) {
      if (!v.summaryOnly && v.fullUpdate) continue;
      const src = /laporan (\d{4})/.exec(v.source || '');
      const shift = src && shiftOf[src[1]] != null ? shiftOf[src[1]] : 0;
      const y = +k + shift;
      if (!sus[y]) sus[y] = Object.assign({}, v, { editionYear: y, source: src && shift ? v.source.replace(src[1], String(+src[1] + shift)) : v.source });
    }
    p.sus = sus;
    p.projections = Object.assign({ sus: {}, msci: {} }, p.projections, { sus: {} });
    for (const d of Object.values(p.docs || {})) {
      if ((d.type === 'sustainalytics' || d.provider === 'sustainalytics') && d.year != null && shiftOf[d.year] != null) {
        d.year += shiftOf[d.year];
        if (d.label) d.label = d.label.replace(/\d{4}/, String(d.year));
      }
    }
    for (const e of p.events || []) if (e.provider === 'Sustainalytics' && e.source === 'Laporan Sustainalytics') { const sh = shiftOf[e.year]; if (sh) e.year += sh; }
    p.schema = 2;
  }
  p.msciUpdates = p.msciUpdates || {};
  p.msciHistory = p.msciHistory || [];
  return p;
}

export function saveProject(p) {
  p.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    return true;
  } catch (e) {
    // Jika localStorage penuh karena banyak laporan, ringkas teks panjang di snapshot lama agar tidak gagal simpan
    try {
      for (const s of p.snapshots || []) {
        for (const m of s.meis || []) {
          for (const i of m.indicators || []) {
            delete i.description;
          }
        }
      }
      localStorage.setItem(KEY, JSON.stringify(p));
      return true;
    } catch (e2) {
      console.error('Kapasitas penyimpanan browser penuh:', e2);
      return false;
    }
  }
}

export function resetProject() {
  localStorage.removeItem(KEY);
  return idbClear().then(() => emptyProject());
}

export function exportProjectFile(p) {
  const blob = new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' });
  const name = `proyek-esg-${(p.settings.company || 'perusahaan').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
  download(blob, name);
}

export async function importProjectFile(file) {
  const data = JSON.parse(await file.text());
  if (!data || data.version !== 1 || !data.settings) throw new Error('File ini bukan file proyek ESG Rating Analyzer.');
  return migrate(Object.assign(emptyProject(), data, { schema: data.schema || 1 }));
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// ---------- IndexedDB: teks halaman SR untuk pencarian kutipan ----------
function idb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB tidak tersedia')); return; }
    const req = indexedDB.open('esg-rating-analyzer', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('texts');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPut(key, value) {
  try {
    const db = await idb();
    await new Promise((res, rej) => {
      const tx = db.transaction('texts', 'readwrite');
      tx.objectStore('texts').put(value, key);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  } catch (e) { console.warn('Teks tidak tersimpan di IndexedDB', e); }
}

export async function idbGet(key) {
  try {
    const db = await idb();
    return await new Promise((res, rej) => {
      const r = db.transaction('texts').objectStore('texts').get(key);
      r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error);
    });
  } catch (e) { return null; }
}

export async function idbDel(key) {
  try {
    const db = await idb();
    await new Promise((res) => { const tx = db.transaction('texts', 'readwrite'); tx.objectStore('texts').delete(key); tx.oncomplete = res; tx.onerror = res; });
  } catch (e) { /* abaikan */ }
}

async function idbClear() {
  try {
    const db = await idb();
    await new Promise((res) => { const tx = db.transaction('texts', 'readwrite'); tx.objectStore('texts').clear(); tx.oncomplete = res; tx.onerror = res; });
  } catch (e) { /* abaikan */ }
}
