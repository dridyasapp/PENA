// js/evidence.js — Screenshot halaman laporan rating sebagai bukti di lampiran PPT.
//
// PDF laporan disimpan di IndexedDB (kunci `pdf:<hash>`) saat diunggah. Saat PPT dibuat, halaman yang
// memuat item yang berubah dicari lewat teks, dirender dengan pdf.js, lalu baris itu diberi kotak kuning.

import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';
import { idbGet } from './store.js?v=2.4.6';

// Normalisasi untuk pencocokan: huruf kecil, tanpa spasi/tanda baca, huruf ganda dirapatkan
// (laporan MSCI menggambar teks tebal dua kali sehingga "Weighted" bisa terbaca "Weeiigghted").
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');

const docCache = new Map();
async function openPdf(hash) {
  if (docCache.has(hash)) return docCache.get(hash);
  const buf = await idbGet(`pdf:${hash}`);
  if (!buf) return null;
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice ? buf.slice(0) : buf), verbosity: 0 }).promise;
  docCache.set(hash, doc);
  return doc;
}
export function closeEvidenceDocs() {
  for (const d of docCache.values()) d.destroy();
  docCache.clear();
}

/** Baris teks satu halaman dengan kotak batasnya (koordinat PDF). */
async function pageLines(page) {
  const tc = await page.getTextContent();
  const vp = page.getViewport({ scale: 1 });
  const rows = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 8;
    let row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, h * 0.35));
    if (!row) { row = { y, h, items: [] }; rows.push(row); }
    row.items.push({ x, w: it.width, str: it.str });
    row.h = Math.max(row.h, h);
  }
  // Satu baris visual bisa berisi dua kolom; pisahkan bila ada celah lebar.
  const out = [];
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    let seg = null;
    for (const it of r.items) {
      if (!seg || it.x - (seg.x1) > 40) { seg = { y: r.y, h: r.h, x0: it.x, x1: it.x + it.w, text: '' }; out.push(seg); }
      seg.text += it.str + ' ';
      seg.x1 = Math.max(seg.x1, it.x + it.w);
    }
  }
  for (const s of out) s.key = norm(s.text);
  return { lines: out, width: vp.width, height: vp.height };
}

/**
 * Cari halaman yang memuat semua `needles` (needles[0] wajib), mulai dari `pageHint`.
 * Hasil: { pageNum, boxes: [{x0,x1,y,h}] } atau null.
 */
async function findPage(doc, needles, pageHint, opts = {}) {
  // Nama panjang bisa terpotong ke baris berikutnya di tabel; cocokkan ~28 karakter pertama.
  const keys = needles.filter(Boolean).map((n) => norm(n).slice(0, 28)).filter((k) => k.length >= 4);
  if (!keys.length) return null;
  const order = [];
  const n = doc.numPages;
  if (pageHint) for (const p of [pageHint, pageHint - 1, pageHint + 1, pageHint + 2]) if (p >= 1 && p <= n && !order.includes(p)) order.push(p);
  for (let p = opts.from || 1; p <= n; p++) if (!order.includes(p)) order.push(p);
  for (const p of order) {
    const page = await doc.getPage(p);
    const L = await pageLines(page);
    const hit0 = L.lines.filter((l) => l.key.includes(keys[0]));
    if (!hit0.length) continue;
    if (opts.mustContain && !L.lines.some((l) => l.key.includes(norm(opts.mustContain).slice(0, 28)))) continue;
    const boxes = [];
    for (const k of keys) {
      const l = L.lines.find((x) => x.key.includes(k));
      if (l) boxes.push(l);
    }
    // Lebarkan kotak ke seluruh baris tabel: gabungkan segmen lain yang sebaris.
    const rowBoxes = boxes.map((b) => {
      const half = (v) => v < L.width / 2;
      const same = L.lines.filter((x) => Math.abs(x.y - b.y) < 2 && (opts.fullRow || half(x.x0) === half(b.x0)));
      return { x0: Math.min(...same.map((x) => x.x0)), x1: Math.max(...same.map((x) => x.x1)), y: b.y, h: b.h };
    });
    return { page, pageNum: p, boxes: rowBoxes, width: L.width, height: L.height };
  }
  return null;
}

/**
 * Render bukti: { hash, needles, pageHint, fullRow, mustContain } → { dataUrl, pageNum, w, h } atau null.
 */
export async function renderEvidence(spec) {
  try {
    const doc = await openPdf(spec.hash);
    if (!doc) return null;
    const found = await findPage(doc, spec.needles, spec.pageHint, spec);
    if (!found) return null;
    const scale = 1.6;
    const vp = found.page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await found.page.render({ canvasContext: ctx, viewport: vp }).promise;
    for (const b of found.boxes) {
      const pad = 3;
      const x = (b.x0 - pad) * scale, w = (b.x1 - b.x0 + pad * 2) * scale;
      const y = (found.height - b.y - b.h * 0.95 - pad) * scale, h = (b.h * 1.35 + pad * 2) * scale;
      ctx.fillStyle = 'rgba(255, 230, 0, 0.30)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#F2A900'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
    }
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.82), pageNum: found.pageNum, w: canvas.width, h: canvas.height };
  } catch (e) {
    console.warn('Bukti gagal dirender', e);
    return null;
  }
}
