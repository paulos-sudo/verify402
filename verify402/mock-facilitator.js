/**
 * mock-facilitator.js — lokaler Facilitator-Ersatz für Tests ohne Testnet-Guthaben.
 *
 * Beantwortet die drei Facilitator-Endpunkte (/supported, /verify, /settle)
 * immer positiv, sofern eine formal gültige Zahlungs-Payload ankommt.
 * NUR FÜR DIE LOKALE DEMO — live übernimmt das z. B. x402.org oder Coinbase CDP.
 */
const express = require("express");

const PORT = Number(process.env.PORT || 4020);
const NETWORK = process.env.NETWORK || "eip155:84532";

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/supported", (_req, res) => {
  res.json({
    kinds: [{ x402Version: 2, scheme: "exact", network: NETWORK }],
    extensions: [],
    signers: {},
  });
});

app.post("/verify", (req, res) => {
  const payload = req.body?.paymentPayload;
  const payer =
    payload?.payload?.authorization?.from || payload?.payload?.from || "0xunknown";
  const ok = Boolean(payload?.payload?.signature);
  console.log(`[facilitator] verify from=${payer} valid=${ok}`);
  res.json(ok ? { isValid: true, payer } : { isValid: false, invalidReason: "missing_signature" });
});

app.post("/settle", (req, res) => {
  const payload = req.body?.paymentPayload;
  const payer =
    payload?.payload?.authorization?.from || payload?.payload?.from || "0xunknown";
  const fakeTx = "0x" + "ab".repeat(32);
  console.log(`[facilitator] settle from=${payer} tx=${fakeTx}`);
  res.json({ success: true, transaction: fakeTx, network: NETWORK, payer });
});

app.listen(PORT, () => console.log(`Mock-Facilitator läuft auf :${PORT} (${NETWORK})`));
