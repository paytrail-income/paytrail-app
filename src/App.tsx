import { useEffect, useState, type FormEvent } from 'react';
import { toCsv } from './csv';
import {
  DISCLAIMER,
  explorerLink,
  incomeTotals,
  IS_TESTNET,
  money,
  shortAddress,
  shortAmount,
  TESTNET_NOTICE,
  withLabels,
} from './statement';
import { CURRENCIES, LABELS, type Label, type Statement } from './types';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8787').replace(/\/$/, '');

const day = (date: Date) => date.toISOString().slice(0, 10);
const today = new Date();
const earliest = day(new Date(today.getTime() - 364 * 24 * 60 * 60 * 1000));

function save(name: string, blob: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function App() {
  const [address, setAddress] = useState('');
  const [own, setOwn] = useState('');
  const [currency, setCurrency] = useState<string>('usd');
  const [from, setFrom] = useState(earliest);
  const [to, setTo] = useState(day(today));
  const [result, setResult] = useState<Statement | null>(null);
  const [changes, setChanges] = useState<ReadonlyMap<string, Label>>(new Map());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [filter, setFilter] = useState<Label | 'all'>('all');

  // A free host puts the API to sleep when idle, so start waking it as the page opens.
  useEffect(() => {
    fetch(`${API_URL}/health`).catch(() => {});
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    // A secret key must never leave the browser.
    if ([address, ...own.split(/[\s,]+/)].some((a) => a.trim().toUpperCase().startsWith('S'))) {
      setError(
        'That looks like a secret key. Never share it. Use the public address, which starts with G.',
      );
      return;
    }
    setBusy(true);
    setResult(null);
    setChanges(new Map());
    const slowTimer = setTimeout(() => setSlow(true), 8000);
    try {
      const response = await fetch(`${API_URL}/statement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: address.trim(),
          currency,
          from,
          to,
          ownAddresses: own.split(/[\s,]+/).filter(Boolean),
        }),
      });
      // A host that is still waking the API can answer with a page that is not JSON.
      const body = await response.json().catch(() => null);
      if (!response.ok || !body) {
        throw new Error(body?.error ?? 'The server is not ready. Try again in a minute.');
      }
      setResult(body as Statement);
    } catch (caught) {
      setError(
        caught instanceof TypeError
          ? 'Could not reach the Paytrail API.'
          : (caught as Error).message || 'Something went wrong.',
      );
    } finally {
      clearTimeout(slowTimer);
      setSlow(false);
      setBusy(false);
    }
  }

  const statement = result && withLabels(result, changes);
  const rows = statement?.entries.filter((e) => filter === 'all' || e.label === filter) ?? [];
  const income = statement && incomeTotals(statement.entries);
  const fileName = statement
    ? `paytrail-${statement.address.slice(0, 4)}-${statement.address.slice(-4)}-${statement.from}-to-${statement.to}`
    : '';

  return (
    <main>
      <header>
        <h1>Paytrail</h1>
        <p>An income statement from your Stellar address. No login, and never a secret key.</p>
      </header>
      {IS_TESTNET && (
        <p role="status" className="testnet-banner">
          {TESTNET_NOTICE}
        </p>
      )}

      <form onSubmit={submit}>
        <label className="wide">
          Public address
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="G…"
            required
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <label>
          From
          <input type="date" value={from} min={earliest} max={to} onChange={(e) => setFrom(e.target.value)} required />
        </label>
        <label>
          To
          <input type="date" value={to} min={from} max={day(today)} onChange={(e) => setTo(e.target.value)} required />
        </label>
        <label>
          Currency
          <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="wide">
          Your other addresses (optional, so moves between them are not counted as income)
          <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="G…, G…" spellCheck={false} autoComplete="off" />
        </label>
        <button disabled={busy}>{busy ? 'Reading your payments…' : 'Make statement'}</button>
      </form>

      {slow && (
        <p role="status">
          Still working. A server that has been idle can take about a minute to wake up.
        </p>
      )}

      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}

      {statement && income && (
        <section>
          {statement.warnings.map((warning) => (
            <p className="warning" role="alert" key={warning}>
              {warning}
            </p>
          ))}

          <div className="summary">
            <div>
              <span>Total income</span>
              <strong>{money(income.total, statement.currency)}</strong>
              {income.withoutPrice > 0 && (
                <small>{income.withoutPrice} income row(s) have no price and are not counted.</small>
              )}
            </div>
            <div className="actions">
              <button
                type="button"
                onClick={() => save(`${fileName}.csv`, new Blob([toCsv(statement)], { type: 'text/csv' }))}
              >
                Download CSV
              </button>
              <button
                type="button"
                onClick={async () => (await import('./pdf')).toPdf(statement).save(`${fileName}.pdf`)}
              >
                Download PDF
              </button>
            </div>
          </div>

          <label className="filter">
            Show
            <select value={filter} onChange={(e) => setFilter(e.target.value as Label | 'all')}>
              <option value="all">all {statement.entries.length} rows</option>
              {LABELS.map((l) => (
                <option key={l} value={l}>
                  {l} ({statement.entries.filter((e) => e.label === l).length})
                </option>
              ))}
            </select>
          </label>

          {rows.length === 0 ? (
            <p>No payments to show for this choice.</p>
          ) : (
            <div className="table">
              <table>
                <thead>
                  <tr>
                    <th>Date (UTC)</th>
                    <th className="number">Amount</th>
                    <th className="number">Value on the day</th>
                    <th>Label</th>
                    <th>From / to</th>
                    <th>Proof</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr key={e.id}>
                      <td>{e.date.slice(0, 10)}</td>
                      <td className={`number ${e.direction}`}>
                        {e.direction === 'in' ? '+' : '−'}
                        {shortAmount(e.amount)}{' '}
                        <abbr title={e.asset.issuer ? `Issued by ${e.asset.issuer}` : 'Stellar lumens'}>
                          {e.asset.code}
                        </abbr>
                      </td>
                      <td className="number">{money(e.value, statement.currency)}</td>
                      <td>
                        <select
                          aria-label={`Label for ${e.date.slice(0, 10)} ${e.asset.code}`}
                          value={e.label}
                          onChange={(event) =>
                            setChanges(new Map(changes).set(e.id, event.target.value as Label))
                          }
                        >
                          {LABELS.map((l) => (
                            <option key={l}>{l}</option>
                          ))}
                        </select>
                        <small>{e.labelReason}</small>
                      </td>
                      <td>
                        <span title={e.counterparty ?? undefined}>{shortAddress(e.counterparty)}</span>
                        {e.receipt ? (
                          <small className="receipt">Payer confirmed: {e.receipt.reason}</small>
                        ) : (
                          e.memo && <small>{e.memo}</small>
                        )}
                      </td>
                      <td>
                        <a href={explorerLink(e)} target="_blank" rel="noreferrer">
                          View
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <footer>
        <p>{DISCLAIMER}</p>
        <p>
          Your statement is built when you ask and is not stored. Price data by{' '}
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
            CoinGecko
          </a>
          .
        </p>
      </footer>
    </main>
  );
}
