// Mengenali jenis dokumen lalu memanggil parser yang sesuai.
import { isSustainalyticsReport, parseSustainalytics } from './sustainalytics.js?v=2.5.2';
import { isMsciReport, isMsciMethodology, parseMsci } from './msci.js?v=2.5.2';
import { isSustainabilityReport, parseSustainabilityReport } from './sr.js?v=2.4';

export function analyzeDocument(pages) {
  const head = pages.slice(0, 2).map((l) => l.join(' ')).join(' ');
  if (isMsciMethodology(pages)) {
    const v = /(January|February|March|April|May|June|July|August|September|October|November|December) (20\d{2})/.exec(head);
    return { type: 'methodology', provider: 'msci', label: 'Metodologi MSCI ESG Ratings', version: v ? `${v[1]} ${v[2]}` : null };
  }
  if (/ESG Risk Ratings/i.test(head) && /Methodology/i.test(head) && !/Risk Rating Report/i.test(head)) {
    const v = /Version (\d+(?:\.\d+)*)/i.exec(head);
    return { type: 'methodology', provider: 'sustainalytics', label: 'Metodologi Sustainalytics ESG Risk Ratings', version: v ? v[1] : null };
  }
  if (isSustainalyticsReport(pages)) return parseSustainalytics(pages);
  if (isMsciReport(pages)) return parseMsci(pages);
  if (isSustainabilityReport(pages)) return parseSustainabilityReport(pages);
  return { type: 'unknown' };
}
