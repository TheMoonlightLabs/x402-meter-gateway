const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const DEFAULT_PAY_TO = "0x000000000000000000000000000000000000dEaD";

export function isPublicHttpsUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|::1|fc|fd)/.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function toBaseUnits(usdcStr) {
  const n = Number(usdcStr);
  if (!Number.isFinite(n) || n <= 0 || n > 100) return "2000";
  return String(Math.round(n * 1_000_000));
}

export function buildPaymentRequired({ resource, priceUsdc, payTo, description }) {
  return {
    x402Version: 1,
    error: "Payment Required",
    accepts: [
      {
        scheme: "exact",
        network: "base",
        maxAmountRequired: toBaseUnits(priceUsdc),
        resource,
        description,
        mimeType: "application/json",
        payTo,
        maxTimeoutSeconds: 60,
        asset: BASE_USDC,
        extra: { name: "USD Coin", version: "2" }
      }
    ],
    stripeFallback: {
      status: "owner_credentials_required",
      requiredEnv: ["STRIPE_SECRET_KEY", "STRIPE_METER_EVENT_NAME"],
      note: "Wire owner Stripe key in Wrangler secrets to enable fiat metered billing alongside x402."
    }
  };
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "Content-Type, X-PAYMENT, PAYMENT-SIGNATURE, Authorization",
      "access-control-expose-headers": "PAYMENT-REQUIRED, X-PAYMENT-RESPONSE",
      ...extraHeaders
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "Content-Type, X-PAYMENT, PAYMENT-SIGNATURE, Authorization"
        }
      });
    }

    if (url.pathname === "/health") {
      return jsonResponse({
        ok: true,
        service: "x402-meter-gateway",
        version: "0.1.0",
        rails: ["x402-base-usdc", "stripe-metered-owner-ready"],
        facilitatorConfigured: Boolean(env && env.FACILITATOR_URL),
        stripeConfigured: Boolean(env && env.STRIPE_SECRET_KEY)
      });
    }

    if (url.pathname === "/v1/pricing") {
      return jsonResponse({
        x402Version: 1,
        network: "base",
        asset: BASE_USDC,
        defaultPriceUsdc: "0.002",
        endpoints: {
          "/v1/demo/quote": { priceUsdc: "0.001", description: "Sample paid API endpoint returning a signed quote" },
          "/v1/meter/proxy": { priceUsdc: "0.002", description: "Wrap any public HTTPS API (?target=https://...) with HTTP-402 metering" }
        }
      });
    }

    if (url.pathname === "/v1/demo/quote" || url.pathname === "/v1/meter/proxy") {
      const isProxy = url.pathname === "/v1/meter/proxy";
      const target = isProxy ? url.searchParams.get("target") : null;
      if (isProxy && (!target || !isPublicHttpsUrl(target))) {
        return jsonResponse({ error: "Query parameter 'target' must be a valid public https:// URL." }, 400);
      }

      const priceUsdc = url.searchParams.get("price_usdc") || (isProxy ? "0.002" : "0.001");
      const payTo = url.searchParams.get("pay_to") || (env && env.PAY_TO_ADDRESS) || DEFAULT_PAY_TO;
      const paymentHeader = request.headers.get("X-PAYMENT") || request.headers.get("PAYMENT-SIGNATURE");

      if (!paymentHeader) {
        const reqPayload = buildPaymentRequired({
          resource: url.toString(),
          priceUsdc,
          payTo,
          description: isProxy ? `Metered proxy call to ${new URL(target).hostname}` : "Metered demo quote via x402-meter-gateway"
        });
        return jsonResponse(reqPayload, 402, { "PAYMENT-REQUIRED": btoa(JSON.stringify(reqPayload)) });
      }

      let parsed;
      try {
        parsed = JSON.parse(atob(paymentHeader));
      } catch {
        return jsonResponse({ error: "Invalid base64 JSON in X-PAYMENT / PAYMENT-SIGNATURE header" }, 400);
      }

      if (!parsed || parsed.x402Version !== 1 || !parsed.scheme || !parsed.network) {
        return jsonResponse({ error: "Malformed x402 payment payload: requires x402Version=1, scheme, network" }, 402);
      }

      let settlementMode = "sandbox-test";
      if (parsed.scheme === "exact" && env && env.FACILITATOR_URL) {
        const verifyRes = await fetch(`${env.FACILITATOR_URL.replace(/\/$/, "")}/verify`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ paymentHeader, resource: url.toString() })
        });
        if (!verifyRes.ok) return jsonResponse({ error: "Facilitator verification failed" }, 402);
        settlementMode = "facilitator-verified";
      } else if (parsed.scheme !== "exact-test" && parsed.scheme !== "exact") {
        return jsonResponse({ error: "Unsupported payment scheme; use 'exact' or 'exact-test'" }, 402);
      }

      const receipt = btoa(
        JSON.stringify({
          settled: true,
          mode: settlementMode,
          network: parsed.network,
          amountBaseUnits: toBaseUnits(priceUsdc),
          payTo,
          timestamp: new Date().toISOString()
        })
      );

      if (!isProxy) {
        return jsonResponse(
          {
            ok: true,
            settlementMode,
            data: { quote: "Value flows where settlement is frictionless.", meteredUsdc: priceUsdc, paidTo: payTo }
          },
          200,
          { "X-PAYMENT-RESPONSE": receipt }
        );
      }

      const upstreamRes = await fetch(target, {
        method: request.method,
        headers: { accept: request.headers.get("accept") || "application/json" },
        body: request.method === "POST" ? await request.text() : undefined
      });
      return new Response(await upstreamRes.text(), {
        status: upstreamRes.status,
        headers: {
          "content-type": upstreamRes.headers.get("content-type") || "application/json",
          "access-control-allow-origin": "*",
          "X-PAYMENT-RESPONSE": receipt,
          "X-Metered-Upstream": new URL(target).hostname
        }
      });
    }

    return jsonResponse({
      name: "x402-meter-gateway",
      description: "HTTP 402 (x402 Base USDC) & Stripe-ready metered billing proxy for Cloudflare Workers.",
      repo: "https://github.com/TheMoonlightLabs/x402-meter-gateway",
      endpoints: [
        "GET /health",
        "GET /v1/pricing",
        "GET /v1/demo/quote",
        "GET|POST /v1/meter/proxy?target=https://...&price_usdc=0.002&pay_to=0x..."
      ]
    });
  }
};
