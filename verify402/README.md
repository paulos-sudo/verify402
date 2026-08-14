# verify402 — Sandbox-Verify als x402-Service (Prototyp)

Ein bezahlter Prüf-Endpoint für AI-Agenten: Code + Tests einsenden, isolierte
Ausführung, belastbares Urteil. Bezahlung pro Aufruf ($0.03 USDC) über das
x402-Protokoll — ohne Registrierung, ohne API-Key.

## Komponenten

| Datei | Zweck |
|---|---|
| `server.js` | Express-Server mit x402-Bezahlschranke (v2, `@x402/express`) und `POST /verify` |
| `sandbox-runner.js` | Führt Code + Tests isoliert aus (Python/Node, 10s-Timeout, temp. Verzeichnis) |
| `mock-facilitator.js` | Lokaler Facilitator-Ersatz für Demos ohne Testnet-Guthaben |
| `demo-client.js` | Simuliert einen zahlenden Agenten (402 → Zahlung signieren → Urteil) |
| `skill/verify-before-done/SKILL.md` | Die Vertriebs-Anleitung für Agenten (skills.sh-Repo) |

## Demo lokal ausführen

```bash
npm install
node mock-facilitator.js &                                   # Port 4020
FACILITATOR_URL=http://localhost:4020 PAY_TO=0x1111... node server.js &   # Port 4021
node demo-client.js
```

Erwartete Ausgabe: Durchlauf 1 (Code mit Bug) → `FAIL` mit Fehlerbeweis,
Durchlauf 2 (gefixt) → `PASS`. Beide Male: erst `HTTP 402` mit Preisansage
(0.03 USDC, Base Sepolia), dann automatische Zahlung, dann Ergebnis.

## Von der Demo zum Live-Betrieb

1. **Testnetz:** `FACILITATOR_URL=https://x402.org/facilitator` setzen (kostenlos,
   Base Sepolia). Client-Wallet braucht Testnet-USDC vom Circle-Faucet.
2. **Mainnet:** Coinbase-CDP-Facilitator eintragen (1.000 tx/Monat gratis,
   danach $0.001/tx), `NETWORK=eip155:8453` (Base), `PAY_TO=<euer Wallet>`.
3. **Härtung der Sandbox (Pflicht vor Live!):** Ausführung in Container/microVM
   pro Run (z. B. Firecracker/gVisor/Docker mit `--network none`), CPU/RAM-Limits.
   Die Prozess-Isolation des Prototyps reicht für echte Fremd-Workloads nicht.
4. **Deploy:** kleiner VPS + Domain + TLS. Logging pro Call ist eingebaut
   (Wallet, Verdict, Dauer) — Basis für die Kennzahl "wiederkehrende Wallets".
5. **Discovery:** Endpoint im x402 Bazaar listen, SKILL.md in ein öffentliches
   GitHub-Repo (→ skills.sh), optional MCP-Wrapper.

## Preislogik

$0.03/Prüfung, Kosten pro Run wenige Millisekunden CPU → Marge > 90 %.
Später: Tiering (Schnellprüfung $0.01, Deep-Verify mit Coverage $0.10).
