// @impl PAR-3 PAR-5 PAR-11 PAR-12
//
// The wrapper that makes the security requirements structural instead of
// remembered.
//
// `registry.ts` never hands out a raw adapter — only one wrapped in this. So a
// new provider added six months from now gets redaction, the untrusted-content
// envelope, and our own schema validation whether or not its author read the
// PRD. That is the actual reason the seam is drawn at the port and not inside
// each adapter: an adapter is a place someone will forget things.

import type { Extraction, Extractor, ExtractorInput, ExtractOptions } from "./ports.ts";
import { ParseFailure } from "./errors.ts";
import { looksLikeInstruction, redactText, wrapUntrusted } from "./redact.ts";
import { evidenceAppearsInSource, validateExtraction } from "./schema.ts";

export interface GuardHooks {
  /** Counts and codes only — never content (OPS-1). */
  onEvent?: (e: { name: string; provider: string; data?: Record<string, number | string | boolean> }) => void;
}

export function guard(inner: Extractor, hooks: GuardHooks = {}): Extractor {
  const emit = (name: string, data?: Record<string, number | string | boolean>) =>
    hooks.onEvent?.({ name, provider: inner.name, data });

  return {
    name: inner.name,

    async extract(input: ExtractorInput, opts: ExtractOptions, signal?: AbortSignal): Promise<Extraction> {
      let sent: ExtractorInput = input;
      let sourceText: string | null = null;
      const warnings: string[] = [];

      if (input.kind === "text") {
        if (input.text.trim().length === 0) throw new ParseFailure("empty_capture", inner.name);

        // Redact BEFORE the call. This is the half of PAR-11 that is actually
        // achievable for text, and it is unconditional.
        const { text, counts } = redactText(input.text);
        emit("redacted", counts);

        if (looksLikeInstruction(text)) {
          warnings.push("instruction_like_text_in_transcript");
          emit("instruction_like_text");
        }

        const { wrapped } = wrapUntrusted(text);
        sourceText = text;
        sent = { kind: "text", text: wrapped };
      } else {
        if (input.bytes.byteLength === 0) throw new ParseFailure("empty_capture", inner.name);
        // An image cannot be redacted before the call, because finding the
        // phone number in it IS the OCR we are paying for. The output-side
        // redaction below is what covers this modality; the data-processing
        // agreement and vendor-side deletion cover the rest. Recorded rather
        // than quietly skipped.
        emit("image_presend_redaction_not_possible");
      }

      const out = await inner.extract(sent, opts, signal);

      // Our own validation. The provider's strict-mode flag is its claim, not
      // our evidence, and this is also what makes adding an adapter safe.
      const check = validateExtraction(out.result, {
        categorySlugs: opts.market.categorySlugs,
        paymentMethods: opts.market.paymentMethods,
        walletSlugs: opts.market.walletSlugs,
      });
      if (!check.ok) {
        emit("schema_invalid", { issues: check.issues.length });
        throw new ParseFailure("schema_invalid", inner.name, check.issues.slice(0, 3).map((i) => i.path).join(","));
      }

      const result = check.value;

      // Redact whatever came back, for BOTH modalities, before it can be
      // persisted or logged. For images this is the only redaction there is.
      for (const t of result.transactions) {
        if (t.merchant_raw) t.merchant_raw = redactText(t.merchant_raw).text;
        t.evidence = redactText(t.evidence).text;
      }

      // PRD §5: evidence must appear verbatim in the source, or the row is
      // unreadable rather than trusted. Only checkable on the text modality —
      // for an image the source is the image, which we cannot diff against.
      if (sourceText !== null) {
        for (const t of result.transactions) {
          if (!evidenceAppearsInSource(t.evidence, sourceText)) {
            result.parse_status = "unreadable";
            warnings.push("evidence_not_found_in_source");
            emit("evidence_not_in_source");
          }
        }
      }

      // Currency is ours to assert, not the model's to choose.
      for (const t of result.transactions) {
        if (t.currency_code !== opts.market.currencyCode) {
          warnings.push("currency_overridden");
          t.currency_code = opts.market.currencyCode;
        }
      }

      result.warnings = [...new Set([...result.warnings, ...warnings])];
      return { result, stamp: out.stamp };
    },
  };
}
