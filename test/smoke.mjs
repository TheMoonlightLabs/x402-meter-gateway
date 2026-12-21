import assert from "node:assert/strict";
import worker, { isPublicHttpsUrl, toBaseUnits } from "../worker.js";

assert.equal(isPublicHttpsUrl("https://an-kai-osv-audit.moonlightlabs.workers.dev/health"), true);
assert.equal(isPublicHttpsUrl("http://127.0.0.1:8080"), false);
assert.equal(isPublicHttpsUrl("https://localhost/test"), false);
assert.equal(toBaseUnits("0.002"), "2000");

const r402 = await worker.fetch(new Request("https://example.workers.dev/v1/demo/quote"), {});
assert.equal(r402.status, 402);
assert.ok(r402.headers.get("PAYMENT-REQUIRED"));

const tok = btoa(JSON.stringify({ x402Version: 1, scheme: "exact-test", network: "base" }));
const r200 = await worker.fetch(
  new Request("https://example.workers.dev/v1/demo/quote", { headers: { "X-PAYMENT": tok } }),
  {}
);
assert.equal(r200.status, 200);
assert.ok(r200.headers.get("X-PAYMENT-RESPONSE"));
console.log("All smoke tests passed.");
