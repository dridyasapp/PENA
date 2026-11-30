// Mengubah isi teks PDF (pdf.js) menjadi baris-baris yang urut seperti tampilan halaman.
// Dipakai di browser dan di pengujian Node, jadi tidak boleh bergantung pada DOM.

/**
 * @param {object} pdfDoc  dokumen pdf.js (hasil getDocument().promise)
 * @param {(done:number,total:number)=>void} [onProgress]
 * @returns {Promise<string[][]>} array halaman, tiap halaman berisi array baris.
 *   Properti tambahan `columns[i] = {left, right}` berisi baris per kolom (untuk tata letak dua kolom).
 */
export async function extractPages(pdfDoc, onProgress) {
  const pages = [];
  const columns = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const width = page.getViewport({ scale: 1 }).width;
    const content = await page.getTextContent();
    pages.push(itemsToLines(content.items));
    const mid = width / 2;
    columns.push({
      left: itemsToLines(content.items.filter((it) => it.transform[4] < mid)),
      right: itemsToLines(content.items.filter((it) => it.transform[4] >= mid))
    });
    page.cleanup();
    if (onProgress) onProgress(p, pdfDoc.numPages);
  }
  pages.columns = columns;
  return pages;
}

/** Kelompokkan potongan teks berdasarkan posisi vertikal, lalu urutkan dari kiri ke kanan. */
export function itemsToLines(items) {
  const parts = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const [a, , , d, x, y] = it.transform;
    const size = Math.max(Math.abs(d), Math.abs(a), 1);
    parts.push({ x, y, w: it.width || 0, size, s: it.str });
  }
  parts.sort((p, q) => q.y - p.y || p.x - q.x);

  const rows = [];
  for (const p of parts) {
    const tol = Math.max(2, p.size * 0.45);
    let row = null;
    for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4; i--) {
      if (Math.abs(rows[i].y - p.y) <= tol) { row = rows[i]; break; }
    }
    if (!row) { row = { y: p.y, items: [] }; rows.push(row); }
    row.items.push(p);
  }

  const lines = [];
  for (const row of rows) {
    // Pecah tiap potongan teks menjadi huruf dengan perkiraan posisi x. Beberapa PDF (misalnya
    // laporan MSCI) menggambar teks dua kali dengan posisi sedikit bergeser untuk efek tebal;
    // huruf yang sama di posisi yang hampir sama dibuang supaya tidak tertulis ganda.
    const glyphs = [];
    for (const p of row.items) {
      const n = p.s.length;
      const cw = n ? Math.max(p.w / n, p.size * 0.2) : p.size * 0.5;
      for (let i = 0; i < n; i++) glyphs.push({ x: p.x + i * (p.w / Math.max(n, 1)), ch: p.s[i], cw });
    }
    glyphs.sort((g, h) => g.x - h.x);
    const kept = [];
    for (const g of glyphs) {
      let dup = false;
      if (g.ch !== ' ') {
        for (let k = kept.length - 1; k >= 0 && k >= kept.length - 12; k--) {
          const q = kept[k];
          if (g.x - q.x > g.cw * 2) break;
          if (q.ch === g.ch && Math.abs(q.x - g.x) < Math.min(q.cw, g.cw) * 0.6) { dup = true; break; }
        }
      }
      if (!dup) kept.push(g);
    }
    let line = '';
    let end = null;
    for (const g of kept) {
      if (end !== null) {
        const gap = g.x - end;
        if (gap > g.cw * 2.2) line = line.replace(/ +$/, '') + '    ';
        else if (gap > g.cw * 0.6 && !line.endsWith(' ') && g.ch !== ' ') line += ' ';
      }
      if (!(g.ch === ' ' && line.endsWith(' '))) line += g.ch;
      end = Math.max(end ?? -Infinity, g.x + g.cw);
    }
    lines.push(line.replace(/\s+$/, ''));
  }
  return lines;
}

/** SHA-256 heksadesimal dari ArrayBuffer (untuk mendeteksi file duplikat). */
export async function sha256(buffer) {
  const subtle = (globalThis.crypto && globalThis.crypto.subtle) || null;
  if (!subtle) return String(buffer.byteLength);
  const hash = await subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
