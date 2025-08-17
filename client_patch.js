// ---- client_patch.js (UI label change) ----
if (asset === 'TON') {
  predCapValue.textContent = `Price: $${data.capTon.toFixed(2)}`;
} else {
  predCapValue.textContent = `Market cap: ${data.capTon.toFixed(2)} TON`;
}
