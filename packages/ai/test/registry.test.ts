import { test } from "node:test";
import assert from "node:assert/strict";

import { extractWithEscalation } from "../src/registry.ts";
import { createOpenAIExtractor } from "../src/providers/openai.ts";
import { createAnthropicExtractor } from "../src/providers/anthropic.ts";
import { guard } from "../src/guard.ts";
import { ParseFailure, FAILURE_ROUTE } from "../src/errors.ts";
import type { Extraction, Extractor, ExtractOptions, MarketConfig } from "../src/ports.ts";
import type { ExtractionResult } from "../src/schema.ts";

const market: MarketConfig = {
  currencyCode: "BDT",
  categorySlugs: ["food.groceries", "uncategorized"],
  paymentMethods: ["cash"],
  walletSlugs: ["bkash"],
  timeZone: "Asia/Dhaka",
};

function payload(confidence: number): ExtractionResult {
  return {
    schema_version: "2.0.0", parse_status: "ok", detected_language: "en", warnings: [],
    transactions: [{
      amount_minor: 150000, currency_code: "BDT", direction: "spend",
      merchant_raw: "Shwapno", category_slug: "food.groceries",
      occurred_at: null, payment_method: "cash", wallet_slug: null, wallet_txn_type: null,
      counterparty_ref: null, fee_minor: 0, confidence, evidence: "1500",
    }],
  };
}

function modelSpy(byModel: Record<string, number | ParseFailure>): { extractor: Extractor; models: string[] } {
  const models: string[] = [];
  return {
    models,
    extractor: {
      name: "spy",
      async extract(_input, opts: ExtractOptions): Promise<Extraction> {
        models.push(opts.model);
        const r = byModel[opts.model];
        if (r instanceof ParseFailure) throw r;
        return { result: payload(r ?? 0.9), stamp: { provider: "spy", model: opts.model, promptVersion: "t", schemaVersion: "2.0.0", attempt: opts.attempt ?? 1, latencyMs: 0 } };
      },
    },
  };
}

const cfg = { primaryModel: "cheap", escalationModel: "strong", confidenceFloor: 0.75 };
const opts = { promptVersion: "t", market };
const input = { kind: "text", text: "bazar 1500" } as const;

test("a confident first pass never spends a second call", async () => {
  const { extractor, models } = modelSpy({ cheap: 0.92 });
  const out = await extractWithEscalation(guard(extractor), input, opts, cfg);
  assert.equal(out.attempts, 1);
  assert.equal(out.escalated, false);
  assert.deepEqual(models, ["cheap"]);
});

test("low confidence escalates exactly once", async () => {
  const { extractor, models } = modelSpy({ cheap: 0.4, strong: 0.95 });
  const out = await extractWithEscalation(guard(extractor), input, opts, cfg);
  assert.equal(out.attempts, 2);
  assert.equal(out.escalated, true);
  assert.deepEqual(models, ["cheap", "strong"], "primary then escalation, in that order");
});

test("still-low confidence after escalating does NOT loop", async () => {
  // A loop is how one bad capture becomes an unbounded bill. No-auto-commit
  // (REV-1) means a shaky result is safe to hand a human anyway.
  const { extractor, models } = modelSpy({ cheap: 0.2, strong: 0.3 });
  const out = await extractWithEscalation(guard(extractor), input, opts, cfg);
  assert.equal(out.attempts, 2);
  assert.equal(models.length, 2);
});

test("a non-retryable failure is not escalated — that is a second bill for the same answer", async () => {
  const { extractor, models } = modelSpy({ cheap: new ParseFailure("quota", "spy") });
  await assert.rejects(
    () => extractWithEscalation(guard(extractor), input, opts, cfg),
    (e: unknown) => e instanceof ParseFailure && e.code === "quota",
  );
  assert.deepEqual(models, ["cheap"], "quota must not trigger a retry");
});

test("a retryable failure does escalate", async () => {
  const { extractor, models } = modelSpy({ cheap: new ParseFailure("provider_timeout", "spy"), strong: 0.9 });
  const out = await extractWithEscalation(guard(extractor), input, opts, cfg);
  assert.equal(out.escalated, true);
  assert.deepEqual(models, ["cheap", "strong"]);
});

test("both providers satisfy the port, with only a fake client", async () => {
  // The point of a second adapter: if the abstraction leaked, one of these
  // would need different calling code, and this test would not compile.
  const json = JSON.stringify(payload(0.9));
  const extractors: Extractor[] = [
    createOpenAIExtractor({ client: { responses: { create: async () => ({ output_text: json, usage: { input_tokens: 10, output_tokens: 20 } }) } } }),
    createAnthropicExtractor({ client: { messages: { create: async () => ({ content: [{ type: "text", text: json }], usage: { input_tokens: 10, output_tokens: 20 } }) } } }),
  ];
  for (const e of extractors) {
    const out = await guard(e).extract(input, { ...opts, model: "m" });
    assert.equal(out.result.transactions[0].amount_minor, 150000, `${e.name} did not round-trip`);
    assert.equal(out.stamp.provider, e.name);
    assert.equal(out.stamp.schemaVersion, "2.0.0");
    assert.equal(out.stamp.usage?.tokensIn, 10, `${e.name} did not report usage for OPS-4`);
  }
});

test("an extractor with no configured model refuses rather than guessing one", async () => {
  const e = createOpenAIExtractor({ client: { responses: { create: async () => ({ output_text: "{}" }) } } });
  await assert.rejects(
    () => e.extract(input, { ...opts, model: "" }),
    (err: unknown) => err instanceof ParseFailure && err.code === "provider_error",
  );
});

test("every failure code has a route — PAR-9 is only enforceable if the set is closed", () => {
  const codes = ["unreadable", "schema_invalid", "provider_error", "provider_timeout",
                 "quota", "unsupported_media", "empty_capture", "cancelled"] as const;
  for (const c of codes) {
    assert.ok(FAILURE_ROUTE[c], `no route for ${c}`);
    assert.ok(FAILURE_ROUTE[c].userMessage.length > 0);
    // P4: errors are the app's fault. No copy may blame the user.
    assert.ok(!/\byou(r)?\b/i.test(FAILURE_ROUTE[c].userMessage), `"${FAILURE_ROUTE[c].userMessage}" blames the user`);
  }
  assert.equal(Object.keys(FAILURE_ROUTE).length, codes.length, "a code was added without a route");
});
