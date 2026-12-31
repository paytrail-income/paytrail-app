import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../src/csv';
import { memoForPdf, safePdfText, toPdf } from '../src/pdf';
import { incomeTotals, money, shortAmount, withLabels } from '../src/statement';
import type { Entry, Statement } from '../src/types';

const entry = (overrides: Partial<Entry> = {}): Entry => ({
  id: '1',
  date: '2026-12-01T10:00:00Z',
  operationId: '1',
  txHash: 'abc123',
  direction: 'in',
  asset: { code: 'USDC', issuer: 'GISSUER' },
  amount: '100.0000000',
  counterparty: 'GPAYER',
  memo: null,
  receipt: null,
  label: 'income',
  labelReason: 'Money received',
  price: 1,
  value: 100,
  ...overrides,
});

const statement = (entries: Entry[], warnings: string[] = []): Statement => ({
  address: 'GME',
  currency: 'usd',
  from: '2026-01-01',
  to: '2026-12-29',
  generatedAt: '2026-12-29T12:00:00Z',
  entries,
  warnings,
});

describe('totals', () => {
  it('follows the labels the user chose', () => {
    const changed = withLabels(
      statement([entry(), entry({ id: '2', value: 40 })]),
      new Map([['2', 'transfer']]),
    );
    expect(incomeTotals(changed.entries)).toEqual({ total: 100, withoutPrice: 0 });
  });

  it('counts income that has no price instead of guessing one', () => {
    expect(incomeTotals([entry({ price: null, value: null })])).toEqual({
      total: 0,
      withoutPrice: 1,
    });
    expect(money(null, 'usd')).toBe('no price found');
  });

  it('shortens amounts without changing them', () => {
    expect(shortAmount('100.0000000')).toBe('100');
    expect(shortAmount('0.0000100')).toBe('0.00001');
  });
});

describe('CSV', () => {
  it('stops a sender’s memo from running as a spreadsheet formula', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+1')).toBe("'+1");
  });

  it('puts a transaction link on every row and says it is not tax advice', () => {
    const csv = toCsv(statement([entry(), entry({ id: '2', txHash: '' })]));
    expect(csv).toContain('https://stellar.expert/explorer/public/tx/abc123');
    expect(csv).toContain('https://stellar.expert/explorer/public/op/1');
    expect(csv).toContain('not tax advice');
  });

  it('shows warnings at the top', () => {
    expect(toCsv(statement([], ['INCOMPLETE'])).startsWith('WARNING,INCOMPLETE')).toBe(true);
  });
});

describe('PDF', () => {
  it('builds a document with a link on every row', () => {
    const pdf = toPdf(statement([entry(), entry({ id: '2', txHash: 'def456' })])).output();
    expect(pdf.startsWith('%PDF')).toBe(true);
    expect(pdf).toContain('/tx/abc123');
    expect(pdf).toContain('/tx/def456');
    expect(pdf).toContain('not tax advice');
  });

  it('keeps Cyrillic, Greek, and Vietnamese memo text readable', () => {
    const memo = 'Привет Δοκιμή Xin chào';
    expect(safePdfText(memo)).toBe(memo);
    expect(memoForPdf(entry({ memo }))).toBe(memo);
    expect(toPdf(statement([entry({ memo })])).output()).toContain('/NotoSans');
  });

  it('uses a clear replacement for scripts the PDF font does not cover', () => {
    expect(safePdfText('付款')).toBe('[see transaction]');
    expect(memoForPdf(entry({ memo: 'مرحبا' }))).toBe('[see transaction]');
  });
});
