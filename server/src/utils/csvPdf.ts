import type { HazardRecord } from '../db/types.js';

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Prevent CSV formula injection in Excel / Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateHazardsCsv(hazards: HazardRecord[]): string {
  const headers = [
    'hazard_id',
    'hazard_type',
    'severity',
    'verification_status',
    'latitude',
    'longitude',
    'confidence_score',
    'confirmations',
    'repaired_votes',
    'source',
    'is_demo',
    'description',
    'created_at',
    'updated_at',
  ];
  const rows = hazards.map((h) =>
    [
      h.hazard_id,
      h.hazard_type,
      h.severity,
      h.verification_status,
      h.latitude.toFixed(6),
      h.longitude.toFixed(6),
      h.confidence_score.toFixed(2),
      h.confirmations,
      h.repaired_votes,
      h.source,
      h.is_demo ? 'true' : 'false',
      h.description,
      h.created_at,
      h.updated_at,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\r\n');
}

function pdfEscapeText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a standards-compliant multi-page PDF document (PDF 1.4) with zero native dependencies.
 */
export function generateHazardsPdf(
  hazards: HazardRecord[],
  summary: {
    total: number;
    verified: number;
    unresolved: number;
    resolved: number;
    highSeverity: number;
    dateRangeLabel: string;
  },
): Buffer {
  const lines: string[] = [];
  lines.push('SPEEDBUMP MAP - MUNICIPAL ROAD HAZARD REPORT');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(`Filter Window: ${summary.dateRangeLabel}`);
  lines.push('------------------------------------------------------------------------');
  lines.push(
    `Total: ${summary.total}  |  Verified: ${summary.verified}  |  Unresolved: ${summary.unresolved}  |  Resolved: ${summary.resolved}  |  High Risk: ${summary.highSeverity}`,
  );
  lines.push('------------------------------------------------------------------------');
  lines.push('');

  if (hazards.length === 0) {
    lines.push('No hazards matched the selected criteria.');
  } else {
    hazards.forEach((h, idx) => {
      const tag = h.is_demo ? ' [DEMO]' : '';
      lines.push(
        `${idx + 1}. [${h.severity.toUpperCase()}] ${h.hazard_type.replace(/_/g, ' ').toUpperCase()} - ${h.verification_status}${tag}`,
      );
      lines.push(
        `   Coords: ${h.latitude.toFixed(5)}, ${h.longitude.toFixed(5)} | Confidence: ${Math.round(h.confidence_score * 100)}% | Votes: +${h.confirmations} / repaired:${h.repaired_votes} | Source: ${h.source}`,
      );
      const desc = (h.description || 'No description provided').slice(0, 95);
      lines.push(`   Note: ${desc}`);
      lines.push(`   Reported: ${h.created_at.slice(0, 19).replace('T', ' ')} UTC`);
      lines.push('');
    });
  }

  // Paginate lines (52 lines per US Letter page)
  const pageSize = 52;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += pageSize) {
    pages.push(lines.slice(i, i + pageSize));
  }
  if (pages.length === 0) pages.push(['SpeedBump Map Report']);

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font (Courier)
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  const pageObjNums: number[] = [];
  objects.push(''); // placeholder for Pages object 2
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

  for (const pageLines of pages) {
    const contentStreamLines = ['BT', '/F1 8.5 Tf', '42 756 Td', '13.5 TL'];
    pageLines.forEach((line, i) => {
      const safe = pdfEscapeText(line);
      if (i === 0) {
        contentStreamLines.push(`(${safe}) Tj`);
      } else {
        contentStreamLines.push(`T* (${safe}) Tj`);
      }
    });
    contentStreamLines.push('ET');
    const streamData = contentStreamLines.join('\n');
    const contentObjNum = objects.length + 1;
    objects.push(
      `<< /Length ${Buffer.byteLength(streamData, 'ascii')} >>\nstream\n${streamData}\nendstream`,
    );
    const pageObjNum = objects.length + 1;
    pageObjNums.push(pageObjNum);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    );
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'ascii');
}
