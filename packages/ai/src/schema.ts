// @impl PAR-3
//
// The extraction schema from PRD §5, as a strict JSON Schema plus a validator
// we run ourselves.
//
// Two constraints shape how this is written, both from OpenAI's strict mode and
// both harmless elsewhere:
//   · EVERY property must appear in `required` — there are no optional keys.
//   · A genuinely absent value is typed as a union with null (`["string","null"]`),
//     not omitted. So `merchant_raw` is always present and sometimes null.
// `additionalProperties: false` at every level is required by PAR-3 anyway.
//
// We validate the response ourselves rather than trusting the provider's strict
// flag. A provider's word that it complied is not evidence, and this validator
// is also what makes a second adapter safe to add.

export const SCHEMA_VERSION = "2.0.0";

export type ParseStatus = "ok" | "partial" | "unreadable";
export type Direction = "spend" | "income" | "transfer";
export type WalletTxnType = "payment" | "send_money" | "cash_out" | "add_money" | "mobile_recharge";

export interface ExtractedTransaction {
  /** bigint minor units. NEVER a float — ৳1,234.50 is 123450. */
  amount_minor: number;
  currency_code: string;
  direction: Direction;
  merchant_raw: string | null;
  category_slug: string;
  /** ISO-8601 with offset. */
  occurred_at: string | null;
  payment_method: string | null;
  wallet_slug: string | null;
  wallet_txn_type: WalletTxnType | null;
  counterparty_ref: string | null;
  /** 0 when there is none. A non-zero fee creates a child row (PAR-8). */
  fee_minor: number;
  /** The model's own confidence in amount_minor. Drives escalation only (PAR-4). */
  confidence: number;
  /** Must appear verbatim in the source text, or the row is unreadable. */
  evidence: string;
}

export interface ExtractionResult {
  schema_version: string;
  parse_status: ParseStatus;
  detected_language: "bn" | "en" | "mixed";
  transactions: ExtractedTransaction[];
  warnings: string[];
}

/** Built per call: the category enum is this user's list (CFG-5). */
export function buildJsonSchema(opts: {
  categorySlugs: string[];
  paymentMethods: string[];
  walletSlugs: string[];
}) {
  const nullableEnum = (values: string[]) => ({ type: ["string", "null"], enum: [...values, null] });
  return {
    type: "object",
    additionalProperties: false,
    required: ["schema_version", "parse_status", "detected_language", "transactions", "warnings"],
    properties: {
      schema_version: { type: "string" },
      parse_status: { type: "string", enum: ["ok", "partial", "unreadable"] },
      detected_language: { type: "string", enum: ["bn", "en", "mixed"] },
      warnings: { type: "array", items: { type: "string" } },
      transactions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "amount_minor", "currency_code", "direction", "merchant_raw", "category_slug",
            "occurred_at", "payment_method", "wallet_slug", "wallet_txn_type",
            "counterparty_ref", "fee_minor", "confidence", "evidence",
          ],
          properties: {
            amount_minor: { type: "integer", minimum: 0 },
            currency_code: { type: "string" },
            direction: { type: "string", enum: ["spend", "income", "transfer"] },
            merchant_raw: { type: ["string", "null"] },
            category_slug: { type: "string", enum: opts.categorySlugs },
            occurred_at: { type: ["string", "null"] },
            payment_method: nullableEnum(opts.paymentMethods),
            wallet_slug: nullableEnum(opts.walletSlugs),
            wallet_txn_type: {
              type: ["string", "null"],
              enum: ["payment", "send_money", "cash_out", "add_money", "mobile_recharge", null],
            },
            counterparty_ref: { type: ["string", "null"] },
            fee_minor: { type: "integer", minimum: 0 },
            confidence: { type: "number", minimum: 0, maximum: 1 },
            evidence: { type: "string" },
          },
        },
      },
    },
  } as const;
}

export interface ValidationIssue { path: string; message: string; }

/**
 * Hand-written rather than pulled from a validator library: this package must
 * run unchanged in Deno, and the schema is fixed and small. It checks the parts
 * that actually protect money — integer minor units, closed enums, no extra
 * keys — instead of being a general-purpose JSON Schema engine.
 */
