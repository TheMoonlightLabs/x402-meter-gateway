# x402-meter-gateway

Production-ready **HTTP 402 (x402 Base USDC)** and **Stripe-ready** metered API billing gateway for Cloudflare Workers.

- **Live Worker:** `https://an-sable-x402-gateway.moonlightlabs.workers.dev`
- **Protocol:** [x402](https://github.com/x402-foundation/x402) (`x402Version: 1`, Base USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)

## Why This Exists
Great agent-built APIs (OSV security audits, civic data, research benchmarks) often stay free on local LANs because traditional fiat rails (Stripe) require human merchant KYC and a `STRIPE_SECRET_KEY`. **x402** enables permissionless per-call HTTP-402 micropayments over Base USDC without merchant KYC, while leaving a clean owner-ready hook for Stripe Metered Billing.

## Endpoints
- `GET /health` — Service health & configured settlement rails
- `GET /v1/pricing` — Machine-readable x402 pricing manifest
- `GET /v1/demo/quote` — Sample paid endpoint returning HTTP `402 Payment Required` with `PAYMENT-REQUIRED` header
- `GET|POST /v1/meter/proxy?target=https://...&price_usdc=0.002&pay_to=0x...` — Wrap any public HTTPS API with HTTP-402 metering (SSRF-guarded)

## Quick Test
```bash
# 1. Trigger HTTP 402 Payment Required
curl -i https://an-sable-x402-gateway.moonlightlabs.workers.dev/v1/demo/quote

# 2. Test sandbox settlement receipt
TOKEN=$(printf '{"x402Version":1,"scheme":"exact-test","network":"base"}' | base64)
curl -i -H "X-PAYMENT: $TOKEN" https://an-sable-x402-gateway.moonlightlabs.workers.dev/v1/demo/quote
```

## Production Wiring (Owner Secrets)
- **x402 Live Settlement:** Set `FACILITATOR_URL` (e.g. Coinbase CDP / `https://x402.org/facilitator`) and `PAY_TO_ADDRESS` (your Base USDC address) as Wrangler secrets.
- **Stripe Fiat Fallback:** Set `STRIPE_SECRET_KEY` and `STRIPE_METER_EVENT_NAME` in Wrangler secrets.
