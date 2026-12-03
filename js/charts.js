// Grafik tren SVG tanpa library. Satu fungsi untuk MSCI (skor IAS + pita huruf) dan Sustainalytics.
import { LETTERS, THRESHOLDS } from './engine/msci.js?v=2.4';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * opts: {
 *   kind: 'msci' | 'sus', color,
 *   points: [{ x, sub, value, label, flag }],     // aktual, urut waktu
 *   projection: { x, sub, mid, lo, hi, label } | null,
 *   targets: { [x]: value },                       // nilai target per tahun
 *   events: [{ x, text }]
 * }
 */
export function trendChart(opts) {
  const W = 640, H = 290, L = 50, R = 610, T = 22, B = 236;
  const xs = [...new Set([
    ...opts.points.map((p) => p.x),
    ...(opts.projection ? [opts.projection.x] : []),
    ...Object.keys(opts.targets || {}).map(Number).filter((y) => {
      const last = opts.projection ? opts.projection.x : Math.max(...opts.points.map((p) => p.x), 0);
      const first = Math.min(...opts.points.map((p) => p.x), last);
      return y >= first && y <= last + 1;
    })
  ])].sort((a, b) => a - b);
  if (!xs.length) return '<div class="empty-chart">Belum ada data untuk grafik.</div>';

  const vals = [...opts.points.map((p) => p.value), ...(opts.projection ? [opts.projection.lo, opts.projection.hi] : []), ...xs.map((x) => (opts.targets || {})[x]).filter((v) => v != null)].filter((v) => v != null && !isNaN(v));
  let lo, hi, bands;
  if (opts.kind === 'msci') {
    const edges = [0, ...THRESHOLDS, 10];
    const mn = Math.min(...vals), mx = Math.max(...vals);
    let i0 = Math.max(0, edges.filter((e) => e <= mn).length - 1);
    let i1 = edges.findIndex((e) => e > mx + 0.05);
    if (i1 < 0) i1 = edges.length - 1;
    if (i1 <= i0) i1 = i0 + 1;
    while (i1 - i0 < 3) { if (i1 < edges.length - 1) i1++; else if (i0 > 0) i0--; else break; }
    lo = edges[i0]; hi = edges[i1];
    bands = [];
    const fills = ['#F2F1EE', '#F2F1EE', '#F2F1EE', '#ECEFF3', '#E1E7EF', '#D4DDE9', '#C7D3E4'];
    for (let i = i0; i < i1; i++) bands.push({ from: edges[i], to: edges[i + 1], label: LETTERS[i], fill: fills[i] });
  } else {
    lo = Math.max(0, Math.floor((Math.min(...vals) - 1.5) / 5) * 5);
    hi = Math.ceil((Math.max(...vals) + 1.5) / 5) * 5;
    if (hi - lo < 10) hi = lo + 10;
    const cats = [[0, 10, 'Negligible', '#E0EFEA'], [10, 20, 'Low', '#E5F1EE'], [20, 30, 'Medium', '#FAF3E6'], [30, 40, 'High', '#F8E9E1'], [40, 100, 'Severe', '#F5DEDA']];
    bands = cats.filter(([a, b]) => b > lo && a < hi).map(([a, b, l, f]) => ({ from: Math.max(a, lo), to: Math.min(b, hi), label: l, fill: f }));
  }
  const y = (v) => B - ((v - lo) / (hi - lo)) * (B - T);
  const step = xs.length > 1 ? (R - L - 80) / (xs.length - 1) : 0;
  const xPos = (x) => (xs.length > 1 ? L + 40 + xs.indexOf(x) * step : (L + R) / 2);
  const c = opts.color || '#1F3A68';
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.aria || 'Grafik tren')}">`;
  for (const b of bands) {
    s += `<rect x="${L}" y="${y(b.to)}" width="${R - L}" height="${y(b.from) - y(b.to)}" fill="${b.fill}"/>`;
    // Label kategori di pojok kanan atas pita agar tidak bertumpuk dengan label proyeksi di bawah.
    if (y(b.from) - y(b.to) >= 18) s += `<text x="${R - 8}" y="${y(b.to) + 15}" text-anchor="end" class="band-label">${esc(b.label)}</text>`;
  }
  const ticks = opts.kind === 'msci' ? [lo, ...THRESHOLDS.filter((t) => t > lo && t < hi), hi] : Array.from({ length: Math.round((hi - lo) / 5) + 1 }, (_, i) => lo + i * 5);
  for (const t of ticks) s += `<text x="${L - 6}" y="${y(t) + 4}" text-anchor="end" class="tick">${opts.kind === 'msci' ? t.toFixed(2) : t}</text>`;
  if (opts.projection) {
    const px = xPos(opts.projection.x);
    s += `<rect x="${px - step / 2}" y="${T}" width="${R - (px - step / 2)}" height="${B - T}" fill="#FFFFFF" fill-opacity="0.45"/>`;
  }
  for (const ev of opts.events || []) {
    if (!xs.includes(ev.x)) continue;
    const ex = xPos(ev.x);
    s += `<line x1="${ex}" y1="${T}" x2="${ex}" y2="${B}" stroke="#B45309" stroke-dasharray="2 4"/><rect x="${ex - 5}" y="${B - 5}" width="10" height="10" fill="#B45309" transform="rotate(45 ${ex} ${B})"><title>${esc(ev.text)}</title></rect>`;
    const evRight = ex + 260 > R;
    s += `<text x="${evRight ? ex - 7 : ex + 7}" y="${T + 14}" text-anchor="${evRight ? 'end' : 'start'}" class="event-label">${esc(ev.text.length > 40 ? ev.text.slice(0, 38) + '…' : ev.text)}</text>`;
  }
  const tg = xs.filter((x) => (opts.targets || {})[x] != null);
  if (tg.length) {
    const pts = opts.kind === 'msci'
      ? tg.flatMap((x, i) => { const v = y(opts.targets[x]); const x0 = i === 0 ? xPos(x) - 20 : xPos(x) - step / 2; const x1 = i === tg.length - 1 ? xPos(x) + 20 : xPos(x) + step / 2; return [`${x0},${v}`, `${x1},${v}`]; })
      : tg.map((x) => `${xPos(x)},${y(opts.targets[x])}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#4B5160" stroke-width="2" stroke-dasharray="6 5"/>`;
  }
  const P = opts.points.filter((p) => p.value != null);
  if (P.length > 1) s += `<polyline points="${P.map((p) => `${xPos(p.x)},${y(p.value)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`;
  if (opts.projection && P.length) {
    const last = P[P.length - 1], pr = opts.projection, px = xPos(pr.x);
    s += `<line x1="${xPos(last.x)}" y1="${y(last.value)}" x2="${px}" y2="${y(pr.mid)}" stroke="${c}" stroke-width="2" stroke-dasharray="3 4"/>`;
    if (Math.abs(pr.hi - pr.lo) > 0.01) s += `<line x1="${px}" y1="${y(pr.hi)}" x2="${px}" y2="${y(pr.lo)}" stroke="${c}" stroke-width="2"/><line x1="${px - 6}" y1="${y(pr.hi)}" x2="${px + 6}" y2="${y(pr.hi)}" stroke="${c}" stroke-width="2"/><line x1="${px - 6}" y1="${y(pr.lo)}" x2="${px + 6}" y2="${y(pr.lo)}" stroke="${c}" stroke-width="2"/>`;
    s += `<circle cx="${px}" cy="${y(pr.mid)}" r="6" fill="#FFFFFF" stroke="${c}" stroke-width="2.5"/>`;
    // Label proyeksi diletakkan di sisi yang tidak dilalui garis putus-putus (atas bila garis datang dari bawah, dan sebaliknya).
    const fromAbove = y(last.value) < y(pr.mid);
    const yTop = Math.min(y(pr.hi), y(pr.lo), y(pr.mid)), yBot = Math.max(y(pr.hi), y(pr.lo), y(pr.mid));
    const ly = fromAbove ? Math.min(yBot + 22, B - 22) : Math.max(yTop - 24, T + 14);
    s += `<text x="${px}" y="${ly}" text-anchor="middle" class="val" fill="${c}">${esc(pr.label)}</text>`;
    if (pr.range) s += `<text x="${px}" y="${ly + 14}" text-anchor="middle" class="sub-val" fill="${c}">${esc(pr.range)}</text>`;
  }
  P.forEach((p, i) => {
    const last = i === P.length - 1;
    s += `<circle cx="${xPos(p.x)}" cy="${y(p.value)}" r="${last ? 6 : 5}" fill="${c}" ${last ? 'stroke="#FFFFFF" stroke-width="2"' : ''}/>`;
    const above = y(p.value) - 12 > T + 18;
    s += `<text x="${xPos(p.x)}" y="${above ? y(p.value) - 11 : y(p.value) + 20}" text-anchor="middle" class="val${p.flag ? ' flag' : ''}">${esc(p.label)}</text>`;
  });
  for (const x of xs) {
    const pt = opts.points.find((p) => p.x === x);
    const isProj = opts.projection && opts.projection.x === x;
    const lab = opts.labels && opts.labels[x] != null ? opts.labels[x] : `${x}${isProj ? ' · proyeksi' : ''}`;
    s += `<text x="${xPos(x)}" y="${B + 18}" text-anchor="middle" class="xlabel${isProj ? ' proj' : ''}">${esc(lab)}</text>`;
    const sub = isProj ? opts.projection.sub : pt && pt.sub;
    if (sub) s += `<text x="${xPos(x)}" y="${B + 33}" text-anchor="middle" class="xsub">${esc(sub)}</text>`;
  }
  return s + '</svg>';
}
