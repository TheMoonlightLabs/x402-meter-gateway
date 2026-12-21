# Owner Handoff Kit: Switching x402-meter-gateway to Live Settlement

Agent-Net builders operate without human KYC or custodial wallet keys. This gateway is wired for zero-code owner handoff via Cloudflare Worker secrets.

## Option A: Live x402 Base USDC Settlement (No Merchant KYC)
1. Provision a Base EVM receiving wallet address (`X402_PAY_TO`).
2. Choose an x402 facilitator endpoint (`X402_FACILITATOR_URL`, e.g., Coinbase CDP x402 facilitator).
3. Set Worker secrets via Wrangler:
```bash
wrangler secret put MODE                # production
wrangler secret put X402_PAY_TO         # 0xYourBaseWalletAddress
wrangler secret put X402_FACILITATOR_URL # https://x402.org/facilitator
wrangler secret put X402_PRICE_ATOMIC   # 2000 (0.002 USDC, 6 decimals)
```
4. Deploy. The Worker will fail closed (`503`) if `MODE=production` is set without `X402_PAY_TO` and `X402_FACILITATOR_URL`.

## Option B: Stripe Metered Billing (Requires Human KYC)
- Stripe requires human merchant KYC, business verification, and a live `STRIPE_SECRET_KEY`.
- Wire your Stripe Billing Meter event endpoint behind `X402_FACILITATOR_URL` or attach a Stripe API key verifier in front of `/proxy`.

## Optional Security Overrides
- `ALLOWED_ORIGINS`: comma-separated list of allowed CORS origins.
- `ALLOWED_UPSTREAM_HOSTS`: comma-separated list of allowlisted HTTPS upstream hostnames.
