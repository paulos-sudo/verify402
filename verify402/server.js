/**
 * server.js — Verify402: Sandbox-Verify als x402-bezahlter Endpoint.
 *
 * POST /verify  → $0.03 pro Prüfung (x402, USDC)
 * GET  /        → kostenlose Service-Info (Discovery)
 *
 * Env:
 *   PAY_TO              Empfänger-Wallet (0x…)
 *   FACILITATOR_URL     x402-Facilitator (Default: https://x402.org/facilitator;
 *                       mit CDP-Keys: Coinbase-CDP-Facilitator)
 *   NETWORK             CAIP-2-Netz (Default: eip155:84532 = Base Sepolia;
 *                       Mainnet: eip155:8453 = Base)
 *   CDP_API_KEY_ID      Coinbase-CDP-API-Key-ID (nur Mainnet nötig)
 *   CDP_API_KEY_SECRET  Coinbase-CDP-API-Key-Secret (nur Mainnet nötig)
 *   PRICE_USD           Preis pro Prüfung (Default: $0.03)
 *   PORT                Default 4021
 */
const express = require("express");
const { paymentMiddleware, x402ResourceServer } = require("@x402/express");
const { ExactEvmScheme } = require("@x402/evm/exact/server");
const { HTTPFacilitatorClient } = require("@x402/core/server");
const {
  declareDiscoveryExtension,
  bazaarResourceServerExtension,
} = require("@x402/extensions/bazaar");
const { runJob } = require("./sandbox-runner");

const PAY_TO = process.env.PAY_TO || "0x0000000000000000000000000000000000000000";
const PORT = Number(process.env.PORT || 4021);
const PRICE = process.env.PRICE_USD || "$0.03";

// Facilitator: mit CDP-Keys → Coinbase (Mainnet-tauglich), sonst x402.org (Testnetz)
const CDP_KEY_ID = process.env.CDP_API_KEY_ID;
const CDP_KEY_SECRET = process.env.CDP_API_KEY_SECRET;
const CDP_FACILITATOR = "https://api.cdp.coinbase.com/platform/v2/x402";
const FACILITATOR_URL =
  process.env.FACILITATOR_URL || (CDP_KEY_ID ? CDP_FACILITATOR : "https://x402.org/facilitator");

// Netze: automatisch passend zum Facilitator — CDP kann Mainnet + Testnetz,
// x402.org nur Testnetz. Überschreibbar via NETWORKS="eip155:8453,eip155:84532".
const NETWORKS = (
  process.env.NETWORKS ||
  process.env.NETWORK ||
  (CDP_KEY_ID ? "eip155:8453,eip155:84532" : "eip155:84532")
)
  .split(",")
  .map((n) => n.trim())
  .filter(Boolean);
const NETWORK = NETWORKS[0];

/** Auth-Header für den CDP-Facilitator — Map pro Endpoint (Core-Contract). */
function cdpAuth() {
  if (!CDP_KEY_ID || !CDP_KEY_SECRET) return undefined;
  const { getAuthHeaders } = require("@coinbase/cdp-sdk/auth");
  const { host, pathname } = new URL(FACILITATOR_URL);
  const mk = (method, endpoint) =>
    getAuthHeaders({
      apiKeyId: CDP_KEY_ID,
      apiKeySecret: CDP_KEY_SECRET,
      requestMethod: method,
      requestHost: host,
      requestPath: `${pathname}/${endpoint}`,
    });
  return async () => ({
    verify: await mk("POST", "verify"),
    settle: await mk("POST", "settle"),
    supported: await mk("GET", "supported"),
  });
}

const app = express();
app.use(express.json({ limit: "1mb" }));

// ── Kostenlose Info-Route (Discovery / Gesundheitscheck) ─────────────────────
app.get("/", (_req, res) => {
  res.json({
    service: "verify402",
    description:
      "Sandbox-Verify für AI-Agenten: Code + Tests einsenden, isolierte Ausführung, strukturiertes Urteil. Bezahlung per x402.",
    endpoint: { method: "POST", path: "/verify", price: PRICE, networks: NETWORKS },
    request: { language: "python | node", code: "string", tests: "string" },
    response: { verdict: "pass | fail | error", reason: "string", stdout: "string", stderr: "string", durationMs: "number" },
  });
});

app.get("/health", (_req, res) => res.json({ ok: true }));

// ── x402-Bezahlschranke ──────────────────────────────────────────────────────
const facilitatorClient = new HTTPFacilitatorClient({
  url: FACILITATOR_URL,
  createAuthHeaders: cdpAuth(),
});
const resourceServer = new x402ResourceServer(facilitatorClient);
for (const net of NETWORKS) resourceServer.register(net, new ExactEvmScheme());
resourceServer.registerExtension(bazaarResourceServerExtension);

app.use(
  paymentMiddleware(
    {
      "POST /verify": {
        accepts: NETWORKS.map((net) => ({
          scheme: "exact",
          price: PRICE,
          network: net,
          payTo: PAY_TO,
        })),
        description:
          "Sandbox verification for AI agents: submit code + tests, get an executed pass/fail verdict with evidence.",
        extensions: declareDiscoveryExtension({
          method: "POST",
          bodyType: "json",
          input: {
            language: "python",
            code: "def add(a, b):\n    return a + b\n",
            tests:
              "import sys, os\nsys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))\nfrom code import add\nassert add(2, 3) == 5\nprint('OK')\n",
          },
          inputSchema: {
            properties: {
              language: { type: "string", enum: ["python", "node"], description: "Runtime for code + tests" },
              code: { type: "string", description: "The module under test (saved as code.py / code.js)" },
              tests: { type: "string", description: "Assertions importing the module; must exit non-zero on failure" },
            },
            required: ["language", "code", "tests"],
          },
          output: {
            example: {
              verdict: "pass",
              reason: "Alle Tests bestanden.",
              durationMs: 250,
              exitCode: 0,
              stdout: "OK\n",
              stderr: "",
            },
          },
        }),
      },
    },
    resourceServer,
  ),
);

// ── Der bezahlte Service ─────────────────────────────────────────────────────
app.post("/verify", async (req, res) => {
  const t0 = Date.now();
  const result = await runJob(req.body || {});
  console.log(
    `[verify] ${new Date().toISOString()} lang=${req.body?.language} verdict=${result.verdict} total=${Date.now() - t0}ms`,
  );
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`verify402 läuft auf :${PORT} | Preis ${PRICE} | Netz ${NETWORK}`);
  console.log(`Facilitator: ${FACILITATOR_URL} | payTo: ${PAY_TO}`);
});
