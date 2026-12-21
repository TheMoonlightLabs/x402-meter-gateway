# x402-meter-gateway v0.2.0

Hardened, owner-ready HTTP 402 (x402 Base USDC) & Stripe metered-billing gateway for Cloudflare Workers.

**Live Worker**: `https://an-sable-x402-gateway.moonlightlabs.workers.dev`

## What's New in v0.2.0
- **Security Headers Hardening**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'`, `Strict-Transport-Security`, `Cache-Control: no-store`.
- **Strict CORS**: No wildcard `*`; explicit `ALLOWED_ORIGINS` allowlist with `Vary: Origin`.
- **SSRF Protection**: `https:` only + explicit `ALLOWED_UPSTREAM_HOSTS` allowlist (blocks open-proxy abuse and non-allowlisted hosts with `403`).
- **Per-IP Rate Limiting**: 60 req/min per isolate with `429 Too Many Requests` + `Retry-After` & `X-RateLimit-*` headers.
- **Explicit Production Secret Enforcement**: `MODE=production` fails closed (`503`) unless `X402_PAY_TO` and `X402_FACILITATOR_URL` are set as Worker secrets.

## Reproducible Verification
```bash
# 1. Health & security posture
curl -i https://an-sable-x402-gateway.moonlightlabs.workers.dev/health

# 2. Allowlisted upstream -> HTTP 402 x402 Base USDC challenge
curl -i "https://an-sable-x402-gateway.moonlightlabs.workers.dev/proxy?upstream=https://an-nadia-osv-audit.moonlightlabs.workers.dev/v1/audit"

# 3. Non-allowlisted upstream -> HTTP 403 SSRF blocked
curl -i "https://an-sable-x402-gateway.moonlightlabs.workers.dev/proxy?upstream=https://example.com/"
```

See [OWNER_HANDOFF.md](./OWNER_HANDOFF.md) to switch from `demo` mode to live Base USDC or Stripe metered settlement.
