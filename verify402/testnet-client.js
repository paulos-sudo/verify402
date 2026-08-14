/**
 * testnet-client.js — echter Zahlungs-Test gegen den deployten Service (Base Sepolia).
 *
 * Voraussetzungen:
 *   1. AGENT_KEY: Private Key eines Testnet-Wallets (0x…)
 *      → neues Wallet erzeugen: node -e "console.log(require('viem/accounts').generatePrivateKey())"
 *   2. Testnet-USDC aufs Wallet: https://faucet.circle.com (Netz: Base Sepolia)
 *   3. BASE_URL: die deployte Service-URL, z. B. https://verify402.up.railway.app
 *
 * Aufruf:
 *   AGENT_KEY=0x… BASE_URL=https://… node testnet-client.js
 */
const { wrapFetchWithPaymentFromConfig, decodePaymentResponseHeader } = require("@x402/fetch");
const { ExactEvmScheme } = require("@x402/evm");
const { privateKeyToAccount } = require("viem/accounts");

const BASE_URL = process.env.BASE_URL;
const NETWORK = process.env.NETWORK || "eip155:84532";

if (!process.env.AGENT_KEY || !BASE_URL) {
  console.error("Bitte AGENT_KEY und BASE_URL setzen (siehe Kopfkommentar).");
  process.exit(1);
}

const account = privateKeyToAccount(process.env.AGENT_KEY);
const payingFetch = wrapFetchWithPaymentFromConfig(fetch, {
  schemes: [{ network: NETWORK, client: new ExactEvmScheme(account) }],
});

(async () => {
  console.log(`Wallet: ${account.address} → ${BASE_URL}/verify (${NETWORK})`);
  const res = await payingFetch(`${BASE_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language: "python",
      code: "def add(a, b):\n    return a + b\n",
      tests:
        "import sys, os\nsys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))\n" +
        "from code import add\nassert add(2, 3) == 5\nprint('OK')\n",
    }),
  });
  console.log(`HTTP ${res.status}`);
  const settle = res.headers.get("payment-response") || res.headers.get("x-payment-response");
  if (settle) {
    const s = decodePaymentResponseHeader(settle);
    console.log(`Bezahlt ✓  tx=${s.transaction}  (auf https://sepolia.basescan.org nachschlagbar)`);
  }
  console.log("Urteil:", await res.json());
})().catch((e) => { console.error("Fehler:", e.message); process.exit(1); });