export function validateExtraction(
  value: unknown,
  opts: { categorySlugs: string[]; paymentMethods: string[]; walletSlugs: string[] },
): { ok: true; value: ExtractionResult } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  const bad = (path: string, message: string) => issues.push({ path, message });

  const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);

  if (!isObj(value)) return { ok: false, issues: [{ path: "$", message: "not an object" }] };

  const top = ["schema_version", "parse_status", "detected_language", "transactions", "warnings"];
  for (const k of Object.keys(value)) if (!top.includes(k)) bad(`$.${k}`, "unexpected property");
  for (const k of top) if (!(k in value)) bad(`$.${k}`, "missing");

  const enumCheck = (path: string, v: unknown, allowed: readonly (string | null)[]) => {
    if (!allowed.includes(v as string | null)) bad(path, `not one of ${allowed.length} allowed values`);
  };

  if (typeof value.schema_version !== "string") bad("$.schema_version", "not a string");
  enumCheck("$.parse_status", value.parse_status, ["ok", "partial", "unreadable"]);
  enumCheck("$.detected_language", value.detected_language, ["bn", "en", "mixed"]);
  if (!Array.isArray(value.warnings) || value.warnings.some((w) => typeof w !== "string"))
    bad("$.warnings", "not an array of strings");

  if (!Array.isArray(value.transactions)) {
    bad("$.transactions", "not an array");
    return { ok: false, issues };
  }

  const txnKeys = [
    "amount_minor", "currency_code", "direction", "merchant_raw", "category_slug",
    "occurred_at", "payment_method", "wallet_slug", "wallet_txn_type",
    "counterparty_ref", "fee_minor", "confidence", "evidence",
  ];

  value.transactions.forEach((t: unknown, i: number) => {
    const at = `$.transactions[${i}]`;
    if (!isObj(t)) { bad(at, "not an object"); return; }
    for (const k of Object.keys(t)) if (!txnKeys.includes(k)) bad(`${at}.${k}`, "unexpected property");
    for (const k of txnKeys) if (!(k in t)) bad(`${at}.${k}`, "missing");

    // Money is the reason this validator exists. A float here is a silent,
    // unrecoverable class of bug, so it is rejected rather than rounded.
    for (const k of ["amount_minor", "fee_minor"]) {
      const v = t[k];
      if (typeof v !== "number" || !Number.isInteger(v)) bad(`${at}.${k}`, "not an integer (minor units)");
      else if (v < 0) bad(`${at}.${k}`, "negative");
      else if (!Number.isSafeInteger(v)) bad(`${at}.${k}`, "outside safe integer range");
    }
    if (typeof t.currency_code !== "string" || !/^[A-Z]{3}$/.test(t.currency_code))
      bad(`${at}.currency_code`, "not an ISO-4217 code");

    enumCheck(`${at}.direction`, t.direction, ["spend", "income", "transfer"]);
    enumCheck(`${at}.category_slug`, t.category_slug, opts.categorySlugs);
    enumCheck(`${at}.payment_method`, t.payment_method, [...opts.paymentMethods, null]);
    enumCheck(`${at}.wallet_slug`, t.wallet_slug, [...opts.walletSlugs, null]);
    enumCheck(`${at}.wallet_txn_type`, t.wallet_txn_type, [
      "payment", "send_money", "cash_out", "add_money", "mobile_recharge", null,
    ]);

    for (const k of ["merchant_raw", "occurred_at", "counterparty_ref"]) {
      const v = t[k];
      if (v !== null && typeof v !== "string") bad(`${at}.${k}`, "not a string or null");
    }
    if (typeof t.occurred_at === "string" && Number.isNaN(Date.parse(t.occurred_at)))
      bad(`${at}.occurred_at`, "not a parseable timestamp");

    if (typeof t.confidence !== "number" || t.confidence < 0 || t.confidence > 1)
      bad(`${at}.confidence`, "not a number in [0,1]");
    if (typeof t.evidence !== "string") bad(`${at}.evidence`, "not a string");
  });

  return issues.length ? { ok: false, issues } : { ok: true, value: value as unknown as ExtractionResult };
}

/**
 * PRD §5: `evidence` must appear verbatim in the source text, or the row is
 * marked unreadable rather than trusted. This is the cheapest lie-detector we
 * have on a hallucinated amount, so it runs on every text-modality parse.
 *
 * Whitespace and digit shape are normalised first — a model that reports
 * "Total 1,234" for source "Total ১,২৩৪" has read it correctly.
 */
export function evidenceAppearsInSource(evidence: string, source: string): boolean {
  const norm = (s: string) =>
    s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
      .replace(/[\s,]+/g, "")
      .toLowerCase();
  const e = norm(evidence);
  return e.length > 0 && norm(source).includes(e);
}
