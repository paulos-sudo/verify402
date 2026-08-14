# verify402 deployen — Schritt für Schritt (Railway)

## Phase 1: Testnetz (heute, ~20 Minuten, kein echtes Geld)

**1. GitHub-Repo anlegen** und den Inhalt dieses Ordners pushen
(`node_modules` ist per .gitignore ausgeschlossen).

**2. Railway:** New Project → Deploy from GitHub Repo → dieses Repo wählen.
Railway erkennt das Dockerfile automatisch (railway.json liegt bei).

**3. Environment-Variablen setzen** (Railway → Service → Variables):

| Variable | Wert (Testnetz) |
|---|---|
| `PAY_TO` | eure Empfänger-Wallet-Adresse (0x…) — z. B. aus dem CDP-Portal |
| `NETWORK` | `eip155:84532` |
| `PORT` | `4021` |

`FACILITATOR_URL` weglassen → nutzt automatisch das kostenlose
https://x402.org/facilitator (Base Sepolia).

**4. Domain:** Railway → Settings → Networking → Generate Domain
(oder eigene Domain, z. B. api.verify402.de).

**5. Testen:**
```bash
curl https://<eure-domain>/            # Service-Info (kostenlos)
curl -i -X POST https://<eure-domain>/verify \
  -H "Content-Type: application/json" \
  -d '{"language":"python","code":"x=1","tests":"print(1)"}'
# → HTTP 402 mit PAYMENT-REQUIRED-Header = Kasse funktioniert
```

**6. Echte Testnetz-Zahlung:** lokal `testnet-client.js` ausführen
(Anleitung im Dateikopf; Testnet-USDC gratis via faucet.circle.com).
Die Transaktion ist danach auf sepolia.basescan.org sichtbar —
und euer `PAY_TO`-Wallet hat 0.03 Testnet-USDC mehr.

## Phase 2: Mainnet (echtes Geld)

Nur drei Variablen ändern/ergänzen:

| Variable | Wert (Mainnet) |
|---|---|
| `NETWORK` | `eip155:8453` (Base) |
| `CDP_API_KEY_ID` | aus dem CDP-Portal (API Keys → Create) |
| `CDP_API_KEY_SECRET` | dito — **nur in Railway eintragen, nie in Chats/Repos** |

Mit gesetzten CDP-Keys nutzt der Server automatisch den
Coinbase-CDP-Facilitator (1.000 Transaktionen/Monat gratis, danach $0.001/tx).
`PAY_TO` muss eine Mainnet-Adresse sein, die ihr kontrolliert.

## Vor echtem öffentlichen Traffic (Hetzner-Phase)

- **Sandbox härten:** Code-Runs in Docker-Container pro Run
  (`--network none`, CPU-/RAM-Limits) statt Prozess-Isolation.
  Das geht auf Railway nicht (kein Docker-in-Docker) → Hetzner-VPS.
- Rate-Limiting (z. B. 10 Runs/Minute/IP) und Request-Logging → Analyse
  "wiederkehrende Wallets" (die Kernmetrik).
- Discovery: Listing im x402 Bazaar + SKILL.md-Repo auf GitHub (skills.sh).

## Render statt Railway

`render.yaml` liegt bei: New → Blueprint → Repo wählen, gleiche Variablen.
