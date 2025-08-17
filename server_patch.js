// ---- server_patch.js (drop-in fragments) ----

// 1) ENV
const TON_PRICE_API_URL = process.env.TON_PRICE_API_URL || 'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd';
const TON_PRICE_USD_DEFAULT = process.env.TON_PRICE_USD_DEFAULT ? Number(process.env.TON_PRICE_USD_DEFAULT) : 4.0;

// 2) PRICE FETCH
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

// 3) INDEX FOR ASSET
async function computeMarketCap(asset) {
  if (asset === 'TON') {
    const priceUsd = await fetchTonPriceUsd().catch(() => TON_PRICE_USD_DEFAULT);
    return { capTon: Number(priceUsd) || TON_PRICE_USD_DEFAULT };
  }
  // ... keep your GIFTS/STICKERS logic, and return { capTon } ...
}

// 4) TWAP
async function computeTwapCap(asset, windowMin = 15, points = 15) {
  const samples = [];
  for (let i = 0; i < points; i++) {
    const { capTon } = await computeMarketCap(asset);
    if (typeof capTon === 'number' && isFinite(capTon)) samples.push(capTon);
    await new Promise((r) => setTimeout(r, 10));
  }
  if (!samples.length) return null;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}
