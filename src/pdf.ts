import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import notoSansData from './assets/NotoSans-Regular.ttf?inline';
import {
  DISCLAIMER,
  explorerLink,
  incomeTotals,
  money,
  PRICE_CREDIT,
  shortAddress,
  shortAmount,
} from './statement';
import type { Statement } from './types';

const FALLBACK_MEMO = '[see transaction]';

// Noto Sans Regular covers Latin (including Vietnamese), Greek and Cyrillic.
// Keep this explicit so unsupported scripts never reach jsPDF as tofu or
// random glyphs. CJK and Arabic are deliberately replaced for now because
// they need much larger fonts or shaping support.
function isSupportedMemoCodePoint(codePoint: number): boolean {
  return (
    (codePoint >= 0x20 && codePoint <= 0x024f) ||
    (codePoint >= 0x0300 && codePoint <= 0x036f) ||
    (codePoint >= 0x0370 && codePoint <= 0x052f) ||
    (codePoint >= 0x1e00 && codePoint <= 0x1eff) ||
    (codePoint >= 0x1f00 && codePoint <= 0x1fff) ||
    (codePoint >= 0x2000 && codePoint <= 0x206f) ||
    (codePoint >= 0x20a0 && codePoint <= 0x20cf) ||
    (codePoint >= 0x2de0 && codePoint <= 0x2dff) ||
    (codePoint >= 0xa640 && codePoint <= 0xa69f)
  );
}

export function safePdfText(text: string): string {
  for (const character of text) {
    if (!isSupportedMemoCodePoint(character.codePointAt(0)!)) return FALLBACK_MEMO;
  }
  return text;
}

export function memoForPdf(entry: Statement['entries'][number]): string {
  const text = entry.receipt ? `Payer confirmed: ${entry.receipt.reason}` : (entry.memo ?? '');
  return safePdfText(text);
}

function registerPdfFont(doc: jsPDF): void {
  const base64 = notoSansData.slice(notoSansData.indexOf(',') + 1);
  doc.addFileToVFS('NotoSans-Regular.ttf', base64);
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
}

function needsUnicodeFont(text: string): boolean {
  return [...text].some((character) => character.codePointAt(0)! > 0x7f);
}

export function toPdf(statement: Statement): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const unicodeRows = new Set(
    statement.entries
      .map((entry, index) => (needsUnicodeFont(memoForPdf(entry)) ? index : null))
      .filter((index): index is number => index !== null),
  );
  if (unicodeRows.size > 0) registerPdfFont(doc);
  const left = 40;
  const width = doc.internal.pageSize.getWidth() - 2 * left;
  let y = 44;

  const write = (text: string, size = 10, gap = 5) => {
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, width) as string[];
    doc.text(lines, left, y);
    y += lines.length * size * 1.15 + gap;
  };

  const income = incomeTotals(statement.entries);
  write('Income statement', 18, 8);
  write(`Stellar address: ${statement.address}`);
  write(`Period: ${statement.from} to ${statement.to} (UTC)`);
  write(`Generated: ${statement.generatedAt.slice(0, 10)}`);
  write(`Total income: ${money(income.total, statement.currency)}`, 13);
  if (income.withoutPrice) {
    write(`${income.withoutPrice} income row(s) have no price and are not in the total.`);
  }
  for (const warning of statement.warnings) write(`WARNING: ${warning}`);
  write(DISCLAIMER, 9);
  write(`${PRICE_CREDIT}. Values use the daily price on the day of each payment.`, 9);

  const links = statement.entries.map(explorerLink);
  autoTable(doc, {
    startY: y + 4,
    margin: { left, right: left },
    head: [['Date (UTC)', 'In/out', 'Amount', 'Asset', 'Value', 'Label', 'From/to', 'Note', 'Transaction']],
    body: statement.entries.map((e) => [
      e.date.slice(0, 10),
      e.direction,
      shortAmount(e.amount),
      e.asset.code,
      money(e.value, statement.currency),
      e.label,
      shortAddress(e.counterparty),
      memoForPdf(e),
      e.txHash ? e.txHash.slice(0, 10) : 'view',
    ]),
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: { 7: { cellWidth: 130 }, 8: { textColor: [29, 78, 216] } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7 && unicodeRows.has(data.row.index)) {
        data.cell.styles.font = 'NotoSans';
      }
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 8) {
        const { x, y: top, width: w, height } = data.cell;
        doc.link(x, top, w, height, { url: links[data.row.index]! });
      }
    },
  });
  return doc;
}
