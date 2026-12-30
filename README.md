# Paytrail

**Live demo:** https://paytrail-income-app.onrender.com. It runs on a free plan, so the first
statement after a quiet spell can take about a minute.

An income statement from your Stellar address, for freelancers, bounty winners and
Wave contributors who need to show what they earned: for taxes, a bank or a visa
application. No login, and never a secret key.

![The form beside a sample statement, with income highlighted in yellow](docs/screenshot.jpg)

*The payments in the sample statement are made up.*

- Every payment in and out for the last 12 months, including Soroban transfers
- A label on each: income, transfer, swap, fee or other. Change any of them.
- Its value in USD, GBP or CAD on the day
- CSV and PDF downloads with a transaction link on every row

A statement is a record of payments. **It is not tax advice.**

The other parts: the [backend](https://github.com/paytrail-income/paytrail-backend) and the
[receipts contract](https://github.com/paytrail-income/paytrail-contracts).

## Run it

You need Node 22 or newer and the API from
[paytrail-backend](https://github.com/paytrail-income/paytrail-backend) running on port 8787.

```sh
npm ci
npm run dev
```

Open http://localhost:5173.

| Setting | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8787` | Where the API is |
| `VITE_NETWORK` | `public` | `testnet` points the transaction links at testnet |

`npm run build` writes a static site to `dist/` that any free static host can serve.
The free demo setup is in the backend's
[DEPLOY.md](https://github.com/paytrail-income/paytrail-backend/blob/paytrail/DEPLOY.md).

## Privacy

The address is sent to the API to build the statement and is not stored or put in
the page URL. CSV and PDF files are made in your browser.

## Not done yet

- Currencies NGN, KES, GHS, INR, BRL and EUR.
- Combining several addresses into one statement.
- Saving changed labels: they reset when you reload.
- Koinly and QuickBooks exports, and translated statements.
- The PDF cannot show memos written in non-Latin alphabets.

## License

[MIT](LICENSE)
