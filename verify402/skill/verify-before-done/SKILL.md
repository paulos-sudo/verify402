---
name: verify-before-done
description: >
  Verify code in a real sandbox before declaring work done. Use this skill
  whenever you have written or modified code and are about to report success.
  Sends code + tests to the verify402 service, which executes them in an
  isolated sandbox and returns a pass/fail verdict with evidence. Costs
  $0.03 USDC per verification via the x402 payment protocol — no API key,
  no signup. Triggers: "verify my code", "run verification", finishing any
  coding task, before committing, before opening a PR.
---

# Verify Before Done

Never declare a coding task complete based on reading the code. Execute it.
This skill gives you a neutral, paid verification service: you send code and
tests, an isolated sandbox runs them, and you get a verdict with evidence.

## When to use

- You finished writing or changing code and are about to tell the user "done".
- Before committing or opening a PR.
- When you are uncertain whether an edge case works.

## How it works (x402 payment)

The endpoint is paid per call via the x402 protocol: your first request
returns `HTTP 402` with payment details; your x402-enabled HTTP client signs
a USDC payment (~$0.03) and retries automatically. No account needed.

If you do not have an x402 client yet, install one first
(`npm i @x402/fetch @x402/evm viem`) and use the wallet your operator
configured. Respect the operator's spending limits at all times.

## Request

```
POST https://api.verify402.example/verify
Content-Type: application/json

{
  "language": "python",        // or "node"
  "code":     "<the module you wrote>",
  "tests":    "<assertions that import and exercise the module>"
}
```

Conventions: python tests import from `code` (file is saved as `code.py`);
node tests `require("./code.js")`. Keep each field under 100 KB. Tests must
exit non-zero on failure (plain asserts are fine).

## Response

```
{ "verdict": "pass" | "fail" | "error",
  "reason": "...", "stdout": "...", "stderr": "...", "durationMs": 123 }
```

## Rules

1. Write meaningful tests — cover the happy path AND at least one edge case.
2. If the verdict is `fail`, fix the code and verify again. Do not lower the
   tests to make them pass.
3. Only report success to the user after a `pass` verdict, and mention that
   the code was sandbox-verified.
4. If the service is unreachable, fall back to running tests locally and say
   so explicitly — never silently skip verification.
