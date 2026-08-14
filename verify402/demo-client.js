/**
 * demo-client.js — spielt den kompletten Ablauf eines zahlenden Agenten durch.
 *
 * 1. Anfrage ohne Zahlung  → Server antwortet 402 mit Preis
 * 2. Client signiert Zahlung (EIP-3009-Autorisierung) und wiederholt
 * 3. Server prüft Zahlung beim Facilitator, führt Code aus, liefert Urteil
 *
 * Durchläufe: (a) fehlerhafter Code → fail, (b) korrigierter Code → pass.
 */
const { wrapFetchWithPaymentFromConfig, decodePaymentResponseHeader } = require("@x402/fetch");
const { ExactEvmScheme } = require("@x402/evm");
const { privateKeyToAccount, generatePrivateKey } = require("viem/accounts");

const BASE_URL = process.env.BASE_URL || "http://localhost:4021";
const NETWORK = process.env.NETWORK || "eip155:84532";

// Das "Wallet" des Agenten — für die Demo frisch erzeugt.
const account = privateKeyToAccount(process.env.AGENT_KEY || generatePrivateKey());

const payingFetch = wrapFetchWithPaymentFromConfig(fetch, {
  schemes: [{ network: NETWORK, client: new ExactEvmScheme(account) }],
});

const buggyCode = `def add(a, b):\n    return a - b  # Bug!\n`;
const fixedCode = `def add(a, b):\n    return a + b\n`;
const tests = `from code import add\nassert add(2, 3) == 5, f"add(2,3) lieferte {add(2,3)}"\nassert add(-1, 1) == 0\nprint("OK: 2 Tests bestanden")\n`;
// -I verhindert cwd-Import; deshalb sys.path-Zeile in den Tests:
const testHeader = `import sys, os\nsys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))\n`;

async function step(label, code) {
  console.log(`\n── ${label} `.padEnd(60, "─"));
  // Erst zeigen, was ohne Zahlung passiert:
  const bare = await fetch(`${BASE_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "python", code, tests: testHeader + tests }),
  });
  console.log(`Ohne Zahlung:  HTTP ${bare.status} ${bare.status === 402 ? "(Payment Required ✓)" : ""}`);
  const prHeader = bare.headers.get("payment-required");
  if (prHeader) {
    const pr = JSON.parse(Buffer.from(prHeader, "base64").toString("utf8"));
    const a = pr.accepts?.[0];
    if (a) console.log(`Preisansage:   ${a.scheme} | ${a.network} | ${Number(a.amount) / 1e6} USDC (Asset ${a.asset.slice(0, 10)}…) an ${a.payTo.slice(0, 10)}…`);
  }

  // Jetzt mit automatischer Bezahlung:
  const res = await payingFetch(`${BASE_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "python", code, tests: testHeader + tests }),
  });
  const settle = res.headers.get("payment-response") || res.headers.get("x-payment-response");
  if (settle) {
    try {
      const s = decodePaymentResponseHeader(settle);
      console.log(`Bezahlt:       ✓ tx=${(s.transaction || "").slice(0, 14)}… payer=${(s.payer || "").slice(0, 10)}…`);
    } catch { console.log("Bezahlt:       ✓ (Settle-Header vorhanden)"); }
  }
  const verdict = await res.json();
  console.log(`Urteil:        ${verdict.verdict?.toUpperCase()} — ${verdict.reason}`);
  if (verdict.stdout?.trim()) console.log(`stdout:        ${verdict.stdout.trim().split("\n").slice(-2).join(" | ")}`);
  if (verdict.verdict === "fail" && verdict.stderr?.trim()) {
    console.log(`Fehlerauszug:  ${verdict.stderr.trim().split("\n").slice(-1)[0]}`);
  }
  return verdict;
}

(async () => {
  console.log(`Agent-Wallet: ${account.address}`);
  const r1 = await step("Durchlauf 1: Agent schickt fehlerhaften Code", buggyCode);
  const r2 = await step("Durchlauf 2: Agent hat den Bug gefixt", fixedCode);
  console.log("\n" + "═".repeat(60));
  console.log(`Ergebnis: Durchlauf 1 → ${r1.verdict}, Durchlauf 2 → ${r2.verdict}`);
  console.log("Der Agent hat 2× je $0.03 bezahlt und zweimal ein belastbares Urteil erhalten.");
})().catch((e) => { console.error("Demo fehlgeschlagen:", e.message); process.exit(1); });
