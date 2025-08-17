# Patch: Switch TON predictions from market cap to TON/USD price

This patch updates your project so that **TON prediction markets** use the **price of 1 TON in USD** as the index (with TWAP), instead of market capitalization.

## What’s included
- `server_patch.js` – drop-in replacements for:
  - `fetchTonPriceUsd()` – fetch TON price via CoinGecko (configurable URL + fallback).
  - `computeMarketCap(asset)` – returns `{ capTon }`, where for `TON` it returns **priceUsd**.
  - `computeTwapCap(asset, windowMin)` – TWAP based on repeated `computeMarketCap` calls. For `TON` this TWAP is over **priceUsd**.
- `client_patch.js` – snippet to replace your UI label so it shows **Price (USD)** for TON instead of “Market cap”.
- `env.sample` – environment variables to add.

> You only need to paste/merge the functions into your `server.js` and the small UI condition into `public/script.js` (or wherever you render the market index label).

---

## 1) Server changes (server.js)

1. **Add env config** near your other constants:
```js
const TON_PRICE_API_URL = process.env.TON_PRICE_API_URL || 'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd';
const TON_PRICE_USD_DEFAULT = process.env.TON_PRICE_USD_DEFAULT ? Number(process.env.TON_PRICE_USD_DEFAULT) : 4.0;
```

2. **Add/replace the helper** to fetch price:
Paste this function (or replace your existing one):
```js
async function fetchTonPriceUsd() {
  const https = require('https');
  const url = TON_PRICE_API_URL;
  return await new Promise((resolve) => {
    try {
      https.get(url, (r) => {
        let d = '';
        r.on('data', (c) => (d += c));
        r.on('end', () => {
          try {
            const j = JSON.parse(d);
            const p = j?.['the-open-network']?.usd;
            if (typeof p === 'number' && isFinite(p) && p > 0) return resolve(p);
          } catch {}
          return resolve(TON_PRICE_USD_DEFAULT);
        });
      }).on('error', () => resolve(TON_PRICE_USD_DEFAULT));
    } catch {
      resolve(TON_PRICE_USD_DEFAULT);
    }
  });
}
```

3. **Update `computeMarketCap(asset)`** so `TON` uses price:
Replace your function with this version:
```js
async function computeMarketCap(asset) {
  // For TON we use the USD price of 1 TON as the index
  if (asset === 'TON') {
    const priceUsd = await fetchTonPriceUsd().catch(() => TON_PRICE_USD_DEFAULT);
    return { capTon: Number(priceUsd) || TON_PRICE_USD_DEFAULT };
  }

  // ... keep your existing GIFTS/STICKERS logic below ...
  // Must return { capTon: number } for those as before
  // Example:
  // const capTon = await computeJettonMarketCapInTon(asset);
  // return { capTon };
}
```

4. **Update `computeTwapCap(asset, windowMin)`** to TWAP TON price:
(If you already have TWAP, ensure it calls `computeMarketCap('TON')` repeatedly.)
```js
async function computeTwapCap(asset, windowMin = 15, points = 15) {
  const now = Date.now();
  const stepMs = Math.max(1, Math.floor((windowMin * 60 * 1000) / points));
  const samples = [];
  for (let i = 0; i < points; i++) {
    // You may want to backfill historical values; here we sample current endpoint N times
    // If you have a historical price source, replace this with real timestamps.
    const { capTon } = await computeMarketCap(asset);
    if (typeof capTon === 'number' && isFinite(capTon)) samples.push(capTon);
    await new Promise((r) => setTimeout(r, 10)); // tiny delay to avoid tight loop
  }
  if (!samples.length) return null;
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  return avg;
}
```

> Your **settlement code** can remain the same if it already uses `computeTwapCap(asset, N)` for `strike`/`settleCap`. The only change is that `TON` now measures **USD price**.

---

## 2) Client/UI changes (public/script.js)

Wherever you render the index label for predictions (e.g., in a function like `refreshMarketCap()`), use:
```js
if (asset === 'TON') {
  predCapValue.textContent = `Price: $${data.capTon.toFixed(2)}`;
} else {
  predCapValue.textContent = `Market cap: ${data.capTon.toFixed(2)} TON`;
}
```

This switches TON to show **Price (USD)**, other assets still show market cap in TON.

---

## 3) Environment variables

Add these to your hosting environment (Render/Railway/etc.):

```
TON_PRICE_API_URL=https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd
TON_PRICE_USD_DEFAULT=4.2
```

You can change `TON_PRICE_API_URL` to any other trusted oracle.  
`TON_PRICE_USD_DEFAULT` is a safe fallback for offline/ratelimit cases.

---

## 4) Quick test

```
# Get current TON index (USD price)
GET /api/market_cap?asset=TON
→ { "capTon": 4.25 }  // example

# Open a prediction market for TON for 1 minute
POST /api/prediction/open
{ "userId":"u1","asset":"TON","direction":"above","amount":10,"expiryMinutes":1 }

# After ~65s settle
POST /api/prediction/settle
{ "marketId": 1 }
```

If your settle logic uses `TWAP`, it will now compare **TON/USD** TWAP vs **strike** (price at open).

---

## Notes
- For accurate TWAP, ideally sample **historical price candles** from your price provider rather than refetching the current spot multiple times. This patch keeps your current architecture but changes the meaning of the TON index.
- Keep your existing fees/limits/ledgers — they don’t change with this patch.
